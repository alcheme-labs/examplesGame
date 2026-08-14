import { describe, expect, it } from "vitest";

import { applyHeat, createOverheatState, tickOverheat } from "./overheat";

describe("overheat", () => {
  it("jams the forge when heat exceeds the cap", () => {
    const heated = applyHeat(createOverheatState(), 120);

    expect(heated.heat).toBe(100);
    expect(heated.isJammed).toBe(true);
    expect(heated.jamTimer).toBeGreaterThan(0);
  });

  it("decays heat and clears the jam after enough time", () => {
    const heated = applyHeat(createOverheatState(), 120);
    const cooled = tickOverheat(heated, 2.2);

    expect(cooled.isJammed).toBe(false);
    expect(cooled.heat).toBeLessThan(100);
  });

  it("respects faster venting and shorter jam windows", () => {
    const heated = applyHeat(createOverheatState(), 120, { jamDurationMultiplier: 0.5 });
    const cooled = tickOverheat(heated, 1, { coolRateMultiplier: 2 });

    expect(heated.jamTimer).toBeCloseTo(1);
    expect(cooled.heat).toBe(56);
    expect(cooled.isJammed).toBe(false);
  });
});
