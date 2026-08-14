import { describe, expect, it } from "vitest";

import {
  KNOWLEDGE_RULES,
  createStageKnowledgeTelemetry,
  evaluateStageKnowledgeAttempt,
  getStageKnowledgeAssistMultiplier,
  mergeDiscoveredStageKnowledge,
  recordStageKnowledgeTelemetry
} from "./stageKnowledge";

describe("stage knowledge rules", () => {
  it("defines knowledge rules for the first three co-op stages", () => {
    expect(Object.keys(KNOWLEDGE_RULES)).toEqual(["restore-ring", "stabilize-gates", "recover-memory"]);
    expect(KNOWLEDGE_RULES["restore-ring"]?.discovery).toContain("repair circle");
    expect(KNOWLEDGE_RULES["stabilize-gates"]?.discovery).toMatch(/split/i);
    expect(KNOWLEDGE_RULES["recover-memory"]?.discovery).toMatch(/carrier|carry/i);
  });

  it("returns a failure hint when players enter the first repair circle too early under pressure", () => {
    const telemetry = recordStageKnowledgeTelemetry(createStageKnowledgeTelemetry(), {
      firstObjectiveEntrySeconds: 1.8,
      maxEnemiesDuringObjective: 5,
      bestLowPressureObjectiveSeconds: 1.2
    });

    const insight = evaluateStageKnowledgeAttempt("restore-ring", "defeat", telemetry);

    expect(insight).toMatchObject({
      stageId: "restore-ring",
      status: "hint",
      verified: false
    });
    expect(insight?.summary).toContain("too early");
    expect(insight?.nextTry).toMatch(/clear/i);
  });

  it("verifies the first repair-circle rule after low-pressure objective time", () => {
    const telemetry = recordStageKnowledgeTelemetry(createStageKnowledgeTelemetry(), {
      firstObjectiveEntrySeconds: 7,
      maxEnemiesDuringObjective: 2,
      bestLowPressureObjectiveSeconds: 4.4
    });

    const insight = evaluateStageKnowledgeAttempt("restore-ring", "victory", telemetry);

    expect(insight).toMatchObject({
      stageId: "restore-ring",
      status: "verified",
      verified: true
    });
    expect(insight?.summary).toContain("verified");
    expect(insight?.discovery).toContain("repair circle");
  });

  it("merges verified discoveries without duplicating failed hints", () => {
    const hint = evaluateStageKnowledgeAttempt(
      "stabilize-gates",
      "defeat",
      recordStageKnowledgeTelemetry(createStageKnowledgeTelemetry(), { splitObjectiveSeconds: 1 })
    );
    const verified = evaluateStageKnowledgeAttempt(
      "stabilize-gates",
      "victory",
      recordStageKnowledgeTelemetry(createStageKnowledgeTelemetry(), { splitObjectiveSeconds: 9 })
    );

    const afterHint = mergeDiscoveredStageKnowledge({}, hint);
    const afterFirstClear = mergeDiscoveredStageKnowledge(afterHint, verified);
    const afterSecondClear = mergeDiscoveredStageKnowledge(afterFirstClear, verified);

    expect(afterHint).toEqual({});
    expect(afterSecondClear["stabilize-gates"]).toMatchObject({
      stageId: "stabilize-gates",
      verifiedCount: 2
    });
  });

  it("grants a small objective assist only after a stage pattern is discovered", () => {
    const discovered = mergeDiscoveredStageKnowledge(
      {},
      evaluateStageKnowledgeAttempt(
        "restore-ring",
        "victory",
        recordStageKnowledgeTelemetry(createStageKnowledgeTelemetry(), {
          bestLowPressureObjectiveSeconds: 4.5
        })
      )
    );

    expect(getStageKnowledgeAssistMultiplier({}, "restore-ring")).toBe(1);
    expect(getStageKnowledgeAssistMultiplier(discovered, "restore-ring")).toBeGreaterThan(1);
    expect(getStageKnowledgeAssistMultiplier(discovered, "stabilize-gates")).toBe(1);
  });
});
