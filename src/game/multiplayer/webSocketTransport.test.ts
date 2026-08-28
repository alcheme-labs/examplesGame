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
  afterEach(() => vi.unstubAllGlobals());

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
