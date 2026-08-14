import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-livekit-data-local";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
const roomKey = "external:last-ignition:party:room-livekit-data";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.route("**/__alcheme/api/v1/**", async (route) => {
    const request = route.request();
    const body = request.postDataJSON();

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

    if (request.method() === "GET" && request.url().endsWith(`/communication/rooms/${encodeURIComponent(roomKey)}/messages?limit=25`)) {
      await fulfillJson(route, { messages: [] });
      return;
    }

    await route.fulfill({ status: 404, body: "unexpected Alcheme route" });
  });

  await page.goto(`${gameUrl}?voice=alcheme&alchemeVoiceProvider=stub&coopTransport=livekit&alchemeApi=${encodeURIComponent(`${gameUrl.replace(/\/+$/, "")}/__alcheme/api/v1`)}&alchemeRoomId=room-livekit-data`, {
    waitUntil: "networkidle"
  });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.hostCoopRoom)");
  await page.click("#room-create-button");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.role === 'host'");

  const snapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const statusText = await page.$eval("#room-lobby-status", (element) => element.textContent || element.value || "");
  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ snapshot, statusText }, null, 2));

  if (snapshot.sync?.dataChannelStatus === "unavailable") {
    if (/Synced co-op: LiveKit data/.test(statusText)) {
      throw new Error("UI claimed LiveKit synced co-op while data channel was unavailable");
    }
    console.log(JSON.stringify({ ok: true, skipped: "livekit data unavailable" }, null, 2));
  } else {
    if (snapshot.sync?.dataChannelStatus !== "available") {
      throw new Error(`unexpected LiveKit data status: ${JSON.stringify(snapshot.sync)}`);
    }

    if (snapshot.sync.mode !== "livekit" || snapshot.sync.status !== "connected") {
      throw new Error(`LiveKit data channel did not connect: ${JSON.stringify(snapshot.sync)}`);
    }

    console.log(JSON.stringify({ ok: true, sync: snapshot.sync }, null, 2));
  }
} finally {
  await browser.close();
}

async function fulfillJson(route, body) {
  await route.fulfill({
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}
