export interface CompletionReceiptContribution {
  damage: number;
  objectiveSeconds: number;
  revives: number;
  scrap: number;
}

export interface CompletionReceiptParticipant {
  peerId: string;
  walletAddress?: string;
  slotIndex: 0 | 1 | 2;
  contribution: CompletionReceiptContribution;
}

export interface CompletionReceiptClaimPayload {
  matchId: string;
  roomId: string;
  stageId: string;
  outcome: "cleared" | "failed" | "abandoned";
  participantIds: string[];
  totalScrap: number;
  memoHash: string;
}

export interface CompletionReceipt {
  schemaVersion: 2;
  game: "last-ignition";
  matchId: string;
  roomId: string;
  stageId: string;
  outcome: "cleared" | "failed" | "abandoned";
  participants: CompletionReceiptParticipant[];
  participantIds: string[];
  hostPeerId: string;
  snapshotTick: number;
  status: "preview" | "finalized";
  completedAt: number;
  durationSeconds: number;
  scrap: number;
  screenshotHash: string;
  memoHash: string;
  claimPayload: CompletionReceiptClaimPayload;
  hostSignature?: string;
  participantSignatures?: Record<string, string>;
  transactionSignature?: string;
}

type CompletionReceiptParticipantInput =
  | string
  | {
      peerId: string;
      walletAddress?: string;
      slotIndex?: 0 | 1 | 2;
      contribution?: Partial<CompletionReceiptContribution>;
    };

export type CreateCompletionReceiptInput =
  Omit<CompletionReceipt, "schemaVersion" | "participants" | "participantIds" | "status" | "memoHash" | "claimPayload"> & {
    participants: CompletionReceiptParticipantInput[];
    status?: CompletionReceipt["status"];
  };

export function createCompletionReceipt(input: CreateCompletionReceiptInput): CompletionReceipt {
  const participants = normalizeParticipants(input.participants);
  if (participants.length < 1 || participants.length > 3) {
    throw new Error("Completion receipt requires 1-3 participants");
  }

  const durationSeconds = Math.max(0, Math.round(input.durationSeconds));
  const scrap = Math.max(0, Math.floor(input.scrap));
  const participantIds = participants.map((participant) => participant.peerId);
  const memoHash = createPreviewMemoHash({
    matchId: input.matchId,
    roomId: input.roomId,
    stageId: input.stageId,
    outcome: input.outcome,
    participantIds,
    completedAt: input.completedAt,
    durationSeconds,
    scrap
  });
  const status = input.status ?? (input.transactionSignature ? "finalized" : "preview");

  return {
    ...input,
    schemaVersion: 2,
    participants,
    participantIds,
    status,
    durationSeconds,
    scrap,
    memoHash,
    claimPayload: {
      matchId: input.matchId,
      roomId: input.roomId,
      stageId: input.stageId,
      outcome: input.outcome,
      participantIds,
      totalScrap: scrap,
      memoHash
    }
  };
}

export function isCompletionReceipt(value: unknown): value is CompletionReceipt {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const receipt = value as Partial<CompletionReceipt>;
  const participants = receipt.participants;
  const participantIds = receipt.participantIds;
  const claimPayload = receipt.claimPayload;

  if (!(
    receipt.schemaVersion === 2 &&
    receipt.game === "last-ignition" &&
    isNonEmptyString(receipt.matchId) &&
    isNonEmptyString(receipt.roomId) &&
    isNonEmptyString(receipt.stageId) &&
    (receipt.outcome === "cleared" || receipt.outcome === "failed" || receipt.outcome === "abandoned") &&
    Array.isArray(participants) &&
    participants.length >= 1 &&
    participants.length <= 3 &&
    participants.every(isCompletionReceiptParticipant) &&
    Array.isArray(participantIds) &&
    participantIds.length === participants.length &&
    participantIds.every(isNonEmptyString) &&
    participantIds.join("\u0000") === participants.map((participant) => participant.peerId).join("\u0000") &&
    new Set(participantIds).size === participantIds.length &&
    isNonEmptyString(receipt.hostPeerId) &&
    isNonNegativeInteger(receipt.snapshotTick) &&
    (receipt.status === "preview" || receipt.status === "finalized") &&
    (receipt.status !== "finalized" || isNonEmptyString(receipt.transactionSignature)) &&
    isNonNegativeNumber(receipt.completedAt) &&
    isNonNegativeNumber(receipt.durationSeconds) &&
    isNonNegativeInteger(receipt.scrap) &&
    isNonEmptyString(receipt.screenshotHash) &&
    isNonEmptyString(receipt.memoHash) &&
    isCompletionReceiptClaimPayload(claimPayload) &&
    optionalString(receipt.hostSignature) &&
    optionalStringRecord(receipt.participantSignatures)
  )) {
    return false;
  }

  return (
    isCanonicalParticipantOrder(participants) &&
    participants.some((participant) => participant.peerId === receipt.hostPeerId) &&
    claimPayload.matchId === receipt.matchId &&
    claimPayload.roomId === receipt.roomId &&
    claimPayload.stageId === receipt.stageId &&
    claimPayload.outcome === receipt.outcome &&
    claimPayload.totalScrap === receipt.scrap &&
    claimPayload.memoHash === receipt.memoHash &&
    claimPayload.participantIds.join("\u0000") === participantIds.join("\u0000")
  );
}

function normalizeParticipants(inputs: CompletionReceiptParticipantInput[]): CompletionReceiptParticipant[] {
  const participantsByPeer = new Map<string, CompletionReceiptParticipant>();
  for (const [index, input] of inputs.entries()) {
    const peerId = typeof input === "string" ? input.trim() : input.peerId.trim();
    if (!peerId || participantsByPeer.has(peerId)) {
      continue;
    }

    const slotIndex = typeof input === "string" ? index : input.slotIndex ?? index;
    const walletAddress = typeof input === "string" ? undefined : input.walletAddress;
    const contribution = typeof input === "string" ? undefined : input.contribution;
    participantsByPeer.set(peerId, {
      peerId,
      ...(walletAddress ? { walletAddress } : {}),
      slotIndex: normalizeSlotIndex(slotIndex),
      contribution: normalizeContribution(contribution)
    });
  }

  return [...participantsByPeer.values()]
    .sort((left, right) => left.peerId.localeCompare(right.peerId))
    .map((participant, index) => ({
      ...participant,
      slotIndex: normalizeSlotIndex(participant.slotIndex ?? index)
    }));
}

function normalizeContribution(input: Partial<CompletionReceiptContribution> | undefined): CompletionReceiptContribution {
  return {
    damage: normalizeNonNegativeInteger(input?.damage),
    objectiveSeconds: normalizeNonNegativeInteger(input?.objectiveSeconds),
    revives: normalizeNonNegativeInteger(input?.revives),
    scrap: normalizeNonNegativeInteger(input?.scrap)
  };
}

function createPreviewMemoHash(input: {
  matchId: string;
  roomId: string;
  stageId: string;
  outcome: CompletionReceipt["outcome"];
  participantIds: string[];
  completedAt: number;
  durationSeconds: number;
  scrap: number;
}) {
  return `sha256:preview:${[
    input.matchId,
    input.roomId,
    input.stageId,
    input.outcome,
    input.participantIds.join(","),
    Math.max(0, Math.round(input.completedAt)),
    input.durationSeconds,
    input.scrap
  ].join("|")}`;
}

function isCompletionReceiptParticipant(value: unknown): value is CompletionReceiptParticipant {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const participant = value as Partial<CompletionReceiptParticipant>;
  return (
    isNonEmptyString(participant.peerId) &&
    optionalString(participant.walletAddress) &&
    (participant.slotIndex === 0 || participant.slotIndex === 1 || participant.slotIndex === 2) &&
    isCompletionReceiptContribution(participant.contribution)
  );
}

function isCompletionReceiptContribution(value: unknown): value is CompletionReceiptContribution {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const contribution = value as Partial<CompletionReceiptContribution>;
  return (
    isNonNegativeInteger(contribution.damage) &&
    isNonNegativeInteger(contribution.objectiveSeconds) &&
    isNonNegativeInteger(contribution.revives) &&
    isNonNegativeInteger(contribution.scrap)
  );
}

function isCompletionReceiptClaimPayload(value: unknown): value is CompletionReceiptClaimPayload {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const payload = value as Partial<CompletionReceiptClaimPayload>;
  return (
    isNonEmptyString(payload.matchId) &&
    isNonEmptyString(payload.roomId) &&
    isNonEmptyString(payload.stageId) &&
    (payload.outcome === "cleared" || payload.outcome === "failed" || payload.outcome === "abandoned") &&
    Array.isArray(payload.participantIds) &&
    payload.participantIds.length >= 1 &&
    payload.participantIds.length <= 3 &&
    payload.participantIds.every(isNonEmptyString) &&
    isNonNegativeInteger(payload.totalScrap) &&
    isNonEmptyString(payload.memoHash)
  );
}

function isCanonicalParticipantOrder(participants: CompletionReceiptParticipant[]) {
  const participantIds = participants.map((participant) => participant.peerId);
  return participantIds.join("\u0000") === [...participantIds].sort((left, right) => left.localeCompare(right)).join("\u0000");
}

function normalizeSlotIndex(value: number): 0 | 1 | 2 {
  if (value === 1 || value === 2) {
    return value;
  }

  return 0;
}

function normalizeNonNegativeInteger(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function optionalString(value: unknown) {
  return value === undefined || typeof value === "string";
}

function optionalStringRecord(value: unknown) {
  if (value === undefined) {
    return true;
  }

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  return Object.values(value).every((entry) => typeof entry === "string");
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}
