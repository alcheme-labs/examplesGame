import { describe, expect, it } from "vitest";

import { createEmptyLoadout, getSlotWorldPosition, installModule } from "./moduleSystem";

describe("installModule", () => {
  it("fills the next open slot and returns its index", () => {
    const result = installModule(createEmptyLoadout(6), "pulse-cannon");

    expect(result.slotIndex).toBe(0);
    expect(result.layout).toEqual(["pulse-cannon", null, null, null, null, null]);
  });

  it("returns null when the ring is full", () => {
    const full = [
      "pulse-cannon",
      "arc-battery",
      "slag-saw",
      "field-plating",
      "magnet-spike",
      "flare-lance"
    ];

    const result = installModule(full, "bulwark-node");

    expect(result.slotIndex).toBeNull();
    expect(result.layout).toEqual(full);
  });
});

describe("getSlotWorldPosition", () => {
  it("places slot zero above the player and respects rotation", () => {
    const slot = getSlotWorldPosition(
      { x: 480, y: 270 },
      { slotIndex: 0, slotCount: 6, radius: 96, rotation: 0 }
    );

    expect(slot.x).toBeCloseTo(480);
    expect(slot.y).toBeCloseTo(174);
  });
});
