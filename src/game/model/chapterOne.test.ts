import { describe, expect, it } from "vitest";

import {
  CHAPTER_ONE_STAGES,
  createGateBalanceState,
  createNodeChargeState,
  createRecoveryState,
  deliverRecoveredCore,
  pickUpRecoveryCore,
  tickGateBalanceState,
  tickNodeChargeState
} from "./chapterOne";

describe("CHAPTER_ONE_STAGES", () => {
  it("defines the authored first chapter arc in order", () => {
    expect(CHAPTER_ONE_STAGES.map((stage) => stage.id)).toEqual([
      "restore-ring",
      "stabilize-gates",
      "recover-memory",
      "ignite-tower"
    ]);
    expect(CHAPTER_ONE_STAGES[0]?.objectiveLabel).toContain("供能");
    expect(CHAPTER_ONE_STAGES[3]?.objectiveLabel).toContain("点火");
  });
});

describe("tickNodeChargeState", () => {
  it("fills a repair node only while the player is inside the work radius", () => {
    let state = createNodeChargeState(6);

    state = tickNodeChargeState(state, 2, true);
    expect(state.progress).toBe(2);
    expect(state.isComplete).toBe(false);

    state = tickNodeChargeState(state, 1, false);
    expect(state.progress).toBeLessThan(2);

    state = tickNodeChargeState(state, 8, true);
    expect(state.progress).toBe(6);
    expect(state.isComplete).toBe(true);
  });
});

describe("tickGateBalanceState", () => {
  it("only completes after both gate relays stay healthy long enough", () => {
    let state = createGateBalanceState({
      requiredStableTime: 4,
      relayFillPerSecond: 1.5,
      relayDrainPerSecond: 0.5
    });

    state = tickGateBalanceState(state, 1, true, false);
    expect(state.leftCharge).toBeGreaterThan(state.rightCharge);
    expect(state.stableTime).toBe(0);

    state = tickGateBalanceState(state, 2, true, true);
    expect(state.leftCharge).toBeGreaterThan(0);
    expect(state.rightCharge).toBeGreaterThan(0);
    expect(state.stableTime).toBeGreaterThan(0);
    expect(state.isComplete).toBe(false);

    state = tickGateBalanceState(state, 3, true, true);
    expect(state.stableTime).toBe(4);
    expect(state.isComplete).toBe(true);
  });

  it("preserves some stable progress across a brief relay handoff", () => {
    let state = createGateBalanceState({
      requiredStableTime: 16,
      relayFillPerSecond: 1.05,
      relayDrainPerSecond: 0.42,
      minimumHealthyCharge: 1.2
    });

    state = tickGateBalanceState(state, 3, true, false);
    state = tickGateBalanceState(state, 3, false, true);

    expect(state.stableTime).toBeGreaterThan(0);
    const stableBeforeHandoff = state.stableTime;

    state = tickGateBalanceState(state, 1.7, false, false);

    expect(state.stableTime).toBeGreaterThan(0);
    expect(state.stableTime).toBeLessThan(stableBeforeHandoff);
  });
});

describe("recovery core state", () => {
  it("must be picked up before it can be delivered", () => {
    let state = createRecoveryState();

    state = deliverRecoveredCore(state);
    expect(state.isDelivered).toBe(false);

    state = pickUpRecoveryCore(state);
    expect(state.isCollected).toBe(true);
    expect(state.isDelivered).toBe(false);

    state = deliverRecoveredCore(state);
    expect(state.isDelivered).toBe(true);
  });
});
