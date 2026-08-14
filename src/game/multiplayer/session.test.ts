import { describe, expect, it } from "vitest";

import { createCoopTopic, type CoopMatchSeed, type CoopPeer } from "./protocol";
import { createCoopSession } from "./session";
import { createLoopbackTransport } from "./transport";

const seed: CoopMatchSeed = {
  matchId: "match-alpha",
  stageId: "stabilize-gates",
  createdAt: 100,
  rngSeed: "rng-alpha"
};

const host: CoopPeer = {
  id: "host-peer",
  role: "host",
  walletAddress: "Host111111111111111111111111111111111111111"
};

const playerTwo: CoopPeer = {
  id: "player-2-peer",
  role: "player",
  walletAddress: "PlayerTwo1111111111111111111111111111111111"
};

const playerThree: CoopPeer = {
  id: "player-3-peer",
  role: "player",
  walletAddress: "PlayerThree11111111111111111111111111111111"
};

describe("co-op session", () => {
  it("discovers three peers through transport hello messages", async () => {
    const topic = createCoopTopic({ cluster: "devnet", matchId: seed.matchId });
    const hostSession = createCoopSession({
      transport: createLoopbackTransport("host-loopback"),
      topic,
      seed,
      localPeer: host,
      now: () => 100
    });
    const playerTwoSession = createCoopSession({
      transport: createLoopbackTransport("player-2-loopback"),
      topic,
      seed,
      localPeer: playerTwo,
      now: () => 101
    });
    const playerThreeSession = createCoopSession({
      transport: createLoopbackTransport("player-3-loopback"),
      topic,
      seed,
      localPeer: playerThree,
      now: () => 102
    });

    await hostSession.start();
    await playerTwoSession.start();
    await playerThreeSession.start();

    expect(hostSession.getSnapshot().remotePeers.map((peer) => peer.id).sort()).toEqual([
      "player-2-peer",
      "player-3-peer"
    ]);
    expect(playerTwoSession.getSnapshot().remotePeers.map((peer) => peer.id).sort()).toEqual([
      "host-peer",
      "player-3-peer"
    ]);
    expect(playerThreeSession.getSnapshot().remotePeers.map((peer) => peer.id).sort()).toEqual([
      "host-peer",
      "player-2-peer"
    ]);

    await hostSession.dispose();
    await playerTwoSession.dispose();
    await playerThreeSession.dispose();
  });

  it("tracks ready state for all three peers", async () => {
    const topic = createCoopTopic({ cluster: "devnet", matchId: seed.matchId });
    const hostSession = createCoopSession({
      transport: createLoopbackTransport("host-loopback"),
      topic,
      seed,
      localPeer: host,
      now: () => 100
    });
    const playerTwoSession = createCoopSession({
      transport: createLoopbackTransport("player-2-loopback"),
      topic,
      seed,
      localPeer: playerTwo,
      now: () => 101
    });
    const playerThreeSession = createCoopSession({
      transport: createLoopbackTransport("player-3-loopback"),
      topic,
      seed,
      localPeer: playerThree,
      now: () => 102
    });

    await hostSession.start();
    await playerTwoSession.start();
    await playerThreeSession.start();
    await hostSession.setReady(true);
    await playerTwoSession.setReady(true);
    await playerThreeSession.setReady(true);

    expect(hostSession.getSnapshot().isEveryoneReady).toBe(true);
    expect(playerTwoSession.getSnapshot().isEveryoneReady).toBe(true);
    expect(playerThreeSession.getSnapshot().isEveryoneReady).toBe(true);

    await hostSession.dispose();
    await playerTwoSession.dispose();
    await playerThreeSession.dispose();
  });
});
