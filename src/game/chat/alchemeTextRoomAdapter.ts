import {
  createAlchemeGameChatClient,
  type CommunicationContributionGrantInput,
  type WalletSigner
} from "@alcheme/sdk/runtime/communication";
import {
  submitCommunicationMessagesAsSourceMaterials,
  type ExternalProgramSourceMaterialSubmission,
  type ExternalProgramSourceMaterialSubmissionResult
} from "@alcheme/sdk/runtime/source-materials";

export interface AlchemeTextRoomAdapterOptions {
  apiBaseUrl: string;
  externalAppId: string;
  roomType: string;
  wallet: WalletSigner;
  fetch?: typeof fetch;
  ttlSec?: number;
  parentCircleId?: number;
  appRoomClaim?: AlchemeAppRoomClaim | ((input: AlchemeRoomClaimInput) => Promise<AlchemeAppRoomClaim>);
  contributionGrant?: () => CommunicationContributionGrantInput | undefined;
  sourceSubmissionClaim?: (
    input: Omit<ExternalProgramSourceMaterialSubmission, "sourceSubmissionClaim">
  ) => Promise<AlchemeAppRoomClaim>;
}

export interface AlchemeAppRoomClaim {
  payload: string;
  signature: string;
}

export interface AlchemeRoomClaimInput {
  externalAppId: string;
  roomType: string;
  externalRoomId: string;
  walletPubkey: string;
}

export interface AlchemeTextMessage {
  envelopeId: string;
  senderPubkey: string;
  senderHandle: string | null;
  text: string;
  clientTimestamp: string;
  lamport: number;
  isLocal: boolean;
}

export type AlchemeTextRoomStatus = "disabled" | "idle" | "connecting" | "connected" | "failed";

export interface AlchemeTextRoomSnapshot {
  provider: "alcheme";
  roomId: string;
  roomKey: string | null;
  status: AlchemeTextRoomStatus;
  messages: AlchemeTextMessage[];
  error?: string;
}

export interface AlchemeTextRoomConnection {
  readonly roomId: string;
  readonly roomKey: string;
  getSnapshot(): AlchemeTextRoomSnapshot;
  refresh(): Promise<AlchemeTextRoomSnapshot>;
  sendText(text: string): Promise<AlchemeTextRoomSnapshot>;
  submitSelectedMessages(envelopeIds: string[]): Promise<ExternalProgramSourceMaterialSubmissionResult[]>;
}

export interface AlchemeCommunicationSessionAccess {
  roomKey: string;
  communicationAccessToken: string;
}

export function createAlchemeTextRoomAdapter(options: AlchemeTextRoomAdapterOptions) {
  const apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
  const ttlSec = options.ttlSec ?? 7200;
  const chatClient = createAlchemeGameChatClient({
    apiBaseUrl,
    wallet: options.wallet,
    fetch: options.fetch
  });

  return {
    async joinRoom(input: {
      roomId: string;
      displayName: string;
      communicationSession?: AlchemeCommunicationSessionAccess;
    }): Promise<AlchemeTextRoomConnection> {
      const claimInput = {
        externalAppId: options.externalAppId,
        roomType: options.roomType,
        externalRoomId: input.roomId,
        walletPubkey: options.wallet.publicKey
      };
      const session = input.communicationSession ?? await joinWithNewSession();
      chatClient.setCommunicationSession(session.roomKey, session.communicationAccessToken);

      return AlchemeTextRoomConnectionImpl.create({
        roomId: input.roomId,
        roomKey: session.roomKey,
        displayName: input.displayName,
        walletPubkey: options.wallet.publicKey,
        chatClient,
        sourceMaterialOptions: options.parentCircleId && options.sourceSubmissionClaim
          ? {
              apiBaseUrl,
              appId: options.externalAppId,
              circleId: options.parentCircleId,
              buildClaim: options.sourceSubmissionClaim,
              fetch: options.fetch
            }
          : undefined
      });

      async function joinWithNewSession(): Promise<AlchemeCommunicationSessionAccess> {
        const joined = await chatClient.joinExternalRoom({
          externalAppId: options.externalAppId,
          roomType: options.roomType,
          externalRoomId: input.roomId,
          parentCircleId: options.parentCircleId,
          ttlSec,
          walletPubkey: options.wallet.publicKey,
          appRoomClaim: options.appRoomClaim
            ? async () => {
                if (typeof options.appRoomClaim !== "function") {
                  throw new Error("app_room_claim_factory_required");
                }
                const claim = await resolveAppRoomClaim(options.appRoomClaim, claimInput);
                if (!claim?.payload || !claim.signature) {
                  throw new Error("app_room_claim_factory_returned_empty");
                }
                return claim;
              }
            : undefined,
          sessionTtlSec: ttlSec,
          sessionClientMeta: {
            client: "last-ignition",
            externalRoomId: input.roomId,
            displayName: input.displayName,
            channel: "text"
          },
          contributionGrant: options.contributionGrant?.()
        });
        return {
          roomKey: joined.room.roomKey,
          communicationAccessToken: joined.communicationAccessToken
        };
      }
    }
  };
}

class AlchemeTextRoomConnectionImpl implements AlchemeTextRoomConnection {
  readonly roomId: string;
  readonly roomKey: string;
  private messages: AlchemeTextMessage[] = [];
  private status: AlchemeTextRoomStatus = "connecting";
  private error: string | undefined;

  private constructor(
    private readonly input: {
      roomId: string;
      roomKey: string;
      displayName: string;
      walletPubkey: string;
      chatClient: ReturnType<typeof createAlchemeGameChatClient>;
      sourceMaterialOptions?: {
        apiBaseUrl: string;
        appId: string;
        circleId: number;
        buildClaim: AlchemeTextRoomAdapterOptions["sourceSubmissionClaim"];
        fetch?: typeof fetch;
      };
    }
  ) {
    this.roomId = input.roomId;
    this.roomKey = input.roomKey;
  }

  static async create(input: {
    roomId: string;
    roomKey: string;
    displayName: string;
    walletPubkey: string;
    chatClient: ReturnType<typeof createAlchemeGameChatClient>;
    sourceMaterialOptions?: {
      apiBaseUrl: string;
      appId: string;
      circleId: number;
      buildClaim: AlchemeTextRoomAdapterOptions["sourceSubmissionClaim"];
      fetch?: typeof fetch;
    };
  }) {
    const connection = new AlchemeTextRoomConnectionImpl(input);
    await connection.refresh();
    return connection;
  }

  getSnapshot(): AlchemeTextRoomSnapshot {
    return {
      provider: "alcheme",
      roomId: this.roomId,
      roomKey: this.roomKey,
      status: this.status,
      messages: [...this.messages],
      error: this.error
    };
  }

  async refresh(): Promise<AlchemeTextRoomSnapshot> {
    try {
      const messages = await this.input.chatClient.listRoomMessages(this.roomKey, { limit: 25 });
      this.messages = normalizeMessages(messages, this.input.walletPubkey);
      this.status = "connected";
      this.error = undefined;
    } catch (error) {
      this.status = "failed";
      this.error = error instanceof Error ? error.message : "Alcheme text refresh failed";
    }
    return this.getSnapshot();
  }

  async sendText(text: string): Promise<AlchemeTextRoomSnapshot> {
    const normalized = text.replace(/\s+/g, " ").trim();
    if (!normalized) {
      return this.getSnapshot();
    }

    try {
      const message = await this.input.chatClient.sendRoomMessage(this.roomKey, {
        text: normalized.slice(0, 240),
        senderHandle: this.input.displayName,
        metadata: {
          client: "last-ignition",
          externalRoomId: this.roomId
        }
      });
      this.messages = mergeMessages([...this.messages, mapMessage(message, this.input.walletPubkey)]);
      this.status = "connected";
      this.error = undefined;
    } catch (error) {
      this.status = "failed";
      this.error = error instanceof Error ? error.message : "Alcheme text send failed";
    }
    return this.getSnapshot();
  }

  async submitSelectedMessages(envelopeIds: string[]) {
    const source = this.input.sourceMaterialOptions;
    const buildClaim = source?.buildClaim;
    if (!source || !buildClaim) {
      throw new Error("alcheme_source_submission_unavailable");
    }
    const messages = new Map(this.messages.map((message) => [message.envelopeId, message]));
    return submitCommunicationMessagesAsSourceMaterials({
      apiBaseUrl: source.apiBaseUrl,
      appId: source.appId,
      envelopeIds,
      buildRequest: async (envelopeId) => {
        const message = messages.get(envelopeId);
        if (!message) {
          throw Object.assign(new Error(`Selected message is no longer visible: ${envelopeId}`), {
            code: "selected_message_not_visible",
            envelopeId
          });
        }
        const request = {
          roomKey: this.roomKey,
          originType: "communication_message" as const,
          originRef: envelopeId,
          targetCircleId: source.circleId,
          summaryText: message.text.replace(/\s+/g, " ").trim().slice(0, 280),
          evidencePrivacyClass: "circle_only" as const,
          requestedLifecycleStatus: "submitted" as const,
          submittedByPubkey: this.input.walletPubkey
        };
        return {
          ...request,
          sourceSubmissionClaim: await buildClaim(request)
        };
      },
      fetch: source.fetch
    });
  }
}

function normalizeMessages(messages: unknown[], localWalletPubkey: string) {
  return mergeMessages(
    messages
      .filter((message) => !isMachineRelayMessage(message))
      .map((message) => mapMessage(message, localWalletPubkey))
  );
}

function mergeMessages(messages: AlchemeTextMessage[]) {
  const byId = new Map<string, AlchemeTextMessage>();
  for (const message of messages) {
    byId.set(message.envelopeId, message);
  }
  return Array.from(byId.values())
    .sort((a, b) => a.lamport - b.lamport || a.clientTimestamp.localeCompare(b.clientTimestamp))
    .slice(-25);
}

function mapMessage(message: any, localWalletPubkey: string): AlchemeTextMessage {
  return {
    envelopeId: String(message?.envelopeId ?? `local-${Date.now()}`),
    senderPubkey: String(message?.senderPubkey ?? ""),
    senderHandle: typeof message?.senderHandle === "string" ? message.senderHandle : null,
    text: String(message?.text ?? ""),
    clientTimestamp: String(message?.clientTimestamp ?? new Date().toISOString()),
    lamport: Number.isFinite(Number(message?.lamport)) ? Number(message.lamport) : 0,
    isLocal: String(message?.senderPubkey ?? "") === localWalletPubkey
  };
}

function isMachineRelayMessage(message: unknown) {
  const candidate = message as { metadata?: Record<string, unknown> } | null;
  return Boolean(candidate?.metadata?.lastIgnitionRelay);
}

function resolveAppRoomClaim(
  appRoomClaim: AlchemeTextRoomAdapterOptions["appRoomClaim"],
  input: AlchemeRoomClaimInput
) {
  if (!appRoomClaim) {
    return Promise.resolve(undefined);
  }

  if (typeof appRoomClaim === "function") {
    return appRoomClaim(input);
  }

  return Promise.resolve(appRoomClaim);
}
