import type { CampaignStage } from "./campaign";
import type { GateBalanceState, RecoveryState } from "./chapterOne";

export interface ObjectiveGuidance {
  prompt: string;
  anchorId?: string;
}

const STABLE_GATE_PROMPT = "Keep BOTH gates charged. Stable time only rises while both gates are above the safe mark.";

export function getObjectiveGuidance(
  stage: CampaignStage,
  state: {
    gateBalanceState?: GateBalanceState;
    recoveryState?: RecoveryState;
  }
): ObjectiveGuidance {
  if (stage.objective.kind === "dual-balance") {
    const gateState = state.gateBalanceState;

    if (!gateState) {
      return { prompt: "Charge both gates and keep them balanced." };
    }

    if (gateState.isComplete) {
      return { prompt: "Gate array stable.", anchorId: "balance-center" };
    }

    if (gateState.leftCharge < gateState.minimumHealthyCharge && gateState.rightCharge < gateState.minimumHealthyCharge) {
      return { prompt: "Charge the LEFT gate first, then stabilize the RIGHT gate.", anchorId: stage.objective.left.id };
    }

    if (gateState.leftCharge < gateState.minimumHealthyCharge) {
      return { prompt: "LEFT gate is dropping. Step inside to recharge it.", anchorId: stage.objective.left.id };
    }

    if (gateState.rightCharge < gateState.minimumHealthyCharge) {
      return { prompt: "RIGHT gate is dropping. Step inside to recharge it.", anchorId: stage.objective.right.id };
    }

    if (Math.abs(gateState.leftCharge - gateState.rightCharge) <= 0.35) {
      return { prompt: STABLE_GATE_PROMPT, anchorId: "balance-center" };
    }

    if (gateState.leftCharge <= gateState.rightCharge) {
      return {
        prompt: "Both gates are live. Top off the LEFT gate before it drops again.",
        anchorId: stage.objective.left.id
      };
    }

    return {
      prompt: "Both gates are live. Top off the RIGHT gate before it drops again.",
      anchorId: stage.objective.right.id
    };
  }

  if (stage.objective.kind === "pickup-deliver") {
    const recoveryState = state.recoveryState;

    if (!recoveryState || !recoveryState.isCollected) {
      return { prompt: "Move into the gold memory core to secure it.", anchorId: stage.objective.pickup.id };
    }

    if (!recoveryState.isDelivered) {
      return { prompt: "Carry the memory core to the green archive lift.", anchorId: stage.objective.deliver.id };
    }

    return { prompt: "Memory delivered.", anchorId: stage.objective.deliver.id };
  }

  return { prompt: stage.objectiveLabel };
}
