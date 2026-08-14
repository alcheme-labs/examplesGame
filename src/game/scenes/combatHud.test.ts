import { describe, expect, it } from "vitest";

import { buildCombatHudLines } from "./combatHud";

describe("buildCombatHudLines", () => {
  it("keeps the live combat HUD compact and player-facing", () => {
    const lines = buildCombatHudLines({
      buildName: "Conductive Cascade",
      dashLabel: "Dash ready",
      directivesLabel: null,
      objectiveLabel: "接通第一段供能环",
      objectivePrompt: "接通第一段供能环",
      pressureLabel: "Outer Ring Disturbance",
      scrap: 12,
      scrapLabel: "Scrap",
      stageLabel: "1-1 失压外环",
      statusLabel: "Charge 2.0 / 6 s",
      statusTitle: "Status",
      threatLabel: "No live threat telegraphs",
      threatTitle: "Threat",
      buildTitle: "Build"
    });

    expect(lines).toHaveLength(5);
    expect(lines.join("\n")).toContain("Dash ready");
    expect(lines.join("\n")).not.toContain("Briefing");
    expect(lines.join("\n")).not.toContain("Modules");
    expect(lines.join("\n")).not.toContain("Next");
    expect(lines.join("\n")).not.toContain("No directives");
  });
});
