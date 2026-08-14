import type { CampaignStageId } from "./campaign";

export type StageKnowledgeStatus = "hint" | "verified";

export interface StageKnowledgeRule {
  stageId: CampaignStageId;
  title: string;
  titleZh: string;
  mistake: string;
  discovery: string;
  discoveryZh: string;
  failHint: string;
  failHintZh: string;
  nextTry: string;
  nextTryZh: string;
}

export interface StageKnowledgeTelemetry {
  firstObjectiveEntrySeconds: number | null;
  maxEnemiesDuringObjective: number;
  bestLowPressureObjectiveSeconds: number;
  splitObjectiveSeconds: number;
  carrierEscortSeconds: number;
}

export interface StageKnowledgeAttemptInsight extends StageKnowledgeRule {
  status: StageKnowledgeStatus;
  verified: boolean;
  summary: string;
}

export interface DiscoveredStageKnowledge {
  stageId: CampaignStageId;
  title: string;
  discovery: string;
  summary: string;
  verifiedCount: number;
}

export const KNOWLEDGE_RULES: Partial<Record<CampaignStageId, StageKnowledgeRule>> = {
  "restore-ring": {
    stageId: "restore-ring",
    title: "Clear pressure before charging",
    titleZh: "先清压，再充能",
    mistake: "Entering the repair circle immediately draws pressure before the lane is clean.",
    discovery: "Clear the first disruption wave, then send one player into the repair circle while the others hold the edge.",
    discoveryZh: "先清掉第一波扰动，再让一人进入维修圈，其余队友守住边缘。",
    failHint: "The repair circle pulled too much pressure before the team had cleared the lane.",
    failHintZh: "维修圈在清场前吸引了过多压力，导致充能被打断。",
    nextTry: "Clear enemies first, then charge the node with one player while the rest guard the rim.",
    nextTryZh: "下次先清敌，再让一人充能，其余队友守住圈边。"
  },
  "stabilize-gates": {
    stageId: "stabilize-gates",
    title: "Split the gate team",
    titleZh: "左右分工守门",
    mistake: "Stacking everyone on one gate lets the other side drain out.",
    discovery: "Split across both gates and rotate only when one side starts dropping.",
    discoveryZh: "左右门阵必须分工维持，只在一侧掉压时轮换支援。",
    failHint: "The gates failed because the team did not hold both sides long enough.",
    failHintZh: "门阵失败是因为队伍没有同时守住两侧足够久。",
    nextTry: "Assign left and right holders before the wave starts, then rotate the spare player.",
    nextTryZh: "下次开局先分配左右守门位，第三人只做轮换支援。"
  },
  "recover-memory": {
    stageId: "recover-memory",
    title: "Escort the memory carrier",
    titleZh: "护送记忆携带者",
    mistake: "The carrier rushing alone turns the return path into a collapse.",
    discovery: "Let one player carry the memory core while teammates clear the route and body-block pressure.",
    discoveryZh: "一人携带记忆核心，队友提前清路并替携带者挡住压力。",
    failHint: "The memory run failed because the carrier route was not protected.",
    failHintZh: "记忆回收失败是因为携带者路线没有被保护。",
    nextTry: "Keep the carrier behind the screen line and clear the archive-lift path first.",
    nextTryZh: "下次让携带者站在清场线后面，先清出档案升降台路径。"
  }
};

export function createStageKnowledgeTelemetry(): StageKnowledgeTelemetry {
  return {
    firstObjectiveEntrySeconds: null,
    maxEnemiesDuringObjective: 0,
    bestLowPressureObjectiveSeconds: 0,
    splitObjectiveSeconds: 0,
    carrierEscortSeconds: 0
  };
}

export function recordStageKnowledgeTelemetry(
  telemetry: StageKnowledgeTelemetry,
  patch: Partial<StageKnowledgeTelemetry>
): StageKnowledgeTelemetry {
  return {
    firstObjectiveEntrySeconds:
      telemetry.firstObjectiveEntrySeconds ?? patch.firstObjectiveEntrySeconds ?? null,
    maxEnemiesDuringObjective: Math.max(
      telemetry.maxEnemiesDuringObjective,
      patch.maxEnemiesDuringObjective ?? 0
    ),
    bestLowPressureObjectiveSeconds: Math.max(
      telemetry.bestLowPressureObjectiveSeconds,
      patch.bestLowPressureObjectiveSeconds ?? 0
    ),
    splitObjectiveSeconds: Math.max(telemetry.splitObjectiveSeconds, patch.splitObjectiveSeconds ?? 0),
    carrierEscortSeconds: Math.max(telemetry.carrierEscortSeconds, patch.carrierEscortSeconds ?? 0)
  };
}

export function evaluateStageKnowledgeAttempt(
  stageId: CampaignStageId,
  result: "victory" | "defeat",
  telemetry: StageKnowledgeTelemetry
): StageKnowledgeAttemptInsight | null {
  const rule = KNOWLEDGE_RULES[stageId];
  if (!rule) {
    return null;
  }

  const verified = result === "victory" || isRuleVerified(stageId, telemetry);
  if (verified) {
    return {
      ...rule,
      status: "verified",
      verified: true,
      summary: `Pattern verified: ${rule.discovery}`
    };
  }

  return {
    ...rule,
    status: "hint",
    verified: false,
    summary: getFailureSummary(stageId, rule, telemetry)
  };
}

export function mergeDiscoveredStageKnowledge(
  current: Record<string, DiscoveredStageKnowledge>,
  insight: StageKnowledgeAttemptInsight | null
): Record<string, DiscoveredStageKnowledge> {
  if (!insight?.verified) {
    return current;
  }

  const existing = current[insight.stageId];
  return {
    ...current,
    [insight.stageId]: {
      stageId: insight.stageId,
      title: insight.title,
      discovery: insight.discovery,
      summary: insight.summary,
      verifiedCount: (existing?.verifiedCount ?? 0) + 1
    }
  };
}

export function getStageKnowledgeAssistMultiplier(
  discovered: Record<string, DiscoveredStageKnowledge>,
  stageId: CampaignStageId
) {
  return discovered[stageId]?.verifiedCount ? 1.18 : 1;
}

function isRuleVerified(stageId: CampaignStageId, telemetry: StageKnowledgeTelemetry) {
  if (stageId === "restore-ring") {
    return telemetry.bestLowPressureObjectiveSeconds >= 4;
  }
  if (stageId === "stabilize-gates") {
    return telemetry.splitObjectiveSeconds >= 8;
  }
  if (stageId === "recover-memory") {
    return telemetry.carrierEscortSeconds >= 5;
  }
  return false;
}

function getFailureSummary(
  stageId: CampaignStageId,
  rule: StageKnowledgeRule,
  telemetry: StageKnowledgeTelemetry
) {
  if (
    stageId === "restore-ring" &&
    (telemetry.firstObjectiveEntrySeconds ?? Number.POSITIVE_INFINITY) < 4 &&
    telemetry.maxEnemiesDuringObjective >= 4
  ) {
    return "You entered the repair circle too early and pulled pressure before the lane was clear.";
  }

  return rule.failHint;
}
