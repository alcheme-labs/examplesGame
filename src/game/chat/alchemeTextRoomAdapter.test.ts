import { describe, expect, it, vi } from "vitest";

import { createAlchemeTextRoomAdapter } from "./alchemeTextRoomAdapter";

const ROOM_KEY = "external:last-ignition:party:coop-restore-ring";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body)
  } as Response;
}

describe("alcheme text room adapter", () => {
  it("joins an external room, lists messages, and sends a signed text message", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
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
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages?limit=25`)) {
        return jsonResponse({
          messages: [
            {
              envelopeId: "message-1",
              senderPubkey: "remote-wallet",
              senderHandle: "Morrow",
              text: "Hold the left gate.",
              clientTimestamp: "2026-05-15T16:00:00.000Z",
              lamport: 1,
              metadata: { runId: "run-previous" }
            },
            {
              envelopeId: "relay-message",
              senderPubkey: "remote-wallet",
              senderHandle: "Last Ignition Relay",
              text: "Last Ignition gameplay relay",
              clientTimestamp: "2026-05-15T16:00:00.500Z",
              lamport: 2,
              metadata: {
                lastIgnitionRelay: {
                  kind: "last-ignition-relay-message",
                  version: 1,
                  topic: "coop:coop-restore-ring",
                  message: {
                    type: "ready",
                    protocolVersion: 2,
                    matchId: "coop-restore-ring",
                    sender: { id: "player-two", role: "player" },
                    sentAt: 1,
                    ready: true
                  }
                }
              }
            }
          ]
        });
      }
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages`)) {
        return jsonResponse({
          message: {
            envelopeId: "message-2",
            senderPubkey: "wallet-111",
            senderHandle: "K-27",
            text: "Right gate stable.",
            clientTimestamp: "2026-05-15T16:00:01.000Z",
            lamport: 2,
            metadata: { runId: "run-current" }
          }
        }, 201);
      }
      return jsonResponse({ error: "unexpected_route" }, 404);
    });
    const messageSourceSubmitter = vi.fn(async (input: { roomId: string; envelopeIds: string[] }) => input.envelopeIds.map((envelopeId) => ({
      ok: true as const,
      envelopeId,
      sourceMaterialId: 91,
      lifecycleStatus: "submitted",
      circleId: 130,
      originRef: envelopeId,
      deduplicated: false
    })));
    const adapter = createAlchemeTextRoomAdapter({
      apiBaseUrl: "https://api.example.test/api/v1",
      externalAppId: "last-ignition",
      roomType: "party",
      parentCircleId: 130,
      contributionGrant: () => ({
        externalAppId: "last-ignition",
        circleId: 130,
        grantExpiresAt: "2026-05-15T18:00:00.000Z"
      }),
      messageMetadata: () => ({ runId: "run-current" }),
      messageSourceSubmitter,
      wallet: {
        publicKey: "wallet-111",
        signMessage: vi.fn(async () => new Uint8Array([1, 2, 3]))
      },
      fetch: fetchImpl as unknown as typeof fetch
    });

    const connection = await adapter.joinRoom({
      roomId: "coop-restore-ring",
      displayName: "K-27"
    });

    expect(connection.getSnapshot()).toMatchObject({
      provider: "alcheme",
      roomId: "coop-restore-ring",
      roomKey: ROOM_KEY,
      status: "connected",
      messages: [
        {
          senderHandle: "Morrow",
          text: "Hold the left gate.",
          runId: "run-previous",
          isLocal: false
        }
      ]
    });
    expect(connection.getSnapshot().messages.map((message) => message.text)).not.toContain("Last Ignition gameplay relay");

    const sent = await connection.sendText("  Right gate stable.  ");
    expect(sent.messages.map((message) => message.text)).toEqual([
      "Hold the left gate.",
      "Right gate stable."
    ]);

    const sendCall = calls.find((call) => call.url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages`));
    expect(JSON.parse(String(sendCall?.init.body))).toMatchObject({
      text: "Right gate stable.",
      senderHandle: "K-27",
      senderPubkey: "wallet-111",
      metadata: expect.objectContaining({
        runId: "run-current"
      })
    });
    expect(sent.messages.at(-1)).toMatchObject({ runId: "run-current" });

    const sessionCall = calls.find((call) => call.url.endsWith("/communication/sessions"));
    expect(JSON.parse(String(sessionCall?.init.body))).toMatchObject({
      contributionGrant: {
        externalAppId: "last-ignition",
        circleId: 130
      }
    });
    const resolveCall = calls.find((call) => call.url.endsWith("/communication/rooms/resolve"));
    expect(JSON.parse(String(resolveCall?.init.body))).toMatchObject({
      metadata: {
        capabilities: {
          sourceMaterialSubmission: true
        }
      }
    });

    await expect(connection.submitSelectedMessages(["message-1"])).resolves.toMatchObject([
      { sourceMaterialId: 91 }
    ]);
    expect(messageSourceSubmitter).toHaveBeenCalledWith({
      roomId: "coop-restore-ring",
      envelopeIds: ["message-1"]
    });
  });
});
