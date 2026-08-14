import { describe, expect, it } from "vitest";

import {
  createInitialDemoCoopState,
  hostDemoCoopRoom,
  isDemoCoopLaunchReady,
  joinDemoCoopRoom,
  leaveDemoCoopRoom,
  toggleDemoCoopReady
} from "./demoCoopState";

describe("demo co-op state", () => {
  it("starts in solo mode", () => {
    expect(createInitialDemoCoopState()).toEqual({
      role: "solo",
      roomId: null,
      capacity: 3,
      hostPeerId: null,
      localPeerId: null,
      players: [],
      localReady: false,
      remoteReady: false,
      remoteConnected: false,
      remoteDisplayName: null
    });
  });

  it("creates host and guest mock rooms from the current stage", () => {
    expect(hostDemoCoopRoom("restore-ring")).toMatchObject({
      role: "host",
      roomId: "coop-restore-ring",
      capacity: 3,
      hostPeerId: "host",
      localPeerId: "host",
      players: [
        expect.objectContaining({
          peerId: "host",
          role: "host",
          slotIndex: 0,
          ready: false,
          connectionStatus: "online",
          isLocal: true
        })
      ],
      remoteConnected: true,
      remoteReady: true
    });
    expect(joinDemoCoopRoom("restore-ring")).toMatchObject({
      role: "guest",
      roomId: "coop-restore-ring",
      capacity: 3,
      hostPeerId: "host",
      localPeerId: "guest",
      players: [
        expect.objectContaining({
          peerId: "host",
          role: "host",
          slotIndex: 0,
          connectionStatus: "online",
          isLocal: false
        }),
        expect.objectContaining({
          peerId: "guest",
          role: "player",
          slotIndex: 1,
          ready: false,
          connectionStatus: "online",
          isLocal: true
        })
      ],
      remoteConnected: true,
      remoteReady: true
    });
  });

  it("can create joined rooms with unique local player ids", () => {
    const joined = joinDemoCoopRoom("restore-ring", "player-alpha");

    expect(joined.localPeerId).toBe("player-alpha");
    expect(joined.players.find((player) => player.isLocal)).toMatchObject({
      peerId: "player-alpha",
      role: "player",
      slotIndex: 1,
      ready: false
    });
  });

  it("requires at least two ready connected players before launch", () => {
    const hosted = hostDemoCoopRoom("restore-ring");
    const readyHosted = toggleDemoCoopReady(hosted);
    const joined = joinDemoCoopRoom("restore-ring");
    const readyJoined = toggleDemoCoopReady(joined);

    expect(isDemoCoopLaunchReady(hosted)).toBe(false);
    expect(isDemoCoopLaunchReady(readyHosted)).toBe(false);
    expect(isDemoCoopLaunchReady(readyJoined)).toBe(true);
    expect(readyHosted.players.find((player) => player.isLocal)?.ready).toBe(true);
    expect(readyJoined.players.every((player) => player.ready)).toBe(true);
    expect(readyHosted.players.filter((player) => player.ready)).toHaveLength(1);
  });

  it("leaves back to solo mode", () => {
    expect(leaveDemoCoopRoom()).toEqual(createInitialDemoCoopState());
  });
});
