import { decodeCoopMessage, encodeCoopMessage, type CoopMessage } from "./protocol";

export type CoopTransportStatus = "idle" | "connecting" | "connected" | "disconnected" | "failed";

export interface CoopTransportEvent {
  topic: string;
  message: CoopMessage;
  receivedAt: number;
}

export type CoopTransportHandler = (event: CoopTransportEvent) => void;

export interface CoopTransportIdentity {
  roomId: string;
  peerId: string;
  role: "host" | "player";
  displayName: string;
}

export interface CoopTransportPeer {
  peerId: string;
  role: "host" | "player";
  displayName: string;
}

export interface CoopTransportState {
  status: CoopTransportStatus;
  identity: CoopTransportIdentity | null;
  peers: CoopTransportPeer[];
  reason?: string;
}

export interface CoopTransport {
  readonly kind: string;
  readonly status: CoopTransportStatus;
  connect(topic: string): Promise<void>;
  publish(message: CoopMessage): Promise<void>;
  subscribe(handler: CoopTransportHandler): () => void;
  getState?(): CoopTransportState;
  subscribeState?(handler: (state: CoopTransportState) => void): () => void;
  disconnect(): Promise<void>;
}

interface LoopbackBus {
  handlers: Set<(payload: string, topic: string) => void>;
}

const loopbackBuses = new Map<string, LoopbackBus>();

export function createLoopbackTransport(name = "loopback"): CoopTransport {
  let status: CoopTransportStatus = "idle";
  let currentTopic = "";
  const handlers = new Set<CoopTransportHandler>();

  const receive = (payload: string, topic: string) => {
    if (topic !== currentTopic || status !== "connected") {
      return;
    }

    const message = decodeCoopMessage(payload);
    if (!message) {
      return;
    }

    const event: CoopTransportEvent = {
      topic,
      message,
      receivedAt: Date.now()
    };

    for (const handler of handlers) {
      handler(event);
    }
  };

  return {
    kind: name,
    get status() {
      return status;
    },
    async connect(topic: string) {
      status = "connecting";
      if (currentTopic) {
        removeLoopbackHandler(currentTopic, receive);
      }

      currentTopic = topic;
      getLoopbackBus(topic).handlers.add(receive);
      status = "connected";
    },
    async publish(message: CoopMessage) {
      if (status !== "connected" || !currentTopic) {
        throw new Error("Co-op transport is not connected");
      }

      const payload = encodeCoopMessage(message);
      for (const handler of getLoopbackBus(currentTopic).handlers) {
        handler(payload, currentTopic);
      }
    },
    subscribe(handler: CoopTransportHandler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    async disconnect() {
      if (currentTopic) {
        removeLoopbackHandler(currentTopic, receive);
      }

      currentTopic = "";
      handlers.clear();
      status = "disconnected";
    }
  };
}

function getLoopbackBus(topic: string) {
  const existing = loopbackBuses.get(topic);
  if (existing) {
    return existing;
  }

  const created: LoopbackBus = { handlers: new Set() };
  loopbackBuses.set(topic, created);
  return created;
}

function removeLoopbackHandler(topic: string, handler: (payload: string, topic: string) => void) {
  const bus = loopbackBuses.get(topic);
  if (!bus) {
    return;
  }

  bus.handlers.delete(handler);
  if (bus.handlers.size === 0) {
    loopbackBuses.delete(topic);
  }
}
