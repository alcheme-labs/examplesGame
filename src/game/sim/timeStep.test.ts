import { describe, expect, it } from "vitest";

import { splitFixedTimeSteps } from "./timeStep";

describe("splitFixedTimeSteps", () => {
  it("splits a long deterministic advance into capped scene updates", () => {
    expect(splitFixedTimeSteps(125, 50)).toEqual([50, 50, 25]);
    expect(splitFixedTimeSteps(250, 50)).toEqual([50, 50, 50, 50, 50]);
  });

  it("preserves short advances and ignores non-positive durations", () => {
    expect(splitFixedTimeSteps(16, 50)).toEqual([16]);
    expect(splitFixedTimeSteps(0, 50)).toEqual([]);
    expect(splitFixedTimeSteps(-20, 50)).toEqual([]);
  });
});
