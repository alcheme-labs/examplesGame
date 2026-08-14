import os
import subprocess
import textwrap

game_url = os.environ.get("GAME_URL", "http://127.0.0.1:4173")

script = r"""
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/mobile-controls";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true
});

try {
  await page.goto(gameUrl, { waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  if (await page.locator("#mobile-controls").isVisible()) {
    throw new Error("#mobile-controls is visible before entering game state");
  }
  await page.tap("#start-solo-button");
  await page.tap("#solo-start-button");
  await page.waitForSelector("#game-root", { state: "visible" });
  const gameRootRect = await page.$eval("#game-root", (element) => {
    const rect = element.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, height: rect.height };
  });
  if (gameRootRect.top > 8 || gameRootRect.bottom < 700) {
    throw new Error(`mobile first viewport is not game-first: ${JSON.stringify(gameRootRect)}`);
  }
  const controlRects = await page.evaluate(() => {
    const selectors = ["#mobile-move-zone", "#mobile-dash-button", "#mobile-confirm-button", "#mobile-mute-button"];
    return selectors.map((selector) => {
      const element = document.querySelector(selector);
      if (!element) {
        return { selector, mounted: false };
      }
      const rect = element.getBoundingClientRect();
      return {
        selector,
        mounted: true,
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom
      };
    });
  });
  for (const rect of controlRects) {
    if (
      !rect.mounted ||
      rect.left < 0 ||
      rect.top < 0 ||
      rect.right > 390 ||
      rect.bottom > 844
    ) {
      throw new Error(`mobile control outside viewport: ${JSON.stringify(rect)}`);
    }
  }
  await page.waitForFunction(() => {
    const bridge = window.__orbitalFoundry;
    if (!bridge?.startRun || !bridge?.setStage || !bridge?.getSnapshot || !bridge?.setVirtualMoveVector) {
      return false;
    }
    bridge.startRun();
    bridge.setStage(0);
    return bridge.getSnapshot().phase === "combat";
  });
  await page.evaluate("window.__orbitalFoundry.setVirtualMoveVector(1, 0)");
  await page.waitForTimeout(400);
  await page.evaluate("window.__orbitalFoundry.setVirtualMoveVector(0, 0)");
  await page.tap("#mobile-mute-button");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().settings?.muted === true");
  await page.tap("#mobile-mute-button");
  await page.waitForFunction("() => window.__orbitalFoundry.getSnapshot().settings?.muted === false");
  const snapshot = await page.evaluate("window.__orbitalFoundry.getSnapshot()");
  await page.screenshot({ path: `${artifactDir}/mobile.png`, fullPage: true });
  await writeFile(`${artifactDir}/state.json`, JSON.stringify(snapshot, null, 2));
  const localPlayer = snapshot.team.players.find((player) => player.isLocal);
  if (!localPlayer || localPlayer.x <= 480) {
    throw new Error(`local player did not move right: ${JSON.stringify(localPlayer)}`);
  }
  const landscapePage = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true
  });
  await landscapePage.goto(gameUrl, { waitUntil: "networkidle" });
  await landscapePage.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  await landscapePage.tap("#start-solo-button");
  await landscapePage.tap("#solo-start-button");
  await landscapePage.waitForSelector("#game-root", { state: "visible" });
  const landscapeRects = await landscapePage.evaluate(() => {
    const canvas = document.querySelector("canvas")?.getBoundingClientRect();
    const move = document.querySelector("#mobile-move-zone")?.getBoundingClientRect();
    const dash = document.querySelector("#mobile-dash-button")?.getBoundingClientRect();
    return {
      canvas: canvas && { top: canvas.top, bottom: canvas.bottom, height: canvas.height },
      move: move && { left: move.left, bottom: move.bottom },
      dash: dash && { right: dash.right, bottom: dash.bottom }
    };
  });
  await landscapePage.screenshot({ path: `${artifactDir}/landscape.png`, fullPage: false });
  await landscapePage.close();
  if (!landscapeRects.canvas || landscapeRects.canvas.top > 1 || landscapeRects.canvas.bottom > 391 || landscapeRects.canvas.height < 360) {
    throw new Error(`landscape canvas is not handset-ready: ${JSON.stringify(landscapeRects.canvas)}`);
  }
  if (!landscapeRects.move || landscapeRects.move.left < 0 || landscapeRects.move.bottom > 390) {
    throw new Error(`landscape joystick outside viewport: ${JSON.stringify(landscapeRects.move)}`);
  }
  if (!landscapeRects.dash || landscapeRects.dash.right > 844 || landscapeRects.dash.bottom > 390) {
    throw new Error(`landscape action buttons outside viewport: ${JSON.stringify(landscapeRects.dash)}`);
  }
  console.log(JSON.stringify({ ok: true, localPlayer }, null, 2));
} finally {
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
