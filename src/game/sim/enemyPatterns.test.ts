import { describe, expect, it } from "vitest";

import { buildEnemyAttackPlan, computeEnemySteering } from "./enemyPatterns";

describe("computeEnemySteering", () => {
  it("makes shard casters retreat when the player gets too close", () => {
    const steering = computeEnemySteering(
      "shard-caster",
      { x: 200, y: 200 },
      { x: 232, y: 200 },
      0
    );

    expect(steering.x).toBeLessThan(0);
    expect(Math.abs(steering.y)).toBeLessThan(0.4);
  });

  it("lets relay leeches bias toward the objective anchor instead of rushing the player", () => {
    const steering = computeEnemySteering(
      "relay-leech",
      { x: 200, y: 200 },
      { x: 600, y: 280 },
      0,
      { x: 220, y: 420 }
    );

    expect(steering.y).toBeGreaterThan(0.6);
  });
});

describe("buildEnemyAttackPlan", () => {
  it("gives the forge warden a five-shot fan centered on the player", () => {
    const plan = buildEnemyAttackPlan("forge-warden", { x: 480, y: 80 }, { x: 480, y: 280 });

    expect(plan).not.toBeNull();
    expect(plan?.attackName).toBe("Axis Salvo");
    expect(plan?.telegraphSeconds).toBeCloseTo(0.55);
    expect(plan?.shots).toHaveLength(5);
    expect(plan?.shots[2]?.dy).toBeGreaterThan(0.9);
    expect(plan?.cooldown).toBeCloseTo(1.9);
  });

  it("changes forge warden pressure when the boss enters its late phase", () => {
    const earlyPlan = buildEnemyAttackPlan(
      "forge-warden",
      { x: 480, y: 80 },
      { x: 480, y: 280 },
      { hpRatio: 0.9 }
    );
    const latePlan = buildEnemyAttackPlan(
      "forge-warden",
      { x: 480, y: 80 },
      { x: 480, y: 280 },
      { hpRatio: 0.25 }
    );

    expect(earlyPlan).not.toBeNull();
    expect(latePlan).not.toBeNull();
    expect(earlyPlan?.attackName).toBe("Axis Salvo");
    expect(latePlan?.attackName).toBe("Breach Fan");
    expect(latePlan?.shots.length).toBeGreaterThan(earlyPlan?.shots.length ?? 0);
    expect(latePlan?.cooldown).toBeLessThan(earlyPlan?.cooldown ?? 99);
    expect(latePlan?.telegraphSeconds).toBeLessThan(earlyPlan?.telegraphSeconds ?? 99);
  });

  it("gives siege priests an artillery fan instead of a single direct shot", () => {
    const plan = buildEnemyAttackPlan("siege-priest", { x: 480, y: 90 }, { x: 520, y: 320 });

    expect(plan).not.toBeNull();
    expect(plan?.attackName).toBe("Bombard Litany");
    expect(plan?.telegraphSeconds).toBeCloseTo(0.72);
    expect(plan?.shots.length).toBeGreaterThanOrEqual(3);
    expect(plan?.radius).toBeGreaterThanOrEqual(7);
  });
});
