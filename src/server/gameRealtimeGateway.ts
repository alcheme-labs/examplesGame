import { createHash, randomBytes } from "node:crypto";
import type { Server } from "node:http";
import type { Duplex } from "node:stream";

import { WebSocket, WebSocketServer, type RawData } from "ws";

import {
  decodeCoopMessage,
  encodeCoopMessage,
  type CoopMessage,
  type CoopPeer
} from "../game/multiplayer/protocol";
import {
  GAME_REALTIME_PATH,
  GAME_REALTIME_PROTOCOL,
  GAME_REALTIME_TICKET_PROTOCOL_PREFIX
} from "../game/multiplayer/webSocketProtocol";

const DEFAULT_TICKET_TTL_MS = 30_000;
const DEFAULT_HOST_RECONNECT_GRACE_MS = 60_000;
const MAX_BUFFERED_BYTES = 512 * 1024;

export interface RealtimeRoomMember {
  walletPubkey: string;
  displayName: string;
  role: "host" | "member";
}

export interface GameRealtimeGatewayOptions {
  publicOrigin: string;
  now?: () => number;
  randomToken?: () => string;
  ticketTtlMs?: number;
  hostReconnectGraceMs?: number;
  onRoomActivity?: (roomId: string, walletPubkey: string) => void;
}

interface StoredTicket {
  roomId: string;
  walletPubkey: string;
  displayName: string;
  role: CoopPeer["role"];
  peerId: string;
  expiresAt: number;
}

interface ConnectedPeer extends StoredTicket {
  socket: WebSocket;
}

export function createGameRealtimeGateway(options: GameRealtimeGatewayOptions) {
  const now = options.now ?? (() => Date.now());
  const randomToken = options.randomToken ?? (() => randomBytes(24).toString("base64url"));
  const ticketTtlMs = options.ticketTtlMs ?? DEFAULT_TICKET_TTL_MS;
  const hostReconnectGraceMs = options.hostReconnectGraceMs ?? DEFAULT_HOST_RECONNECT_GRACE_MS;
  const tickets = new Map<string, StoredTicket>();
  const roomPeers = new Map<string, Map<string, ConnectedPeer>>();
  const hostReconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const webSocketServer = new WebSocketServer({
    noServer: true,
    clientTracking: false,
    maxPayload: 64 * 1024,
    handleProtocols(protocols) {
      return protocols.has(GAME_REALTIME_PROTOCOL) ? GAME_REALTIME_PROTOCOL : false;
    }
  });

  const issueTicket = (input: { roomId: string; member: RealtimeRoomMember }) => {
    pruneExpiredTickets();
    const ticket = randomToken();
    if (!/^[A-Za-z0-9_-]{24,256}$/.test(ticket)) {
      throw new Error("realtime_ticket_generator_invalid");
    }
    const role = input.member.role === "host" ? "host" : "player";
    const peerId = createPeerId(input.roomId, input.member.walletPubkey, role);
    const expiresAt = now() + ticketTtlMs;
    tickets.set(hashTicket(ticket), {
      roomId: input.roomId,
      walletPubkey: input.member.walletPubkey,
      displayName: input.member.displayName,
      role,
      peerId,
      expiresAt
    });
    return {
      ticket,
      expiresAt: new Date(expiresAt).toISOString(),
      roomId: input.roomId,
      peerId,
      role,
      path: GAME_REALTIME_PATH,
      protocol: GAME_REALTIME_PROTOCOL
    };
  };

  const consumeTicket = (ticket: string) => {
    pruneExpiredTickets();
    const ticketHash = hashTicket(ticket);
    const stored = tickets.get(ticketHash);
    tickets.delete(ticketHash);
    if (!stored || stored.expiresAt <= now()) {
      throw gatewayError(401, "realtime_ticket_invalid", "Realtime ticket is invalid, expired, or already used.");
    }
    return { ...stored };
  };

  const attach = (server: Server) => {
    const handleUpgrade = (request: import("node:http").IncomingMessage, socket: Duplex, head: Buffer) => {
      let pathname = "";
      try {
        pathname = new URL(request.url || "/", options.publicOrigin).pathname;
      } catch {
        rejectUpgrade(socket, 400, "Bad Request");
        return;
      }
      if (pathname !== GAME_REALTIME_PATH) {
        rejectUpgrade(socket, 404, "Not Found");
        return;
      }

      try {
        if (request.headers.origin !== options.publicOrigin) {
          throw gatewayError(403, "realtime_origin_forbidden", "Realtime request origin is not allowed.");
        }
        const protocols = readProtocols(request.headers["sec-websocket-protocol"]);
        if (!protocols.includes(GAME_REALTIME_PROTOCOL)) {
          throw gatewayError(400, "realtime_protocol_required", "Realtime protocol is required.");
        }
        const ticketProtocol = protocols.find((protocol) => protocol.startsWith(GAME_REALTIME_TICKET_PROTOCOL_PREFIX));
        if (!ticketProtocol) {
          throw gatewayError(401, "realtime_ticket_required", "Realtime ticket is required.");
        }
        const identity = consumeTicket(ticketProtocol.slice(GAME_REALTIME_TICKET_PROTOCOL_PREFIX.length));
        webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
          connectPeer(webSocket, identity);
        });
      } catch (error) {
        const candidate = error as { status?: unknown };
        const status = typeof candidate.status === "number" ? candidate.status : 401;
        rejectUpgrade(socket, status, status === 403 ? "Forbidden" : "Unauthorized");
      }
    };

    server.on("upgrade", handleUpgrade);
    return () => server.off("upgrade", handleUpgrade);
  };

  const close = () => {
    for (const timer of hostReconnectTimers.values()) {
      clearTimeout(timer);
    }
    hostReconnectTimers.clear();
    for (const peers of roomPeers.values()) {
      for (const peer of peers.values()) {
        peer.socket.close(1001, "server-shutdown");
      }
    }
    roomPeers.clear();
    tickets.clear();
    webSocketServer.close();
  };

  function connectPeer(socket: WebSocket, identity: StoredTicket) {
    options.onRoomActivity?.(identity.roomId, identity.walletPubkey);
    if (identity.role === "host") {
      clearHostReconnectTimer(identity.roomId);
    }
    const peers = roomPeers.get(identity.roomId) ?? new Map<string, ConnectedPeer>();
    roomPeers.set(identity.roomId, peers);
    const previous = peers.get(identity.peerId);
    previous?.socket.close(4001, "connection-replaced");
    const peer = { ...identity, socket };
    peers.set(identity.peerId, peer);

    sendControl(socket, {
      type: "welcome",
      roomId: identity.roomId,
      peerId: identity.peerId,
      role: identity.role,
      displayName: identity.displayName
    });
    broadcastPresence(identity.roomId);

    socket.on("message", (data, isBinary) => {
      if (isBinary) {
        socket.close(1003, "text-messages-only");
        return;
      }
      const message = decodeCoopMessage(rawDataToText(data));
      if (!message) {
        socket.close(1008, "invalid-message");
        return;
      }
      try {
        const canonical = canonicalizeMessage(message, identity, peers);
        options.onRoomActivity?.(identity.roomId, identity.walletPubkey);
        broadcastMessage(identity.roomId, canonical, socket, canonical.type === "run-start");
      } catch {
        socket.close(1008, "message-scope-forbidden");
      }
    });

    socket.on("close", () => {
      if (peers.get(identity.peerId)?.socket !== socket) {
        return;
      }
      peers.delete(identity.peerId);
      if (identity.role === "host") {
        broadcastPresence(identity.roomId);
        scheduleHostReconnectExpiry(identity.roomId, peers);
        return;
      }
      if (peers.size === 0) {
        if (!hostReconnectTimers.has(identity.roomId)) {
          roomPeers.delete(identity.roomId);
        }
      } else {
        broadcastPresence(identity.roomId);
      }
    });
  }

  function scheduleHostReconnectExpiry(roomId: string, peers: Map<string, ConnectedPeer>) {
    clearHostReconnectTimer(roomId);
    const timer = setTimeout(() => {
      hostReconnectTimers.delete(roomId);
      if (Array.from(peers.values()).some((peer) => peer.role === "host")) {
        return;
      }
      for (const remaining of peers.values()) {
        sendControl(remaining.socket, {
          type: "room-closed",
          roomId,
          reason: "host-disconnected"
        });
        remaining.socket.close(4002, "host-disconnected");
      }
      peers.clear();
      roomPeers.delete(roomId);
    }, Math.max(0, hostReconnectGraceMs));
    hostReconnectTimers.set(roomId, timer);
  }

  function clearHostReconnectTimer(roomId: string) {
    const timer = hostReconnectTimers.get(roomId);
    if (timer) {
      clearTimeout(timer);
      hostReconnectTimers.delete(roomId);
    }
  }

  function canonicalizeMessage(
    message: CoopMessage,
    identity: StoredTicket,
    peers: Map<string, ConnectedPeer>
  ): CoopMessage {
    if (message.matchId !== identity.roomId || !isMessageAllowedForRole(message, identity.role)) {
      throw gatewayError(403, "realtime_message_scope_forbidden", "Realtime message is outside the ticket scope.");
    }
    if (message.type === "input" && message.action.playerId !== identity.peerId) {
      throw gatewayError(403, "realtime_player_spoof_forbidden", "Input player id does not match the ticket.");
    }
    if (message.type === "game-snapshot") {
      const allowedPeerIds = new Set(peers.keys());
      if (
        message.snapshot.hostPeerId !== identity.peerId ||
        new Set(message.snapshot.players.map((player) => player.id)).size !== message.snapshot.players.length ||
        message.snapshot.players.some((player) => !allowedPeerIds.has(player.id))
      ) {
        throw gatewayError(403, "realtime_snapshot_scope_forbidden", "Snapshot players do not match connected room peers.");
      }
    }
    return {
      ...message,
      sender: {
        id: identity.peerId,
        role: identity.role,
        displayName: identity.displayName
      }
    } as CoopMessage;
  }

  function broadcastMessage(roomId: string, message: CoopMessage, sender: WebSocket, includeSender = false) {
    const payload = encodeCoopMessage(message);
    for (const peer of roomPeers.get(roomId)?.values() ?? []) {
      if (includeSender || peer.socket !== sender) {
        sendPayload(peer.socket, payload);
      }
    }
  }

  function broadcastPresence(roomId: string) {
    const peers = Array.from(roomPeers.get(roomId)?.values() ?? []).map((peer) => ({
      peerId: peer.peerId,
      role: peer.role,
      displayName: peer.displayName
    }));
    const payload = JSON.stringify({ type: "presence", roomId, peers });
    for (const peer of roomPeers.get(roomId)?.values() ?? []) {
      sendPayload(peer.socket, payload);
    }
  }

  function pruneExpiredTickets() {
    const current = now();
    for (const [ticketHash, ticket] of tickets) {
      if (ticket.expiresAt <= current) {
        tickets.delete(ticketHash);
      }
    }
  }

  return {
    issueTicket,
    consumeTicket,
    attach,
    close
  };
}

function createPeerId(roomId: string, walletPubkey: string, role: CoopPeer["role"]) {
  if (role === "host") {
    return "host";
  }
  return `player-${createHash("sha256").update(roomId).update("\0").update(walletPubkey).digest("hex").slice(0, 12)}`;
}

function isMessageAllowedForRole(message: CoopMessage, role: CoopPeer["role"]) {
  if (role === "host") {
    return message.type !== "input";
  }
  return message.type === "input" || message.type === "ready" || message.type === "ping" || message.type === "error";
}

function readProtocols(value: string | string[] | undefined) {
  const joined = Array.isArray(value) ? value.join(",") : value ?? "";
  return joined.split(",").map((protocol) => protocol.trim()).filter(Boolean);
}

function rawDataToText(data: RawData) {
  if (typeof data === "string") {
    return data;
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString("utf8");
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf8");
  }
  return data.toString("utf8");
}

function sendControl(socket: WebSocket, body: Record<string, unknown>) {
  sendPayload(socket, JSON.stringify(body));
}

function sendPayload(socket: WebSocket, payload: string) {
  if (socket.readyState !== WebSocket.OPEN) {
    return;
  }
  if (socket.bufferedAmount > MAX_BUFFERED_BYTES) {
    socket.close(1013, "backpressure");
    return;
  }
  socket.send(payload);
}

function rejectUpgrade(socket: Duplex, status: number, label: string) {
  if (!socket.destroyed) {
    socket.end(`HTTP/1.1 ${status} ${label}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  }
}

function hashTicket(ticket: string) {
  return createHash("sha256").update(ticket).digest("hex");
}

function gatewayError(status: number, code: string, message: string) {
  const error = new Error(message) as Error & { status: number; code: string };
  error.status = status;
  error.code = code;
  return error;
}
