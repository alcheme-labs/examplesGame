export const TEAM_REVIVE_REQUIRED_SECONDS = 2.4;
export const TEAM_REVIVE_RADIUS = 54;
export const TEAM_REVIVE_HULL_RATIO = 0.45;

export type TeamPlayerStatus = "alive" | "downed";

export interface TeamPlayerState {
  id: string;
  displayName: string;
  x: number;
  y: number;
  hull: number;
  maxHull: number;
  heat?: number;
  isLocal?: boolean;
  isAlive: boolean;
  status: TeamPlayerStatus;
  reviveProgress: number;
}

export interface TeamState {
  localPeerId: string;
  players: TeamPlayerState[];
}

export interface RadiusTarget {
  x: number;
  y: number;
  radius: number;
}

export function createTeamState(input: {
  localPeerId: string;
  players: Array<
    Omit<TeamPlayerState, "isAlive" | "status" | "reviveProgress"> &
      { isAlive?: boolean; status?: TeamPlayerStatus; reviveProgress?: number }
  >;
}): TeamState {
  const playersById = new Map<string, TeamPlayerState>();
  for (const player of input.players) {
    const normalized = normalizePlayer(player, input.localPeerId);
    playersById.set(normalized.id, normalized);
  }

  return {
    localPeerId: input.localPeerId,
    players: [...playersById.values()]
  };
}

export function upsertTeamPlayer(
  state: TeamState,
  player: Omit<TeamPlayerState, "isAlive" | "status" | "reviveProgress"> &
    { isAlive?: boolean; status?: TeamPlayerStatus; reviveProgress?: number }
): TeamState {
  const normalized = normalizePlayer(player, state.localPeerId);
  const players = state.players.some((entry) => entry.id === normalized.id)
    ? state.players.map((entry) => (entry.id === normalized.id ? normalized : entry))
    : [...state.players, normalized];

  return {
    ...state,
    players
  };
}

export function countLivingPlayersWithin(state: TeamState, target: RadiusTarget) {
  return state.players.filter((player) => player.isAlive && distance(player, target) <= target.radius).length;
}

export function isAnyLivingPlayerWithin(state: TeamState, target: RadiusTarget) {
  return countLivingPlayersWithin(state, target) > 0;
}

export function getNearestLivingPlayer(state: TeamState, point: { x: number; y: number }) {
  return state.players
    .filter((player) => player.isAlive)
    .map((player) => ({ player, distance: distance(player, point) }))
    .sort((a, b) => a.distance - b.distance)[0]?.player ?? null;
}

export function isTeamDefeated(state: TeamState) {
  return state.players.length > 0 && state.players.every((player) => !player.isAlive || player.status === "downed");
}

export function tickTeamRevives(
  state: TeamState,
  input: {
    deltaSeconds: number;
    activeReviverIds: string[];
    radius?: number;
    requiredSeconds?: number;
    reviveHullRatio?: number;
  }
): TeamState {
  const radius = normalizePositive(input.radius, TEAM_REVIVE_RADIUS);
  const requiredSeconds = normalizePositive(input.requiredSeconds, TEAM_REVIVE_REQUIRED_SECONDS);
  const reviveHullRatio = PhaserClampLike(
    typeof input.reviveHullRatio === "number" && Number.isFinite(input.reviveHullRatio)
      ? input.reviveHullRatio
      : TEAM_REVIVE_HULL_RATIO,
    0.01,
    1
  );
  const activeReviverIds = new Set(input.activeReviverIds);

  const players: TeamPlayerState[] = state.players.map((target) => {
    if (target.status !== "downed") {
      return target.reviveProgress === 0 ? target : { ...target, reviveProgress: 0 };
    }

    const rescuer = state.players.find((player) => (
      player.id !== target.id &&
      activeReviverIds.has(player.id) &&
      player.isAlive &&
      player.status === "alive" &&
      distance(player, target) <= radius
    ));

    if (!rescuer) {
      return target.reviveProgress === 0 ? target : { ...target, reviveProgress: 0 };
    }

    const reviveProgress = Math.min(requiredSeconds, target.reviveProgress + Math.max(0, input.deltaSeconds));
    if (reviveProgress < requiredSeconds) {
      return {
        ...target,
        reviveProgress
      };
    }

    return {
      ...target,
      hull: Math.max(1, Math.round(target.maxHull * reviveHullRatio)),
      status: "alive",
      isAlive: true,
      reviveProgress: 0
    };
  });

  return {
    ...state,
    players
  };
}

function normalizePlayer(
  player: Omit<TeamPlayerState, "isAlive" | "status" | "reviveProgress"> &
    { isAlive?: boolean; status?: TeamPlayerStatus; reviveProgress?: number },
  localPeerId: string
): TeamPlayerState {
  const maxHull = normalizePositive(player.maxHull, 100);
  const hull = Math.min(maxHull, Math.max(0, normalizeFinite(player.hull, maxHull)));
  const status: TeamPlayerStatus =
    player.status === "downed" || hull <= 0 || player.isAlive === false ? "downed" : "alive";
  const normalizedHull = status === "downed" ? 0 : hull;

  return {
    ...player,
    x: normalizeFinite(player.x, 0),
    y: normalizeFinite(player.y, 0),
    hull: normalizedHull,
    maxHull,
    isLocal: player.id === localPeerId,
    isAlive: status === "alive",
    status,
    reviveProgress:
      status === "downed"
        ? Math.max(0, normalizeFinite(player.reviveProgress, 0))
        : 0
  };
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function normalizeFinite(value: number | undefined, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizePositive(value: number | undefined, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

function PhaserClampLike(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
