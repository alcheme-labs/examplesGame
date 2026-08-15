import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/alcheme-chat-selection-ui";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";
await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();

try {
  await page.goto(gameUrl, { waitUntil: "networkidle" });
  await page.waitForFunction("() => Boolean(window.__orbitalFoundry?.getSnapshot)");
  await page.tap("#start-multiplayer-button");
  await page.evaluate(() => {
    const bridge = window.__orbitalFoundry;
    const base = bridge.getSnapshot();
    const messages = [
      {
        envelopeId: "message-a",
        senderPubkey: "WalletAlpha111111111111111111111111111111",
        senderHandle: "Aster",
        text: "Hold the left gate until the second pulse.",
        clientTimestamp: "2026-08-14T20:00:00.000Z",
        lamport: 1,
        isLocal: false
      },
      {
        envelopeId: "message-b",
        senderPubkey: "WalletBeta2222222222222222222222222222222",
        senderHandle: "Morrow",
        text: "Rotate after the coolant flare, not before it.",
        clientTimestamp: "2026-08-14T20:00:01.000Z",
        lamport: 2,
        isLocal: true
      }
    ];
    window.__lastSubmittedEnvelopeIds = null;
    window.__orbitalFoundry = {
      ...bridge,
      getSnapshot: () => ({
        ...base,
        chat: {
          provider: "alcheme",
          roomId: "room-ui-proof",
          roomKey: "external:last-ignition:party:room-ui-proof",
          status: "connected",
          messageCount: messages.length,
          messages
        }
      }),
      refreshAlchemeChat: async () => undefined,
      submitAlchemeChatMessages: async (envelopeIds) => {
        window.__lastSubmittedEnvelopeIds = envelopeIds;
        return envelopeIds.map((_, index) => ({ sourceMaterialId: 101 + index }));
      }
    };
  });

  await page.waitForSelector("#alcheme-chat-form:not([hidden])");
  const checkboxes = page.locator("#alcheme-chat-log input[type=checkbox]");
  if (await checkboxes.count() !== 2) {
    throw new Error("expected two selectable Alcheme messages");
  }
  await checkboxes.nth(0).check();
  await checkboxes.nth(1).check();
  await page.waitForSelector("#alcheme-chat-draft:not([hidden])");
  const draftText = await page.locator("#alcheme-chat-draft").innerText();
  for (const expected of ["Aster", "Morrow", "Hold the left gate", "Rotate after the coolant flare"]) {
    if (!draftText.includes(expected)) {
      throw new Error(`draft preview missing ${expected}`);
    }
  }
  await page.locator("#alcheme-chat-draft").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${artifactDir}/mobile-selection-preview.png`, fullPage: true });

  await page.tap("#alcheme-chat-submit-selection");
  await page.waitForFunction(() => Array.isArray(window.__lastSubmittedEnvelopeIds));
  const submitted = await page.evaluate(() => window.__lastSubmittedEnvelopeIds);
  if (JSON.stringify(submitted) !== JSON.stringify(["message-a", "message-b"])) {
    throw new Error(`unexpected submitted envelopes: ${JSON.stringify(submitted)}`);
  }
  const status = await page.$eval("#alcheme-chat-status", (output) => output.value || output.textContent || "");
  if (!/Circle review|圈层审核/i.test(status)) {
    throw new Error(`missing durable submission notice: ${status}`);
  }
  await page.screenshot({ path: `${artifactDir}/mobile-selection.png`, fullPage: true });
  console.log(JSON.stringify({ ok: true, submitted, draftText }, null, 2));
} finally {
  await context.close();
  await browser.close();
}
