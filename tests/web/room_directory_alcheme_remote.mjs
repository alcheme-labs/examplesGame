import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/room-directory-alcheme-remote";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
const apiBaseUrl = (process.env.ALCHEME_API_BASE_URL ?? "http://127.0.0.1:4000/api/v1").replace(/\/+$/, "");
const adminToken = process.env.ALCHEME_EXTERNAL_APP_ADMIN_TOKEN ?? "local-external-app-admin";
const externalAppId = process.env.ALCHEME_EXTERNAL_APP_ID ?? "last-ignition";
const roomType = process.env.ALCHEME_ROOM_TYPE ?? "party";

await mkdir(artifactDir, { recursive: true });
await registerSandboxExternalApp();

const browser = await chromium.launch({ headless: true });
const host = await createContext("host");
const guest = await createContext("guest");

try {
  await openGame(host.page);
  await host.page.click("#room-create-button");
  await host.page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.role === 'host'");
  const hostRoomId = await host.page.$eval("#room-code-input", (input) => input.value);
  await host.page.waitForFunction(
    (roomId) => /1[/-]3/.test(document.querySelector(`[data-room-id="${roomId}"]`)?.textContent ?? ""),
    hostRoomId,
    { timeout: 12000 }
  );

  await openGame(guest.page);
  await guest.page.click("#room-refresh-button");
  await guest.page.waitForFunction(
    (roomId) => /1[/-]3/.test(document.querySelector(`[data-room-id="${roomId}"]`)?.textContent ?? ""),
    hostRoomId,
    { timeout: 15000 }
  );
  await guest.page.click(`[data-room-id="${hostRoomId}"]`);
  await guest.page.waitForFunction(
    (roomId) => window.__orbitalFoundry.getSnapshot().coop?.role === "guest" &&
      window.__orbitalFoundry.getSnapshot().coop?.roomId === roomId,
    hostRoomId,
    { timeout: 15000 }
  );

  const hostSnapshot = await host.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const guestSnapshot = await guest.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const hostLobbyText = await host.page.locator("#room-lobby").innerText();
  const guestLobbyText = await guest.page.locator("#room-lobby").innerText();
  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({
      hostRoomId,
      hostSnapshot,
      guestSnapshot,
      hostLobbyText,
      guestLobbyText,
      hostConsole: host.consoleMessages,
      guestConsole: guest.consoleMessages
    }, null, 2)
  );
  await host.page.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await guest.page.screenshot({ path: `${artifactDir}/guest.png`, fullPage: true });

  assertEqual(guestSnapshot.coop?.roomId, hostRoomId, "guest joined remote directory room");
  assertTruthy(guestLobbyText.includes(hostRoomId), "guest lobby includes remote room id");
  assertTruthy(/1[/-]3/.test(guestLobbyText), "guest remote room shows presence count");
  assertTruthy(!guestLobbyText.includes("Remote room list unavailable"), "guest remote list is available");

  console.log(JSON.stringify({ ok: true, hostRoomId, guest: guestSnapshot.coop }, null, 2));
} finally {
  await host.context.close();
  await guest.context.close();
  await browser.close();
}

async function createContext(label) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 980 } });
  await context.addInitScript("window.localStorage.clear(); window.sessionStorage.clear();");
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
  const url = `${gameUrl.replace(/\/+$/, "")}/?voice=alcheme&alchemeVoiceProvider=stub&alchemeApi=${encodeURIComponent(apiBaseUrl)}&alchemeApp=${encodeURIComponent(externalAppId)}&alchemeRoomType=${encodeURIComponent(roomType)}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector("canvas", { state: "attached" });
  await page.waitForSelector("#room-lobby", { state: "attached" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry)");
  await page.click("#start-multiplayer-button");
  await page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
}

async function registerSandboxExternalApp() {
  const existing = await fetch(`${apiBaseUrl}/external-apps/${encodeURIComponent(externalAppId)}`);
  if (existing.ok) {
    return;
  }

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
    throw new Error(`ExternalApp registration failed: ${response.status} ${await response.text()}`);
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
