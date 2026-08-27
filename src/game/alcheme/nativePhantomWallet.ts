import bs58 from "bs58";

import {
  buildNativePhantomSignMessageRequestId,
  buildPhantomConnectUrl,
  buildPhantomProviderMethodUrl,
  createPhantomEncryptionKeypair,
  decryptPhantomConnectCallback,
  decryptPhantomProviderCallback,
  derivePhantomSharedSecret,
  resolveNativePhantomTransportUrl,
  shouldRefreshNativePhantomSessionOnError
} from "./nativePhantomDeeplink";
import {
  isNativeWalletBridgeAvailable,
  onNativeWalletCallback,
  requestNativeOpenExternalUrl
} from "./nativeWalletBridge";

type NativePublicKey = { toString(): string };

interface NativePhantomSessionRecord {
  dappEncryptionPublicKey: string;
  dappEncryptionSecretKey: string;
  phantomEncryptionPublicKey: string;
  session: string;
  walletPublicKey: string;
}

export interface NativePhantomProvider {
  isPhantom: true;
  publicKey: NativePublicKey | null;
  connect(options?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: NativePublicKey }>;
  disconnect(): Promise<void>;
  signMessage(message: Uint8Array, display?: "utf8" | "hex"): Promise<{ signature: Uint8Array }>;
}

const SESSION_STORAGE_KEY = "last_ignition_native_phantom_session_v1";
const CALLBACK_URL = "lastignition://wallet/callback";
const CALLBACK_TIMEOUT_MS = 180_000;
let cachedProvider: NativePhantomProvider | null = null;

export function readNativePhantomProvider() {
  if (!isNativeWalletBridgeAvailable()) {
    return null;
  }
  return createNativePhantomProvider();
}

export function createNativePhantomProvider(): NativePhantomProvider {
  if (cachedProvider) {
    return cachedProvider;
  }

  let sessionRecord: NativePhantomSessionRecord | null = null;
  let connecting = false;
  let signing = false;
  const provider: NativePhantomProvider = {
    isPhantom: true,
    publicKey: null,
    async connect(options) {
      if (provider.publicKey && sessionRecord) {
        return { publicKey: provider.publicKey };
      }
      if (connecting) {
        throw walletError("wallet_request_in_progress", "Finish the current wallet request first.");
      }
      connecting = true;
      try {
        const cached = readSessionRecord();
        if (cached) {
          applySession(cached);
          return { publicKey: provider.publicKey! };
        }
        if (options?.onlyIfTrusted) {
          throw walletError(
            "wallet_not_previously_authorized",
            "No previously authorized native wallet is available."
          );
        }
        await establishFreshSession();
        return { publicKey: provider.publicKey! };
      } finally {
        connecting = false;
      }
    },
    async disconnect() {
      clearSession();
    },
    async signMessage(message) {
      if (signing) {
        throw walletError("wallet_request_in_progress", "Finish the current wallet request first.");
      }
      if (!(message instanceof Uint8Array) || message.length === 0) {
        throw walletError("native_wallet_request_invalid", "The signing message must not be empty.");
      }
      signing = true;
      try {
        const signature = await requestSignature(message, true);
        return { signature };
      } finally {
        signing = false;
      }
    }
  };

  function readSessionRecord() {
    if (sessionRecord) {
      return sessionRecord;
    }
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as NativePhantomSessionRecord;
      validateSession(parsed);
      return parsed;
    } catch {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
  }

  function applySession(value: NativePhantomSessionRecord) {
    validateSession(value);
    sessionRecord = value;
    provider.publicKey = { toString: () => value.walletPublicKey };
  }

  function persistSession(value: NativePhantomSessionRecord) {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(value));
    applySession(value);
  }

  function clearSession() {
    sessionRecord = null;
    provider.publicKey = null;
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  }

  async function establishFreshSession() {
    const keypair = createPhantomEncryptionKeypair();
    const requestId = createRequestId("connect");
    const url = resolveNativePhantomTransportUrl(buildPhantomConnectUrl({
      appUrl: window.location.origin,
      cluster: "devnet",
      redirectUrl: CALLBACK_URL,
      dappEncryptionPublicKey: bs58.encode(keypair.publicKey),
      requestId
    }));
    const callback = waitForCallback(requestId);
    if (!requestNativeOpenExternalUrl(url.toString())) {
      throw walletError("native_wallet_open_failed", "Unable to open Phantom from Last Ignition.");
    }
    const result = decryptPhantomConnectCallback({
      callbackUrl: await callback,
      dappEncryptionSecretKey: keypair.secretKey
    });
    if (result.requestId !== requestId) {
      throw walletError("native_wallet_callback_mismatch", "Phantom returned a mismatched connect callback.");
    }
    persistSession({
      dappEncryptionPublicKey: bs58.encode(keypair.publicKey),
      dappEncryptionSecretKey: bs58.encode(keypair.secretKey),
      phantomEncryptionPublicKey: requireString(result.phantomEncryptionPublicKey, "encryption public key"),
      session: requireString(result.session, "session"),
      walletPublicKey: requireString(result.publicKey, "wallet public key")
    });
  }

  async function requestSignature(message: Uint8Array, allowSessionRefresh: boolean): Promise<Uint8Array> {
    const current = readSessionRecord();
    if (!current) {
      throw walletError("native_wallet_not_connected", "Connect Phantom before signing.");
    }
    const requestId = await buildNativePhantomSignMessageRequestId(message);
    const sharedSecret = derivePhantomSharedSecret({
      dappEncryptionSecretKey: bs58.decode(current.dappEncryptionSecretKey),
      phantomEncryptionPublicKey: current.phantomEncryptionPublicKey
    });
    const url = resolveNativePhantomTransportUrl(buildPhantomProviderMethodUrl({
      method: "signMessage",
      redirectUrl: CALLBACK_URL,
      dappEncryptionPublicKey: current.dappEncryptionPublicKey,
      sharedSecret,
      payload: { message: bs58.encode(message), display: "utf8", session: current.session },
      requestId
    }));
    const callback = waitForCallback(requestId);
    if (!requestNativeOpenExternalUrl(url.toString())) {
      throw walletError("native_wallet_open_failed", "Unable to open Phantom for message signing.");
    }
    try {
      const result = decryptPhantomProviderCallback({ callbackUrl: await callback, sharedSecret });
      if (result.requestId !== requestId) {
        throw walletError("native_wallet_callback_mismatch", "Phantom returned a mismatched signing callback.");
      }
      const encodedSignature = result.payload.signature;
      const signature = typeof encodedSignature === "string" ? bs58.decode(encodedSignature) : new Uint8Array();
      if (signature.length !== 64) {
        throw walletError("native_wallet_response_invalid", "Phantom returned an invalid Ed25519 signature.");
      }
      if (current.walletPublicKey !== provider.publicKey?.toString()) {
        throw walletError("wallet_account_changed", "Phantom account changed. Reconnect before signing.");
      }
      return signature;
    } catch (error) {
      if (allowSessionRefresh && shouldRefreshNativePhantomSessionOnError(error)) {
        clearSession();
        await establishFreshSession();
        return requestSignature(message, false);
      }
      throw error;
    }
  }

  function validateSession(value: NativePhantomSessionRecord) {
    if (!value?.session
      || bs58.decode(value.walletPublicKey).length !== 32
      || bs58.decode(value.dappEncryptionPublicKey).length !== 32
      || bs58.decode(value.dappEncryptionSecretKey).length !== 32
      || bs58.decode(value.phantomEncryptionPublicKey).length !== 32) {
      throw walletError("native_wallet_session_invalid", "Stored Phantom session is invalid.");
    }
  }

  cachedProvider = provider;
  return provider;
}

export function resetNativePhantomProviderForTests() {
  cachedProvider = null;
}

function waitForCallback(requestId: string) {
  return new Promise<string>((resolve, reject) => {
    let unsubscribe: () => void = () => {};
    let settledBeforeSubscription = false;
    const timer = window.setTimeout(() => {
      unsubscribe();
      reject(walletError("wallet_request_timeout", "Timed out waiting for Phantom."));
    }, CALLBACK_TIMEOUT_MS);
    const handleCallback = (callbackUrl: string) => {
      try {
        if (new URL(callbackUrl).searchParams.get("request_id") !== requestId) {
          return;
        }
        window.clearTimeout(timer);
        unsubscribe();
        settledBeforeSubscription = true;
        resolve(callbackUrl);
      } catch (error) {
        window.clearTimeout(timer);
        unsubscribe();
        settledBeforeSubscription = true;
        reject(error);
      }
    };
    unsubscribe = onNativeWalletCallback(handleCallback);
    if (settledBeforeSubscription) {
      unsubscribe();
    }
  });
}

function createRequestId(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function requireString(value: unknown, label: string) {
  if (typeof value !== "string" || !value) {
    throw walletError("native_wallet_response_invalid", `Phantom returned an invalid ${label}.`);
  }
  return value;
}

function walletError(code: string, message: string) {
  return Object.assign(new Error(message), { code });
}
