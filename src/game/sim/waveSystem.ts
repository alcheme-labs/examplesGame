import type { WaveDefinition } from "../model/waves";

export interface WaveState {
  elapsed: number;
  spawnAccumulator: number;
  spawnedCount: number;
  isComplete: boolean;
}

export function createWaveState(): WaveState {
  return {
    elapsed: 0,
    spawnAccumulator: 0,
    spawnedCount: 0,
    isComplete: false
  };
}

export function tickWaveState(state: WaveState, wave: WaveDefinition, deltaSeconds: number) {
  if (state.isComplete) {
    return {
      state,
      spawnCount: 0
    };
  }

  let spawnCount = 0;
  let remaining = wave.maxSpawns - state.spawnedCount;
  let accumulator = state.spawnAccumulator + deltaSeconds;

  while (accumulator >= wave.spawnInterval && remaining > 0) {
    accumulator -= wave.spawnInterval;
    remaining -= 1;
    spawnCount += 1;
  }

  const nextState: WaveState = {
    elapsed: state.elapsed + deltaSeconds,
    spawnAccumulator: accumulator,
    spawnedCount: state.spawnedCount + spawnCount,
    isComplete: state.elapsed + deltaSeconds >= wave.duration && state.spawnedCount + spawnCount >= wave.maxSpawns
  };

  return {
    state: nextState,
    spawnCount
  };
}
