import {
  createPrivateKey,
  createHash,
  sign as signMessage,
} from "node:crypto";
import { Buffer } from "node:buffer";

import bs58 from "bs58";
import {
  buildKnowledgeContextClaimPayload,
  computeExternalAppServerKeyHash,
  computeSandboxExternalAppManifestHash,
  encodeExternalAppServerPayload,
  encodeKnowledgeContextClaimPayload,
} from "@alcheme/sdk/server";

export const SERVER_KEY_PROOF_VERSION = "external_app_server_key_proof.v1";
export const SERVER_KEY_PROOF_AUDIENCE =
  "alcheme:external-app-server-key-possession";

export function createDeploymentSigner(env = process.env) {
  const encodedPrivateKey = env.ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64?.trim();
  if (!encodedPrivateKey) {
    throw new Error("ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64 is required");
  }
  let privateKey;
  try {
    privateKey = createPrivateKey({
      key: Buffer.from(encodedPrivateKey, "base64"),
      format: "der",
      type: "pkcs8",
    });
  } catch {
    throw new Error("ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64 is invalid");
  }
  if (privateKey.asymmetricKeyType !== "ed25519") {
    throw new Error("ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64 must be Ed25519");
  }
  const publicJwk = privateKey.export({ format: "jwk" });
  if (typeof publicJwk.x !== "string") {
    throw new Error("unable to derive Alcheme server public key");
  }
  const publicKey = bs58.encode(Buffer.from(publicJwk.x, "base64url"));
  return {
    publicKey,
    fingerprint: `sha256:${computeExternalAppServerKeyHash(publicKey)}`,
    async sign(payload) {
      return signMessage(
        null,
        Buffer.from(payload, "utf8"),
        privateKey,
      ).toString("base64");
    },
  };
}

export async function buildServerKeyProof(input) {
  const payload = encodeExternalAppServerPayload({
    proofVersion: SERVER_KEY_PROOF_VERSION,
    appId: normalizeAppId(input.appId),
    ...(input.manifestHash ? { manifestHash: input.manifestHash } : {}),
    serverPublicKeyHash: computeExternalAppServerKeyHash(
      input.signer.publicKey,
    ),
    audience: SERVER_KEY_PROOF_AUDIENCE,
    expiresAt: input.expiresAt,
    nonce: input.nonce,
  });
  return { payload, signature: await input.signer.sign(payload) };
}

export async function buildRegistrationProof(input) {
  const manifestHash = computeSandboxExternalAppManifestHash(input.manifest);
  if (input.manifest.serverPublicKey !== input.signer.publicKey) {
    throw new Error(
      "manifest serverPublicKey does not match the deployed private key",
    );
  }
  return {
    serverPublicKey: input.signer.publicKey,
    fingerprint: input.signer.fingerprint,
    manifestHash,
    serverKeyProof: await buildServerKeyProof({
      appId: input.manifest.appId,
      manifestHash,
      signer: input.signer,
      expiresAt: input.expiresAt,
      nonce: input.nonce,
    }),
  };
}

export async function buildKnowledgeContextSmokeRequest(input) {
  const claimPayload = buildKnowledgeContextClaimPayload({
    externalAppId: input.appId,
    roomKey: input.roomKey,
    circleId: input.circleId,
    requestedCapability: "knowledge_context",
    purpose: "release_readiness",
    expiresAt: input.expiresAt,
    nonce: input.nonce,
    serverKeyVersion: input.serverKeyVersion,
  });
  const payload = encodeKnowledgeContextClaimPayload(claimPayload);
  return {
    roomKey: input.roomKey,
    primaryCircleId: input.circleId,
    requestedCapability: "knowledge_context",
    purpose: "release_readiness",
    knowledgeContextClaim: {
      payload,
      signature: await input.signer.sign(payload),
    },
  };
}

export function assertCanonicalDemoPrivateApiBaseUrl(value) {
  const url = new URL(value);
  if (
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    url.port !== "4320" ||
    url.pathname.replace(/\/+$/, "") !== "/api/v1" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "ALCHEME_API_BASE_URL must be http://127.0.0.1:4320/api/v1 for the Demo release",
    );
  }
  return url.toString().replace(/\/+$/, "");
}

export function normalizePublicApiBaseUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" && !isLoopback(url.hostname)) {
    throw new Error("ALCHEME_PUBLIC_API_BASE_URL must use HTTPS outside localhost");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("ALCHEME_PUBLIC_API_BASE_URL contains forbidden URL components");
  }
  return url.toString().replace(/\/+$/, "");
}

export function computeBodyDigest(body) {
  return createHash("sha256").update(JSON.stringify(body)).digest("hex");
}

export function assessExternalAppIntegrationStatus({
  status,
  expectedCircleId,
  expectedFingerprint,
}) {
  const verification = status?.runtime?.serverKeyVerification ?? null;
  if (verification) {
    const registeredFingerprint = verification.fingerprint;
    if (registeredFingerprint !== expectedFingerprint) {
      return {
        ok: false,
        error: "registered_server_key_fingerprint_mismatch",
        detail: `expected=${expectedFingerprint} actual=${registeredFingerprint || "missing"}`,
      };
    }
    if (!verification.verified) {
      return {
        ok: false,
        error: "registered_server_key_unverified",
        detail: "run npm run alcheme:attest",
      };
    }
  }

  if (Number(status?.circleBinding?.primaryCircleId) !== expectedCircleId) {
    return {
      ok: false,
      error: "primary_circle_binding_mismatch",
      detail: `expected=${expectedCircleId} actual=${status?.circleBinding?.primaryCircleId ?? "missing"}`,
    };
  }
  const blocking = Array.isArray(status?.errors)
    ? status.errors.filter((error) => error?.severity === "blocking")
    : [];
  if (blocking.length > 0) {
    return {
      ok: false,
      error: "integration_status_blocking_errors",
      detail: blocking.map((error) => error.code).join(","),
    };
  }

  return {
    ok: true,
    verificationSource: verification
      ? "integration_status"
      : "signed_knowledge_context_smoke",
    verifiedAt: verification?.verifiedAt ?? null,
  };
}

function normalizeAppId(value) {
  const appId = String(value || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(appId)) {
    throw new Error("invalid Alcheme external app id");
  }
  return appId;
}

function isLoopback(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}
