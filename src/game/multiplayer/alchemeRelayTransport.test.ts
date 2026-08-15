import { describe, expect, it, vi } from "vitest";

import { COOP_PROTOCOL_VERSION, type CoopMessage } from "./protocol";
import { createAlchemeRelayTransport } from "./alchemeRelayTransport";

const ROOM_KEY = "external:last-ignition:party:room-relay";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body)
  } as Response;
}

function readyMessage(peerId = "player-two"): CoopMessage {
  return {
    type: "ready",
    protocolVersion: COOP_PROTOCOL_VERSION,
    matchId: "room-relay",
    sender: {
      id: peerId,
      role: "player",
      displayName: "Morrow"
    },
    sentAt: 1000,
    ready: true
  };
}

function createFetchHarness(input: {
  messages?: any[];
  failAckList?: boolean;
} = {}) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const messages = [...(input.messages ?? [])];
  const fetchImpl = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.endsWith("/communication/rooms/resolve")) {
      return jsonResponse({ room: { roomKey: ROOM_KEY } });
    }
    if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/members`)) {
      return jsonResponse({ member: { roomKey: ROOM_KEY, walletPubkey: "wallet-111" } });
    }
    if (url.endsWith("/communication/sessions")) {
      return jsonResponse({ communicationAccessToken: "comm-token" });
    }
    if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages`)) {
      const body = JSON.parse(String(init.body));
      const message = {
        envelopeId: `message-${messages.length + 1}`,
        senderPubkey: body.senderPubkey ?? "wallet-111",
        senderHandle: body.senderHandle,
        text: body.text,
        metadata: body.metadata,
        clientTimestamp: "2026-06-26T00:00:00.000Z",
        lamport: messages.length + 1
      };
      messages.push(message);
      return jsonResponse({ message }, 201);
    }
    if (url.includes(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages?limit=`)) {
      if (input.failAckList) {
        return jsonResponse({ error: "list_failed" }, 500);
      }
      return jsonResponse({ messages });
    }
    return jsonResponse({ error: `unexpected ${url}` }, 404);
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls, messages };
}

function createTransport(
  fetchImpl: typeof fetch,
  appRoomClaim?: Parameters<typeof createAlchemeRelayTransport>[0]["appRoomClaim"],
  communicationSession?: Parameters<typeof createAlchemeRelayTransport>[0]["communicationSession"]
) {
  return createAlchemeRelayTransport({
    apiBaseUrl: "https://api.example.test/api/v1",
    externalAppId: "last-ignition",
    roomType: "party",
    externalRoomId: "room-relay",
    wallet: {
      publicKey: "wallet-111",
      signMessage: vi.fn(async () => new Uint8Array([1, 2, 3]))
    },
    fetch: fetchImpl,
    appRoomClaim,
    communicationSession,
    pollIntervalMs: 0,
    now: () => 1000
  });
}

describe("Alcheme relay transport", () => {
  it("joins a communication room, writes an ack, and only connects after reading the ack back", async () => {
    const { fetchImpl, calls } = createFetchHarness();
    const transport = createTransport(fetchImpl);

    await transport.connect("coop:room-relay");

    expect(transport.kind).toBe("alcheme-relay");
    expect(transport.status).toBe("connected");
    expect(calls.map((call) => call.url)).toContain("https://api.example.test/api/v1/communication/rooms/resolve");
    const sendCall = calls.find((call) => call.url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages`));
    expect(JSON.parse(String(sendCall?.init.body))).toMatchObject({
      senderHandle: "Last Ignition Relay",
      metadata: {
        lastIgnitionRelay: {
          kind: "last-ignition-relay-ack",
          version: 1,
          topic: "coop:room-relay",
          peerId: "wallet-111"
        }
      }
    });
  });

  it("passes appRoomClaim through room resolve and member sync for server-signed rooms", async () => {
    const claims = [
      { payload: "signed-room-claim-1", signature: "room-signature-1" },
      { payload: "signed-room-claim-2", signature: "room-signature-2" }
    ];
    let claimIndex = 0;
    const claimProvider = vi.fn(async (input) => {
      expect(input).toEqual({
        externalAppId: "last-ignition",
        roomType: "party",
        externalRoomId: "room-relay",
        walletPubkey: "wallet-111"
      });
      return claims[claimIndex++]!;
    });
    const { fetchImpl, calls } = createFetchHarness();
    const transport = createTransport(fetchImpl, claimProvider);

    await transport.connect("coop:room-relay");

    expect(claimProvider).toHaveBeenCalledTimes(2);
    const resolveCall = calls.find((call) => call.url.endsWith("/communication/rooms/resolve"));
    expect(JSON.parse(String(resolveCall?.init.body))).toMatchObject({
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "room-relay",
      walletPubkey: "wallet-111",
      appRoomClaim: claims[0]
    });
    const memberCall = calls.find((call) => call.url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/members`));
    expect(JSON.parse(String(memberCall?.init.body))).toMatchObject({
      walletPubkey: "wallet-111",
      appRoomClaim: claims[1]
    });
  });

  it("reuses the voice room communication session without another wallet session bootstrap", async () => {
    const { fetchImpl, calls } = createFetchHarness();
    const transport = createTransport(fetchImpl, undefined, {
      roomKey: ROOM_KEY,
      communicationAccessToken: "voice-comm-token"
    });

    await transport.connect("coop:room-relay");

    expect(transport.status).toBe("connected");
    expect(calls.some((call) => call.url.endsWith("/communication/sessions"))).toBe(false);
    expect(calls.some((call) => call.url.endsWith("/communication/rooms/resolve"))).toBe(false);
  });

  it("marks connect failed when relay ack cannot be read", async () => {
    const { fetchImpl } = createFetchHarness({ failAckList: true });
    const transport = createTransport(fetchImpl);

    await expect(transport.connect("coop:room-relay")).rejects.toThrow("Alcheme relay ack failed");
    expect(transport.status).toBe("failed");
  });

  it("uses a wider message list window so reconnect ack is not lost in a busy relay room", async () => {
    const { fetchImpl, calls } = createFetchHarness();
    const transport = createTransport(fetchImpl);

    await transport.connect("coop:room-relay");

    expect(calls.some((call) => call.url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages?limit=500`))).toBe(true);
  });

  it("publishes coop messages as relay metadata without exposing gameplay text", async () => {
    const { fetchImpl, messages } = createFetchHarness();
    const transport = createTransport(fetchImpl);
    await transport.connect("coop:room-relay");

    await transport.publish(readyMessage());

    expect(messages.at(-1)?.text).toBe("Last Ignition gameplay relay");
    expect(messages.at(-1)?.metadata?.lastIgnitionRelay).toMatchObject({
      kind: "last-ignition-relay-message",
      version: 1,
      topic: "coop:room-relay",
      message: readyMessage()
    });
  });

  it("dispatches valid relay messages for the current topic and filters invalid, duplicate, and other-topic messages", async () => {
    const inbound = {
      envelopeId: "valid-inbound",
      metadata: {
        lastIgnitionRelay: {
          kind: "last-ignition-relay-message",
          version: 1,
          topic: "coop:room-relay",
          message: readyMessage("player-three")
        }
      },
      lamport: 1
    };
    const otherTopic = {
      envelopeId: "other-topic",
      metadata: {
        lastIgnitionRelay: {
          kind: "last-ignition-relay-message",
          version: 1,
          topic: "coop:other-room",
          message: readyMessage("player-two")
        }
      },
      lamport: 2
    };
    const invalid = {
      envelopeId: "invalid",
      metadata: {
        lastIgnitionRelay: {
          kind: "last-ignition-relay-message",
          version: 1,
          topic: "coop:room-relay",
          message: { type: "ready", ready: true }
        }
      },
      lamport: 3
    };
    const { fetchImpl, messages } = createFetchHarness({ messages: [inbound, otherTopic, invalid] });
    const transport = createTransport(fetchImpl);
    const received: CoopMessage[] = [];
    transport.subscribe((event) => received.push(event.message));

    await transport.connect("coop:room-relay");
    messages.push({ ...inbound, envelopeId: "valid-inbound" });
    await transport.connect("coop:room-relay");

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      type: "ready",
      sender: { id: "player-three" }
    });
  });
});
