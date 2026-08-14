import { describe, expect, it } from "vitest";

import { createStateSyncController } from "./stateSync";

describe("state sync controller", () => {
  it("lets host consume player input and signal snapshot cadence", () => {
    const snapshotDueAt: number[] = [];
    const controller = createStateSyncController({
      role: "host",
      localPeerId: "host",
      onSnapshotDue: (nowMs) => snapshotDueAt.push(nowMs)
    });

    controller.receiveInput({
      tick: 1,
      playerId: "player-2",
      move: { x: 0, y: 1 },
      dash: false,
      confirm: false,
      sequence: 1,
      sentAt: 100
    });

    expect(controller.getInputBuffer().actionsByPeer["player-2"]).toHaveLength(1);
    expect(controller.getLatestInput("player-2")?.move).toEqual({ x: 0, y: 1 });
    controller.maybePublishSnapshot(1000);
    expect(snapshotDueAt).toEqual([1000]);
  });

  it("ignores remote input on non-host peers", () => {
    const controller = createStateSyncController({
      role: "player",
      localPeerId: "player-2",
      onSnapshotDue: () => undefined
    });

    controller.receiveInput({
      tick: 1,
      playerId: "host",
      move: { x: 1, y: 0 },
      dash: false,
      confirm: false,
      sequence: 1,
      sentAt: 100
    });

    expect(controller.getInputBuffer().actionsByPeer.host).toBeUndefined();
    expect(controller.maybePublishSnapshot(1000)).toBe(false);
  });
});
