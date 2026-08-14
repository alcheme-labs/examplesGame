import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/alcheme-livekit-two-players";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
const apiBaseUrl = (process.env.ALCHEME_API_BASE_URL ?? "http://127.0.0.1:4000/api/v1").replace(/\/+$/, "");
const externalAppId = process.env.ALCHEME_EXTERNAL_APP_ID ?? "last-ignition";
const roomType = process.env.ALCHEME_ROOM_TYPE ?? "party";
const testRoomId = `two-player-${Date.now().toString(36)}`;

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream"
  ]
});

const host = await createPlayerContext(browser, "host");
const guest = await createPlayerContext(browser, "guest");

try {
  await openGame(host.page);
  await openGame(guest.page);

  await host.page.evaluate("window.__orbitalFoundry.hostCoopRoom()");
  await guest.page.evaluate("window.__orbitalFoundry.joinCoopRoom()");

  await host.page.waitForFunction(
    "() => window.__orbitalFoundry.getSnapshot().voice?.remoteParticipantCount >= 1",
    { timeout: 15000 }
  );
  await guest.page.waitForFunction(
    "() => window.__orbitalFoundry.getSnapshot().voice?.remoteParticipantCount >= 1",
    { timeout: 15000 }
  );
  await host.page.waitForFunction(
    "() => document.querySelectorAll('[data-livekit-remote-audio]').length >= 1",
    { timeout: 15000 }
  );
  await guest.page.waitForFunction(
    "() => document.querySelectorAll('[data-livekit-remote-audio]').length >= 1",
    { timeout: 15000 }
  );

  const hostSnapshot = await host.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const guestSnapshot = await guest.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const hostAudioElements = await host.page.evaluate("document.querySelectorAll('[data-livekit-remote-audio]').length");
  const guestAudioElements = await guest.page.evaluate("document.querySelectorAll('[data-livekit-remote-audio]').length");
  const hostLiveKitAudio = await host.page.evaluate("window.__lastIgnitionLiveKitAudio ?? null");
  const guestLiveKitAudio = await guest.page.evaluate("window.__lastIgnitionLiveKitAudio ?? null");
  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({
      host: hostSnapshot,
      guest: guestSnapshot,
      hostAudioElements,
      guestAudioElements,
      hostLiveKitAudio,
      guestLiveKitAudio,
      hostConsole: host.consoleMessages,
      guestConsole: guest.consoleMessages
    }, null, 2)
  );
  await host.page.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await guest.page.screenshot({ path: `${artifactDir}/guest.png`, fullPage: true });

  assertEqual(hostSnapshot.voice?.status, "connected", "host voice status");
  assertEqual(guestSnapshot.voice?.status, "connected", "guest voice status");
  assertTruthy(hostAudioElements >= 1, "host has remote audio element");
  assertTruthy(guestAudioElements >= 1, "guest has remote audio element");

  console.log(JSON.stringify({
    ok: true,
    host: hostSnapshot.voice,
    guest: guestSnapshot.voice,
    hostAudioElements,
    guestAudioElements
  }, null, 2));
} finally {
  await host.context.close();
  await guest.context.close();
  await browser.close();
}

async function createPlayerContext(browser, label) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.grantPermissions(["microphone"], { origin: new URL(gameUrl).origin });
  await context.addInitScript("window.localStorage.clear()");
  const page = await context.newPage();
  const consoleMessages = [];
  page.on("console", (message) => {
    consoleMessages.push(`${label}:${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => {
    consoleMessages.push(`${label}:pageerror: ${error.message}`);
  });
  return { context, page, consoleMessages };
}

async function openGame(page) {
  const url = `${gameUrl.replace(/\/+$/, "")}/?voice=alcheme&alchemeApi=${encodeURIComponent(apiBaseUrl)}&alchemeApp=${encodeURIComponent(externalAppId)}&alchemeRoomType=${encodeURIComponent(roomType)}&alchemeRoomId=${encodeURIComponent(testRoomId)}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector("canvas", { state: "attached" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry)");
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
