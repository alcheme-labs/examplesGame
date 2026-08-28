import {
  createAlchemeGameChatClient,
  type CommunicationContributionGrantInput,
  type WalletSigner
} from "@alcheme/sdk/runtime/communication";
import {
  createAlchemeVoiceClient,
  type AlchemeVoiceConnection as SdkAlchemeVoiceConnection,
  type VoiceParticipantState as SdkVoiceParticipantState,
  type VoiceProviderClient as SdkVoiceProviderClient,
  type VoiceProviderConnection as SdkVoiceProviderConnection,
  type VoiceProviderJoinInput as SdkVoiceProviderJoinInput
} from "@alcheme/sdk/runtime/voice";

import {
  type VoiceParticipantState,
  type VoiceDataChannel,
  type VoiceProviderKind,
  type VoiceRoomAdapter,
  type VoiceRoomConnection,
  type VoiceRoomJoinInput,
  type VoiceRoomListener,
  type VoiceRoomSnapshot,
  type VoiceRoomStatus
} from "./voiceRoomAdapter";

export const ALCHEME_VOICE_CONFIG_STORAGE_KEY = "last-ignition.alchemeVoice";
export const DEFAULT_ALCHEME_API_BASE_URL = "http://127.0.0.1:4000/api/v1";
export const DEFAULT_ALCHEME_EXTERNAL_APP_ID = "last-ignition";
export const DEFAULT_ALCHEME_ROOM_TYPE = "party";

export type AlchemeWalletSigner = WalletSigner;
export type AlchemeVoiceProviderMode = "livekit" | "stub";

export interface AlchemeAppRoomClaim {
  payload: string;
  signature: string;
}

export type AlchemeVoiceProviderJoinInput = SdkVoiceProviderJoinInput;

export interface AlchemeVoiceProviderParticipant extends SdkVoiceParticipantState {
  walletPubkey: string;
  displayName?: string;
  speaking?: boolean;
  muted?: boolean;
}

export interface AlchemeVoiceProviderConnection extends SdkVoiceProviderConnection {
  getParticipants?(): AlchemeVoiceProviderParticipant[];
  dataChannel?: VoiceDataChannel;
}

export interface AlchemeVoiceProviderClient extends SdkVoiceProviderClient {
  join(input: AlchemeVoiceProviderJoinInput): Promise<AlchemeVoiceProviderConnection>;
}

export interface AlchemeVoiceRoomAdapterOptions {
  apiBaseUrl: string;
  externalAppId: string;
  roomType: string;
  wallet: AlchemeWalletSigner;
  providerClient: AlchemeVoiceProviderClient;
  fetch?: typeof fetch;
  ttlSec?: number;
  parentCircleId?: number;
  appRoomClaim?: AlchemeAppRoomClaim | ((input: AlchemeRoomClaimInput) => Promise<AlchemeAppRoomClaim>);
  contributionGrant?: () => CommunicationContributionGrantInput | undefined;
}

export interface AlchemeRoomClaimInput {
  externalAppId: string;
  roomType: string;
  externalRoomId: string;
  walletPubkey: string;
}

export function createAlchemeVoiceRoomAdapter(options: AlchemeVoiceRoomAdapterOptions): VoiceRoomAdapter {
  const apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
  const ttlSec = options.ttlSec ?? 7200;
  const provider = "livekit" satisfies VoiceProviderKind;
  let lastProviderConnection: AlchemeVoiceProviderConnection | null = null;
  const providerClient: AlchemeVoiceProviderClient = {
    async join(input) {
      const connection = await options.providerClient.join(input);
      lastProviderConnection = connection;
      return connection;
    }
  };
  const chatClient = createAlchemeGameChatClient({
    apiBaseUrl,
    wallet: options.wallet,
    fetch: options.fetch
  });
  const voiceClient = createAlchemeVoiceClient({
    apiBaseUrl,
    wallet: options.wallet,
    providerClient,
    fetch: options.fetch
  });

  return {
    provider,
    async joinRoom(input: VoiceRoomJoinInput): Promise<VoiceRoomConnection> {
      const claimInput = {
        externalAppId: options.externalAppId,
        roomType: options.roomType,
        externalRoomId: input.roomId,
        walletPubkey: options.wallet.publicKey
      };
      const joined = await chatClient.joinExternalRoom({
        externalAppId: options.externalAppId,
        roomType: options.roomType,
        externalRoomId: input.roomId,
        parentCircleId: options.parentCircleId,
        ttlSec,
        metadata: {
          capabilities: {
            sourceMaterialSubmission: true
          }
        },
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
          displayName: input.displayName
        },
        contributionGrant: options.contributionGrant?.()
      });
      voiceClient.setCommunicationSession(joined.room.roomKey, joined.communicationAccessToken);
      const sdkVoiceConnection = await voiceClient.joinVoice(joined.room.roomKey, {
        ttlSec,
        communicationSessionToken: joined.communicationAccessToken,
        metadata: {
          client: "last-ignition",
          externalRoomId: input.roomId
        }
      });
      const providerConnection = lastProviderConnection;
      lastProviderConnection = null;

      return new AlchemeVoiceRoomConnection({
        provider,
        roomId: input.roomId,
        roomKey: joined.room.roomKey,
        localParticipantId: input.participantId,
        localDisplayName: input.displayName,
        localWalletPubkey: options.wallet.publicKey,
        communicationAccessToken: joined.communicationAccessToken,
        voiceSessionId: sdkVoiceConnection.state.session.id,
        sdkVoiceConnection,
        providerConnection
      });
    }
  };
}

export function createLocalAlchemeVoiceProviderClient(wallet: AlchemeWalletSigner): AlchemeVoiceProviderClient {
  return {
    async join() {
      let muted = false;
      let connected = true;

      return {
        async leave() {
          connected = false;
        },
        async setMicrophoneMuted(nextMuted: boolean) {
          muted = nextMuted;
        },
        getParticipants() {
          return connected
            ? [
                {
                  walletPubkey: wallet.publicKey,
                  displayName: "K-27",
                  muted,
                  speaking: false
                }
              ]
            : [];
        }
      };
    }
  };
}

export async function createBrowserAlchemeDevWallet(storageKey = "last-ignition.alchemeDevWallet"): Promise<AlchemeWalletSigner> {
  if (typeof window === "undefined" || !globalThis.crypto?.subtle) {
    throw new Error("Alcheme dev wallet requires browser WebCrypto");
  }

  const subtle = globalThis.crypto.subtle;
  const stored = readStoredDevWallet(storageKey);
  const keyPair = stored
    ? {
        privateKey: await subtle.importKey(
          "pkcs8",
          stored.privateKeyPkcs8,
          { name: "Ed25519" } as Algorithm,
          true,
          ["sign"]
        ),
        publicKeyBytes: stored.publicKeyRaw
      }
    : await createAndStoreDevWallet(storageKey, subtle);

  const publicKey = base58Encode(keyPair.publicKeyBytes);

  return {
    publicKey,
    async signMessage(message: Uint8Array) {
      const signature = await subtle.sign({ name: "Ed25519" } as Algorithm, keyPair.privateKey, toArrayBuffer(message));
      return new Uint8Array(signature);
    }
  };
}

export function readAlchemeVoiceConfigFromBrowser() {
  if (typeof window === "undefined") {
    return null;
  }

  const params = new URLSearchParams(window.location.search);
  const requestedMode = params.get("voice") ?? safeLocalStorageGet("last-ignition.voiceMode") ?? "alcheme";
  if (requestedMode === "off" || requestedMode === "none" || requestedMode === "mock" || requestedMode !== "alcheme") {
    return null;
  }

  const requestedTransport = params.get("coopTransport") ?? safeLocalStorageGet("last-ignition.coopTransport");
  const defaultProviderMode = requestedTransport === "livekit" ? "livekit" : "stub";

  return {
    apiBaseUrl:
      params.get("alchemeApi") ??
      safeLocalStorageGet("last-ignition.alchemeApiBaseUrl") ??
      DEFAULT_ALCHEME_API_BASE_URL,
    externalAppId:
      params.get("alchemeApp") ??
      safeLocalStorageGet("last-ignition.alchemeExternalAppId") ??
      DEFAULT_ALCHEME_EXTERNAL_APP_ID,
    roomType:
      params.get("alchemeRoomType") ??
      safeLocalStorageGet("last-ignition.alchemeRoomType") ??
      DEFAULT_ALCHEME_ROOM_TYPE,
    providerMode:
      parseAlchemeVoiceProviderMode(
        params.get("alchemeVoiceProvider") ??
        safeLocalStorageGet("last-ignition.alchemeVoiceProvider")
      ) ?? defaultProviderMode,
    parentCircleId: parseOptionalPositiveInt(
      params.get("alchemeParentCircleId") ??
        safeLocalStorageGet("last-ignition.alchemeParentCircleId")
    ),
    appRoomClaimEndpoint: normalizeOptionalConfigString(
      params.get("alchemeRoomClaimEndpoint") ??
        safeLocalStorageGet("last-ignition.alchemeRoomClaimEndpoint")
    )
  };
}

function parseAlchemeVoiceProviderMode(value: string | null): AlchemeVoiceProviderMode | null {
  if (value === "livekit" || value === "stub") {
    return value;
  }
  return null;
}

function resolveAppRoomClaim(
  appRoomClaim: AlchemeVoiceRoomAdapterOptions["appRoomClaim"],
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

function normalizeOptionalConfigString(value: string | null) {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

function readVoiceDataChannel(connection: unknown): VoiceDataChannel | undefined {
  const candidate = connection as { dataChannel?: VoiceDataChannel } | null;
  return candidate?.dataChannel;
}

class AlchemeVoiceRoomConnection implements VoiceRoomConnection {
  readonly provider: VoiceProviderKind;
  readonly roomId: string;
  readonly dataChannel?: VoiceDataChannel;
  readonly communicationSession: { roomKey: string; communicationAccessToken: string };
  private status: VoiceRoomStatus = "connected";
  private readonly listeners = new Set<VoiceRoomListener>();

  constructor(
    private readonly input: {
      provider: VoiceProviderKind;
      roomId: string;
      roomKey: string;
      localParticipantId: string;
      localDisplayName: string;
      localWalletPubkey: string;
      communicationAccessToken: string;
      voiceSessionId: string;
      sdkVoiceConnection: SdkAlchemeVoiceConnection;
      providerConnection?: AlchemeVoiceProviderConnection | null;
    }
  ) {
    this.provider = input.provider;
    this.roomId = input.roomId;
    this.communicationSession = {
      roomKey: input.roomKey,
      communicationAccessToken: input.communicationAccessToken
    };
    this.dataChannel = readVoiceDataChannel(input.sdkVoiceConnection) ?? readVoiceDataChannel(input.providerConnection);
  }

  getSnapshot(): VoiceRoomSnapshot {
    const sdkState = this.input.sdkVoiceConnection.state;
    const providerParticipants = sdkState.participants as AlchemeVoiceProviderParticipant[];
    const participants = providerParticipants.length > 0
      ? providerParticipants.map((participant) => this.mapParticipant(participant))
      : [this.localParticipant()];
    const hasLocal = participants.some((participant) => participant.isLocal);

    return {
      provider: this.provider,
      roomId: this.roomId,
      status: this.status,
      localParticipantId: this.input.localParticipantId,
      isMuted: sdkState.mutedBySelf,
      participants: hasLocal ? participants : [this.localParticipant(), ...participants]
    };
  }

  subscribe(listener: VoiceRoomListener) {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  async setMuted(isMuted: boolean) {
    await this.input.sdkVoiceConnection.setMutedBySelf(isMuted);
    this.emit();
  }

  async leave() {
    if (this.status === "left") {
      return;
    }

    await this.input.sdkVoiceConnection.leave();
    this.status = "left";
    this.emit();
    this.listeners.clear();
  }

  private mapParticipant(participant: AlchemeVoiceProviderParticipant): VoiceParticipantState {
    const isLocal = participant.walletPubkey === this.input.localWalletPubkey;
    return {
      id: isLocal ? this.input.localParticipantId : participant.walletPubkey,
      displayName: isLocal
        ? this.input.localDisplayName
        : participant.displayName ?? shortenWallet(participant.walletPubkey),
      isLocal,
      isMuted: Boolean(participant.muted || participant.mutedBySelf || participant.mutedByModerator),
      isSpeaking: Boolean(participant.speaking),
      connection: this.status === "connected" ? "connected" : "disconnected"
    };
  }

  private localParticipant(): VoiceParticipantState {
    return {
      id: this.input.localParticipantId,
      displayName: this.input.localDisplayName,
      isLocal: true,
      isMuted: this.input.sdkVoiceConnection.state.mutedBySelf,
      isSpeaking: false,
      connection: this.status === "connected" ? "connected" : "disconnected"
    };
  }

  private emit() {
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

async function createAndStoreDevWallet(storageKey: string, subtle: SubtleCrypto) {
  const generated = await subtle.generateKey({ name: "Ed25519" } as Algorithm, true, ["sign", "verify"]) as CryptoKeyPair;
  const publicKeyRaw = new Uint8Array(await subtle.exportKey("raw", generated.publicKey));
  const privateKeyPkcs8 = new Uint8Array(await subtle.exportKey("pkcs8", generated.privateKey));
  safeLocalStorageSet(storageKey, JSON.stringify({
    publicKeyRaw: bytesToBase64(publicKeyRaw),
    privateKeyPkcs8: bytesToBase64(privateKeyPkcs8)
  }));

  return {
    privateKey: generated.privateKey,
    publicKeyBytes: publicKeyRaw
  };
}

function readStoredDevWallet(storageKey: string) {
  const raw = safeLocalStorageGet(storageKey);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as { publicKeyRaw?: string; privateKeyPkcs8?: string };
    if (!parsed.publicKeyRaw || !parsed.privateKeyPkcs8) {
      return null;
    }

    return {
      publicKeyRaw: base64ToBytes(parsed.publicKeyRaw),
      privateKeyPkcs8: base64ToBytes(parsed.privateKeyPkcs8)
    };
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function base58Encode(bytes: Uint8Array) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const digits = [0];

  for (const byte of bytes) {
    let carry = byte;
    for (let index = 0; index < digits.length; index += 1) {
      const value = digits[index] * 256 + carry;
      digits[index] = value % 58;
      carry = Math.floor(value / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }

  let output = "";
  for (const byte of bytes) {
    if (byte !== 0) break;
    output += alphabet[0];
  }
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    output += alphabet[digits[index]];
  }
  return output;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function shortenWallet(walletPubkey: string) {
  return walletPubkey.length > 10 ? `${walletPubkey.slice(0, 4)}...${walletPubkey.slice(-4)}` : walletPubkey;
}

function safeLocalStorageGet(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalStorageSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The wallet remains usable for the current session if storage is blocked.
  }
}

function parseOptionalPositiveInt(value: string | null) {
  if (!value) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}
