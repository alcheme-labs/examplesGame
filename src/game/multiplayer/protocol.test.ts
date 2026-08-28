import { describe, expect, it } from "vitest";

import {
  COOP_PROTOCOL_VERSION,
  createCoopTopic,
  createMatchId,
  createRngSeed,
  decodeCoopMessage,
  encodeCoopMessage,
  isCoopMessage,
  type CoopMessage
} from "./protocol";

const sender = {
  id: "peer-host",
  role: "host" as const,
  walletAddress: "Host111111111111111111111111111111111111111"
};

describe("co-op protocol", () => {
  it("creates a stable Waku/libp2p topic from cluster and match id", () => {
    expect(createCoopTopic({ cluster: "devnet", matchId: "match:alpha beta" })).toBe(
      "/last-ignition/coop/2/devnet/match-alpha-beta"
    );
    expect(createCoopTopic({ cluster: "devnet", matchId: "!!!" })).toBe(
      "/last-ignition/coop/2/devnet/unknown"
    );
  });

  it("roundtrips a hello message", () => {
    const message: CoopMessage = {
      type: "hello",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: "match-alpha",
      sender,
      sentAt: 100,
      seed: {
        matchId: "match-alpha",
        stageId: "restore-ring",
        createdAt: 100,
        rngSeed: "rng-alpha",
        participantWallets: {
          [sender.id]: sender.walletAddress
        }
      }
    };

    expect(decodeCoopMessage(encodeCoopMessage(message))).toEqual(message);
  });

  it("roundtrips the host run start that launches every room member", () => {
    const message: CoopMessage = {
      type: "run-start",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: "match-alpha",
      sender,
      sentAt: 150,
      runId: "run-alpha",
      stageId: "restore-ring",
      startedAt: 150
    };

    expect(decodeCoopMessage(encodeCoopMessage(message))).toEqual(message);
  });

  it("rejects messages from another protocol version", () => {
    expect(
      isCoopMessage({
        type: "ready",
        protocolVersion: 999,
        matchId: "match-alpha",
        sender,
        sentAt: 100,
        ready: true
      })
    ).toBe(false);
  });

  it("validates input messages before transport publish", () => {
    const validInput: CoopMessage = {
      type: "input",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: "match-alpha",
      sender,
      sentAt: 120,
      action: {
        tick: 12,
        playerId: "peer-host",
        move: { x: 0.5, y: -0.5 },
        dash: true,
        confirm: false,
        sequence: 4,
        sentAt: 119
      }
    };

    const invalidInput = {
      ...validInput,
      action: {
        ...validInput.action,
        move: { x: 2, y: 0 }
      }
    };

    expect(isCoopMessage(validInput)).toBe(true);
    expect(isCoopMessage(invalidInput)).toBe(false);
  });

  it("accepts player peers and rejects the old guest protocol role", () => {
    expect(
      isCoopMessage({
        type: "ready",
        protocolVersion: COOP_PROTOCOL_VERSION,
        matchId: "match-alpha",
        sender: {
          id: "peer-player-2",
          role: "player"
        },
        sentAt: 100,
        ready: true
      })
    ).toBe(true);

    expect(
      isCoopMessage({
        type: "ready",
        protocolVersion: COOP_PROTOCOL_VERSION,
        matchId: "match-alpha",
        sender: {
          id: "peer-guest",
          role: "guest"
        },
        sentAt: 100,
        ready: true
      })
    ).toBe(false);
  });

  it("roundtrips a three-player gameplay snapshot message", () => {
    const message: CoopMessage = {
      type: "game-snapshot",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: "match-alpha",
      sender,
      sentAt: 200,
      snapshot: {
        schemaVersion: 2,
        tick: 42,
        stageId: "restore-ring",
        hostPeerId: "peer-host",
        players: [
          { id: "peer-host", x: 100, y: 120, hull: 100, heat: 0, status: "alive", reviveProgress: 0 },
          { id: "peer-player-2", x: 140, y: 120, hull: 0, heat: 12, status: "downed", reviveProgress: 1.2 },
          { id: "peer-player-3", x: 160, y: 140, hull: 80, heat: 8, status: "alive", reviveProgress: 0 }
        ],
        enemies: [{ id: "enemy-1", kind: "scrapling", x: 300, y: 220, hull: 20 }],
        objective: {
          kind: "single-node",
          progress: 3.5,
          isComplete: false
        },
        scrap: 4,
        events: []
      }
    };

    expect(decodeCoopMessage(encodeCoopMessage(message))).toEqual(message);
  });

  it("rejects snapshots with too many active players", () => {
    const invalid = {
      type: "game-snapshot",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: "match-alpha",
      sender,
      sentAt: 200,
      snapshot: {
        schemaVersion: 2,
        tick: 42,
        stageId: "restore-ring",
        hostPeerId: "peer-host",
        players: [
          { id: "a", x: 1, y: 1, hull: 100, heat: 0, status: "alive", reviveProgress: 0 },
          { id: "b", x: 2, y: 2, hull: 100, heat: 0, status: "alive", reviveProgress: 0 },
          { id: "c", x: 3, y: 3, hull: 100, heat: 0, status: "alive", reviveProgress: 0 },
          { id: "d", x: 4, y: 4, hull: 100, heat: 0, status: "alive", reviveProgress: 0 }
        ],
        enemies: [],
        objective: { kind: "single-node", progress: 0, isComplete: false },
        scrap: 0,
        events: []
      }
    };

    expect(isCoopMessage(invalid)).toBe(false);
  });

  it("rejects stale v1 gameplay messages after the wire protocol change", () => {
    expect(
      isCoopMessage({
        type: "game-snapshot",
        protocolVersion: 1,
        matchId: "match-alpha",
        sender,
        sentAt: 200,
        snapshot: {
          schemaVersion: 1,
          tick: 42,
          stageId: "restore-ring",
          hostPeerId: "peer-host",
          players: [{ id: "peer-host", x: 100, y: 120, hull: 100, heat: 0, status: "alive", reviveProgress: 0 }],
          enemies: [],
          objective: { kind: "single-node", progress: 0, isComplete: false },
          scrap: 0,
          events: []
        }
      })
    ).toBe(false);
  });

  it("rejects gameplay snapshots with invalid player revive state", () => {
    const invalid = {
      type: "game-snapshot",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: "match-alpha",
      sender,
      sentAt: 200,
      snapshot: {
        schemaVersion: 2,
        tick: 42,
        stageId: "restore-ring",
        hostPeerId: "peer-host",
        players: [{ id: "peer-host", x: 100, y: 120, hull: 100, heat: 0, status: "dead", reviveProgress: -1 }],
        enemies: [],
        objective: { kind: "single-node", progress: 0, isComplete: false },
        scrap: 0,
        events: []
      }
    };

    expect(isCoopMessage(invalid)).toBe(false);
  });

  it("generates sanitized ids for match and rng seeds", () => {
    expect(createMatchId("abc:def")).toBe("match-abc-def");
    expect(createRngSeed("abc def")).toBe("rng-abc-def");
    expect(createMatchId("!!!")).toMatch(/^match-[a-zA-Z0-9_-]+/);
  });

  it("rejects negative counters and mismatched hello seeds", () => {
    const validInput: CoopMessage = {
      type: "input",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: "match-alpha",
      sender,
      sentAt: 120,
      action: {
        tick: 12,
        playerId: "peer-host",
        move: { x: 0.5, y: -0.5 },
        dash: true,
        confirm: false,
        sequence: 4,
        sentAt: 119
      }
    };

    expect(
      isCoopMessage({
        ...validInput,
        action: {
          ...validInput.action,
          tick: -1
        }
      })
    ).toBe(false);

    expect(
      isCoopMessage({
        type: "ready",
        protocolVersion: COOP_PROTOCOL_VERSION,
        matchId: "match-alpha",
        sender,
        sentAt: -1,
        ready: true
      })
    ).toBe(false);

    expect(
      isCoopMessage({
        type: "hello",
        protocolVersion: COOP_PROTOCOL_VERSION,
        matchId: "match-alpha",
        sender,
        sentAt: 100,
        seed: {
          matchId: "match-beta",
          stageId: "restore-ring",
          createdAt: 100,
          rngSeed: "rng-alpha"
        }
      })
    ).toBe(false);

    expect(
      isCoopMessage({
        type: "result",
        protocolVersion: COOP_PROTOCOL_VERSION,
        matchId: "match-alpha",
        sender,
        sentAt: 100,
        result: {
          stageId: "restore-ring",
          outcome: "cleared",
          durationSeconds: 10,
          scrap: 5,
          completedAt: 120,
          participants: [""]
        }
      })
    ).toBe(false);
  });
});
