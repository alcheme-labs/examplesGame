import { readBrowserPlayerSessionToken } from "../alcheme/playerSession";
import { decodeCoopMessage, encodeCoopMessage, type CoopMessage } from "./protocol";
import type {
  CoopTransport,
  CoopTransportEvent,
  CoopTransportHandler,
  CoopTransportIdentity,
  CoopTransportPeer,
  CoopTransportState,
  CoopTransportStatus
} from "./transport";
import {
  GAME_REALTIME_PROTOCOL,
  GAME_REALTIME_TICKET_PROTOCOL_PREFIX,
  parseGameRealtimeControlMessage,
  type GameRealtimeTicketResponse
} from "./webSocketProtocol";

interface WebSocketLike {
  readonly readyState: number;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent<string>) => void) | null;
  onerror: ((event: Event) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export function createWebSocketTransport(options: {
  roomId: string;
  fetch?: typeof fetch;
  webSocketFactory?: (url: string, protocols: string[]) => WebSocketLike;
  sessionToken?: () => string | null;
  runStartAckTimeoutMs?: number;
  reconnectDelaysMs?: readonly number[];
}): CoopTransport {
  const fetchImpl = options.fetch ?? fetch;
  const webSocketFactory = options.webSocketFactory ?? ((url, protocols) => new WebSocket(url, protocols));
  const sessionToken = options.sessionToken ?? readBrowserPlayerSessionToken;
  let status: CoopTransportStatus = "idle";
  let currentTopic = "";
  let socket: WebSocketLike | null = null;
  let identity: CoopTransportIdentity | null = null;
  let peers: CoopTransportPeer[] = [];
  let intentionalDisconnect = false;
  let terminalRoomClose = false;
  const runStartAckTimeoutMs = options.runStartAckTimeoutMs ?? 3_000;
  const reconnectDelaysMs = options.reconnectDelaysMs ?? [250, 750, 1_500, 3_000, 5_000, 10_000, 20_000, 30_000];
  let reconnectAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let socketGeneration = 0;
  const pendingRunStartAcks = new Map<string, {
    resolve: () => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
  }>();
  const messageHandlers = new Set<CoopTransportHandler>();
  const stateHandlers = new Set<(state: CoopTransportState) => void>();

  const getState = (): CoopTransportState => ({
    status,
    identity: identity ? { ...identity } : null,
    peers: peers.map((peer) => ({ ...peer }))
  });

  const notifyState = (reason?: string) => {
    const state = { ...getState(), ...(reason ? { reason } : {}) };
    for (const handler of stateHandlers) {
      handler(state);
    }
  };

  return {
    kind: "game-websocket",
    get status() {
      return status;
    },
    async connect(topic: string) {
      intentionalDisconnect = true;
      terminalRoomClose = false;
      clearReconnectTimer();
      await disconnectSocket();
      intentionalDisconnect = false;
      currentTopic = topic;
      reconnectAttempt = 0;
      try {
        await openSocket();
      } catch (error) {
        status = "failed";
        notifyState(error instanceof Error ? error.message : "realtime_connect_failed");
        throw error;
      }
    },
    async publish(message: CoopMessage) {
      if (status !== "connected" || !socket || socket.readyState !== 1) {
        throw new Error("Co-op transport is not connected");
      }
      if (message.type !== "run-start") {
        socket.send(encodeCoopMessage(message));
        return;
      }
      if (pendingRunStartAcks.has(message.runId)) {
        throw new Error("coop_run_start_already_pending");
      }
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          pendingRunStartAcks.delete(message.runId);
          reject(new Error("coop_run_start_ack_timeout"));
        }, runStartAckTimeoutMs);
        pendingRunStartAcks.set(message.runId, { resolve, reject, timeout });
        try {
          socket?.send(encodeCoopMessage(message));
        } catch (error) {
          clearTimeout(timeout);
          pendingRunStartAcks.delete(message.runId);
          reject(error instanceof Error ? error : new Error("coop_run_start_send_failed"));
        }
      });
    },
    subscribe(handler: CoopTransportHandler) {
      messageHandlers.add(handler);
      return () => messageHandlers.delete(handler);
    },
    getState,
    subscribeState(handler) {
      stateHandlers.add(handler);
      handler(getState());
      return () => stateHandlers.delete(handler);
    },
    async disconnect() {
      intentionalDisconnect = true;
      terminalRoomClose = false;
      clearReconnectTimer();
      rejectPendingRunStarts(new Error("realtime_disconnected"));
      await disconnectSocket();
      currentTopic = "";
      identity = null;
      peers = [];
      status = "disconnected";
      notifyState();
      messageHandlers.clear();
      stateHandlers.clear();
    }
  };

  async function openSocket() {
    const generation = ++socketGeneration;
    status = "connecting";
    notifyState(reconnectAttempt > 0 ? "reconnecting" : undefined);

    const token = sessionToken();
    if (!token) {
      throw new Error("player_session_required");
    }
    const response = await fetchImpl("/api/rooms/realtime-ticket", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ roomId: options.roomId })
    });
    const ticket = await readTicket(response, options.roomId);
    if (intentionalDisconnect || generation !== socketGeneration) {
      throw new Error("realtime_connect_cancelled");
    }
    identity = {
      roomId: ticket.roomId,
      peerId: ticket.peerId,
      role: ticket.role,
      displayName: ticket.role === "host" ? "K-27" : "Morrow"
    };
    const socketUrl = createSocketUrl(ticket.path);
    const created = webSocketFactory(socketUrl, [
      ticket.protocol,
      `${GAME_REALTIME_TICKET_PROTOCOL_PREFIX}${ticket.ticket}`
    ]);
    socket = created;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const fail = (error: Error) => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      };
      created.onmessage = (event) => {
        if (generation !== socketGeneration || typeof event.data !== "string") {
          return;
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(event.data);
        } catch {
          parsed = null;
        }
        const control = parseGameRealtimeControlMessage(parsed);
        if (control?.type === "welcome") {
          if (
            control.roomId !== ticket.roomId ||
            control.peerId !== ticket.peerId ||
            control.role !== ticket.role
          ) {
            created.close(1008, "welcome-scope-mismatch");
            fail(new Error("realtime_welcome_scope_mismatch"));
            return;
          }
          identity = {
            roomId: control.roomId,
            peerId: control.peerId,
            role: control.role,
            displayName: control.displayName
          };
          reconnectAttempt = 0;
          status = "connected";
          notifyState();
          if (!settled) {
            settled = true;
            resolve();
          }
          return;
        }
        if (control?.type === "presence") {
          if (control.roomId === options.roomId) {
            peers = control.peers;
            notifyState();
          }
          return;
        }
        if (control?.type === "room-closed") {
          terminalRoomClose = true;
          clearReconnectTimer();
          rejectPendingRunStarts(new Error(control.reason));
          status = "disconnected";
          notifyState(control.reason);
          return;
        }

        const message = decodeCoopMessage(event.data);
        if (!message || status !== "connected") {
          return;
        }
        if (message.type === "run-start" && message.sender.id === identity?.peerId) {
          const pending = pendingRunStartAcks.get(message.runId);
          if (pending) {
            clearTimeout(pending.timeout);
            pendingRunStartAcks.delete(message.runId);
            pending.resolve();
          }
          return;
        }
        const transportEvent: CoopTransportEvent = {
          topic: currentTopic,
          message,
          receivedAt: Date.now()
        };
        for (const handler of messageHandlers) {
          handler(transportEvent);
        }
      };
      created.onerror = () => {
        fail(new Error("realtime_websocket_failed"));
      };
      created.onclose = (event) => {
        if (socket === created) {
          socket = null;
        }
        if (intentionalDisconnect || terminalRoomClose || generation !== socketGeneration) {
          return;
        }
        const reason = event.reason || `websocket-close-${event.code}`;
        rejectPendingRunStarts(new Error(reason));
        if (!settled) {
          fail(new Error("realtime_websocket_closed"));
          return;
        }
        scheduleReconnect();
      };
    });
  }

  function scheduleReconnect() {
    if (intentionalDisconnect || reconnectTimer || !currentTopic) {
      return;
    }
    const delay = reconnectDelaysMs[reconnectAttempt];
    if (delay === undefined) {
      status = "disconnected";
      notifyState("realtime_reconnect_exhausted");
      return;
    }
    reconnectAttempt += 1;
    status = "connecting";
    notifyState("reconnecting");
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void openSocket().catch(() => scheduleReconnect());
    }, Math.max(0, delay));
  }

  function clearReconnectTimer() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  async function disconnectSocket() {
    if (!socket) {
      return;
    }
    const active = socket;
    socket = null;
    socketGeneration += 1;
    active.close(1000, "client-disconnect");
  }

  function rejectPendingRunStarts(error: Error) {
    for (const pending of pendingRunStartAcks.values()) {
      clearTimeout(pending.timeout);
      pending.reject(error);
    }
    pendingRunStartAcks.clear();
  }
}

async function readTicket(response: Response, roomId: string): Promise<GameRealtimeTicketResponse> {
  const body = await response.json().catch(() => null) as Partial<GameRealtimeTicketResponse> & {
    error?: unknown;
    message?: unknown;
  } | null;
  if (!response.ok) {
    const code = typeof body?.error === "string" ? body.error : "realtime_ticket_failed";
    const message = typeof body?.message === "string" ? body.message : code;
    throw Object.assign(new Error(message), { code, status: response.status });
  }
  if (
    !body ||
    typeof body.ticket !== "string" ||
    typeof body.expiresAt !== "string" ||
    body.roomId !== roomId ||
    typeof body.peerId !== "string" ||
    (body.role !== "host" && body.role !== "player") ||
    typeof body.path !== "string" ||
    body.protocol !== GAME_REALTIME_PROTOCOL
  ) {
    throw new Error("realtime_ticket_response_invalid");
  }
  return body as GameRealtimeTicketResponse;
}

function createSocketUrl(path: string) {
  const url = new URL(path, window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}
