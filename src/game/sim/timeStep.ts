export function splitFixedTimeSteps(totalMilliseconds: number, maxStepMilliseconds = 50) {
  const safeTotal = Math.max(0, Math.round(totalMilliseconds));
  const safeMaxStep = Math.max(1, Math.round(maxStepMilliseconds));
  const steps: number[] = [];
  let remaining = safeTotal;

  while (remaining > 0) {
    const step = Math.min(safeMaxStep, remaining);
    steps.push(step);
    remaining -= step;
  }

  return steps;
}
