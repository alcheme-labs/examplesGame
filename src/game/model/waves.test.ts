import { describe, expect, it } from "vitest";

import { getWaveEnemyKind, WAVE_DEFINITIONS } from "./waves";

describe("WAVE_DEFINITIONS", () => {
  it("ends with a named boss wave", () => {
    const finalWave = WAVE_DEFINITIONS[WAVE_DEFINITIONS.length - 1];

    expect(finalWave.bossKind).toBe("forge-warden");
    expect(finalWave.label.toLowerCase()).toContain("warden");
  });

  it("adds a ranged pressure wave before the boss", () => {
    const penultimateWave = WAVE_DEFINITIONS[WAVE_DEFINITIONS.length - 2];

    expect(penultimateWave.enemyKinds).toContain("shard-caster");
    expect(WAVE_DEFINITIONS).toHaveLength(4);
  });

  it("cycles enemy kinds by cumulative spawn order", () => {
    const crossfireWave = WAVE_DEFINITIONS[2];

    expect(getWaveEnemyKind(crossfireWave, 0)).toBe("scrapling");
    expect(getWaveEnemyKind(crossfireWave, 1)).toBe("shard-caster");
    expect(getWaveEnemyKind(crossfireWave, 2)).toBe("crusher");
    expect(getWaveEnemyKind(crossfireWave, 3)).toBe("scrapling");
  });
});
