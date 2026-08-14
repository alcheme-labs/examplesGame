import { describe, expect, it } from "vitest";

import { createMockVoiceRoomAdapter } from "../voice/mockVoiceRoomAdapter";
import { createCoopTopic, type CoopMatchSeed, type CoopPeer } from "./protocol";
import { createCoopRoomController } from "./coopRoom";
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
  displayName: "Host"
};

const playerTwo: CoopPeer = {
  id: "player-2-peer",
  role: "player",
  displayName: "Player Two"
};

describe("co-op room controller", () => {
  it("combines ready state with a third-party voice room", async () => {
    const voiceAdapter = createMockVoiceRoomAdapter();
    const topic = createCoopTopic({ cluster: "devnet", matchId: seed.matchId });
    const hostRoom = createCoopRoomController({
      transport: createLoopbackTransport("host-loopback"),
      voiceAdapter,
      topic,
      seed,
      localPeer: host
    });
    const playerTwoRoom = createCoopRoomController({
      transport: createLoopbackTransport("player-2-loopback"),
      voiceAdapter,
      topic,
      seed,
      localPeer: playerTwo
    });

    await hostRoom.start();
    await playerTwoRoom.start();
    await hostRoom.joinVoice();
    await playerTwoRoom.joinVoice();
    await hostRoom.setReady(true);
    await playerTwoRoom.setReady(true);

    expect(hostRoom.getSnapshot().session.isEveryoneReady).toBe(true);
    expect(hostRoom.getSnapshot().voice?.participants).toHaveLength(2);
    expect(hostRoom.getSnapshot().isReadyToLaunch).toBe(true);

    await hostRoom.dispose();
    await playerTwoRoom.dispose();
  });

  it("keeps game room ready state separate from voice connection state", async () => {
    const voiceAdapter = createMockVoiceRoomAdapter();
    const topic = createCoopTopic({ cluster: "devnet", matchId: seed.matchId });
    const hostRoom = createCoopRoomController({
      transport: createLoopbackTransport("host-loopback"),
      voiceAdapter,
      topic,
      seed,
      localPeer: host
    });
    const playerTwoRoom = createCoopRoomController({
      transport: createLoopbackTransport("player-2-loopback"),
      voiceAdapter,
      topic,
      seed,
      localPeer: playerTwo
    });

    await hostRoom.start();
    await playerTwoRoom.start();
    await hostRoom.setReady(true);
    await playerTwoRoom.setReady(true);

    expect(hostRoom.getSnapshot().session.isEveryoneReady).toBe(true);
    expect(hostRoom.getSnapshot().voice).toBeNull();
    expect(hostRoom.getSnapshot().isReadyToLaunch).toBe(false);

    await hostRoom.dispose();
    await playerTwoRoom.dispose();
  });
});
