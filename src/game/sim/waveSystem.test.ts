import { describe, expect, it } from "vitest";

import { WAVE_DEFINITIONS } from "../model/waves";
import { createWaveState, tickWaveState } from "./waveSystem";

describe("tickWaveState", () => {
  it("spawns enemies on interval and tracks cumulative spawns", () => {
    const wave = WAVE_DEFINITIONS[0];
    const state = createWaveState();

    const firstTick = tickWaveState(state, wave, 0.5);
    const secondTick = tickWaveState(firstTick.state, wave, 0.6);

    expect(firstTick.spawnCount).toBe(0);
    expect(secondTick.spawnCount).toBe(1);
    expect(secondTick.state.spawnedCount).toBe(1);
  });

  it("marks a wave complete once time and spawn budget are exhausted", () => {
    const wave = {
      ...WAVE_DEFINITIONS[0],
      duration: 2,
      spawnInterval: 1,
      maxSpawns: 2
    };

    let state = createWaveState();
    state = tickWaveState(state, wave, 1).state;
    state = tickWaveState(state, wave, 1.1).state;

    expect(state.spawnedCount).toBe(2);
    expect(state.isComplete).toBe(true);
  });
});
