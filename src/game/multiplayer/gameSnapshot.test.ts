import { describe, expect, it } from "vitest";

import { applyCoopGameSnapshot, buildCoopGameSnapshot } from "./gameSnapshot";

describe("game snapshot sync", () => {
  it("builds a host authoritative snapshot with players, enemies, objective, and scrap", () => {
    const snapshot = buildCoopGameSnapshot({
      tick: 12,
      stageId: "restore-ring",
      hostPeerId: "host",
      players: [
        { id: "host", x: 100, y: 120, hull: 100, heat: 0, status: "alive", reviveProgress: 0 },
        { id: "player-2", x: 140, y: 120, hull: 0, heat: 10, status: "downed", reviveProgress: 1.2 },
        { id: "player-3", x: 180, y: 140, hull: 80, heat: 20, status: "alive", reviveProgress: 0 }
      ],
      enemies: [{ id: "enemy-1", kind: "scrapling", x: 300, y: 220, hull: 20 }],
      objective: { kind: "single-node", progress: 3.4, isComplete: false },
      scrap: 7,
      events: []
    });

    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.players).toHaveLength(3);
    expect(snapshot.players[1]).toMatchObject({ status: "downed", reviveProgress: 1.2 });
    expect(snapshot.enemies[0]!.id).toBe("enemy-1");
  });

  it("keeps only the first three players as the protocol capacity guard", () => {
    const snapshot = buildCoopGameSnapshot({
      tick: 12,
      stageId: "restore-ring",
      hostPeerId: "host",
      players: [
        { id: "host", x: 100, y: 120, hull: 100, heat: 0, status: "alive", reviveProgress: 0 },
        { id: "player-2", x: 140, y: 120, hull: 90, heat: 10, status: "alive", reviveProgress: 0 },
        { id: "player-3", x: 180, y: 140, hull: 80, heat: 20, status: "alive", reviveProgress: 0 },
        { id: "player-4", x: 220, y: 160, hull: 70, heat: 30, status: "alive", reviveProgress: 0 }
      ],
      enemies: [],
      objective: { kind: "single-node", progress: 0, isComplete: false },
      scrap: 0,
      events: []
    });

    expect(snapshot.players.map((player) => player.id)).toEqual(["host", "player-2", "player-3"]);
  });

  it("applies newer snapshots and rejects stale snapshots", () => {
    const current = {
      latestTick: 10,
      players: [{ id: "player-2", x: 10, y: 20, hull: 100, heat: 0, status: "alive" as const, reviveProgress: 0 }],
      enemies: [],
      objective: { kind: "single-node", progress: 0, isComplete: false },
      scrap: 0,
      events: []
    };

    const stale = buildCoopGameSnapshot({
      tick: 9,
      stageId: "restore-ring",
      hostPeerId: "host",
      players: [{ id: "player-2", x: 100, y: 100, hull: 100, heat: 0, status: "alive", reviveProgress: 0 }],
      enemies: [],
      objective: { kind: "single-node", progress: 4, isComplete: false },
      scrap: 9,
      events: []
    });

    expect(applyCoopGameSnapshot(current, stale)).toEqual(current);

    const next = buildCoopGameSnapshot({
      tick: 11,
      stageId: "restore-ring",
      hostPeerId: "host",
      players: [{ id: "player-2", x: 100, y: 100, hull: 100, heat: 0, status: "alive", reviveProgress: 0 }],
      enemies: [],
      objective: { kind: "single-node", progress: 4, isComplete: false },
      scrap: 9,
      events: []
    });

    expect(applyCoopGameSnapshot(current, next)).toMatchObject({
      latestTick: 11,
      scrap: 9,
      objective: { progress: 4 }
    });
  });
});
