import { describe, expect, it } from "vitest";

import { createBroadcastChannelTransport } from "./broadcastChannelTransport";
import { COOP_PROTOCOL_VERSION, type CoopMessage } from "./protocol";

const sender = { id: "host", role: "host" as const };

class FakeBroadcastChannel {
  static channels = new Map<string, Set<FakeBroadcastChannel>>();
  onmessage: ((event: { data: string }) => void) | null = null;

  constructor(readonly name: string) {
    const peers = FakeBroadcastChannel.channels.get(name) ?? new Set<FakeBroadcastChannel>();
    peers.add(this);
    FakeBroadcastChannel.channels.set(name, peers);
  }

  postMessage(data: string) {
    for (const peer of FakeBroadcastChannel.channels.get(this.name) ?? []) {
      if (peer !== this) {
        peer.onmessage?.({ data });
      }
    }
  }

  close() {
    FakeBroadcastChannel.channels.get(this.name)?.delete(this);
  }
}

describe("BroadcastChannel transport", () => {
  it("moves messages across two browser contexts", async () => {
    const host = createBroadcastChannelTransport({
      channelFactory: (name) => new FakeBroadcastChannel(name)
    });
    const guest = createBroadcastChannelTransport({
      channelFactory: (name) => new FakeBroadcastChannel(name)
    });
    const received: CoopMessage[] = [];

    guest.subscribe((event) => received.push(event.message));
    await host.connect("match-alpha");
    await guest.connect("match-alpha");

    await host.publish({
      type: "ready",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: "match-alpha",
      sender,
      sentAt: 100,
      ready: true
    });

    expect(received[0]?.type).toBe("ready");
    await host.disconnect();
    await guest.disconnect();
  });
});
