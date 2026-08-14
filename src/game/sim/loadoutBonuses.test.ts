import { describe, expect, it } from "vitest";

import { computeLoadoutBonuses } from "./loadoutBonuses";

describe("computeLoadoutBonuses", () => {
  it("grants shield, magnet pull, and conductive bulwark regen bonuses", () => {
    const bonuses = computeLoadoutBonuses([
      "field-plating",
      "arc-battery",
      "bulwark-node",
      "magnet-spike",
      null,
      null
    ]);

    expect(bonuses.shieldMaxBonus).toBe(30);
    expect(bonuses.shieldRegenPerSecond).toBe(10);
    expect(bonuses.scrapMagnetRadius).toBe(120);
    expect(bonuses.scrapBonusMultiplier).toBeCloseTo(1.15);
  });

  it("only activates bulwark regen when linked to electricity", () => {
    const bonuses = computeLoadoutBonuses([
      "field-plating",
      "bulwark-node",
      null,
      null,
      null,
      null
    ]);

    expect(bonuses.shieldRegenPerSecond).toBe(0);
  });

  it("lets coolant loop reshape venting and jam recovery", () => {
    const bonuses = computeLoadoutBonuses(["coolant-loop", null, null, null, null, null]);

    expect(bonuses.heatDissipationMultiplier).toBeCloseTo(1.35);
    expect(bonuses.jamDurationMultiplier).toBeCloseTo(0.8);
  });

  it("lets ward anchor strengthen shield play and objective throughput", () => {
    const bonuses = computeLoadoutBonuses(["ward-anchor", "field-plating", null, null, null, null]);

    expect(bonuses.shieldMaxBonus).toBeGreaterThanOrEqual(45);
    expect(bonuses.objectiveChargeMultiplier).toBeGreaterThan(1);
  });
});
