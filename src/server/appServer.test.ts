import { generateKeyPairSync, sign } from "node:crypto";
import { Buffer as NodeBuffer } from "node:buffer";

import bs58 from "bs58";
import { describe, expect, it, vi } from "vitest";

import { createGameApiServer } from "./appServer";
import { createPlayerSessionStore } from "./playerSessions";
import { createThinAppServer } from "./thinAppServer";

function createWallet() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  return {
    privateKey,
    publicKey: bs58.encode(spki.subarray(spki.length - 32))
  };
}

function createHarness() {
  let tokenIndex = 0;
  const playerSessions = createPlayerSessionStore({
    audience: "https://game.test",
    now: () => 1_000_000,
    randomToken: () => `token-${++tokenIndex}`
  });
  const thinServer = createThinAppServer({
    externalAppId: "last-ignition",
    roomType: "party",
    allowedCircleIds: [130],
    signer: async (payload) => `sig:${payload.slice(0, 8)}`,
    authorizeRequest: (request) => playerSessions.getRequestSession(request)
  });
  const communityGateway = {
    submitRunExperience: vi.fn(async (input) => ({
      ok: true as const,
      sourceMaterialId: 41,
      lifecycleStatus: "submitted",
      circleId: 130,
      originRef: `experience:${input.walletPubkey}`,
      deduplicated: false
    })),
    submitCommunityPost: vi.fn(async (input) => ({
      ok: true as const,
      sourceMaterialId: 42,
      lifecycleStatus: "submitted",
      circleId: 130,
      originRef: `post:${input.walletPubkey}`,
      deduplicated: false
    })),
    submitMessageSourceMaterials: vi.fn(async (input: { roomId: string; envelopeIds: string[] }) => ({
      ok: true as const,
      roomId: input.roomId,
      circleId: 130,
      results: input.envelopeIds.map((envelopeId, index) => ({
        ok: true as const,
        envelopeId,
        sourceMaterialId: 90 + index,
        lifecycleStatus: "submitted",
        circleId: 130,
        originRef: envelopeId,
        deduplicated: false
      })),
      failure: null
    })),
    fetchAcceptedKnowledge: vi.fn(async () => ({
      ok: true,
      circleId: 130,
      emptyReason: null,
      cacheTtlSec: 60,
      disclaimer: { notEndorsement: true, operatorResponsible: true },
      items: []
    }))
  };
  const realtimeGateway = {
    issueTicket: vi.fn((input) => ({
      ticket: "t".repeat(24),
      roomId: input.roomId,
      peerId: input.member.role === "host" ? "host" : "player-test",
      role: input.member.role === "host" ? "host" : "player",
      expiresAt: "2026-08-27T00:00:00.000Z",
      path: "/api/rooms/realtime",
      protocol: "last-ignition-coop-v2"
    }))
  };
  const server = createGameApiServer({
    publicOrigin: "https://game.test",
    publicConfig: {
      alcheme: {
        enabled: true,
        externalAppId: "last-ignition",
        roomType: "party",
        primaryCircleId: 130,
        publicApiBaseUrl: "https://demo.alcheme.test/api/v1",
        appRoomClaimEndpoint: "/api/alcheme-room-claim"
      }
    },
    playerSessions,
    thinServer,
    realtimeGateway,
    communityGateway
  });
  return { server, communityGateway, realtimeGateway };
}

async function requestJson(
  server: ReturnType<typeof createGameApiServer>,
  path: string,
  options: { method?: string; token?: string; body?: unknown; origin?: string } = {}
) {
  const headers = new Headers();
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.token) headers.set("Authorization", `Bearer ${options.token}`);
  if (options.origin) headers.set("Origin", options.origin);
  const response = await server.handleRequest(new Request(`https://game.test${path}`, {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  }));
  if (!response) throw new Error("expected_api_response");
  return { response, body: await response.json() as any };
}

async function establishSession(server: ReturnType<typeof createGameApiServer>, wallet: ReturnType<typeof createWallet>) {
  const challenge = await requestJson(server, "/api/player-session/challenge", {
    body: { walletPubkey: wallet.publicKey }
  });
  const signature = sign(null, NodeBuffer.from(challenge.body.message), wallet.privateKey).toString("base64");
  const verified = await requestJson(server, "/api/player-session/verify", {
    body: {
      challengeId: challenge.body.challengeId,
      walletPubkey: wallet.publicKey,
      signature
    }
  });
  return verified.body.token as string;
}

describe("game API server", () => {
  it("publishes only browser-safe integration configuration", async () => {
    const { server } = createHarness();

    const result = await requestJson(server, "/api/config");

    expect(result.response.status).toBe(200);
    expect(result.body).toEqual({
      alcheme: expect.objectContaining({
        enabled: true,
        externalAppId: "last-ignition",
        primaryCircleId: 130
      })
    });
    expect(JSON.stringify(result.body)).not.toContain("private");
  });

  it("requires a signed player session for room creation and blocks wallet substitution", async () => {
    const { server } = createHarness();
    const wallet = createWallet();
    const attacker = createWallet();

    const unauthorized = await requestJson(server, "/api/rooms/create", {
      body: { roomId: "room-secure", stageId: "stage-1" }
    });
    expect(unauthorized.response.status).toBe(401);

    const token = await establishSession(server, wallet);
    const substituted = await requestJson(server, "/api/rooms/create", {
      token,
      body: { roomId: "room-secure", stageId: "stage-1", hostWalletPubkey: attacker.publicKey }
    });
    expect(substituted.response.status).toBe(403);
    expect(substituted.body.error).toBe("player_session_wallet_mismatch");

    const created = await requestJson(server, "/api/rooms/create", {
      token,
      body: { roomId: "room-secure", stageId: "stage-1", label: "Pressure Lab" }
    });
    expect(created.response.status).toBe(201);
    expect(created.body.room.hostWalletPubkey).toBe(wallet.publicKey);
  });

  it("derives community authorship from the session and keeps internal claim routes private", async () => {
    const { server, communityGateway } = createHarness();
    const wallet = createWallet();
    const token = await establishSession(server, wallet);

    const submitted = await requestJson(server, "/api/community/posts", {
      token,
      body: {
        walletPubkey: "forged-wallet",
        text: "Clear the pressure wave before charging.",
        clientPostId: "post-1"
      }
    });
    const internalClaim = await requestJson(server, "/api/alcheme-source-submission-claim", {
      token,
      body: { appId: "last-ignition" }
    });

    expect(submitted.response.status).toBe(201);
    expect(communityGateway.submitCommunityPost).toHaveBeenCalledWith(expect.objectContaining({
      walletPubkey: wallet.publicKey
    }));
    expect(internalClaim.response.status).toBe(404);
  });

  it("serves public community knowledge without a player session but keeps writes protected", async () => {
    const { server, communityGateway } = createHarness();

    const context = await requestJson(server, "/api/community/context", {
      body: { roomId: "private-room-must-be-ignored" }
    });
    const post = await requestJson(server, "/api/community/posts", {
      body: { text: "Unsigned post", clientPostId: "unsigned-post" }
    });

    expect(context.response.status).toBe(200);
    expect(communityGateway.fetchAcceptedKnowledge).toHaveBeenCalledWith();
    expect(post.response.status).toBe(401);
  });

  it("rejects cross-origin mutation requests before session or room processing", async () => {
    const { server } = createHarness();

    const result = await requestJson(server, "/api/player-session/challenge", {
      origin: "https://evil.test",
      body: { walletPubkey: createWallet().publicKey }
    });

    expect(result.response.status).toBe(403);
    expect(result.body.error).toBe("request_origin_forbidden");
  });

  it("issues an exact-origin realtime ticket only to the authenticated room member", async () => {
    const { server, realtimeGateway } = createHarness();
    const host = createWallet();
    const outsider = createWallet();
    const hostToken = await establishSession(server, host);
    const outsiderToken = await establishSession(server, outsider);
    await requestJson(server, "/api/rooms/create", {
      token: hostToken,
      body: { roomId: "room-realtime", stageId: "stage-1" }
    });

    const missingOrigin = await requestJson(server, "/api/rooms/realtime-ticket", {
      token: hostToken,
      body: { roomId: "room-realtime" }
    });
    const outsiderResult = await requestJson(server, "/api/rooms/realtime-ticket", {
      token: outsiderToken,
      origin: "https://game.test",
      body: { roomId: "room-realtime" }
    });
    const issued = await requestJson(server, "/api/rooms/realtime-ticket", {
      token: hostToken,
      origin: "https://game.test",
      body: { roomId: "room-realtime" }
    });

    expect(missingOrigin.response.status).toBe(403);
    expect(outsiderResult.response.status).toBe(403);
    expect(issued.response.status).toBe(201);
    expect(issued.body).toMatchObject({ roomId: "room-realtime", peerId: "host", role: "host" });
    expect(realtimeGateway.issueTicket).toHaveBeenCalledWith(expect.objectContaining({
      roomId: "room-realtime",
      member: expect.objectContaining({ walletPubkey: host.publicKey, role: "host" })
    }));
  });

  it("submits selected room envelopes through the protected Game gateway", async () => {
    const { server, communityGateway } = createHarness();
    const host = createWallet();
    const token = await establishSession(server, host);
    await requestJson(server, "/api/rooms/create", {
      token,
      body: { roomId: "room-sources", stageId: "stage-1" }
    });

    const result = await requestJson(server, "/api/community/message-source-materials", {
      token,
      origin: "https://game.test",
      body: { roomId: "room-sources", envelopeIds: ["message-1", "message-2"] }
    });

    expect(result.response.status).toBe(201);
    expect(result.body.results).toHaveLength(2);
    expect(communityGateway.submitMessageSourceMaterials).toHaveBeenCalledWith({
      walletPubkey: host.publicKey,
      roomId: "room-sources",
      envelopeIds: ["message-1", "message-2"]
    });
  });
});
