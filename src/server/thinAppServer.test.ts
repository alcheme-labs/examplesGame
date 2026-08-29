import { describe, expect, it, vi } from "vitest";

import { createThinAppServer } from "./thinAppServer";

function createServer() {
  const signedPayloads: string[] = [];
  const server = createThinAppServer({
    externalAppId: "last-ignition",
    roomType: "party",
    allowedCircleIds: [130],
    serverKeyVersion: "2026-07-05-primary",
    claimTtlSec: 300,
    now: () => 1_000_000,
    nonce: (() => {
      let index = 0;
      return vi.fn(() => `nonce-${++index}`);
    })(),
    signer: async (encodedPayload) => {
      signedPayloads.push(encodedPayload);
      return `sig:${encodedPayload.slice(0, 8)}`;
    }
  });
  return { server, signedPayloads };
}

async function requestJson(server: ReturnType<typeof createThinAppServer>, path: string, body?: unknown, method = body ? "POST" : "GET") {
  const response = await server.handleRequest(new Request(`http://game.test${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  }));
  const json = await response.json();
  return { response, json };
}

function decodeClaimPayload(claim: { payload: string }) {
  const padded = claim.payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(claim.payload.length / 4) * 4, "=");
  return JSON.parse(atob(padded));
}

describe("thin app server", () => {
  it("renews an active room when a canonical member is used by realtime", async () => {
    let currentTime = 1_000;
    const server = createThinAppServer({
      externalAppId: "last-ignition",
      roomType: "party",
      allowedCircleIds: [130],
      roomTtlMs: 50,
      now: () => currentTime,
      nonce: () => "nonce-active-room",
      signer: async () => "signature"
    });
    await requestJson(server, "/api/rooms/create", {
      roomId: "room-active",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring"
    });

    currentTime = 1_040;
    expect(server.getRoomMember("room-active", "wallet-host")).toMatchObject({ role: "host" });
    currentTime = 1_080;
    const claim = await requestJson(server, "/api/alcheme-room-claim", {
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "room-active",
      walletPubkey: "wallet-host"
    });

    expect(claim.response.status).toBe(200);
  });

  it("creates and lists short-lived 2-3 player rooms", async () => {
    const { server } = createServer();

    const created = await requestJson(server, "/api/rooms/create", {
      roomId: "room-alpha",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring",
      label: "星炉 1-1"
    });
    const listed = await requestJson(server, "/api/rooms");

    expect(created.response.status).toBe(201);
    expect(created.json.room).toMatchObject({
      roomId: "room-alpha",
      label: "星炉 1-1",
      stageId: "restore-ring",
      playerLimit: 3,
      playerCount: 1
    });
    expect(listed.json.rooms).toHaveLength(1);
    expect(listed.json.rooms[0]).toMatchObject({
      roomId: "room-alpha",
      hostWalletPubkey: "wallet-host",
      playerCount: 1
    });
  });

  it("joins rooms up to capacity and rejects the fourth player", async () => {
    const { server } = createServer();
    await requestJson(server, "/api/rooms/create", {
      roomId: "room-alpha",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring"
    });

    await expect(requestJson(server, "/api/rooms/join", { roomId: "room-alpha", walletPubkey: "wallet-two" }))
      .resolves.toMatchObject({ response: { status: 200 } });
    await expect(requestJson(server, "/api/rooms/join", { roomId: "room-alpha", walletPubkey: "wallet-three" }))
      .resolves.toMatchObject({ response: { status: 200 } });
    const fourth = await requestJson(server, "/api/rooms/join", {
      roomId: "room-alpha",
      walletPubkey: "wallet-four"
    });

    expect(fourth.response.status).toBe(409);
    expect(fourth.json.error).toBe("room_full");
  });

  it("updates host room metadata and removes departed members", async () => {
    const { server } = createServer();
    await requestJson(server, "/api/rooms/create", {
      roomId: "room-alpha",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring",
      label: "Restore Ring"
    });
    await requestJson(server, "/api/rooms/join", {
      roomId: "room-alpha",
      walletPubkey: "wallet-two"
    });
    const left = await requestJson(server, "/api/rooms/leave", {
      roomId: "room-alpha",
      walletPubkey: "wallet-two"
    });
    const updated = await requestJson(server, "/api/rooms/create", {
      roomId: "room-alpha",
      hostWalletPubkey: "wallet-host",
      stageId: "stabilize-gates",
      label: "Split Gate Team"
    });

    expect(left.json).toMatchObject({ left: true, closed: false, room: { playerCount: 1 } });
    expect(updated.json.room).toMatchObject({
      stageId: "stabilize-gates",
      label: "Split Gate Team",
      playerCount: 1
    });
  });

  it("closes a room when its host leaves", async () => {
    const { server } = createServer();
    await requestJson(server, "/api/rooms/create", {
      roomId: "room-alpha",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring"
    });

    const left = await requestJson(server, "/api/rooms/leave", {
      roomId: "room-alpha",
      walletPubkey: "wallet-host"
    });
    const listed = await requestJson(server, "/api/rooms");

    expect(left.json).toMatchObject({ left: true, closed: true, room: null });
    expect(listed.json.rooms).toEqual([]);
  });

  it("signs appRoomClaim only for known room members or the directory room", async () => {
    const { server } = createServer();
    await requestJson(server, "/api/rooms/create", {
      roomId: "room-alpha",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring"
    });

    const claimResponse = await requestJson(server, "/api/alcheme-room-claim", {
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "room-alpha",
      walletPubkey: "wallet-host"
    });
    const claimPayload = decodeClaimPayload(claimResponse.json);
    const denied = await requestJson(server, "/api/alcheme-room-claim", {
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "room-alpha",
      walletPubkey: "wallet-outsider"
    });
    const directory = await requestJson(server, "/api/alcheme-room-claim", {
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "last-ignition-room-directory",
      walletPubkey: "wallet-host"
    });

    expect(claimResponse.response.status).toBe(200);
    expect(claimPayload).toMatchObject({
      claimContractVersion: "external_program.claim.v1",
      serverKeyVersion: "2026-07-05-primary",
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "room-alpha",
      walletPubkeys: ["wallet-host"],
      roles: { "wallet-host": "host" },
      nonce: "nonce-1"
    });
    expect(denied.response.status).toBe(403);
    expect(denied.json.error).toBe("room_membership_required");
    expect(directory.response.status).toBe(200);
  });

  it("signs SourceMaterial and status claims after room and Circle validation", async () => {
    const { server } = createServer();
    await requestJson(server, "/api/rooms/create", {
      roomId: "room-alpha",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring"
    });

    const source = await requestJson(server, "/api/alcheme-source-submission-claim", {
      appId: "last-ignition",
      roomKey: "external:last-ignition:party:room-alpha",
      originType: "external_summary",
      originRef: "stage:restore-ring:verified",
      targetCircleId: 130,
      summaryText: "Clear pressure before charging.",
      evidencePrivacyClass: "circle_only",
      requestedLifecycleStatus: "submitted",
      submittedByPubkey: "wallet-host"
    });
    const sourcePayload = decodeClaimPayload(source.json);
    const status = await requestJson(server, "/api/alcheme-source-material-status-claim", {
      appId: "last-ignition",
      originType: "external_summary",
      originRef: "stage:restore-ring:verified"
    });
    const invalidCircle = await requestJson(server, "/api/alcheme-source-submission-claim", {
      appId: "last-ignition",
      roomKey: "external:last-ignition:party:room-alpha",
      originType: "external_summary",
      originRef: "stage:restore-ring:verified",
      targetCircleId: 999,
      summaryText: "Bad circle.",
      evidencePrivacyClass: "circle_only",
      submittedByPubkey: "wallet-host"
    });
    const wrongRoomScope = await requestJson(server, "/api/alcheme-source-submission-claim", {
      appId: "last-ignition",
      roomKey: "external:other-app:party:room-alpha",
      originType: "communication_message",
      originRef: "envelope-other-app",
      targetCircleId: 130,
      summaryText: "Must not be signed.",
      evidencePrivacyClass: "circle_only",
      submittedByPubkey: "wallet-host"
    });

    expect(source.response.status).toBe(200);
    expect(sourcePayload).toMatchObject({
      externalAppId: "last-ignition",
      roomKey: "external:last-ignition:party:room-alpha",
      originType: "external_summary",
      originRef: "stage:restore-ring:verified",
      targetCircleId: 130,
      evidencePrivacyClass: "circle_only",
      submittedByPubkey: "wallet-host",
      nonce: "nonce-1"
    });
    expect(sourcePayload.summaryDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(status.response.status).toBe(200);
    expect(decodeClaimPayload(status.json)).toMatchObject({
      externalAppId: "last-ignition",
      originType: "external_summary",
      originRef: "stage:restore-ring:verified",
      purpose: "source_material_status",
      nonce: "nonce-2"
    });
    expect(invalidCircle.response.status).toBe(403);
    expect(invalidCircle.json.error).toBe("circle_not_allowed");
    expect(wrongRoomScope.response.status).toBe(403);
    expect(wrongRoomScope.json.error).toBe("external_room_scope_mismatch");
  });

  it("signs knowledgeContextClaim only for allowed Circle and room member", async () => {
    const { server } = createServer();
    await requestJson(server, "/api/rooms/create", {
      roomId: "room-alpha",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring"
    });

    const knowledge = await requestJson(server, "/api/alcheme-knowledge-context-claim", {
      appId: "last-ignition",
      roomKey: "external:last-ignition:party:room-alpha",
      circleId: 130,
      walletPubkey: "wallet-host",
      requestedCapability: "knowledge_context",
      purpose: "run_briefing"
    });
    const outsider = await requestJson(server, "/api/alcheme-knowledge-context-claim", {
      appId: "last-ignition",
      roomKey: "external:last-ignition:party:room-alpha",
      circleId: 130,
      walletPubkey: "wallet-outsider",
      requestedCapability: "knowledge_context",
      purpose: "run_briefing"
    });

    expect(knowledge.response.status).toBe(200);
    expect(decodeClaimPayload(knowledge.json)).toMatchObject({
      externalAppId: "last-ignition",
      roomKey: "external:last-ignition:party:room-alpha",
      circleId: 130,
      walletPubkey: "wallet-host",
      requestedCapability: "knowledge_context",
      purpose: "run_briefing",
      nonce: "nonce-1"
    });
    expect(outsider.response.status).toBe(403);
    expect(outsider.json.error).toBe("room_membership_required");
  });

  it("signs only the dedicated public-community knowledge claim without a wallet", async () => {
    const { server } = createServer();

    const publicKnowledge = await requestJson(server, "/api/alcheme-knowledge-context-claim", {
      appId: "last-ignition",
      roomKey: "external:last-ignition:party:community-public",
      circleId: 130,
      requestedCapability: "knowledge_context",
      purpose: "game_community_public"
    });
    const unrelatedAnonymous = await requestJson(server, "/api/alcheme-knowledge-context-claim", {
      appId: "last-ignition",
      roomKey: "external:last-ignition:party:room-alpha",
      circleId: 130,
      requestedCapability: "knowledge_context",
      purpose: "run_briefing"
    });

    expect(publicKnowledge.response.status).toBe(200);
    expect(decodeClaimPayload(publicKnowledge.json)).toMatchObject({
      roomKey: "external:last-ignition:party:community-public",
      circleId: 130,
      purpose: "game_community_public"
    });
    expect(decodeClaimPayload(publicKnowledge.json)).not.toHaveProperty("walletPubkey");
    expect(unrelatedAnonymous.response.status).toBe(400);
    expect(unrelatedAnonymous.json.error).toBe("walletPubkey_required");
  });
});
