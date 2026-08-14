export const COOP_ROOM_CAPACITY = 3;

export type CoopRoomPhase = "lobby" | "loading" | "combat" | "summary" | "closed";
export type CoopRoomRole = "host" | "player";
export type CoopRoomSlotIndex = 0 | 1 | 2;

export interface CoopRoomPlayer {
  peerId: string;
  slotIndex: CoopRoomSlotIndex;
  role: CoopRoomRole;
  displayName: string;
  walletAddress?: string;
  connectionStatus: "online" | "reconnecting" | "offline";
  ready: boolean;
  joinedAt: number;
  lastSeenAt: number;
}

export interface CoopRoomState {
  roomId: string;
  capacity: typeof COOP_ROOM_CAPACITY;
  hostPeerId: string;
  selectedStageId: string;
  phase: CoopRoomPhase;
  players: CoopRoomPlayer[];
  createdAt: number;
  updatedAt: number;
}

export interface CoopRoomLeaveResult {
  room: CoopRoomState;
  transition: "none" | "abandoned";
}

export function createCoopRoomState(input: {
  roomId: string;
  hostPeerId: string;
  selectedStageId: string;
  now: number;
  hostDisplayName?: string;
  hostWalletAddress?: string;
}): CoopRoomState {
  const peerId = normalizeRequiredId(input.hostPeerId, "hostPeerId");
  return {
    roomId: normalizeRequiredId(input.roomId, "roomId"),
    capacity: COOP_ROOM_CAPACITY,
    hostPeerId: peerId,
    selectedStageId: normalizeRequiredId(input.selectedStageId, "selectedStageId"),
    phase: "lobby",
    players: [
      createRoomPlayer({
        peerId,
        displayName: input.hostDisplayName ?? peerId,
        walletAddress: input.hostWalletAddress,
        slotIndex: 0,
        role: "host",
        now: input.now
      })
    ],
    createdAt: normalizeTimestamp(input.now),
    updatedAt: normalizeTimestamp(input.now)
  };
}

export function joinCoopRoomState(
  room: CoopRoomState,
  input: {
    peerId: string;
    displayName?: string;
    walletAddress?: string;
    now: number;
  }
): CoopRoomState {
  const peerId = normalizeRequiredId(input.peerId, "peerId");
  const existing = room.players.find((player) => player.peerId === peerId);
  const now = normalizeTimestamp(input.now);

  if (existing) {
    ensureExistingPeerCanReconnect(room);
    return {
      ...room,
      players: room.players.map((player) =>
        player.peerId === peerId
          ? {
              ...player,
              displayName: input.displayName?.trim() || player.displayName,
              walletAddress: input.walletAddress ?? player.walletAddress,
              connectionStatus: "online",
              lastSeenAt: now
            }
          : player
      ),
      updatedAt: now
    };
  }

  ensureNewPeerCanJoin(room);

  if (room.players.length >= COOP_ROOM_CAPACITY) {
    throw new Error("Co-op room is full");
  }

  const slotIndex = nextOpenSlot(room.players);
  return normalizeRoomSlots({
    ...room,
    players: [
      ...room.players,
      createRoomPlayer({
        peerId,
        displayName: input.displayName?.trim() || peerId,
        walletAddress: input.walletAddress,
        slotIndex,
        role: "player",
        now
      })
    ],
    updatedAt: now
  });
}

export function setCoopRoomReady(room: CoopRoomState, peerId: string, ready: boolean, now: number): CoopRoomState {
  const normalizedPeerId = normalizeRequiredId(peerId, "peerId");
  if (!room.players.some((player) => player.peerId === normalizedPeerId)) {
    throw new Error("Peer is not in the co-op room");
  }

  return {
    ...room,
    players: room.players.map((player) =>
      player.peerId === normalizedPeerId
        ? {
            ...player,
            ready,
            lastSeenAt: normalizeTimestamp(now)
          }
        : player
    ),
    updatedAt: normalizeTimestamp(now)
  };
}

export function setCoopRoomPhase(room: CoopRoomState, phase: CoopRoomPhase, now: number): CoopRoomState {
  return {
    ...room,
    phase,
    updatedAt: normalizeTimestamp(now)
  };
}

export function leaveCoopRoomState(room: CoopRoomState, peerId: string, now: number): CoopRoomLeaveResult {
  const normalizedPeerId = normalizeRequiredId(peerId, "peerId");
  const isHostLeaving = normalizedPeerId === room.hostPeerId;
  const updatedAt = normalizeTimestamp(now);

  if (isHostLeaving && room.phase === "combat") {
    return {
      room: {
        ...room,
        phase: "summary",
        updatedAt
      },
      transition: "abandoned"
    };
  }

  const remainingPlayers = room.players.filter((player) => player.peerId !== normalizedPeerId);

  if (remainingPlayers.length === 0) {
    return {
      room: {
        ...room,
        hostPeerId: "",
        phase: "closed",
        players: [],
        updatedAt
      },
      transition: "none"
    };
  }

  const hostPeerId = isHostLeaving
    ? [...remainingPlayers].sort((a, b) => a.joinedAt - b.joinedAt)[0]!.peerId
    : room.hostPeerId;

  return {
    room: normalizeRoomSlots({
      ...room,
      hostPeerId,
      players: remainingPlayers.map((player) => ({
        ...player,
        role: player.peerId === hostPeerId ? "host" : "player"
      })),
      updatedAt
    }),
    transition: "none"
  };
}

function createRoomPlayer(input: {
  peerId: string;
  slotIndex: CoopRoomSlotIndex;
  role: CoopRoomRole;
  displayName: string;
  walletAddress?: string;
  now: number;
}): CoopRoomPlayer {
  const now = normalizeTimestamp(input.now);
  return {
    peerId: input.peerId,
    slotIndex: input.slotIndex,
    role: input.role,
    displayName: input.displayName,
    walletAddress: input.walletAddress,
    connectionStatus: "online",
    ready: false,
    joinedAt: now,
    lastSeenAt: now
  };
}

function ensureNewPeerCanJoin(room: CoopRoomState) {
  if (room.phase === "combat") {
    throw new Error("Co-op room is already in combat");
  }

  if (room.phase === "closed" || room.phase === "summary") {
    throw new Error("Co-op room is not joinable");
  }
}

function ensureExistingPeerCanReconnect(room: CoopRoomState) {
  if (room.phase === "closed" || room.phase === "summary") {
    throw new Error("Co-op room is not joinable");
  }
}

function nextOpenSlot(players: CoopRoomPlayer[]): CoopRoomSlotIndex {
  const usedSlots = new Set(players.map((player) => player.slotIndex));
  for (const slot of [0, 1, 2] as const) {
    if (!usedSlots.has(slot)) {
      return slot;
    }
  }

  throw new Error("Co-op room is full");
}

function normalizeRoomSlots(room: CoopRoomState): CoopRoomState {
  const orderedPlayers = [...room.players].sort((a, b) => {
    if (a.peerId === room.hostPeerId) {
      return -1;
    }
    if (b.peerId === room.hostPeerId) {
      return 1;
    }
    return a.joinedAt - b.joinedAt;
  });

  return {
    ...room,
    players: orderedPlayers.map((player, index) => ({
      ...player,
      slotIndex: index as CoopRoomSlotIndex,
      role: player.peerId === room.hostPeerId ? "host" : "player"
    }))
  };
}

function normalizeRequiredId(value: string, label: string) {
  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`Invalid ${label}`);
  }
  return normalized;
}

function normalizeTimestamp(value: number) {
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : Date.now();
}
