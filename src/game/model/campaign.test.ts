import { describe, expect, it } from "vitest";

import { CAMPAIGN_STAGES, getCampaignStage, getChapterIndex, getCoopEnabledStages } from "./campaign";

describe("CAMPAIGN_STAGES", () => {
  it("covers all four authored chapters with four stages each", () => {
    expect(CAMPAIGN_STAGES).toHaveLength(16);
    expect(new Set(CAMPAIGN_STAGES.map((stage) => stage.chapter))).toEqual(
      new Set([1, 2, 3, 4])
    );
    expect(CAMPAIGN_STAGES.filter((stage) => stage.chapter === 1)).toHaveLength(4);
    expect(CAMPAIGN_STAGES.filter((stage) => stage.chapter === 4)).toHaveLength(4);
  });

  it("ends on the final ignition stage", () => {
    const finalStage = CAMPAIGN_STAGES[CAMPAIGN_STAGES.length - 1];

    expect(finalStage?.id).toBe("final-ignition");
    expect(finalStage?.objective.kind).toBe("hold-zone");
    expect(finalStage?.summaryTitle).toContain("Outbound");
  });

  it("keeps each stage identity aligned with its presentation metadata", () => {
    for (const stage of CAMPAIGN_STAGES) {
      expect(stage.stageId).toBe(stage.id);
    }
  });

  it("marks the V1 co-op stages explicitly", () => {
    const enabled = getCoopEnabledStages().map((stage) => stage.id);

    expect(enabled).toEqual([
      "restore-ring",
      "stabilize-gates",
      "recover-memory",
      "ignite-tower",
      "escort-freight",
      "final-ignition"
    ]);
  });

  it("locks every co-op enabled stage to three players", () => {
    expect(getCoopEnabledStages().map((stage) => stage.coop?.playerLimit)).toEqual([3, 3, 3, 3, 3, 3]);
    expect(getCoopEnabledStages().some((stage) => stage.id === "final-ignition")).toBe(true);
  });
});

describe("getCampaignStage", () => {
  it("returns the correct chapter index and stage metadata", () => {
    const stage = getCampaignStage("escort-freight");

    expect(stage.chapter).toBe(2);
    expect(stage.label).toContain("轨道货运线");
    expect(getChapterIndex(stage.id)).toBe(1);
  });
});
