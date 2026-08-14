import { describe, expect, it, vi } from "vitest";

import {
  buildStageKnowledgeSourceSummary,
  createAlchemeKnowledgeAdapter,
  normalizeAlchemeKnowledgeError
} from "./knowledgeAdapter";
import type { StageKnowledgeAttemptInsight } from "../model/stageKnowledge";

const ROOM_KEY = "external:last-ignition:party:room-alpha";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body)
  } as Response;
}

function verifiedInsight(): StageKnowledgeAttemptInsight {
  return {
    stageId: "restore-ring",
    title: "Clear pressure before charging",
    titleZh: "先清压，再充能",
    mistake: "Entering the repair circle immediately draws pressure before the lane is clean.",
    discovery: "Clear the first disruption wave, then send one player into the repair circle while the others hold the edge.",
    discoveryZh: "先清掉第一波扰动，再让一人进入维修圈，其余队友守住边缘。",
    failHint: "The repair circle pulled too much pressure before the team had cleared the lane.",
    failHintZh: "维修圈在清场前吸引了过多压力，导致充能被打断。",
    nextTry: "Clear enemies first, then charge the node with one player while the rest guard the rim.",
    nextTryZh: "下次先清敌，再让一人充能，其余队友守住圈边。",
    status: "verified",
    verified: true,
    summary: "Pattern verified: Clear the first disruption wave."
  };
}

describe("Alcheme knowledge adapter", () => {
  it("submits verified stage knowledge as an external_summary SourceMaterial candidate", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const claim = { payload: "signed-source-claim", signature: "source-signature" };
    const sourceSubmissionClaim = vi.fn(async (input) => {
      expect(input).toMatchObject({
        appId: "last-ignition",
        roomKey: ROOM_KEY,
        originType: "external_summary",
        originRef: "stage:restore-ring:verified",
        targetCircleId: 130,
        evidencePrivacyClass: "circle_only",
        requestedLifecycleStatus: "submitted",
        submittedByPubkey: "wallet-111"
      });
      expect(input.summaryText).toContain("Clear pressure before charging");
      return claim;
    });
    const fetchImpl = vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      if (url.endsWith("/external-apps/last-ignition/source-materials")) {
        return jsonResponse({
          ok: true,
          sourceMaterialId: 42,
          lifecycleStatus: "submitted",
          circleId: 130
        }, 201);
      }
      return jsonResponse({ error: `unexpected ${url}` }, 404);
    }) as unknown as typeof fetch;
    const adapter = createAlchemeKnowledgeAdapter({
      apiBaseUrl: "https://api.example.test/api/v1/",
      externalAppId: "last-ignition",
      roomType: "party",
      walletPubkey: "wallet-111",
      fetch: fetchImpl,
      sourceSubmissionClaim
    });

    const result = await adapter.submitStageKnowledge({
      roomKey: ROOM_KEY,
      targetCircleId: 130,
      insight: verifiedInsight()
    });

    expect(result).toMatchObject({
      ok: true,
      sourceMaterialId: 42,
      lifecycleStatus: "submitted",
      circleId: 130
    });
    const sourceCall = calls.find((call) => call.url.endsWith("/external-apps/last-ignition/source-materials"));
    expect(JSON.parse(String(sourceCall?.init.body))).toMatchObject({
      roomKey: ROOM_KEY,
      originType: "external_summary",
      originRef: "stage:restore-ring:verified",
      targetCircleId: 130,
      evidencePrivacyClass: "circle_only",
      requestedLifecycleStatus: "submitted",
      submittedByPubkey: "wallet-111",
      sourceSubmissionClaim: claim
    });
  });

  it("fetches accepted knowledge context and keeps only displayable items", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const claim = { payload: "signed-knowledge-claim", signature: "knowledge-signature" };
    const knowledgeContextClaim = vi.fn(async (input) => {
      expect(input).toEqual({
        appId: "last-ignition",
        roomKey: ROOM_KEY,
        circleId: 130,
        walletPubkey: "wallet-111",
        requestedCapability: "knowledge_context",
        purpose: "run_briefing"
      });
      return claim;
    });
    const fetchImpl = vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      if (url.endsWith("/external-apps/last-ignition/knowledge-context")) {
        return jsonResponse({
          ok: true,
          appId: "last-ignition",
          roomKey: ROOM_KEY,
          circleId: 130,
          scope: {
            user: "wallet-111",
            capability: "knowledge_context",
            purpose: "run_briefing"
          },
          items: [
            {
              kind: "source_material",
              id: "source-42",
              title: "Repair Circle Timing",
              summary: "Clear pressure before charging.",
              updatedAt: "2026-07-03T00:00:00.000Z",
              permissions: {
                canDisplay: true,
                canQuote: false,
                canContinueDiscussion: true
              }
            },
            {
              kind: "source_material",
              id: "source-hidden",
              title: "Hidden",
              summary: "Do not show.",
              updatedAt: "2026-07-03T00:00:00.000Z",
              permissions: {
                canDisplay: false,
                canQuote: false,
                canContinueDiscussion: false
              }
            }
          ],
          cache: {
            keyScope: "room",
            ttlSec: 60
          },
          disclaimer: {
            notEndorsement: true,
            operatorResponsible: true
          }
        });
      }
      return jsonResponse({ error: `unexpected ${url}` }, 404);
    }) as unknown as typeof fetch;
    const adapter = createAlchemeKnowledgeAdapter({
      apiBaseUrl: "https://api.example.test/api/v1",
      externalAppId: "last-ignition",
      roomType: "party",
      walletPubkey: "wallet-111",
      fetch: fetchImpl,
      knowledgeContextClaim
    });

    const context = await adapter.fetchAcceptedKnowledge({
      roomKey: ROOM_KEY,
      parentCircleId: 130,
      purpose: "run_briefing"
    });

    expect(context.items).toHaveLength(1);
    expect(context.items[0]).toMatchObject({
      title: "Repair Circle Timing",
      summary: "Clear pressure before charging."
    });
    const knowledgeCall = calls.find((call) => call.url.endsWith("/external-apps/last-ignition/knowledge-context"));
    expect(JSON.parse(String(knowledgeCall?.init.body))).toMatchObject({
      roomKey: ROOM_KEY,
      walletPubkey: "wallet-111",
      parentCircleId: 130,
      roomType: "party",
      requestedCapability: "knowledge_context",
      purpose: "run_briefing",
      knowledgeContextClaim: claim
    });
  });

  it("normalizes Alcheme/operator configuration failures into user-visible actions", () => {
    expect(
      normalizeAlchemeKnowledgeError({
        code: "private_sidecar_required",
        message: "private_sidecar_required",
        status: 400
      })
    ).toMatchObject({
      code: "private_sidecar_required",
      operatorActionRequired: true
    });
    expect(normalizeAlchemeKnowledgeError(new Error("boom"))).toMatchObject({
      code: "alcheme_knowledge_request_failed",
      operatorActionRequired: false
    });
  });

  it("builds a concise stage lesson summary without implying accepted knowledge", () => {
    expect(buildStageKnowledgeSourceSummary(verifiedInsight())).toBe(
      "Last Ignition stage restore-ring: Clear pressure before charging. Source candidate: Clear the first disruption wave, then send one player into the repair circle while the others hold the edge."
    );
  });
});
