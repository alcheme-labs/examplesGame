import type { CoopMatchSeed, CoopRunResult, SolanaCluster } from "../multiplayer/protocol";

export type { SolanaCluster };

export type OnchainMatchStatus = "draft" | "open" | "active" | "finalized" | "abandoned";

export interface OnchainMatchReceipt {
  matchId: string;
  cluster: SolanaCluster;
  status: OnchainMatchStatus;
  transactionSignature?: string;
  matchAccount?: string;
  hostWallet: string;
  guestWallet?: string;
  stageId: string;
  createdAt: number;
  finalizedAt?: number;
}

export interface CreateMatchInput {
  cluster: SolanaCluster;
  seed: CoopMatchSeed;
  hostWallet: string;
}

export interface JoinMatchInput {
  cluster: SolanaCluster;
  matchId: string;
  guestWallet: string;
}

export interface FinalizeMatchInput {
  cluster: SolanaCluster;
  receipt: OnchainMatchReceipt;
  result: CoopRunResult;
}

export interface SolanaMatchAdapter {
  createMatch(input: CreateMatchInput): Promise<OnchainMatchReceipt>;
  joinMatch(input: JoinMatchInput): Promise<OnchainMatchReceipt>;
  finalizeMatch(input: FinalizeMatchInput): Promise<OnchainMatchReceipt>;
}

export interface RunResultMemo {
  app: "last-ignition";
  protocol: "coop-result";
  version: 1;
  matchId: string;
  cluster: SolanaCluster;
  stageId: string;
  outcome: CoopRunResult["outcome"];
  durationSeconds: number;
  scrap: number;
  participants: string[];
  completedAt: number;
}

type RunResultParticipant = string | { peerId: string };

type RunResultLike = Omit<CoopRunResult, "participants"> & {
  participants: RunResultParticipant[];
};

export function createRunResultMemo(input: { cluster: SolanaCluster; matchId: string; result: RunResultLike }): RunResultMemo {
  return {
    app: "last-ignition",
    protocol: "coop-result",
    version: 1,
    matchId: input.matchId,
    cluster: input.cluster,
    stageId: input.result.stageId,
    outcome: input.result.outcome,
    durationSeconds: normalizeNumber(input.result.durationSeconds),
    scrap: Math.max(0, Math.floor(input.result.scrap)),
    participants: normalizeParticipantIds(input.result.participants),
    completedAt: normalizeNumber(input.result.completedAt)
  };
}

export function encodeRunResultMemo(memo: RunResultMemo) {
  if (!isRunResultMemo(memo)) {
    throw new Error("Invalid Solana run result memo");
  }

  return JSON.stringify(memo);
}

export function decodeRunResultMemo(raw: string): RunResultMemo | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRunResultMemo(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function isRunResultMemo(value: unknown): value is RunResultMemo {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const memo = value as Partial<RunResultMemo>;
  return (
    memo.app === "last-ignition" &&
    memo.protocol === "coop-result" &&
    memo.version === 1 &&
    isNonEmptyString(memo.matchId) &&
    isSolanaCluster(memo.cluster) &&
    isNonEmptyString(memo.stageId) &&
    (memo.outcome === "cleared" || memo.outcome === "failed" || memo.outcome === "abandoned") &&
    isNonNegativeNumber(memo.durationSeconds) &&
    isNonNegativeInteger(memo.scrap) &&
    Array.isArray(memo.participants) &&
    memo.participants.length > 0 &&
    memo.participants.length <= 3 &&
    new Set(memo.participants).size === memo.participants.length &&
    memo.participants.every(isNonEmptyString) &&
    isNonNegativeNumber(memo.completedAt)
  );
}

function normalizeParticipantIds(participants: RunResultParticipant[]) {
  return [
    ...new Set(
      participants
        .map((participant) => typeof participant === "string" ? participant : participant.peerId)
        .filter((participantId) => participantId.trim().length > 0)
    )
  ].sort();
}

function normalizeNumber(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

function isSolanaCluster(value: unknown): value is SolanaCluster {
  return value === "devnet" || value === "testnet" || value === "mainnet-beta" || value === "localnet";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}
