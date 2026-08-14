import { describe, expect, it } from "vitest";

import { getCampaignStageByIndex } from "../model/campaign";
import {
  buildStageCoverZones,
  resolveCircleAgainstCoverZones,
  resolveEntityAgainstCoverZones
} from "./coverZones";

describe("buildStageCoverZones", () => {
  it("adds authored blockers to the ignition tower showcase stage", () => {
    const stage = getCampaignStageByIndex(3);
    const zones = buildStageCoverZones(stage);

    expect(zones.some((zone) => zone.id === "tower-left-furnace")).toBe(true);
    expect(zones.some((zone) => zone.id === "tower-right-furnace")).toBe(true);
  });

  it("does not block pickup targets that players must physically stand inside", () => {
    const stage = getCampaignStageByIndex(2);
    const zones = buildStageCoverZones(stage);
    const pickup = stage.objective.kind === "pickup-deliver" ? stage.objective.pickup : null;

    expect(
      zones.some(
        (zone) =>
          pickup &&
          pickup.x >= zone.x - zone.width / 2 &&
          pickup.x <= zone.x + zone.width / 2 &&
          pickup.y >= zone.y - zone.height / 2 &&
          pickup.y <= zone.y + zone.height / 2
      )
    ).toBe(false);
  });
});

describe("resolveCircleAgainstCoverZones", () => {
  it("pushes the player body outside solid cover instead of letting it clip through", () => {
    const resolved = resolveCircleAgainstCoverZones(
      { x: 480, y: 344 },
      16,
      [{ id: "center-clamp", x: 480, y: 344, width: 170, height: 88 }],
      { width: 960, height: 540, padding: 28 }
    );

    const leftBoundary = 480 - 85 - 16;
    const rightBoundary = 480 + 85 + 16;
    const topBoundary = 344 - 44 - 16;
    const bottomBoundary = 344 + 44 + 16;

    expect(
      resolved.x <= leftBoundary ||
        resolved.x >= rightBoundary ||
        resolved.y <= topBoundary ||
        resolved.y >= bottomBoundary
    ).toBe(true);
  });
});

describe("resolveEntityAgainstCoverZones", () => {
  it("preserves the rest of an entity while only correcting its position", () => {
    const resolved = resolveEntityAgainstCoverZones(
      {
        x: 480,
        y: 344,
        speed: 220,
        hull: 100,
        maxHull: 100,
        radius: 16
      },
      [{ id: "center-clamp", x: 480, y: 344, width: 170, height: 88 }],
      { width: 960, height: 540, padding: 28 },
      16
    );

    expect(resolved.hull).toBe(100);
    expect(resolved.maxHull).toBe(100);
    expect(resolved.speed).toBe(220);
    expect(resolved.x === 480 && resolved.y === 344).toBe(false);
  });
});
