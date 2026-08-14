import { describe, expect, it } from "vitest";

import { createMockVoiceRoomAdapter, type MockVoiceRoomConnection } from "./mockVoiceRoomAdapter";
import { summarizeVoiceRoom } from "./voiceRoomAdapter";

describe("mock voice room adapter", () => {
  it("lets two players join the same third-party voice room", async () => {
    const adapter = createMockVoiceRoomAdapter();
    const host = await adapter.joinRoom({
      roomId: "match-alpha",
      participantId: "host-peer",
      displayName: "Host"
    });
    const guest = await adapter.joinRoom({
      roomId: "match-alpha",
      participantId: "guest-peer",
      displayName: "Guest"
    });

    expect(host.getSnapshot().participants.map((participant) => participant.id).sort()).toEqual([
      "guest-peer",
      "host-peer"
    ]);
    expect(guest.getSnapshot().participants).toHaveLength(2);
  });

  it("broadcasts mute and speaking state without exposing provider internals", async () => {
    const adapter = createMockVoiceRoomAdapter();
    const host = (await adapter.joinRoom({
      roomId: "match-alpha",
      participantId: "host-peer",
      displayName: "Host"
    })) as MockVoiceRoomConnection;
    const guest = await adapter.joinRoom({
      roomId: "match-alpha",
      participantId: "guest-peer",
      displayName: "Guest"
    });
    const guestSnapshots = [] as ReturnType<typeof guest.getSnapshot>[];

    guest.subscribe((snapshot) => {
      guestSnapshots.push(snapshot);
    });

    await host.setLocalSpeaking(true);
    expect(summarizeVoiceRoom(guest.getSnapshot()).speakers).toEqual(["Host"]);

    await host.setMuted(true);
    expect(summarizeVoiceRoom(guest.getSnapshot()).speakers).toEqual([]);
    expect(guestSnapshots.length).toBeGreaterThanOrEqual(3);
  });

  it("cleans up room membership when a participant leaves", async () => {
    const adapter = createMockVoiceRoomAdapter();
    const host = await adapter.joinRoom({
      roomId: "match-alpha",
      participantId: "host-peer",
      displayName: "Host"
    });
    const guest = await adapter.joinRoom({
      roomId: "match-alpha",
      participantId: "guest-peer",
      displayName: "Guest"
    });

    await guest.leave();

    expect(host.getSnapshot().participants.map((participant) => participant.id)).toEqual(["host-peer"]);
  });

  it("can fail one mock join and recover on the next attempt", async () => {
    const adapter = createMockVoiceRoomAdapter({ failNextJoin: true });

    await expect(adapter.joinRoom({
      roomId: "match-alpha",
      participantId: "host-peer",
      displayName: "Host"
    })).rejects.toThrow(/join failed/i);

    const recovered = await adapter.joinRoom({
      roomId: "match-alpha",
      participantId: "host-peer",
      displayName: "Host"
    });

    expect(recovered.getSnapshot().status).toBe("connected");
    expect(recovered.getSnapshot().participants).toHaveLength(1);
  });
});
