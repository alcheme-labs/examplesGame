import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createAlchemeVoiceRoomAdapter,
  readAlchemeVoiceConfigFromBrowser,
  type AlchemeVoiceProviderClient
} from "./alchemeVoiceRoomAdapter";

const ROOM_KEY = "external:last-ignition:party:coop-restore-ring";

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => body,
    text: async () => JSON.stringify(body)
  } as Response;
}

describe("alcheme voice room adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads an optional browser room-claim endpoint for server-signed mode", () => {
    vi.stubGlobal("window", {
      location: {
        search: "?voice=alcheme&alchemeRoomClaimEndpoint=%2Fapi%2Falcheme-room-claim&alchemeParentCircleId=130"
      },
      localStorage: {
        getItem: vi.fn(() => null),
        setItem: vi.fn()
      }
    });

    expect(readAlchemeVoiceConfigFromBrowser()).toMatchObject({
      appRoomClaimEndpoint: "/api/alcheme-room-claim",
      parentCircleId: 130
    });
  });

  it("resolves an external room, creates a communication session, joins voice, mutes, and leaves", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      if (url.endsWith("/communication/rooms/resolve")) {
        return jsonResponse({ room: { roomKey: ROOM_KEY } });
      }
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/members`)) {
        return jsonResponse({ member: { walletPubkey: "wallet-111", roomKey: ROOM_KEY } });
      }
      if (url.endsWith("/communication/sessions")) {
        return jsonResponse({ communicationAccessToken: "comm-token" });
      }
      if (url.endsWith("/voice/sessions")) {
        return jsonResponse({
          session: {
            id: "voice_1",
            roomKey: ROOM_KEY,
            provider: "livekit",
            providerRoomId: "alcheme_voice_1",
            status: "active"
          }
        });
      }
      return jsonResponse({
        token: {
          provider: "livekit",
          url: "wss://voice.example.test",
          token: "provider-token",
          providerRoomId: "alcheme_voice_1",
          canPublishAudio: true,
          canSubscribe: true
        }
      });
    });
    const providerConnection = {
      leave: vi.fn(async () => undefined),
      setMicrophoneMuted: vi.fn(async () => undefined),
      dataChannel: {
        publishData: vi.fn(async () => undefined),
        subscribeData: vi.fn(() => () => undefined)
      },
      getParticipants: vi.fn(() => [
        {
          walletPubkey: "wallet-111",
          displayName: "K-27",
          speaking: true,
          muted: false
        }
      ])
    };
    const providerClient: AlchemeVoiceProviderClient = {
      join: vi.fn(async () => providerConnection)
    };
    const adapter = createAlchemeVoiceRoomAdapter({
      apiBaseUrl: "https://api.example.test/api/v1",
      externalAppId: "last-ignition",
      roomType: "party",
      wallet: {
        publicKey: "wallet-111",
        signMessage: vi.fn(async () => new Uint8Array([1, 2, 3]))
      },
      providerClient,
      fetch: fetchImpl as unknown as typeof fetch,
      ttlSec: 600
    });

    const connection = await adapter.joinRoom({
      roomId: "coop-restore-ring",
      participantId: "k27-local",
      displayName: "K-27"
    });

    expect(calls.map((call) => call.url)).toEqual([
      "https://api.example.test/api/v1/communication/rooms/resolve",
      `https://api.example.test/api/v1/communication/rooms/${encodeURIComponent(ROOM_KEY)}/members`,
      "https://api.example.test/api/v1/communication/sessions",
      "https://api.example.test/api/v1/voice/sessions",
      "https://api.example.test/api/v1/voice/sessions/voice_1/token"
    ]);
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "coop-restore-ring",
      walletPubkey: "wallet-111",
      metadata: {
        capabilities: {
          sourceMaterialSubmission: true
        }
      }
    });
    expect(JSON.parse(String(calls[1].init.body))).toMatchObject({
      walletPubkey: "wallet-111",
      appRoomClaim: null
    });
    expect(JSON.parse(String(calls[2].init.body))).toMatchObject({
      walletPubkey: "wallet-111",
      roomKey: ROOM_KEY,
      signature: "AQID"
    });
    expect(providerClient.join).toHaveBeenCalledWith({
      provider: "livekit",
      url: "wss://voice.example.test",
      token: "provider-token",
      providerRoomId: "alcheme_voice_1",
      canPublishAudio: true,
      canSubscribe: true
    });
    expect(connection.getSnapshot()).toMatchObject({
      provider: "livekit",
      roomId: "coop-restore-ring",
      status: "connected",
      participants: [
        {
          id: "k27-local",
          displayName: "K-27",
          isLocal: true,
          isSpeaking: true
        }
      ]
    });
    expect((connection as any).communicationSession).toEqual({
      roomKey: ROOM_KEY,
      communicationAccessToken: "comm-token"
    });
    expect(connection.dataChannel).toBe(providerConnection.dataChannel);

    await connection.setMuted(true);
    expect(providerConnection.setMicrophoneMuted).toHaveBeenCalledWith(true);
    expect(connection.getSnapshot().isMuted).toBe(true);

    await connection.leave();
    expect(providerConnection.leave).toHaveBeenCalled();
    expect(connection.getSnapshot().status).toBe("left");
  });

  it("surfaces Alcheme API errors instead of reporting a connected room", async () => {
    const adapter = createAlchemeVoiceRoomAdapter({
      apiBaseUrl: "https://api.example.test/api/v1",
      externalAppId: "last-ignition",
      roomType: "party",
      wallet: {
        publicKey: "wallet-111",
        signMessage: vi.fn(async () => new Uint8Array([1]))
      },
      providerClient: {
        join: vi.fn()
      },
      fetch: vi.fn(async () => ({
        ok: false,
        status: 401,
        json: async () => ({
          error: "session_signature_required",
          message: "session signature required"
        }),
        text: async () => "session_signature_required"
      })) as unknown as typeof fetch
    });

    await expect(adapter.joinRoom({
      roomId: "coop-restore-ring",
      participantId: "k27-local",
      displayName: "K-27"
    })).rejects.toMatchObject({
      status: 401,
      code: "session_signature_required"
    });
  });
});
