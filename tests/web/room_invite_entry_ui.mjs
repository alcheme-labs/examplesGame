import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = process.env.ARTIFACT_DIR ?? "output/room-invite-entry-ui";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4174";
const staleRoomId = `room-expired-${Date.now().toString(36)}`;
await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 714, height: 1646 } });
const page = await context.newPage();
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(error.message));

try {
  const url = new URL(gameUrl);
  url.searchParams.set("wallet", "dev");
  url.searchParams.set("alchemeRoomId", staleRoomId);
  await page.goto(url.toString(), { waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__orbitalFoundry?.getSnapshot));
  await page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
  await page.waitForFunction(() => {
    const status = document.querySelector("#room-lobby-status")?.value ?? "";
    return /offline|expired|离线|失效/i.test(status);
  });

  const state = await page.evaluate((roomId) => ({
    role: window.__orbitalFoundry?.getSnapshot().coop?.role,
    roomStatus: document.querySelector("#room-lobby-status")?.value,
    roomCard: document.querySelector(`[data-room-id="${CSS.escape(roomId)}"]`)?.textContent?.replace(/\s+/g, " ").trim(),
    joinDisabled: document.querySelector("#room-join-button")?.disabled,
    joinPrimary: document.querySelector("#room-join-button")?.classList.contains("is-primary"),
    chatHidden: document.querySelector("#alcheme-chat-form")?.hidden
  }), staleRoomId);

  if (state.role !== "solo") throw new Error(`stale invite must not imply membership: ${JSON.stringify(state)}`);
  if (!state.joinDisabled || state.joinPrimary) throw new Error(`stale invite must not expose an active join CTA: ${JSON.stringify(state)}`);
  if (!state.chatHidden) throw new Error(`stale invite must not show room chat: ${JSON.stringify(state)}`);
  if (state.roomCard?.includes("0/3")) throw new Error(`unverified invite must not be presented as a live 0/3 room: ${JSON.stringify(state)}`);
  if (!/unverified|待确认/i.test(state.roomCard ?? "")) throw new Error(`stale invite card must expose unverified availability: ${JSON.stringify(state)}`);
  if (errors.length) throw new Error(`browser errors: ${errors.join(" | ")}`);

  await page.fill("#room-code-input", "room-manual-not-yet-listed");
  const manualJoin = await page.evaluate(() => ({
    disabled: document.querySelector("#room-join-button")?.disabled,
    primary: document.querySelector("#room-join-button")?.classList.contains("is-primary")
  }));
  if (manualJoin.disabled || !manualJoin.primary) {
    throw new Error(`a manually entered room code was blocked before server verification: ${JSON.stringify(manualJoin)}`);
  }

  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ ok: true, staleRoomId, state, manualJoin }, null, 2));
  await page.screenshot({ path: `${artifactDir}/stale-invite.png`, fullPage: true });
  console.log(JSON.stringify({ ok: true, staleRoomId, state, manualJoin }, null, 2));
} finally {
  await context.close();
  await browser.close();
}
