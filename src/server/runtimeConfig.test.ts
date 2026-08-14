import { describe, expect, it } from "vitest";

import { createGameRuntimeConfig } from "./runtimeConfig";

function baseEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "test",
    HOST: "127.0.0.1",
    PORT: "4173",
    GAME_PUBLIC_ORIGIN: "http://127.0.0.1:4173",
    GAME_ALLOW_EPHEMERAL_SIGNER: "true",
    ALCHEME_API_BASE_URL: "http://127.0.0.1:4000/api/v1",
    ALCHEME_PUBLIC_API_BASE_URL: "http://127.0.0.1:4000/api/v1",
    ALCHEME_PRIMARY_CIRCLE_ID: "130"
  };
}

describe("game runtime configuration", () => {
  it("allows an explicit ephemeral signer only outside production", () => {
    const runtime = createGameRuntimeConfig(baseEnv());

    expect(runtime.ephemeralSigner).toBe(true);
    expect(runtime.serverPublicKey).toMatch(/^[1-9A-HJ-NP-Za-km-z]+$/);
    expect(runtime.publicConfig.alcheme).toMatchObject({
      externalAppId: "last-ignition",
      roomType: "party",
      primaryCircleId: 130
    });
  });

  it("refuses ephemeral production signing and insecure public origins", () => {
    expect(() => createGameRuntimeConfig({ ...baseEnv(), NODE_ENV: "production" }))
      .toThrow("ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64 is required");
    expect(() => createGameRuntimeConfig({ ...baseEnv(), GAME_PUBLIC_ORIGIN: "http://game.example" }))
      .toThrow("GAME_PUBLIC_ORIGIN must use HTTPS");
  });

  it("requires a concrete Circle and Alcheme API endpoint", () => {
    expect(() => createGameRuntimeConfig({ ...baseEnv(), ALCHEME_PRIMARY_CIRCLE_ID: "" }))
      .toThrow("ALCHEME_PRIMARY_CIRCLE_ID must be a positive integer");
    expect(() => createGameRuntimeConfig({ ...baseEnv(), ALCHEME_API_BASE_URL: "" }))
      .toThrow("ALCHEME_API_BASE_URL is required");
  });
});
