import { describe, expect, it } from "vitest";

import {
  COOP_INPUT_HZ,
  COOP_PLAYER_LIMIT,
  COOP_SNAPSHOT_HZ,
  COOP_TOPICS,
  type CoopRunMode,
  isCoopPlayerLimitAllowed,
  normalizeCoopTransportMode
} from "./coopConfig";

describe("co-op config", () => {
  it("allows final co-op rooms to run with one to three active players", () => {
    expect(COOP_PLAYER_LIMIT).toBe(3);
    expect(isCoopPlayerLimitAllowed(0)).toBe(false);
    expect(isCoopPlayerLimitAllowed(1)).toBe(true);
    expect(isCoopPlayerLimitAllowed(2)).toBe(true);
    expect(isCoopPlayerLimitAllowed(3)).toBe(true);
    expect(isCoopPlayerLimitAllowed(4)).toBe(false);
    expect(isCoopPlayerLimitAllowed(2.5)).toBe(false);
  });

  it("names the real runtime transport modes used by the three-player stack", () => {
    const modes = ["solo", "websocket", "broadcast", "livekit"] satisfies CoopRunMode[];

    expect(modes).toEqual(["solo", "websocket", "broadcast", "livekit"]);
  });

  it("migrates the legacy persistent relay mode to the realtime websocket", () => {
    expect(normalizeCoopTransportMode("relay")).toBe("websocket");
    expect(normalizeCoopTransportMode("websocket")).toBe("websocket");
    expect(normalizeCoopTransportMode("livekit")).toBe("livekit");
    expect(normalizeCoopTransportMode("unknown")).toBe("websocket");
  });

  it("uses separate topics for inputs, snapshots, events, and receipts", () => {
    expect(COOP_TOPICS.input).toBe("last-ignition:input:v1");
    expect(COOP_TOPICS.snapshot).toBe("last-ignition:snapshot:v1");
    expect(COOP_TOPICS.event).toBe("last-ignition:event:v1");
    expect(COOP_TOPICS.receipt).toBe("last-ignition:receipt:v1");
  });

  it("keeps input rate higher than snapshot rate", () => {
    expect(COOP_INPUT_HZ).toBeGreaterThan(COOP_SNAPSHOT_HZ);
    expect(COOP_SNAPSHOT_HZ).toBe(12);
  });
});
