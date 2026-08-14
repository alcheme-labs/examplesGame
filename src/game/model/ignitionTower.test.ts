import { describe, expect, it } from "vitest";

import { createIgnitionTowerState, tickIgnitionTowerState } from "./ignitionTower";

describe("ignition tower state", () => {
  it("moves from loading to stabilizing once the tower is fully loaded", () => {
    let state = createIgnitionTowerState({
      requiredLoadSeconds: 2,
      requiredStabilizeSeconds: 4,
      requiredIgnitionSeconds: 3
    });

    state = tickIgnitionTowerState(state, 2, {
      isInsideTowerRadius: true,
      battlefieldClear: false
    });

    expect(state.phase).toBe("stabilize");
    expect(state.loadProgress).toBeCloseTo(2);
    expect(state.stabilizeProgress).toBeCloseTo(0);
  });

  it("requires both tower stability and a clear battlefield before the ignition window opens", () => {
    let state = createIgnitionTowerState({
      requiredLoadSeconds: 1,
      requiredStabilizeSeconds: 2,
      requiredIgnitionSeconds: 2
    });

    state = tickIgnitionTowerState(state, 1, {
      isInsideTowerRadius: true,
      battlefieldClear: false
    });
    state = tickIgnitionTowerState(state, 2, {
      isInsideTowerRadius: true,
      battlefieldClear: false
    });

    expect(state.phase).toBe("stabilize");

    state = tickIgnitionTowerState(state, 0.1, {
      isInsideTowerRadius: true,
      battlefieldClear: true
    });

    expect(state.phase).toBe("ignite");
  });

  it("completes the ignition after the final ignition hold finishes", () => {
    let state = createIgnitionTowerState({
      requiredLoadSeconds: 1,
      requiredStabilizeSeconds: 1,
      requiredIgnitionSeconds: 1
    });

    state = tickIgnitionTowerState(state, 1, {
      isInsideTowerRadius: true,
      battlefieldClear: false
    });
    state = tickIgnitionTowerState(state, 1, {
      isInsideTowerRadius: true,
      battlefieldClear: true
    });
    state = tickIgnitionTowerState(state, 1, {
      isInsideTowerRadius: true,
      battlefieldClear: true
    });

    expect(state.phase).toBe("complete");
    expect(state.isComplete).toBe(true);
  });
});
