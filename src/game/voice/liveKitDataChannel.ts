import { RoomEvent } from "livekit-client";

import type { VoiceDataChannel, VoiceDataHandler } from "./voiceRoomAdapter";

interface LiveKitDataRoomLike {
  localParticipant: {
    publishData(payload: Uint8Array, options: { reliable: boolean; topic: string }): Promise<void> | void;
  };
  on(event: unknown, listener: (...args: unknown[]) => void): void;
  off(event: unknown, listener: (...args: unknown[]) => void): void;
}

export function createLiveKitDataChannel(room: LiveKitDataRoomLike): VoiceDataChannel {
  return {
    async publishData(payload, options) {
      await room.localParticipant.publishData(payload, {
        reliable: options.reliable,
        topic: options.topic
      });
    },
    subscribeData(handler: VoiceDataHandler) {
      const listener = (
        payload: Uint8Array,
        participant?: { identity?: string },
        _kind?: unknown,
        topic?: string
      ) => {
        handler({
          payload,
          participantId: participant?.identity ?? null,
          topic: topic ?? null
        });
      };

      room.on(RoomEvent.DataReceived, listener as (...args: unknown[]) => void);
      return () => {
        room.off(RoomEvent.DataReceived, listener as (...args: unknown[]) => void);
      };
    }
  };
}
