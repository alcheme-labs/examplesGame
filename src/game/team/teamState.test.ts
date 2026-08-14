import { describe, expect, it } from "vitest";

import {
  TEAM_REVIVE_REQUIRED_SECONDS,
  countLivingPlayersWithin,
  createTeamState,
  getNearestLivingPlayer,
  isTeamDefeated,
  tickTeamRevives,
  upsertTeamPlayer
} from "./teamState";

describe("team state", () => {
  it("creates a one-player solo-compatible team", () => {
    const state = createTeamState({
      localPeerId: "host",
      players: [{ id: "host", displayName: "K-27", x: 100, y: 120, hull: 100, maxHull: 100 }]
    });

    expect(state.localPeerId).toBe("host");
    expect(state.players).toHaveLength(1);
    expect(state.players[0]!.isAlive).toBe(true);
    expect(state.players[0]!.status).toBe("alive");
  });

  it("upserts remote players without changing local peer id", () => {
    const state = createTeamState({
      localPeerId: "host",
      players: [{ id: "host", displayName: "K-27", x: 100, y: 120, hull: 100, maxHull: 100 }]
    });

    const next = upsertTeamPlayer(state, {
      id: "guest",
      displayName: "Morrow",
      x: 200,
      y: 220,
      hull: 80,
      maxHull: 100
    });

    expect(next.localPeerId).toBe("host");
    expect(next.players.map((player) => player.id).sort()).toEqual(["guest", "host"]);
  });

  it("counts living players inside a radius", () => {
    const state = createTeamState({
      localPeerId: "host",
      players: [
        { id: "host", displayName: "K-27", x: 100, y: 100, hull: 100, maxHull: 100 },
        { id: "guest", displayName: "Morrow", x: 132, y: 100, hull: 100, maxHull: 100 },
        { id: "downed", displayName: "Ione", x: 105, y: 100, hull: 0, maxHull: 100 }
      ]
    });

    expect(countLivingPlayersWithin(state, { x: 100, y: 100, radius: 40 })).toBe(2);
  });

  it("deduplicates players and treats zero hull as downed", () => {
    const state = createTeamState({
      localPeerId: "host",
      players: [
        { id: "host", displayName: "K-27", x: 100, y: 100, hull: 100, maxHull: 100 },
        { id: "guest", displayName: "Morrow", x: 120, y: 100, hull: 100, maxHull: 100 },
        { id: "guest", displayName: "Morrow", x: 120, y: 100, hull: 0, maxHull: 100, isAlive: true }
      ]
    });

    expect(state.players).toHaveLength(2);
    expect(state.players.find((player) => player.id === "guest")?.isAlive).toBe(false);
    expect(state.players.find((player) => player.id === "guest")?.status).toBe("downed");
    expect(countLivingPlayersWithin(state, { x: 100, y: 100, radius: 40 })).toBe(1);
  });

  it("selects the nearest living player for enemy targeting", () => {
    const state = createTeamState({
      localPeerId: "host",
      players: [
        { id: "host", displayName: "K-27", x: 400, y: 100, hull: 100, maxHull: 100 },
        { id: "guest", displayName: "Morrow", x: 140, y: 100, hull: 100, maxHull: 100 }
      ]
    });

    expect(getNearestLivingPlayer(state, { x: 100, y: 100 })?.id).toBe("guest");
  });

  it("revives a downed teammate when an alive rescuer holds confirm inside radius", () => {
    const state = createTeamState({
      localPeerId: "host",
      players: [
        { id: "host", displayName: "K-27", x: 100, y: 100, hull: 100, maxHull: 100 },
        { id: "player-2", displayName: "Morrow", x: 124, y: 100, hull: 0, maxHull: 100 }
      ]
    });

    const charging = tickTeamRevives(state, {
      deltaSeconds: TEAM_REVIVE_REQUIRED_SECONDS / 2,
      activeReviverIds: ["host"]
    });
    expect(charging.players.find((player) => player.id === "player-2")).toMatchObject({
      status: "downed",
      isAlive: false,
      reviveProgress: TEAM_REVIVE_REQUIRED_SECONDS / 2
    });

    const revived = tickTeamRevives(charging, {
      deltaSeconds: TEAM_REVIVE_REQUIRED_SECONDS / 2,
      activeReviverIds: ["host"]
    });
    expect(revived.players.find((player) => player.id === "player-2")).toMatchObject({
      status: "alive",
      isAlive: true,
      hull: 45,
      reviveProgress: 0
    });
  });

  it("does not revive without a living rescuer in range and fails only when everyone is downed", () => {
    const split = createTeamState({
      localPeerId: "host",
      players: [
        { id: "host", displayName: "K-27", x: 100, y: 100, hull: 100, maxHull: 100 },
        { id: "player-2", displayName: "Morrow", x: 400, y: 100, hull: 0, maxHull: 100 }
      ]
    });

    const noProgress = tickTeamRevives(split, {
      deltaSeconds: TEAM_REVIVE_REQUIRED_SECONDS,
      activeReviverIds: ["host"]
    });
    expect(noProgress.players.find((player) => player.id === "player-2")?.reviveProgress).toBe(0);
    expect(isTeamDefeated(split)).toBe(false);

    const defeated = createTeamState({
      localPeerId: "host",
      players: [
        { id: "host", displayName: "K-27", x: 100, y: 100, hull: 0, maxHull: 100 },
        { id: "player-2", displayName: "Morrow", x: 124, y: 100, hull: 0, maxHull: 100 }
      ]
    });
    expect(isTeamDefeated(defeated)).toBe(true);
  });
});
