import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-livekit-midrun-relay-migration";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
const apiBaseUrl = (process.env.ALCHEME_API_BASE_URL ?? "http://127.0.0.1:4000/api/v1").replace(/\/+$/, "");
const adminToken = process.env.ALCHEME_EXTERNAL_APP_ADMIN_TOKEN ?? "local-external-app-admin";
const externalAppId = process.env.ALCHEME_EXTERNAL_APP_ID ?? "last-ignition";
const roomType = process.env.ALCHEME_ROOM_TYPE ?? "party";
const roomId = `livekit-midrun-relay-${Date.now().toString(36)}`;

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
const host = await createPlayerContext(browser, "host");
const playerTwo = await createPlayerContext(browser, "player-two");
const playerThree = await createPlayerContext(browser, "player-three");

try {
  await openGame(host.page);
  await openGame(playerTwo.page);
  await openGame(playerThree.page);

  await host.page.evaluate((nextRoomId) => {
    window.__orbitalFoundry.setExternalRoomId(nextRoomId);
    return window.__orbitalFoundry.hostCoopRoom();
  }, roomId);
  await playerTwo.page.evaluate((nextRoomId) => {
    window.__orbitalFoundry.setExternalRoomId(nextRoomId);
    return window.__orbitalFoundry.joinCoopRoom();
  }, roomId);
  await playerThree.page.evaluate((nextRoomId) => {
    window.__orbitalFoundry.setExternalRoomId(nextRoomId);
    return window.__orbitalFoundry.joinCoopRoom();
  }, roomId);

  await waitForLiveKitReady(host.page);
  await waitForLiveKitReady(playerTwo.page);
  await waitForLiveKitReady(playerThree.page);

  await host.page.evaluate("window.__orbitalFoundry.toggleCoopReady()");
  await playerTwo.page.evaluate("window.__orbitalFoundry.toggleCoopReady()");
  await playerThree.page.evaluate("window.__orbitalFoundry.toggleCoopReady()");

  await startCombat(host.page);
  await startCombat(playerTwo.page);
  await startCombat(playerThree.page);

  await playerTwo.page.keyboard.down("ArrowRight");
  await playerThree.page.keyboard.down("ArrowDown");
  await playerTwo.page.waitForTimeout(700);
  await playerTwo.page.keyboard.up("ArrowRight");
  await playerThree.page.keyboard.up("ArrowDown");

  await host.page.waitForFunction(() => {
    const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
    return players.length === 3 && new Set(players.map((player) => player.id)).size === 3;
  }, { timeout: 15000 });

  await host.page.evaluate(() => {
    window.__orbitalFoundry.clearEnemies();
    window.__orbitalFoundry.setScrap(46);
    window.__orbitalFoundry.setPlayerPosition(96, 96);
    window.__orbitalFoundry.spawnEnemy("crusher");
  });
  await host.page.evaluate("window.advanceTime(350)");

  await waitForAuthoritativeWorld(playerTwo.page, 46);
  await waitForAuthoritativeWorld(playerThree.page, 46);

  await breakLiveKitDataChannel(host.page);
  await breakLiveKitDataChannel(playerTwo.page);
  await breakLiveKitDataChannel(playerThree.page);

  await playerTwo.page.keyboard.down("ArrowRight");
  await playerThree.page.keyboard.down("ArrowDown");
  await playerTwo.page.waitForTimeout(1400);
  await playerTwo.page.keyboard.up("ArrowRight");
  await playerThree.page.keyboard.up("ArrowDown");

  await waitForRelayMigration(host.page);
  await waitForRelayMigration(playerTwo.page);
  await waitForRelayMigration(playerThree.page);

  const hostAfterMigration = await host.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoPeerId = await playerTwo.page.evaluate("window.__orbitalFoundry.getSnapshot().team.localPeerId");
  const migratedRemote = hostAfterMigration.team.players.find((player) => player.id === playerTwoPeerId);
  if (!migratedRemote || migratedRemote.x <= 516) {
    throw new Error(`expected player two input to continue reaching host after migration, got ${JSON.stringify(migratedRemote)}`);
  }

  await host.page.evaluate(() => {
    window.__orbitalFoundry.clearEnemies();
    window.__orbitalFoundry.setScrap(53);
    window.__orbitalFoundry.setPlayerPosition(128, 112);
    window.__orbitalFoundry.spawnEnemy("crusher");
  });
  await host.page.evaluate("window.advanceTime(600)");

  await waitForAuthoritativeWorld(playerTwo.page, 53, { hostX: 128, hostY: 112 });
  await waitForAuthoritativeWorld(playerThree.page, 53, { hostX: 128, hostY: 112 });

  const hostSnapshot = await host.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoSnapshot = await playerTwo.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerThreeSnapshot = await playerThree.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const hostStatusText = await readLobbyStatus(host.page);
  const playerTwoStatusText = await readLobbyStatus(playerTwo.page);
  const playerThreeStatusText = await readLobbyStatus(playerThree.page);
  const playerTwoText = await playerTwo.page.evaluate("JSON.parse(window.render_game_to_text())");
  const playerThreeText = await playerThree.page.evaluate("JSON.parse(window.render_game_to_text())");
  const hostChatLog = await host.page.locator("#alcheme-chat-log").innerText();
  const playerTwoChatLog = await playerTwo.page.locator("#alcheme-chat-log").innerText();

  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({
      roomId,
      hostSnapshot,
      playerTwoSnapshot,
      playerThreeSnapshot,
      hostStatusText,
      playerTwoStatusText,
      playerThreeStatusText,
      playerTwoText,
      playerThreeText,
      hostChatLog,
      playerTwoChatLog,
      hostConsole: host.consoleMessages,
      playerTwoConsole: playerTwo.consoleMessages,
      playerThreeConsole: playerThree.consoleMessages
    }, null, 2)
  );
  await host.page.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await playerTwo.page.screenshot({ path: `${artifactDir}/player-two.png`, fullPage: true });
  await playerThree.page.screenshot({ path: `${artifactDir}/player-three.png`, fullPage: true });

  assertRelayMigration(hostSnapshot, hostStatusText, "host");
  assertRelayMigration(playerTwoSnapshot, playerTwoStatusText, "player two");
  assertRelayMigration(playerThreeSnapshot, playerThreeStatusText, "player three");
  assertHostTeam(hostSnapshot);
  assertAuthoritativeWorld(playerTwoSnapshot, playerTwoText, "player two", 53);
  assertAuthoritativeWorld(playerThreeSnapshot, playerThreeText, "player three", 53);
  assertNoRelayChat(hostChatLog, "host");
  assertNoRelayChat(playerTwoChatLog, "player two");

  console.log(JSON.stringify({
    ok: true,
    roomId,
    host: summarize(hostSnapshot),
    playerTwo: summarize(playerTwoSnapshot),
    playerThree: summarize(playerThreeSnapshot)
  }, null, 2));
} catch (error) {
  const failureState = await collectFailureState({ host, playerTwo, playerThree });
  await writeFile(
    `${artifactDir}/failure.json`,
    JSON.stringify({
      roomId,
      error: error instanceof Error ? error.message : String(error),
      ...failureState,
      hostConsole: host.consoleMessages,
      playerTwoConsole: playerTwo.consoleMessages,
      playerThreeConsole: playerThree.consoleMessages
    }, null, 2)
  );
  throw error;
} finally {
  await host.context.close();
  await playerTwo.context.close();
  await playerThree.context.close();
  await browser.close();
}

async function createPlayerContext(browser, label) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.grantPermissions(["microphone"], { origin: new URL(gameUrl).origin });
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

async function collectFailureState(players) {
  const state = {};
  for (const [label, player] of Object.entries(players)) {
    try {
      state[label] = {
        snapshot: await player.page.evaluate("window.__orbitalFoundry?.getSnapshot?.() ?? null"),
        statusText: await readLobbyStatus(player.page).catch(() => null),
        text: await player.page.evaluate(() => {
          try {
            return window.render_game_to_text ? JSON.parse(window.render_game_to_text()) : null;
          } catch {
            return null;
          }
        }).catch(() => null)
      };
      await player.page.screenshot({ path: `${artifactDir}/${label}-failure.png`, fullPage: true });
    } catch (error) {
      state[label] = {
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
  return state;
}

async function openGame(page) {
  const url = `${gameUrl.replace(/\/+$/, "")}/?voice=alcheme&coopTransport=livekit&alchemeApi=${encodeURIComponent(apiBaseUrl)}&alchemeApp=${encodeURIComponent(externalAppId)}&alchemeRoomType=${encodeURIComponent(roomType)}&alchemeRoomId=${encodeURIComponent(roomId)}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector("canvas", { state: "attached" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry)");
}

async function waitForLiveKitReady(page) {
  await page.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    return snapshot.voice?.provider === "livekit" &&
      snapshot.voice.status === "connected" &&
      snapshot.voice.participantCount >= 3 &&
      snapshot.sync?.mode === "livekit" &&
      snapshot.sync.status === "connected" &&
      snapshot.sync.dataChannelStatus === "available";
  }, { timeout: 25000 });
}

async function waitForRelayMigration(page) {
  await page.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    const statusText = document.querySelector("#room-lobby-status")?.textContent ?? "";
    return snapshot.sync?.mode === "relay" &&
      snapshot.sync.status === "connected" &&
      /Relay|中继/.test(statusText) &&
      !/LiveKit data|LiveKit 数据通道/.test(statusText);
  }, { timeout: 25000 });
}

async function startCombat(page) {
  await page.evaluate("window.__orbitalFoundry.startRun()");
  await page.evaluate("window.__orbitalFoundry.setStage(0)");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().phase === 'combat'");
}

async function breakLiveKitDataChannel(page) {
  await page.evaluate(() => {
    if (typeof window.__orbitalFoundry?.__debugBreakCoopDataChannelPublish !== "function") {
      throw new Error("missing __debugBreakCoopDataChannelPublish");
    }
    window.__orbitalFoundry.__debugBreakCoopDataChannelPublish();
  });
}

async function waitForAuthoritativeWorld(page, minScrap, expectedHost = { hostX: 96, hostY: 96 }) {
  await page.waitForFunction(
    ({ minScrap: requiredScrap, hostX, hostY }) => {
      const snapshot = window.__orbitalFoundry.getSnapshot();
      const text = JSON.parse(window.render_game_to_text());
      const hostPlayer = snapshot.team?.players?.find((player) => player.id === "host");
      return snapshot.scrap >= requiredScrap &&
        snapshot.team?.players?.length === 3 &&
        hostPlayer?.x === hostX &&
        hostPlayer?.y === hostY &&
        text.enemies?.some((enemy) => enemy.kind === "crusher");
    },
    { minScrap, ...expectedHost },
    { timeout: 15000 }
  );
}

async function readLobbyStatus(page) {
  return page.$eval("#room-lobby-status", (element) => element.textContent || element.value || "");
}

function assertRelayMigration(snapshot, statusText, label) {
  if (snapshot.sync?.mode !== "relay" || snapshot.sync?.status !== "connected") {
    throw new Error(`${label}: expected relay sync after migration, got ${JSON.stringify(snapshot.sync)}`);
  }
  if (!/Relay|中继/.test(statusText)) {
    throw new Error(`${label}: expected relay fallback lobby status, got ${statusText}`);
  }
  if (/LiveKit data|LiveKit 数据通道/.test(statusText)) {
    throw new Error(`${label}: LiveKit synced label leaked after migration: ${statusText}`);
  }
}

function assertHostTeam(snapshot) {
  const players = snapshot.team?.players ?? [];
  if (players.length !== 3) {
    throw new Error(`host expected three team players, got ${JSON.stringify(players)}`);
  }
  if (new Set(players.map((player) => player.id)).size !== 3) {
    throw new Error(`host expected unique player ids, got ${JSON.stringify(players)}`);
  }
}

function assertAuthoritativeWorld(snapshot, text, label, minScrap) {
  const enemyKinds = text.enemies?.map((enemy) => enemy.kind) ?? [];
  if (snapshot.scrap < minScrap) {
    throw new Error(`${label}: expected host scrap at least ${minScrap}, got ${snapshot.scrap}`);
  }
  if ((snapshot.team?.players ?? []).length !== 3) {
    throw new Error(`${label}: expected three synced team players, got ${JSON.stringify(snapshot.team?.players)}`);
  }
  if (!enemyKinds.includes("crusher")) {
    throw new Error(`${label}: expected host crusher enemy, got ${JSON.stringify(enemyKinds)}`);
  }
}

function assertNoRelayChat(chatLog, label) {
  if (/gameplay relay|lastIgnitionRelay/i.test(chatLog)) {
    throw new Error(`${label}: relay metadata leaked into chat log: ${chatLog}`);
  }
}

function summarize(snapshot) {
  return {
    sync: snapshot.sync,
    voice: snapshot.voice,
    teamPlayers: snapshot.team?.players?.map((player) => ({ id: player.id, status: player.status })),
    scrap: snapshot.scrap,
    objective: snapshot.objectiveDebug
  };
}

async function registerSandboxExternalApp() {
  const origin = new URL(gameUrl).origin;
  const allowedOrigins = Array.from(new Set([origin, "http://127.0.0.1:4173", "http://localhost:4173"]));
  const existing = await fetch(`${apiBaseUrl}/external-apps/${encodeURIComponent(externalAppId)}`);
  if (existing.ok) {
    return;
  }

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
      const existingAfterFailure = await fetch(`${apiBaseUrl}/external-apps/${encodeURIComponent(externalAppId)}`);
      if (existingAfterFailure.ok) {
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
