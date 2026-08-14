import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/mobile-game-lobby-ux";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await desktop.newPage();

try {
  await page.goto(gameUrl, { waitUntil: "networkidle" });
  await page.waitForSelector("canvas", { state: "attached" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");

  await expectVisible(page, "#mobile-game-shell");
  await expectVisible(page, "#start-screen");
  await expectVisible(page, "#start-solo-button");
  await expectVisible(page, "#start-multiplayer-button");
  await expectVisible(page, "#start-settings-button");
  await expectHidden(page, "#game-root");
  await expectHidden(page, ".masthead");

  const initialText = await page.locator("body").innerText();
  if (/coopTransport|alchemeApi|LiveKit data channel|Relay fallback/i.test(initialText)) {
    throw new Error("default player-facing shell exposes transport or URL configuration");
  }

  await page.click("#start-multiplayer-button");
  await expectVisible(page, "#multiplayer-prep-screen");
  await expectVisible(page, "#matchmaking-button");
  await expectVisible(page, "#room-create-button");
  await expectVisible(page, "#room-code-input");
  await expectVisible(page, "#room-join-button");

  await page.click("#room-create-button");
  await page.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    return snapshot.coop?.role === "host" && snapshot.coop.roomId && snapshot.coop.capacity === 3;
  });
  const roomCode = await page.$eval("#room-code-input", (input) => input.value);
  if (!/^[a-z0-9-]{6,}$/i.test(roomCode)) {
    throw new Error(`expected readable generated room code, got ${roomCode}`);
  }

  const slotCount = await page.locator(".room-player-slot").count();
  if (slotCount !== 3) {
    throw new Error(`expected three squad slots, got ${slotCount}`);
  }

  await page.click("#room-copy-button");
  await page.waitForFunction(() => {
    const status = document.querySelector("#room-lobby-status")?.textContent ?? "";
    return /copied|复制|invite|邀请/i.test(status);
  }, { timeout: 4000 }).catch(() => undefined);

  const postCreateText = await page.locator("#multiplayer-prep-screen").innerText();
  if (/coopTransport|alchemeApi/i.test(postCreateText)) {
    throw new Error("multiplayer panel exposes technical URL parameters");
  }

  await page.screenshot({ path: `${artifactDir}/desktop-multiplayer.png`, fullPage: true });

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });
  const mobilePage = await mobile.newPage();
  await mobilePage.goto(gameUrl, { waitUntil: "networkidle" });
  await mobilePage.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  await expectVisible(mobilePage, "#mobile-game-shell");
  await expectVisible(mobilePage, "#start-screen");
  await expectVisible(mobilePage, "#start-multiplayer-button");
  await expectHidden(mobilePage, "#game-root");
  await expectHidden(mobilePage, "#mobile-controls");
  await mobilePage.tap("#start-multiplayer-button");
  await expectVisible(mobilePage, "#multiplayer-prep-screen");
  await assertRoomCodeInputContract(mobilePage);
  await assertRoomBrowserContract(mobilePage);

  const mobileRects = await mobilePage.evaluate(() => {
    const selectors = [
      "#multiplayer-prep-screen",
      "#room-create-button",
      "#room-code-input",
      "#room-search-input",
      "#room-ready-button"
    ];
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
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height
      };
    });
  });
  for (const rect of mobileRects) {
    if (
      !rect.mounted ||
      rect.left < -1 ||
      rect.top < -1 ||
      rect.right > 391 ||
      rect.bottom > 845 ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      throw new Error(`mobile lobby element outside viewport: ${JSON.stringify(rect)}`);
    }
  }

  await writeFile(`${artifactDir}/state.json`, JSON.stringify({
    roomCode,
    mobileRects
  }, null, 2));
  await mobilePage.screenshot({ path: `${artifactDir}/mobile-multiplayer.png`, fullPage: true });
  await mobile.close();

  console.log(JSON.stringify({ ok: true, roomCode, slotCount }, null, 2));
} finally {
  await desktop.close();
  await browser.close();
}

async function expectVisible(page, selector) {
  if (!(await page.locator(selector).first().isVisible())) {
    throw new Error(`${selector} is not visible`);
  }
}

async function expectHidden(page, selector) {
  if (await page.locator(selector).first().isVisible().catch(() => false)) {
    throw new Error(`${selector} should not be visible in the default mobile-game shell`);
  }
}

async function assertRoomCodeInputContract(page) {
  await expectVisible(page, "#room-code-input");
  await expectVisible(page, "#room-code-hint");

  const contract = await page.$eval("#room-code-input", (input) => ({
    inputMode: input.getAttribute("inputmode"),
    autoCapitalize: input.getAttribute("autocapitalize"),
    enterKeyHint: input.getAttribute("enterkeyhint"),
    spellcheck: input.getAttribute("spellcheck"),
    placeholder: input.getAttribute("placeholder"),
    describedBy: input.getAttribute("aria-describedby")
  }));
  if (contract.inputMode !== "text") {
    throw new Error(`room code input should open a text keyboard, got inputmode=${contract.inputMode}`);
  }
  if (contract.autoCapitalize !== "none") {
    throw new Error(`room code input should disable autocapitalize, got ${contract.autoCapitalize}`);
  }
  if (contract.enterKeyHint !== "join") {
    throw new Error(`room code input should use join enter key, got ${contract.enterKeyHint}`);
  }
  if (contract.spellcheck !== "false") {
    throw new Error(`room code input should disable spellcheck, got ${contract.spellcheck}`);
  }
  if (!/room-/.test(contract.placeholder ?? "")) {
    throw new Error(`room code placeholder should show a room-code example, got ${contract.placeholder}`);
  }
  if (!/\broom-code-hint\b/.test(contract.describedBy ?? "") || !/\broom-code-error\b/.test(contract.describedBy ?? "")) {
    throw new Error(`room code input should be described by hint and error text, got ${contract.describedBy}`);
  }

  const helperText = await page.locator("#room-code-hint").innerText();
  if (!/(字母|数字|短横线|letters|numbers|hyphens|invite link|邀请链接)/i.test(helperText)) {
    throw new Error(`room code helper should explain allowed input, got: ${helperText}`);
  }
}

async function assertRoomBrowserContract(page) {
  await expectVisible(page, ".room-directory");
  await expectVisible(page, "#room-search-input");
  await expectVisible(page, "#room-refresh-button");

  const browserText = await page.locator(".room-directory").innerText();
  if (!/(find rooms|search rooms|查找房间|搜索房间|房主|host|关卡|stage|人数|players)/i.test(browserText)) {
    throw new Error(`room browser should explain searchable room identity, got: ${browserText}`);
  }

  const searchContract = await page.$eval("#room-search-input", (input) => ({
    type: input.getAttribute("type"),
    inputMode: input.getAttribute("inputmode"),
    placeholder: input.getAttribute("placeholder"),
    autocomplete: input.getAttribute("autocomplete")
  }));
  if (searchContract.type !== "search") {
    throw new Error(`room search should use a search input, got type=${searchContract.type}`);
  }
  if (searchContract.inputMode !== "search") {
    throw new Error(`room search should open search keyboard, got inputmode=${searchContract.inputMode}`);
  }
  if (!/(host|stage|code|房主|关卡|房间码)/i.test(searchContract.placeholder ?? "")) {
    throw new Error(`room search placeholder should name searchable fields, got ${searchContract.placeholder}`);
  }
  if (searchContract.autocomplete !== "off") {
    throw new Error(`room search should disable autocomplete, got ${searchContract.autocomplete}`);
  }
}
