export interface EscortPoint {
  x: number;
  y: number;
}

export interface EscortState {
  path: EscortPoint[];
  speed: number;
  segmentIndex: number;
  position: EscortPoint;
  isComplete: boolean;
}

export interface SequentialNodesState {
  progress: number[];
  requiredSeconds: number;
  activeNodeIndex: number;
  isComplete: boolean;
}

export interface HoldZoneState {
  progress: number;
  requiredSeconds: number;
  isComplete: boolean;
}

export function createEscortState(config: { path: EscortPoint[]; speed: number }): EscortState {
  return {
    path: config.path,
    speed: config.speed,
    segmentIndex: 0,
    position: { ...config.path[0]! },
    isComplete: false
  };
}

export function tickEscortState(
  state: EscortState,
  deltaSeconds: number,
  isEscorting: boolean
): EscortState {
  if (state.isComplete || !isEscorting) {
    return state;
  }

  let remainingDistance = state.speed * deltaSeconds;
  let segmentIndex = state.segmentIndex;
  let position = { ...state.position };

  while (remainingDistance > 0 && segmentIndex < state.path.length - 1) {
    const target = state.path[segmentIndex + 1]!;
    const dx = target.x - position.x;
    const dy = target.y - position.y;
    const distance = Math.hypot(dx, dy);

    if (distance <= remainingDistance) {
      position = { ...target };
      remainingDistance -= distance;
      segmentIndex += 1;
      continue;
    }

    const ratio = remainingDistance / distance;
    position = {
      x: position.x + dx * ratio,
      y: position.y + dy * ratio
    };
    remainingDistance = 0;
  }

  return {
    ...state,
    position,
    segmentIndex,
    isComplete: segmentIndex >= state.path.length - 1
  };
}

export function createSequentialNodesState(nodeCount: number, requiredSeconds: number): SequentialNodesState {
  return {
    progress: Array.from({ length: nodeCount }, () => 0),
    requiredSeconds,
    activeNodeIndex: 0,
    isComplete: false
  };
}

export function tickSequentialNodesState(
  state: SequentialNodesState,
  deltaSeconds: number,
  isCharging: boolean,
  drainPerSecond = 0.35
): SequentialNodesState {
  if (state.isComplete) {
    return state;
  }

  const progress = [...state.progress];
  const currentIndex = state.activeNodeIndex;
  progress[currentIndex] = isCharging
    ? Math.min(state.requiredSeconds, progress[currentIndex]! + deltaSeconds)
    : Math.max(0, progress[currentIndex]! - deltaSeconds * drainPerSecond);

  let activeNodeIndex = currentIndex;

  if (progress[currentIndex] >= state.requiredSeconds && currentIndex < progress.length - 1) {
    activeNodeIndex += 1;
  }

  return {
    ...state,
    progress,
    activeNodeIndex,
    isComplete:
      progress.every((entry) => entry >= state.requiredSeconds) ||
      (activeNodeIndex === progress.length - 1 && progress[progress.length - 1]! >= state.requiredSeconds)
  };
}

export function createHoldZoneState(requiredSeconds: number): HoldZoneState {
  return {
    progress: 0,
    requiredSeconds,
    isComplete: false
  };
}

export function tickHoldZoneState(
  state: HoldZoneState,
  deltaSeconds: number,
  isHolding: boolean,
  drainPerSecond = 0.45
): HoldZoneState {
  if (state.isComplete) {
    return state;
  }

  const progress = isHolding
    ? Math.min(state.requiredSeconds, state.progress + deltaSeconds)
    : Math.max(0, state.progress - deltaSeconds * drainPerSecond);

  return {
    ...state,
    progress,
    isComplete: progress >= state.requiredSeconds
  };
}
