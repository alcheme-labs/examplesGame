import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/room-lobby-shell";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 980 } });
const host = await createPage(context, "host");
const guest = await createPage(context, "guest");

try {
  await openGame(host.page, gameUrl);
  await host.page.click("#start-multiplayer-button");
  await host.page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
  await host.page.click("#room-create-button");
  await host.page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.role === 'host'");

  const hostRoomId = await host.page.$eval("#room-code-input", (input) => input.value);
  assertTruthy(hostRoomId, "host room id");
  await host.page.waitForSelector(`[data-room-id="${hostRoomId}"]`);
  const hostRoomCardText = await host.page.locator(`[data-room-id="${hostRoomId}"]`).innerText();
  assertTruthy(/K-27|Host|房主/.test(hostRoomCardText), "host room card shows who created the room");
  assertTruthy(/1-1|Pressureless|失压/.test(hostRoomCardText), "host room card shows selected stage identity");
  assertTruthy(/1\/3|1-3|1 of 3/.test(hostRoomCardText), "host room card shows player count");

  await host.page.fill("#room-search-input", "K-27");
  await host.page.waitForFunction(
    (roomId) => document.querySelector(`[data-room-id="${roomId}"]`)?.textContent?.includes("K-27"),
    hostRoomId
  );
  await host.page.fill("#room-search-input", "no such room");
  await host.page.waitForFunction(() => /No matching|没有匹配|无匹配/.test(document.querySelector("#room-list")?.textContent ?? ""));
  await host.page.fill("#room-search-input", "");
  await host.page.waitForSelector(`[data-room-id="${hostRoomId}"]`);

  const guestUrl = `${gameUrl.replace(/\/+$/, "")}/?alchemeRoomId=${encodeURIComponent(hostRoomId)}`;
  await openGame(guest.page, guestUrl);
  await guest.page.click("#room-join-button");
  await guest.page.waitForFunction(
    (roomId) => window.__orbitalFoundry.getSnapshot().coop?.role === "guest" &&
      window.__orbitalFoundry.getSnapshot().coop?.roomId === roomId,
    hostRoomId
  );

  await host.page.click("#room-ready-button");
  if (await host.page.locator("#multiplayer-start-button").isVisible()) {
    throw new Error("host should not be able to start a multiplayer run before a second player is ready");
  }
  await guest.page.click("#room-ready-button");
  await host.page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.launchReady === true");
  await guest.page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.launchReady === true");
  await host.page.waitForFunction(() => {
    const button = document.querySelector("#multiplayer-start-button");
    return button && !button.hidden && !button.disabled;
  });

  await host.page.click("#room-copy-button");
  await host.page.click("#room-leave-button");
  await host.page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.role === 'solo'");

  const hostSnapshot = await host.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const guestSnapshot = await guest.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const hostLobbyText = await host.page.locator("#room-lobby").innerText();
  const guestLobbyText = await guest.page.locator("#room-lobby").innerText();
  const hostSlotCount = await host.page.locator(".room-player-slot").count();
  const guestSlotCount = await guest.page.locator(".room-player-slot").count();
  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({
      hostRoomId,
      host: hostSnapshot,
      guest: guestSnapshot,
      hostLobbyText,
      guestLobbyText,
      hostSlotCount,
      guestSlotCount,
      hostConsole: host.consoleMessages,
      guestConsole: guest.consoleMessages
    }, null, 2)
  );
  await host.page.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await guest.page.screenshot({ path: `${artifactDir}/guest.png`, fullPage: true });

  assertEqual(hostSnapshot.coop?.role, "solo", "host leaves room");
  assertEqual(guestSnapshot.coop?.role, "guest", "guest remains joined");
  assertEqual(guestSnapshot.coop?.roomId, hostRoomId, "guest room id");
  assertEqual(guestSnapshot.coop?.capacity, 3, "guest room capacity");
  assertTruthy(Array.isArray(guestSnapshot.coop?.players), "guest coop players array");
  assertTruthy(guestSnapshot.coop?.players?.length <= 3, "guest player list capped");
  assertEqual(hostSlotCount, 3, "host lobby renders three player slots");
  assertEqual(guestSlotCount, 3, "guest lobby renders three player slots");
  assertTruthy(hostLobbyText.includes(hostRoomId), "host lobby shows recent room");
  assertTruthy(guestLobbyText.includes(hostRoomId), "guest lobby shows invite room");
  assertTruthy(/[01][/-]3/.test(hostLobbyText), "host lobby shows three-player room limit");
  assertTruthy(/[01][/-]3/.test(guestLobbyText), "guest lobby shows three-player room limit");

  console.log(JSON.stringify({ ok: true, hostRoomId, guest: guestSnapshot.coop }, null, 2));
} finally {
  await context.close();
  await browser.close();
}

async function createPage(context, label) {
  const page = await context.newPage();
  const consoleMessages = [];
  page.on("console", (message) => {
    consoleMessages.push(`${label}:${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => {
    consoleMessages.push(`${label}:pageerror: ${error.message}`);
  });
  return { page, consoleMessages };
}

async function openGame(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector("canvas", { state: "attached" });
  await page.waitForSelector("#room-lobby", { state: "attached" });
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
