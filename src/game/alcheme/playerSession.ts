import type { AlchemeWalletSigner } from "../voice/alchemeVoiceRoomAdapter";

export const PLAYER_SESSION_TOKEN_KEY = "last-ignition.playerSessionToken";

export interface BrowserPlayerSession {
  id: string;
  walletPubkey: string;
  issuedAt: number;
  expiresAt: number;
}

export function createBrowserPlayerSessionClient(options: {
  wallet: AlchemeWalletSigner;
  apiBaseUrl?: string;
  fetch?: typeof fetch;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
}) {
  const apiBaseUrl = (options.apiBaseUrl ?? "").replace(/\/+$/, "");
  const fetchImpl = options.fetch ?? fetch;
  const storage = options.storage ?? safeSessionStorage();
  let inFlight: Promise<{ token: string; session: BrowserPlayerSession }> | null = null;

  const ensureSession = () => {
    if (!inFlight) {
      inFlight = establishSession().catch((error) => {
        inFlight = null;
        throw error;
      });
    }
    return inFlight;
  };

  const authorizedFetch: typeof fetch = async (input, init = {}) => {
    const { token } = await ensureSession();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    return fetchImpl(input, { ...init, headers });
  };

  async function establishSession() {
    const storedToken = storage?.getItem(PLAYER_SESSION_TOKEN_KEY)?.trim() ?? "";
    if (storedToken) {
      const existing = await fetchImpl(`${apiBaseUrl}/api/player-session`, {
        headers: { Authorization: `Bearer ${storedToken}` }
      });
      if (existing.ok) {
        const body = await existing.json() as { session: BrowserPlayerSession };
        if (body.session.walletPubkey === options.wallet.publicKey) {
          return { token: storedToken, session: body.session };
        }
      }
      storage?.removeItem(PLAYER_SESSION_TOKEN_KEY);
    }

    const challengeResponse = await fetchImpl(`${apiBaseUrl}/api/player-session/challenge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletPubkey: options.wallet.publicKey })
    });
    const challenge = await readJsonResponse<{
      challengeId: string;
      walletPubkey: string;
      message: string;
      expiresAt: string;
    }>(challengeResponse, "player_session_challenge_failed");
    if (challenge.walletPubkey !== options.wallet.publicKey) {
      throw new Error("player_session_challenge_wallet_mismatch");
    }
    const signature = await options.wallet.signMessage(new TextEncoder().encode(challenge.message));
    const verifyResponse = await fetchImpl(`${apiBaseUrl}/api/player-session/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        challengeId: challenge.challengeId,
        walletPubkey: options.wallet.publicKey,
        signature: bytesToBase64(signature)
      })
    });
    const verified = await readJsonResponse<{
      token: string;
      session: BrowserPlayerSession;
    }>(verifyResponse, "player_session_verification_failed");
    storage?.setItem(PLAYER_SESSION_TOKEN_KEY, verified.token);
    return verified;
  }

  return {
    ensureSession,
    authorizedFetch,
    clearSession() {
      storage?.removeItem(PLAYER_SESSION_TOKEN_KEY);
      inFlight = null;
    }
  };
}

export function readBrowserPlayerSessionToken() {
  return safeSessionStorage()?.getItem(PLAYER_SESSION_TOKEN_KEY)?.trim() || null;
}

async function readJsonResponse<T>(response: Response, fallbackCode: string): Promise<T> {
  const body = await response.json().catch(() => null) as { error?: unknown; message?: unknown } | null;
  if (!response.ok) {
    const code = typeof body?.error === "string" ? body.error : fallbackCode;
    const message = typeof body?.message === "string" ? body.message : code;
    throw Object.assign(new Error(message), { code, status: response.status });
  }
  return body as T;
}

function bytesToBase64(value: Uint8Array) {
  let binary = "";
  for (const byte of value) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function safeSessionStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
