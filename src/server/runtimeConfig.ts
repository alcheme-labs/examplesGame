import {
  createPrivateKey,
  generateKeyPairSync,
  sign as signMessage,
  type KeyObject
} from "node:crypto";
import { Buffer as NodeBuffer } from "node:buffer";

import bs58 from "bs58";

import { createAlchemeCommunityGateway } from "./alchemeCommunityGateway";
import { createGameApiServer, type GamePublicConfig } from "./appServer";
import { createGameRealtimeGateway } from "./gameRealtimeGateway";
import { createPlayerSessionStore } from "./playerSessions";
import { createThinAppServer } from "./thinAppServer";

export interface GameRuntimeConfig {
  host: string;
  port: number;
  publicOrigin: string;
  publicConfig: GamePublicConfig;
  serverPublicKey: string;
  ephemeralSigner: boolean;
  apiServer: ReturnType<typeof createGameApiServer>;
  realtimeGateway: ReturnType<typeof createGameRealtimeGateway>;
}

export function createGameRuntimeConfig(env: NodeJS.ProcessEnv = process.env): GameRuntimeConfig {
  const host = env.HOST?.trim() || "127.0.0.1";
  const port = readPort(env.PORT, 4173);
  const publicOrigin = normalizeOrigin(env.GAME_PUBLIC_ORIGIN || `http://${host}:${port}`);
  const externalAppId = env.ALCHEME_EXTERNAL_APP_ID?.trim() || "last-ignition";
  const roomType = env.ALCHEME_ROOM_TYPE?.trim().toLowerCase() || "party";
  const primaryCircleId = readPositiveInteger(env.ALCHEME_PRIMARY_CIRCLE_ID, "ALCHEME_PRIMARY_CIRCLE_ID");
  const apiBaseUrl = normalizeApiBaseUrl(env.ALCHEME_API_BASE_URL, "ALCHEME_API_BASE_URL");
  const publicApiBaseUrl = normalizeApiBaseUrl(
    env.ALCHEME_PUBLIC_API_BASE_URL || env.ALCHEME_API_BASE_URL,
    "ALCHEME_PUBLIC_API_BASE_URL"
  );
  const signer = createServerSigner(env);

  const playerSessions = createPlayerSessionStore({ audience: publicOrigin });
  const thinServer = createThinAppServer({
    externalAppId,
    roomType,
    signer: signer.sign,
    serverKeyVersion: env.ALCHEME_SERVER_KEY_VERSION?.trim() || undefined,
    allowedCircleIds: [primaryCircleId],
    authorizeRequest: (request) => playerSessions.getRequestSession(request)
  });
  const communityGateway = createAlchemeCommunityGateway({
    apiBaseUrl,
    publicOrigin,
    externalAppId,
    roomType,
    primaryCircleId,
    thinServer
  });
  const realtimeGateway = createGameRealtimeGateway({
    publicOrigin,
    onHostDisconnected: ({ roomId, walletPubkey }) => {
      thinServer.closeRoomForHost(roomId, walletPubkey);
    }
  });
  const publicConfig: GamePublicConfig = {
    alcheme: {
      enabled: true,
      externalAppId,
      roomType,
      primaryCircleId,
      publicApiBaseUrl,
      appRoomClaimEndpoint: "/api/alcheme-room-claim"
    }
  };

  return {
    host,
    port,
    publicOrigin,
    publicConfig,
    serverPublicKey: signer.publicKey,
    ephemeralSigner: signer.ephemeral,
    realtimeGateway,
    apiServer: createGameApiServer({
      publicOrigin,
      publicConfig,
      playerSessions,
      thinServer,
      realtimeGateway,
      communityGateway
    })
  };
}

function createServerSigner(env: NodeJS.ProcessEnv) {
  const encodedPrivateKey = env.ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64?.trim();
  let privateKey: KeyObject;
  let ephemeral = false;
  if (encodedPrivateKey) {
    let keyBytes: Uint8Array;
    try {
      keyBytes = NodeBuffer.from(encodedPrivateKey, "base64");
      privateKey = createPrivateKey({ key: keyBytes, format: "der", type: "pkcs8" });
    } catch {
      throw new Error("ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64 must contain a valid Ed25519 PKCS8 key.");
    }
    if (privateKey.asymmetricKeyType !== "ed25519") {
      throw new Error("ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64 must be an Ed25519 key.");
    }
  } else if (env.GAME_ALLOW_EPHEMERAL_SIGNER === "true" && env.NODE_ENV !== "production") {
    privateKey = generateKeyPairSync("ed25519").privateKey;
    ephemeral = true;
  } else {
    throw new Error("ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64 is required; ephemeral signing is local-only.");
  }

  const publicJwk = privateKey.export({ format: "jwk" });
  if (typeof publicJwk.x !== "string") {
    throw new Error("Unable to derive the Ed25519 server public key.");
  }
  const publicKey = bs58.encode(NodeBuffer.from(publicJwk.x, "base64url"));
  return {
    publicKey,
    ephemeral,
    async sign(payload: string) {
      return signMessage(null, NodeBuffer.from(payload, "utf8"), privateKey).toString("base64");
    }
  };
}

function readPort(value: string | undefined, fallback: number) {
  if (!value) return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  return port;
}

function readPositiveInteger(value: string | undefined, name: string) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return parsed;
}

function normalizeOrigin(value: string) {
  const url = new URL(value);
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error("GAME_PUBLIC_ORIGIN must contain only scheme, host, and optional port.");
  }
  if (url.protocol !== "https:" && !isLoopback(url.hostname)) {
    throw new Error("GAME_PUBLIC_ORIGIN must use HTTPS outside localhost.");
  }
  return url.origin;
}

function normalizeApiBaseUrl(value: string | undefined, name: string) {
  if (!value?.trim()) {
    throw new Error(`${name} is required.`);
  }
  const url = new URL(value);
  if (url.protocol !== "https:" && !isLoopback(url.hostname)) {
    throw new Error(`${name} must use HTTPS outside localhost.`);
  }
  return url.toString().replace(/\/+$/, "");
}

function isLoopback(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}
