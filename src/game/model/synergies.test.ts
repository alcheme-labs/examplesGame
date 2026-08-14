import { describe, expect, it } from "vitest";

import { MODULE_DEFINITIONS } from "./content";
import { getAdjacentIndices, resolveSynergyBonuses } from "./synergies";

describe("getAdjacentIndices", () => {
  it("treats the ring as circular", () => {
    expect(getAdjacentIndices(0, 6)).toEqual([5, 1]);
    expect(getAdjacentIndices(5, 6)).toEqual([4, 0]);
  });
});

describe("resolveSynergyBonuses", () => {
  it("applies adjacency tag rules to neighboring modules", () => {
    const layout = [
      "pulse-cannon",
      "arc-battery",
      "slag-saw",
      null,
      null,
      null
    ];

    const resolved = resolveSynergyBonuses(layout, MODULE_DEFINITIONS);

    expect(resolved.triggeredRules.map((rule) => rule.id)).toEqual([
      "arc-link",
      "temper-link"
    ]);
    expect(resolved.total.damageMultiplier).toBeCloseTo(1.3);
    expect(resolved.total.chainShots).toBe(1);
    expect(resolved.total.burnChance).toBeCloseTo(0.2);
  });

  it("ignores empty or non-matching slots", () => {
    const layout = ["arc-battery", null, "field-plating", null, null, null];

    const resolved = resolveSynergyBonuses(layout, MODULE_DEFINITIONS);

    expect(resolved.triggeredRules).toHaveLength(0);
    expect(resolved.total.damageMultiplier).toBe(1);
    expect(resolved.total.chainShots).toBe(0);
  });
});
