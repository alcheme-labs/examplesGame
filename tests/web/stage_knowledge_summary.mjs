import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/stage-knowledge-summary";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();

try {
  await page.goto(gameUrl, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot && window.__orbitalFoundry?.startRun)");
  await page.click("#start-solo-button");
  await page.waitForSelector("#solo-prep-screen:not([hidden])");
  await page.click("#solo-start-button");
  await page.waitForSelector("#game-root", { state: "visible" });
  await page.waitForFunction(() => window.__orbitalFoundry.getSnapshot().phase === "combat");

  await page.evaluate(() => {
    window.__orbitalFoundry.setStage(0);
    window.__orbitalFoundry.forceSummary(true);
  });

  await page.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    return snapshot.phase === "win" && snapshot.stageKnowledge?.latestInsight?.verified === true;
  });

  const summarySnapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  const summaryText = await page.evaluate("JSON.parse(window.render_game_to_text())");
  const discovered = summarySnapshot.stageKnowledge?.discovered?.["restore-ring"];

  if (!discovered) {
    throw new Error("restore-ring knowledge was not saved after a verified clear");
  }
  if (!summarySnapshot.stageKnowledge.latestInsight?.discovery?.includes("repair circle")) {
    throw new Error("summary insight did not describe the repair-circle pattern");
  }
  if ((summarySnapshot.stageKnowledge.assistMultiplier ?? 1) <= 1) {
    throw new Error("stage knowledge assist multiplier was not active after discovery");
  }
  if (summaryText.stageKnowledge?.latestInsight?.status !== "verified") {
    throw new Error("render_game_to_text did not expose the verified experience card");
  }

  await page.screenshot({ path: `${artifactDir}/summary.png`, fullPage: true });

  await page.evaluate(() => {
    window.__orbitalFoundry.setStage(0);
  });
  const replaySnapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  if ((replaySnapshot.stageKnowledge?.assistMultiplier ?? 1) <= 1) {
    throw new Error("discovered stage knowledge did not carry into the next run");
  }

  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  await page.click("#start-solo-button");
  await page.waitForSelector("#solo-prep-screen:not([hidden])");
  const soloKnowledgeText = await page.locator("#solo-knowledge-record").innerText();
  if (!/repair circle/i.test(soloKnowledgeText)) {
    throw new Error(`solo prep did not show discovered stage knowledge: ${soloKnowledgeText}`);
  }

  await page.click("#solo-back-button");
  await page.click("#start-multiplayer-button");
  await page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
  const roomKnowledgeText = await page.locator("#room-knowledge-record").innerText();
  if (!/repair circle/i.test(roomKnowledgeText)) {
    throw new Error(`multiplayer prep did not show discovered stage knowledge: ${roomKnowledgeText}`);
  }
  await page.screenshot({ path: `${artifactDir}/prep-knowledge.png`, fullPage: true });

  await writeFile(
    `${artifactDir}/state.json`,
    JSON.stringify({ summarySnapshot, summaryText, replaySnapshot, soloKnowledgeText, roomKnowledgeText }, null, 2)
  );
  console.log(JSON.stringify({ ok: true, assistMultiplier: replaySnapshot.stageKnowledge.assistMultiplier }, null, 2));
} finally {
  await context.close();
  await browser.close();
}
