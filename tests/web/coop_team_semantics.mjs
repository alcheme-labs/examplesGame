import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-team-semantics";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=room-team-semantics`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => {
    const bridge = window.__orbitalFoundry;
    if (!bridge?.hostCoopRoom || !bridge?.setStage || !bridge?.__debugAddRemotePlayer || !bridge?.clearEnemies) {
      return false;
    }
    bridge.hostCoopRoom();
    bridge.setStage(0);
    bridge.__debugAddRemotePlayer({ id: "player-alpha", displayName: "Morrow", x: 746, y: 164, hull: 100, maxHull: 100 });
    bridge.__debugAddRemotePlayer({ id: "player-beta", displayName: "Ione", x: 770, y: 164, hull: 100, maxHull: 100 });
    bridge.clearEnemies();
    return bridge.getSnapshot().coop?.role === "host";
  });
  await page.waitForTimeout(200);
  await page.waitForFunction("() => typeof window.advanceTime === 'function'");
  await page.evaluate("window.advanceTime(1600)");
  await page.evaluate(() => {
    window.__orbitalFoundry.clearEnemies();
    window.__orbitalFoundry.spawnEnemy("scrapling");
  });

  const snapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const textSnapshot = await page.evaluate("JSON.parse(window.render_game_to_text())");
  await writeFile(`${artifactDir}/state.json`, JSON.stringify(snapshot, null, 2));
  await writeFile(`${artifactDir}/text-state.json`, JSON.stringify(textSnapshot, null, 2));
  await page.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });

  if (!snapshot.team || snapshot.team.players.length !== 3) {
    throw new Error("expected three team players");
  }
  if (!snapshot.objectiveDebug || snapshot.objectiveDebug.progress <= 0) {
    throw new Error(`expected remote player to advance objective, got ${JSON.stringify(snapshot.objectiveDebug)}`);
  }
  const firstEnemy = textSnapshot.enemies?.[0];
  if (!firstEnemy || firstEnemy.kind !== "scrapling" || firstEnemy.hp !== 26) {
    throw new Error(`expected three-player co-op tuning to scale scrapling hp to 26, got ${JSON.stringify(firstEnemy)}`);
  }

  console.log(JSON.stringify({ ok: true, objective: snapshot.objectiveDebug, enemy: firstEnemy }, null, 2));
} finally {
  await browser.close();
}
