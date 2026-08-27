export const NATIVE_WALLET_CALLBACK_EVENT = "last-ignition:native-wallet-callback";

declare global {
  interface Window {
    LastIgnitionNativeBridge?: {
      postMessage?: (payload: string) => void;
    };
    __LAST_IGNITION_NATIVE_WALLET_PENDING_CALLBACK_URL__?: string | null;
  }
}

function resolveNativePostMessage() {
  if (typeof window === "undefined") {
    return null;
  }
  const bridge = window.LastIgnitionNativeBridge;
  if (!bridge?.postMessage) {
    return null;
  }
  return (payload: string) => bridge.postMessage?.call(bridge, payload);
}

export function isNativeWalletBridgeAvailable() {
  return resolveNativePostMessage() !== null;
}

export function requestNativeOpenExternalUrl(url: string) {
  const postMessage = resolveNativePostMessage();
  if (!postMessage) {
    return false;
  }
  postMessage(JSON.stringify({ type: "openExternalUrl", url }));
  return true;
}

export function dispatchNativeWalletCallback(url: string) {
  if (typeof window === "undefined") {
    return;
  }
  window.__LAST_IGNITION_NATIVE_WALLET_PENDING_CALLBACK_URL__ = url;
  window.dispatchEvent(new CustomEvent(NATIVE_WALLET_CALLBACK_EVENT, { detail: { url } }));
}

export function onNativeWalletCallback(listener: (url: string) => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const pending = window.__LAST_IGNITION_NATIVE_WALLET_PENDING_CALLBACK_URL__ ?? null;
  window.__LAST_IGNITION_NATIVE_WALLET_PENDING_CALLBACK_URL__ = null;
  if (pending) {
    listener(pending);
  }

  const handleEvent = (event: Event) => {
    const url = (event as CustomEvent<{ url?: string }>).detail?.url;
    if (typeof url === "string" && url.length > 0) {
      listener(url);
    }
  };
  window.addEventListener(NATIVE_WALLET_CALLBACK_EVENT, handleEvent);
  return () => window.removeEventListener(NATIVE_WALLET_CALLBACK_EVENT, handleEvent);
}
