export const GAME_REALTIME_PATH = "/api/rooms/realtime";
export const GAME_REALTIME_PROTOCOL = "last-ignition-coop-v2";
export const GAME_REALTIME_TICKET_PROTOCOL_PREFIX = "last-ignition-ticket.";

export interface GameRealtimeIdentity {
  roomId: string;
  peerId: string;
  role: "host" | "player";
  displayName: string;
}

export interface GameRealtimePeer {
  peerId: string;
  role: "host" | "player";
  displayName: string;
}

export type GameRealtimeControlMessage =
  | ({ type: "welcome" } & GameRealtimeIdentity)
  | { type: "presence"; roomId: string; peers: GameRealtimePeer[] }
  | { type: "room-closed"; roomId: string; reason: "host-disconnected" };

export interface GameRealtimeTicketResponse {
  ticket: string;
  expiresAt: string;
  roomId: string;
  peerId: string;
  role: "host" | "player";
  path: string;
  protocol: string;
}

export function parseGameRealtimeControlMessage(value: unknown): GameRealtimeControlMessage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const message = value as Record<string, unknown>;
  if (message.type === "welcome") {
    return isIdentity(message) ? message as unknown as GameRealtimeControlMessage : null;
  }
  if (message.type === "presence") {
    return typeof message.roomId === "string" && Array.isArray(message.peers) && message.peers.every(isPeer)
      ? message as unknown as GameRealtimeControlMessage
      : null;
  }
  if (message.type === "room-closed") {
    return typeof message.roomId === "string" && message.reason === "host-disconnected"
      ? message as unknown as GameRealtimeControlMessage
      : null;
  }
  return null;
}

function isIdentity(value: Record<string, unknown>) {
  return typeof value.roomId === "string" && isPeer(value);
}

function isPeer(value: unknown): value is GameRealtimePeer {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const peer = value as Record<string, unknown>;
  return (
    typeof peer.peerId === "string" &&
    peer.peerId.length > 0 &&
    (peer.role === "host" || peer.role === "player") &&
    typeof peer.displayName === "string"
  );
}
