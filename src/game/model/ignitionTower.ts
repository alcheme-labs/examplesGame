export type IgnitionTowerPhase = "load" | "stabilize" | "ignite" | "complete";

export interface IgnitionTowerState {
  phase: IgnitionTowerPhase;
  loadProgress: number;
  requiredLoadSeconds: number;
  stabilizeProgress: number;
  requiredStabilizeSeconds: number;
  ignitionProgress: number;
  requiredIgnitionSeconds: number;
  isComplete: boolean;
}

export function createIgnitionTowerState(
  overrides: Partial<
    Pick<IgnitionTowerState, "requiredLoadSeconds" | "requiredStabilizeSeconds" | "requiredIgnitionSeconds">
  > = {}
): IgnitionTowerState {
  return {
    phase: "load",
    loadProgress: 0,
    requiredLoadSeconds: overrides.requiredLoadSeconds ?? 3.4,
    stabilizeProgress: 0,
    requiredStabilizeSeconds: overrides.requiredStabilizeSeconds ?? 6.2,
    ignitionProgress: 0,
    requiredIgnitionSeconds: overrides.requiredIgnitionSeconds ?? 2.6,
    isComplete: false
  };
}

export function tickIgnitionTowerState(
  state: IgnitionTowerState,
  deltaSeconds: number,
  context: {
    isInsideTowerRadius: boolean;
    battlefieldClear: boolean;
  }
): IgnitionTowerState {
  if (state.isComplete) {
    return state;
  }

  if (state.phase === "load") {
    const loadProgress = context.isInsideTowerRadius
      ? Math.min(state.requiredLoadSeconds, state.loadProgress + deltaSeconds)
      : Math.max(0, state.loadProgress - deltaSeconds * 0.35);

    if (loadProgress >= state.requiredLoadSeconds) {
      return {
        ...state,
        phase: "stabilize",
        loadProgress
      };
    }

    return {
      ...state,
      loadProgress
    };
  }

  if (state.phase === "stabilize") {
    const stabilizeProgress = context.isInsideTowerRadius
      ? Math.min(state.requiredStabilizeSeconds, state.stabilizeProgress + deltaSeconds)
      : Math.max(0, state.stabilizeProgress - deltaSeconds * 0.5);
    const readyToIgnite =
      stabilizeProgress >= state.requiredStabilizeSeconds && context.battlefieldClear;

    if (readyToIgnite) {
      return {
        ...state,
        phase: "ignite",
        stabilizeProgress
      };
    }

    return {
      ...state,
      stabilizeProgress
    };
  }

  const ignitionProgress = context.isInsideTowerRadius
    ? Math.min(state.requiredIgnitionSeconds, state.ignitionProgress + deltaSeconds)
    : Math.max(0, state.ignitionProgress - deltaSeconds * 0.8);
  const isComplete = ignitionProgress >= state.requiredIgnitionSeconds;

  return {
    ...state,
    phase: isComplete ? "complete" : "ignite",
    ignitionProgress,
    isComplete
  };
}
