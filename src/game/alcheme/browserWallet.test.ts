import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createBrowserAlchemeWallet,
  resetBrowserAlchemeWallet,
  watchPhantomWalletLifecycle,
  type PhantomProvider
} from "./browserWallet";

function publicKey(value: string) {
  return { toString: () => value };
}

function installWindow(provider?: PhantomProvider) {
  vi.stubGlobal("window", {
    phantom: provider ? { solana: provider } : undefined,
    location: {
      hostname: "game.example.com",
      href: "https://game.example.com/room",
      origin: "https://game.example.com",
      search: ""
    }
  });
}

afterEach(() => {
  resetBrowserAlchemeWallet();
  vi.unstubAllGlobals();
});

describe("browser Alcheme wallet", () => {
  it("uses Phantom and fails closed if the account changes before signing", async () => {
    const provider: PhantomProvider = {
      isPhantom: true,
      publicKey: publicKey("wallet-one"),
      connect: vi.fn(async () => ({ publicKey: publicKey("wallet-one") })),
      signMessage: vi.fn(async () => ({ signature: new Uint8Array([1, 2, 3]) }))
    };
    installWindow(provider);

    const wallet = await createBrowserAlchemeWallet();
    await expect(wallet.signMessage(new Uint8Array([9]))).resolves.toEqual(new Uint8Array([1, 2, 3]));

    provider.publicKey = publicKey("wallet-two");
    await expect(wallet.signMessage(new Uint8Array([9]))).rejects.toMatchObject({ code: "wallet_account_changed" });
  });

  it("reports Phantom refusal without falling back to a temporary production wallet", async () => {
    const provider: PhantomProvider = {
      isPhantom: true,
      publicKey: null,
      connect: vi.fn(async () => {
        throw Object.assign(new Error("User rejected the request."), { code: 4001 });
      }),
      signMessage: vi.fn()
    };
    installWindow(provider);

    await expect(createBrowserAlchemeWallet()).rejects.toThrow("User rejected the request.");
  });

  it("requires Phantom in production and forwards account/disconnect invalidation", async () => {
    installWindow();
    await expect(createBrowserAlchemeWallet()).rejects.toMatchObject({ code: "phantom_wallet_required" });

    const listeners = new Map<string, () => void>();
    const provider: PhantomProvider = {
      isPhantom: true,
      publicKey: publicKey("wallet-one"),
      connect: vi.fn(async () => ({ publicKey: publicKey("wallet-one") })),
      signMessage: vi.fn(),
      on: vi.fn((event, listener) => listeners.set(event, listener as () => void))
    };
    installWindow(provider);
    const invalidated = vi.fn();
    watchPhantomWalletLifecycle(invalidated);
    listeners.get("accountChanged")?.();
    listeners.get("disconnect")?.();
    expect(invalidated.mock.calls.map(([reason]) => reason)).toEqual(["accountChanged", "disconnect"]);
  });
});
