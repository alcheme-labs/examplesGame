import type { createAlchemeCommunityGateway } from "./alchemeCommunityGateway";
import type { createGameRealtimeGateway } from "./gameRealtimeGateway";
import type { createPlayerSessionStore } from "./playerSessions";
import type { createThinAppServer } from "./thinAppServer";

type CommunityGateway = ReturnType<typeof createAlchemeCommunityGateway>;
type GameRealtimeGateway = ReturnType<typeof createGameRealtimeGateway>;
type PlayerSessions = ReturnType<typeof createPlayerSessionStore>;
type ThinAppServer = ReturnType<typeof createThinAppServer>;

export interface GamePublicConfig {
  alcheme: {
    enabled: boolean;
    externalAppId: string;
    roomType: string;
    primaryCircleId: number;
    publicApiBaseUrl: string;
    appRoomClaimEndpoint: string;
  };
}

export interface GameApiServerOptions {
  publicOrigin: string;
  publicConfig: GamePublicConfig;
  playerSessions: PlayerSessions;
  thinServer: ThinAppServer;
  realtimeGateway: Pick<GameRealtimeGateway, "issueTicket">;
  communityGateway: Pick<
    CommunityGateway,
    "submitRunExperience" | "submitCommunityPost" | "submitMessageSourceMaterials" | "fetchAcceptedKnowledge"
  >;
}

const THIN_SERVER_ROUTES = new Set([
  "GET /api/rooms",
  "POST /api/rooms/create",
  "POST /api/rooms/join",
  "POST /api/rooms/leave",
  "POST /api/alcheme-room-claim"
]);

export function createGameApiServer(options: GameApiServerOptions) {
  return {
    async handleRequest(request: Request): Promise<Response | null> {
      const url = new URL(request.url);
      if (!url.pathname.startsWith("/api/")) {
        return null;
      }
      try {
        assertAllowedOrigin(request, options.publicOrigin);

        if (request.method === "GET" && url.pathname === "/api/health") {
          return jsonResponse({
            ok: true,
            service: "last-ignition",
            alcheme: {
              enabled: options.publicConfig.alcheme.enabled,
              externalAppId: options.publicConfig.alcheme.externalAppId,
              primaryCircleId: options.publicConfig.alcheme.primaryCircleId
            }
          });
        }
        if (request.method === "GET" && url.pathname === "/api/config") {
          return jsonResponse(options.publicConfig);
        }
        if (request.method === "POST" && url.pathname === "/api/player-session/challenge") {
          const body = await readJsonObject(request);
          return jsonResponse(options.playerSessions.issueChallenge(readString(body.walletPubkey)), 201);
        }
        if (request.method === "POST" && url.pathname === "/api/player-session/verify") {
          const body = await readJsonObject(request);
          return jsonResponse(options.playerSessions.verifyChallenge({
            challengeId: readString(body.challengeId),
            walletPubkey: readString(body.walletPubkey),
            signature: readString(body.signature)
          }), 201);
        }
        if (request.method === "GET" && url.pathname === "/api/player-session") {
          return jsonResponse({ session: options.playerSessions.getRequestSession(request) });
        }
        if (request.method === "POST" && url.pathname === "/api/rooms/realtime-ticket") {
          assertExactOrigin(request, options.publicOrigin);
          const session = options.playerSessions.getRequestSession(request);
          const body = await readJsonObject(request);
          const roomId = readString(body.roomId);
          const member = options.thinServer.getRoomMember(roomId, session.walletPubkey);
          return jsonResponse(options.realtimeGateway.issueTicket({ roomId, member }), 201);
        }

        const thinRoute = `${request.method} ${url.pathname}`;
        if (THIN_SERVER_ROUTES.has(thinRoute)) {
          return await options.thinServer.handleRequest(request);
        }

        if (request.method === "POST" && url.pathname === "/api/community/experiences") {
          const session = options.playerSessions.getRequestSession(request);
          const body = await readJsonObject(request);
          const result = await options.communityGateway.submitRunExperience({
            walletPubkey: session.walletPubkey,
            roomId: readOptionalString(body.roomId),
            stageId: readString(body.stageId),
            title: readString(body.title),
            lesson: readString(body.lesson),
            receiptId: readString(body.receiptId)
          });
          return jsonResponse(result, 201);
        }
        if (request.method === "POST" && url.pathname === "/api/community/posts") {
          const session = options.playerSessions.getRequestSession(request);
          const body = await readJsonObject(request);
          const result = await options.communityGateway.submitCommunityPost({
            walletPubkey: session.walletPubkey,
            text: readString(body.text),
            clientPostId: readString(body.clientPostId)
          });
          return jsonResponse(result, 201);
        }
        if (request.method === "POST" && url.pathname === "/api/community/message-source-materials") {
          assertExactOrigin(request, options.publicOrigin);
          const session = options.playerSessions.getRequestSession(request);
          const body = await readJsonObject(request);
          const result = await options.communityGateway.submitMessageSourceMaterials({
            walletPubkey: session.walletPubkey,
            roomId: readString(body.roomId),
            envelopeIds: readStringArray(body.envelopeIds)
          });
          return jsonResponse(result, result.ok ? 201 : 207);
        }
        if (request.method === "POST" && url.pathname === "/api/community/context") {
          await readJsonObject(request);
          return jsonResponse(await options.communityGateway.fetchAcceptedKnowledge());
        }

        return jsonResponse({ error: "route_not_found", message: "Route not found." }, 404);
      } catch (error) {
        return errorResponse(error);
      }
    }
  };
}

function assertAllowedOrigin(request: Request, publicOrigin: string) {
  if (request.method === "GET" || request.method === "HEAD") {
    return;
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== publicOrigin) {
    throw apiError(403, "request_origin_forbidden", "Request origin is not allowed.");
  }
}

function assertExactOrigin(request: Request, publicOrigin: string) {
  if (request.headers.get("origin") !== publicOrigin) {
    throw apiError(403, "request_origin_required", "Exact request origin is required.");
  }
}

async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw apiError(415, "json_content_type_required", "Content-Type must be application/json.");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw apiError(400, "invalid_json", "Request body must be valid JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw apiError(400, "json_object_required", "Request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

function readString(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    throw apiError(400, "required_string_missing", "A required string is missing.");
  }
  return value.trim();
}

function readOptionalString(value: unknown) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  return readString(value);
}

function readStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    throw apiError(400, "string_array_required", "A string array is required.");
  }
  return value.map(readString);
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function errorResponse(error: unknown) {
  const candidate = error as { status?: unknown; code?: unknown; message?: unknown } | null;
  const status = typeof candidate?.status === "number" && candidate.status >= 400 && candidate.status < 600
    ? candidate.status
    : 500;
  const code = typeof candidate?.code === "string" ? candidate.code : "game_api_error";
  const message = status < 500 && typeof candidate?.message === "string"
    ? candidate.message
    : "Game service failed.";
  return jsonResponse({ error: code, message }, status);
}

function apiError(status: number, code: string, message: string) {
  const error = new Error(message) as Error & { status: number; code: string };
  error.status = status;
  error.code = code;
  return error;
}
