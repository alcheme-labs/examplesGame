export interface ChapterOneStageDefinition {
  id: "restore-ring" | "stabilize-gates" | "recover-memory" | "ignite-tower";
  label: string;
  objectiveLabel: string;
  briefing: string;
}

export interface NodeChargeState {
  progress: number;
  requiredProgress: number;
  isComplete: boolean;
}

export interface GateBalanceState {
  leftCharge: number;
  rightCharge: number;
  stableTime: number;
  requiredStableTime: number;
  relayFillPerSecond: number;
  relayDrainPerSecond: number;
  stableDecayPerSecond: number;
  minimumHealthyCharge: number;
  isComplete: boolean;
}

export interface RecoveryState {
  isCollected: boolean;
  isDelivered: boolean;
}

export const CHAPTER_ONE_STAGES: ChapterOneStageDefinition[] = [
  {
    id: "restore-ring",
    label: "1-1 失压外环",
    objectiveLabel: "接通第一段供能环",
    briefing: "靠近维修节点，顶住初次扰动，让外环重新亮起来。"
  },
  {
    id: "stabilize-gates",
    label: "1-2 输电门阵",
    objectiveLabel: "维持双门供能平衡",
    briefing: "在左右门阵间切换，让两侧输电同时保持稳定。"
  },
  {
    id: "recover-memory",
    label: "1-3 灰烬仓",
    objectiveLabel: "回收第一枚记忆锭",
    briefing: "拾取记忆锭并带回装填区，不要让它在路上碎掉。"
  },
  {
    id: "ignite-tower",
    label: "1-4 醒炉塔",
    objectiveLabel: "为外环炉塔完成点火",
    briefing: "守住炉塔装填窗口，直到点火链完整闭合。"
  }
];

export function createNodeChargeState(requiredProgress: number): NodeChargeState {
  return {
    progress: 0,
    requiredProgress,
    isComplete: false
  };
}

export function tickNodeChargeState(
  state: NodeChargeState,
  deltaSeconds: number,
  isCharging: boolean,
  drainPerSecond = 0.35
): NodeChargeState {
  if (state.isComplete) {
    return state;
  }

  const nextProgress = isCharging
    ? Math.min(state.requiredProgress, state.progress + deltaSeconds)
    : Math.max(0, state.progress - deltaSeconds * drainPerSecond);

  return {
    ...state,
    progress: nextProgress,
    isComplete: nextProgress >= state.requiredProgress
  };
}

export function createGateBalanceState(
  overrides: Partial<
    Pick<
      GateBalanceState,
      "requiredStableTime" | "relayFillPerSecond" | "relayDrainPerSecond" | "stableDecayPerSecond" | "minimumHealthyCharge"
    >
  > = {}
): GateBalanceState {
  return {
    leftCharge: 0,
    rightCharge: 0,
    stableTime: 0,
    requiredStableTime: overrides.requiredStableTime ?? 45,
    relayFillPerSecond: overrides.relayFillPerSecond ?? 0.62,
    relayDrainPerSecond: overrides.relayDrainPerSecond ?? 0.38,
    stableDecayPerSecond: overrides.stableDecayPerSecond ?? 1,
    minimumHealthyCharge: overrides.minimumHealthyCharge ?? 1.5,
    isComplete: false
  };
}

export function tickGateBalanceState(
  state: GateBalanceState,
  deltaSeconds: number,
  chargeLeft: boolean,
  chargeRight: boolean
): GateBalanceState {
  if (state.isComplete) {
    return state;
  }

  const leftCharge = advanceRelayCharge(
    state.leftCharge,
    deltaSeconds,
    chargeLeft,
    state.relayFillPerSecond,
    state.relayDrainPerSecond
  );
  const rightCharge = advanceRelayCharge(
    state.rightCharge,
    deltaSeconds,
    chargeRight,
    state.relayFillPerSecond,
    state.relayDrainPerSecond
  );
  const bothHealthy =
    leftCharge >= state.minimumHealthyCharge && rightCharge >= state.minimumHealthyCharge;
  const stableTime = bothHealthy
    ? Math.min(state.requiredStableTime, state.stableTime + deltaSeconds)
    : Math.max(0, state.stableTime - deltaSeconds * state.stableDecayPerSecond);

  return {
    ...state,
    leftCharge,
    rightCharge,
    stableTime,
    isComplete: stableTime >= state.requiredStableTime
  };
}

export function createRecoveryState(): RecoveryState {
  return {
    isCollected: false,
    isDelivered: false
  };
}

export function pickUpRecoveryCore(state: RecoveryState): RecoveryState {
  if (state.isCollected) {
    return state;
  }

  return {
    ...state,
    isCollected: true
  };
}

export function deliverRecoveredCore(state: RecoveryState): RecoveryState {
  if (!state.isCollected || state.isDelivered) {
    return state;
  }

  return {
    ...state,
    isDelivered: true
  };
}

function advanceRelayCharge(
  current: number,
  deltaSeconds: number,
  isActive: boolean,
  fillPerSecond: number,
  drainPerSecond: number
) {
  const next = isActive
    ? current + deltaSeconds * fillPerSecond
    : current - deltaSeconds * drainPerSecond;

  return Math.max(0, next);
}
