import { describe, expect, it } from "vitest";

import { MODULE_DEFINITIONS } from "./content";
import { buildUpgradeDraft } from "./upgradeDraft";

describe("buildUpgradeDraft", () => {
  it("returns unique module offers not already installed", () => {
    const offers = buildUpgradeDraft({
      size: 3,
      installedModuleIds: ["pulse-cannon"],
      modulePool: MODULE_DEFINITIONS,
      rng: () => 0
    });

    expect(offers).toHaveLength(3);
    expect(offers.every((offer) => offer.kind === "module")).toBe(true);
    expect(offers.map((offer) => offer.id)).not.toContain("pulse-cannon");
    expect(new Set(offers.map((offer) => offer.id)).size).toBe(3);
  });

  it("falls back to scrap and repair when the draft pool is exhausted", () => {
    const offers = buildUpgradeDraft({
      size: 3,
      installedModuleIds: MODULE_DEFINITIONS.map((module) => module.id),
      modulePool: MODULE_DEFINITIONS,
      rng: () => 0
    });

    expect(offers).toEqual([
      {
        id: "salvage-cache",
        kind: "fallback",
        label: "Salvage Cache",
        description: "Gain a burst of scrap and forge charge."
      },
      {
        id: "emergency-repair",
        kind: "fallback",
        label: "Emergency Repair",
        description: "Restore a chunk of hull integrity."
      },
      {
        id: "coolant-flush",
        kind: "fallback",
        label: "Coolant Flush",
        description: "Drop heat and gain a short overclock window."
      }
    ]);
  });
});
