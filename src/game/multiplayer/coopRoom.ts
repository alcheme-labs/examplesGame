import type { CoopMatchSeed, CoopPeer } from "./protocol";
import { createCoopSession, type CoopSession, type CoopSessionSnapshot } from "./session";
import type { CoopTransport } from "./transport";
import type { VoiceRoomAdapter, VoiceRoomConnection, VoiceRoomSnapshot } from "../voice/voiceRoomAdapter";

export interface CoopRoomSnapshot {
  session: CoopSessionSnapshot;
  voice: VoiceRoomSnapshot | null;
  isReadyToLaunch: boolean;
}

export interface CoopRoomController {
  start(): Promise<void>;
  setReady(ready: boolean): Promise<void>;
  joinVoice(): Promise<void>;
  setVoiceMuted(isMuted: boolean): Promise<void>;
  getSnapshot(): CoopRoomSnapshot;
  dispose(): Promise<void>;
}

export function createCoopRoomController(input: {
  transport: CoopTransport;
  voiceAdapter: VoiceRoomAdapter;
  topic: string;
  seed: CoopMatchSeed;
  localPeer: CoopPeer;
  voiceRoomId?: string;
  now?: () => number;
}): CoopRoomController {
  const session: CoopSession = createCoopSession({
    transport: input.transport,
    topic: input.topic,
    seed: input.seed,
    localPeer: input.localPeer,
    now: input.now
  });
  let voiceConnection: VoiceRoomConnection | null = null;
  let latestVoiceSnapshot: VoiceRoomSnapshot | null = null;
  let unsubscribeVoice: (() => void) | null = null;

  return {
    async start() {
      await session.start();
    },
    async setReady(ready: boolean) {
      await session.setReady(ready);
    },
    async joinVoice() {
      if (voiceConnection) {
        return;
      }

      voiceConnection = await input.voiceAdapter.joinRoom({
        roomId: input.voiceRoomId ?? input.seed.matchId,
        participantId: input.localPeer.id,
        displayName: input.localPeer.displayName ?? input.localPeer.id
      });
      latestVoiceSnapshot = voiceConnection.getSnapshot();
      unsubscribeVoice = voiceConnection.subscribe((snapshot) => {
        latestVoiceSnapshot = snapshot;
      });
    },
    async setVoiceMuted(isMuted: boolean) {
      if (!voiceConnection) {
        return;
      }

      await voiceConnection.setMuted(isMuted);
      latestVoiceSnapshot = voiceConnection.getSnapshot();
    },
    getSnapshot() {
      const sessionSnapshot = session.getSnapshot();
      return {
        session: sessionSnapshot,
        voice: latestVoiceSnapshot,
        isReadyToLaunch: sessionSnapshot.isEveryoneReady && latestVoiceSnapshot?.status === "connected"
      };
    },
    async dispose() {
      unsubscribeVoice?.();
      unsubscribeVoice = null;

      if (voiceConnection) {
        await voiceConnection.leave();
      }

      voiceConnection = null;
      latestVoiceSnapshot = null;
      await session.dispose();
    }
  };
}
