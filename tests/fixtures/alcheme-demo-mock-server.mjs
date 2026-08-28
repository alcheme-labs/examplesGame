import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const host = process.env.MOCK_HOST ?? "127.0.0.1";
const port = Number(process.env.MOCK_PORT ?? 4010);
const allowedOrigin = process.env.GAME_ORIGIN ?? "http://127.0.0.1:4174";
const messagesByRoom = new Map();
const sourceMaterials = new Map();
const roomSourceMaterialCapability = new Map();
const contributionWalletsByRoom = new Map();
let lamport = 0;
let sourceId = 900;

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${host}:${port}`);
  applyCors(request, response);
  if (request.method === "OPTIONS") {
    response.writeHead(204).end();
    return;
  }

  try {
    if (request.method === "GET" && url.pathname === "/__state") {
      json(response, 200, {
        rooms: Object.fromEntries(messagesByRoom),
        sourceMaterials: Array.from(sourceMaterials.values()),
        contributionWallets: Object.fromEntries(
          Array.from(contributionWalletsByRoom, ([roomKey, wallets]) => [roomKey, Array.from(wallets)])
        )
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/v1/communication/rooms/resolve") {
      const body = await readJson(request);
      const roomKey = `external:${body.externalAppId}:${body.roomType}:${body.externalRoomId}`;
      messagesByRoom.set(roomKey, messagesByRoom.get(roomKey) ?? []);
      if (body.metadata?.capabilities?.sourceMaterialSubmission === true) {
        roomSourceMaterialCapability.set(roomKey, true);
      }
      json(response, 200, { room: { roomKey } });
      return;
    }

    const memberMatch = url.pathname.match(/^\/api\/v1\/communication\/rooms\/(.+)\/members$/);
    if (request.method === "POST" && memberMatch) {
      const body = await readJson(request);
      json(response, 200, {
        member: {
          roomKey: decodeURIComponent(memberMatch[1]),
          walletPubkey: body.walletPubkey
        }
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/v1/communication/sessions") {
      const body = await readJson(request);
      if (body.contributionGrant) {
        if (roomSourceMaterialCapability.get(body.roomKey) !== true) {
          json(response, 403, { error: "contribution_grant_capability_required" });
          return;
        }
        const wallets = contributionWalletsByRoom.get(body.roomKey) ?? new Set();
        wallets.add(body.walletPubkey);
        contributionWalletsByRoom.set(body.roomKey, wallets);
      }
      const token = `communication-${randomUUID()}`;
      json(response, 201, {
        id: randomUUID(),
        roomKey: body.roomKey,
        communicationAccessToken: token
      });
      return;
    }

    const messageMatch = url.pathname.match(/^\/api\/v1\/communication\/rooms\/(.+)\/messages$/);
    if (messageMatch && request.method === "GET") {
      const roomKey = decodeURIComponent(messageMatch[1]);
      json(response, 200, { messages: messagesByRoom.get(roomKey) ?? [] });
      return;
    }
    if (messageMatch && request.method === "POST") {
      const roomKey = decodeURIComponent(messageMatch[1]);
      const body = await readJson(request);
      const message = {
        envelopeId: `message-${randomUUID()}`,
        senderPubkey: body.senderPubkey,
        senderHandle: body.senderHandle ?? null,
        text: body.text,
        metadata: body.metadata ?? null,
        clientTimestamp: body.clientTimestamp ?? new Date().toISOString(),
        lamport: ++lamport
      };
      const messages = messagesByRoom.get(roomKey) ?? [];
      messages.push(message);
      messagesByRoom.set(roomKey, messages);
      json(response, 201, { message });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/v1/voice/sessions") {
      const body = await readJson(request);
      json(response, 201, { session: { id: `voice-${randomUUID()}`, roomKey: body.roomKey } });
      return;
    }
    const voiceTokenMatch = url.pathname.match(/^\/api\/v1\/voice\/sessions\/([^/]+)\/token$/);
    if (request.method === "POST" && voiceTokenMatch) {
      json(response, 201, {
        token: {
          provider: "livekit",
          url: "wss://voice.mock.invalid",
          token: "stub-token",
          providerRoomId: voiceTokenMatch[1],
          canPublishAudio: true,
          canSubscribe: true
        }
      });
      return;
    }

    const statusMatch = url.pathname.match(/^\/api\/v1\/external-apps\/([^/]+)\/source-materials\/status$/);
    if (request.method === "GET" && statusMatch) {
      const key = `${url.searchParams.get("originType")}:${url.searchParams.get("originRef")}`;
      const stored = sourceMaterials.get(key);
      if (!stored) {
        json(response, 404, { error: "source_material_not_found" });
        return;
      }
      json(response, 200, { status: stored });
      return;
    }
    const sourceMatch = url.pathname.match(/^\/api\/v1\/external-apps\/([^/]+)\/source-materials$/);
    if (request.method === "POST" && sourceMatch) {
      const body = await readJson(request);
      const sourceMessage = (messagesByRoom.get(body.roomKey) ?? []).find(
        (message) => message.envelopeId === body.originRef
      );
      if (!sourceMessage) {
        json(response, 404, { error: "communication_message_not_found" });
        return;
      }
      if (!contributionWalletsByRoom.get(body.roomKey)?.has(sourceMessage.senderPubkey)) {
        json(response, 403, { error: "communication_contribution_grant_required" });
        return;
      }
      const material = {
        id: ++sourceId,
        externalAppId: sourceMatch[1],
        circleId: body.targetCircleId,
        originType: body.originType,
        originRef: body.originRef,
        roomKey: body.roomKey,
        lifecycleStatus: body.requestedLifecycleStatus ?? "submitted",
        statusGroup: "review_queue",
        canAppearInKnowledgeContext: false,
        evidencePrivacyClass: body.evidencePrivacyClass,
        claimDigestRecorded: true,
        updatedAt: new Date().toISOString()
      };
      sourceMaterials.set(`${body.originType}:${body.originRef}`, material);
      json(response, 201, {
        ok: true,
        sourceMaterialId: material.id,
        lifecycleStatus: material.lifecycleStatus,
        circleId: material.circleId
      });
      return;
    }

    if (request.method === "POST" && url.pathname.endsWith("/knowledge-context")) {
      json(response, 200, {
        ok: true,
        circleId: 247,
        roomKey: "external:last-ignition:party:community-public",
        scope: {
          appId: "last-ignition",
          circleId: 247,
          roomKey: "external:last-ignition:party:community-public",
          appScoped: true,
          userScoped: false,
          user: null
        },
        items: [],
        emptyReason: "no_accepted_knowledge",
        cache: { ttlSec: 60 },
        disclaimer: { notEndorsement: true, operatorResponsible: true }
      });
      return;
    }

    json(response, 404, { error: "mock_route_not_found", path: url.pathname });
  } catch (error) {
    json(response, 500, { error: "mock_error", message: error instanceof Error ? error.message : String(error) });
  }
});

server.listen(port, host, () => {
  console.log(JSON.stringify({ ok: true, url: `http://${host}:${port}` }));
});

function applyCors(request, response) {
  const origin = request.headers.origin;
  if (origin === allowedOrigin) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
  }
  response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function json(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(body));
}
