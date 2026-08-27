import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/mobile-wallet-handoff";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.2:4173";
const androidUserAgent =
  "Mozilla/5.0 (Linux; Android 13; 23046PNC9C) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  userAgent: androidUserAgent,
});
const page = await context.newPage();
const pageErrors = [];
let phantomUrl = null;

page.on("pageerror", (error) => pageErrors.push(String(error)));
await page.route("https://phantom.app/**", async (route) => {
  phantomUrl = route.request().url();
  await route.abort("aborted");
});

try {
  await page.goto(gameUrl, { waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  await page.tap("#start-multiplayer-button");
  await page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
  await page.tap("#wallet-connect-button");
  await page.waitForTimeout(750);

  const identityText = await page.locator("#wallet-identity-value").innerText();
  await page.screenshot({ path: `${artifactDir}/mobile-wallet.png`, fullPage: true });

  if (!phantomUrl) {
    throw new Error(`expected Phantom mobile handoff, got identity=${identityText}`);
  }
  const parsed = new URL(phantomUrl);
  const encodedTarget = parsed.pathname.slice("/ul/browse/".length);
  const targetUrl = decodeURIComponent(encodedTarget);
  const canonicalGameUrl = new URL(gameUrl).href;
  if (targetUrl !== canonicalGameUrl) {
    throw new Error(`Phantom target mismatch: expected=${canonicalGameUrl} actual=${targetUrl}`);
  }
  if (parsed.searchParams.get("ref") !== new URL(gameUrl).origin) {
    throw new Error(`Phantom ref mismatch: ${parsed.searchParams.get("ref")}`);
  }
  if (pageErrors.length > 0) {
    throw new Error(`browser page errors: ${JSON.stringify(pageErrors)}`);
  }

  const evidence = { ok: true, gameUrl, phantomUrl, targetUrl, identityText };
  await writeFile(`${artifactDir}/state.json`, JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
} finally {
  await context.close();
  await browser.close();
}
