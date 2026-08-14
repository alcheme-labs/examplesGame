import { describe, expect, it } from "vitest";

import { createInitialProfile, recordRun } from "./profile";

describe("chapter ledger", () => {
  it("tracks attempts, victories, and the latest archive line by chapter", () => {
    const result = recordRun(createInitialProfile(), 88, {
      result: "victory",
      chapter: 3,
      stageId: "slag-valves",
      stageLabel: "3-2 熔渣阀列",
      buildName: "Overheat Break",
      archiveLine: "Morrow: 熔渣阀列重新喘气了。"
    });

    expect(result.profile.chapterLedger[3]).toMatchObject({
      attempts: 1,
      victories: 1,
      latestStageLabel: "3-2 熔渣阀列",
      latestBuildName: "Overheat Break",
      latestArchiveLine: "Morrow: 熔渣阀列重新喘气了。"
    });
  });
});
