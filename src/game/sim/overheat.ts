export interface OverheatState {
  heat: number;
  maxHeat: number;
  isJammed: boolean;
  jamTimer: number;
}

const JAM_DURATION = 2;
const COOL_RATE_PER_SECOND = 22;

export function createOverheatState(maxHeat = 100): OverheatState {
  return {
    heat: 0,
    maxHeat,
    isJammed: false,
    jamTimer: 0
  };
}

export function applyHeat(
  state: OverheatState,
  amount: number,
  options?: {
    jamDurationMultiplier?: number;
  }
): OverheatState {
  const nextHeat = Math.min(state.maxHeat, state.heat + amount);
  const jammed = nextHeat >= state.maxHeat;
  const jamDurationMultiplier = options?.jamDurationMultiplier ?? 1;

  return {
    ...state,
    heat: nextHeat,
    isJammed: jammed,
    jamTimer: jammed ? JAM_DURATION * jamDurationMultiplier : state.jamTimer
  };
}

export function tickOverheat(
  state: OverheatState,
  deltaSeconds: number,
  options?: {
    coolRateMultiplier?: number;
  }
): OverheatState {
  const coolRateMultiplier = options?.coolRateMultiplier ?? 1;
  const jamTimer = Math.max(0, state.jamTimer - deltaSeconds);

  return {
    ...state,
    heat: Math.max(0, state.heat - COOL_RATE_PER_SECOND * coolRateMultiplier * deltaSeconds),
    jamTimer,
    isJammed: jamTimer > 0
  };
}
