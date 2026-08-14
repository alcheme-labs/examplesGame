export interface DashState {
  cooldownRemaining: number;
  durationRemaining: number;
  isDashing: boolean;
  direction: { x: number; y: number };
  cooldownSeconds: number;
  durationSeconds: number;
  speedMultiplier: number;
  damageMultiplier: number;
}

export function createDashState(overrides: Partial<DashState> = {}): DashState {
  return {
    cooldownRemaining: overrides.cooldownRemaining ?? 0,
    durationRemaining: overrides.durationRemaining ?? 0,
    isDashing: overrides.isDashing ?? false,
    direction: overrides.direction ?? { x: 0, y: -1 },
    cooldownSeconds: overrides.cooldownSeconds ?? 1.05,
    durationSeconds: overrides.durationSeconds ?? 0.16,
    speedMultiplier: overrides.speedMultiplier ?? 3.15,
    damageMultiplier: overrides.damageMultiplier ?? 0.18
  };
}

export function startDash(
  state: DashState,
  input: { x: number; y: number },
  fallbackDirection: { x: number; y: number } = state.direction
): DashState {
  if (state.cooldownRemaining > 0 || state.isDashing) {
    return state;
  }

  const direction = normalizeVector(input, normalizeVector(fallbackDirection, { x: 0, y: -1 }));

  return {
    ...state,
    cooldownRemaining: state.cooldownSeconds,
    durationRemaining: state.durationSeconds,
    isDashing: true,
    direction
  };
}

export function tickDash(state: DashState, deltaSeconds: number): DashState {
  const safeDelta = Math.max(0, deltaSeconds);
  const durationRemaining = Math.max(0, state.durationRemaining - safeDelta);
  const cooldownRemaining = Math.max(0, state.cooldownRemaining - safeDelta);

  return {
    ...state,
    cooldownRemaining,
    durationRemaining,
    isDashing: durationRemaining > 0
  };
}

export function getDashMovementMultiplier(state: DashState) {
  return state.isDashing ? state.speedMultiplier : 1;
}

export function getDashDamageMultiplier(state: DashState) {
  return state.isDashing ? state.damageMultiplier : 1;
}

function normalizeVector(
  vector: { x: number; y: number },
  fallback: { x: number; y: number }
) {
  const length = Math.hypot(vector.x, vector.y);

  if (length <= 0.0001) {
    return fallback;
  }

  return {
    x: vector.x / length,
    y: vector.y / length
  };
}
