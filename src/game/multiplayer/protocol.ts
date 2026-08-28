export const COOP_PROTOCOL_VERSION = 2;

export type SolanaCluster = "devnet" | "testnet" | "mainnet-beta" | "localnet";

export type CoopRole = "host" | "player";

export interface CoopPeer {
  id: string;
  role: CoopRole;
  walletAddress?: string;
  displayName?: string;
}

export interface CoopMatchSeed {
  matchId: string;
  stageId: string;
  createdAt: number;
  rngSeed: string;
  participantWallets?: Record<string, string>;
}

export interface CoopInputAction {
  tick: number;
  playerId: string;
  move: {
    x: number;
    y: number;
  };
  dash: boolean;
  confirm: boolean;
  sequence: number;
  sentAt: number;
}

export interface CoopSnapshot {
  tick: number;
  stageId: string;
  players: Array<{
    id: string;
    x: number;
    y: number;
    hull: number;
    heat: number;
  }>;
  objective: {
    kind: string;
    progress: number;
    isComplete: boolean;
  };
  scrap: number;
}

export interface CoopGameEntitySnapshot {
  id: string;
  kind: string;
  x: number;
  y: number;
  hull: number;
}

export interface CoopGamePlayerSnapshot {
  id: string;
  x: number;
  y: number;
  hull: number;
  heat: number;
  status: "alive" | "downed";
  reviveProgress: number;
}

export interface CoopGameObjectiveSnapshot {
  kind: string;
  progress: number;
  isComplete: boolean;
}

export interface CoopGameEvent {
  id: string;
  kind: "stage-start" | "stage-clear" | "player-downed" | "player-revived" | "run-ended";
  tick: number;
  payload: Record<string, string | number | boolean>;
}

export interface CoopGameSnapshot {
  schemaVersion: 2;
  tick: number;
  stageId: string;
  hostPeerId: string;
  players: CoopGamePlayerSnapshot[];
  enemies: CoopGameEntitySnapshot[];
  objective: CoopGameObjectiveSnapshot;
  scrap: number;
  events: CoopGameEvent[];
}

export interface CoopRunResult {
  stageId: string;
  outcome: "cleared" | "failed" | "abandoned";
  durationSeconds: number;
  scrap: number;
  completedAt: number;
  participants: string[];
}

interface CoopMessageBase {
  protocolVersion: typeof COOP_PROTOCOL_VERSION;
  matchId: string;
  sender: CoopPeer;
  sentAt: number;
}

export interface CoopHelloMessage extends CoopMessageBase {
  type: "hello";
  seed: CoopMatchSeed;
}

export interface CoopReadyMessage extends CoopMessageBase {
  type: "ready";
  ready: boolean;
}

export interface CoopRunStartMessage extends CoopMessageBase {
  type: "run-start";
  runId: string;
  stageId: string;
  startedAt: number;
}

export interface CoopInputMessage extends CoopMessageBase {
  type: "input";
  action: CoopInputAction;
}

export interface CoopSnapshotMessage extends CoopMessageBase {
  type: "snapshot";
  snapshot: CoopSnapshot;
}

export interface CoopGameSnapshotMessage extends CoopMessageBase {
  type: "game-snapshot";
  snapshot: CoopGameSnapshot;
}

export interface CoopResultMessage extends CoopMessageBase {
  type: "result";
  result: CoopRunResult;
  signature?: string;
}

export interface CoopErrorMessage extends CoopMessageBase {
  type: "error";
  code: "version-mismatch" | "match-closed" | "invalid-state" | "transport-error";
  message: string;
}

export interface CoopPingMessage extends CoopMessageBase {
  type: "ping";
  nonce: string;
}

export type CoopMessage =
  | CoopHelloMessage
  | CoopReadyMessage
  | CoopRunStartMessage
  | CoopInputMessage
  | CoopSnapshotMessage
  | CoopGameSnapshotMessage
  | CoopResultMessage
  | CoopErrorMessage
  | CoopPingMessage;

export function createCoopTopic(input: { cluster: SolanaCluster; matchId: string }) {
  return `/last-ignition/coop/${COOP_PROTOCOL_VERSION}/${input.cluster}/${sanitizeTopicSegment(input.matchId)}`;
}

export function createMatchId(seed = randomId()) {
  return `match-${sanitizeIdentifier(seed).slice(0, 48)}`;
}

export function createRngSeed(seed = randomId()) {
  return `rng-${sanitizeIdentifier(seed).slice(0, 48)}`;
}

export function encodeCoopMessage(message: CoopMessage) {
  if (!isCoopMessage(message)) {
    throw new Error("Invalid co-op message");
  }

  return JSON.stringify(message);
}

export function decodeCoopMessage(raw: string): CoopMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isCoopMessage(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function isCoopMessage(value: unknown): value is CoopMessage {
  if (!isObject(value)) {
    return false;
  }

  const base = value as Partial<CoopMessageBase> & { type?: unknown };

  if (
    base.protocolVersion !== COOP_PROTOCOL_VERSION ||
    !isNonEmptyString(base.matchId) ||
    !isCoopPeer(base.sender) ||
    !isNonNegativeNumber(base.sentAt) ||
    typeof base.type !== "string"
  ) {
    return false;
  }

  switch (base.type) {
    case "hello":
      return (
        isCoopMatchSeed((value as Partial<CoopHelloMessage>).seed) &&
        (value as Partial<CoopHelloMessage>).seed?.matchId === base.matchId
      );
    case "ready":
      return typeof (value as Partial<CoopReadyMessage>).ready === "boolean";
    case "run-start": {
      const message = value as Partial<CoopRunStartMessage>;
      return (
        isNonEmptyString(message.runId) &&
        isNonEmptyString(message.stageId) &&
        isNonNegativeNumber(message.startedAt)
      );
    }
    case "input":
      return isCoopInputAction((value as Partial<CoopInputMessage>).action);
    case "snapshot":
      return isCoopSnapshot((value as Partial<CoopSnapshotMessage>).snapshot);
    case "game-snapshot":
      return isCoopGameSnapshot((value as Partial<CoopGameSnapshotMessage>).snapshot);
    case "result":
      return (
        isCoopRunResult((value as Partial<CoopResultMessage>).result) &&
        optionalString((value as Partial<CoopResultMessage>).signature)
      );
    case "error":
      return (
        isKnownErrorCode((value as Partial<CoopErrorMessage>).code) &&
        typeof (value as Partial<CoopErrorMessage>).message === "string"
      );
    case "ping":
      return typeof (value as Partial<CoopPingMessage>).nonce === "string";
    default:
      return false;
  }
}

function isCoopPeer(value: unknown): value is CoopPeer {
  if (!isObject(value)) {
    return false;
  }

  const peer = value as Partial<CoopPeer>;
  return (
    isNonEmptyString(peer.id) &&
    (peer.role === "host" || peer.role === "player") &&
    optionalString(peer.walletAddress) &&
    optionalString(peer.displayName)
  );
}

function isCoopMatchSeed(value: unknown): value is CoopMatchSeed {
  if (!isObject(value)) {
    return false;
  }

  const seed = value as Partial<CoopMatchSeed>;
  return (
    isNonEmptyString(seed.matchId) &&
    isNonEmptyString(seed.stageId) &&
    isNonNegativeNumber(seed.createdAt) &&
    isNonEmptyString(seed.rngSeed) &&
    optionalStringRecord(seed.participantWallets)
  );
}

function isCoopInputAction(value: unknown): value is CoopInputAction {
  if (!isObject(value)) {
    return false;
  }

  const action = value as Partial<CoopInputAction>;
  return (
    isNonNegativeInteger(action.tick) &&
    isNonEmptyString(action.playerId) &&
    isMoveVector(action.move) &&
    typeof action.dash === "boolean" &&
    typeof action.confirm === "boolean" &&
    isNonNegativeInteger(action.sequence) &&
    isNonNegativeNumber(action.sentAt)
  );
}

function isCoopSnapshot(value: unknown): value is CoopSnapshot {
  if (!isObject(value)) {
    return false;
  }

  const snapshot = value as Partial<CoopSnapshot>;
  return (
    isNonNegativeInteger(snapshot.tick) &&
    isNonEmptyString(snapshot.stageId) &&
    Array.isArray(snapshot.players) &&
    snapshot.players.length >= 1 &&
    snapshot.players.length <= 3 &&
    snapshot.players.every(isSnapshotPlayer) &&
    isSnapshotObjective(snapshot.objective) &&
    isNonNegativeInteger(snapshot.scrap)
  );
}

function isCoopGameSnapshot(value: unknown): value is CoopGameSnapshot {
  if (!isObject(value)) {
    return false;
  }

  const snapshot = value as Partial<CoopGameSnapshot>;
  return (
    snapshot.schemaVersion === 2 &&
    isNonNegativeInteger(snapshot.tick) &&
    isNonEmptyString(snapshot.stageId) &&
    isNonEmptyString(snapshot.hostPeerId) &&
    Array.isArray(snapshot.players) &&
    snapshot.players.length >= 1 &&
    snapshot.players.length <= 3 &&
    snapshot.players.every(isGameSnapshotPlayer) &&
    Array.isArray(snapshot.enemies) &&
    snapshot.enemies.length <= 80 &&
    snapshot.enemies.every(isGameSnapshotEnemy) &&
    isGameSnapshotObjective(snapshot.objective) &&
    isNonNegativeInteger(snapshot.scrap) &&
    Array.isArray(snapshot.events) &&
    snapshot.events.length <= 20 &&
    snapshot.events.every(isGameSnapshotEvent)
  );
}

function isCoopRunResult(value: unknown): value is CoopRunResult {
  if (!isObject(value)) {
    return false;
  }

  const result = value as Partial<CoopRunResult>;
  return (
    isNonEmptyString(result.stageId) &&
    (result.outcome === "cleared" || result.outcome === "failed" || result.outcome === "abandoned") &&
    isNonNegativeNumber(result.durationSeconds) &&
    isNonNegativeInteger(result.scrap) &&
    isNonNegativeNumber(result.completedAt) &&
    Array.isArray(result.participants) &&
    result.participants.length > 0 &&
    result.participants.length <= 3 &&
    result.participants.every(isNonEmptyString)
  );
}

function isMoveVector(value: unknown): value is CoopInputAction["move"] {
  if (!isObject(value)) {
    return false;
  }

  const move = value as Partial<CoopInputAction["move"]>;
  return isFiniteNumber(move.x) && isFiniteNumber(move.y) && Math.abs(move.x) <= 1 && Math.abs(move.y) <= 1;
}

function isSnapshotPlayer(value: unknown): value is CoopSnapshot["players"][number] {
  if (!isObject(value)) {
    return false;
  }

  const player = value as Partial<CoopSnapshot["players"][number]>;
  return (
    isNonEmptyString(player.id) &&
    isFiniteNumber(player.x) &&
    isFiniteNumber(player.y) &&
    isNonNegativeNumber(player.hull) &&
    isNonNegativeNumber(player.heat)
  );
}

function isSnapshotObjective(value: unknown): value is CoopSnapshot["objective"] {
  if (!isObject(value)) {
    return false;
  }

  const objective = value as Partial<CoopSnapshot["objective"]>;
  return (
    isNonEmptyString(objective.kind) &&
    isNonNegativeNumber(objective.progress) &&
    typeof objective.isComplete === "boolean"
  );
}

function isGameSnapshotPlayer(value: unknown): value is CoopGamePlayerSnapshot {
  if (!isObject(value)) {
    return false;
  }

  const player = value as Partial<CoopGamePlayerSnapshot>;
  return (
    isNonEmptyString(player.id) &&
    isFiniteNumber(player.x) &&
    isFiniteNumber(player.y) &&
    isNonNegativeNumber(player.hull) &&
    isNonNegativeNumber(player.heat) &&
    (player.status === "alive" || player.status === "downed") &&
    isNonNegativeNumber(player.reviveProgress)
  );
}

function isGameSnapshotEnemy(value: unknown): value is CoopGameEntitySnapshot {
  if (!isObject(value)) {
    return false;
  }

  const enemy = value as Partial<CoopGameEntitySnapshot>;
  return (
    isNonEmptyString(enemy.id) &&
    isNonEmptyString(enemy.kind) &&
    isFiniteNumber(enemy.x) &&
    isFiniteNumber(enemy.y) &&
    isNonNegativeNumber(enemy.hull)
  );
}

function isGameSnapshotObjective(value: unknown): value is CoopGameObjectiveSnapshot {
  if (!isObject(value)) {
    return false;
  }

  const objective = value as Partial<CoopGameObjectiveSnapshot>;
  return (
    isNonEmptyString(objective.kind) &&
    isNonNegativeNumber(objective.progress) &&
    typeof objective.isComplete === "boolean"
  );
}

function isGameSnapshotEvent(value: unknown): value is CoopGameEvent {
  if (!isObject(value)) {
    return false;
  }

  const event = value as Partial<CoopGameEvent>;
  return (
    isNonEmptyString(event.id) &&
    (event.kind === "stage-start" ||
      event.kind === "stage-clear" ||
      event.kind === "player-downed" ||
      event.kind === "player-revived" ||
      event.kind === "run-ended") &&
    isNonNegativeInteger(event.tick) &&
    isGameEventPayload(event.payload)
  );
}

function isGameEventPayload(value: unknown): value is CoopGameEvent["payload"] {
  if (!isObject(value)) {
    return false;
  }

  return Object.values(value).every(
    (entry) => typeof entry === "string" || typeof entry === "number" || typeof entry === "boolean"
  );
}

function isKnownErrorCode(value: unknown): value is CoopErrorMessage["code"] {
  return (
    value === "version-mismatch" ||
    value === "match-closed" ||
    value === "invalid-state" ||
    value === "transport-error"
  );
}

function sanitizeTopicSegment(value: string) {
  return normalizeSegment(value) || "unknown";
}

function sanitizeIdentifier(value: string) {
  const sanitized = normalizeSegment(value);
  return sanitized.length > 0 ? sanitized : randomId();
}

function optionalString(value: unknown) {
  return value === undefined || typeof value === "string";
}

function optionalStringRecord(value: unknown) {
  if (value === undefined) {
    return true;
  }

  if (!isObject(value) || Array.isArray(value)) {
    return false;
  }

  return Object.entries(value).every(([key, entry]) => isNonEmptyString(key) && typeof entry === "string");
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function normalizeSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}

function randomId() {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && "randomUUID" in cryptoApi) {
    return cryptoApi.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
