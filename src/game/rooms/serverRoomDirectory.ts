import type { GameRoomRecord, RoomDirectory, RoomDirectorySnapshot } from "./roomTypes";

export function createServerRoomDirectory(options: {
  localDirectory: RoomDirectory;
  fetch?: typeof fetch;
  endpoint?: string;
}): RoomDirectory {
  const fetchImpl = options.fetch ?? fetch;
  const endpoint = options.endpoint ?? "/api/rooms";
  let remoteRooms: GameRoomRecord[] = [];
  let remoteListStatus: RoomDirectorySnapshot["remoteListStatus"] = "unavailable";

  const snapshot = (): RoomDirectorySnapshot => ({
    remoteListStatus,
    rooms: mergeRooms(options.localDirectory.listRooms().rooms, remoteRooms)
  });

  return {
    listRooms: snapshot,
    async refreshRemoteRooms() {
      try {
        const response = await fetchImpl(endpoint, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`room_directory_failed:${response.status}`);
        const body = await response.json() as { rooms?: unknown };
        remoteRooms = Array.isArray(body.rooms)
          ? body.rooms.map(parseServerRoom).filter((room): room is GameRoomRecord => room !== null)
          : [];
        remoteListStatus = "available";
      } catch {
        remoteListStatus = "failed";
      }
      return snapshot();
    },
    rememberRoom(room) {
      return options.localDirectory.rememberRoom(room);
    },
    async announceRoom() {
      return await this.refreshRemoteRooms();
    },
    forgetRoom(roomId) {
      options.localDirectory.forgetRoom(roomId);
      remoteRooms = remoteRooms.filter((room) => room.roomId !== roomId);
    }
  };
}

function parseServerRoom(value: unknown): GameRoomRecord | null {
  const room = value as Record<string, unknown> | null;
  if (
    !room ||
    typeof room.roomId !== "string" ||
    typeof room.label !== "string" ||
    typeof room.createdAt !== "number" ||
    typeof room.updatedAt !== "number" ||
    typeof room.expiresAt !== "number" ||
    room.playerLimit !== 3 ||
    typeof room.playerCount !== "number" ||
    room.playerCount < 0 ||
    room.playerCount > 3
  ) {
    return null;
  }
  return {
    roomId: room.roomId,
    label: room.label,
    createdAt: room.createdAt,
    lastJoinedAt: room.updatedAt,
    updatedAt: room.updatedAt,
    expiresAt: room.expiresAt,
    playerCount: room.playerCount,
    source: "remote",
    playerLimit: 3
  };
}

function mergeRooms(local: GameRoomRecord[], remote: GameRoomRecord[]) {
  const byId = new Map(remote.map((room) => [room.roomId, room]));
  for (const room of local) {
    const serverRoom = byId.get(room.roomId);
    byId.set(room.roomId, serverRoom ? {
      ...room,
      label: serverRoom.label,
      playerCount: serverRoom.playerCount,
      updatedAt: serverRoom.updatedAt,
      expiresAt: serverRoom.expiresAt
    } : room);
  }
  return Array.from(byId.values())
    .sort((left, right) => (right.updatedAt ?? right.lastJoinedAt) - (left.updatedAt ?? left.lastJoinedAt))
    .slice(0, 12);
}
