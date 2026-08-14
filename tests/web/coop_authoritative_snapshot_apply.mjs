import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-authoritative-snapshot-apply";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const hostPage = await context.newPage();
const playerTwoPage = await context.newPage();
const playerThreePage = await context.newPage();

try {
  await hostPage.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=room-authoritative-snapshot`, { waitUntil: "networkidle" });
  await hostPage.waitForFunction("() => Boolean(window.__orbitalFoundry?.hostCoopRoom)");
  await hostPage.click("#room-create-button");
  await hostPage.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.role === 'host'");
  const hostRoomId = await hostPage.$eval("#room-code-input", (input) => input.value);

  await joinRoom(playerTwoPage, hostRoomId);
  await joinRoom(playerThreePage, hostRoomId);

  await hostPage.click("#room-ready-button");
  await playerTwoPage.click("#room-ready-button");
  await playerThreePage.click("#room-ready-button");

  await startCombat(hostPage);
  await startCombat(playerTwoPage);
  await startCombat(playerThreePage);

  await hostPage.waitForFunction(() => {
    const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
    return players.length === 3;
  });

  await hostPage.evaluate(() => {
    window.__orbitalFoundry.clearEnemies();
    window.__orbitalFoundry.setScrap(33);
    window.__orbitalFoundry.setPlayerPosition(746, 164);
    window.__orbitalFoundry.spawnEnemy("crusher");
  });
  await hostPage.evaluate("window.advanceTime(1400)");

  await Promise.all([
    waitForAuthoritativeWorld(playerTwoPage),
    waitForAuthoritativeWorld(playerThreePage)
  ]);

  const hostSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const hostText = await hostPage.evaluate("JSON.parse(window.render_game_to_text())");
  const playerTwoSnapshot = await playerTwoPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoText = await playerTwoPage.evaluate("JSON.parse(window.render_game_to_text())");
  const playerThreeSnapshot = await playerThreePage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerThreeText = await playerThreePage.evaluate("JSON.parse(window.render_game_to_text())");

  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({ hostRoomId, hostSnapshot, hostText, playerTwoSnapshot, playerTwoText, playerThreeSnapshot, playerThreeText }, null, 2)
  );
  await hostPage.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await playerTwoPage.screenshot({ path: `${artifactDir}/player-two.png`, fullPage: true });
  await playerThreePage.screenshot({ path: `${artifactDir}/player-three.png`, fullPage: true });

  assertAuthoritativeWorld(playerTwoSnapshot, playerTwoText, "player two");
  assertAuthoritativeWorld(playerThreeSnapshot, playerThreeText, "player three");

  console.log(
    JSON.stringify(
      {
        ok: true,
        host: summarize(hostSnapshot, hostText),
        playerTwo: summarize(playerTwoSnapshot, playerTwoText),
        playerThree: summarize(playerThreeSnapshot, playerThreeText)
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

async function waitForAuthoritativeWorld(page) {
  await page.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    const text = JSON.parse(window.render_game_to_text());
    return snapshot.scrap === 33 &&
      snapshot.objectiveDebug?.progress > 0 &&
      text.enemies?.some((enemy) => enemy.kind === "crusher");
  }, { timeout: 6000 });
}

function assertAuthoritativeWorld(snapshot, text, label) {
  const enemyKinds = text.enemies?.map((enemy) => enemy.kind) ?? [];
  if (snapshot.scrap !== 33) {
    throw new Error(`${label}: expected host scrap 33, got ${snapshot.scrap}`);
  }
  if (!snapshot.objectiveDebug || snapshot.objectiveDebug.progress <= 0) {
    throw new Error(`${label}: expected host objective progress, got ${JSON.stringify(snapshot.objectiveDebug)}`);
  }
  if (!enemyKinds.includes("crusher")) {
    throw new Error(`${label}: expected host crusher enemy, got ${JSON.stringify(enemyKinds)}`);
  }
}

function summarize(snapshot, text) {
  return {
    scrap: snapshot.scrap,
    objective: snapshot.objectiveDebug,
    enemies: text.enemies?.map((enemy) => ({ kind: enemy.kind, hp: enemy.hp })) ?? []
  };
}
