import { describe, expect, it } from "vitest";

import { getCampaignStageByIndex } from "./campaign";
import { getObjectiveGuidance } from "./objectiveGuidance";

describe("getObjectiveGuidance", () => {
  it("tells gate stages which relay needs attention", () => {
    const stage = getCampaignStageByIndex(1);
    const guidance = getObjectiveGuidance(stage, {
      gateBalanceState: {
        leftCharge: 0.4,
        rightCharge: 1.5,
        stableTime: 0,
        requiredStableTime: 16,
        relayFillPerSecond: 1.05,
        relayDrainPerSecond: 0.42,
        stableDecayPerSecond: 1,
        minimumHealthyCharge: 1.2,
        isComplete: false
      }
    });

    expect(guidance.prompt).toContain("LEFT gate");
  });

  it("keeps pointing at the weaker gate while both relays are technically healthy", () => {
    const stage = getCampaignStageByIndex(1);
    const guidance = getObjectiveGuidance(stage, {
      gateBalanceState: {
        leftCharge: 1.25,
        rightCharge: 2.4,
        stableTime: 4,
        requiredStableTime: 16,
        relayFillPerSecond: 1.05,
        relayDrainPerSecond: 0.42,
        stableDecayPerSecond: 1,
        minimumHealthyCharge: 1.2,
        isComplete: false
      }
    });

    expect(guidance.prompt).toContain("LEFT gate");
    expect(guidance.anchorId).toBe(stage.objective.kind === "dual-balance" ? stage.objective.left.id : undefined);
  });

  it("explains that dual gates must both stay healthy for stable time", () => {
    const stage = getCampaignStageByIndex(1);
    const guidance = getObjectiveGuidance(stage, {
      gateBalanceState: {
        leftCharge: 1.7,
        rightCharge: 1.8,
        stableTime: 2,
        requiredStableTime: 16,
        relayFillPerSecond: 1.05,
        relayDrainPerSecond: 0.42,
        stableDecayPerSecond: 1,
        minimumHealthyCharge: 1.2,
        isComplete: false
      }
    });

    expect(guidance.prompt).toMatch(/both|BOTH/i);
    expect(guidance.prompt).toMatch(/stable/i);
    expect(guidance.anchorId).toBe("balance-center");
  });

  it("tells pickup stages to secure the memory core before delivery", () => {
    const stage = getCampaignStageByIndex(2);
    const guidance = getObjectiveGuidance(stage, {
      recoveryState: {
        isCollected: false,
        isDelivered: false
      }
    });

    expect(guidance.prompt).toContain("gold memory core");
  });

  it("switches pickup stages to delivery guidance once the core is collected", () => {
    const stage = getCampaignStageByIndex(2);
    const guidance = getObjectiveGuidance(stage, {
      recoveryState: {
        isCollected: true,
        isDelivered: false
      }
    });

    expect(guidance.prompt).toContain("green archive lift");
  });
});
