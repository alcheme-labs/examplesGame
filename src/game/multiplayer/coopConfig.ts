export const COOP_PLAYER_LIMIT = 3;
export const COOP_INPUT_HZ = 20;
export const COOP_SNAPSHOT_HZ = 12;
export const COOP_RELIABLE_EVENT_HZ = 2;

export const COOP_TOPICS = {
  input: "last-ignition:input:v1",
  snapshot: "last-ignition:snapshot:v1",
  event: "last-ignition:event:v1",
  receipt: "last-ignition:receipt:v1"
} as const;

export type CoopRunMode = "solo" | "websocket" | "broadcast" | "livekit";

export type CoopTransportMode = CoopRunMode | "shell";

export function normalizeCoopTransportMode(value: string | null | undefined): CoopTransportMode {
  if (value === "relay") return "websocket";
  if (value === "solo" || value === "websocket" || value === "broadcast" || value === "livekit" || value === "shell") {
    return value;
  }
  return "websocket";
}

export function isCoopPlayerLimitAllowed(count: number) {
  return Number.isInteger(count) && count >= 1 && count <= COOP_PLAYER_LIMIT;
}
