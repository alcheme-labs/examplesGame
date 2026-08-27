import {
  signAppRoomClaim,
  signKnowledgeContextClaim,
  signSourceMaterialStatusClaim,
  signSourceSubmissionClaim,
  type ExternalAppServerSigner
} from "@alcheme/sdk/server";

import { normalizeRoomCode } from "../game/rooms/localRoomDirectory";

const DIRECTORY_ROOM_ID = "last-ignition-room-directory";
const DEFAULT_ROOM_TTL_MS = 10 * 60 * 1000;
const DEFAULT_CLAIM_TTL_SEC = 300;
const PLAYER_LIMIT = 3;

type SourceOriginType = "communication_message" | "voice_recap" | "external_summary";
type EvidencePrivacyClass = "public" | "circle_only" | "reviewer_only" | "sealed";
type LifecycleStatus = "nominated" | "submitted" | "review_pending";

export interface ThinAppServerOptions {
  externalAppId: string;
  roomType: string;
  signer: ExternalAppServerSigner;
  allowedCircleIds: number[];
  serverKeyVersion?: string;
  claimTtlSec?: number;
  roomTtlMs?: number;
  now?: () => number;
  nonce?: () => string;
  authorizeRequest?: (request: Request) => Promise<{ walletPubkey: string }> | { walletPubkey: string };
}

export interface ThinRoomRecord {
  roomId: string;
  label: string;
  stageId: string;
  hostWalletPubkey: string;
  playerLimit: 3;
  players: ThinRoomPlayer[];
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

export interface ThinRoomPlayer {
  walletPubkey: string;
  displayName: string;
  role: "host" | "member";
  joinedAt: number;
}

export function createThinAppServer(options: ThinAppServerOptions) {
  const config = normalizeOptions(options);
  const rooms = new Map<string, ThinRoomRecord>();

  const listRooms = () => {
    pruneExpiredRooms(rooms, config.now());
    return Array.from(rooms.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(toPublicRoom);
  };

  const createRoom = (body: unknown) => {
    const input = readObject(body);
    const roomId = normalizeRequiredRoomId(input.roomId ?? randomRoomId(config.now));
    const hostWalletPubkey = readRequiredString(input.hostWalletPubkey, "hostWalletPubkey");
    const now = config.now();
    const existing = rooms.get(roomId);
    if (existing && existing.expiresAt > now) {
      if (existing.hostWalletPubkey !== hostWalletPubkey) {
        throw httpError(409, "room_id_taken", "Room id is already owned by another host.");
      }
      existing.label = readOptionalString(input.label) ?? existing.label;
      existing.stageId = readRequiredString(input.stageId, "stageId");
      existing.updatedAt = now;
      existing.expiresAt = now + config.roomTtlMs;
      return existing;
    }
    const room: ThinRoomRecord = {
      roomId,
      label: readOptionalString(input.label) ?? formatRoomLabel(roomId),
      stageId: readRequiredString(input.stageId, "stageId"),
      hostWalletPubkey,
      playerLimit: PLAYER_LIMIT,
      players: [
        {
          walletPubkey: hostWalletPubkey,
          displayName: readOptionalString(input.hostDisplayName) ?? "Host",
          role: "host",
          joinedAt: now
        }
      ],
      createdAt: now,
      updatedAt: now,
      expiresAt: now + config.roomTtlMs
    };
    rooms.set(roomId, room);
    return room;
  };

  const joinRoom = (body: unknown) => {
    const input = readObject(body);
    const room = requireRoom(rooms, input.roomId, config.now());
    const walletPubkey = readRequiredString(input.walletPubkey, "walletPubkey");
    const existing = room.players.find((player) => player.walletPubkey === walletPubkey);
    if (existing) {
      room.updatedAt = config.now();
      return room;
    }
    if (room.players.length >= PLAYER_LIMIT) {
      throw httpError(409, "room_full", "Room is already full.");
    }
    room.players.push({
      walletPubkey,
      displayName: readOptionalString(input.displayName) ?? `Player ${room.players.length + 1}`,
      role: "member",
      joinedAt: config.now()
    });
    room.updatedAt = config.now();
    room.expiresAt = room.updatedAt + config.roomTtlMs;
    return room;
  };

  const leaveRoom = (body: unknown) => {
    const input = readObject(body);
    const room = requireRoom(rooms, input.roomId, config.now());
    const walletPubkey = readRequiredString(input.walletPubkey, "walletPubkey");
    const member = requireRoomMember(rooms, room.roomId, walletPubkey, config.now());
    if (member.role === "host") {
      rooms.delete(room.roomId);
      return { left: true, roomId: room.roomId, closed: true, room: null };
    }
    room.players = room.players.filter((player) => player.walletPubkey !== walletPubkey);
    room.updatedAt = config.now();
    room.expiresAt = room.updatedAt + config.roomTtlMs;
    return { left: true, roomId: room.roomId, closed: false, room: toPublicRoom(room) };
  };

  const closeRoomForHost = (roomIdValue: unknown, walletPubkeyValue: unknown) => {
    const roomId = normalizeRequiredRoomId(roomIdValue);
    const walletPubkey = readRequiredString(walletPubkeyValue, "walletPubkey");
    const room = rooms.get(roomId);
    if (!room || room.hostWalletPubkey !== walletPubkey) {
      return false;
    }
    rooms.delete(roomId);
    return true;
  };

  const getRoomMember = (roomId: string, walletPubkey: string) => {
    const member = requireRoomMember(rooms, roomId, walletPubkey, config.now());
    return { ...member };
  };

  const signRoomClaim = async (body: unknown) => {
    const input = readObject(body);
    assertAppAndRoomType(config, input.externalAppId, input.roomType);
    const externalRoomId = normalizeRequiredRoomId(input.externalRoomId);
    const walletPubkey = readRequiredString(input.walletPubkey, "walletPubkey");
    const role = externalRoomId === DIRECTORY_ROOM_ID
      ? "member"
      : requireRoomMember(rooms, externalRoomId, walletPubkey, config.now()).role;

    return signAppRoomClaim({
      serverKeyVersion: config.serverKeyVersion,
      externalAppId: config.externalAppId,
      roomType: config.roomType,
      externalRoomId,
      walletPubkeys: [walletPubkey],
      roles: { [walletPubkey]: role },
      expiresAt: claimExpiresAt(config),
      nonce: config.nonce()
    }, config.signer);
  };

  const signSourceClaim = async (body: unknown) => {
    const input = readObject(body);
    assertApp(config, input.appId);
    const roomKey = readRequiredString(input.roomKey, "roomKey");
    const roomId = readExternalRoomIdFromRoomKey(roomKey, config);
    const submittedByPubkey = readRequiredString(input.submittedByPubkey, "submittedByPubkey");
    requireRoomMember(rooms, roomId, submittedByPubkey, config.now());
    const targetCircleId = readAllowedCircleId(config, input.targetCircleId);

    return signSourceSubmissionClaim({
      serverKeyVersion: config.serverKeyVersion,
      externalAppId: config.externalAppId,
      roomKey,
      originType: readSourceOriginType(input.originType),
      originRef: readRequiredString(input.originRef, "originRef"),
      targetCircleId,
      summaryText: readRequiredString(input.summaryText, "summaryText"),
      evidencePrivacyClass: readEvidencePrivacyClass(input.evidencePrivacyClass),
      requestedLifecycleStatus: readOptionalLifecycleStatus(input.requestedLifecycleStatus),
      submittedByPubkey,
      expiresAt: claimExpiresAt(config),
      nonce: config.nonce()
    }, config.signer);
  };

  const signSourceStatusClaim = async (body: unknown) => {
    const input = readObject(body);
    assertApp(config, input.appId);
    return signSourceMaterialStatusClaim({
      serverKeyVersion: config.serverKeyVersion,
      externalAppId: config.externalAppId,
      sourceMaterialId: readOptionalPositiveInteger(input.sourceMaterialId, "sourceMaterialId"),
      originType: input.originType === undefined ? null : readSourceOriginType(input.originType),
      originRef: readOptionalString(input.originRef),
      expiresAt: claimExpiresAt(config),
      nonce: config.nonce()
    }, config.signer);
  };

  const signKnowledgeClaim = async (body: unknown) => {
    const input = readObject(body);
    assertApp(config, input.appId);
    const roomKey = readRequiredString(input.roomKey, "roomKey");
    const roomId = readExternalRoomIdFromRoomKey(roomKey, config);
    const walletPubkey = readOptionalString(input.walletPubkey);
    const purpose = readRequiredString(input.purpose, "purpose");
    if (walletPubkey) {
      requireRoomMember(rooms, roomId, walletPubkey, config.now());
    } else if (roomId !== "community-public" || purpose !== "game_community_public") {
      readRequiredString(input.walletPubkey, "walletPubkey");
    }
    const circleId = readAllowedCircleId(config, input.circleId);
    if (input.requestedCapability !== undefined && input.requestedCapability !== "knowledge_context") {
      throw httpError(400, "invalid_requested_capability", "requestedCapability must be knowledge_context.");
    }

    return signKnowledgeContextClaim({
      serverKeyVersion: config.serverKeyVersion,
      externalAppId: config.externalAppId,
      roomKey,
      circleId,
      walletPubkey,
      purpose,
      expiresAt: claimExpiresAt(config),
      nonce: config.nonce()
    }, config.signer);
  };

  return {
    listRooms,
    createRoom,
    joinRoom,
    leaveRoom,
    closeRoomForHost,
    getRoomMember,
    signRoomClaim,
    signSourceClaim,
    signSourceStatusClaim,
    signKnowledgeClaim,
    async handleRequest(request: Request): Promise<Response> {
      try {
        if (request.method === "OPTIONS") {
          return jsonResponse({ ok: true });
        }
        const path = new URL(request.url).pathname;
        if (request.method === "GET" && path === "/api/rooms") {
          return jsonResponse({ rooms: listRooms() });
        }
        if (request.method === "POST" && path === "/api/rooms/create") {
          const body = await authorizeBody(request, await readJsonBody(request), "hostWalletPubkey", config);
          return jsonResponse({ room: toPublicRoom(createRoom(body)) }, 201);
        }
        if (request.method === "POST" && path === "/api/rooms/join") {
          const body = await authorizeBody(request, await readJsonBody(request), "walletPubkey", config);
          return jsonResponse({ room: toPublicRoom(joinRoom(body)) });
        }
        if (request.method === "POST" && path === "/api/rooms/leave") {
          const body = await authorizeBody(request, await readJsonBody(request), "walletPubkey", config);
          return jsonResponse(leaveRoom(body));
        }
        if (request.method === "POST" && path === "/api/alcheme-room-claim") {
          const body = await authorizeBody(request, await readJsonBody(request), "walletPubkey", config);
          return jsonResponse(await signRoomClaim(body));
        }
        if (request.method === "POST" && path === "/api/alcheme-source-submission-claim") {
          const body = await authorizeBody(request, await readJsonBody(request), "submittedByPubkey", config);
          return jsonResponse(await signSourceClaim(body));
        }
        if (request.method === "POST" && path === "/api/alcheme-source-material-status-claim") {
          await authorizeRequest(request, config);
          return jsonResponse(await signSourceStatusClaim(await readJsonBody(request)));
        }
        if (request.method === "POST" && path === "/api/alcheme-knowledge-context-claim") {
          const body = await authorizeBody(request, await readJsonBody(request), "walletPubkey", config);
          return jsonResponse(await signKnowledgeClaim(body));
        }
        return jsonResponse({ error: "route_not_found", message: "Route not found." }, 404);
      } catch (error) {
        return errorResponse(error);
      }
    }
  };
}

function normalizeOptions(options: ThinAppServerOptions) {
  if (!options.allowedCircleIds.length) {
    throw new Error("allowedCircleIds_required");
  }
  return {
    externalAppId: readRequiredString(options.externalAppId, "externalAppId"),
    roomType: readRequiredString(options.roomType, "roomType").toLowerCase(),
    signer: options.signer,
    allowedCircleIds: new Set(options.allowedCircleIds.map((id) => readPositiveInteger(id, "allowedCircleId"))),
    serverKeyVersion: readOptionalString(options.serverKeyVersion),
    claimTtlSec: options.claimTtlSec ?? DEFAULT_CLAIM_TTL_SEC,
    roomTtlMs: options.roomTtlMs ?? DEFAULT_ROOM_TTL_MS,
    now: options.now ?? (() => Date.now()),
    nonce: options.nonce ?? (() => globalThis.crypto.randomUUID()),
    authorizeRequest: options.authorizeRequest
  };
}

async function authorizeBody(
  request: Request,
  body: unknown,
  walletField: string,
  config: ReturnType<typeof normalizeOptions>
) {
  const input = readObject(body);
  const session = await authorizeRequest(request, config);
  if (!session) {
    return input;
  }
  const requestedWallet = readOptionalString(input[walletField]);
  if (requestedWallet && requestedWallet !== session.walletPubkey) {
    throw httpError(403, "player_session_wallet_mismatch", "Request wallet does not match player session.");
  }
  return {
    ...input,
    [walletField]: session.walletPubkey
  };
}

async function authorizeRequest(request: Request, config: ReturnType<typeof normalizeOptions>) {
  return config.authorizeRequest ? await config.authorizeRequest(request) : null;
}

function requireRoom(
  rooms: Map<string, ThinRoomRecord>,
  value: unknown,
  now: number
) {
  const roomId = normalizeRequiredRoomId(value);
  const room = rooms.get(roomId);
  if (!room || room.expiresAt <= now) {
    rooms.delete(roomId);
    throw httpError(404, "room_not_found", "Room was not found.");
  }
  return room;
}

function requireRoomMember(
  rooms: Map<string, ThinRoomRecord>,
  roomId: string,
  walletPubkey: string,
  now: number
) {
  const room = requireRoom(rooms, roomId, now);
  const member = room.players.find((player) => player.walletPubkey === walletPubkey);
  if (!member) {
    throw httpError(403, "room_membership_required", "Wallet is not a member of this room.");
  }
  return member;
}

function pruneExpiredRooms(rooms: Map<string, ThinRoomRecord>, now: number) {
  for (const [roomId, room] of rooms.entries()) {
    if (room.expiresAt <= now) {
      rooms.delete(roomId);
    }
  }
}

function toPublicRoom(room: ThinRoomRecord) {
  return {
    roomId: room.roomId,
    label: room.label,
    stageId: room.stageId,
    hostWalletPubkey: room.hostWalletPubkey,
    playerLimit: room.playerLimit,
    playerCount: room.players.length,
    players: room.players.map((player) => ({
      walletPubkey: player.walletPubkey,
      displayName: player.displayName,
      role: player.role,
      joinedAt: player.joinedAt
    })),
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    expiresAt: room.expiresAt
  };
}

async function readJsonBody(request: Request) {
  try {
    return await request.json();
  } catch {
    throw httpError(400, "invalid_json", "Request body must be JSON.");
  }
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json"
    }
  });
}

function errorResponse(error: unknown) {
  const candidate = error as { status?: unknown; code?: unknown; message?: unknown } | null;
  const status = typeof candidate?.status === "number" ? candidate.status : 500;
  const code = typeof candidate?.code === "string" ? candidate.code : "thin_app_server_error";
  const message = typeof candidate?.message === "string" ? candidate.message : "Thin app server failed.";
  return jsonResponse({ error: code, message }, status);
}

function httpError(status: number, code: string, message: string) {
  const error = new Error(message) as Error & { status: number; code: string };
  error.status = status;
  error.code = code;
  return error;
}

function assertApp(config: ReturnType<typeof normalizeOptions>, value: unknown) {
  if (value !== config.externalAppId) {
    throw httpError(403, "external_app_mismatch", "Request app id does not match this server.");
  }
}

function assertAppAndRoomType(config: ReturnType<typeof normalizeOptions>, appId: unknown, roomType: unknown) {
  assertApp(config, appId);
  if (typeof roomType !== "string" || roomType.trim().toLowerCase() !== config.roomType) {
    throw httpError(403, "room_type_mismatch", "Request room type does not match this server.");
  }
}

function readExternalRoomIdFromRoomKey(roomKey: string, config: ReturnType<typeof normalizeOptions>) {
  const prefix = `external:${config.externalAppId}:${config.roomType}:`;
  if (!roomKey.startsWith(prefix)) {
    throw httpError(403, "external_room_scope_mismatch", "Room key does not belong to this game server.");
  }
  return normalizeRequiredRoomId(roomKey.slice(prefix.length));
}

function readAllowedCircleId(config: ReturnType<typeof normalizeOptions>, value: unknown) {
  const circleId = readPositiveInteger(value, "circleId");
  if (!config.allowedCircleIds.has(circleId)) {
    throw httpError(403, "circle_not_allowed", "Circle is not allowed for this game server.");
  }
  return circleId;
}

function readSourceOriginType(value: unknown): SourceOriginType {
  if (value === "communication_message" || value === "voice_recap" || value === "external_summary") {
    return value;
  }
  throw httpError(400, "invalid_origin_type", "Invalid SourceMaterial originType.");
}

function readEvidencePrivacyClass(value: unknown): EvidencePrivacyClass {
  if (value === "public" || value === "circle_only" || value === "reviewer_only" || value === "sealed") {
    return value;
  }
  throw httpError(400, "invalid_evidence_privacy_class", "Invalid evidence privacy class.");
}

function readOptionalLifecycleStatus(value: unknown): LifecycleStatus | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (value === "nominated" || value === "submitted" || value === "review_pending") {
    return value;
  }
  throw httpError(400, "invalid_lifecycle_status", "Invalid requested lifecycle status.");
}

function normalizeRequiredRoomId(value: unknown) {
  const normalized = normalizeRoomCode(readRequiredString(value, "roomId"));
  if (!normalized) {
    throw httpError(400, "invalid_room_id", "Invalid room id.");
  }
  return normalized;
}

function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw httpError(400, "invalid_request_body", "Request body must be an object.");
  }
  return value as Record<string, unknown>;
}

function readRequiredString(value: unknown, field: string) {
  const normalized = readOptionalString(value);
  if (!normalized) {
    throw httpError(400, `${field}_required`, `${field} is required.`);
  }
  return normalized;
}

function readOptionalString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readPositiveInteger(value: unknown, field: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw httpError(400, `${field}_invalid`, `${field} must be a positive integer.`);
  }
  return value;
}

function readOptionalPositiveInteger(value: unknown, field: string) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  return readPositiveInteger(value, field);
}

function claimExpiresAt(config: ReturnType<typeof normalizeOptions>) {
  return new Date(config.now() + config.claimTtlSec * 1000).toISOString();
}

function randomRoomId(now: () => number) {
  return `room-${Math.max(0, Math.floor(now())).toString(36)}-${globalThis.crypto.randomUUID().slice(0, 4)}`;
}

function formatRoomLabel(roomId: string) {
  return roomId.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
