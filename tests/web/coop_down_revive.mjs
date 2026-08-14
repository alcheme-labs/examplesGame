import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-down-revive";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=room-down-revive`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => {
    const bridge = window.__orbitalFoundry;
    if (!bridge?.hostCoopRoom || !bridge?.setStage || !bridge?.__debugAddRemotePlayer || !bridge?.__debugDamageTeamPlayer) {
      return false;
    }
    bridge.hostCoopRoom();
    bridge.setStage(0);
    bridge.clearEnemies();
    bridge.__debugAddRemotePlayer({ id: "player-alpha", displayName: "Morrow", x: 516, y: 270, hull: 100, maxHull: 100 });
    bridge.__debugAddRemotePlayer({ id: "player-beta", displayName: "Ione", x: 540, y: 270, hull: 100, maxHull: 100 });
    return bridge.getSnapshot().team?.players.length === 3;
  });

  await page.evaluate("window.__orbitalFoundry.__debugDamageTeamPlayer('player-alpha', 999)");
  await page.evaluate("window.advanceTime(120)");
  let snapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const downed = snapshot.team.players.find((player) => player.id === "player-alpha");
  if (snapshot.phase !== "combat" || downed?.status !== "downed" || downed?.isAlive !== false) {
    throw new Error(`expected player-alpha downed without run failure, got ${JSON.stringify({ phase: snapshot.phase, downed })}`);
  }
  await page.screenshot({ path: `${artifactDir}/downed.png`, fullPage: true });

  await page.evaluate("window.__orbitalFoundry.setVirtualConfirmPressed(true)");
  await page.evaluate("window.advanceTime(2600)");
  await page.evaluate("window.__orbitalFoundry.setVirtualConfirmPressed(false)");
  snapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const revived = snapshot.team.players.find((player) => player.id === "player-alpha");
  if (revived?.status !== "alive" || revived?.hull <= 0 || revived?.reviveProgress !== 0) {
    throw new Error(`expected player-alpha revived by local confirm, got ${JSON.stringify(revived)}`);
  }
  await page.screenshot({ path: `${artifactDir}/revived.png`, fullPage: true });

  await page.evaluate(() => {
    window.__orbitalFoundry.__debugDamageTeamPlayer("host", 999);
    window.__orbitalFoundry.__debugDamageTeamPlayer("player-alpha", 999);
    window.__orbitalFoundry.__debugDamageTeamPlayer("player-beta", 999);
  });
  await page.evaluate("window.advanceTime(120)");
  snapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  if (snapshot.phase !== "lose") {
    throw new Error(`expected all-downed team to lose, got phase ${snapshot.phase}`);
  }
  if (
    snapshot.completionReceipt?.schemaVersion !== 2 ||
    snapshot.completionReceipt?.status !== "preview" ||
    snapshot.completionReceipt?.participants?.length !== 3 ||
    !snapshot.completionReceipt.participants.every((participant) => participant.peerId)
  ) {
    throw new Error(`expected v2 preview receipt with three participant records, got ${JSON.stringify(snapshot.completionReceipt)}`);
  }

  await writeFile(`${artifactDir}/state.json`, JSON.stringify(snapshot, null, 2));
  await page.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  console.log(JSON.stringify({ ok: true, finalPhase: snapshot.phase, revived }, null, 2));
} finally {
  await browser.close();
}
