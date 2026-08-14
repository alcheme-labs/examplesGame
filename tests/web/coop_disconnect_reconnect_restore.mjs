import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-disconnect-reconnect-restore";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const hostPage = await context.newPage();
const playerTwoPage = await context.newPage();
const playerThreePage = await context.newPage();

try {
  await hostPage.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=room-reconnect-restore`, { waitUntil: "networkidle" });
  await hostPage.waitForFunction("() => Boolean(window.__orbitalFoundry?.hostCoopRoom)");
  await hostPage.click("#room-create-button");
  await hostPage.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.role === 'host'");
  const hostRoomId = await hostPage.$eval("#room-code-input", (input) => input.value);

  await joinRoom(playerTwoPage, hostRoomId);
  await joinRoom(playerThreePage, hostRoomId);

  await clickReady(hostPage);
  await clickReady(playerTwoPage);
  await clickReady(playerThreePage);

  await startCombat(hostPage);
  await startCombat(playerTwoPage);
  await startCombat(playerThreePage);

  await hostPage.waitForFunction(() => {
    const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
    return players.length === 3 && new Set(players.map((player) => player.id)).size === 3;
  });
  await playerTwoPage.waitForFunction(() => (window.__orbitalFoundry.getSnapshot().team?.players ?? []).length === 3);

  const originalPlayerTwoPeerId = await playerTwoPage.evaluate("window.__orbitalFoundry.getSnapshot().team.localPeerId");

  await hostPage.evaluate(() => {
    window.__orbitalFoundry.clearEnemies();
    window.__orbitalFoundry.setScrap(41);
    window.__orbitalFoundry.setPlayerPosition(746, 164);
    window.__orbitalFoundry.spawnEnemy("crusher");
  });
  await hostPage.evaluate("window.advanceTime(1200)");

  await playerTwoPage.reload({ waitUntil: "networkidle" });
  await playerTwoPage.waitForFunction("() => Boolean(window.__orbitalFoundry?.joinCoopRoom)");
  await playerTwoPage.fill("#room-code-input", hostRoomId);
  await playerTwoPage.click("#room-join-button");

  await playerTwoPage.waitForFunction(
    (expectedPeerId) => {
      const snapshot = window.__orbitalFoundry.getSnapshot();
      const text = JSON.parse(window.render_game_to_text());
      return snapshot.phase === "combat" &&
        snapshot.team?.localPeerId === expectedPeerId &&
        snapshot.team?.players?.length === 3 &&
        snapshot.scrap === 41 &&
        snapshot.objectiveDebug?.progress > 0 &&
        text.enemies?.some((enemy) => enemy.kind === "crusher");
    },
    originalPlayerTwoPeerId,
    { timeout: 7000 }
  );

  await hostPage.waitForFunction(() => {
    const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
    return players.length === 3 && new Set(players.map((player) => player.id)).size === 3;
  });

  const hostSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoSnapshot = await playerTwoPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoText = await playerTwoPage.evaluate("JSON.parse(window.render_game_to_text())");
  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ hostRoomId, originalPlayerTwoPeerId, hostSnapshot, playerTwoSnapshot, playerTwoText }, null, 2));
  await hostPage.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await playerTwoPage.screenshot({ path: `${artifactDir}/player-two.png`, fullPage: true });

  const hostIds = hostSnapshot.team.players.map((player) => player.id);
  if (new Set(hostIds).size !== 3 || !hostIds.includes(originalPlayerTwoPeerId)) {
    throw new Error(`expected host to keep the original reconnected peer id, got ${JSON.stringify(hostIds)}`);
  }
  if (playerTwoSnapshot.team.localPeerId !== originalPlayerTwoPeerId) {
    throw new Error(`expected reconnected peer id ${originalPlayerTwoPeerId}, got ${playerTwoSnapshot.team.localPeerId}`);
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        originalPlayerTwoPeerId,
        hostPlayers: hostSnapshot.team.players,
        reconnectedPlayer: {
          phase: playerTwoSnapshot.phase,
          scrap: playerTwoSnapshot.scrap,
          objective: playerTwoSnapshot.objectiveDebug,
          enemies: playerTwoText.enemies
        }
      },
      null,
      2
    )
  );
} finally {
  await context.close();
  await browser.close();
}

async function joinRoom(page, roomId) {
  await page.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=${encodeURIComponent(roomId)}`, { waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.joinCoopRoom)");
  await page.fill("#room-code-input", roomId);
  await page.click("#room-join-button");
  await page.waitForFunction(
    (expectedRoomId) => window.__orbitalFoundry.getSnapshot().coop?.roomId === expectedRoomId,
    roomId
  );
}

async function startCombat(page) {
  await page.evaluate("window.__orbitalFoundry.startRun()");
  await page.evaluate("window.__orbitalFoundry.setStage(0)");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().phase === 'combat'");
}

async function clickReady(page) {
  await page.waitForFunction(() => {
    const button = document.querySelector("#room-ready-button");
    return button && !button.disabled;
  });
  await page.click("#room-ready-button");
}
