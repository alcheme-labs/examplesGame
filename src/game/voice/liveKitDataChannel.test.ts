import { describe, expect, it } from "vitest";

import { createLiveKitDataChannel } from "./liveKitDataChannel";

describe("LiveKit data channel wrapper", () => {
  it("publishes data through the local participant", async () => {
    const published: unknown[] = [];
    const room = {
      localParticipant: {
        publishData: async (payload: Uint8Array, options: { reliable: boolean; topic: string }) => {
          published.push({ payload: Array.from(payload), options });
        }
      },
      on() {},
      off() {}
    };

    const channel = createLiveKitDataChannel(room);
    await channel.publishData(new Uint8Array([1, 2, 3]), {
      reliable: false,
      topic: "last-ignition:input:v1"
    });

    expect(published).toEqual([
      { payload: [1, 2, 3], options: { reliable: false, topic: "last-ignition:input:v1" } }
    ]);
  });

  it("subscribes and unsubscribes data received handlers", () => {
    type Listener = (...args: unknown[]) => void;
    const listeners = new Map<string, Listener>();
    const room = {
      localParticipant: { publishData: async () => undefined },
      on(event: string, listener: Listener) {
        listeners.set(event, listener);
      },
      off(event: string, listener: Listener) {
        if (listeners.get(event) === listener) {
          listeners.delete(event);
        }
      }
    };
    const received: unknown[] = [];
    const channel = createLiveKitDataChannel(room);
    const unsubscribe = channel.subscribeData((event) => received.push(event));

    listeners.get("dataReceived")?.(new Uint8Array([9]), { identity: "guest" }, "lossy", "last-ignition:input:v1");
    expect(received).toEqual([
      { payload: new Uint8Array([9]), participantId: "guest", topic: "last-ignition:input:v1" }
    ]);

    unsubscribe();
    expect(listeners.has("dataReceived")).toBe(false);
  });
});
