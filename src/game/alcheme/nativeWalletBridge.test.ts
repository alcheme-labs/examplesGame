import { afterEach, describe, expect, it, vi } from "vitest";

import {
  dispatchNativeWalletCallback,
  isNativeWalletBridgeAvailable,
  onNativeWalletCallback,
  requestNativeOpenExternalUrl
} from "./nativeWalletBridge";

function installWindow(postMessage?: (payload: string) => void) {
  const listeners = new Map<string, Set<(event: Event) => void>>();
  vi.stubGlobal("window", {
    LastIgnitionNativeBridge: postMessage ? { postMessage } : undefined,
    __LAST_IGNITION_NATIVE_WALLET_PENDING_CALLBACK_URL__: null,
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
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Last Ignition native wallet transport", () => {
  it("posts only the external URL message expected by the native shell", () => {
    const postMessage = vi.fn();
    installWindow(postMessage);

    expect(isNativeWalletBridgeAvailable()).toBe(true);
    expect(requestNativeOpenExternalUrl("phantom://v1/connect?request_id=req-1")).toBe(true);
    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({
      type: "openExternalUrl",
      url: "phantom://v1/connect?request_id=req-1"
    }));
  });

  it("buffers an early callback once and then dispatches live callbacks", () => {
    installWindow(vi.fn());
    const received: string[] = [];

    dispatchNativeWalletCallback("lastignition://wallet/callback?request_id=early");
    const unsubscribe = onNativeWalletCallback((url) => received.push(url));
    dispatchNativeWalletCallback("lastignition://wallet/callback?request_id=live");
    unsubscribe();
    dispatchNativeWalletCallback("lastignition://wallet/callback?request_id=ignored");

    expect(received).toEqual([
      "lastignition://wallet/callback?request_id=early",
      "lastignition://wallet/callback?request_id=live"
    ]);
  });

  it("is unavailable in ordinary browsers", () => {
    installWindow();
    expect(isNativeWalletBridgeAvailable()).toBe(false);
    expect(requestNativeOpenExternalUrl("phantom://v1/connect")).toBe(false);
  });
});
