import { describe, expect, it } from "vitest";

import { getBuildIdentity } from "./buildIdentity";

describe("getBuildIdentity", () => {
  it("classifies conductive projectile loadouts as conductive cascade", () => {
    const build = getBuildIdentity(["pulse-cannon", "arc-battery", "ion-fan", null, null, null]);

    expect(build.id).toBe("conductive-cascade");
  });

  it("classifies heat-heavy loadouts as overheat break", () => {
    const build = getBuildIdentity(["slag-saw", "flare-lance", "shatter-pulse", null, null, null]);

    expect(build.id).toBe("overheat-break");
  });

  it("classifies defensive utility loadouts as bulwark escort", () => {
    const build = getBuildIdentity(["field-plating", "bulwark-node", "magnet-spike", null, null, null]);

    expect(build.id).toBe("bulwark-escort");
  });

  it("keeps rare objective-defense loadouts inside the bulwark escort identity", () => {
    const build = getBuildIdentity(["field-plating", "bulwark-node", "ward-anchor", null, null, null]);

    expect(build.id).toBe("bulwark-escort");
  });
});
