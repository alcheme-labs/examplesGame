import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-down-revive-three-tabs";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
const roomId = `room-down-revive-three-tabs-${Date.now().toString(36)}`;
const reviveRadius = 54;

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.addInitScript("window.localStorage.clear(); window.sessionStorage.clear();");
const host = await createPlayerPage(context, "host");
const playerTwo = await createPlayerPage(context, "player-two");
const playerThree = await createPlayerPage(context, "player-three");

try {
  await openGame(host.page);
  await openGame(playerTwo.page);
  await openGame(playerThree.page);

  await host.page.click("#room-create-button");
  await host.page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.role === 'host'");
  const hostRoomId = await host.page.$eval("#room-code-input", (input) => input.value);

  await joinRoom(playerTwo.page, hostRoomId);
  await joinRoom(playerThree.page, hostRoomId);

  await host.page.click("#room-ready-button");
  await playerTwo.page.click("#room-ready-button");
  await playerThree.page.click("#room-ready-button");

  await startCombat(host.page);
  await startCombat(playerTwo.page);
  await startCombat(playerThree.page);

  await waitForThreePlayerTeam(host.page);
  await waitForThreePlayerTeam(playerTwo.page);
  await waitForThreePlayerTeam(playerThree.page);

  const playerTwoPeerId = await playerTwo.page.evaluate("window.__orbitalFoundry.getSnapshot().team.localPeerId");
  await placeHostAtRescuer(host.page, playerTwoPeerId);

  await host.page.evaluate("window.__orbitalFoundry.__debugDamageTeamPlayer('host', 999)");
  await host.page.evaluate("window.advanceTime(120)");

  await waitForHostStatus(host.page, "downed");
  await waitForHostStatus(playerTwo.page, "downed");
  await waitForHostStatus(playerThree.page, "downed");

  await playerTwo.page.evaluate("window.__orbitalFoundry.setVirtualConfirmPressed(true)");
  await driveReviveUntilHostAlive(host.page, playerTwo.page, playerThree.page);
  await playerTwo.page.evaluate("window.__orbitalFoundry.setVirtualConfirmPressed(false)");

  await waitForHostStatus(host.page, "alive");
  await waitForHostStatus(playerTwo.page, "alive");
  await waitForHostStatus(playerThree.page, "alive");

  const hostSnapshot = await host.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoSnapshot = await playerTwo.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerThreeSnapshot = await playerThree.page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const hostText = await host.page.evaluate("JSON.parse(window.render_game_to_text())");
  const playerTwoText = await playerTwo.page.evaluate("JSON.parse(window.render_game_to_text())");
  const playerThreeText = await playerThree.page.evaluate("JSON.parse(window.render_game_to_text())");

  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({
      roomId: hostRoomId,
      playerTwoPeerId,
      hostSnapshot,
      playerTwoSnapshot,
      playerThreeSnapshot,
      hostText,
      playerTwoText,
      playerThreeText,
      hostConsole: host.consoleMessages,
      playerTwoConsole: playerTwo.consoleMessages,
      playerThreeConsole: playerThree.consoleMessages
    }, null, 2)
  );
  await host.page.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await playerTwo.page.screenshot({ path: `${artifactDir}/player-two.png`, fullPage: true });
  await playerThree.page.screenshot({ path: `${artifactDir}/player-three.png`, fullPage: true });

  assertRevivedThreePlayerState(hostSnapshot, "host");
  assertRevivedThreePlayerState(playerTwoSnapshot, "player two");
  assertRevivedThreePlayerState(playerThreeSnapshot, "player three");

  console.log(JSON.stringify({
    ok: true,
    roomId: hostRoomId,
    host: summarize(hostSnapshot),
    playerTwo: summarize(playerTwoSnapshot),
    playerThree: summarize(playerThreeSnapshot)
  }, null, 2));
} catch (error) {
  await writeFile(
    `${artifactDir}/failure.json`,
    JSON.stringify({
      roomId,
      error: error instanceof Error ? error.message : String(error),
      host: await collectState(host.page),
      playerTwo: await collectState(playerTwo.page),
      playerThree: await collectState(playerThree.page),
      hostConsole: host.consoleMessages,
      playerTwoConsole: playerTwo.consoleMessages,
      playerThreeConsole: playerThree.consoleMessages
    }, null, 2)
  );
  throw error;
} finally {
  await context.close();
  await browser.close();
}

async function createPlayerPage(context, label) {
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

async function openGame(page) {
  await page.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=${encodeURIComponent(roomId)}`, { waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
}

async function joinRoom(page, expectedRoomId) {
  await page.fill("#room-code-input", expectedRoomId);
  await page.click("#room-join-button");
  await page.waitForFunction(
    (roomId) => window.__orbitalFoundry.getSnapshot().coop?.roomId === roomId,
    expectedRoomId
  );
}

async function startCombat(page) {
  await page.evaluate("window.__orbitalFoundry.startRun()");
  await page.evaluate("window.__orbitalFoundry.setStage(0)");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().phase === 'combat'");
}

async function waitForThreePlayerTeam(page) {
  await page.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    const players = snapshot.team?.players ?? [];
    return snapshot.phase === "combat" &&
      players.length === 3 &&
      new Set(players.map((player) => player.id)).size === 3;
  }, { timeout: 8000 });
}

async function placeHostAtRescuer(hostPage, rescuerPeerId) {
  await hostPage.evaluate((remotePeerId) => {
    const bridge = window.__orbitalFoundry;
    const remote = bridge.getSnapshot().team?.players?.find((player) => player.id === remotePeerId);
    if (!remote) {
      throw new Error(`missing remote player ${remotePeerId}`);
    }
    bridge.clearEnemies();
    bridge.setPlayerPosition(remote.x, remote.y);
  }, rescuerPeerId);
  await hostPage.evaluate("window.advanceTime(80)");
  await hostPage.evaluate("window.__orbitalFoundry.clearEnemies()");
  await hostPage.waitForFunction(
    ({ remotePeerId, radius }) => {
      const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
      const hostPlayer = players.find((player) => player.id === "host");
      const rescuer = players.find((player) => player.id === remotePeerId);
      return Boolean(
        hostPlayer &&
        rescuer &&
        hostPlayer.status === "alive" &&
        rescuer.status === "alive" &&
        Math.hypot(hostPlayer.x - rescuer.x, hostPlayer.y - rescuer.y) <= radius
      );
    },
    { remotePeerId: rescuerPeerId, radius: reviveRadius },
    { timeout: 3000 }
  );
}

async function waitForHostStatus(page, status) {
  await page.waitForFunction(
    (expectedStatus) => {
      const snapshot = window.__orbitalFoundry.getSnapshot();
      const hostPlayer = snapshot.team?.players?.find((player) => player.id === "host");
      return snapshot.phase === "combat" &&
        snapshot.team?.players?.length === 3 &&
        hostPlayer?.status === expectedStatus &&
        (expectedStatus === "downed" ? hostPlayer.hull === 0 : hostPlayer.hull > 0);
    },
    status,
    { timeout: 8000 }
  );
}

async function driveReviveUntilHostAlive(hostPage, rescuerPage, spectatorPage) {
  let lastSnapshot = null;
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    await rescuerPage.evaluate("window.advanceTime(120)");
    await spectatorPage.evaluate("window.advanceTime(120)");
    await hostPage.evaluate(() => {
      window.__orbitalFoundry.clearEnemies();
      window.advanceTime(120);
      window.__orbitalFoundry.clearEnemies();
    });

    lastSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
    const hostPlayer = lastSnapshot.team?.players?.find((player) => player.id === "host");
    if (hostPlayer?.status === "alive" && hostPlayer.hull > 0 && hostPlayer.reviveProgress === 0) {
      return;
    }
    if (lastSnapshot.phase !== "combat") {
      break;
    }
  }

  throw new Error(`expected player-two confirm to revive host, got ${JSON.stringify(summarize(lastSnapshot))}`);
}

async function collectState(page) {
  return page.evaluate(() => {
    const snapshot = window.__orbitalFoundry?.getSnapshot?.() ?? null;
    let text = null;
    try {
      text = window.render_game_to_text ? JSON.parse(window.render_game_to_text()) : null;
    } catch {
      text = null;
    }
    return { snapshot, text };
  }).catch((error) => ({ error: error instanceof Error ? error.message : String(error) }));
}

function assertRevivedThreePlayerState(snapshot, label) {
  const players = snapshot.team?.players ?? [];
  const hostPlayer = players.find((player) => player.id === "host");
  if (snapshot.phase !== "combat") {
    throw new Error(`${label}: expected combat phase after revive, got ${snapshot.phase}`);
  }
  if (players.length !== 3 || new Set(players.map((player) => player.id)).size !== 3) {
    throw new Error(`${label}: expected three unique team players, got ${JSON.stringify(players)}`);
  }
  if (hostPlayer?.status !== "alive" || hostPlayer.hull <= 0 || hostPlayer.reviveProgress !== 0) {
    throw new Error(`${label}: expected revived host, got ${JSON.stringify(hostPlayer)}`);
  }
}

function summarize(snapshot) {
  if (!snapshot) {
    return {
      phase: "unavailable",
      teamPlayers: []
    };
  }

  return {
    phase: snapshot.phase,
    teamPlayers: snapshot.team?.players?.map((player) => ({
      id: player.id,
      status: player.status,
      hull: player.hull,
      reviveProgress: player.reviveProgress
    }))
  };
}
