import { describe, expect, it } from "vitest";

import { createInputBuffer, pushInputAction, readLatestInputForPeer } from "./inputBuffer";
import type { CoopInputAction } from "./protocol";

function action(peerId: string, sequence: number, tick: number): CoopInputAction {
  return {
    tick,
    playerId: peerId,
    move: { x: 1, y: 0 },
    dash: false,
    confirm: false,
    sequence,
    sentAt: 100 + sequence
  };
}

describe("input buffer", () => {
  it("keeps the latest input per peer", () => {
    const buffer = pushInputAction(
      pushInputAction(createInputBuffer(8), action("guest", 1, 10)),
      action("guest", 2, 11)
    );

    expect(readLatestInputForPeer(buffer, "guest")?.sequence).toBe(2);
  });

  it("rejects stale sequence numbers", () => {
    const buffer = pushInputAction(
      pushInputAction(createInputBuffer(8), action("guest", 2, 11)),
      action("guest", 1, 10)
    );

    expect(readLatestInputForPeer(buffer, "guest")?.sequence).toBe(2);
  });

  it("caps retained inputs", () => {
    let buffer = createInputBuffer(3);
    buffer = pushInputAction(buffer, action("guest", 1, 1));
    buffer = pushInputAction(buffer, action("guest", 2, 2));
    buffer = pushInputAction(buffer, action("guest", 3, 3));
    buffer = pushInputAction(buffer, action("guest", 4, 4));

    expect(buffer.actionsByPeer.guest!.map((entry) => entry.sequence)).toEqual([2, 3, 4]);
  });
});
