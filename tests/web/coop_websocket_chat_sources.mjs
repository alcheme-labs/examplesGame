import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const artifactDir = process.env.ARTIFACT_DIR ?? "output/coop-websocket-chat-sources";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:4174";
const mockUrl = process.env.MOCK_URL ?? "http://127.0.0.1:4010";
const viewport = {
  width: Number(process.env.VIEWPORT_WIDTH ?? 1440),
  height: Number(process.env.VIEWPORT_HEIGHT ?? 1000)
};
await mkdir(artifactDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const hostContext = await browser.newContext({ viewport });
const guestContext = await browser.newContext({ viewport });
const hostPage = await hostContext.newPage();
const guestPage = await guestContext.newPage();
const errors = [];
for (const [label, page] of [["host", hostPage], ["guest", guestPage]]) {
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${label}: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${label}: ${error.message}`));
}

try {
  await openMultiplayer(hostPage);
  await hostPage.check("#discussion-contribution-consent");
  await hostPage.click("#room-create-button");
  await hostPage.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry?.getSnapshot();
    return snapshot?.coop?.role === "host" && snapshot?.sync?.mode === "websocket" && snapshot?.sync?.status === "connected";
  });
  const roomId = await hostPage.$eval("#room-code-input", (input) => input.value);

  await openMultiplayer(guestPage, roomId);
  await guestPage.check("#discussion-contribution-consent");
  await guestPage.fill("#room-code-input", roomId);
  await guestPage.click("#room-join-button");
  await Promise.all([
    hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.players.length === 2),
    guestPage.waitForFunction(() => {
      const snapshot = window.__orbitalFoundry?.getSnapshot();
      return snapshot?.coop?.players.length === 2 && snapshot?.sync?.mode === "websocket" && snapshot?.sync?.status === "connected";
    })
  ]);

  await hostPage.click("#room-ready-button");
  await guestPage.click("#room-ready-button");
  await Promise.all([
    hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.launchReady === true),
    guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.launchReady === true)
  ]);

  await hostPage.fill("#alcheme-chat-input", "Hold the left gate before charging.");
  await hostPage.click("#alcheme-chat-form button[type=submit]");
  await hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 1);
  await guestPage.evaluate(() => window.__orbitalFoundry?.refreshAlchemeChat());
  await guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 1);
  await guestPage.fill("#alcheme-chat-input", "Right gate stable; rotate on pressure drop.");
  await guestPage.click("#alcheme-chat-form button[type=submit]");
  await guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 2);
  await hostPage.evaluate(() => window.__orbitalFoundry?.refreshAlchemeChat());
  await hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 2);

  const sourceCheckboxes = hostPage.locator("#alcheme-chat-log input[type=checkbox]");
  await hostPage.waitForFunction(() => document.querySelectorAll("#alcheme-chat-log input[type=checkbox]").length === 2);
  if (await sourceCheckboxes.count() !== 2) {
    throw new Error(`expected two selectable discussion messages, got ${await sourceCheckboxes.count()}`);
  }
  await hostPage.evaluate(() => {
    for (const checkbox of document.querySelectorAll("#alcheme-chat-log input[type=checkbox]")) {
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  await hostPage.waitForFunction(() => document.querySelector("#alcheme-chat-submit-selection")?.textContent?.includes("2"));
  await hostPage.click("#alcheme-chat-submit-selection");
  await hostPage.waitForFunction(() => document.querySelector("#alcheme-chat-draft")?.hidden === true);
  await hostPage.waitForFunction(() => document.querySelectorAll("#alcheme-chat-source-receipts .alcheme-chat-source-receipt").length === 2);
  const receiptText = await hostPage.locator("#alcheme-chat-source-receipts").innerText();
  if (!receiptText.includes("Circle 247") || !receiptText.includes("submitted") || !receiptText.includes("K-27") || !receiptText.includes("Morrow")) {
    throw new Error(`visible SourceMaterial receipts are incomplete: ${receiptText}`);
  }

  await hostPage.click("#multiplayer-start-button");
  await guestPage.click("#multiplayer-start-button");
  await Promise.all([
    hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().phase === "combat"),
    guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().phase === "combat")
  ]);
  const before = await hostPage.evaluate(() => window.__orbitalFoundry.getSnapshot());
  await guestPage.evaluate(() => window.__orbitalFoundry.setVirtualMoveVector(1, 0));
  await guestPage.waitForTimeout(800);
  await guestPage.evaluate(() => window.__orbitalFoundry.setVirtualMoveVector(0, 0));
  await hostPage.waitForFunction((initialX) => {
    const remote = window.__orbitalFoundry?.getSnapshot().team?.players.find((player) => !player.isLocal);
    return Boolean(remote && remote.x > initialX);
  }, before.team.players.find((player) => !player.isLocal).x);

  const hostSnapshot = await hostPage.evaluate(() => window.__orbitalFoundry.getSnapshot());
  const guestSnapshot = await guestPage.evaluate(() => window.__orbitalFoundry.getSnapshot());
  if (hostSnapshot.chat.messages.map((message) => message.senderHandle).join(",") !== "K-27,Morrow") {
    throw new Error(`chat authors are not distinct: ${JSON.stringify(hostSnapshot.chat.messages)}`);
  }
  const mockState = await (await fetch(`${mockUrl}/__state`)).json();
  const roomSources = mockState.sourceMaterials.filter((source) => source.roomKey.endsWith(`:${roomId}`));
  if (roomSources.length !== 2) {
    throw new Error(`expected two SourceMaterials for ${roomId}, got ${roomSources.length}`);
  }
  if (roomSources.some((source) => source.originType !== "communication_message" || source.circleId !== 247)) {
    throw new Error(`unexpected SourceMaterial scope: ${JSON.stringify(roomSources)}`);
  }
  if (errors.length) {
    throw new Error(`browser errors: ${errors.join(" | ")}`);
  }

  await writeFile(`${artifactDir}/state.json`, JSON.stringify({ roomId, hostSnapshot, guestSnapshot, mockState }, null, 2));
  await hostPage.screenshot({ path: `${artifactDir}/host-game.png`, fullPage: true });
  await guestPage.screenshot({ path: `${artifactDir}/guest-game.png`, fullPage: true });

  await hostPage.close();
  await guestPage.waitForFunction(() => (
    document.body.dataset.shellMode === "multiplayer-prep" &&
    window.__orbitalFoundry?.getSnapshot().coop?.role === "solo" &&
    document.querySelector("#room-lobby-status")?.value?.includes("host-disconnected")
  ));
  const spoofClose = await guestPage.evaluate(async (activeRoomId) => {
    const token = sessionStorage.getItem("last-ignition.playerSessionToken");
    const response = await fetch("/api/rooms/realtime-ticket", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ roomId: activeRoomId })
    });
    const ticket = await response.json();
    const socketUrl = new URL(ticket.path, location.href);
    socketUrl.protocol = socketUrl.protocol === "https:" ? "wss:" : "ws:";
    return await new Promise((resolve, reject) => {
      const socket = new WebSocket(socketUrl, [ticket.protocol, `last-ignition-ticket.${ticket.ticket}`]);
      const timeout = setTimeout(() => reject(new Error("spoof socket did not close")), 5000);
      socket.addEventListener("message", (event) => {
        const message = JSON.parse(event.data);
        if (message.type !== "welcome") return;
        socket.send(JSON.stringify({
          type: "game-snapshot",
          protocolVersion: 2,
          matchId: activeRoomId,
          sender: { id: "host", role: "host" },
          sentAt: Date.now(),
          snapshot: {
            schemaVersion: 2,
            tick: 0,
            stageId: "restore-ring",
            hostPeerId: "host",
            players: [{ id: "host", x: 0, y: 0, hull: 100, heat: 0, status: "alive", reviveProgress: 0 }],
            enemies: [],
            objective: { kind: "hold", progress: 0, isComplete: false },
            scrap: 0,
            events: []
          }
        }));
      });
      socket.addEventListener("close", (event) => {
        clearTimeout(timeout);
        resolve({ code: event.code, reason: event.reason });
      });
      socket.addEventListener("error", () => undefined);
    });
  }, roomId);
  if (spoofClose.code !== 1008 || spoofClose.reason !== "message-scope-forbidden") {
    throw new Error(`guest role spoof was not rejected: ${JSON.stringify(spoofClose)}`);
  }
  console.log(JSON.stringify({
    ok: true,
    roomId,
    hostPeerId: hostSnapshot.coop.localPeerId,
    guestPeerId: guestSnapshot.coop.localPeerId,
    sourceMaterialIds: roomSources.map((source) => source.id),
    hostDisconnectFailedClosed: true,
    guestRoleSpoofClose: spoofClose
  }, null, 2));
} finally {
  await hostContext.close();
  await guestContext.close();
  await browser.close();
}

async function openMultiplayer(page, roomId = null) {
  const url = new URL(gameUrl);
  url.searchParams.set("wallet", "dev");
  if (roomId) url.searchParams.set("alchemeRoomId", roomId);
  await page.goto(url.toString(), { waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__orbitalFoundry?.getSnapshot));
  if (await page.locator("#start-multiplayer-button").isVisible()) {
    await page.click("#start-multiplayer-button");
  }
  await page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
}
