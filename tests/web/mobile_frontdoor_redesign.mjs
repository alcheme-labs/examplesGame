import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/mobile-frontdoor-redesign";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await desktop.newPage();
const defaultRoomNetworkErrors = watchRoomNetworkErrors(page);

try {
  await openGame(page);

  await expectVisible(page, "#start-screen");
  await expectHidden(page, "#game-root");
  await expectHidden(page, "#mobile-controls");
  await expectHidden(page, "#solo-prep-screen");
  await expectHidden(page, "#multiplayer-prep-screen");
  await page.waitForTimeout(600);
  assertNoRoomNetworkErrors(defaultRoomNetworkErrors, "default start screen");
  await assertNoTechnicalText(page, "default start screen");
  await assertTwoOrThreePlayerCopy(page, "#frontdoor-status", "default start screen");
  await page.screenshot({ path: `${artifactDir}/start-desktop.png`, fullPage: true });

  await page.click("#start-solo-button");
  await expectVisible(page, "#solo-prep-screen");
  await expectHidden(page, "#game-root");
  await expectHidden(page, "#mobile-controls");
  await expectHidden(page, "#solo-chassis-select");
  await expectHidden(page, "#solo-stage-select");
  await expectVisible(page, "#solo-chassis-picker");
  await expectVisible(page, "#solo-stage-picker");
  await expectVisible(page, "#solo-start-button");
  await assertPickerOpens(page, "#solo-stage-picker", "desktop solo stage");
  await page.waitForTimeout(400);
  assertNoRoomNetworkErrors(defaultRoomNetworkErrors, "solo prep screen");
  await page.screenshot({ path: `${artifactDir}/solo-prep-desktop.png`, fullPage: true });

  await page.click("#solo-start-button");
  await expectVisible(page, "#game-root");
  await expectHidden(page, "#start-screen");
  await expectHidden(page, "#solo-prep-screen");
  await page.waitForFunction(() => window.__orbitalFoundry.getSnapshot().phase === "combat");

  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  await page.click("#start-multiplayer-button");
  await expectVisible(page, "#multiplayer-prep-screen");
  await expectHidden(page, "#game-root");
  await expectHidden(page, "#mobile-controls");
  await expectVisible(page, "#room-create-button");
  await expectVisible(page, "#room-code-input");
  await expectVisible(page, "#room-ready-button");
  await expectHidden(page, "#room-stage-select");
  await expectVisible(page, "#room-stage-picker");
  await expectHidden(page, "#multiplayer-start-button");
  await assertTwoOrThreePlayerCopy(page, "#multiplayer-prep-screen .prep-header", "multiplayer prep");
  await assertNoTechnicalText(page, "multiplayer prep");

  await page.click("#room-create-button");
  await page.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    return snapshot.coop?.role === "host" && snapshot.coop.roomId && snapshot.coop.capacity === 3;
  });
  const roomCode = await page.$eval("#room-code-input", (input) => input.value);
  const slotCount = await page.locator(".room-player-slot").count();
  if (!/^[a-z0-9-]{6,}$/i.test(roomCode)) {
    throw new Error(`expected readable room code, got ${roomCode}`);
  }
  if (slotCount !== 3) {
    throw new Error(`expected three multiplayer slots, got ${slotCount}`);
  }
  await page.screenshot({ path: `${artifactDir}/multiplayer-prep-desktop.png`, fullPage: true });

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });
  const mobilePage = await mobile.newPage();
  await openGame(mobilePage);
  await expectVisible(mobilePage, "#start-screen");
  await expectHidden(mobilePage, "#game-root");
  await expectHidden(mobilePage, "#mobile-controls");
  await assertRectsInViewport(mobilePage, ["#start-screen", "#start-solo-button", "#start-multiplayer-button"]);
  await mobilePage.screenshot({ path: `${artifactDir}/start-mobile.png`, fullPage: true });

  await mobilePage.tap("#start-solo-button");
  await expectVisible(mobilePage, "#solo-prep-screen");
  await expectHidden(mobilePage, "#game-root");
  await expectHidden(mobilePage, "#solo-chassis-select");
  await expectHidden(mobilePage, "#solo-stage-select");
  await assertRectsInViewport(mobilePage, ["#solo-prep-screen", "#solo-chassis-picker", "#solo-stage-picker", "#solo-start-button"]);
  await assertPickerChangesValue(mobilePage, "#solo-stage-picker", "#solo-stage-select", "mobile solo stage");
  await mobilePage.screenshot({ path: `${artifactDir}/solo-prep-mobile.png`, fullPage: true });

  await mobilePage.tap("#solo-back-button");
  await mobilePage.tap("#start-multiplayer-button");
  await expectVisible(mobilePage, "#multiplayer-prep-screen");
  await expectHidden(mobilePage, "#game-root");
  await expectHidden(mobilePage, "#mobile-controls");
  await expectHidden(mobilePage, "#multiplayer-start-button");
  await expectHidden(mobilePage, "#room-stage-select");
  await assertRectsInViewport(mobilePage, ["#multiplayer-prep-screen", "#room-create-button", "#room-code-input", "#room-stage-picker", "#room-ready-button"]);
  await mobilePage.screenshot({ path: `${artifactDir}/multiplayer-prep-mobile.png`, fullPage: true });

  await mobilePage.tap("#multiplayer-back-button");
  await mobilePage.tap("#start-solo-button");
  await mobilePage.tap("#solo-start-button");
  await expectVisible(mobilePage, "#game-root");
  await expectVisible(mobilePage, "#mobile-controls");
  await expectVisible(mobilePage, "#mobile-move-zone");
  await expectVisible(mobilePage, "#mobile-dash-button");
  await mobilePage.tap("#mobile-confirm-button");
  await mobilePage.waitForFunction(() => window.__orbitalFoundry.getSnapshot().phase === "combat");
  await assertRectsInViewport(mobilePage, ["#game-root", "#mobile-move-zone", "#mobile-dash-button", "#mobile-confirm-button"]);
  await mobilePage.screenshot({ path: `${artifactDir}/game-mobile.png`, fullPage: true });
  await mobile.close();

  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ roomCode, slotCount }, null, 2));
  console.log(JSON.stringify({ ok: true, roomCode, slotCount }, null, 2));
} finally {
  await desktop.close();
  await browser.close();
}

async function openGame(targetPage) {
  await targetPage.goto(gameUrl, { waitUntil: "networkidle" });
  await targetPage.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
}

function watchRoomNetworkErrors(targetPage) {
  const failures = [];
  targetPage.on("response", (response) => {
    const url = response.url();
    if (response.status() >= 400 && /external-apps|rooms|alcheme/i.test(url)) {
      failures.push(`${response.status()} ${url}`);
    }
  });
  targetPage.on("console", (message) => {
    const text = message.text();
    if (message.type() === "error" && /external-apps|Too Many Requests|alcheme/i.test(text)) {
      failures.push(`console ${text}`);
    }
  });
  return failures;
}

function assertNoRoomNetworkErrors(failures, label) {
  if (failures.length > 0) {
    throw new Error(`${label} should not initialize room network: ${failures.join(" | ")}`);
  }
}

async function expectVisible(targetPage, selector) {
  if (!(await targetPage.locator(selector).first().isVisible().catch(() => false))) {
    throw new Error(`${selector} is not visible`);
  }
}

async function expectHidden(targetPage, selector) {
  if (await targetPage.locator(selector).first().isVisible().catch(() => false)) {
    throw new Error(`${selector} should be hidden`);
  }
}

async function assertNoTechnicalText(targetPage, label) {
  const text = await targetPage.locator("body").innerText();
  if (/coopTransport|alchemeApi|voice=|LiveKit data channel/i.test(text)) {
    throw new Error(`${label} exposes technical transport text`);
  }
}

async function assertTwoOrThreePlayerCopy(targetPage, selector, label) {
  const text = await targetPage.locator(selector).innerText();
  if (!/2-3/.test(text)) {
    throw new Error(`${label} should say multiplayer supports 2-3 players, got: ${text}`);
  }
}

async function assertPickerOpens(targetPage, triggerSelector, label) {
  await targetPage.click(triggerSelector);
  await expectVisible(targetPage, "#mobile-picker-sheet");
  const optionCount = await targetPage.locator("#mobile-picker-options button").count();
  if (optionCount < 1) {
    throw new Error(`${label} picker did not render options`);
  }
  await targetPage.click("#mobile-picker-close-button");
  await expectHidden(targetPage, "#mobile-picker-sheet");
}

async function assertPickerChangesValue(targetPage, triggerSelector, selectSelector, label) {
  const before = await targetPage.$eval(selectSelector, (select) => select.value);
  await targetPage.click(triggerSelector);
  await expectVisible(targetPage, "#mobile-picker-sheet");
  const optionCount = await targetPage.locator("#mobile-picker-options button").count();
  if (optionCount < 2) {
    throw new Error(`${label} picker needs at least two options`);
  }
  await targetPage.locator("#mobile-picker-options button").nth(1).click();
  await expectHidden(targetPage, "#mobile-picker-sheet");
  const after = await targetPage.$eval(selectSelector, (select) => select.value);
  if (after === before) {
    throw new Error(`${label} picker did not update hidden select value`);
  }
}

async function assertRectsInViewport(targetPage, selectors) {
  const rects = await targetPage.evaluate((selectorList) => {
    return selectorList.map((selector) => {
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
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight
      };
    });
  }, selectors);

  for (const rect of rects) {
    if (
      !rect.mounted ||
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect.left < -1 ||
      rect.top < -1 ||
      rect.right > rect.viewportWidth + 1 ||
      rect.bottom > rect.viewportHeight + 1
    ) {
      throw new Error(`element outside viewport: ${JSON.stringify(rect)}`);
    }
  }
}
