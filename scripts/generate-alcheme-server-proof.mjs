import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import {
  buildRegistrationProof,
  buildServerKeyProof,
  createDeploymentSigner,
} from "./alcheme-demo-lib.mjs";

const args = process.argv.slice(2);
const manifestPath = readOption("--manifest");
const shouldAttest = args.includes("--attest");
const signer = createDeploymentSigner();
const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
const nonce = randomUUID();

if (manifestPath && shouldAttest) {
  fail("choose either --manifest or --attest");
}

if (manifestPath) {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  console.log(JSON.stringify(await buildRegistrationProof({
    manifest,
    signer,
    expiresAt,
    nonce,
  }), null, 2));
  process.exit(0);
}

const appId = String(process.env.ALCHEME_EXTERNAL_APP_ID || "last-ignition")
  .trim()
  .toLowerCase();
const serverKeyProof = await buildServerKeyProof({
  appId,
  signer,
  expiresAt,
  nonce,
});

if (!shouldAttest) {
  console.log(JSON.stringify({
    serverPublicKey: signer.publicKey,
    fingerprint: signer.fingerprint,
    serverKeyProof,
  }, null, 2));
  process.exit(0);
}

const apiBaseUrl = String(
  process.env.ALCHEME_API_BASE_URL || "",
).replace(/\/+$/, "");
if (!apiBaseUrl) fail("ALCHEME_API_BASE_URL is required for --attest");
const response = await fetch(
  `${apiBaseUrl}/external-apps/${encodeURIComponent(appId)}/server-key-verification`,
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverKeyProof }),
  },
);
const body = await response.json().catch(() => null);
if (!response.ok) {
  fail(`server-key attestation failed (${response.status}): ${JSON.stringify(body)}`);
}
console.log(JSON.stringify(body, null, 2));

function readOption(name) {
  const index = args.indexOf(name);
  if (index < 0) return null;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) fail(`${name} requires a value`);
  return value;
}

function fail(message) {
  console.error(`alcheme_server_proof_failed: ${message}`);
  process.exit(1);
}
