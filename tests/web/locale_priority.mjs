import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/locale-priority";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(String(error)));

try {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "languages", {
      configurable: true,
      get: () => ["en-US", "zh-CN"]
    });
    Object.defineProperty(navigator, "language", {
      configurable: true,
      get: () => "en-US"
    });
    localStorage.removeItem("last-ignition.settings");
    localStorage.setItem("last-ignition.locale", "zh");
  });
  await page.goto(gameUrl, { waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");

  await assertLocale(page, {
    locale: "en",
    languageTag: "en",
    homeLabel: "Strategy Community"
  });
  await page.click("#start-community-button");
  await page.waitForSelector("#community-screen:not([hidden])");
  const communityTitle = await page.locator("#community-title").innerText();
  if (communityTitle !== "Strategy Community") {
    throw new Error(`expected English community title, got ${communityTitle}`);
  }
  await page.screenshot({ path: `${artifactDir}/english-primary.png`, fullPage: true });

  await page.evaluate(() => {
    localStorage.setItem("last-ignition.settings", JSON.stringify({
      locale: "zh",
      masterVolume: 0.8,
      muted: false
    }));
  });
  await page.goto(`${gameUrl}?lang=en`, { waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  await assertLocale(page, {
    locale: "en",
    languageTag: "en",
    homeLabel: "Strategy Community"
  });

  if (pageErrors.length > 0) {
    throw new Error(`browser page errors: ${JSON.stringify(pageErrors)}`);
  }

  const evidence = {
    browserLanguages: await page.evaluate(() => navigator.languages),
    locale: await page.evaluate(() => window.__orbitalFoundry.getSnapshot().settings.locale),
    documentLanguage: await page.getAttribute("html", "lang"),
    communityTitle
  };
  await writeFile(`${artifactDir}/state.json`, JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ ok: true, ...evidence }, null, 2));
} finally {
  await context.close();
  await browser.close();
}

async function assertLocale(page, expected) {
  const actual = {
    locale: await page.evaluate(() => window.__orbitalFoundry.getSnapshot().settings.locale),
    languageTag: await page.getAttribute("html", "lang"),
    homeLabel: await page.locator("#start-community-button").innerText()
  };
  if (
    actual.locale !== expected.locale ||
    actual.languageTag !== expected.languageTag ||
    actual.homeLabel !== expected.homeLabel
  ) {
    throw new Error(`locale readback mismatch: ${JSON.stringify({ expected, actual })}`);
  }
}
