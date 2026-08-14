import { describe, expect, it } from "vitest";

import { getEnemyVisualProfile } from "./uiArt";

describe("getEnemyVisualProfile", () => {
  it("gives major enemy types distinct silhouettes", () => {
    expect(getEnemyVisualProfile("scrapling").points).not.toEqual(getEnemyVisualProfile("crusher").points);
    expect(getEnemyVisualProfile("forge-warden").strokeWidth).toBeGreaterThan(getEnemyVisualProfile("scrapling").strokeWidth);
  });

  it("falls back to a valid boss-grade profile for unknown enemies", () => {
    const profile = getEnemyVisualProfile("unknown-kind");

    expect(profile.points.length).toBeGreaterThanOrEqual(8);
    expect(profile.strokeWidth).toBeGreaterThan(0);
  });
});
