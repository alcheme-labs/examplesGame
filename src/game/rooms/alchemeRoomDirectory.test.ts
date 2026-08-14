import { describe, expect, it, vi } from "vitest";

import { createAlchemeRoomDirectory } from "./alchemeRoomDirectory";
import { createLocalRoomDirectory, type RoomStorageLike } from "./localRoomDirectory";

const ROOM_KEY = "external:last-ignition:party:last-ignition-room-directory";

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => body,
    text: async () => JSON.stringify(body)
  } as Response;
}

function errorResponse(status: number, body: unknown) {
  return {
    ok: false,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body)
  } as Response;
}

function createMemoryStorage(): RoomStorageLike & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    }
  };
}

function createDirectory(
  fetchImpl: typeof fetch,
  storage = createMemoryStorage(),
  now = 1_000_000,
  appRoomClaim?: Parameters<typeof createAlchemeRoomDirectory>[0]["appRoomClaim"]
) {
  return createAlchemeRoomDirectory({
    apiBaseUrl: "https://api.example.test/api/v1",
    externalAppId: "last-ignition",
    roomType: "party",
    wallet: {
      publicKey: "wallet-111",
      signMessage: vi.fn(async () => new Uint8Array([1, 2, 3]))
    },
    fetch: fetchImpl,
    appRoomClaim,
    localDirectory: createLocalRoomDirectory(storage),
    now: () => now
  });
}

describe("Alcheme room directory", () => {
  it("announces host rooms into a hidden directory room and refreshes remote records", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const messages: any[] = [];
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
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages`)) {
        const body = JSON.parse(String(init.body));
        messages.push({
          envelopeId: `msg-${messages.length + 1}`,
          senderPubkey: body.senderPubkey,
          senderHandle: body.senderHandle,
          text: body.text,
          metadata: body.metadata,
          clientTimestamp: body.clientTimestamp,
          lamport: messages.length + 1
        });
        return jsonResponse({ message: messages[messages.length - 1] });
      }
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages?limit=100`)) {
        return jsonResponse({ messages });
      }
      throw new Error(`unexpected request: ${url}`);
    }) as unknown as typeof fetch;
    const directory = createDirectory(fetchImpl);
    const record = directory.rememberRoom({
      roomId: "room-alpha",
      createdAt: 900_000,
      lastJoinedAt: 900_000,
      source: "local",
      playerCount: 1
    });

    await directory.announceRoom?.(record);
    const snapshot = await directory.refreshRemoteRooms();

    expect(calls.map((call) => call.url)).toContain("https://api.example.test/api/v1/communication/rooms/resolve");
    expect(messages[0]?.metadata?.lastIgnitionRoom).toMatchObject({
      kind: "last-ignition-room-ad",
      version: 1,
      roomId: "room-alpha",
      playerLimit: 3,
      playerCount: 1
    });
    expect(snapshot.remoteListStatus).toBe("available");
    expect(snapshot.rooms.find((room) => room.roomId === "room-alpha")).toMatchObject({
      roomId: "room-alpha",
      playerLimit: 3,
      playerCount: 1
    });
  });

  it("passes appRoomClaim through hidden directory room resolve and member sync", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const claims = [
      { payload: "signed-directory-claim-1", signature: "directory-signature-1" },
      { payload: "signed-directory-claim-2", signature: "directory-signature-2" }
    ];
    let claimIndex = 0;
    const claimProvider = vi.fn(async (input) => {
      expect(input).toEqual({
        externalAppId: "last-ignition",
        roomType: "party",
        externalRoomId: "last-ignition-room-directory",
        walletPubkey: "wallet-111"
      });
      return claims[claimIndex++]!;
    });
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
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages?limit=100`)) {
        return jsonResponse({ messages: [] });
      }
      throw new Error(`unexpected request: ${url}`);
    }) as unknown as typeof fetch;

    await createDirectory(fetchImpl, createMemoryStorage(), 1_000_000, claimProvider).refreshRemoteRooms();

    expect(claimProvider).toHaveBeenCalledTimes(2);
    const resolveCall = calls.find((call) => call.url.endsWith("/communication/rooms/resolve"));
    expect(JSON.parse(String(resolveCall?.init.body))).toMatchObject({
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "last-ignition-room-directory",
      walletPubkey: "wallet-111",
      appRoomClaim: claims[0]
    });
    const memberCall = calls.find((call) => call.url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/members`));
    expect(JSON.parse(String(memberCall?.init.body))).toMatchObject({
      walletPubkey: "wallet-111",
      appRoomClaim: claims[1]
    });
  });

  it("filters malformed and expired remote ads", async () => {
    const messages = [
      {
        envelopeId: "expired",
        metadata: {
          lastIgnitionRoom: {
            kind: "last-ignition-room-ad",
            version: 1,
            roomId: "room-expired",
            label: "Expired",
            playerLimit: 3,
            playerCount: 1,
            createdAt: 1,
            updatedAt: 1,
            expiresAt: 999
          }
        },
        lamport: 1
      },
      {
        envelopeId: "valid",
        metadata: {
          lastIgnitionRoom: {
            kind: "last-ignition-room-ad",
            version: 1,
            roomId: "room-valid",
            label: "Valid",
            playerLimit: 3,
            playerCount: 2,
            createdAt: 900_000,
            updatedAt: 950_000,
            expiresAt: 1_050_000
          }
        },
        lamport: 2
      },
      {
        envelopeId: "unsafe-room-id",
        metadata: {
          lastIgnitionRoom: {
            kind: "last-ignition-room-ad",
            version: 1,
            roomId: "room unsafe / id",
            label: "Unsafe",
            playerLimit: 3,
            playerCount: 1,
            createdAt: 900_000,
            updatedAt: 980_000,
            expiresAt: 1_050_000
          }
        },
        lamport: 3
      },
      {
        envelopeId: "bad",
        metadata: {
          lastIgnitionRoom: {
            kind: "not-a-room",
            roomId: "room-bad"
          }
        },
        lamport: 4
      }
    ];
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith("/communication/rooms/resolve")) {
        return jsonResponse({ room: { roomKey: ROOM_KEY } });
      }
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/members`)) {
        return jsonResponse({ member: { walletPubkey: "wallet-111", roomKey: ROOM_KEY } });
      }
      if (url.endsWith("/communication/sessions")) {
        return jsonResponse({ communicationAccessToken: "comm-token" });
      }
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages?limit=100`)) {
        return jsonResponse({ messages });
      }
      throw new Error(`unexpected request: ${url}`);
    }) as unknown as typeof fetch;
    const snapshot = await createDirectory(fetchImpl).refreshRemoteRooms();

    expect(snapshot.remoteListStatus).toBe("available");
    expect(snapshot.rooms.map((room) => room.roomId)).toEqual(["room-valid"]);
    expect(snapshot.rooms[0]).toMatchObject({ playerCount: 2, source: "remote" });
  });

  it("keeps the newest duplicate room ad independent of message order", async () => {
    const messages = [
      {
        envelopeId: "newer",
        metadata: {
          lastIgnitionRoom: {
            kind: "last-ignition-room-ad",
            version: 1,
            roomId: "room-duplicate",
            label: "Room Duplicate",
            playerLimit: 3,
            playerCount: 2,
            createdAt: 900_000,
            updatedAt: 980_000,
            expiresAt: 1_100_000
          }
        },
        lamport: 2
      },
      {
        envelopeId: "older",
        metadata: {
          lastIgnitionRoom: {
            kind: "last-ignition-room-ad",
            version: 1,
            roomId: "room-duplicate",
            label: "Room Duplicate",
            playerLimit: 3,
            playerCount: 1,
            createdAt: 900_000,
            updatedAt: 950_000,
            expiresAt: 1_100_000
          }
        },
        lamport: 1
      }
    ];
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith("/communication/rooms/resolve")) {
        return jsonResponse({ room: { roomKey: ROOM_KEY } });
      }
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/members`)) {
        return jsonResponse({ member: { walletPubkey: "wallet-111", roomKey: ROOM_KEY } });
      }
      if (url.endsWith("/communication/sessions")) {
        return jsonResponse({ communicationAccessToken: "comm-token" });
      }
      if (url.endsWith(`/communication/rooms/${encodeURIComponent(ROOM_KEY)}/messages?limit=100`)) {
        return jsonResponse({ messages });
      }
      throw new Error(`unexpected request: ${url}`);
    }) as unknown as typeof fetch;

    const snapshot = await createDirectory(fetchImpl).refreshRemoteRooms();

    expect(snapshot.rooms).toHaveLength(1);
    expect(snapshot.rooms[0]).toMatchObject({
      roomId: "room-duplicate",
      playerCount: 2,
      updatedAt: 980_000
    });
  });

  it("marks remote refresh as failed without losing local rooms", async () => {
    const storage = createMemoryStorage();
    const fetchImpl = vi.fn(async () => errorResponse(500, { error: "down" })) as unknown as typeof fetch;
    const directory = createDirectory(fetchImpl, storage);
    directory.rememberRoom({
      roomId: "room-local",
      createdAt: 1,
      lastJoinedAt: 2,
      source: "local"
    });

    const snapshot = await directory.refreshRemoteRooms();

    expect(snapshot.remoteListStatus).toBe("failed");
    expect(snapshot.rooms.map((room) => room.roomId)).toEqual(["room-local"]);
  });
});
