import { describe, expect, it, vi } from "vitest";

import { createLocalRoomDirectory, type RoomStorageLike } from "./localRoomDirectory";
import { createServerRoomDirectory } from "./serverRoomDirectory";

function memoryStorage(): RoomStorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key)
  };
}

describe("game-server room directory", () => {
  it("merges authoritative server presence into recent local rooms", async () => {
    const local = createLocalRoomDirectory(memoryStorage());
    local.rememberRoom({
      roomId: "room-alpha",
      label: "Old label",
      source: "local",
      createdAt: 100,
      lastJoinedAt: 100,
      playerCount: 1
    });
    const directory = createServerRoomDirectory({
      localDirectory: local,
      fetch: vi.fn(async () => new Response(JSON.stringify({
        rooms: [{
          roomId: "room-alpha",
          label: "Pressure Lab",
          stageId: "restore-ring",
          playerLimit: 3,
          playerCount: 2,
          createdAt: 100,
          updatedAt: 200,
          expiresAt: 1000
        }]
      }), { status: 200 })) as unknown as typeof fetch
    });

    const snapshot = await directory.refreshRemoteRooms();

    expect(snapshot.remoteListStatus).toBe("available");
    expect(snapshot.rooms).toEqual([expect.objectContaining({
      roomId: "room-alpha",
      label: "Pressure Lab",
      playerCount: 2,
      playerLimit: 3
    })]);
  });

  it("keeps local recent rooms when the server list fails", async () => {
    const local = createLocalRoomDirectory(memoryStorage());
    local.rememberRoom({ roomId: "room-local", source: "invite", createdAt: 100, lastJoinedAt: 100 });
    const directory = createServerRoomDirectory({
      localDirectory: local,
      fetch: vi.fn(async () => new Response("down", { status: 503 })) as unknown as typeof fetch
    });

    const snapshot = await directory.refreshRemoteRooms();

    expect(snapshot.remoteListStatus).toBe("failed");
    expect(snapshot.rooms[0]?.roomId).toBe("room-local");
  });
});
