import { describe, expect, it } from "vitest";

import {
  createEscortState,
  createSequentialNodesState,
  createHoldZoneState,
  tickEscortState,
  tickSequentialNodesState,
  tickHoldZoneState
} from "./campaignObjectives";

describe("tickEscortState", () => {
  it("moves the escort cart across its route while the player stays nearby", () => {
    let state = createEscortState({
      path: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 60 }
      ],
      speed: 50
    });

    state = tickEscortState(state, 1, True());
    expect(state.position.x).toBe(50);
    expect(state.isComplete).toBe(false);

    state = tickEscortState(state, 2, True());
    expect(state.position.x).toBe(100);
    expect(state.position.y).toBe(50);

    state = tickEscortState(state, 1, True());
    expect(state.position.y).toBe(60);
    expect(state.isComplete).toBe(true);
  });
});

describe("tickSequentialNodesState", () => {
  it("advances one node at a time and completes after the last node is charged", () => {
    let state = createSequentialNodesState(3, 2);

    state = tickSequentialNodesState(state, 1, true);
    expect(state.activeNodeIndex).toBe(0);
    expect(state.progress[0]).toBe(1);

    state = tickSequentialNodesState(state, 1, true);
    expect(state.activeNodeIndex).toBe(1);

    state = tickSequentialNodesState(state, 2, true);
    expect(state.activeNodeIndex).toBe(2);

    state = tickSequentialNodesState(state, 2, true);
    expect(state.isComplete).toBe(true);
  });
});

describe("tickHoldZoneState", () => {
  it("only completes after enough uninterrupted hold time", () => {
    let state = createHoldZoneState(5);

    state = tickHoldZoneState(state, 2, true);
    expect(state.progress).toBe(2);
    expect(state.isComplete).toBe(false);

    state = tickHoldZoneState(state, 1, false);
    expect(state.progress).toBeLessThan(2);

    state = tickHoldZoneState(state, 6, true);
    expect(state.progress).toBe(5);
    expect(state.isComplete).toBe(true);
  });
});

function True() {
  return true;
}
