import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = "output/coop-down-revive-two-tabs";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4173";

await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const hostPage = await context.newPage();
const guestPage = await context.newPage();

try {
  await hostPage.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=room-down-revive-two-tabs`, { waitUntil: "networkidle" });
  await hostPage.waitForFunction("() => Boolean(window.__orbitalFoundry?.hostCoopRoom)");
  await hostPage.click("#room-create-button");
  await hostPage.waitForFunction("() => window.__orbitalFoundry.getSnapshot().coop?.role === 'host'");
  const hostRoomId = await hostPage.$eval("#room-code-input", (input) => input.value);

  await guestPage.goto(`${gameUrl}?coopTransport=broadcast&alchemeRoomId=${encodeURIComponent(hostRoomId)}`, { waitUntil: "networkidle" });
  await guestPage.waitForFunction("() => Boolean(window.__orbitalFoundry?.joinCoopRoom)");
  await guestPage.fill("#room-code-input", hostRoomId);
  await guestPage.click("#room-join-button");
  await guestPage.waitForFunction(
    (roomId) => window.__orbitalFoundry.getSnapshot().coop?.roomId === roomId,
    hostRoomId
  );

  await hostPage.click("#room-ready-button");
  await guestPage.click("#room-ready-button");
  await hostPage.evaluate("window.__orbitalFoundry.startRun()");
  await guestPage.evaluate("window.__orbitalFoundry.startRun()");
  await hostPage.evaluate("window.__orbitalFoundry.setStage(0)");
  await guestPage.evaluate("window.__orbitalFoundry.setStage(0)");
  await hostPage.waitForFunction("() => window.__orbitalFoundry.getSnapshot().phase === 'combat'");
  await guestPage.waitForFunction("() => window.__orbitalFoundry.getSnapshot().phase === 'combat'");

  await hostPage.waitForFunction(() => {
    const players = window.__orbitalFoundry.getSnapshot().team?.players ?? [];
    return players.length === 2 && players.some((player) => !player.isLocal);
  });

  await hostPage.evaluate("window.__orbitalFoundry.__debugDamageTeamPlayer('host', 999)");
  await hostPage.evaluate("window.advanceTime(120)");
  const downedHost = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const hostPlayerDowned = downedHost.team.players.find((player) => player.id === "host");
  if (downedHost.phase !== "combat" || hostPlayerDowned?.status !== "downed") {
    throw new Error(`expected host downed while guest remains alive, got ${JSON.stringify({ phase: downedHost.phase, hostPlayerDowned })}`);
  }

  await guestPage.evaluate("window.__orbitalFoundry.setVirtualConfirmPressed(true)");
  await hostPage.waitForFunction(() => {
    const host = window.__orbitalFoundry.getSnapshot().team.players.find((player) => player.id === "host");
    return host?.status === "alive" && host.hull > 0;
  }, { timeout: 5000 });
  await guestPage.evaluate("window.__orbitalFoundry.setVirtualConfirmPressed(false)");

  await guestPage.waitForFunction(() => {
    const host = window.__orbitalFoundry.getSnapshot().team.players.find((player) => player.id === "host");
    return host?.status === "alive" && host.hull > 0;
  }, { timeout: 5000 });

  const hostSnapshot = await hostPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  const guestSnapshot = await guestPage.evaluate("window.__orbitalFoundry.getSnapshot()");
  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ hostSnapshot, guestSnapshot }, null, 2));
  await hostPage.screenshot({ path: `${artifactDir}/host.png`, fullPage: true });
  await guestPage.screenshot({ path: `${artifactDir}/guest.png`, fullPage: true });

  console.log(JSON.stringify({
    ok: true,
    host: hostSnapshot.team.players.find((player) => player.id === "host"),
    guestViewHost: guestSnapshot.team.players.find((player) => player.id === "host")
  }, null, 2));
} finally {
  await context.close();
  await browser.close();
}
