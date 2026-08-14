import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-relay-reconnect-presence";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
const apiBaseUrl = (process.env.ALCHEME_API_BASE_URL ?? "http://127.0.0.1:4000/api/v1").replace(/\/+$/, "");
const adminToken = process.env.ALCHEME_EXTERNAL_APP_ADMIN_TOKEN ?? "local-external-app-admin";
const externalAppId = process.env.ALCHEME_EXTERNAL_APP_ID ?? "last-ignition";
const roomType = process.env.ALCHEME_ROOM_TYPE ?? "party";
const roomId = `relay-reconnect-${Date.now().toString(36)}`;

await mkdir(artifactDir, { recursive: true });
await registerSandboxExternalApp();

const browser = await chromium.launch({ headless: true });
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

  await waitForRelayReady(host.page);
  await waitForRelayReady(playerTwo.page);
  await waitForRelayReady(playerThree.page);

  await host.page.evaluate("window.__orbitalFoundry.toggleCoopReady()");
  await playerTwo.page.evaluate("window.__orbitalFoundry.toggleCoopReady()");
  await playerThree.page.evaluate("window.__orbitalFoundry.toggleCoopReady()");

  await startCombat(host.page);
  await startCombat(playerTwo.page);
  await startCombat(playerThree.page);

  await host.page.waitForFunction(() => {
    const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
    return players.length === 3 && new Set(players.map((player) => player.id)).size === 3;
  }, { timeout: 15000 });
  await playerTwo.page.waitForFunction(() => (window.__orbitalFoundry.getSnapshot().team?.players ?? []).length === 3);

  const originalPlayerTwoPeerId = await playerTwo.page.evaluate("window.__orbitalFoundry.getSnapshot().team.localPeerId");

  await host.page.evaluate(() => {
    window.__orbitalFoundry.clearEnemies();
    window.__orbitalFoundry.setScrap(45);
    window.__orbitalFoundry.setPlayerPosition(96, 96);
    window.__orbitalFoundry.spawnEnemy("crusher");
  });
  await host.page.evaluate("window.advanceTime(900)");

  await playerTwo.page.reload({ waitUntil: "networkidle" });
  await playerTwo.page.waitForFunction("() => Boolean(window.__orbitalFoundry?.joinCoopRoom)");

  await host.page.waitForFunction(
    (peerId) => {
      const snapshot = window.__orbitalFoundry.getSnapshot();
      const player = snapshot.coop?.players?.find((entry) => entry.peerId === peerId);
      return player?.connectionStatus === "reconnecting";
    },
    originalPlayerTwoPeerId,
    { timeout: 7000 }
  );

  await host.page.waitForFunction(() => {
    const slots = document.querySelector("#room-player-slots")?.textContent ?? "";
    return /reconnecting|重连中/i.test(slots);
  }, { timeout: 5000 });
  const reconnectingStatusText = await readLobbyStatus(host.page);
  const reconnectingSlotsText = await host.page.locator("#room-player-slots").innerText();
  if (!/reconnecting|重连中/i.test(reconnectingSlotsText)) {
    throw new Error(`expected reconnecting slot text, got ${reconnectingSlotsText}`);
  }
  if (/open|空位/i.test(reconnectingSlotsText.split("\n").slice(0, 12).join(" "))) {
    throw new Error(`reconnecting peer was rendered as open: ${reconnectingSlotsText}`);
  }

  await playerTwo.page.fill("#room-code-input", roomId);
  await playerTwo.page.click("#room-join-button");
  await waitForRelayReady(playerTwo.page);

  await playerTwo.page.waitForFunction(
    (expectedPeerId) => {
      const snapshot = window.__orbitalFoundry.getSnapshot();
      const teamPlayers = snapshot.team?.players ?? [];
      const hostPlayer = teamPlayers.find((player) => player.id === "host");
      return snapshot.phase === "combat" &&
        snapshot.team?.localPeerId === expectedPeerId &&
        teamPlayers.length === 3 &&
        snapshot.scrap >= 45 &&
        hostPlayer?.x === 96 &&
        hostPlayer?.y === 96;
    },
    originalPlayerTwoPeerId,
    { timeout: 20000 }
  );

  await host.page.waitForFunction(
    (peerId) => {
      const snapshot = window.__orbitalFoundry.getSnapshot();
      const player = snapshot.coop?.players?.find((entry) => entry.peerId === peerId);
      const teamPlayers = snapshot.team?.players ?? [];
      return player?.connectionStatus === "online" &&
        teamPlayers.length === 3 &&
        new Set(teamPlayers.map((entry) => entry.id)).size === 3;
    },
    originalPlayerTwoPeerId,
    { timeout: 12000 }
  );
  await host.page.waitForFunction(() => {
    const slots = document.querySelector("#room-player-slots")?.textContent ?? "";
    const connectedCount = (slots.match(/connected|在线/g) ?? []).length;
    return connectedCount >= 2 && !/reconnecting|offline|重连中|离线|open|空位/i.test(slots);
  }, { timeout: 5000 });

  const hostSnapshot = await host.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoSnapshot = await playerTwo.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoText = await playerTwo.page.evaluate("JSON.parse(window.render_game_to_text())");
  const hostStatusText = await readLobbyStatus(host.page);
  const hostSlotsText = await host.page.locator("#room-player-slots").innerText();

  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({
      roomId,
      originalPlayerTwoPeerId,
      reconnectingStatusText,
      reconnectingSlotsText,
      hostStatusText,
      hostSlotsText,
      hostSnapshot,
      playerTwoSnapshot,
      playerTwoText,
      hostConsole: host.consoleMessages,
      playerTwoConsole: playerTwo.consoleMessages,
      playerThreeConsole: playerThree.consoleMessages
    }, null, 2)
  );
  await host.page.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await playerTwo.page.screenshot({ path: `${artifactDir}/player-two.png`, fullPage: true });

  const hostIds = hostSnapshot.team.players.map((player) => player.id);
  if (new Set(hostIds).size !== 3 || !hostIds.includes(originalPlayerTwoPeerId)) {
    throw new Error(`expected host to keep the original reconnected peer id, got ${JSON.stringify(hostIds)}`);
  }
  if (playerTwoSnapshot.team.localPeerId !== originalPlayerTwoPeerId) {
    throw new Error(`expected reconnected peer id ${originalPlayerTwoPeerId}, got ${playerTwoSnapshot.team.localPeerId}`);
  }
  assertRelaySync(hostSnapshot, hostStatusText, "host");
  assertRelaySync(playerTwoSnapshot, hostStatusText, "player two");

  console.log(JSON.stringify({
    ok: true,
    roomId,
    originalPlayerTwoPeerId,
    hostPlayers: hostSnapshot.coop.players.map((player) => ({
      peerId: player.peerId,
      slotIndex: player.slotIndex,
      connectionStatus: player.connectionStatus
    })),
    reconnectedPlayer: {
      phase: playerTwoSnapshot.phase,
      scrap: playerTwoSnapshot.scrap,
      enemies: playerTwoText.enemies
    }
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
        text: await player.page.evaluate(() => {
          try {
            return window.render_game_to_text ? JSON.parse(window.render_game_to_text()) : null;
          } catch {
            return null;
          }
        }).catch(() => null),
        statusText: await readLobbyStatus(player.page).catch(() => null)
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
  const url = `${gameUrl.replace(/\/+$/, "")}/?voice=alcheme&alchemeVoiceProvider=stub&coopTransport=relay&alchemeApi=${encodeURIComponent(apiBaseUrl)}&alchemeApp=${encodeURIComponent(externalAppId)}&alchemeRoomType=${encodeURIComponent(roomType)}&alchemeRoomId=${encodeURIComponent(roomId)}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector("canvas", { state: "attached" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry)");
}

async function waitForRelayReady(page) {
  await page.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    return snapshot.sync?.mode === "relay" &&
      snapshot.sync.status === "connected" &&
      snapshot.sync.dataChannelStatus === "not-requested";
  }, { timeout: 20000 });
}

async function startCombat(page) {
  await page.evaluate("window.__orbitalFoundry.startRun()");
  await page.evaluate("window.__orbitalFoundry.setStage(0)");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().phase === 'combat'");
}

async function readLobbyStatus(page) {
  return page.$eval("#room-lobby-status", (element) => element.textContent || element.value || "");
}

function assertRelaySync(snapshot, statusText, label) {
  if (snapshot.sync?.mode !== "relay" || snapshot.sync?.status !== "connected") {
    throw new Error(`${label}: expected connected relay sync, got ${JSON.stringify(snapshot.sync)}`);
  }
  if (!/Relay|中继/.test(statusText)) {
    throw new Error(`${label}: expected relay lobby status, got ${statusText}`);
  }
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
