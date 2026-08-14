import { describe, expect, it } from "vitest";

import { createInitialProfile, getNextUnlock, getUnlockedModuleIds, recordRun, sanitizeProfile } from "./profile";

describe("profile progression", () => {
  it("starts with a focused base module pool and a visible next unlock", () => {
    const profile = createInitialProfile();

    expect(getUnlockedModuleIds(profile)).toEqual([
      "pulse-cannon",
      "arc-battery",
      "slag-saw",
      "field-plating",
      "ion-fan"
    ]);
    expect(getNextUnlock(profile)).toEqual({
      moduleId: "magnet-spike",
      threshold: 60,
      remaining: 60
    });
  });

  it("turns banked scrap into permanent unlocks and best-run progress", () => {
    const result = recordRun(createInitialProfile(), 125);

    expect(result.profile.lifetimeScrap).toBe(125);
    expect(result.profile.bestScrap).toBe(125);
    expect(result.newlyUnlockedModuleIds).toEqual(["magnet-spike", "coolant-loop"]);
    expect(getUnlockedModuleIds(result.profile)).toContain("coolant-loop");
  });

  it("reveals the new rare module thresholds as progression grows", () => {
    const result = recordRun(createInitialProfile(), 520);

    expect(getUnlockedModuleIds(result.profile)).toEqual([
      "pulse-cannon",
      "arc-battery",
      "slag-saw",
      "field-plating",
      "ion-fan",
      "magnet-spike",
      "coolant-loop",
      "flare-lance",
      "bulwark-node",
      "shatter-pulse",
      "storm-array",
      "ward-anchor",
      "meltdown-injector"
    ]);
  });

  it("archives recent ignition attempts with stage, result, and build identity", () => {
    const result = recordRun(createInitialProfile(), 42, {
      result: "defeat",
      chapter: 2,
      stageId: "escort-freight",
      stageLabel: "2-1 轨道货运线",
      buildName: "Conductive Cascade",
      archiveLine: "Ione: 货运线停了下来，但这次尝试已经被写进城市档案。"
    });

    expect(result.profile.attemptLog).toHaveLength(1);
    expect(result.profile.attemptLog[0]).toMatchObject({
      result: "defeat",
      chapter: 2,
      stageId: "escort-freight",
      buildName: "Conductive Cascade"
    });
  });

  it("starts and sanitizes with discovered stage knowledge records", () => {
    expect(createInitialProfile().discoveredStageKnowledge).toEqual({});

    const profile = sanitizeProfile({
      lifetimeScrap: 12,
      discoveredStageKnowledge: {
        "restore-ring": {
          stageId: "restore-ring",
          title: "Clear pressure before charging",
          discovery: "Clear first, charge second.",
          summary: "Pattern verified: Clear first, charge second.",
          verifiedCount: 2
        },
        unsafe: {
          stageId: "../unsafe",
          title: "",
          discovery: "",
          summary: "",
          verifiedCount: -1
        }
      }
    });

    expect(profile.discoveredStageKnowledge["restore-ring"]).toMatchObject({
      stageId: "restore-ring",
      verifiedCount: 2
    });
    expect(profile.discoveredStageKnowledge.unsafe).toBeUndefined();
  });

  it("keeps only the newest six archived attempts", () => {
    let profile = createInitialProfile();

    for (let index = 0; index < 8; index += 1) {
      profile = recordRun(profile, 10, {
        result: index % 2 === 0 ? "victory" : "defeat",
        chapter: 1,
        stageId: `stage-${index}`,
        stageLabel: `Stage ${index}`,
        buildName: "Fallback Pattern",
        archiveLine: `Attempt ${index}`
      }).profile;
    }

    expect(profile.attemptLog).toHaveLength(6);
    expect(profile.attemptLog[0]?.stageId).toBe("stage-7");
    expect(profile.attemptLog[5]?.stageId).toBe("stage-2");
  });
});
