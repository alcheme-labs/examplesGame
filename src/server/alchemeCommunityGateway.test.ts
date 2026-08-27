import { describe, expect, it, vi } from "vitest";

import { createAlchemeCommunityGateway } from "./alchemeCommunityGateway";
import { createThinAppServer } from "./thinAppServer";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function createHarness(options: { failEnvelopeId?: string } = {}) {
  const thinServer = createThinAppServer({
    externalAppId: "last-ignition",
    roomType: "party",
    allowedCircleIds: [130],
    now: () => 1_000_000,
    nonce: (() => {
      let value = 0;
      return () => `nonce-${++value}`;
    })(),
    signer: async (payload) => `sig:${payload.slice(0, 8)}`
  });
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    requests.push({ url, init });
    if (url.includes("/source-materials/status?")) {
      return jsonResponse({ error: "source_material_not_found" }, 404);
    }
    if (url.endsWith("/external-apps/last-ignition/source-materials")) {
      const body = JSON.parse(String(init.body));
      if (body.originRef === options.failEnvelopeId) {
        return jsonResponse({
          error: "communication_message_contribution_not_authorized",
          message: "Contribution grant is missing."
        }, 403);
      }
      return jsonResponse({
        ok: true,
        sourceMaterialId: 42,
        lifecycleStatus: "submitted",
        circleId: 130
      }, 201);
    }
    if (url.endsWith("/external-apps/last-ignition/knowledge-context")) {
      return jsonResponse({
        ok: true,
        appId: "last-ignition",
        roomKey: "external:last-ignition:party:community-public",
        circleId: 130,
        scope: {
          appId: "last-ignition",
          circleId: 130,
          roomKey: "external:last-ignition:party:community-public",
          user: null,
          appScoped: true,
          userScoped: false,
          capability: "knowledge_context",
          purpose: "game_community_public"
        },
        items: [
          {
            kind: "source_material",
            id: "source-42",
            title: "Clear pressure first",
            summary: "Clear the first disruption wave before charging.",
            updatedAt: "2026-08-10T00:00:00.000Z",
            permissions: { canDisplay: true, canQuote: false, canContinueDiscussion: true }
          },
          {
            kind: "source_material",
            id: "source-hidden",
            title: "Hidden",
            summary: "Hidden",
            updatedAt: "2026-08-10T00:00:00.000Z",
            permissions: { canDisplay: false, canQuote: false, canContinueDiscussion: false }
          }
        ],
        cache: { keyScope: "room", ttlSec: 60 },
        disclaimer: { notEndorsement: true, operatorResponsible: true }
      });
    }
    return jsonResponse({ error: "unexpected_request" }, 500);
  }) as unknown as typeof fetch;
  const gateway = createAlchemeCommunityGateway({
    apiBaseUrl: "https://demo.alcheme.test/sidecar/api/v1",
    publicOrigin: "https://game.alcheme.test",
    externalAppId: "last-ignition",
    roomType: "party",
    primaryCircleId: 130,
    thinServer,
    fetch: fetchImpl
  });
  return { gateway, requests, fetchImpl, thinServer };
}

describe("Alcheme community gateway", () => {
  it("submits a player run experience as a circle-only SourceMaterial candidate", async () => {
    const { gateway, requests } = createHarness();

    const result = await gateway.submitRunExperience({
      walletPubkey: "wallet-host",
      roomId: null,
      stageId: "restore-ring",
      title: "Clear pressure before charging",
      lesson: "Clear the first wave, then charge while teammates guard the rim.",
      receiptId: "match-solo-restore-ring"
    });

    expect(result).toMatchObject({
      sourceMaterialId: 42,
      lifecycleStatus: "submitted",
      circleId: 130,
      deduplicated: false
    });
    const submission = requests.find((request) => request.url.endsWith("/source-materials"));
    const body = JSON.parse(String(submission?.init.body));
    expect(body).toMatchObject({
      originType: "external_summary",
      targetCircleId: 130,
      evidencePrivacyClass: "circle_only",
      requestedLifecycleStatus: "submitted",
      submittedByPubkey: "wallet-host"
    });
    expect(body.summaryText).toContain("Reported tactic");
    expect(body.sourceSubmissionClaim).toEqual(expect.objectContaining({ payload: expect.any(String) }));
    expect(new Headers(submission?.init.headers).get("Origin")).toBe("https://game.alcheme.test");
  });

  it("coalesces concurrent duplicate submissions", async () => {
    const { gateway, requests } = createHarness();
    const input = {
      walletPubkey: "wallet-host",
      text: "Hold both gates and rotate the third player only when pressure drops.",
      clientPostId: "post-123"
    };

    await Promise.all([
      gateway.submitCommunityPost(input),
      gateway.submitCommunityPost(input)
    ]);

    expect(requests.filter((request) => request.url.endsWith("/source-materials"))).toHaveLength(1);
  });

  it("returns only knowledge items that Alcheme permits the game to display", async () => {
    const { gateway, requests } = createHarness();

    const result = await gateway.fetchAcceptedKnowledge();

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: "source-42",
      title: "Clear pressure first"
    });
    expect(result.disclaimer).toEqual({ notEndorsement: true, operatorResponsible: true });
    const request = requests.find((candidate) => candidate.url.endsWith("/knowledge-context"));
    const body = JSON.parse(String(request?.init.body));
    expect(body).toMatchObject({
      roomKey: "external:last-ignition:party:community-public",
      purpose: "game_community_public"
    });
    expect(body).not.toHaveProperty("walletPubkey");
  });

  it("rejects oversized community content before signing or forwarding", async () => {
    const { gateway, fetchImpl } = createHarness();

    await expect(gateway.submitCommunityPost({
      walletPubkey: "wallet-host",
      text: "x".repeat(601),
      clientPostId: "post-oversized"
    })).rejects.toMatchObject({ code: "community_post_text_required", status: 400 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("submits each selected communication envelope as its own canonical message source", async () => {
    const { gateway, requests, thinServer } = createHarness();
    thinServer.createRoom({
      roomId: "room-messages",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring"
    });

    const result = await gateway.submitMessageSourceMaterials({
      walletPubkey: "wallet-host",
      roomId: "room-messages",
      envelopeIds: ["message-1", "message-2"]
    });

    expect(result).toMatchObject({ ok: true, circleId: 130, failure: null });
    expect(result.results).toHaveLength(2);
    const submissions = requests
      .filter((request) => request.url.endsWith("/source-materials"))
      .map((request) => JSON.parse(String(request.init.body)));
    expect(submissions).toEqual([
      expect.objectContaining({
        originType: "communication_message",
        originRef: "message-1",
        roomKey: "external:last-ignition:party:room-messages",
        submittedByPubkey: "wallet-host"
      }),
      expect.objectContaining({
        originType: "communication_message",
        originRef: "message-2",
        roomKey: "external:last-ignition:party:room-messages",
        submittedByPubkey: "wallet-host"
      })
    ]);
  });

  it("returns the exact failed envelope after preserving completed SourceMaterial ids", async () => {
    const { gateway, thinServer } = createHarness({ failEnvelopeId: "message-2" });
    thinServer.createRoom({
      roomId: "room-partial",
      hostWalletPubkey: "wallet-host",
      stageId: "restore-ring"
    });

    const result = await gateway.submitMessageSourceMaterials({
      walletPubkey: "wallet-host",
      roomId: "room-partial",
      envelopeIds: ["message-1", "message-2"]
    });

    expect(result).toMatchObject({
      ok: false,
      results: [{ envelopeId: "message-1", sourceMaterialId: 42 }],
      failure: {
        envelopeId: "message-2",
        envelopeIndex: 1,
        code: "communication_message_contribution_not_authorized"
      }
    });
  });
});
