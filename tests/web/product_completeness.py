import os
import subprocess
import textwrap

game_url = os.environ.get("GAME_URL", "http://127.0.0.1:4173")

script = r"""
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/product-completeness";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
const approvedSyncLabels = [
  "Synced co-op: local broadcast",
  "Synced co-op: LiveKit data",
  "Co-op shell only",
  "LiveKit data unavailable",
  "Local room shell",
  "Alcheme room mode",
  "同步协作：本地双开",
  "同步协作：LiveKit 数据通道",
  "仅房间壳",
  "LiveKit 数据通道不可用",
  "本地房间壳",
  "Alcheme 房间模式"
];

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await desktop.newPage();

try {
  await page.goto(gameUrl, { waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  const bodyText = await page.locator("body").innerText();
  if (/connect wallet|wallet required|连接钱包/.test(bodyText.toLowerCase())) {
    throw new Error("wallet prompt appeared before gameplay");
  }
  for (const selector of ["#mobile-game-shell", "#start-screen", "#start-solo-button", "#start-multiplayer-button", "#start-settings-button"]) {
    if (!(await page.locator(selector).isVisible())) {
      throw new Error(`${selector} is not visible on desktop front door`);
    }
  }
  if (await page.locator("#game-root").isVisible()) {
    throw new Error("#game-root is visible before a run starts");
  }
  if (await page.locator(".masthead").isVisible()) {
    throw new Error("marketing masthead is visible before the mobile game shell");
  }
  await page.click("#start-multiplayer-button");
  await page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
  for (const selector of ["#room-create-button", "#room-join-button", "#room-ready-button", "#room-stage-picker"]) {
    if (!(await page.locator(selector).isVisible())) {
      throw new Error(`${selector} is not visible on desktop`);
    }
  }
  const statusText = await page.$eval("#room-lobby-status", (element) => element.textContent || element.value || "");
  if (!approvedSyncLabels.some((label) => statusText.includes(label))) {
    throw new Error(`unexpected sync label: ${statusText}`);
  }
  const snapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  if (
    /Synced co-op: LiveKit data/.test(statusText) &&
    (snapshot.sync?.dataChannelStatus !== "available" || snapshot.sync?.status !== "connected")
  ) {
    throw new Error("LiveKit label shown without available data channel");
  }
  await page.screenshot({ path: `${artifactDir}/desktop.png`, fullPage: true });

  await page.evaluate("window.__orbitalFoundry.startRun('striker-frame')");
  await page.evaluate("window.__orbitalFoundry.setStage(0)");
  await page.evaluate("window.__orbitalFoundry.forceSummary(true)");
  const summarySnapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  if (!summarySnapshot.completionReceipt) {
    throw new Error("completion receipt missing after summary");
  }
  if (!summarySnapshot.solanaMemoPreview) {
    throw new Error("Solana memo preview missing after summary");
  }
  if (
    !summarySnapshot.completionReceipt.transactionSignature &&
    !summarySnapshot.summaryConnectionLine?.includes("Solana memo preview")
  ) {
    throw new Error("summary did not label chain UI as Solana memo preview");
  }
  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ snapshot, summarySnapshot, statusText }, null, 2));

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });
  const mobilePage = await mobile.newPage();
  await mobilePage.goto(gameUrl, { waitUntil: "networkidle" });
  await mobilePage.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  if ((await mobilePage.locator("#mobile-controls").count()) !== 1) {
    throw new Error("#mobile-controls is not mounted on mobile");
  }
  if (await mobilePage.locator("#mobile-controls").isVisible()) {
    throw new Error("#mobile-controls is visible before a run starts");
  }
  for (const selector of ["#mobile-game-shell", "#start-screen", "#start-multiplayer-button"]) {
    if (!(await mobilePage.locator(selector).isVisible())) {
      throw new Error(`${selector} is not visible on mobile front door`);
    }
  }
  await mobilePage.tap("#start-multiplayer-button");
  await mobilePage.waitForSelector("#multiplayer-prep-screen:not([hidden])");
  for (const selector of ["#room-lobby-status", "#room-create-button", "#room-ready-button"]) {
    if (!(await mobilePage.locator(selector).isVisible())) {
      throw new Error(`${selector} is not visible on mobile`);
    }
  }
  await mobilePage.tap("#multiplayer-back-button");
  await mobilePage.tap("#start-solo-button");
  await mobilePage.tap("#solo-start-button");
  await mobilePage.waitForSelector("#game-root", { state: "visible" });
  for (const selector of ["#mobile-move-zone", "#mobile-dash-button"]) {
    if (!(await mobilePage.locator(selector).isVisible())) {
      throw new Error(`${selector} is not visible in mobile game state`);
    }
  }
  await mobilePage.screenshot({ path: `${artifactDir}/mobile.png`, fullPage: true });
  await mobile.close();

  console.log(JSON.stringify({ ok: true, statusText }, null, 2));
} finally {
  await desktop.close();
  await browser.close();
}
"""

subprocess.run(
    ["node", "--input-type=module", "-"],
    input=textwrap.dedent(script),
    text=True,
    check=True,
    env={**os.environ, "GAME_URL": game_url},
)
