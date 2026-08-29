import { afterEach, describe, expect, it, vi } from "vitest";

import type { CoopMessage } from "./protocol";
import type { CoopTransportState } from "./transport";
import { createWebSocketTransport } from "./webSocketTransport";

class FakeWebSocket {
  readyState = 1;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  sent: string[] = [];

  send(data: string) {
    this.sent.push(data);
  }

  close(code = 1000, reason = "") {
    this.readyState = 3;
    this.onclose?.({ code, reason } as CloseEvent);
  }

  receive(body: unknown) {
    this.onmessage?.({ data: JSON.stringify(body) } as MessageEvent<string>);
  }
}

describe("Game WebSocket transport", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reconnects after a transient socket loss without dropping the active co-op session", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { location: { href: "https://game.test/" } });
    const sockets = [new FakeWebSocket(), new FakeWebSocket()];
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      ticket: "r".repeat(24),
      expiresAt: "2026-08-29T00:00:30.000Z",
      roomId: "room-reconnect",
      peerId: "host",
      role: "host",
      path: "/api/rooms/realtime",
      protocol: "last-ignition-coop-v2"
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    let socketIndex = 0;
    const transport = createWebSocketTransport({
      roomId: "room-reconnect",
      fetch: fetchImpl as unknown as typeof fetch,
      webSocketFactory: () => {
        const socket = sockets[socketIndex++];
        queueMicrotask(() => socket.receive({
          type: "welcome",
          roomId: "room-reconnect",
          peerId: "host",
          role: "host",
          displayName: "K-27"
        }));
        return socket;
      },
      sessionToken: () => "player-session",
      reconnectDelaysMs: [10]
    });
    const states: CoopTransportState[] = [];
    const received: CoopMessage[] = [];
    transport.subscribeState?.((state) => states.push(state));
    transport.subscribe((event) => received.push(event.message));
    await transport.connect("coop:room-reconnect");

    sockets[0].close(1006, "network-lost");
    expect(transport.status).toBe("connecting");
    expect(states.at(-1)).toMatchObject({ status: "connecting", reason: "reconnecting" });
    await vi.advanceTimersByTimeAsync(10);
    await Promise.resolve();

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(transport.status).toBe("connected");
    sockets[1].receive({
      type: "ready",
      protocolVersion: 2,
      matchId: "room-reconnect",
      sender: { id: "player-two", role: "player", displayName: "Morrow" },
      sentAt: 2,
      ready: true
    });
    expect(received).toMatchObject([{ type: "ready", sender: { id: "player-two" } }]);
    expect(states.some((state) => state.status === "disconnected" || state.status === "failed")).toBe(false);
    await transport.disconnect();
  });

  it("treats an authoritative room close as terminal instead of reconnecting forever", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { location: { href: "https://game.test/" } });
    const socket = new FakeWebSocket();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      ticket: "x".repeat(24),
      expiresAt: "2026-08-29T00:00:30.000Z",
      roomId: "room-closed",
      peerId: "player-two",
      role: "player",
      path: "/api/rooms/realtime",
      protocol: "last-ignition-coop-v2"
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    const transport = createWebSocketTransport({
      roomId: "room-closed",
      fetch: fetchImpl as unknown as typeof fetch,
      webSocketFactory: () => {
        queueMicrotask(() => socket.receive({
          type: "welcome",
          roomId: "room-closed",
          peerId: "player-two",
          role: "player",
          displayName: "Morrow"
        }));
        return socket;
      },
      sessionToken: () => "player-session",
      reconnectDelaysMs: [10]
    });
    const states: CoopTransportState[] = [];
    transport.subscribeState?.((state) => states.push(state));
    await transport.connect("coop:room-closed");

    socket.receive({ type: "room-closed", roomId: "room-closed", reason: "host-disconnected" });
    socket.close(4002, "host-disconnected");
    await vi.advanceTimersByTimeAsync(100);

    expect(transport.status).toBe("disconnected");
    expect(states.at(-1)).toMatchObject({ status: "disconnected", reason: "host-disconnected" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await transport.disconnect();
  });

  it("uses a player ticket, adopts server identity, reports presence, and exchanges co-op messages", async () => {
    vi.stubGlobal("window", { location: { href: "https://game.test/" } });
    const socket = new FakeWebSocket();
    const webSocketFactory = vi.fn((url: string, protocols: string[]) => {
      expect(url).toBe("wss://game.test/api/rooms/realtime");
      expect(protocols).toEqual(["last-ignition-coop-v2", `last-ignition-ticket.${"t".repeat(24)}`]);
      queueMicrotask(() => socket.receive({
        type: "welcome",
        roomId: "room-1",
        peerId: "player-canonical",
        role: "player",
        displayName: "Morrow"
      }));
      return socket;
    });
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      ticket: "t".repeat(24),
      expiresAt: "2026-08-27T00:00:30.000Z",
      roomId: "room-1",
      peerId: "player-canonical",
      role: "player",
      path: "/api/rooms/realtime",
      protocol: "last-ignition-coop-v2"
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    const transport = createWebSocketTransport({
      roomId: "room-1",
      fetch: fetchImpl as unknown as typeof fetch,
      webSocketFactory,
      sessionToken: () => "player-session"
    });
    const states: CoopTransportState[] = [];
    const messages: CoopMessage[] = [];
    transport.subscribeState?.((state) => states.push(state));
    transport.subscribe((event) => messages.push(event.message));

    await transport.connect("coop:room-1");
    socket.receive({
      type: "presence",
      roomId: "room-1",
      peers: [
        { peerId: "host", role: "host", displayName: "K-27" },
        { peerId: "player-canonical", role: "player", displayName: "Morrow" }
      ]
    });
    socket.receive({
      type: "ready",
      protocolVersion: 2,
      matchId: "room-1",
      sender: { id: "host", role: "host", displayName: "K-27" },
      sentAt: 1,
      ready: true
    });
    await transport.publish({
      type: "ping",
      protocolVersion: 2,
      matchId: "room-1",
      sender: { id: "client-value", role: "player" },
      sentAt: 2,
      nonce: "ping-1"
    });

    expect(fetchImpl).toHaveBeenCalledWith("/api/rooms/realtime-ticket", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ roomId: "room-1" })
    }));
    expect(transport.status).toBe("connected");
    expect(states.at(-1)).toMatchObject({
      status: "connected",
      identity: { peerId: "player-canonical", role: "player" },
      peers: [{ peerId: "host" }, { peerId: "player-canonical" }]
    });
    expect(messages).toMatchObject([{ type: "ready", sender: { id: "host" } }]);
    expect(JSON.parse(socket.sent[0])).toMatchObject({ type: "ping", matchId: "room-1" });
    await transport.disconnect();
  });

  it("does not confirm a shared run start until the gateway echoes the canonical host message", async () => {
    vi.stubGlobal("window", { location: { href: "https://game.test/" } });
    const socket = new FakeWebSocket();
    const transport = createWebSocketTransport({
      roomId: "room-ack",
      fetch: vi.fn(async () => new Response(JSON.stringify({
        ticket: "a".repeat(24),
        expiresAt: "2026-08-27T00:00:30.000Z",
        roomId: "room-ack",
        peerId: "host",
        role: "host",
        path: "/api/rooms/realtime",
        protocol: "last-ignition-coop-v2"
      }), { status: 201, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch,
      webSocketFactory: () => {
        queueMicrotask(() => socket.receive({
          type: "welcome",
          roomId: "room-ack",
          peerId: "host",
          role: "host",
          displayName: "K-27"
        }));
        return socket;
      },
      sessionToken: () => "player-session"
    });
    await transport.connect("coop:room-ack");

    const runStart = {
      type: "run-start" as const,
      protocolVersion: 2 as const,
      matchId: "room-ack",
      sender: { id: "host", role: "host" as const, displayName: "K-27" },
      sentAt: 10,
      runId: "run-ack",
      stageId: "restore-ring",
      startedAt: 10
    };
    let confirmed = false;
    const publish = transport.publish(runStart).then(() => {
      confirmed = true;
    });
    await Promise.resolve();

    expect(confirmed).toBe(false);
    expect(JSON.parse(socket.sent[0])).toMatchObject({ type: "run-start", runId: "run-ack" });

    socket.receive(runStart);
    await publish;
    expect(confirmed).toBe(true);
    await transport.disconnect();
  });

  it("rejects a shared run start when the gateway never acknowledges it", async () => {
    vi.stubGlobal("window", { location: { href: "https://game.test/" } });
    const socket = new FakeWebSocket();
    const transport = createWebSocketTransport({
      roomId: "room-timeout",
      fetch: vi.fn(async () => new Response(JSON.stringify({
        ticket: "b".repeat(24),
        expiresAt: "2026-08-27T00:00:30.000Z",
        roomId: "room-timeout",
        peerId: "host",
        role: "host",
        path: "/api/rooms/realtime",
        protocol: "last-ignition-coop-v2"
      }), { status: 201, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch,
      webSocketFactory: () => {
        queueMicrotask(() => socket.receive({
          type: "welcome",
          roomId: "room-timeout",
          peerId: "host",
          role: "host",
          displayName: "K-27"
        }));
        return socket;
      },
      sessionToken: () => "player-session",
      runStartAckTimeoutMs: 5
    });
    await transport.connect("coop:room-timeout");

    await expect(transport.publish({
      type: "run-start",
      protocolVersion: 2,
      matchId: "room-timeout",
      sender: { id: "host", role: "host", displayName: "K-27" },
      sentAt: 10,
      runId: "run-timeout",
      stageId: "restore-ring",
      startedAt: 10
    })).rejects.toThrow("coop_run_start_ack_timeout");

    expect(JSON.parse(socket.sent[0])).toMatchObject({
      type: "run-start",
      runId: "run-timeout"
    });
    await transport.disconnect();
  });
});
