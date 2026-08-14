import { decodeCoopMessage, encodeCoopMessage, type CoopMessage } from "./protocol";
import type { CoopTransport, CoopTransportEvent, CoopTransportHandler, CoopTransportStatus } from "./transport";
import type { VoiceDataChannel, VoiceRoomConnection } from "../voice/voiceRoomAdapter";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function createLiveKitDataTransport(input: { connection: VoiceRoomConnection }): CoopTransport {
  let status: CoopTransportStatus = "idle";
  let currentTopic = "";
  let unsubscribeData: (() => void) | undefined;
  const handlers = new Set<CoopTransportHandler>();

  const getDataChannel = (): VoiceDataChannel => {
    if (!input.connection.dataChannel) {
      throw new Error("LiveKit data channel is unavailable");
    }
    return input.connection.dataChannel;
  };

  const handlePayload = (event: { payload: Uint8Array; topic: string | null }) => {
    if (status !== "connected" || event.topic !== currentTopic) {
      return;
    }

    const message = decodeCoopMessage(textDecoder.decode(event.payload));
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
    kind: "livekit-data",
    get status() {
      return status;
    },
    async connect(topic: string) {
      status = "connecting";
      currentTopic = topic;
      unsubscribeData?.();
      unsubscribeData = getDataChannel().subscribeData(handlePayload);
      status = "connected";
    },
    async publish(message: CoopMessage) {
      if (status !== "connected" || !currentTopic) {
        throw new Error("Co-op transport is not connected");
      }

      try {
        await getDataChannel().publishData(textEncoder.encode(encodeCoopMessage(message)), {
          reliable: message.type !== "input" && message.type !== "game-snapshot",
          topic: currentTopic
        });
      } catch (error) {
        status = "failed";
        unsubscribeData?.();
        unsubscribeData = undefined;
        throw error;
      }
    },
    subscribe(handler: CoopTransportHandler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    async disconnect() {
      unsubscribeData?.();
      unsubscribeData = undefined;
      currentTopic = "";
      handlers.clear();
      status = "disconnected";
    }
  };
}
