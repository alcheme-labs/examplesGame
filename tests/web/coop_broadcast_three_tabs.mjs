import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-broadcast-three-tabs";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const hostPage = await context.newPage();
const playerTwoPage = await context.newPage();
const playerThreePage = await context.newPage();

try {
  await hostPage.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=room-three-test`, { waitUntil: "networkidle" });
  await hostPage.waitForFunction("() => Boolean(window.__orbitalFoundry?.hostCoopRoom)");
  await ensureMultiplayerPrep(hostPage);
  await hostPage.click("#room-create-button");
  await hostPage.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.role === 'host'");
  const hostRoomId = await hostPage.$eval("#room-code-input", (input) => input.value);

  await joinRoom(playerTwoPage, hostRoomId);
  await joinRoom(playerThreePage, hostRoomId);

  await hostPage.waitForFunction("() => !document.querySelector('#room-ready-button')?.disabled");
  await playerTwoPage.waitForFunction("() => !document.querySelector('#room-ready-button')?.disabled");
  await playerThreePage.waitForFunction("() => !document.querySelector('#room-ready-button')?.disabled");
  await hostPage.click("#room-ready-button");
  await playerTwoPage.click("#room-ready-button");
  await playerThreePage.click("#room-ready-button");

  await startCombat(hostPage);
  await startCombat(playerTwoPage);
  await startCombat(playerThreePage);

  await playerTwoPage.evaluate("window.__orbitalFoundry.setVirtualMoveVector(1, 0)");
  await playerThreePage.evaluate("window.__orbitalFoundry.setVirtualMoveVector(0, 1)");
  await playerTwoPage.waitForTimeout(700);
  await playerTwoPage.evaluate("window.__orbitalFoundry.setVirtualMoveVector(0, 0)");
  await playerThreePage.evaluate("window.__orbitalFoundry.setVirtualMoveVector(0, 0)");

  await hostPage.waitForFunction(() => {
    const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
    return players.length === 3 && new Set(players.map((player) => player.id)).size === 3;
  });

  await playerTwoPage.waitForFunction(() => {
    const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
    return players.length === 3 && new Set(players.map((player) => player.id)).size === 3;
  });
  await playerThreePage.waitForFunction(() => {
    const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
    return players.length === 3 && new Set(players.map((player) => player.id)).size === 3;
  });

  const hostSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoSnapshot = await playerTwoPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerThreeSnapshot = await playerThreePage.evaluate("window.__orbitalFoundry.getSnapshot()");
  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({ hostRoomId, hostSnapshot, playerTwoSnapshot, playerThreeSnapshot }, null, 2)
  );
  await hostPage.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await playerTwoPage.screenshot({ path: `${artifactDir}/player-two.png`, fullPage: true });
  await playerThreePage.screenshot({ path: `${artifactDir}/player-three.png`, fullPage: true });

  assertTeam(hostSnapshot, "host");
  assertTeam(playerTwoSnapshot, "player two");
  assertTeam(playerThreeSnapshot, "player three");

  console.log(
    JSON.stringify(
      {
        ok: true,
        hostRoomId,
        hostPlayers: hostSnapshot.team.players,
        playerTwoPlayers: playerTwoSnapshot.team.players,
        playerThreePlayers: playerThreeSnapshot.team.players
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
  await ensureMultiplayerPrep(page);
  await page.fill("#room-code-input", roomId);
  await page.click("#room-join-button");
  await page.waitForFunction(
    (expectedRoomId) => window.__orbitalFoundry.getSnapshot().coop?.roomId === expectedRoomId,
    roomId
  );
}

async function ensureMultiplayerPrep(page) {
  if (await page.locator("#start-multiplayer-button").isVisible().catch(() => false)) {
    await page.click("#start-multiplayer-button");
  }
  await page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
}

async function startCombat(page) {
  await page.evaluate("window.__orbitalFoundry.startRun()");
  await page.evaluate("window.__orbitalFoundry.setStage(0)");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().phase === 'combat'");
}

function assertTeam(snapshot, label) {
  const players = snapshot.team?.players ?? [];
  if (players.length !== 3) {
    throw new Error(`${label} expected three team players, got ${JSON.stringify(players)}`);
  }
  if (new Set(players.map((player) => player.id)).size !== 3) {
    throw new Error(`${label} expected unique team players, got ${JSON.stringify(players)}`);
  }
  if (!players.every((player) => player.status === "alive" && typeof player.reviveProgress === "number")) {
    throw new Error(`${label} expected synced revive state for all players, got ${JSON.stringify(players)}`);
  }
}
