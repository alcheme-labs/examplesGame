import { describe, expect, it } from "vitest";

import { buildDirectiveDraft, computeDirectiveBonuses } from "./directives";

describe("buildDirectiveDraft", () => {
  it("returns unique directives that are not already acquired", () => {
    const offers = buildDirectiveDraft({
      acquiredDirectiveIds: ["conductor-oath"],
      size: 3,
      rng: () => 0
    });

    expect(offers).toHaveLength(3);
    expect(offers.map((offer) => offer.id)).not.toContain("conductor-oath");
    expect(new Set(offers.map((offer) => offer.id)).size).toBe(3);
  });
});

describe("computeDirectiveBonuses", () => {
  it("stacks the strongest chapter directives into visible combat bonuses", () => {
    const bonuses = computeDirectiveBonuses(["conductor-oath", "ward-mandate", "ignition-rhythm"]);

    expect(bonuses.electricChainShotsBonus).toBe(1);
    expect(bonuses.electricDamageMultiplier).toBeGreaterThan(1);
    expect(bonuses.shieldMaxBonus).toBeGreaterThan(0);
    expect(bonuses.objectiveChargeMultiplier).toBeGreaterThan(1);
    expect(bonuses.cooldownMultiplier).toBeLessThan(1);
  });
});
