import type { WalletSigner } from "@alcheme/sdk/runtime/communication";

import { createBrowserAlchemeDevWallet } from "../voice/alchemeVoiceRoomAdapter";
import { readNativePhantomProvider } from "./nativePhantomWallet";

export const PHANTOM_WALLET_INSTALL_URL = "https://phantom.com/download";

type PhantomPublicKey = { toString(): string };

export interface PhantomProvider {
  isPhantom?: boolean;
  publicKey?: PhantomPublicKey | null;
  connect(options?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: PhantomPublicKey }>;
  disconnect?(): Promise<void>;
  signMessage(message: Uint8Array, display?: "utf8" | "hex"): Promise<{ signature: Uint8Array } | Uint8Array>;
  on?(event: "accountChanged" | "disconnect", listener: (publicKey?: PhantomPublicKey | null) => void): void;
}

declare global {
  interface Window {
    phantom?: { solana?: PhantomProvider };
    solana?: PhantomProvider;
  }
}

let sharedWalletPromise: Promise<WalletSigner> | null = null;

export function getBrowserAlchemeWallet(options: { onlyIfTrusted?: boolean } = {}): Promise<WalletSigner> {
  sharedWalletPromise ??= createBrowserAlchemeWallet(options).catch((error) => {
    sharedWalletPromise = null;
    throw error;
  });
  return sharedWalletPromise;
}

export function resetBrowserAlchemeWallet() {
  sharedWalletPromise = null;
}

export async function createBrowserAlchemeWallet(options: { onlyIfTrusted?: boolean } = {}): Promise<WalletSigner> {
  const provider = readPhantomProvider();
  if (provider) {
    const connected = await provider.connect(options.onlyIfTrusted ? { onlyIfTrusted: true } : undefined);
    const publicKey = connected.publicKey.toString();
    if (!publicKey) {
      throw Object.assign(new Error("Phantom did not return a wallet address."), { code: "phantom_wallet_address_missing" });
    }
    return {
      publicKey,
      async signMessage(message: Uint8Array) {
        const activeKey = provider.publicKey?.toString();
        if (activeKey && activeKey !== publicKey) {
          throw Object.assign(new Error("Phantom account changed. Reconnect before signing."), { code: "wallet_account_changed" });
        }
        const result = await provider.signMessage(message, "utf8");
        return result instanceof Uint8Array ? result : result.signature;
      }
    };
  }

  if (isExplicitDevWalletAllowed()) {
    return createBrowserAlchemeDevWallet();
  }

  throw Object.assign(new Error("Phantom is required to join an Alcheme multiplayer room."), {
    code: "phantom_wallet_required"
  });
}

export function watchPhantomWalletLifecycle(onInvalidated: (reason: "accountChanged" | "disconnect") => void) {
  const provider = readPhantomProvider();
  if (!provider?.on) {
    return;
  }
  provider.on("accountChanged", () => {
    resetBrowserAlchemeWallet();
    onInvalidated("accountChanged");
  });
  provider.on("disconnect", () => {
    resetBrowserAlchemeWallet();
    onInvalidated("disconnect");
  });
}

export function buildPhantomMobileBrowseUrl(currentUrl = window.location.href) {
  const ref = encodeURIComponent(new URL(currentUrl).origin);
  return `https://phantom.app/ul/browse/${encodeURIComponent(currentUrl)}?ref=${ref}`;
}

export function resolvePhantomMobileHandoffUrl(options: {
  currentUrl?: string;
  userAgent?: string;
  providerAvailable?: boolean;
} = {}) {
  const currentUrl = options.currentUrl ?? window.location.href;
  const userAgent = options.userAgent ?? navigator.userAgent;
  const providerAvailable = options.providerAvailable ?? Boolean(readPhantomProvider());
  if (
    providerAvailable ||
    !/Android|iPhone|iPad|iPod/i.test(userAgent) ||
    isExplicitDevWalletAllowedForUrl(currentUrl)
  ) {
    return null;
  }
  return buildPhantomMobileBrowseUrl(currentUrl);
}

export function shortenWalletAddress(publicKey: string) {
  return publicKey.length > 12 ? `${publicKey.slice(0, 6)}…${publicKey.slice(-4)}` : publicKey;
}

function readPhantomProvider(): PhantomProvider | null {
  if (typeof window === "undefined") {
    return null;
  }
  const nativeProvider = readNativePhantomProvider();
  if (nativeProvider) {
    return nativeProvider;
  }
  const provider = window.phantom?.solana ?? window.solana;
  return provider?.isPhantom ? provider : null;
}

function isExplicitDevWalletAllowed() {
  if (typeof window === "undefined") {
    return false;
  }
  return isExplicitDevWalletAllowedForUrl(window.location.href);
}

function isExplicitDevWalletAllowedForUrl(value: string) {
  const url = new URL(value);
  return url.searchParams.get("wallet") === "dev" || url.hostname === "localhost" || url.hostname === "127.0.0.1";
}
