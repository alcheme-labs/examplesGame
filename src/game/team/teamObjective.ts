export type TeamObjectiveKind =
  | "single-node"
  | "dual-balance"
  | "pickup-deliver"
  | "escort"
  | "sequential-nodes"
  | "hold-zone";

export function computeTeamChargeDelta(input: {
  deltaSeconds: number;
  playerCount: number;
  baseMultiplier: number;
}) {
  const playerCount = normalizeObjectivePlayerCount(input.playerCount);
  if (playerCount <= 0) {
    return 0;
  }

  const bonusByPlayerCount = [0, 0, 0.55, 0.85] as const;
  return round2(input.deltaSeconds * input.baseMultiplier * (1 + bonusByPlayerCount[playerCount]));
}

export function computeTeamEscortMultiplier(playerCount: number) {
  const normalizedPlayerCount = normalizeObjectivePlayerCount(playerCount);
  if (normalizedPlayerCount <= 0) {
    return 0;
  }

  return [0, 1, 1.35, 1.55][normalizedPlayerCount]!;
}

export function requiresSplitPresence(kind: TeamObjectiveKind) {
  return kind === "dual-balance";
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizeObjectivePlayerCount(playerCount: number) {
  if (!Number.isFinite(playerCount) || playerCount <= 0) {
    return 0;
  }

  return Math.min(3, Math.floor(playerCount));
}
