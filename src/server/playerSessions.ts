import {
  createHash,
  createPublicKey,
  randomBytes,
  verify as verifySignature
} from "node:crypto";
import { Buffer as NodeBuffer } from "node:buffer";

import bs58 from "bs58";

const ED25519_SPKI_PREFIX = NodeBuffer.from("302a300506032b6570032100", "hex");
const DEFAULT_CHALLENGE_TTL_MS = 2 * 60 * 1000;
const DEFAULT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export interface PlayerSessionStoreOptions {
  audience: string;
  now?: () => number;
  randomToken?: () => string;
  challengeTtlMs?: number;
  sessionTtlMs?: number;
}

export interface PlayerSession {
  id: string;
  walletPubkey: string;
  issuedAt: number;
  expiresAt: number;
}

export interface PlayerSessionChallenge {
  challengeId: string;
  walletPubkey: string;
  message: string;
  expiresAt: string;
}

interface StoredChallenge extends PlayerSessionChallenge {
  expiresAtMs: number;
}

export function createPlayerSessionStore(options: PlayerSessionStoreOptions) {
  const now = options.now ?? (() => Date.now());
  const randomToken = options.randomToken ?? (() => randomBytes(32).toString("base64url"));
  const challengeTtlMs = options.challengeTtlMs ?? DEFAULT_CHALLENGE_TTL_MS;
  const sessionTtlMs = options.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;
  const challenges = new Map<string, StoredChallenge>();
  const sessions = new Map<string, PlayerSession>();

  const issueChallenge = (walletPubkey: string): PlayerSessionChallenge => {
    const normalizedWallet = normalizeWalletPubkey(walletPubkey);
    pruneExpired();
    const challengeId = randomToken();
    const expiresAtMs = now() + challengeTtlMs;
    const expiresAt = new Date(expiresAtMs).toISOString();
    const message = [
      "last-ignition:player-session:v1",
      `audience=${options.audience}`,
      `wallet=${normalizedWallet}`,
      `challenge=${challengeId}`,
      `expiresAt=${expiresAt}`
    ].join("\n");
    const challenge = {
      challengeId,
      walletPubkey: normalizedWallet,
      message,
      expiresAt,
      expiresAtMs
    };
    challenges.set(challengeId, challenge);
    return toPublicChallenge(challenge);
  };

  const verifyChallenge = (input: {
    challengeId: string;
    walletPubkey: string;
    signature: string;
  }) => {
    pruneExpired();
    const challengeId = readRequiredString(input.challengeId, "challenge_id_required");
    const challenge = challenges.get(challengeId);
    challenges.delete(challengeId);
    if (!challenge || challenge.expiresAtMs <= now()) {
      throw sessionError(401, "challenge_expired", "Player session challenge expired.");
    }

    const walletPubkey = normalizeWalletPubkey(input.walletPubkey);
    if (walletPubkey !== challenge.walletPubkey) {
      throw sessionError(403, "challenge_wallet_mismatch", "Challenge wallet does not match.");
    }
    const signature = decodeBase64Signature(input.signature);
    const publicKey = createPublicKey({
      key: NodeBuffer.concat([ED25519_SPKI_PREFIX, NodeBuffer.from(bs58.decode(walletPubkey))]),
      format: "der",
      type: "spki"
    });
    const verified = verifySignature(
      null,
      NodeBuffer.from(challenge.message, "utf8"),
      publicKey,
      signature
    );
    if (!verified) {
      throw sessionError(401, "challenge_signature_invalid", "Player session signature is invalid.");
    }

    const token = randomToken();
    const issuedAt = now();
    const session: PlayerSession = {
      id: randomToken(),
      walletPubkey,
      issuedAt,
      expiresAt: issuedAt + sessionTtlMs
    };
    sessions.set(hashToken(token), session);
    return {
      token,
      session: toPublicSession(session)
    };
  };

  const getSession = (token: string | null | undefined) => {
    pruneExpired();
    const normalizedToken = typeof token === "string" ? token.trim() : "";
    if (!normalizedToken) {
      throw sessionError(401, "player_session_required", "Player session is required.");
    }
    const session = sessions.get(hashToken(normalizedToken));
    if (!session || session.expiresAt <= now()) {
      throw sessionError(401, "player_session_invalid", "Player session is invalid or expired.");
    }
    return toPublicSession(session);
  };

  const getRequestSession = (request: Request) => {
    const authorization = request.headers.get("authorization") ?? "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    return getSession(match?.[1]);
  };

  function pruneExpired() {
    const current = now();
    for (const [challengeId, challenge] of challenges) {
      if (challenge.expiresAtMs <= current) {
        challenges.delete(challengeId);
      }
    }
    for (const [tokenHash, session] of sessions) {
      if (session.expiresAt <= current) {
        sessions.delete(tokenHash);
      }
    }
  }

  return {
    issueChallenge,
    verifyChallenge,
    getSession,
    getRequestSession
  };
}

function normalizeWalletPubkey(value: unknown) {
  const walletPubkey = readRequiredString(value, "wallet_pubkey_required");
  let decoded: Uint8Array;
  try {
    decoded = bs58.decode(walletPubkey);
  } catch {
    throw sessionError(400, "wallet_pubkey_invalid", "Wallet public key must be base58 Ed25519.");
  }
  if (decoded.length !== 32 || bs58.encode(decoded) !== walletPubkey) {
    throw sessionError(400, "wallet_pubkey_invalid", "Wallet public key must be base58 Ed25519.");
  }
  return walletPubkey;
}

function decodeBase64Signature(value: unknown) {
  const signatureText = readRequiredString(value, "challenge_signature_required");
  const signature = NodeBuffer.from(signatureText, "base64");
  if (signature.length !== 64 || signature.toString("base64") !== signatureText) {
    throw sessionError(400, "challenge_signature_invalid", "Signature must be canonical base64 Ed25519.");
  }
  return signature;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function readRequiredString(value: unknown, code: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw sessionError(400, code, code.replace(/_/g, " "));
  }
  return value.trim();
}

function toPublicChallenge(challenge: StoredChallenge): PlayerSessionChallenge {
  return {
    challengeId: challenge.challengeId,
    walletPubkey: challenge.walletPubkey,
    message: challenge.message,
    expiresAt: challenge.expiresAt
  };
}

function toPublicSession(session: PlayerSession): PlayerSession {
  return { ...session };
}

function sessionError(status: number, code: string, message: string) {
  const error = new Error(message) as Error & { status: number; code: string };
  error.status = status;
  error.code = code;
  return error;
}
