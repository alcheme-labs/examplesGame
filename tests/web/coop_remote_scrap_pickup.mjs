import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-remote-scrap-pickup";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const hostPage = await context.newPage();
const playerTwoPage = await context.newPage();
const playerThreePage = await context.newPage();

try {
  await hostPage.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=room-remote-scrap-pickup`, { waitUntil: "networkidle" });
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
    const bridge = window.__orbitalFoundry;
    return typeof bridge?.__debugSpawnScrapDrop === "function" &&
      (bridge.getSnapshot().team?.players ?? []).length === 3;
  });

  const target = await hostPage.evaluate(() => {
    const bridge = window.__orbitalFoundry;
    const remote = bridge.getSnapshot().team.players.find((player) => !player.isLocal);
    bridge.setPlayerPosition(80, 80);
    bridge.setScrap(0);
    bridge.__debugSpawnScrapDrop(remote.x, remote.y, 6);
    return remote;
  });

  await hostPage.evaluate("window.advanceTime(900)");

  await hostPage.waitForFunction(() => window.__orbitalFoundry.getSnapshot().scrap > 0, { timeout: 3000 });
  await playerTwoPage.waitForFunction(() => window.__orbitalFoundry.getSnapshot().scrap > 0, { timeout: 5000 });
  const pickupHostSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const pickupPlayerTwoSnapshot = await playerTwoPage.evaluate("window.__orbitalFoundry.getSnapshot()");

  const blockedScrap = await hostPage.evaluate(() => {
    const bridge = window.__orbitalFoundry;
    const remotes = bridge.getSnapshot().team.players.filter((player) => !player.isLocal);
    for (const remote of remotes) {
      bridge.__debugDamageTeamPlayer(remote.id, 999);
    }
    bridge.setScrap(0);
    bridge.__debugSpawnScrapDrop(remotes[0].x, remotes[0].y, 6);
    return remotes.map((remote) => ({ id: remote.id, x: remote.x, y: remote.y }));
  });
  await hostPage.evaluate("window.advanceTime(900)");
  const blockedSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  if (blockedSnapshot.scrap !== 0) {
    throw new Error(`expected downed remotes not to pick up scrap, got ${JSON.stringify({ blockedScrap, scrap: blockedSnapshot.scrap })}`);
  }

  const hostSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoSnapshot = await playerTwoPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ hostRoomId, target, pickupHostSnapshot, pickupPlayerTwoSnapshot, blockedScrap, hostSnapshot, playerTwoSnapshot }, null, 2));
  await hostPage.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await playerTwoPage.screenshot({ path: `${artifactDir}/player-two.png`, fullPage: true });

  if (pickupHostSnapshot.scrap <= 0 || pickupPlayerTwoSnapshot.scrap <= 0) {
    throw new Error(`expected remote player pickup to raise host/player scrap, got ${JSON.stringify({ host: pickupHostSnapshot.scrap, playerTwo: pickupPlayerTwoSnapshot.scrap })}`);
  }

  console.log(JSON.stringify({ ok: true, target, hostScrap: pickupHostSnapshot.scrap, playerTwoScrap: pickupPlayerTwoSnapshot.scrap, blockedScrap: hostSnapshot.scrap }, null, 2));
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
