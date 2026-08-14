import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-result-publish-apply";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const hostPage = await context.newPage();
const playerTwoPage = await context.newPage();
const playerThreePage = await context.newPage();

try {
  await hostPage.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=room-result-publish-apply`, { waitUntil: "networkidle" });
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
  await playerTwoPage.waitForFunction(() => (window.__orbitalFoundry.getSnapshot().team?.players ?? []).length === 3);
  await playerThreePage.waitForFunction(() => (window.__orbitalFoundry.getSnapshot().team?.players ?? []).length === 3);

  await hostPage.evaluate(() => {
    window.__orbitalFoundry.setScrap(77);
    window.__orbitalFoundry.forceSummary(true);
  });

  await Promise.all([
    waitForResult(playerTwoPage),
    waitForResult(playerThreePage)
  ]);

  const hostSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerTwoSnapshot = await playerTwoPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const playerThreeSnapshot = await playerThreePage.evaluate("window.__orbitalFoundry.getSnapshot()");
  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ hostRoomId, hostSnapshot, playerTwoSnapshot, playerThreeSnapshot }, null, 2));
  await hostPage.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await playerTwoPage.screenshot({ path: `${artifactDir}/player-two.png`, fullPage: true });
  await playerThreePage.screenshot({ path: `${artifactDir}/player-three.png`, fullPage: true });

  assertResult(playerTwoSnapshot, "player two");
  assertResult(playerThreeSnapshot, "player three");

  console.log(
    JSON.stringify(
      {
        ok: true,
        host: summarize(hostSnapshot),
        playerTwo: summarize(playerTwoSnapshot),
        playerThree: summarize(playerThreeSnapshot)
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

async function waitForResult(page) {
  await page.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    return snapshot.phase === "win" &&
      snapshot.completionReceipt?.schemaVersion === 2 &&
      snapshot.completionReceipt?.status === "preview" &&
      snapshot.completionReceipt?.participants?.length === 3 &&
      snapshot.solanaMemoPreview?.participants?.length === 3;
  }, { timeout: 6000 });
}

function assertResult(snapshot, label) {
  if (snapshot.phase !== "win") {
    throw new Error(`${label}: expected win phase, got ${snapshot.phase}`);
  }
  if (snapshot.scrap !== 77) {
    throw new Error(`${label}: expected host scrap 77, got ${snapshot.scrap}`);
  }
  if (snapshot.completionReceipt?.schemaVersion !== 2 || snapshot.completionReceipt?.status !== "preview") {
    throw new Error(`${label}: expected v2 preview receipt, got ${JSON.stringify(snapshot.completionReceipt)}`);
  }
  if (snapshot.completionReceipt.participants.length !== 3) {
    throw new Error(`${label}: expected three receipt participants, got ${JSON.stringify(snapshot.completionReceipt.participants)}`);
  }
  if (snapshot.solanaMemoPreview?.participants?.length !== 3) {
    throw new Error(`${label}: expected three memo participants, got ${JSON.stringify(snapshot.solanaMemoPreview)}`);
  }
}

function summarize(snapshot) {
  return {
    phase: snapshot.phase,
    scrap: snapshot.scrap,
    receiptParticipants: snapshot.completionReceipt?.participants?.map((participant) => participant.peerId),
    memoParticipants: snapshot.solanaMemoPreview?.participants
  };
}
