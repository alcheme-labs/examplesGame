import { describe, expect, it } from "vitest";

import {
  createDashState,
  getDashDamageMultiplier,
  getDashMovementMultiplier,
  startDash,
  tickDash
} from "./dash";

describe("player dash", () => {
  it("starts a normalized dash with active movement and damage mitigation", () => {
    const dash = startDash(createDashState(), { x: 3, y: 4 });

    expect(dash.isDashing).toBe(true);
    expect(dash.direction.x).toBeCloseTo(0.6);
    expect(dash.direction.y).toBeCloseTo(0.8);
    expect(getDashMovementMultiplier(dash)).toBeGreaterThan(1);
    expect(getDashDamageMultiplier(dash)).toBeLessThan(1);
  });

  it("expires the active dash before the cooldown is ready again", () => {
    const started = startDash(createDashState(), { x: 1, y: 0 });
    const expired = tickDash(started, 0.2);

    expect(expired.isDashing).toBe(false);
    expect(expired.cooldownRemaining).toBeGreaterThan(0);
    expect(startDash(expired, { x: -1, y: 0 })).toEqual(expired);
  });

  it("uses the fallback direction when no movement input is active", () => {
    const dash = startDash(createDashState(), { x: 0, y: 0 }, { x: 0, y: -1 });

    expect(dash.isDashing).toBe(true);
    expect(dash.direction).toEqual({ x: 0, y: -1 });
  });
});
