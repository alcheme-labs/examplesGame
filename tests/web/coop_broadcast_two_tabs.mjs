import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-broadcast-two-tabs";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const hostPage = await context.newPage();
const guestPage = await context.newPage();

try {
  await hostPage.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=room-test`, { waitUntil: "networkidle" });
  await hostPage.waitForFunction("() => Boolean(window.__orbitalFoundry?.hostCoopRoom)");
  await ensureMultiplayerPrep(hostPage);

  await hostPage.click("#room-create-button");
  await hostPage.waitForFunction(() => {
    const snapshotRoomId = window.__orbitalFoundry.getSnapshot().coop?.roomId;
    const inputRoomId = document.querySelector("#room-code-input")?.value;
    return (
      window.__orbitalFoundry.getSnapshot().coop?.role === "host" &&
      typeof snapshotRoomId === "string" &&
      snapshotRoomId !== "room-test" &&
      inputRoomId === snapshotRoomId
    );
  });
  const hostRoomId = await hostPage.$eval("#room-code-input", (input) => input.value);

  await guestPage.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=${encodeURIComponent(hostRoomId)}`, { waitUntil: "networkidle" });
  await guestPage.waitForFunction("() => Boolean(window.__orbitalFoundry?.joinCoopRoom)");
  await ensureMultiplayerPrep(guestPage);
  await guestPage.fill("#room-code-input", hostRoomId);
  await guestPage.click("#room-join-button");
  await guestPage.waitForFunction(
    (roomId) => window.__orbitalFoundry.getSnapshot().coop?.roomId === roomId,
    hostRoomId
  );
  await hostPage.waitForFunction("() => !document.querySelector('#room-ready-button')?.disabled");
  await guestPage.waitForFunction("() => !document.querySelector('#room-ready-button')?.disabled");
  await hostPage.click("#room-ready-button");
  await guestPage.click("#room-ready-button");

  await hostPage.evaluate("window.__orbitalFoundry.startRun()");
  await guestPage.evaluate("window.__orbitalFoundry.startRun()");
  await hostPage.evaluate("window.__orbitalFoundry.setStage(0)");
  await guestPage.evaluate("window.__orbitalFoundry.setStage(0)");
  await hostPage.waitForFunction("() => window.__orbitalFoundry.getSnapshot().phase === 'combat'");
  await guestPage.waitForFunction("() => window.__orbitalFoundry.getSnapshot().phase === 'combat'");
  await hostPage.waitForFunction(() => (window.__orbitalFoundry.getSnapshot().team?.players ?? []).length === 2);

  const before = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  await guestPage.evaluate("window.__orbitalFoundry.setVirtualMoveVector(1, 0)");
  await guestPage.waitForTimeout(700);
  await guestPage.evaluate("window.__orbitalFoundry.setVirtualMoveVector(0, 0)");
  await hostPage.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry.getSnapshot();
    const remote = snapshot.team?.players.find((player) => !player.isLocal);
    return Boolean(remote && remote.x > 480);
  });

  const hostSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const guestSnapshot = await guestPage.evaluate("window.__orbitalFoundry.getSnapshot()");

  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ hostSnapshot, guestSnapshot }, null, 2));
  await hostPage.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await guestPage.screenshot({ path: `${artifactDir}/guest.png`, fullPage: true });

  if (!hostSnapshot.coop || hostSnapshot.coop.role !== "host") {
    throw new Error("host did not enter co-op host mode");
  }
  if (!guestSnapshot.coop || guestSnapshot.coop.role !== "guest") {
    throw new Error("guest did not enter co-op guest mode");
  }
  if (hostSnapshot.coop.capacity !== 3 || !Array.isArray(hostSnapshot.coop.players)) {
    throw new Error(`host did not expose a capacity-three room state: ${JSON.stringify(hostSnapshot.coop)}`);
  }
  if (hostSnapshot.coop.players.length > 3) {
    throw new Error(`host exposed too many room players: ${JSON.stringify(hostSnapshot.coop.players)}`);
  }
  if (!hostSnapshot.team || hostSnapshot.team.players.length !== 2) {
    throw new Error("host did not render two team players");
  }
  const beforeRemote = before.team?.players.find((player) => !player.isLocal);
  const afterRemote = hostSnapshot.team.players.find((player) => !player.isLocal);
  if (!beforeRemote || !afterRemote || afterRemote.x <= beforeRemote.x) {
    throw new Error("guest movement did not advance on the host authoritative snapshot");
  }

  console.log(JSON.stringify({ ok: true, hostRoomId, players: hostSnapshot.team.players }, null, 2));
} finally {
  await context.close();
  await browser.close();
}

async function ensureMultiplayerPrep(page) {
  if (await page.locator("#start-multiplayer-button").isVisible().catch(() => false)) {
    await page.click("#start-multiplayer-button");
  }
  await page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
}
