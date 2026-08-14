import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/alcheme-livekit-local";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
const apiBaseUrl = (process.env.ALCHEME_API_BASE_URL ?? "http://127.0.0.1:4000/api/v1").replace(/\/+$/, "");
const adminToken = process.env.ALCHEME_EXTERNAL_APP_ADMIN_TOKEN ?? "local-external-app-admin";
const externalAppId = process.env.ALCHEME_EXTERNAL_APP_ID ?? "last-ignition";
const roomType = process.env.ALCHEME_ROOM_TYPE ?? "party";

await mkdir(artifactDir, { recursive: true });

await registerSandboxExternalApp();
await assertVoiceHealth();

const browser = await chromium.launch({
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream"
  ]
});
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.grantPermissions(["microphone"], { origin: new URL(gameUrl).origin });
await context.addInitScript("window.localStorage.clear()");
const page = await context.newPage();
const consoleMessages = [];
const pageErrors = [];

page.on("console", (message) => {
  consoleMessages.push(`${message.type()}: ${message.text()}`);
});
page.on("pageerror", (error) => {
  pageErrors.push(error.message);
});

try {
  const url = `${gameUrl.replace(/\/+$/, "")}/?voice=alcheme&alchemeApi=${encodeURIComponent(apiBaseUrl)}&alchemeApp=${encodeURIComponent(externalAppId)}&alchemeRoomType=${encodeURIComponent(roomType)}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector("canvas", { state: "attached" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry)");
  await page.evaluate("window.__orbitalFoundry.hostCoopRoom()");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().voice?.status === 'connected'", { timeout: 15000 });

  const snapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  await page.evaluate("window.__orbitalFoundry.toggleVoiceMute()");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().voice?.isMuted === true", { timeout: 10000 });
  const muted = await page.evaluate("window.__orbitalFoundry.getSnapshot()");

  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({ snapshot, muted, consoleMessages, pageErrors }, null, 2)
  );
  await page.screenshot({ path: `${artifactDir}/connected.png`, fullPage: true });

  assertEqual(snapshot.voice?.provider, "livekit", "voice provider");
  assertEqual(snapshot.voice?.status, "connected", "voice status");
  assertTruthy(snapshot.voice?.participantCount >= 1, "voice participant count");
  assertEqual(muted.voice?.isMuted, true, "muted state");

  console.log(JSON.stringify({ ok: true, voice: snapshot.voice, muted: muted.voice }, null, 2));
} catch (error) {
  await writeFile(
    `${artifactDir}/failure.json`,
    JSON.stringify({ error: error instanceof Error ? error.message : String(error), consoleMessages, pageErrors }, null, 2)
  );
  throw error;
} finally {
  await context.close();
  await browser.close();
}

async function registerSandboxExternalApp() {
  const origin = new URL(gameUrl).origin;
  const allowedOrigins = Array.from(new Set([origin, "http://127.0.0.1:4173", "http://localhost:4173"]));
  const response = await fetch(`${apiBaseUrl}/external-apps`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-external-app-admin-token": adminToken
    },
    body: JSON.stringify({
      id: externalAppId,
      name: "Last Ignition",
      ownerPubkey: "11111111111111111111111111111111",
      allowedOrigins,
      claimAuthMode: "wallet_only_dev",
      status: "active",
      config: {
        environment: "sandbox",
        reviewLevel: "sandbox",
        category: "game"
      }
    })
  });

  if (!response.ok) {
    const body = await response.text();
    if (response.status === 401 && body.includes("missing_external_app_admin_token")) {
      const existing = await fetch(`${apiBaseUrl}/external-apps/${encodeURIComponent(externalAppId)}`);
      if (existing.ok) {
        return;
      }
    }
    throw new Error(`ExternalApp registration failed: ${response.status} ${body}`);
  }
}

async function assertVoiceHealth() {
  const response = await fetch(`${apiBaseUrl}/voice/health`);
  if (!response.ok) {
    throw new Error(`voice health failed: ${response.status} ${await response.text()}`);
  }
  const body = await response.json();
  if (body?.health?.healthy !== true) {
    throw new Error(`voice provider unhealthy: ${JSON.stringify(body.health)}`);
  }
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
