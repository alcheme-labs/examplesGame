import {
  createPublicKey,
  generateKeyPairSync,
  verify as verifySignature,
} from "node:crypto";
import { Buffer } from "node:buffer";
import { expect, test } from "vitest";

import bs58 from "bs58";

import {
  assertCanonicalDemoPrivateApiBaseUrl,
  buildKnowledgeContextSmokeRequest,
  buildRegistrationProof,
  createDeploymentSigner,
} from "./alcheme-demo-lib.mjs";

function makeSigner() {
  const { privateKey } = generateKeyPairSync("ed25519");
  return createDeploymentSigner({
    ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64: privateKey
      .export({ format: "der", type: "pkcs8" })
      .toString("base64"),
  });
}

function verify(publicKey, payload, signature) {
  const rawPublicKey = Buffer.from(bs58.decode(publicKey));
  const spki = Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"),
    rawPublicKey,
  ]);
  return verifySignature(
    null,
    Buffer.from(payload),
    createPublicKey({ key: spki, format: "der", type: "spki" }),
    Buffer.from(signature, "base64"),
  );
}

test("registration proof is signed by the exact manifest server key", async () => {
  const signer = makeSigner();
  const manifest = {
    version: "1",
    appId: "last-ignition",
    name: "Last Ignition",
    homeUrl: "https://game-demo.alcheme.site/",
    ownerWallet: "solana:devnet:11111111111111111111111111111111",
    serverPublicKey: signer.publicKey,
    allowedOrigins: ["https://game-demo.alcheme.site"],
    capabilities: ["communication.rooms"],
  };
  const proof = await buildRegistrationProof({
    manifest,
    signer,
    expiresAt: "2030-01-01T00:10:00.000Z",
    nonce: "proof-nonce",
  });

  expect(proof.fingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(
    verify(
      signer.publicKey,
      proof.serverKeyProof.payload,
      proof.serverKeyProof.signature,
    ),
  ).toBe(true);
  const payload = JSON.parse(
    Buffer.from(proof.serverKeyProof.payload, "base64url").toString("utf8"),
  );
  expect(payload.appId).toBe("last-ignition");
  expect(payload.manifestHash).toBe(proof.manifestHash);

  await expect(
    buildRegistrationProof({
      manifest: { ...manifest, serverPublicKey: makeSigner().publicKey },
      signer,
      expiresAt: "2030-01-01T00:10:00.000Z",
      nonce: "proof-nonce",
    }),
  ).rejects.toThrow(/does not match the deployed private key/);
});

test("knowledge smoke claim uses the deployed signer and exact app scope", async () => {
  const signer = makeSigner();
  const request = await buildKnowledgeContextSmokeRequest({
    appId: "last-ignition",
    roomKey: "external:last-ignition:party:release-smoke",
    circleId: 247,
    signer,
    expiresAt: "2030-01-01T00:02:00.000Z",
    nonce: "smoke-nonce",
  });
  expect(
    verify(
      signer.publicKey,
      request.knowledgeContextClaim.payload,
      request.knowledgeContextClaim.signature,
    ),
  ).toBe(true);
  const payload = JSON.parse(
    Buffer.from(
      request.knowledgeContextClaim.payload,
      "base64url",
    ).toString("utf8"),
  );
  expect(payload.externalAppId).toBe("last-ignition");
  expect(payload.circleId).toBe(247);
  expect(payload.purpose).toBe("release_readiness");
});

test("Demo readiness accepts only the canonical loopback sidecar ingress", () => {
  expect(
    assertCanonicalDemoPrivateApiBaseUrl(
      "http://127.0.0.1:4320/api/v1",
    ),
  ).toBe("http://127.0.0.1:4320/api/v1");
  for (const invalid of [
    "http://172.18.0.5:4200/api/v1",
    "http://0.0.0.0:4320/api/v1",
    "http://127.0.0.1:4200/api/v1",
    "https://demo.alcheme.site/sidecar/api/v1",
  ]) {
    expect(() => assertCanonicalDemoPrivateApiBaseUrl(invalid)).toThrow(
      /must be http:\/\/127\.0\.0\.1:4320\/api\/v1/,
    );
  }
});
