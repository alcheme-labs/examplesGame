import bs58 from "bs58";
import nacl from "tweetnacl";
import { afterEach, describe, expect, it, vi } from "vitest";

import { dispatchNativeWalletCallback } from "./nativeWalletBridge";
import { encryptPhantomPayload } from "./nativePhantomDeeplink";
import { createNativePhantomProvider, resetNativePhantomProviderForTests } from "./nativePhantomWallet";

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key)
  };
}

function installWindow() {
  const listeners = new Map<string, Set<(event: Event) => void>>();
  const postMessage = vi.fn();
  vi.stubGlobal("window", {
    LastIgnitionNativeBridge: { postMessage },
    __LAST_IGNITION_NATIVE_WALLET_PENDING_CALLBACK_URL__: null,
    location: { origin: "https://game-demo.alcheme.site", href: "https://game-demo.alcheme.site/" },
    localStorage: createStorage(),
    setTimeout,
    clearTimeout,
    addEventListener(type: string, listener: (event: Event) => void) {
      const current = listeners.get(type) ?? new Set();
      current.add(listener);
      listeners.set(type, current);
    },
    removeEventListener(type: string, listener: (event: Event) => void) {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent(event: Event) {
      for (const listener of listeners.get(event.type) ?? []) listener(event);
      return true;
    }
  });
  return postMessage;
}

function openedUrl(postMessage: ReturnType<typeof vi.fn>, index: number) {
  const message = JSON.parse(postMessage.mock.calls[index]?.[0] as string) as { url: string };
  return new URL(message.url);
}

afterEach(() => {
  resetNativePhantomProviderForTests();
  vi.unstubAllGlobals();
});

describe("native Phantom wallet provider", () => {
  it("connects and signs the exact challenge through encrypted callbacks", async () => {
    const postMessage = installWindow();
    const provider = createNativePhantomProvider();
    const walletPublicKeyBytes = Uint8Array.from({ length: 32 }, (_, index) => index + 1);
    const walletPublicKey = bs58.encode(walletPublicKeyBytes);
    const phantom = nacl.box.keyPair();

    const connecting = provider.connect();
    const connectUrl = openedUrl(postMessage, 0);
    expect(connectUrl.protocol).toBe("phantom:");
    expect(connectUrl.pathname).toBe("/connect");
    const dappPublicKey = bs58.decode(connectUrl.searchParams.get("dapp_encryption_public_key")!);
    const sharedSecret = nacl.box.before(dappPublicKey, phantom.secretKey);
    const connectEncrypted = encryptPhantomPayload({
      payload: { public_key: walletPublicKey, session: "session-1" },
      sharedSecret
    });
    const connectCallback = new URL(connectUrl.searchParams.get("redirect_link")!);
    connectCallback.searchParams.set("phantom_encryption_public_key", bs58.encode(phantom.publicKey));
    connectCallback.searchParams.set("nonce", connectEncrypted.nonce);
    connectCallback.searchParams.set("data", connectEncrypted.data);
    dispatchNativeWalletCallback(connectCallback.toString());

    await expect(connecting).resolves.toMatchObject({ publicKey: { toString: expect.any(Function) } });
    expect(provider.publicKey?.toString()).toBe(walletPublicKey);

    const challenge = new TextEncoder().encode("server-owned login challenge");
    const signing = provider.signMessage(challenge);
    await vi.waitFor(() => expect(postMessage).toHaveBeenCalledTimes(2));
    const signUrl = openedUrl(postMessage, 1);
    expect(signUrl.pathname).toBe("/signMessage");
    const nonce = bs58.decode(signUrl.searchParams.get("nonce")!);
    const encryptedPayload = bs58.decode(signUrl.searchParams.get("payload")!);
    const decryptedPayload = nacl.box.open.after(encryptedPayload, nonce, sharedSecret);
    expect(decryptedPayload).not.toBeNull();
    expect(JSON.parse(new TextDecoder().decode(decryptedPayload!))).toEqual({
      message: bs58.encode(challenge),
      display: "utf8",
      session: "session-1"
    });

    const signature = Uint8Array.from({ length: 64 }, (_, index) => index + 3);
    const signEncrypted = encryptPhantomPayload({
      payload: { signature: bs58.encode(signature) },
      sharedSecret
    });
    const signCallback = new URL(signUrl.searchParams.get("redirect_link")!);
    signCallback.searchParams.set("nonce", signEncrypted.nonce);
    signCallback.searchParams.set("data", signEncrypted.data);
    dispatchNativeWalletCallback(signCallback.toString());

    await expect(signing).resolves.toEqual({ signature });

    const invalidSigning = provider.signMessage(new Uint8Array([9, 8, 7]));
    await expect(provider.signMessage(new Uint8Array([6]))).rejects.toMatchObject({
      code: "wallet_request_in_progress"
    });
    await vi.waitFor(() => expect(postMessage).toHaveBeenCalledTimes(3));
    const invalidSignUrl = openedUrl(postMessage, 2);
    const invalidEncrypted = encryptPhantomPayload({
      payload: { signature: bs58.encode(new Uint8Array(63)) },
      sharedSecret
    });
    const invalidCallback = new URL(invalidSignUrl.searchParams.get("redirect_link")!);
    invalidCallback.searchParams.set("nonce", invalidEncrypted.nonce);
    invalidCallback.searchParams.set("data", invalidEncrypted.data);
    dispatchNativeWalletCallback(invalidCallback.toString());
    await expect(invalidSigning).rejects.toMatchObject({ code: "native_wallet_response_invalid" });
  });

  it("does not open Phantom for silent restoration without a cached session", async () => {
    const postMessage = installWindow();
    const provider = createNativePhantomProvider();

    await expect(provider.connect({ onlyIfTrusted: true })).rejects.toMatchObject({
      code: "wallet_not_previously_authorized"
    });
    expect(postMessage).not.toHaveBeenCalled();
  });
});
