import { describe, expect, it } from "vitest";

import {
  createCoopRoomState,
  joinCoopRoomState,
  leaveCoopRoomState,
  setCoopRoomPhase,
  setCoopRoomReady
} from "./roomState";

describe("co-op room state", () => {
  it("creates a capacity-three room with the host in slot zero", () => {
    const room = createCoopRoomState({
      roomId: "room-alpha",
      hostPeerId: "host",
      selectedStageId: "restore-ring",
      now: 100
    });

    expect(room.capacity).toBe(3);
    expect(room.hostPeerId).toBe("host");
    expect(room.players).toEqual([
      expect.objectContaining({
        peerId: "host",
        role: "host",
        slotIndex: 0,
        ready: false
      })
    ]);
  });

  it("lets two players join and rejects a fourth peer", () => {
    const room = joinCoopRoomState(
      joinCoopRoomState(
        createCoopRoomState({
          roomId: "room-alpha",
          hostPeerId: "host",
          selectedStageId: "restore-ring",
          now: 100
        }),
        { peerId: "player-2", displayName: "Player Two", now: 110 }
      ),
      { peerId: "player-3", displayName: "Player Three", now: 120 }
    );

    expect(room.players.map((player) => [player.peerId, player.role, player.slotIndex])).toEqual([
      ["host", "host", 0],
      ["player-2", "player", 1],
      ["player-3", "player", 2]
    ]);

    expect(() =>
      joinCoopRoomState(room, { peerId: "player-4", displayName: "Player Four", now: 130 })
    ).toThrow("Co-op room is full");
  });

  it("only changes ready state for the sender peer", () => {
    const room = joinCoopRoomState(
      createCoopRoomState({
        roomId: "room-alpha",
        hostPeerId: "host",
        selectedStageId: "restore-ring",
        now: 100
      }),
      { peerId: "player-2", displayName: "Player Two", now: 110 }
    );

    const next = setCoopRoomReady(room, "player-2", true, 120);

    expect(next.players.find((player) => player.peerId === "player-2")?.ready).toBe(true);
    expect(next.players.find((player) => player.peerId === "host")?.ready).toBe(false);
  });

  it("does not let a new peer join after combat starts", () => {
    const room = setCoopRoomPhase(
      createCoopRoomState({
        roomId: "room-alpha",
        hostPeerId: "host",
        selectedStageId: "restore-ring",
        now: 100
      }),
      "combat",
      110
    );

    expect(() =>
      joinCoopRoomState(room, { peerId: "player-2", displayName: "Player Two", now: 120 })
    ).toThrow("Co-op room is already in combat");
  });

  it("allows an existing combat peer to reconnect without creating a new slot", () => {
    const room = setCoopRoomPhase(
      joinCoopRoomState(
        createCoopRoomState({
          roomId: "room-alpha",
          hostPeerId: "host",
          selectedStageId: "restore-ring",
          now: 100
        }),
        { peerId: "player-2", displayName: "Player Two", now: 110 }
      ),
      "combat",
      120
    );

    const next = joinCoopRoomState(room, { peerId: "player-2", displayName: "P2", now: 130 });

    expect(next.players).toHaveLength(2);
    expect(next.players.find((player) => player.peerId === "player-2")).toMatchObject({
      displayName: "P2",
      connectionStatus: "online",
      slotIndex: 1
    });
  });

  it("transfers host to the earliest lobby player when the host leaves", () => {
    const room = joinCoopRoomState(
      joinCoopRoomState(
        createCoopRoomState({
          roomId: "room-alpha",
          hostPeerId: "host",
          selectedStageId: "restore-ring",
          now: 100
        }),
        { peerId: "player-2", displayName: "Player Two", now: 110 }
      ),
      { peerId: "player-3", displayName: "Player Three", now: 120 }
    );

    const result = leaveCoopRoomState(room, "host", 130);

    expect(result.transition).toBe("none");
    expect(result.room.hostPeerId).toBe("player-2");
    expect(result.room.players.map((player) => [player.peerId, player.role, player.slotIndex])).toEqual([
      ["player-2", "host", 0],
      ["player-3", "player", 1]
    ]);
  });

  it("abandons the run when the host leaves during combat", () => {
    const room = setCoopRoomPhase(
      joinCoopRoomState(
        createCoopRoomState({
          roomId: "room-alpha",
          hostPeerId: "host",
          selectedStageId: "restore-ring",
          now: 100
        }),
        { peerId: "player-2", displayName: "Player Two", now: 110 }
      ),
      "combat",
      120
    );

    const result = leaveCoopRoomState(room, "host", 130);

    expect(result.transition).toBe("abandoned");
    expect(result.room.phase).toBe("summary");
  });
});
