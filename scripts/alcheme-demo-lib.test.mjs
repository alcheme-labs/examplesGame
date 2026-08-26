import {
  createPublicKey,
  generateKeyPairSync,
  verify as verifySignature,
} from "node:crypto";
import { Buffer } from "node:buffer";
import { expect, test } from "vitest";

import bs58 from "bs58";

import {
  assessExternalAppIntegrationStatus,
  assertCanonicalDemoPrivateApiBaseUrl,
  buildKnowledgeContextSmokeRequest,
  buildRegistrationProof,
  createDeploymentSigner,
} from "./alcheme-demo-lib.mjs";

const expectedFingerprint = `sha256:${"a".repeat(64)}`;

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

test("Demo readiness accepts the live legacy status only behind a signed smoke", () => {
  const assessment = assessExternalAppIntegrationStatus({
    status: {
      circleBinding: { primaryCircleId: 247 },
      runtime: {
        capabilities: {},
        appCapabilitySummary: {},
        serverKeyLifecycle: { mode: "legacy" },
      },
      errors: [],
    },
    expectedCircleId: 247,
    expectedFingerprint,
  });

  expect(assessment).toEqual({
    ok: true,
    verificationSource: "signed_knowledge_context_smoke",
    verifiedAt: null,
  });
});

test("Demo readiness keeps modern fingerprint and verification failures closed", () => {
  const status = {
    circleBinding: { primaryCircleId: 247 },
    runtime: {
      serverKeyVerification: {
        verified: true,
        verifiedAt: "2026-08-26T00:00:00.000Z",
        fingerprint: expectedFingerprint,
      },
    },
    errors: [],
  };

  expect(assessExternalAppIntegrationStatus({
    status,
    expectedCircleId: 247,
    expectedFingerprint,
  })).toEqual({
    ok: true,
    verificationSource: "integration_status",
    verifiedAt: "2026-08-26T00:00:00.000Z",
  });

  expect(assessExternalAppIntegrationStatus({
    status: {
      ...status,
      runtime: {
        serverKeyVerification: {
          ...status.runtime.serverKeyVerification,
          fingerprint: `sha256:${"b".repeat(64)}`,
        },
      },
    },
    expectedCircleId: 247,
    expectedFingerprint,
  })).toMatchObject({
    ok: false,
    error: "registered_server_key_fingerprint_mismatch",
  });

  expect(assessExternalAppIntegrationStatus({
    status: {
      ...status,
      runtime: {
        serverKeyVerification: {
          ...status.runtime.serverKeyVerification,
          verified: false,
          verifiedAt: null,
        },
      },
    },
    expectedCircleId: 247,
    expectedFingerprint,
  })).toMatchObject({
    ok: false,
    error: "registered_server_key_unverified",
  });
});

test("legacy compatibility still rejects Circle and blocking errors", () => {
  const baseStatus = {
    circleBinding: { primaryCircleId: 247 },
    runtime: { serverKeyLifecycle: { mode: "legacy" } },
    errors: [],
  };

  expect(assessExternalAppIntegrationStatus({
    status: {
      ...baseStatus,
      circleBinding: { primaryCircleId: 999 },
    },
    expectedCircleId: 247,
    expectedFingerprint,
  })).toMatchObject({
    ok: false,
    error: "primary_circle_binding_mismatch",
  });

  expect(assessExternalAppIntegrationStatus({
    status: {
      ...baseStatus,
      errors: [{ code: "private_sidecar_required", severity: "blocking" }],
    },
    expectedCircleId: 247,
    expectedFingerprint,
  })).toMatchObject({
    ok: false,
    error: "integration_status_blocking_errors",
  });
});
