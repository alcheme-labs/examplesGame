export type RoomDirectoryRemoteStatus = "available" | "unavailable" | "failed";

export interface GameRoomRecord {
  roomId: string;
  label: string;
  createdAt: number;
  lastJoinedAt: number;
  updatedAt?: number;
  expiresAt?: number;
  playerCount?: number;
  source: "local" | "invite" | "remote";
  playerLimit: 3;
}

export interface RoomDirectorySnapshot {
  remoteListStatus: RoomDirectoryRemoteStatus;
  rooms: GameRoomRecord[];
}

export interface RoomDirectory {
  listRooms(): RoomDirectorySnapshot;
  refreshRemoteRooms(): Promise<RoomDirectorySnapshot>;
  rememberRoom(room: Omit<GameRoomRecord, "label" | "playerLimit"> & { label?: string; playerLimit?: 3 }): GameRoomRecord;
  announceRoom?(room: GameRoomRecord): Promise<RoomDirectorySnapshot>;
  forgetRoom(roomId: string): void;
}
