import bs58 from "bs58";
import nacl from "tweetnacl";

const PHANTOM_DEEPLINK_ORIGIN = "https://phantom.app";
const PHANTOM_DEEPLINK_BASE_PATH = "/ul/v1";
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export async function buildNativePhantomSignMessageRequestId(message: Uint8Array) {
  if (!(message instanceof Uint8Array) || !globalThis.crypto?.subtle) {
    throw nativePhantomError("native_wallet_crypto_unavailable", "Secure callback correlation is unavailable.");
  }
  const digestInput = new Uint8Array(message.byteLength);
  digestInput.set(message);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", digestInput.buffer));
  const hex = Array.from(digest, (value) => value.toString(16).padStart(2, "0")).join("");
  return `signMessage-${hex}`;
}

export function createPhantomEncryptionKeypair() {
  return nacl.box.keyPair();
}

export function derivePhantomSharedSecret(options: {
  dappEncryptionSecretKey: Uint8Array;
  phantomEncryptionPublicKey: string;
}) {
  return nacl.box.before(
    bs58.decode(options.phantomEncryptionPublicKey),
    options.dappEncryptionSecretKey
  );
}

export function buildPhantomConnectUrl(options: {
  appUrl: string;
  cluster: "devnet" | "testnet" | "mainnet-beta";
  redirectUrl: string;
  dappEncryptionPublicKey: string;
  requestId: string;
}) {
  const url = buildProviderUrl("connect");
  url.searchParams.set("app_url", options.appUrl);
  url.searchParams.set("cluster", options.cluster);
  url.searchParams.set("dapp_encryption_public_key", options.dappEncryptionPublicKey);
  url.searchParams.set("redirect_link", withRequestId(options.redirectUrl, options.requestId));
  return url;
}

export function buildPhantomProviderMethodUrl(options: {
  method: "signMessage";
  redirectUrl: string;
  dappEncryptionPublicKey: string;
  sharedSecret: Uint8Array;
  payload: Record<string, unknown>;
  requestId: string;
}) {
  const url = buildProviderUrl(options.method);
  const encrypted = encryptPhantomPayload({ payload: options.payload, sharedSecret: options.sharedSecret });
  url.searchParams.set("dapp_encryption_public_key", options.dappEncryptionPublicKey);
  url.searchParams.set("redirect_link", withRequestId(options.redirectUrl, options.requestId));
  url.searchParams.set("nonce", encrypted.nonce);
  url.searchParams.set("payload", encrypted.data);
  return url;
}

export function resolveNativePhantomTransportUrl(urlLike: URL | string) {
  const url = urlLike instanceof URL ? new URL(urlLike.toString()) : new URL(urlLike);
  const protocolPath = url.pathname.startsWith("/ul/")
    ? url.pathname.slice("/ul/".length)
    : url.pathname.replace(/^\//, "");
  return new URL(`phantom://${protocolPath}${url.search}`);
}

export function encryptPhantomPayload(options: {
  payload: Record<string, unknown>;
  sharedSecret: Uint8Array;
  nonce?: Uint8Array;
}) {
  const nonce = options.nonce ?? nacl.randomBytes(nacl.box.nonceLength);
  const message = textEncoder.encode(JSON.stringify(options.payload));
  const encrypted = nacl.box.after(message, nonce, options.sharedSecret);
  return { nonce: bs58.encode(nonce), data: bs58.encode(encrypted) };
}

export function decryptPhantomConnectCallback(options: {
  callbackUrl: string;
  dappEncryptionSecretKey: Uint8Array;
}) {
  const url = new URL(options.callbackUrl);
  assertNoCallbackError(url);
  const phantomEncryptionPublicKey = url.searchParams.get("phantom_encryption_public_key");
  const nonce = url.searchParams.get("nonce");
  const data = url.searchParams.get("data");
  if (!phantomEncryptionPublicKey || !nonce || !data) {
    throw nativePhantomError("native_wallet_callback_invalid", "Incomplete Phantom connect callback.");
  }
  const sharedSecret = derivePhantomSharedSecret({
    dappEncryptionSecretKey: options.dappEncryptionSecretKey,
    phantomEncryptionPublicKey
  });
  const payload = decodeEncryptedJson({ nonce, data, sharedSecret });
  return {
    requestId: url.searchParams.get("request_id"),
    phantomEncryptionPublicKey,
    publicKey: payload.public_key,
    session: payload.session
  };
}

export function decryptPhantomProviderCallback(options: {
  callbackUrl: string;
  sharedSecret: Uint8Array;
}) {
  const url = new URL(options.callbackUrl);
  assertNoCallbackError(url);
  const nonce = url.searchParams.get("nonce");
  const data = url.searchParams.get("data");
  if (!nonce || !data) {
    throw nativePhantomError("native_wallet_callback_invalid", "Incomplete Phantom provider callback.");
  }
  return {
    requestId: url.searchParams.get("request_id"),
    payload: decodeEncryptedJson({ nonce, data, sharedSecret: options.sharedSecret })
  };
}

export function shouldRefreshNativePhantomSessionOnError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }
  const value = error as { code?: unknown; message?: unknown };
  return String(value.code ?? "").trim() === "-32603"
    && String(value.message ?? "").trim().toLowerCase() === "unexpected error";
}

function buildProviderUrl(method: string) {
  return new URL(`${PHANTOM_DEEPLINK_BASE_PATH}/${method}`, PHANTOM_DEEPLINK_ORIGIN);
}

function withRequestId(redirectUrl: string, requestId: string) {
  const url = new URL(redirectUrl);
  url.searchParams.set("request_id", requestId);
  return url.toString();
}

function decodeEncryptedJson(options: { nonce: string; data: string; sharedSecret: Uint8Array }) {
  const decrypted = nacl.box.open.after(
    bs58.decode(options.data),
    bs58.decode(options.nonce),
    options.sharedSecret
  );
  if (!decrypted) {
    throw nativePhantomError("native_wallet_callback_decryption_failed", "Failed to decrypt Phantom callback payload.");
  }
  return JSON.parse(textDecoder.decode(decrypted)) as Record<string, string>;
}

function assertNoCallbackError(url: URL) {
  const errorCode = url.searchParams.get("errorCode");
  const errorMessage = url.searchParams.get("errorMessage");
  if (!errorCode && !errorMessage) {
    return;
  }
  throw nativePhantomError(errorCode || "native_wallet_request_failed", errorMessage || "Phantom request failed.");
}

function nativePhantomError(code: string, message: string) {
  return Object.assign(new Error(message), { name: "NativePhantomWalletError", code });
}
