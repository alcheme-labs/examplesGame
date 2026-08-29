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
await hostContext.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(gameUrl).origin });
const hostPage = await hostContext.newPage();
const guestPage = await guestContext.newPage();
await guestPage.addInitScript(() => {
  const NativeWebSocket = window.WebSocket;
  const realtimeSockets = [];
  Object.defineProperty(window, "__lastIgnitionTestRealtimeSockets", {
    value: realtimeSockets,
    configurable: false
  });
  window.WebSocket = class TestableWebSocket extends NativeWebSocket {
    constructor(url, protocols) {
      super(url, protocols);
      if (String(url).includes("/api/rooms/realtime")) {
        realtimeSockets.push(this);
      }
    }
  };
});
const errors = [];
let expectedChatFailureConsoleErrors = 0;
let gameplayCommunicationWrites = 0;
const communicationRequests = [];
for (const [label, page] of [["host", hostPage], ["guest", guestPage]]) {
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (pathname.includes("/communication/")) {
      communicationRequests.push({
        label,
        method: request.method(),
        pathname
      });
    }
    if (
      request.method() === "POST" &&
      /\/communication\/rooms\/[^/]+\/messages$/.test(pathname)
    ) {
      gameplayCommunicationWrites += 1;
    }
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    if (expectedChatFailureConsoleErrors > 0 && message.text().includes("503")) {
      expectedChatFailureConsoleErrors -= 1;
      return;
    }
    errors.push(`${label}: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${label}: ${error.message}`));
}

try {
  await openMultiplayer(hostPage);
  await assertChatHiddenUntilRoomEntry(hostPage, "host lobby before room creation");
  await hostPage.check("#discussion-contribution-consent");
  await hostPage.click("#room-create-button");
  await hostPage.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry?.getSnapshot();
    return snapshot?.coop?.role === "host" && snapshot?.sync?.mode === "websocket" && snapshot?.sync?.status === "connected";
  });
  await hostPage.waitForSelector("#alcheme-chat-form:not([hidden])");
  const roomId = await hostPage.$eval("#room-code-input", (input) => input.value);

  await hostPage.reload({ waitUntil: "networkidle" });
  await hostPage.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry?.getSnapshot();
    return (
      document.body.dataset.shellMode === "multiplayer-prep" &&
      snapshot?.coop?.role === "host" &&
      snapshot?.sync?.mode === "websocket" &&
      snapshot?.sync?.status === "connected"
    );
  });
  if (await hostPage.inputValue("#room-code-input") !== roomId) {
    throw new Error("foreground restore lost the shared room invite");
  }

  await hostPage.click("#room-copy-button");
  const copiedInvite = await hostPage.evaluate(() => navigator.clipboard.readText());
  const copiedInviteUrl = new URL(copiedInvite);
  if (copiedInviteUrl.searchParams.get("alchemeRoomId") !== roomId) {
    throw new Error(`copied invite lost the room id: ${copiedInvite}`);
  }
  if (
    copiedInviteUrl.searchParams.get("alchemeApi")?.includes("127.0.0.1:4000") ||
    copiedInviteUrl.searchParams.get("coopTransport") === "relay"
  ) {
    throw new Error(`copied production invite contains development transport config: ${copiedInvite}`);
  }

  await openMultiplayer(guestPage, null, copiedInvite);
  await assertChatHiddenUntilRoomEntry(guestPage, "guest invite before joining");
  const inviteUi = await guestPage.evaluate((activeRoomId) => ({
    joinDisabled: document.querySelector("#room-join-button")?.disabled,
    joinPrimary: document.querySelector("#room-join-button")?.classList.contains("is-primary"),
    roomStatus: document.querySelector("#room-lobby-status")?.value,
    roomCard: document.querySelector(`[data-room-id="${CSS.escape(activeRoomId)}"]`)?.textContent
  }), roomId);
  if (inviteUi.joinDisabled || !inviteUi.joinPrimary) {
    throw new Error(`invite does not expose one primary Join Room action: ${JSON.stringify(inviteUi)}`);
  }
  if (!/tap Join Room|点击加入房间/i.test(inviteUi.roomStatus ?? "")) {
    throw new Error(`invite status does not explain the next action: ${JSON.stringify(inviteUi)}`);
  }
  if (!/1\/3/.test(inviteUi.roomCard ?? "")) {
    throw new Error(`live invite card does not show canonical host presence: ${JSON.stringify(inviteUi)}`);
  }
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
  await guestPage.waitForSelector("#alcheme-chat-form:not([hidden])");
  for (const page of [hostPage, guestPage]) {
    if (!await page.locator("#discussion-contribution-consent").isDisabled() || !await page.locator("#discussion-contribution-consent").isChecked()) {
      throw new Error("discussion contribution choice must be visibly locked for the active room");
    }
  }
  const guestChatLayout = await guestPage.evaluate(() => {
    const chat = document.querySelector("#alcheme-chat-form");
    const controls = document.querySelector(".room-lobby-controls");
    const lobbyGrid = document.querySelector(".room-lobby-grid");
    const playerSlots = document.querySelector("#room-player-slots");
    if (!chat || !controls || !lobbyGrid || !playerSlots) return null;
    const chatRect = chat.getBoundingClientRect();
    const controlsRect = controls.getBoundingClientRect();
    const lobbyGridRect = lobbyGrid.getBoundingClientRect();
    const playerSlotsRect = playerSlots.getBoundingClientRect();
    return {
      position: getComputedStyle(chat).position,
      followsControls: chatRect.top >= controlsRect.bottom,
      precedesLobbyGrid: getComputedStyle(lobbyGrid).display === "contents"
        ? chatRect.bottom <= playerSlotsRect.top
        : chatRect.bottom <= lobbyGridRect.top
    };
  });
  await guestPage.screenshot({ path: `${artifactDir}/guest-lobby-layout.png`, fullPage: true });
  if (
    !guestChatLayout ||
    guestChatLayout.position === "absolute" ||
    !guestChatLayout.followsControls ||
    !guestChatLayout.precedesLobbyGrid
  ) {
    throw new Error(`room chat still floats over the multiplayer lobby: ${JSON.stringify(guestChatLayout)}`);
  }
  await guestPage.waitForFunction((activeRoomId) => (
    document.querySelector(`[data-room-id="${CSS.escape(activeRoomId)}"]`)?.textContent?.includes("2/3")
  ), roomId);
  const communicationRequestCountBeforeLaunch = communicationRequests.length;

  await hostPage.click("#room-ready-button");
  await guestPage.click("#room-ready-button");
  await Promise.all([
    hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.launchReady === true),
    guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.launchReady === true)
  ]);

  if (await hostPage.locator("#alcheme-chat-log input[type=checkbox]").count() !== 0) {
    throw new Error("discussion nomination controls must stay out of the live lobby and gameplay chat");
  }

  await hostPage.screenshot({ path: `${artifactDir}/host-lobby.png`, fullPage: true });
  await guestPage.screenshot({ path: `${artifactDir}/guest-lobby.png`, fullPage: true });

  if (!await guestPage.locator("#multiplayer-start-button").isHidden()) {
    throw new Error("member must wait for the host instead of seeing a second Start Game action");
  }
  await hostPage.click("#multiplayer-start-button");
  await hostPage.waitForTimeout(1500);
  const launchStates = await Promise.all([hostPage, guestPage].map((page) => page.evaluate(() => ({
    shellMode: document.body.dataset.shellMode,
    phase: window.__orbitalFoundry?.getSnapshot().phase,
    coop: window.__orbitalFoundry?.getSnapshot().coop,
    status: document.querySelector("#room-lobby-status")?.value
  }))));
  if (launchStates.some((state) => state.shellMode !== "game")) {
    throw new Error(`host start did not transition both mobile clients: ${JSON.stringify(launchStates)}`);
  }
  await Promise.all([
    hostPage.waitForFunction(() => document.body.dataset.shellMode === "game"),
    guestPage.waitForFunction(() => document.body.dataset.shellMode === "game")
  ]);
  for (const page of [hostPage, guestPage]) {
    if (await page.evaluate(() => window.__orbitalFoundry?.getSnapshot().phase) !== "combat") {
      await page.evaluate(() => window.__orbitalFoundry?.dismissChapterCard());
    }
  }
  await Promise.all([
    hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().phase === "combat"),
    guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().phase === "combat")
  ]);
  const launchCommunicationRequests = communicationRequests.slice(communicationRequestCountBeforeLaunch);
  assertOnlyBoundedChatRefreshes(launchCommunicationRequests, "Ready or gameplay launch");
  await hostPage.click("#alcheme-chat-open-button");
  await hostPage.fill("#alcheme-chat-input", "Hold the left gate before charging.");
  await hostPage.click("#alcheme-chat-form button[type=submit]");
  await hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 1);
  await guestPage.evaluate(() => window.__orbitalFoundry?.refreshAlchemeChat());
  await guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 1);
  await guestPage.click("#alcheme-chat-open-button");
  await guestPage.fill("#alcheme-chat-input", "Right gate stable; rotate on pressure drop.");
  await guestPage.click("#alcheme-chat-form button[type=submit]");
  await guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 2);
  await hostPage.evaluate(() => window.__orbitalFoundry?.refreshAlchemeChat());
  await hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 2);
  await hostPage.waitForFunction(() => document.querySelector("#alcheme-chat-form")?.dataset.chatMode === "compact");
  if (!await hostPage.locator("#alcheme-chat-form .alcheme-chat-compose").isHidden()) {
    throw new Error("gameplay must default to the compact chat feed, not an open composer");
  }
  const compactRect = await hostPage.locator("#alcheme-chat-form").boundingBox();
  if (!compactRect || compactRect.width > 320 || compactRect.x > 40) {
    throw new Error(`compact chat is not a small left-side feed: ${JSON.stringify(compactRect)}`);
  }
  await hostPage.click("#alcheme-chat-open-button");
  await hostPage.waitForFunction(() => (
    document.querySelector("#alcheme-chat-form")?.dataset.chatMode === "composer" &&
    document.activeElement?.id === "alcheme-chat-input"
  ));
  await hostPage.screenshot({ path: `${artifactDir}/host-game-composer.png`, fullPage: true });
  await hostPage.click("#alcheme-chat-cancel-button");
  await hostPage.waitForFunction(() => document.querySelector("#alcheme-chat-form")?.dataset.chatMode === "compact");
  if (gameplayCommunicationWrites !== 2) {
    throw new Error(`expected exactly two intentional chat writes, got ${gameplayCommunicationWrites}`);
  }
  gameplayCommunicationWrites = 0;
  const communicationRequestCountBeforeMovement = communicationRequests.length;

  const before = await hostPage.evaluate(() => window.__orbitalFoundry.getSnapshot());
  await guestPage.evaluate(() => window.__orbitalFoundry.setVirtualMoveVector(1, 0));
  await guestPage.waitForTimeout(800);
  await guestPage.evaluate(() => window.__orbitalFoundry.setVirtualMoveVector(0, 0));
  await hostPage.waitForFunction((initialX) => {
    const remote = window.__orbitalFoundry?.getSnapshot().team?.players.find((player) => !player.isLocal);
    return Boolean(remote && remote.x > initialX);
  }, before.team.players.find((player) => !player.isLocal).x);
  const movementCommunicationRequests = communicationRequests.slice(communicationRequestCountBeforeMovement);
  assertOnlyBoundedChatRefreshes(movementCommunicationRequests, "gameplay movement");
  await hostPage.evaluate(() => window.__orbitalFoundry.forceSummary(true));
  await hostPage.waitForSelector("#run-chat-review-button:not([hidden])");

  let failNextHostChatSend = true;
  expectedChatFailureConsoleErrors = 1;
  await hostPage.route("**/communication/rooms/**/messages", async (route) => {
    if (failNextHostChatSend && route.request().method() === "POST") {
      failNextHostChatSend = false;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": gameUrl },
        body: JSON.stringify({ error: "temporary_chat_failure", message: "Temporary chat failure" })
      });
      return;
    }
    await route.continue();
  });
  await hostPage.click("#alcheme-chat-open-button");
  await hostPage.fill("#alcheme-chat-input", "Keep this exact message for retry.");
  await hostPage.click("#alcheme-chat-form button[type=submit]");
  await hostPage.waitForFunction(() => (
    document.querySelector("#alcheme-chat-form")?.dataset.chatMode === "composer" &&
    document.querySelector("#alcheme-chat-input")?.value === "Keep this exact message for retry." &&
    !document.querySelector("#alcheme-chat-retry-button")?.hidden
  ));
  await hostPage.click("#alcheme-chat-cancel-button");
  await hostPage.waitForFunction(() => document.querySelector("#alcheme-chat-form")?.dataset.chatMode === "compact");
  await hostPage.click("#alcheme-chat-open-button");
  await hostPage.waitForFunction(() => document.querySelector("#alcheme-chat-form")?.dataset.chatMode === "composer");
  const failedChatComposer = await hostPage.evaluate(() => {
    const input = document.querySelector("#alcheme-chat-input");
    return {
      disabled: input?.disabled,
      focused: document.activeElement?.id === "alcheme-chat-input",
      value: input?.value,
      inputMode: input?.inputMode,
      enterKeyHint: input?.enterKeyHint
    };
  });
  if (
    failedChatComposer.disabled ||
    !failedChatComposer.focused ||
    failedChatComposer.value !== "Keep this exact message for retry." ||
    failedChatComposer.inputMode !== "text" ||
    failedChatComposer.enterKeyHint !== "send"
  ) {
    throw new Error(`failed chat cannot reopen as a focusable mobile composer: ${JSON.stringify(failedChatComposer)}`);
  }
  if (await hostPage.locator("#alcheme-chat-form button[type=submit]").isDisabled()) {
    throw new Error("a recoverable chat failure leaves Send disabled");
  }
  const bootstrapRequestCountBeforeRetry = communicationRequests.filter(isCommunicationBootstrapRequest).length;
  await hostPage.click("#alcheme-chat-retry-button");
  await hostPage.waitForFunction(() => (
    window.__orbitalFoundry?.getSnapshot().chat?.status === "connected" &&
    document.querySelector("#alcheme-chat-retry-button")?.hidden === true &&
    document.querySelector("#alcheme-chat-input")?.value === "Keep this exact message for retry."
  ));
  const bootstrapRequestCountAfterRetry = communicationRequests.filter(isCommunicationBootstrapRequest).length;
  if (bootstrapRequestCountAfterRetry !== bootstrapRequestCountBeforeRetry) {
    throw new Error("Retry text recreated the Communication room/session instead of reusing the active connection");
  }

  const capturedGuestSocketCount = await guestPage.evaluate(() => window.__lastIgnitionTestRealtimeSockets?.length ?? 0);
  if (capturedGuestSocketCount < 1) {
    throw new Error("guest realtime socket was not captured for the reconnect scenario");
  }
  await guestPage.evaluate(() => {
    window.__lastIgnitionTestRealtimeSockets.at(-1)?.close(4003, "test-network-drop");
  });
  await Promise.all([
    hostPage.waitForFunction(() => (
      window.__orbitalFoundry?.getSnapshot().coop?.role === "host" &&
      window.__orbitalFoundry?.getSnapshot().coop?.players.length === 1 &&
      document.querySelector("#alcheme-chat-input")?.value === "Keep this exact message for retry."
    )),
    guestPage.waitForFunction(() => (
      window.__orbitalFoundry?.getSnapshot().coop?.role === "guest" &&
      document.body.dataset.shellMode === "game"
    ))
  ]);
  await Promise.all([
    hostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.players.length === 2),
    guestPage.waitForFunction(() => {
      const snapshot = window.__orbitalFoundry?.getSnapshot();
      return (
        document.body.dataset.shellMode === "game" &&
        snapshot?.coop?.role === "guest" &&
        snapshot?.coop?.players.length === 2 &&
        snapshot?.sync?.status === "connected"
      );
    }),
    guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().sync?.status === "connected")
  ]);
  const guestRealtimeConnectionCount = await guestPage.evaluate(() => window.__lastIgnitionTestRealtimeSockets?.length ?? 0);
  if (guestRealtimeConnectionCount < 2) {
    throw new Error(`guest did not open a replacement realtime socket: ${guestRealtimeConnectionCount}`);
  }
  await hostPage.click("#alcheme-chat-form button[type=submit]");
  await hostPage.waitForFunction(() => (
    document.querySelector("#alcheme-chat-form")?.dataset.chatMode === "compact" &&
    document.querySelector("#alcheme-chat-input")?.value === "" &&
    window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 3
  ));
  await hostPage.screenshot({ path: `${artifactDir}/host-game-compact.png`, fullPage: true });

  const hostSnapshot = await hostPage.evaluate(() => window.__orbitalFoundry.getSnapshot());
  const guestSnapshot = await guestPage.evaluate(() => window.__orbitalFoundry.getSnapshot());
  if (hostSnapshot.chat.messages.slice(0, 2).map((message) => message.senderHandle).join(",") !== "K-27,Morrow") {
    throw new Error(`chat authors are not distinct: ${JSON.stringify(hostSnapshot.chat.messages)}`);
  }

  const preReviewState = await (await fetch(`${mockUrl}/__state`)).json();
  if (preReviewState.sourceMaterials.some((source) => source.roomKey.endsWith(`:${roomId}`))) {
    throw new Error("run discussion was submitted automatically before the player opened review");
  }

  await hostPage.click("#run-chat-review-button");
  await hostPage.waitForFunction(() => document.querySelector("#alcheme-chat-form")?.dataset.chatMode === "review");
  const sourceCheckboxes = hostPage.locator("#alcheme-chat-log input[type=checkbox]");
  await hostPage.waitForFunction(() => document.querySelectorAll("#alcheme-chat-log input[type=checkbox]").length === 3);
  if (await sourceCheckboxes.count() !== 3) {
    throw new Error(`expected three selectable discussion messages in run review, got ${await sourceCheckboxes.count()}`);
  }
  await hostPage.evaluate(() => {
    for (const checkbox of Array.from(document.querySelectorAll("#alcheme-chat-log input[type=checkbox]")).slice(0, 2)) {
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  await hostPage.waitForFunction(() => document.querySelector("#alcheme-chat-submit-selection")?.textContent?.includes("2"));
  await hostPage.click("#alcheme-chat-submit-selection");
  await hostPage.waitForFunction(() => document.querySelector("#alcheme-chat-draft")?.hidden === true);
  await hostPage.waitForFunction(() => document.querySelectorAll("#alcheme-chat-source-receipts .alcheme-chat-source-receipt").length === 2);
  const receiptText = await hostPage.locator("#alcheme-chat-source-receipts").innerText();
  if (!receiptText.includes("Circle 247") || !receiptText.includes("submitted") || !receiptText.includes("K-27") || !receiptText.includes("Morrow") || !receiptText.includes("Reviewer")) {
    throw new Error(`visible SourceMaterial receipts and handoff are incomplete: ${receiptText}`);
  }
  await hostPage.screenshot({ path: `${artifactDir}/host-review.png`, fullPage: true });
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
  const [hostGameText, guestGameText] = await Promise.all([
    hostPage.evaluate(() => window.render_game_to_text?.() ?? ""),
    guestPage.evaluate(() => window.render_game_to_text?.() ?? "")
  ]);
  if (!hostGameText.includes("websocket") || !guestGameText.includes("websocket")) {
    throw new Error(`render_game_to_text lost realtime transport state: ${hostGameText} | ${guestGameText}`);
  }

  await writeFile(`${artifactDir}/state.json`, JSON.stringify({
    roomId,
    hostSnapshot,
    guestSnapshot,
    hostGameText,
    guestGameText,
    communicationRequests,
    mockState
  }, null, 2));
  await hostPage.screenshot({ path: `${artifactDir}/host-game.png`, fullPage: true });
  await guestPage.screenshot({ path: `${artifactDir}/guest-game.png`, fullPage: true });

  const noConsentResult = await assertNoConsentNominationRejected(browser);
  const spoofClose = await attemptThirdPlayerRoleSpoof(browser, roomId);
  if (spoofClose.code !== 1008 || spoofClose.reason !== "message-scope-forbidden") {
    throw new Error(`guest role spoof was not rejected: ${JSON.stringify(spoofClose)}`);
  }
  await hostPage.close();
  await guestPage.waitForFunction(() => (
    document.body.dataset.shellMode === "game" &&
    window.__orbitalFoundry?.getSnapshot().coop?.role === "guest" &&
    window.__orbitalFoundry?.getSnapshot().coop?.players.length === 1
  ));
  await guestPage.waitForFunction(async (closedRoomId) => {
    const response = await fetch("/api/rooms");
    if (!response.ok) return false;
    const body = await response.json();
    return body.rooms?.some((room) => room.roomId === closedRoomId);
  }, roomId);
  const returnedHostPage = await hostContext.newPage();
  await openMultiplayer(returnedHostPage, roomId);
  await returnedHostPage.click("#room-join-button");
  await returnedHostPage.waitForFunction(() => {
    const snapshot = window.__orbitalFoundry?.getSnapshot();
    return snapshot?.coop?.role === "host" && snapshot?.sync?.status === "connected";
  });
  await Promise.all([
    returnedHostPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.players.length === 2),
    guestPage.waitForFunction(() => {
      const snapshot = window.__orbitalFoundry?.getSnapshot();
      return snapshot?.coop?.role === "guest" && snapshot?.coop?.players.length === 2;
    })
  ]);
  console.log(JSON.stringify({
    ok: true,
    roomId,
    hostPeerId: hostSnapshot.coop.localPeerId,
    guestPeerId: guestSnapshot.coop.localPeerId,
    sourceMaterialIds: roomSources.map((source) => source.id),
    guestStayedInGameDuringHostReconnectGrace: true,
    hostDisconnectRetainedRoom: true,
    hostReconnectedBeforeRoomExpiry: true,
    noConsentResult,
    guestRoleSpoofClose: spoofClose
  }, null, 2));
} finally {
  await hostContext.close();
  await guestContext.close();
  await browser.close();
}

function isCommunicationBootstrapRequest(request) {
  return request.pathname.endsWith("/communication/rooms/resolve") ||
    request.pathname.endsWith("/communication/sessions");
}

function assertOnlyBoundedChatRefreshes(requests, phase) {
  const unexpected = requests.filter((request) => (
    request.method !== "GET" ||
    !/\/communication\/rooms\/[^/]+\/messages$/.test(request.pathname)
  ));
  if (unexpected.length > 0 || requests.length > 2) {
    throw new Error(`${phase} emitted unexpected or excessive Communication requests: ${JSON.stringify(requests)}`);
  }
}

async function assertNoConsentNominationRejected(activeBrowser) {
  const hostContext = await activeBrowser.newContext({ viewport });
  const guestContext = await activeBrowser.newContext({ viewport });
  const page = await hostContext.newPage();
  const guestPage = await guestContext.newPage();
  try {
    await openMultiplayer(page);
    if (await page.locator("#discussion-contribution-consent").isChecked()) {
      throw new Error("contribution consent must default off in a fresh browser session");
    }
    await page.click("#room-create-button");
    await page.waitForFunction(() => {
      const snapshot = window.__orbitalFoundry?.getSnapshot();
      return snapshot?.coop?.role === "host" && snapshot?.sync?.status === "connected";
    });
    const roomId = await page.inputValue("#room-code-input");
    await openMultiplayer(guestPage, roomId);
    await guestPage.click("#room-join-button");
    await Promise.all([
      page.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.players.length === 2),
      guestPage.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.players.length === 2)
    ]);
    await page.click("#room-ready-button");
    await guestPage.click("#room-ready-button");
    await page.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().coop?.launchReady === true);
    await page.click("#multiplayer-start-button");
    await Promise.all([
      page.waitForFunction(() => document.body.dataset.shellMode === "game"),
      guestPage.waitForFunction(() => document.body.dataset.shellMode === "game")
    ]);
    await page.click("#alcheme-chat-open-button");
    await page.fill("#alcheme-chat-input", "Chat remains available without nomination consent.");
    await page.click("#alcheme-chat-form button[type=submit]");
    await page.waitForFunction(() => window.__orbitalFoundry?.getSnapshot().chat?.messageCount === 1);
    await page.evaluate(() => window.__orbitalFoundry.forceSummary(false));
    await page.waitForSelector("#run-chat-review-button:not([hidden])");
    await page.click("#run-chat-review-button");
    await page.check("#alcheme-chat-log input[type=checkbox]");
    await page.click("#alcheme-chat-submit-selection");
    await page.waitForFunction(() => (
      document.querySelector("#alcheme-chat-status")?.textContent?.includes("communication_contribution_grant_required")
    ));
    if (await page.locator("#alcheme-chat-source-receipts .alcheme-chat-source-receipt").count() !== 0) {
      throw new Error("a message without author consent unexpectedly produced a SourceMaterial receipt");
    }
    return {
      chatSucceeded: true,
      nominationRejected: true,
      reason: "communication_contribution_grant_required"
    };
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
}

async function attemptGuestRoleSpoof(page, roomId) {
  return page.evaluate(async (activeRoomId) => {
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
          type: "run-start",
          protocolVersion: 2,
          matchId: activeRoomId,
          sender: { id: "host", role: "host" },
          sentAt: Date.now(),
          runId: "forged-member-run",
          stageId: "restore-ring",
          startedAt: Date.now()
        }));
      });
      socket.addEventListener("close", (event) => {
        clearTimeout(timeout);
        resolve({ code: event.code, reason: event.reason });
      });
      socket.addEventListener("error", () => undefined);
    });
  }, roomId);
}

async function attemptThirdPlayerRoleSpoof(activeBrowser, roomId) {
  const context = await activeBrowser.newContext({ viewport });
  const page = await context.newPage();
  try {
    await openMultiplayer(page, roomId);
    await page.click("#room-join-button");
    await page.waitForFunction(() => {
      const snapshot = window.__orbitalFoundry?.getSnapshot();
      return snapshot?.coop?.role === "guest" && snapshot?.sync?.status === "connected";
    });
    return await attemptGuestRoleSpoof(page, roomId);
  } finally {
    await context.close();
  }
}

async function openMultiplayer(page, roomId = null, exactUrl = null) {
  const url = new URL(exactUrl ?? gameUrl);
  url.searchParams.set("wallet", "dev");
  if (roomId) url.searchParams.set("alchemeRoomId", roomId);
  await page.goto(url.toString(), { waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__orbitalFoundry?.getSnapshot));
  if (await page.locator("#start-multiplayer-button").isVisible()) {
    await page.click("#start-multiplayer-button");
  }
  await page.waitForSelector("#multiplayer-prep-screen:not([hidden])");
}

async function assertChatHiddenUntilRoomEntry(page, label) {
  if (!await page.locator("#alcheme-chat-form").isHidden()) {
    throw new Error(`${label}: Alcheme room text must not cover the lobby before room entry`);
  }
}
