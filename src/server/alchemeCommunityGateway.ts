import { createHash } from "node:crypto";

import { fetchKnowledgeContextPackage } from "@alcheme/sdk/runtime/knowledge-context";
import { submitExternalProgramSourceMaterial } from "@alcheme/sdk/runtime/source-materials";

import type { createThinAppServer } from "./thinAppServer";

type ThinAppServer = ReturnType<typeof createThinAppServer>;

export interface AlchemeCommunityGatewayOptions {
  apiBaseUrl: string;
  publicOrigin: string;
  externalAppId: string;
  roomType: string;
  primaryCircleId: number;
  thinServer: Pick<
    ThinAppServer,
    "createRoom" | "signSourceClaim" | "signSourceStatusClaim" | "signKnowledgeClaim"
  >;
  fetch?: typeof fetch;
  now?: () => number;
}

export interface SubmitRunExperienceInput {
  walletPubkey: string;
  roomId?: string | null;
  stageId: string;
  title: string;
  lesson: string;
  receiptId: string;
}

export interface SubmitCommunityPostInput {
  walletPubkey: string;
  text: string;
  clientPostId: string;
}

export function createAlchemeCommunityGateway(options: AlchemeCommunityGatewayOptions) {
  const apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
  const upstreamFetch = createOriginFetch(options.fetch ?? fetch, options.publicOrigin);
  const inFlightSubmissions = new Map<string, Promise<CommunitySubmissionResult>>();

  const submitRunExperience = async (input: SubmitRunExperienceInput) => {
    const stageId = normalizeRefPart(input.stageId, "stage_id_invalid", 48);
    const receiptId = normalizeText(input.receiptId, "receipt_id_required", 160);
    const originRef = buildOriginRef("experience", input.walletPubkey, `${receiptId}:${stageId}`);
    const summaryText = [
      "Last Ignition player run experience.",
      `Stage ${stageId}: ${normalizeText(input.title, "experience_title_required", 120)}.`,
      `Reported tactic: ${normalizeText(input.lesson, "experience_lesson_required", 480)}`
    ].join(" ");
    return await submitSource({
      walletPubkey: input.walletPubkey,
      roomId: input.roomId,
      originRef,
      summaryText
    });
  };

  const submitCommunityPost = async (input: SubmitCommunityPostInput) => {
    const clientPostId = normalizeRefPart(input.clientPostId, "community_post_id_invalid", 72);
    const originRef = buildOriginRef("community", input.walletPubkey, clientPostId);
    const summaryText = `Last Ignition community strategy note: ${normalizeText(
      input.text,
      "community_post_text_required",
      600
    )}`;
    return await submitSource({
      walletPubkey: input.walletPubkey,
      roomId: null,
      originRef,
      summaryText
    });
  };

  const fetchAcceptedKnowledge = async (input: { walletPubkey: string; roomId?: string | null }) => {
    const roomId = ensureMemberRoom(input.walletPubkey, input.roomId);
    const roomKey = buildRoomKey(options, roomId);
    const knowledgeContextClaim = await options.thinServer.signKnowledgeClaim({
      appId: options.externalAppId,
      roomKey,
      circleId: options.primaryCircleId,
      walletPubkey: input.walletPubkey,
      requestedCapability: "knowledge_context",
      purpose: "game_community"
    });
    const context = await fetchKnowledgeContextPackage({
      apiBaseUrl,
      fetch: upstreamFetch,
      request: {
        appId: options.externalAppId,
        roomKey,
        walletPubkey: input.walletPubkey,
        primaryCircleId: options.primaryCircleId,
        roomType: options.roomType,
        requestedCapability: "knowledge_context",
        purpose: "game_community",
        knowledgeContextClaim
      }
    });
    return {
      ok: true,
      circleId: context.circleId,
      emptyReason: context.emptyReason ?? null,
      cacheTtlSec: context.cache.ttlSec,
      disclaimer: context.disclaimer,
      items: context.items
        .filter((item) => item.permissions.canDisplay)
        .map((item) => ({
          id: item.id,
          kind: item.kind,
          title: item.title,
          summary: item.summary,
          sourceId: item.sourceId ?? null,
          updatedAt: item.updatedAt,
          permissions: item.permissions
        }))
    };
  };

  function submitSource(input: {
    walletPubkey: string;
    roomId?: string | null;
    originRef: string;
    summaryText: string;
  }) {
    const submissionKey = `${input.walletPubkey}:${input.originRef}`;
    const existing = inFlightSubmissions.get(submissionKey);
    if (existing) {
      return existing;
    }
    const request = submitSourceOnce(input).finally(() => {
      inFlightSubmissions.delete(submissionKey);
    });
    inFlightSubmissions.set(submissionKey, request);
    return request;
  }

  async function submitSourceOnce(input: {
    walletPubkey: string;
    roomId?: string | null;
    originRef: string;
    summaryText: string;
  }): Promise<CommunitySubmissionResult> {
    const roomId = ensureMemberRoom(input.walletPubkey, input.roomId);
    const roomKey = buildRoomKey(options, roomId);
    const existing = await fetchExistingSubmission(input.originRef);
    if (existing) {
      return { ...existing, deduplicated: true };
    }
    const sourceSubmissionClaim = await options.thinServer.signSourceClaim({
      appId: options.externalAppId,
      roomKey,
      originType: "external_summary",
      originRef: input.originRef,
      targetCircleId: options.primaryCircleId,
      summaryText: input.summaryText,
      evidencePrivacyClass: "circle_only",
      requestedLifecycleStatus: "submitted",
      submittedByPubkey: input.walletPubkey
    });
    const result = await submitExternalProgramSourceMaterial({
      apiBaseUrl,
      appId: options.externalAppId,
      fetch: upstreamFetch,
      request: {
        roomKey,
        originType: "external_summary",
        originRef: input.originRef,
        targetCircleId: options.primaryCircleId,
        summaryText: input.summaryText,
        evidencePrivacyClass: "circle_only",
        requestedLifecycleStatus: "submitted",
        submittedByPubkey: input.walletPubkey,
        sourceSubmissionClaim
      }
    });
    return {
      ok: true,
      sourceMaterialId: result.sourceMaterialId,
      lifecycleStatus: result.lifecycleStatus,
      circleId: result.circleId,
      originRef: input.originRef,
      deduplicated: false
    };
  }

  async function fetchExistingSubmission(originRef: string): Promise<CommunitySubmissionResult | null> {
    const sourceMaterialStatusClaim = await options.thinServer.signSourceStatusClaim({
      appId: options.externalAppId,
      originType: "external_summary",
      originRef
    });
    const params = new URLSearchParams({ originType: "external_summary", originRef });
    const response = await upstreamFetch(
      `${apiBaseUrl}/external-apps/${encodeURIComponent(options.externalAppId)}/source-materials/status?${params}`,
      {
        headers: {
          "x-external-program-status-claim-payload": sourceMaterialStatusClaim.payload,
          "x-external-program-status-claim-signature": sourceMaterialStatusClaim.signature
        }
      }
    );
    if (response.status === 404) {
      return null;
    }
    const body = await response.json().catch(() => null) as any;
    if (!response.ok) {
      throw upstreamError(response.status, body, "source_material_status_failed");
    }
    return {
      ok: true,
      sourceMaterialId: Number(body?.status?.id),
      lifecycleStatus: String(body?.status?.lifecycleStatus ?? "submitted"),
      circleId: Number(body?.status?.circleId ?? options.primaryCircleId),
      originRef,
      deduplicated: true
    };
  }

  function ensureMemberRoom(walletPubkey: string, requestedRoomId?: string | null) {
    const roomId = requestedRoomId?.trim() || communityRoomId(walletPubkey);
    if (!requestedRoomId) {
      options.thinServer.createRoom({
        roomId,
        hostWalletPubkey: walletPubkey,
        hostDisplayName: "Community Member",
        stageId: "community",
        label: "Last Ignition Community"
      });
    }
    return roomId;
  }

  return {
    submitRunExperience,
    submitCommunityPost,
    fetchAcceptedKnowledge
  };
}

interface CommunitySubmissionResult {
  ok: true;
  sourceMaterialId: number;
  lifecycleStatus: string;
  circleId: number;
  originRef: string;
  deduplicated: boolean;
}

function createOriginFetch(fetchImpl: typeof fetch, publicOrigin: string): typeof fetch {
  return async (input, init = {}) => {
    const headers = new Headers(init.headers);
    headers.set("Origin", publicOrigin);
    return fetchImpl(input, { ...init, headers });
  };
}

function buildRoomKey(options: Pick<AlchemeCommunityGatewayOptions, "externalAppId" | "roomType">, roomId: string) {
  return `external:${options.externalAppId}:${options.roomType}:${roomId}`;
}

function communityRoomId(walletPubkey: string) {
  return `community-${createHash("sha256").update(walletPubkey).digest("hex").slice(0, 16)}`;
}

function buildOriginRef(kind: "experience" | "community", walletPubkey: string, source: string) {
  const walletDigest = createHash("sha256").update(walletPubkey).digest("hex").slice(0, 12);
  const sourceDigest = createHash("sha256").update(source).digest("hex").slice(0, 24);
  return `last-ignition:${kind}:${walletDigest}:${sourceDigest}`;
}

function normalizeRefPart(value: unknown, code: string, maxLength: number) {
  const normalized = normalizeText(value, code, maxLength).toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
  if (!normalized || normalized.length > maxLength) {
    throw gatewayError(400, code, code);
  }
  return normalized;
}

function normalizeText(value: unknown, code: string, maxLength: number) {
  if (typeof value !== "string") {
    throw gatewayError(400, code, code);
  }
  const normalized = value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized || normalized.length > maxLength) {
    throw gatewayError(400, code, code);
  }
  return normalized;
}

function upstreamError(status: number, body: any, fallbackCode: string) {
  const code = typeof body?.error === "string" ? body.error : fallbackCode;
  const message = typeof body?.message === "string" ? body.message : code;
  return gatewayError(status, code, message);
}

function gatewayError(status: number, code: string, message: string) {
  const error = new Error(message) as Error & { status: number; code: string };
  error.status = status;
  error.code = code;
  return error;
}
