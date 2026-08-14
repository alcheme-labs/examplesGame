import { describe, expect, it } from "vitest";

import { createLiveKitDataTransport } from "./liveKitDataTransport";
import { COOP_PROTOCOL_VERSION, type CoopMessage } from "./protocol";
import type { VoiceDataHandler, VoiceRoomConnection } from "../voice/voiceRoomAdapter";

const readyMessage: CoopMessage = {
  type: "ready",
  protocolVersion: COOP_PROTOCOL_VERSION,
  matchId: "match-alpha",
  sender: {
    id: "host",
    role: "host"
  },
  sentAt: 100,
  ready: true
};

function fakeConnection() {
  const handlers = new Set<VoiceDataHandler>();
  const published: Array<{ payload: Uint8Array; options: { reliable: boolean; topic: string } }> = [];
  let publishFailure: Error | null = null;
  const connection = {
    provider: "livekit",
    roomId: "room-alpha",
    dataChannel: {
      async publishData(payload: Uint8Array, options: { reliable: boolean; topic: string }) {
        if (publishFailure) {
          throw publishFailure;
        }
        published.push({ payload, options });
      },
      subscribeData(handler: VoiceDataHandler) {
        handlers.add(handler);
        return () => handlers.delete(handler);
      }
    },
    getSnapshot() {
      return {
        provider: "livekit",
        roomId: "room-alpha",
        status: "connected",
        localParticipantId: "host",
        isMuted: false,
        participants: []
      } as const;
    },
    subscribe() {
      return () => undefined;
    },
    async setMuted() {},
    async leave() {}
  } satisfies VoiceRoomConnection;

  return {
    connection,
    published,
    failPublishes(error = new Error("debug data channel failure")) {
      publishFailure = error;
    },
    emit(payload: Uint8Array, topic = "topic-alpha") {
      for (const handler of handlers) {
        handler({ payload, participantId: "guest", topic });
      }
    },
    handlerCount() {
      return handlers.size;
    }
  };
}

describe("LiveKit data transport", () => {
  it("publishes encoded coop messages over voice data", async () => {
    const fake = fakeConnection();
    const transport = createLiveKitDataTransport({ connection: fake.connection });

    await transport.connect("topic-alpha");
    await transport.publish(readyMessage);

    expect(fake.published).toHaveLength(1);
    expect(fake.published[0]?.options).toEqual({ reliable: true, topic: "topic-alpha" });
  });

  it("ignores invalid payloads", async () => {
    const fake = fakeConnection();
    const transport = createLiveKitDataTransport({ connection: fake.connection });
    const received: CoopMessage[] = [];

    transport.subscribe((event) => received.push(event.message));
    await transport.connect("topic-alpha");
    fake.emit(new TextEncoder().encode("{bad json"), "topic-alpha");

    expect(received).toEqual([]);
  });

  it("filters by topic", async () => {
    const fake = fakeConnection();
    const transport = createLiveKitDataTransport({ connection: fake.connection });
    const received: CoopMessage[] = [];

    transport.subscribe((event) => received.push(event.message));
    await transport.connect("topic-alpha");
    fake.emit(new TextEncoder().encode(JSON.stringify(readyMessage)), "topic-beta");

    expect(received).toEqual([]);
  });

  it("disconnect unsubscribes handler", async () => {
    const fake = fakeConnection();
    const transport = createLiveKitDataTransport({ connection: fake.connection });

    await transport.connect("topic-alpha");
    expect(fake.handlerCount()).toBe(1);
    await transport.disconnect();
    expect(fake.handlerCount()).toBe(0);
  });

  it("marks the transport failed when the data channel publish rejects", async () => {
    const fake = fakeConnection();
    const transport = createLiveKitDataTransport({ connection: fake.connection });

    await transport.connect("topic-alpha");
    fake.failPublishes(new Error("data channel closed"));

    await expect(transport.publish(readyMessage)).rejects.toThrow("data channel closed");
    expect(transport.status).toBe("failed");
  });
});
