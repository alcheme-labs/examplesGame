import type { GameRoomRecord, RoomDirectory, RoomDirectorySnapshot } from "./roomTypes";

export const LOCAL_ROOM_DIRECTORY_STORAGE_KEY = "last-ignition.recentRooms";
const MAX_RECENT_ROOMS = 8;
const ROOM_PLAYER_LIMIT = 3;

export interface RoomStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createLocalRoomDirectory(
  storage: RoomStorageLike | null = resolveBrowserStorage()
): RoomDirectory {
  return {
    listRooms(): RoomDirectorySnapshot {
      return {
        remoteListStatus: "unavailable",
        rooms: readRooms(storage)
      };
    },
    async refreshRemoteRooms() {
      return {
        remoteListStatus: "unavailable",
        rooms: readRooms(storage)
      };
    },
    rememberRoom(room) {
      const normalized = normalizeRoomCode(room.roomId);
      if (!normalized) {
        throw new Error("Invalid room code");
      }

      const now = normalizeTimestamp(room.lastJoinedAt || room.createdAt || Date.now());
      const record: GameRoomRecord = {
        roomId: normalized,
        label: room.label?.trim() || formatRoomLabel(normalized),
        createdAt: normalizeTimestamp(room.createdAt || now),
        lastJoinedAt: now,
        updatedAt: normalizeOptionalTimestamp(room.updatedAt),
        expiresAt: normalizeOptionalTimestamp(room.expiresAt),
        playerCount: normalizeOptionalPlayerCount(room.playerCount),
        source: room.source,
        playerLimit: ROOM_PLAYER_LIMIT
      };
      const nextRooms = [
        record,
        ...readRooms(storage).filter((existing) => existing.roomId !== normalized)
      ].slice(0, MAX_RECENT_ROOMS);
      writeRooms(storage, nextRooms);
      return record;
    },
    forgetRoom(roomId) {
      const normalized = normalizeRoomCode(roomId);
      if (!normalized) {
        return;
      }
      writeRooms(storage, readRooms(storage).filter((room) => room.roomId !== normalized));
    }
  };
}

export function normalizeRoomCode(value: string | null | undefined) {
  if (!value) {
    return null;
  }
  const normalized = value
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return normalized || null;
}

export function normalizeRoomCodeInput(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const pastedRoomId = extractRoomCodeFromPastedInvite(trimmed);
  if (pastedRoomId !== undefined) {
    return pastedRoomId;
  }

  return normalizeRoomCode(trimmed);
}

export function createRoomCode(now = Date.now()) {
  return `room-${Math.max(0, Math.floor(now)).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function readRoomCodeFromUrl(search = typeof window === "undefined" ? "" : window.location.search) {
  return normalizeRoomCode(new URLSearchParams(search).get("alchemeRoomId"));
}

export function createInviteUrl(input: {
  baseUrl: string;
  roomId: string;
  apiBaseUrl?: string | null;
  externalAppId?: string | null;
  roomType?: string | null;
  coopTransport?: string | null;
  voiceProvider?: string | null;
}) {
  const roomId = normalizeRoomCode(input.roomId);
  if (!roomId) {
    throw new Error("Invalid room code");
  }

  const url = new URL(input.baseUrl);
  url.searchParams.set("voice", "alcheme");
  url.searchParams.set("alchemeRoomId", roomId);
  url.searchParams.set("alchemeApi", input.apiBaseUrl || url.searchParams.get("alchemeApi") || "http://127.0.0.1:4000/api/v1");
  url.searchParams.set("alchemeApp", input.externalAppId || url.searchParams.get("alchemeApp") || "last-ignition");
  url.searchParams.set("alchemeRoomType", input.roomType || url.searchParams.get("alchemeRoomType") || "party");
  url.searchParams.set("coopTransport", input.coopTransport || url.searchParams.get("coopTransport") || "relay");
  url.searchParams.set("alchemeVoiceProvider", input.voiceProvider || url.searchParams.get("alchemeVoiceProvider") || "stub");
  return url.toString();
}

function readRooms(storage: RoomStorageLike | null) {
  if (!storage) {
    return [];
  }
  try {
    const parsed = JSON.parse(storage.getItem(LOCAL_ROOM_DIRECTORY_STORAGE_KEY) ?? "[]") as Partial<GameRoomRecord>[];
    return parsed
      .map(normalizeRoomRecord)
      .filter((room): room is GameRoomRecord => Boolean(room))
      .sort((a, b) => b.lastJoinedAt - a.lastJoinedAt)
      .slice(0, MAX_RECENT_ROOMS);
  } catch {
    return [];
  }
}

function writeRooms(storage: RoomStorageLike | null, rooms: GameRoomRecord[]) {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(LOCAL_ROOM_DIRECTORY_STORAGE_KEY, JSON.stringify(rooms));
  } catch {
    storage.removeItem(LOCAL_ROOM_DIRECTORY_STORAGE_KEY);
  }
}

function extractRoomCodeFromPastedInvite(value: string) {
  if (value.startsWith("?")) {
    return normalizeRoomCode(readRoomParam(new URLSearchParams(value)));
  }

  try {
    const url = new URL(value);
    return normalizeRoomCode(readRoomParam(url.searchParams));
  } catch {
    return undefined;
  }
}

function readRoomParam(params: URLSearchParams) {
  return params.get("alchemeRoomId") ?? params.get("room");
}

function normalizeRoomRecord(room: Partial<GameRoomRecord>): GameRoomRecord | null {
  const roomId = normalizeRoomCode(room.roomId);
  if (!roomId) {
    return null;
  }
  const record: GameRoomRecord = {
    roomId,
    label: room.label?.trim() || formatRoomLabel(roomId),
    createdAt: normalizeTimestamp(room.createdAt),
    lastJoinedAt: normalizeTimestamp(room.lastJoinedAt || room.createdAt),
    updatedAt: normalizeOptionalTimestamp(room.updatedAt),
    expiresAt: normalizeOptionalTimestamp(room.expiresAt),
    playerCount: normalizeOptionalPlayerCount(room.playerCount),
    source: room.source === "invite" || room.source === "remote" ? room.source : "local",
    playerLimit: ROOM_PLAYER_LIMIT
  };
  return record;
}

function formatRoomLabel(roomId: string) {
  return roomId.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function normalizeTimestamp(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : Date.now();
}

function normalizeOptionalTimestamp(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : undefined;
}

function normalizeOptionalPlayerCount(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return undefined;
  }
  return Math.max(0, Math.min(ROOM_PLAYER_LIMIT, Math.round(value)));
}

function resolveBrowserStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
