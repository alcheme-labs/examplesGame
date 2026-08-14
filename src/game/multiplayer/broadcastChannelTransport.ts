import { decodeCoopMessage, encodeCoopMessage, type CoopMessage } from "./protocol";
import type { CoopTransport, CoopTransportEvent, CoopTransportHandler, CoopTransportStatus } from "./transport";

export interface BroadcastChannelLike {
  onmessage: ((event: { data: string }) => void) | null;
  postMessage(data: string): void;
  close(): void;
}

export function createBroadcastChannelTransport(input: {
  channelFactory?: (name: string) => BroadcastChannelLike;
} = {}): CoopTransport {
  let status: CoopTransportStatus = "idle";
  let currentTopic = "";
  let channel: BroadcastChannelLike | null = null;
  const handlers = new Set<CoopTransportHandler>();
  const channelFactory =
    input.channelFactory ??
    ((name: string) => {
      if (typeof BroadcastChannel === "undefined") {
        throw new Error("BroadcastChannel is not available");
      }
      return new BroadcastChannel(name) as unknown as BroadcastChannelLike;
    });

  const handleMessage = (event: { data: string }) => {
    if (status !== "connected") {
      return;
    }

    const message = decodeCoopMessage(event.data);
    if (!message) {
      return;
    }

    const transportEvent: CoopTransportEvent = {
      topic: currentTopic,
      message,
      receivedAt: Date.now()
    };

    for (const handler of handlers) {
      handler(transportEvent);
    }
  };

  return {
    kind: "broadcast-channel",
    get status() {
      return status;
    },
    async connect(topic: string) {
      status = "connecting";
      channel?.close();
      currentTopic = topic;
      const createdChannel = channelFactory(`last-ignition:${topic}`);
      createdChannel.onmessage = handleMessage;
      channel = createdChannel;
      status = "connected";
    },
    async publish(message: CoopMessage) {
      if (status !== "connected" || !channel) {
        throw new Error("Co-op transport is not connected");
      }

      channel.postMessage(encodeCoopMessage(message));
    },
    subscribe(handler: CoopTransportHandler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    async disconnect() {
      channel?.close();
      channel = null;
      currentTopic = "";
      handlers.clear();
      status = "disconnected";
    }
  };
}
