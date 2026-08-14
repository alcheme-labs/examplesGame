import { describe, expect, it } from "vitest";

import { CHASSIS_DEFINITIONS, getChassisDefinition } from "./chassis";

describe("CHASSIS_DEFINITIONS", () => {
  it("defines three distinct starter frames", () => {
    expect(CHASSIS_DEFINITIONS).toHaveLength(3);
    expect(new Set(CHASSIS_DEFINITIONS.map((chassis) => chassis.id)).size).toBe(3);
    expect(CHASSIS_DEFINITIONS.map((chassis) => chassis.starterModules.join(","))).toEqual([
      "pulse-cannon,ion-fan",
      "pulse-cannon,field-plating",
      "arc-battery,slag-saw"
    ]);
  });

  it("lets the bulwark frame trade speed for durability", () => {
    const bulwark = getChassisDefinition("bulwark-frame");

    expect(bulwark.name).toContain("Bulwark");
    expect(bulwark.bonuses.hullBonus).toBeGreaterThan(0);
    expect(bulwark.bonuses.shieldBonus).toBeGreaterThan(0);
    expect(bulwark.bonuses.speedMultiplier).toBeLessThan(1);
  });
});
