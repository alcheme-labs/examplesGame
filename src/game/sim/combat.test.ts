import { describe, expect, it } from "vitest";

import { createFireEvent, selectNearestTarget } from "./combat";

describe("selectNearestTarget", () => {
  it("picks the nearest enemy within range", () => {
    const target = selectNearestTarget(
      { x: 100, y: 100 },
      [
        { id: "far", x: 320, y: 100, hp: 10, radius: 12 },
        { id: "near", x: 180, y: 120, hp: 10, radius: 12 }
      ],
      160
    );

    expect(target?.id).toBe("near");
  });
});

describe("createFireEvent", () => {
  it("uses the current loadout synergies when creating a module shot", () => {
    const event = createFireEvent({
      moduleId: "pulse-cannon",
      layout: ["pulse-cannon", "arc-battery", "slag-saw", null, null, null],
      slotIndex: 0,
      player: { x: 480, y: 270 },
      enemies: [{ id: "target", x: 520, y: 90, hp: 50, radius: 12 }],
      heatLevel: 0
    });

    expect(event).not.toBeNull();
    expect(event?.targetId).toBe("target");
    expect(event?.damage).toBeCloseTo(15.6);
    expect(event?.chainShots).toBe(1);
    expect(event?.burnChance).toBeCloseTo(0.2);
  });

  it("turns flare lance into a high-heat finisher", () => {
    const event = createFireEvent({
      moduleId: "flare-lance",
      layout: ["flare-lance", "slag-saw", null, null, null, null],
      slotIndex: 0,
      player: { x: 480, y: 270 },
      enemies: [{ id: "target", x: 520, y: 120, hp: 50, radius: 12 }],
      heatLevel: 72
    });

    expect(event).not.toBeNull();
    expect(event?.damage).toBeCloseTo(33.6);
    expect(event?.burnChance).toBeCloseTo(0.45);
  });

  it("gives ion fan a conductive spread burst", () => {
    const event = createFireEvent({
      moduleId: "ion-fan",
      layout: ["ion-fan", "arc-battery", null, null, null, null],
      slotIndex: 0,
      player: { x: 480, y: 270 },
      enemies: [{ id: "target", x: 560, y: 200, hp: 50, radius: 12 }],
      heatLevel: 0
    });

    expect(event).not.toBeNull();
    expect(event?.damage).toBeCloseTo(7.7);
    expect(event?.burstCount).toBe(3);
    expect(event?.spreadAngle).toBeCloseTo(0.24);
    expect(event?.chainShots).toBe(1);
  });

  it("lets shatter pulse carry an explosive temper payload", () => {
    const event = createFireEvent({
      moduleId: "shatter-pulse",
      layout: ["shatter-pulse", "slag-saw", null, null, null, null],
      slotIndex: 0,
      player: { x: 480, y: 270 },
      enemies: [{ id: "target", x: 620, y: 210, hp: 50, radius: 12 }],
      heatLevel: 0
    });

    expect(event).not.toBeNull();
    expect(event?.damage).toBeCloseTo(21.6);
    expect(event?.burnChance).toBeCloseTo(0.2);
    expect(event?.splashRadius).toBe(72);
    expect(event?.splashDamageMultiplier).toBeCloseTo(0.55);
  });

  it("turns storm array into a wide conductive finisher", () => {
    const event = createFireEvent({
      moduleId: "storm-array",
      layout: ["storm-array", "arc-battery", null, null, null, null],
      slotIndex: 0,
      player: { x: 480, y: 270 },
      enemies: [{ id: "target", x: 620, y: 210, hp: 50, radius: 12 }],
      heatLevel: 0,
      directiveBonuses: {
        electricChainShotsBonus: 1,
        electricDamageMultiplier: 1.16,
        heatDamageMultiplier: 1,
        shieldMaxBonus: 0,
        objectiveChargeMultiplier: 1,
        scrapBonusMultiplier: 1,
        magnetRadiusBonus: 0,
        cooldownMultiplier: 1
      }
    });

    expect(event).not.toBeNull();
    expect(event?.burstCount).toBe(5);
    expect(event?.chainShots).toBe(2);
  });

  it("lets meltdown injector spike harder once the forge is near rupture", () => {
    const event = createFireEvent({
      moduleId: "meltdown-injector",
      layout: ["meltdown-injector", "slag-saw", null, null, null, null],
      slotIndex: 0,
      player: { x: 480, y: 270 },
      enemies: [{ id: "target", x: 560, y: 200, hp: 50, radius: 12 }],
      heatLevel: 78,
      directiveBonuses: {
        electricChainShotsBonus: 0,
        electricDamageMultiplier: 1,
        heatDamageMultiplier: 1.22,
        shieldMaxBonus: 0,
        objectiveChargeMultiplier: 1,
        scrapBonusMultiplier: 1,
        magnetRadiusBonus: 0,
        cooldownMultiplier: 1
      }
    });

    expect(event).not.toBeNull();
    expect(event?.damage).toBeGreaterThan(26);
    expect(event?.burstCount).toBeGreaterThan(1);
    expect(event?.burnChance).toBeGreaterThan(0.25);
  });
});
