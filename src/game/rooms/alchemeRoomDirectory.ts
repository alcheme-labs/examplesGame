import { createAlchemeGameChatClient, type WalletSigner } from "@alcheme/sdk/runtime/communication";

import {
  resolveAlchemeClaim,
  type AlchemeClaimResolver,
  type AlchemeRoomClaimInput
} from "../alcheme/claims";
import { createLocalRoomDirectory, normalizeRoomCode, type RoomStorageLike } from "./localRoomDirectory";
import type { GameRoomRecord, RoomDirectory, RoomDirectorySnapshot, RoomDirectoryRemoteStatus } from "./roomTypes";

const DIRECTORY_ROOM_ID = "last-ignition-room-directory";
const ROOM_AD_METADATA_KEY = "lastIgnitionRoom";
const ROOM_AD_KIND = "last-ignition-room-ad";
const ROOM_AD_VERSION = 1;
const ROOM_PLAYER_LIMIT = 3;
const DEFAULT_ROOM_AD_TTL_MS = 5 * 60 * 1000;

export interface AlchemeRoomDirectoryOptions {
  apiBaseUrl: string;
  externalAppId: string;
  roomType: string;
  wallet: WalletSigner;
  fetch?: typeof fetch;
  ttlSec?: number;
  parentCircleId?: number;
  appRoomClaim?: AlchemeClaimResolver<AlchemeRoomClaimInput>;
  localDirectory?: RoomDirectory;
  storage?: RoomStorageLike | null;
  now?: () => number;
}

export function createAlchemeRoomDirectory(options: AlchemeRoomDirectoryOptions): RoomDirectory {
  const localDirectory = options.localDirectory ?? createLocalRoomDirectory(options.storage);
  const apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
  const chatClient = createAlchemeGameChatClient({
    apiBaseUrl,
    wallet: options.wallet,
    fetch: options.fetch
  });
  const ttlSec = options.ttlSec ?? 7200;
  const now = options.now ?? (() => Date.now());
  let remoteRooms: GameRoomRecord[] = [];
  let remoteListStatus: RoomDirectoryRemoteStatus = "unavailable";
  let directoryRoomPromise: Promise<string> | null = null;

  const snapshot = (): RoomDirectorySnapshot => ({
    remoteListStatus,
    rooms: mergeRoomRecords(localDirectory.listRooms().rooms, remoteRooms)
  });

  const ensureDirectoryRoom = async () => {
    if (!directoryRoomPromise) {
      const claimInput = {
        externalAppId: options.externalAppId,
        roomType: options.roomType,
        externalRoomId: DIRECTORY_ROOM_ID,
        walletPubkey: options.wallet.publicKey
      };
      directoryRoomPromise = chatClient.joinExternalRoom({
        externalAppId: options.externalAppId,
        roomType: options.roomType,
        externalRoomId: DIRECTORY_ROOM_ID,
        parentCircleId: options.parentCircleId,
        ttlSec,
        walletPubkey: options.wallet.publicKey,
        appRoomClaim: options.appRoomClaim
          ? async () => {
              if (typeof options.appRoomClaim !== "function") {
                throw new Error("app_room_claim_factory_required");
              }
              const claim = await resolveAlchemeClaim(options.appRoomClaim, claimInput);
              if (!claim?.payload || !claim.signature) {
                throw new Error("app_room_claim_factory_returned_empty");
              }
              return claim;
            }
          : undefined,
        sessionTtlSec: ttlSec,
        sessionClientMeta: {
          client: "last-ignition",
          channel: "room-directory"
        },
        metadata: {
          client: "last-ignition",
          channel: "room-directory"
        }
      })
        .then((joined) => joined.room.roomKey as string)
        .catch((error) => {
          directoryRoomPromise = null;
          throw error;
        });
    }
    return directoryRoomPromise;
  };

  return {
    listRooms: snapshot,
    async refreshRemoteRooms() {
      try {
        const roomKey = await ensureDirectoryRoom();
        const messages = await chatClient.listRoomMessages(roomKey, { limit: 100 });
        remoteRooms = parseRemoteRooms(messages, now());
        remoteListStatus = "available";
      } catch {
        remoteListStatus = "failed";
      }
      return snapshot();
    },
    rememberRoom(room) {
      return localDirectory.rememberRoom(room);
    },
    async announceRoom(room) {
      try {
        const normalized = normalizeGameRoomRecord(room, now());
        if (!normalized) {
          throw new Error("Invalid room record");
        }
        const roomKey = await ensureDirectoryRoom();
        const payload = createRoomAdPayload(normalized, now());
        await chatClient.sendRoomMessage(roomKey, {
          text: `Last Ignition room available: ${payload.roomId}`,
          senderHandle: "Last Ignition",
          metadata: {
            [ROOM_AD_METADATA_KEY]: payload
          }
        });
        remoteRooms = mergeRoomRecords(remoteRooms, [payloadToRoomRecord(payload)]);
        remoteListStatus = "available";
      } catch {
        remoteListStatus = "failed";
      }
      return snapshot();
    },
    forgetRoom(roomId) {
      localDirectory.forgetRoom(roomId);
      const normalized = normalizeRoomCode(roomId);
      if (normalized) {
        remoteRooms = remoteRooms.filter((room) => room.roomId !== normalized);
      }
    }
  };
}

function parseRemoteRooms(messages: unknown[], now: number) {
  const parsed = messages
    .map((message) => parseRoomAdMessage(message, now))
    .filter((room): room is GameRoomRecord => Boolean(room));
  return mergeRoomRecords([], parsed);
}

function parseRoomAdMessage(message: any, now: number) {
  const payload = message?.metadata?.[ROOM_AD_METADATA_KEY];
  if (!isRoomAdPayload(payload)) {
    return null;
  }
  if (payload.expiresAt <= now) {
    return null;
  }
  return payloadToRoomRecord(payload);
}

function createRoomAdPayload(room: GameRoomRecord, now: number): RoomAdPayload {
  const updatedAt = room.updatedAt ?? now;
  return {
    kind: ROOM_AD_KIND,
    version: ROOM_AD_VERSION,
    roomId: room.roomId,
    label: room.label,
    playerLimit: ROOM_PLAYER_LIMIT,
    playerCount: normalizePlayerCount(room.playerCount ?? 1),
    createdAt: room.createdAt,
    updatedAt,
    expiresAt: Math.max(updatedAt + 1, now + DEFAULT_ROOM_AD_TTL_MS)
  };
}

function payloadToRoomRecord(payload: RoomAdPayload): GameRoomRecord {
  return {
    roomId: payload.roomId,
    label: payload.label,
    createdAt: payload.createdAt,
    lastJoinedAt: payload.updatedAt,
    updatedAt: payload.updatedAt,
    expiresAt: payload.expiresAt,
    playerCount: payload.playerCount,
    source: "remote",
    playerLimit: ROOM_PLAYER_LIMIT
  };
}

function normalizeGameRoomRecord(room: GameRoomRecord, now: number): GameRoomRecord | null {
  const roomId = normalizeRoomCode(room.roomId);
  if (!roomId) {
    return null;
  }
  return {
    roomId,
    label: room.label?.trim() || formatRoomLabel(roomId),
    createdAt: normalizeTimestamp(room.createdAt, now),
    lastJoinedAt: normalizeTimestamp(room.lastJoinedAt, now),
    updatedAt: normalizeTimestamp(room.updatedAt ?? room.lastJoinedAt, now),
    expiresAt: normalizeTimestamp(room.expiresAt ?? now + DEFAULT_ROOM_AD_TTL_MS, now + DEFAULT_ROOM_AD_TTL_MS),
    playerCount: normalizePlayerCount(room.playerCount ?? 1),
    source: room.source,
    playerLimit: ROOM_PLAYER_LIMIT
  };
}

function mergeRoomRecords(primary: GameRoomRecord[], secondary: GameRoomRecord[]) {
  const byId = new Map<string, GameRoomRecord>();
  for (const room of [...secondary, ...primary]) {
    const existing = byId.get(room.roomId);
    byId.set(room.roomId, existing ? mergeRoomRecord(existing, room) : room);
  }
  return Array.from(byId.values())
    .sort((a, b) => (b.updatedAt ?? b.lastJoinedAt) - (a.updatedAt ?? a.lastJoinedAt))
    .slice(0, 12);
}

function mergeRoomRecord(left: GameRoomRecord, right: GameRoomRecord): GameRoomRecord {
  const newer = getRoomTimestamp(right) >= getRoomTimestamp(left) ? right : left;
  const older = newer === right ? left : right;
  const local = isLocalRoomRecord(newer) ? newer : isLocalRoomRecord(older) ? older : null;
  const remote = newer.source === "remote" ? newer : older.source === "remote" ? older : null;
  const base = local ?? newer;
  const freshestPresence = [local, remote]
    .filter((room): room is GameRoomRecord => room !== null && room.playerCount !== undefined)
    .sort((a, b) => getRoomTimestamp(b) - getRoomTimestamp(a))[0];
  return {
    ...base,
    label: local?.label || remote?.label || formatRoomLabel(base.roomId),
    lastJoinedAt: Math.max(base.lastJoinedAt, remote?.lastJoinedAt ?? 0, local?.lastJoinedAt ?? 0),
    updatedAt: Math.max(base.updatedAt ?? base.lastJoinedAt, remote?.updatedAt ?? 0, local?.updatedAt ?? 0),
    expiresAt: remote?.expiresAt ?? local?.expiresAt,
    playerCount: freshestPresence?.playerCount,
    playerLimit: ROOM_PLAYER_LIMIT
  };
}

function isLocalRoomRecord(room: GameRoomRecord) {
  return room.source === "local" || room.source === "invite";
}

function getRoomTimestamp(room: GameRoomRecord) {
  return room.updatedAt ?? room.lastJoinedAt;
}

interface RoomAdPayload {
  kind: typeof ROOM_AD_KIND;
  version: typeof ROOM_AD_VERSION;
  roomId: string;
  label: string;
  playerLimit: 3;
  playerCount: number;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

function isRoomAdPayload(value: unknown): value is RoomAdPayload {
  const candidate = value as Partial<RoomAdPayload> | null;
  const roomId = normalizeRoomCode(candidate?.roomId);
  return Boolean(
    candidate &&
    candidate.kind === ROOM_AD_KIND &&
    candidate.version === ROOM_AD_VERSION &&
    roomId &&
    candidate.roomId === roomId &&
    candidate.playerLimit === ROOM_PLAYER_LIMIT &&
    typeof candidate.label === "string" &&
    isPositiveTimestamp(candidate.createdAt) &&
    isPositiveTimestamp(candidate.updatedAt) &&
    isPositiveTimestamp(candidate.expiresAt) &&
    typeof candidate.playerCount === "number" &&
    Number.isFinite(candidate.playerCount) &&
    candidate.playerCount >= 0 &&
    candidate.playerCount <= ROOM_PLAYER_LIMIT
  );
}

function normalizeTimestamp(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : Math.floor(fallback);
}

function isPositiveTimestamp(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function normalizePlayerCount(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(ROOM_PLAYER_LIMIT, Math.round(value)));
}

function formatRoomLabel(roomId: string) {
  return roomId.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
