import { createAlchemeGameChatClient, type WalletSigner } from "@alcheme/sdk/runtime/communication";

import {
  resolveAlchemeClaim,
  type AlchemeClaimResolver,
  type AlchemeRoomClaimInput
} from "../alcheme/claims";
import { isCoopMessage, type CoopMessage } from "./protocol";
import type { CoopTransport, CoopTransportEvent, CoopTransportHandler, CoopTransportStatus } from "./transport";

const RELAY_METADATA_KEY = "lastIgnitionRelay";
const RELAY_MESSAGE_KIND = "last-ignition-relay-message";
const RELAY_ACK_KIND = "last-ignition-relay-ack";
const RELAY_VERSION = 1;
const DEFAULT_RELAY_POLL_INTERVAL_MS = 350;
const DEFAULT_TTL_SEC = 7200;
const RELAY_MESSAGE_LIST_LIMIT = 500;

export interface AlchemeRelayTransportOptions {
  apiBaseUrl: string;
  externalAppId: string;
  roomType: string;
  externalRoomId: string;
  wallet: WalletSigner;
  fetch?: typeof fetch;
  ttlSec?: number;
  parentCircleId?: number;
  appRoomClaim?: AlchemeClaimResolver<AlchemeRoomClaimInput>;
  pollIntervalMs?: number;
  now?: () => number;
  communicationSession?: {
    roomKey: string;
    communicationAccessToken: string;
  };
}

export function createAlchemeRelayTransport(options: AlchemeRelayTransportOptions): CoopTransport {
  const apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
  const ttlSec = options.ttlSec ?? DEFAULT_TTL_SEC;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_RELAY_POLL_INTERVAL_MS;
  const now = options.now ?? (() => Date.now());
  const chatClient = createAlchemeGameChatClient({
    apiBaseUrl,
    wallet: options.wallet,
    fetch: options.fetch
  });
  const handlers = new Set<CoopTransportHandler>();
  const seenEnvelopeIds = new Set<string>();
  let status: CoopTransportStatus = "idle";
  let currentTopic = "";
  let roomKey = "";
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  const listMessages = async () => chatClient.listRoomMessages(roomKey, { limit: RELAY_MESSAGE_LIST_LIMIT });

  const dispatchRelayMessages = (messages: unknown[]) => {
    if (status !== "connected" || !currentTopic) {
      return;
    }

    for (const message of messages) {
      const parsed = parseRelayMessage(message, currentTopic);
      if (!parsed || seenEnvelopeIds.has(parsed.envelopeId)) {
        continue;
      }

      seenEnvelopeIds.add(parsed.envelopeId);
      const event: CoopTransportEvent = {
        topic: currentTopic,
        message: parsed.message,
        receivedAt: now()
      };
      for (const handler of handlers) {
        handler(event);
      }
    }
  };

  const poll = async () => {
    if (status !== "connected" || !roomKey) {
      return;
    }

    try {
      dispatchRelayMessages(await listMessages());
    } catch {
      status = "failed";
      stopPolling();
    }
  };

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  return {
    kind: "alcheme-relay",
    get status() {
      return status;
    },
    async connect(topic: string) {
      status = "connecting";
      currentTopic = topic;
      stopPolling();

      try {
        const claimInput = {
          externalAppId: options.externalAppId,
          roomType: options.roomType,
          externalRoomId: options.externalRoomId,
          walletPubkey: options.wallet.publicKey
        };
        const joined = options.communicationSession ? null : await chatClient.joinExternalRoom({
          externalAppId: options.externalAppId,
          roomType: options.roomType,
          externalRoomId: options.externalRoomId,
          parentCircleId: options.parentCircleId,
          ttlSec,
          walletPubkey: options.wallet.publicKey,
          appRoomClaim: options.appRoomClaim
            ? async () => {
                if (typeof options.appRoomClaim !== "function") {
                  throw new Error("app_room_claim_factory_required");
                }
                const claim = await resolveAlchemeClaim(options.appRoomClaim, claimInput);
                if (!claim?.payload || !claim.signature) {
                  throw new Error("app_room_claim_factory_returned_empty");
                }
                return claim;
              }
            : undefined,
          sessionTtlSec: ttlSec,
          sessionClientMeta: {
            client: "last-ignition",
            channel: "relay",
            externalRoomId: options.externalRoomId
          },
          metadata: {
            client: "last-ignition",
            channel: "relay"
          }
        });
        roomKey = options.communicationSession?.roomKey ?? joined?.room.roomKey as string;
        if (options.communicationSession) {
          chatClient.setCommunicationSession(roomKey, options.communicationSession.communicationAccessToken);
        }
        const ackNonce = `ack-${now()}-${Math.random().toString(36).slice(2, 8)}`;
        await chatClient.sendRoomMessage(roomKey, {
          text: "Last Ignition relay ack",
          senderHandle: "Last Ignition Relay",
          metadata: {
            [RELAY_METADATA_KEY]: {
              kind: RELAY_ACK_KIND,
              version: RELAY_VERSION,
              topic,
              peerId: options.wallet.publicKey,
              nonce: ackNonce,
              sentAt: now()
            }
          }
        });
        let messages: unknown[];
        try {
          messages = await listMessages();
        } catch {
          throw new Error("Alcheme relay ack failed");
        }
        if (!messages.some((message) => isRelayAck(message, topic, options.wallet.publicKey, ackNonce))) {
          throw new Error("Alcheme relay ack failed");
        }

        status = "connected";
        dispatchRelayMessages(messages);
        if (pollIntervalMs > 0) {
          pollTimer = setInterval(() => {
            void poll();
          }, pollIntervalMs);
        }
      } catch (error) {
        status = "failed";
        stopPolling();
        roomKey = "";
        throw error instanceof Error ? error : new Error("Alcheme relay connect failed");
      }
    },
    async publish(message: CoopMessage) {
      if (status !== "connected" || !roomKey || !currentTopic) {
        throw new Error("Co-op transport is not connected");
      }

      await chatClient.sendRoomMessage(roomKey, {
        text: "Last Ignition gameplay relay",
        senderHandle: "Last Ignition Relay",
        metadata: {
          [RELAY_METADATA_KEY]: {
            kind: RELAY_MESSAGE_KIND,
            version: RELAY_VERSION,
            topic: currentTopic,
            message,
            messageId: `relay-${now()}-${Math.random().toString(36).slice(2, 8)}`,
            sentAt: now()
          }
        }
      });
    },
    subscribe(handler: CoopTransportHandler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    async disconnect() {
      stopPolling();
      currentTopic = "";
      roomKey = "";
      handlers.clear();
      status = "disconnected";
    }
  };
}

function parseRelayMessage(message: unknown, topic: string): { envelopeId: string; message: CoopMessage } | null {
  const envelopeId = readEnvelopeId(message);
  const relay = readRelayMetadata(message);
  if (
    !envelopeId ||
    relay?.kind !== RELAY_MESSAGE_KIND ||
    relay.version !== RELAY_VERSION ||
    relay.topic !== topic ||
    !isCoopMessage(relay.message)
  ) {
    return null;
  }

  return {
    envelopeId,
    message: relay.message
  };
}

function isRelayAck(message: unknown, topic: string, peerId: string, nonce: string) {
  const relay = readRelayMetadata(message);
  return Boolean(
    relay?.kind === RELAY_ACK_KIND &&
      relay.version === RELAY_VERSION &&
      relay.topic === topic &&
      relay.peerId === peerId &&
      relay.nonce === nonce
  );
}

function readEnvelopeId(message: unknown) {
  const candidate = message as { envelopeId?: unknown } | null;
  return typeof candidate?.envelopeId === "string" && candidate.envelopeId.trim() ? candidate.envelopeId : null;
}

function readRelayMetadata(message: unknown): any {
  const candidate = message as { metadata?: Record<string, unknown> } | null;
  return candidate?.metadata?.[RELAY_METADATA_KEY];
}
