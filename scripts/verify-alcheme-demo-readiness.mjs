import { randomUUID } from "node:crypto";

import {
  assertCanonicalDemoPrivateApiBaseUrl,
  buildKnowledgeContextSmokeRequest,
  buildServerKeyProof,
  computeBodyDigest,
  createDeploymentSigner,
  normalizePublicApiBaseUrl,
} from "./alcheme-demo-lib.mjs";

process.on("unhandledRejection", (error) => {
  fail("readiness_unhandled_error", safeErrorDetail(error));
});
process.on("uncaughtException", (error) => {
  fail("readiness_unhandled_error", safeErrorDetail(error));
});

const commandArgs = process.argv.slice(2);
const shouldAttest = commandArgs.includes("--attest");
const skipGameHealth = commandArgs.includes("--skip-game-health");
const env = process.env;
const signer = createDeploymentSigner(env);
const privateApiBaseUrl = assertCanonicalDemoPrivateApiBaseUrl(
  requiredEnv("ALCHEME_API_BASE_URL"),
);
const publicApiBaseUrl = normalizePublicApiBaseUrl(
  requiredEnv("ALCHEME_PUBLIC_API_BASE_URL"),
);
const publicOrigin = normalizePublicOrigin(requiredEnv("GAME_PUBLIC_ORIGIN"));
const appId = String(env.ALCHEME_EXTERNAL_APP_ID || "last-ignition")
  .trim()
  .toLowerCase();
const roomType = String(env.ALCHEME_ROOM_TYPE || "party").trim().toLowerCase();
const circleId = readPositiveInteger(
  env.ALCHEME_PRIMARY_CIRCLE_ID,
  "ALCHEME_PRIMARY_CIRCLE_ID",
);

let integrationStatus = await fetchIntegrationStatus();
assertRegisteredFingerprint(integrationStatus);
if (!integrationStatus.runtime.serverKeyVerification.verified && shouldAttest) {
  await attestCurrentServerKey();
  integrationStatus = await fetchIntegrationStatus();
  assertRegisteredFingerprint(integrationStatus);
}
assertIntegrationReady(integrationStatus);

const smokeNonce = randomUUID();
const roomKey = `external:${appId}:${roomType}:release-smoke-${smokeNonce}`;
const smokeRequest = await buildKnowledgeContextSmokeRequest({
  appId,
  roomKey,
  circleId,
  signer,
  serverKeyVersion: env.ALCHEME_SERVER_KEY_VERSION?.trim() || undefined,
  expiresAt: new Date(Date.now() + 2 * 60_000).toISOString(),
  nonce: smokeNonce,
});
const response = await fetch(
  `${privateApiBaseUrl}/external-apps/${encodeURIComponent(appId)}/knowledge-context`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: publicOrigin,
    },
    body: JSON.stringify(smokeRequest),
  },
);
const contentType = response.headers.get("content-type") || "";
const nodeRole = response.headers.get("x-alcheme-node-role");
const responseBody = contentType.includes("application/json")
  ? await response.json().catch(() => null)
  : await response.text().catch(() => "");
if (!response.ok) {
  fail(
    "knowledge_context_smoke_failed",
    `${response.status}:${extractErrorCode(responseBody)}`,
  );
}
if (!contentType.includes("application/json")) {
  fail("knowledge_context_non_json_response", contentType || "missing");
}
if (nodeRole !== "PRIVATE_SIDECAR") {
  fail("knowledge_context_wrong_node_role", nodeRole || "missing");
}
if (
  responseBody?.ok !== true ||
  responseBody?.appId !== appId ||
  Number(responseBody?.circleId) !== circleId
) {
  fail("knowledge_context_readback_mismatch", JSON.stringify(responseBody));
}

const gameHealth = skipGameHealth
  ? { status: null, body: null, skipped: true }
  : await fetch(`${publicOrigin}/api/health`)
      .then(async (healthResponse) => ({
        status: healthResponse.status,
        body: await healthResponse.json().catch(() => null),
        skipped: false,
      }))
      .catch((error) => ({
        status: 0,
        body: { error: safeErrorDetail(error) },
        skipped: false,
      }));
if (!gameHealth.skipped && (gameHealth.status !== 200 || gameHealth.body?.ok !== true)) {
  fail("game_health_readback_failed", JSON.stringify(gameHealth));
}

console.log(JSON.stringify({
  ok: true,
  check: "last_ignition_alcheme_demo_readiness_v1",
  appId,
  circleId,
  serverKeyFingerprint: signer.fingerprint,
  serverKeyVerifiedAt:
    integrationStatus.runtime.serverKeyVerification.verifiedAt,
  integrationNextAction: integrationStatus.nextAction,
  privateApiBaseUrl,
  nodeRole,
  knowledgeContext: {
    ok: true,
    emptyReason: responseBody.emptyReason ?? null,
    itemCount: Array.isArray(responseBody.items) ? responseBody.items.length : 0,
    requestDigest: computeBodyDigest(smokeRequest),
  },
  gameHealth: gameHealth.skipped
    ? { ok: null, skipped: true }
    : { ok: true, status: gameHealth.status, skipped: false },
  checkedAt: new Date().toISOString(),
}));

async function fetchIntegrationStatus() {
  const response = await fetch(
    `${publicApiBaseUrl}/external-apps/${encodeURIComponent(appId)}/integration-status`,
    { headers: { Accept: "application/json" } },
  );
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    fail(
      "integration_status_request_failed",
      `${response.status}:${extractErrorCode(body)}`,
    );
  }
  if (!body?.runtime?.serverKeyVerification) {
    fail("integration_status_server_key_verification_missing", "deploy Query API first");
  }
  return body;
}

function assertRegisteredFingerprint(status) {
  const registeredFingerprint =
    status.runtime.serverKeyVerification.fingerprint;
  if (registeredFingerprint !== signer.fingerprint) {
    fail(
      "registered_server_key_fingerprint_mismatch",
      `expected=${signer.fingerprint} actual=${registeredFingerprint || "missing"}`,
    );
  }
}

function assertIntegrationReady(status) {
  const verification = status.runtime.serverKeyVerification;
  if (!verification.verified) {
    fail("registered_server_key_unverified", "run npm run alcheme:attest");
  }
  if (Number(status.circleBinding?.primaryCircleId) !== circleId) {
    fail(
      "primary_circle_binding_mismatch",
      `expected=${circleId} actual=${status.circleBinding?.primaryCircleId ?? "missing"}`,
    );
  }
  const blocking = Array.isArray(status.errors)
    ? status.errors.filter((error) => error?.severity === "blocking")
    : [];
  if (blocking.length > 0) {
    fail(
      "integration_status_blocking_errors",
      blocking.map((error) => error.code).join(","),
    );
  }
}

async function attestCurrentServerKey() {
  const proof = await buildServerKeyProof({
    appId,
    signer,
    expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    nonce: randomUUID(),
  });
  const response = await fetch(
    `${privateApiBaseUrl}/external-apps/${encodeURIComponent(appId)}/server-key-verification`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: publicOrigin,
      },
      body: JSON.stringify({ serverKeyProof: proof }),
    },
  );
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.verification?.verified !== true) {
    fail(
      "server_key_attestation_failed",
      `${response.status}:${extractErrorCode(body)}`,
    );
  }
}

function requiredEnv(name) {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function readPositiveInteger(value, name) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return number;
}

function normalizePublicOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" && url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error("GAME_PUBLIC_ORIGIN must use HTTPS outside localhost");
  }
  if (url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
    throw new Error("GAME_PUBLIC_ORIGIN must contain only scheme, host, and optional port");
  }
  return url.origin;
}

function extractErrorCode(body) {
  if (body && typeof body === "object") {
    return String(body.error || body.message || "unknown_error");
  }
  return String(body || "unknown_error").slice(0, 160);
}

function fail(code, detail) {
  console.error(JSON.stringify({
    ok: false,
    check: "last_ignition_alcheme_demo_readiness_v1",
    error: code,
    detail,
    checkedAt: new Date().toISOString(),
  }));
  process.exit(1);
}

function safeErrorDetail(error) {
  return error instanceof Error
    ? error.message.slice(0, 240)
    : String(error || "unknown_error").slice(0, 240);
}
