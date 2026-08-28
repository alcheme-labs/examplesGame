import { describe, expect, it, vi } from "vitest";

import {
  LOCAL_ROOM_DIRECTORY_STORAGE_KEY,
  createInviteUrl,
  createLocalRoomDirectory,
  normalizeRoomCode,
  normalizeRoomCodeInput,
  readRoomCodeFromUrl,
  type RoomStorageLike
} from "./localRoomDirectory";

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

describe("local room directory", () => {
  it("normalizes room codes for safe invite URLs", () => {
    expect(normalizeRoomCode(" room 001 / test ")).toBe("room-001-test");
    expect(normalizeRoomCode("   ")).toBeNull();
  });

  it("accepts typed room codes, numeric codes, and pasted invite links", () => {
    expect(normalizeRoomCodeInput("123456")).toBe("123456");
    expect(normalizeRoomCodeInput(" room-alpha-42 ")).toBe("room-alpha-42");
    expect(normalizeRoomCodeInput("https://game.example/play?voice=alcheme&alchemeRoomId=room-alpha-42")).toBe("room-alpha-42");
    expect(normalizeRoomCodeInput("https://game.example/play?room=987654")).toBe("987654");
    expect(normalizeRoomCodeInput("!!!")).toBeNull();
  });

  it("persists recent rooms newest first and caps the list", () => {
    const storage = createMemoryStorage();
    const directory = createLocalRoomDirectory(storage);

    for (let index = 0; index < 10; index += 1) {
      directory.rememberRoom({
        roomId: `room-${index}`,
        createdAt: index + 1,
        lastJoinedAt: index + 1,
        source: "local"
      });
    }

    const snapshot = directory.listRooms();
    expect(snapshot.remoteListStatus).toBe("unavailable");
    expect(snapshot.rooms).toHaveLength(8);
    expect(snapshot.rooms[0]?.roomId).toBe("room-9");
    expect(snapshot.rooms[0]?.playerLimit).toBe(3);
    expect(storage.values.has(LOCAL_ROOM_DIRECTORY_STORAGE_KEY)).toBe(true);
  });

  it("normalizes old room records to the three-player limit", () => {
    const storage = createMemoryStorage();
    storage.setItem(
      LOCAL_ROOM_DIRECTORY_STORAGE_KEY,
      JSON.stringify([
        {
          roomId: "room-old",
          label: "Old Room",
          createdAt: 1,
          lastJoinedAt: 2,
          source: "local",
          playerLimit: 2
        }
      ])
    );

    const snapshot = createLocalRoomDirectory(storage).listRooms();

    expect(snapshot.rooms[0]?.playerLimit).toBe(3);
  });

  it("creates Alcheme invite URLs while preserving explicit config", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.12345);
    const invite = createInviteUrl({
      baseUrl: "http://127.0.0.1:4173/?voice=mock&foo=bar",
      roomId: "test-room",
      apiBaseUrl: "http://127.0.0.1:4000/api/v1",
      externalAppId: "last-ignition",
      roomType: "party"
    });
    const url = new URL(invite);

    expect(url.searchParams.get("voice")).toBe("alcheme");
    expect(url.searchParams.get("alchemeRoomId")).toBe("test-room");
    expect(url.searchParams.get("alchemeApi")).toBe("http://127.0.0.1:4000/api/v1");
    expect(url.searchParams.get("alchemeApp")).toBe("last-ignition");
    expect(url.searchParams.get("alchemeRoomType")).toBe("party");
    expect(url.searchParams.get("coopTransport")).toBeNull();
    expect(url.searchParams.get("alchemeVoiceProvider")).toBeNull();
    expect(url.searchParams.get("foo")).toBe("bar");
  });

  it("does not inject local development endpoints or a different transport into production invites", () => {
    const invite = createInviteUrl({
      baseUrl: "https://game-demo.alcheme.site/?alchemeRoomId=room-production",
      roomId: "room-production"
    });
    const url = new URL(invite);

    expect(url.origin).toBe("https://game-demo.alcheme.site");
    expect(url.searchParams.get("alchemeRoomId")).toBe("room-production");
    expect(url.searchParams.get("alchemeApi")).toBeNull();
    expect(url.searchParams.get("coopTransport")).toBeNull();
    expect(url.searchParams.get("alchemeVoiceProvider")).toBeNull();
  });

  it("reads room code from invite query params", () => {
    expect(readRoomCodeFromUrl("?alchemeRoomId=room-abc")).toBe("room-abc");
  });

  it("exposes unavailable remote room refresh without inventing global rooms", async () => {
    const storage = createMemoryStorage();
    const directory = createLocalRoomDirectory(storage);
    directory.rememberRoom({
      roomId: "room-local",
      createdAt: 1,
      lastJoinedAt: 2,
      source: "local"
    });

    const snapshot = await directory.refreshRemoteRooms();
    expect(snapshot.remoteListStatus).toBe("unavailable");
    expect(snapshot.rooms.map((room) => room.roomId)).toEqual(["room-local"]);
  });
});
