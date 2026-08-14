import { describe, expect, it } from "vitest";

import { COOP_PROTOCOL_VERSION, createCoopTopic, type CoopMessage } from "./protocol";
import { createLoopbackTransport } from "./transport";

const topic = createCoopTopic({ cluster: "devnet", matchId: "match-alpha" });

const readyMessage: CoopMessage = {
  type: "ready",
  protocolVersion: COOP_PROTOCOL_VERSION,
  matchId: "match-alpha",
  sender: {
    id: "peer-host",
    role: "host"
  },
  sentAt: 100,
  ready: true
};

describe("co-op loopback transport", () => {
  it("delivers messages between peers on the same topic", async () => {
    const host = createLoopbackTransport("host-loopback");
    const guest = createLoopbackTransport("guest-loopback");
    const received: CoopMessage[] = [];

    guest.subscribe((event) => {
      received.push(event.message);
    });

    await host.connect(topic);
    await guest.connect(topic);
    await host.publish(readyMessage);

    expect(received).toEqual([readyMessage]);

    await host.disconnect();
    await guest.disconnect();
  });

  it("stops delivering after unsubscribe", async () => {
    const host = createLoopbackTransport("host-loopback");
    const guest = createLoopbackTransport("guest-loopback");
    const received: CoopMessage[] = [];

    await host.connect(topic);
    await guest.connect(topic);

    const unsubscribe = guest.subscribe((event) => {
      received.push(event.message);
    });

    unsubscribe();
    await host.publish(readyMessage);

    expect(received).toHaveLength(0);

    await host.disconnect();
    await guest.disconnect();
  });

  it("throws when publishing before connect", async () => {
    const host = createLoopbackTransport("host-loopback");

    await expect(host.publish(readyMessage)).rejects.toThrow("Co-op transport is not connected");
  });

  it("does not receive messages from a topic after reconnecting elsewhere", async () => {
    const firstTopic = createCoopTopic({ cluster: "devnet", matchId: "match-first" });
    const secondTopic = createCoopTopic({ cluster: "devnet", matchId: "match-second" });
    const host = createLoopbackTransport("host-loopback");
    const firstPublisher = createLoopbackTransport("first-publisher");
    const secondPublisher = createLoopbackTransport("second-publisher");
    const received: CoopMessage[] = [];

    host.subscribe((event) => {
      received.push(event.message);
    });

    await host.connect(firstTopic);
    await host.connect(secondTopic);
    await firstPublisher.connect(firstTopic);
    await secondPublisher.connect(secondTopic);
    await firstPublisher.publish({ ...readyMessage, matchId: "match-first" });
    await secondPublisher.publish({ ...readyMessage, matchId: "match-second" });

    expect(received.map((message) => message.matchId)).toEqual(["match-second"]);

    await host.disconnect();
    await firstPublisher.disconnect();
    await secondPublisher.disconnect();
  });
});
