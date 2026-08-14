import {
  fetchKnowledgeContextPackage,
  type KnowledgeContextItem,
  type KnowledgeContextPackage
} from "@alcheme/sdk/runtime/knowledge-context";
import {
  submitExternalProgramSourceMaterial,
  type ExternalProgramSourceMaterialSubmission,
  type ExternalProgramSourceMaterialSubmissionResult
} from "@alcheme/sdk/runtime/source-materials";

import {
  resolveAlchemeClaim,
  type AlchemeClaimResolver,
  type AlchemeServerClaim
} from "./claims";
import type { StageKnowledgeAttemptInsight } from "../model/stageKnowledge";

export type AlchemeKnowledgeMode = "sandbox" | "server-claim" | "mock-knowledge";

export interface AlchemeSourceSubmissionClaimInput
  extends Omit<ExternalProgramSourceMaterialSubmission, "sourceSubmissionClaim"> {
  appId: string;
}

export interface AlchemeKnowledgeContextClaimInput {
  appId: string;
  roomKey: string;
  circleId: number;
  walletPubkey?: string;
  requestedCapability: "knowledge_context";
  purpose: string;
}

export interface AlchemeKnowledgeAdapterOptions {
  apiBaseUrl: string;
  externalAppId: string;
  roomType?: string;
  walletPubkey?: string;
  fetch?: typeof fetch;
  mode?: AlchemeKnowledgeMode;
  sourceSubmissionClaim?: AlchemeClaimResolver<AlchemeSourceSubmissionClaimInput>;
  knowledgeContextClaim?: AlchemeClaimResolver<AlchemeKnowledgeContextClaimInput>;
}

export interface SubmitStageKnowledgeInput {
  roomKey: string;
  targetCircleId: number;
  insight: StageKnowledgeAttemptInsight;
  originRef?: string;
  evidencePrivacyClass?: ExternalProgramSourceMaterialSubmission["evidencePrivacyClass"];
  requestedLifecycleStatus?: ExternalProgramSourceMaterialSubmission["requestedLifecycleStatus"];
  submittedByPubkey?: string;
}

export interface FetchAcceptedKnowledgeInput {
  roomKey: string;
  primaryCircleId?: number;
  parentCircleId?: number;
  walletPubkey?: string;
  purpose?: string;
}

export interface DisplayableKnowledgeContext extends KnowledgeContextPackage {
  items: KnowledgeContextItem[];
}

export interface AlchemeKnowledgeErrorState {
  code: string;
  message: string;
  status?: number;
  operatorActionRequired: boolean;
  action: string;
}

export class AlchemeKnowledgeAdapterError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly operatorActionRequired: boolean;
  readonly action: string;

  constructor(state: AlchemeKnowledgeErrorState) {
    super(state.message);
    this.name = "AlchemeKnowledgeAdapterError";
    this.code = state.code;
    this.status = state.status;
    this.operatorActionRequired = state.operatorActionRequired;
    this.action = state.action;
  }
}

export function createAlchemeKnowledgeAdapter(options: AlchemeKnowledgeAdapterOptions) {
  const apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
  const mode = options.mode ?? "sandbox";

  return {
    mode,
    async submitStageKnowledge(
      input: SubmitStageKnowledgeInput
    ): Promise<ExternalProgramSourceMaterialSubmissionResult> {
      try {
        const request = buildStageKnowledgeSourceRequest(input, options.walletPubkey);
        const sourceSubmissionClaim = await resolveAlchemeClaim(options.sourceSubmissionClaim, {
          appId: options.externalAppId,
          ...request
        });
        return await submitExternalProgramSourceMaterial({
          apiBaseUrl,
          appId: options.externalAppId,
          fetch: options.fetch,
          request: {
            ...request,
            sourceSubmissionClaim
          }
        });
      } catch (error) {
        throw new AlchemeKnowledgeAdapterError(normalizeAlchemeKnowledgeError(error));
      }
    },
    async fetchAcceptedKnowledge(input: FetchAcceptedKnowledgeInput): Promise<DisplayableKnowledgeContext> {
      try {
        const circleId = readKnowledgeCircleId(input);
        const walletPubkey = input.walletPubkey ?? options.walletPubkey;
        const purpose = input.purpose ?? "run_briefing";
        const knowledgeContextClaim = await resolveAlchemeClaim(options.knowledgeContextClaim, {
          appId: options.externalAppId,
          roomKey: input.roomKey,
          circleId,
          walletPubkey,
          requestedCapability: "knowledge_context",
          purpose
        });
        const context = await fetchKnowledgeContextPackage({
          apiBaseUrl,
          fetch: options.fetch,
          request: {
            appId: options.externalAppId,
            roomKey: input.roomKey,
            walletPubkey,
            primaryCircleId: input.primaryCircleId,
            parentCircleId: input.parentCircleId,
            roomType: options.roomType,
            requestedCapability: "knowledge_context",
            purpose,
            knowledgeContextClaim
          }
        });
        return {
          ...context,
          items: context.items.filter((item) => item.permissions.canDisplay)
        };
      } catch (error) {
        throw new AlchemeKnowledgeAdapterError(normalizeAlchemeKnowledgeError(error));
      }
    }
  };
}

export function buildStageKnowledgeSourceSummary(insight: StageKnowledgeAttemptInsight) {
  const selectedLesson = insight.verified ? insight.discovery : insight.nextTry;
  return `Last Ignition stage ${insight.stageId}: ${insight.title}. Source candidate: ${selectedLesson}`;
}

export function normalizeAlchemeKnowledgeError(error: unknown): AlchemeKnowledgeErrorState {
  const candidate = error as { code?: unknown; message?: unknown; status?: unknown } | null;
  const code = typeof candidate?.code === "string" ? candidate.code : "alcheme_knowledge_request_failed";
  const message =
    typeof candidate?.message === "string" && candidate.message.trim()
      ? candidate.message
      : "Alcheme knowledge request failed";
  const status = typeof candidate?.status === "number" && Number.isFinite(candidate.status) ? candidate.status : undefined;
  const action = getAlchemeKnowledgeAction(code);
  return {
    code,
    message,
    status,
    operatorActionRequired: isOperatorActionRequired(code),
    action
  };
}

function buildStageKnowledgeSourceRequest(
  input: SubmitStageKnowledgeInput,
  fallbackWalletPubkey?: string
): ExternalProgramSourceMaterialSubmission {
  return {
    roomKey: input.roomKey,
    originType: "external_summary",
    originRef: input.originRef ?? `stage:${input.insight.stageId}:${input.insight.status}`,
    targetCircleId: input.targetCircleId,
    summaryText: buildStageKnowledgeSourceSummary(input.insight),
    evidencePrivacyClass: input.evidencePrivacyClass ?? "circle_only",
    requestedLifecycleStatus: input.requestedLifecycleStatus ?? "submitted",
    submittedByPubkey: input.submittedByPubkey ?? fallbackWalletPubkey,
  };
}

function readKnowledgeCircleId(input: FetchAcceptedKnowledgeInput): number {
  const circleId = input.parentCircleId ?? input.primaryCircleId;
  if (typeof circleId !== "number" || !Number.isInteger(circleId) || circleId <= 0) {
    throw new AlchemeKnowledgeAdapterError({
      code: "knowledge_context_circle_id_required",
      message: "Alcheme knowledge context requires a parentCircleId or primaryCircleId.",
      operatorActionRequired: true,
      action: "Configure the target Alcheme Circle before requesting accepted knowledge."
    });
  }
  return circleId;
}

function isOperatorActionRequired(code: string) {
  return [
    "external_app_not_found",
    "knowledge_context_circle_id_required",
    "knowledge_context_claim_required",
    "knowledge_context_claim_mismatch",
    "private_sidecar_required",
    "source_submission_claim_required",
    "source_submission_claim_invalid",
    "source_submission_claim_summary_mismatch"
  ].includes(code);
}

function getAlchemeKnowledgeAction(code: string) {
  if (code === "external_app_not_found") {
    return "Register the Last Ignition external program in the target Alcheme runtime.";
  }
  if (code === "private_sidecar_required") {
    return "Ask the operator to enable the source_materials private sidecar for this endpoint.";
  }
  if (code === "knowledge_context_circle_id_required") {
    return "Configure the target Alcheme Circle id before fetching accepted knowledge.";
  }
  if (code.startsWith("source_submission_claim")) {
    return "Generate sourceSubmissionClaim server-side from the exact source material request.";
  }
  if (code.startsWith("knowledge_context_claim")) {
    return "Generate knowledgeContextClaim server-side from the exact room and Circle request.";
  }
  return "Show the Alcheme error and keep the local stage knowledge fallback active.";
}

export type { AlchemeServerClaim };
