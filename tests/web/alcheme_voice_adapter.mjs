import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/alcheme-voice-adapter";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
const roomKey = "external:last-ignition:party:coop-restore-ring";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.addInitScript("window.localStorage.clear()");
const page = await context.newPage();
const apiCalls = [];

await page.route("**/__alcheme/api/v1/**", async (route) => {
  const request = route.request();
  const body = request.postDataJSON();
  apiCalls.push({
    url: request.url(),
    method: request.method(),
    body
  });

  if (request.url().endsWith("/communication/rooms/resolve")) {
    await fulfillJson(route, { room: { roomKey } });
    return;
  }

  if (request.url().endsWith(`/communication/rooms/${encodeURIComponent(roomKey)}/members`)) {
    await fulfillJson(route, { member: { walletPubkey: body.walletPubkey, roomKey } });
    return;
  }

  if (request.url().endsWith("/communication/sessions")) {
    await fulfillJson(route, { communicationAccessToken: "comm-token" });
    return;
  }

  if (request.method() === "GET" && request.url().endsWith(`/communication/rooms/${encodeURIComponent(roomKey)}/messages?limit=25`)) {
    await fulfillJson(route, { messages: [] });
    return;
  }

  if (request.method() === "POST" && request.url().endsWith(`/communication/rooms/${encodeURIComponent(roomKey)}/messages`)) {
    await fulfillJson(route, {
      message: {
        envelopeId: "message-1",
        roomKey,
        senderPubkey: body.senderPubkey,
        senderHandle: body.senderHandle,
        text: body.text,
        clientTimestamp: body.clientTimestamp,
        lamport: 1
      }
    });
    return;
  }

  if (request.url().endsWith("/voice/sessions")) {
    await fulfillJson(route, {
      session: {
        id: "voice_1",
        roomKey,
        provider: "livekit",
        providerRoomId: "alcheme_voice_1",
        status: "active"
      }
    });
    return;
  }

  if (request.url().endsWith("/voice/sessions/voice_1/token")) {
    await fulfillJson(route, {
      token: {
        provider: "livekit",
        url: "wss://voice.example.test",
        token: "provider-token",
        providerRoomId: "alcheme_voice_1",
        canPublishAudio: true,
        canSubscribe: true
      }
    });
    return;
  }

  await route.fulfill({ status: 404, body: "unexpected Alcheme route" });
});

await page.goto(gameUrl, { waitUntil: "domcontentloaded" });
await page.waitForLoadState("networkidle");
await page.waitForSelector("canvas", { state: "attached" });
await page.waitForFunction("() => Boolean(window.__orbitalFoundry)");

const apiBaseUrl = `${gameUrl.replace(/\/+$/, "")}/__alcheme/api/v1`;
await page.evaluate(async (apiBaseUrl) => {
  await window.__orbitalFoundry.enableAlchemeVoice({
    apiBaseUrl,
    externalAppId: "last-ignition",
    roomType: "party",
    providerMode: "stub"
  });
}, apiBaseUrl);
await page.evaluate("window.__orbitalFoundry.hostCoopRoom()");

const snapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
assertEqual(snapshot.coop.role, "host", "co-op role");
assertEqual(snapshot.voice.provider, "livekit", "voice provider");
assertEqual(snapshot.voice.status, "connected", "voice status");
assertEqual(snapshot.voice.roomId, snapshot.coop.roomId, "voice room id");
assertEqual(snapshot.voice.participantCount, 1, "voice participant count");

const resolveCall = apiCalls.find((call) => call.url.endsWith("/communication/rooms/resolve"));
assertEqual(resolveCall?.body.externalAppId, "last-ignition", "external app id");
assertEqual(resolveCall?.body.roomType, "party", "room type");
assertEqual(resolveCall?.body.externalRoomId, "coop-restore-ring", "external room id");
assertTruthy(resolveCall?.body.walletPubkey, "wallet pubkey");

const memberCall = apiCalls.find((call) => call.url.includes("/communication/rooms/") && call.url.endsWith("/members"));
assertEqual(memberCall?.body.walletPubkey, resolveCall?.body.walletPubkey, "member wallet pubkey");

const sessionCall = apiCalls.find((call) => call.url.endsWith("/communication/sessions"));
assertTruthy(sessionCall?.body.signedMessage?.startsWith("alcheme-communication-session:"), "signed session message");
assertTruthy(sessionCall?.body.signature, "session signature");

await page.evaluate("window.__orbitalFoundry.toggleVoiceMute()");
const muted = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
assertEqual(muted.voice.isMuted, true, "muted state");

await page.evaluate("window.__orbitalFoundry.sendAlchemeChatMessage('Right gate stable.')");
const chatted = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
assertEqual(chatted.chat.status, "connected", "chat status");
assertEqual(chatted.chat.messages.at(-1)?.text, "Right gate stable.", "chat message text");

const messageCall = apiCalls.find((call) => call.method === "POST" && call.url.endsWith(`/communication/rooms/${encodeURIComponent(roomKey)}/messages`));
assertEqual(messageCall?.body.text, "Right gate stable.", "text message body");
assertTruthy(messageCall?.body.signedMessage?.startsWith("alcheme-communication-message:"), "signed text message");

await page.screenshot({ path: `${artifactDir}/connected.png`, fullPage: true });
await context.close();
await browser.close();

async function fulfillJson(route, body) {
  await route.fulfill({
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
}

function assertTruthy(value, label) {
  if (!value) {
    throw new Error(`${label}: expected truthy value`);
  }
}
