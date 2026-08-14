import { describe, expect, it } from "vitest";

import { createTeamState } from "./teamState";
import {
  computeTeamChargeDelta,
  computeTeamEscortMultiplier,
  requiresSplitPresence
} from "./teamObjective";

describe("team objective helpers", () => {
  it("gives up to three nearby players a capped co-op charge bonus", () => {
    expect(computeTeamChargeDelta({ deltaSeconds: 1, playerCount: 0, baseMultiplier: 1 })).toBe(0);
    expect(computeTeamChargeDelta({ deltaSeconds: 1, playerCount: 1, baseMultiplier: 1 })).toBe(1);
    expect(computeTeamChargeDelta({ deltaSeconds: 1, playerCount: 2, baseMultiplier: 1 })).toBe(1.55);
    expect(computeTeamChargeDelta({ deltaSeconds: 1, playerCount: 3, baseMultiplier: 1 })).toBe(1.85);
    expect(computeTeamChargeDelta({ deltaSeconds: 1, playerCount: 4, baseMultiplier: 1 })).toBe(1.85);
  });

  it("accelerates escort without doubling cart speed", () => {
    expect(computeTeamEscortMultiplier(0)).toBe(0);
    expect(computeTeamEscortMultiplier(1)).toBe(1);
    expect(computeTeamEscortMultiplier(2)).toBe(1.35);
    expect(computeTeamEscortMultiplier(3)).toBe(1.55);
    expect(computeTeamEscortMultiplier(4)).toBe(1.55);
  });

  it("marks dual-balance as split-presence content", () => {
    expect(requiresSplitPresence("dual-balance")).toBe(true);
    expect(requiresSplitPresence("single-node")).toBe(false);
  });

  it("works with the serializable team state", () => {
    const state = createTeamState({
      localPeerId: "host",
      players: [
        { id: "host", displayName: "K-27", x: 100, y: 100, hull: 100, maxHull: 100 },
        { id: "guest", displayName: "Morrow", x: 120, y: 100, hull: 100, maxHull: 100 }
      ]
    });

    expect(state.players.every((player) => player.isAlive)).toBe(true);
  });
});
