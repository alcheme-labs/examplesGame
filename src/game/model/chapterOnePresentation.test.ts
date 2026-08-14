import { describe, expect, it } from "vitest";

import { CHAPTER_ONE_STAGES } from "./chapterOne";
import { getChapterOnePresentation, STAGE_PRESENTATIONS } from "./chapterOnePresentation";

describe("STAGE_PRESENTATIONS", () => {
  it("covers every authored Chapter 1 stage", () => {
    expect(STAGE_PRESENTATIONS.map((stage) => stage.stageId)).toEqual(
      CHAPTER_ONE_STAGES.map((stage) => stage.id)
    );
  });

  it("gives each stage clear landmarks instead of a blank arena", () => {
    for (const stage of STAGE_PRESENTATIONS) {
      expect(stage.landmarks.length).toBeGreaterThanOrEqual(3);
      expect(stage.backdropBands.length).toBeGreaterThanOrEqual(2);
      expect(stage.heroLabel.length).toBeGreaterThan(0);
    }
  });
});

describe("getChapterOnePresentation", () => {
  it("returns a power-restore presentation for the opening stage", () => {
    const presentation = getChapterOnePresentation("restore-ring");

    expect(presentation.heroLabel).toContain("Outer Ring");
    expect(presentation.landmarks.some((landmark) => landmark.id === "repair-node")).toBe(true);
    expect(presentation.accentColor).toBe(0x8cffc8);
  });

  it("returns a memory-vault presentation for the recovery stage", () => {
    const presentation = getChapterOnePresentation("recover-memory");

    expect(presentation.heroLabel).toContain("Ash Vault");
    expect(presentation.landmarks.some((landmark) => landmark.id === "memory-shelves")).toBe(true);
    expect(presentation.fogAlpha).toBeGreaterThan(0);
  });
});
