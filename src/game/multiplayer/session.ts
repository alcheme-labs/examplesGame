import {
  COOP_PROTOCOL_VERSION,
  type CoopHelloMessage,
  type CoopMatchSeed,
  type CoopMessage,
  type CoopPeer,
  type CoopReadyMessage
} from "./protocol";
import type { CoopTransport } from "./transport";

export interface CoopSessionSnapshot {
  matchId: string;
  topic: string;
  localPeer: CoopPeer;
  remotePeers: CoopPeer[];
  localReady: boolean;
  remoteReady: Record<string, boolean>;
  isEveryoneReady: boolean;
}

export interface CoopSession {
  start(): Promise<void>;
  setReady(ready: boolean): Promise<void>;
  getSnapshot(): CoopSessionSnapshot;
  dispose(): Promise<void>;
}

export function createCoopSession(input: {
  transport: CoopTransport;
  topic: string;
  seed: CoopMatchSeed;
  localPeer: CoopPeer;
  now?: () => number;
}): CoopSession {
  const now = input.now ?? Date.now;
  const peers = new Map<string, CoopPeer>();
  const readyByPeer = new Map<string, boolean>();
  let localReady = false;
  let unsubscribe: (() => void) | undefined;
  let hasStarted = false;

  const publishHello = async () => {
    await input.transport.publish(createHelloMessage(input.seed, input.localPeer, now()));
  };

  const handleMessage = (message: CoopMessage) => {
    if (message.matchId !== input.seed.matchId || message.sender.id === input.localPeer.id) {
      return;
    }

    if (message.type === "hello") {
      const isNewPeer = !peers.has(message.sender.id);
      peers.set(message.sender.id, message.sender);

      if (isNewPeer && hasStarted) {
        void publishHello().catch(() => undefined);
      }
      return;
    }

    if (message.type === "ready") {
      peers.set(message.sender.id, message.sender);
      readyByPeer.set(message.sender.id, message.ready);
    }
  };

  return {
    async start() {
      if (hasStarted) {
        return;
      }

      unsubscribe = input.transport.subscribe((event) => handleMessage(event.message));
      await input.transport.connect(input.topic);
      hasStarted = true;
      await publishHello();
    },
    async setReady(ready: boolean) {
      localReady = ready;
      await input.transport.publish(createReadyMessage(input.seed.matchId, input.localPeer, ready, now()));
    },
    getSnapshot() {
      const remoteReady = Object.fromEntries(readyByPeer.entries());
      return {
        matchId: input.seed.matchId,
        topic: input.topic,
        localPeer: input.localPeer,
        remotePeers: Array.from(peers.values()),
        localReady,
        remoteReady,
        isEveryoneReady: localReady && peers.size > 0 && Array.from(peers.keys()).every((peerId) => readyByPeer.get(peerId))
      };
    },
    async dispose() {
      unsubscribe?.();
      unsubscribe = undefined;
      hasStarted = false;
      await input.transport.disconnect();
    }
  };
}

function createHelloMessage(seed: CoopMatchSeed, sender: CoopPeer, sentAt: number): CoopHelloMessage {
  return {
    type: "hello",
    protocolVersion: COOP_PROTOCOL_VERSION,
    matchId: seed.matchId,
    sender,
    sentAt,
    seed
  };
}

function createReadyMessage(matchId: string, sender: CoopPeer, ready: boolean, sentAt: number): CoopReadyMessage {
  return {
    type: "ready",
    protocolVersion: COOP_PROTOCOL_VERSION,
    matchId,
    sender,
    sentAt,
    ready
  };
}
