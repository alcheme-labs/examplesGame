import type { CoopGameSnapshot } from "./protocol";

export type GuestAppliedSnapshotState = {
  latestTick: number;
  players: CoopGameSnapshot["players"];
  enemies: CoopGameSnapshot["enemies"];
  objective: CoopGameSnapshot["objective"];
  scrap: number;
  events: CoopGameSnapshot["events"];
};

export function buildCoopGameSnapshot(input: Omit<CoopGameSnapshot, "schemaVersion">): CoopGameSnapshot {
  return {
    ...input,
    schemaVersion: 2,
    players: input.players.slice(0, 3),
    enemies: input.enemies.slice(0, 80),
    events: input.events.slice(0, 20),
    scrap: Math.max(0, Math.floor(input.scrap))
  };
}

export function applyCoopGameSnapshot(
  current: GuestAppliedSnapshotState,
  snapshot: CoopGameSnapshot
): GuestAppliedSnapshotState {
  if (snapshot.tick <= current.latestTick) {
    return current;
  }

  return {
    latestTick: snapshot.tick,
    players: snapshot.players,
    enemies: snapshot.enemies,
    objective: snapshot.objective,
    scrap: snapshot.scrap,
    events: snapshot.events
  };
}
