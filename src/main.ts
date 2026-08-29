import { bootGame } from "./game/boot";
import { createBrowserAlchemeRoomClaimProvider } from "./game/alcheme/browserClaims";
import {
  createBrowserCommunityClient,
  type AcceptedCommunityKnowledge,
  type CommunityKnowledgeContext
} from "./game/alcheme/communityClient";
import { createBrowserPlayerSessionClient } from "./game/alcheme/playerSession";
import {
  PHANTOM_WALLET_INSTALL_URL,
  buildPhantomMobileBrowseUrl,
  getBrowserAlchemeWallet,
  resetBrowserAlchemeWallet,
  resolvePhantomMobileHandoffUrl,
  shortenWalletAddress,
  watchPhantomWalletLifecycle
} from "./game/alcheme/browserWallet";
import { detectLocale } from "./game/i18n";
import { getCoopEnabledStages } from "./game/model/campaign";
import { createAlchemeRoomDirectory } from "./game/rooms/alchemeRoomDirectory";
import {
  createInviteUrl,
  createLocalRoomDirectory,
  createRoomCode,
  normalizeRoomCode,
  normalizeRoomCodeInput,
  readRoomCodeFromUrl
} from "./game/rooms/localRoomDirectory";
import type { GameRoomRecord, RoomDirectory } from "./game/rooms/roomTypes";
import { createServerRoomDirectory } from "./game/rooms/serverRoomDirectory";
import { readAlchemeVoiceConfigFromBrowser } from "./game/voice/alchemeVoiceRoomAdapter";
import "./styles.css";

const root = document.querySelector<HTMLDivElement>("#app");

if (!root) {
  throw new Error("Missing #app root");
}

const LANDING_COPY = {
  en: {
    eyebrow: "Last Ignition • Aster Forge",
    title: "Carry the last fire.<br/>Light the ring before it dies.",
    subtitle:
      "A chapter-driven action roguelite about a maintenance unit trying to restart a dying orbital city. Reconnect broken systems, recover the first memory core, and turn combat pressure into one final ignition attempt.",
    pills: ["Mission-run action", "Authored 4-chapter campaign", "Industrial relight fantasy"],
    launch: "Enter The Launch Bay",
    note: "Four chapters. Sixteen staged encounters. One last outbound seed.",
    railLabel: "Campaign Rail",
    railSubtitle: "What the run is trying to do",
    artFigure: "Generated art direction sheet",
    artAlt: "Last Ignition generated character, enemy, environment, and HUD art",
    chapters: [
      ["01 • Rekindle", "Bring the outer ring back online and prove the city can still wake."],
      ["02 • Reclaim", "Recover memory shards and forge them into something worth saving."],
      ["03 • Overload", "Keep broken systems alive while the city tears against itself."],
      ["04 • Final Ignition", "Hold the launch chain open long enough to send the last seed beyond orbit."]
    ],
    stats: [
      ["Mission", "Restart, stabilize, recover, ignite."],
      ["Promise", "You are not farming waves. You are keeping a dead city from vanishing in silence."],
      ["Run Shape", "Three chassis, escalating build identities, and chapter records that remember your failed attempts."]
    ],
    gameAria: "Last Ignition game canvas",
    home: {
      title: "Last Ignition",
      subtitle: "Two- or three-player co-op runs from the phone-first command deck.",
      kicker: "Aster Forge",
      solo: "Solo Run",
      multiplayer: "Multiplayer",
      community: "Strategy Community",
      settings: "Settings",
      status: "Tap Multiplayer to form a 2-3 player squad.",
      quickMatch: "Quick Match",
      lobbyTitle: "Squad Lobby",
      lobbySubtitle: "Create or join a 2-3 player run with a room code. Network setup is automatic.",
      soloTitle: "Launch Prep",
      soloSubtitle: "Choose a frame and stage before entering the city ring.",
      chassis: "Frame",
      stage: "Stage",
      startRun: "Start Run",
      back: "Back",
      close: "Close",
      selected: "Selected",
      knowledgeKnown: "Known Pattern",
      knowledgeCircle: "Circle Strategy",
      knowledgeUnknown: "No Pattern Logged",
      knowledgeUnknownBody: "Clear this stage to turn the run into a reusable tactic.",
      multiplayerStart: "Enter Run",
      squadStatus: "Squad size: 2-3"
    },
    chat: {
      label: "Team Chat",
      placeholder: "Type a room message",
      send: "Send",
      disabled: "Open with Alcheme mode to sync room text.",
      idle: "Join or host an Alcheme co-op room to start text sync.",
      empty: "No room messages yet.",
      sending: "sending",
      notReady: "not ready",
      failed: "failed",
      messages: "messages",
      contribute: "Allow this room session's messages to be nominated to the linked Circle",
      contributionHint: "Optional. One wallet signature at room entry; declining does not disable chat.",
      contributionLockedOn: "Locked for this room: nomination allowed",
      contributionLockedOff: "Locked for this room: chat only, nomination off",
      submitDraft: "Nominate selected messages",
      selected: "selected",
      submitted: "Messages sent to Circle review",
      selectMessage: "Select message from",
      open: "Chat",
      cancel: "Cancel",
      retry: "Retry text",
      review: "Review this run's discussion",
      noReviewMessages: "No discussion messages in this run yet.",
      submitCircle: "Submit to Circle 247 review",
      copySourceIds: "Copy SourceMaterial IDs",
      copiedSourceIds: "SourceMaterial IDs copied",
      handoff: "Next: open Alcheme Circle 247. A Reviewer accepts these sources, then a Manager creates the Draft and verifies it in a fresh readback."
    },
    room: {
      label: "Co-op Room",
      subtitle: "Two or three players share ready state, gameplay sync, and completion receipts.",
      solo: "Solo",
      create: "Create Room",
      join: "Join Room",
      ready: "Ready",
      leave: "Leave",
      copy: "Copy Invite",
      refresh: "Refresh",
      stage: "Stage",
      codePlaceholder: "Room code / invite",
      codeExample: "room-xxxx-xxxx",
      codeHint: "Supports letters, numbers, and hyphens. You can also paste a full invite link.",
      recent: "Find Rooms",
      searchLabel: "Search rooms",
      searchPlaceholder: "Host, stage, or room code",
      searchHint: "Room cards show host, stage, players, source, and code.",
      noRooms: "No rooms found. Create one or refresh the list.",
      noRoomMatches: "No matching rooms.",
      remoteUnavailable: "Remote room list unavailable; use invite link or room code.",
      host: "Host",
      hostCallsign: "K-27 Host",
      guest: "Guest",
      emptySlot: "Waiting",
      joinRoom: "Join",
      roomCodeLabel: "Code",
      playersLabel: "players",
      playersUnknown: "players unverified",
      sourceLocal: "local",
      sourceInvite: "invite",
      sourceRemote: "remote",
      copied: "Invite copied",
      copyFailed: "Copy failed",
      invalid: "Invalid room code",
      codeInvalidDetail: "Use letters, numbers, and hyphens, or paste an invite link.",
      bridgeLoading: "Game bridge loading",
      localMode: "Local room shell",
      alchemeMode: "Alcheme room mode",
      syncedBroadcast: "Synced co-op: local broadcast",
      syncedWebSocket: "Synced co-op: Game server",
      syncedLiveKit: "Synced co-op: LiveKit data",
      syncedRelay: "Synced co-op: Relay",
      shellOnly: "Co-op shell only",
      liveKitUnavailable: "LiveKit data unavailable",
      voiceOff: "voice off",
      textOff: "text off",
      local: "local",
      connected: "connected",
      reconnecting: "reconnecting",
      restored: "Room connection restored",
      offline: "offline",
      open: "open",
      connecting: "Connecting to game service",
      serviceFailed: "Unable to enter this room",
      inviteReady: "Invite found — tap Join Room",
      inviteUnavailable: "Room is offline or the invite expired. Ask the host to create a new room.",
      waitingForPlayers: "Waiting for another player",
      readyPrompt: "Squad connected — every player taps Ready",
      enterRunPrompt: "Squad ready — start the run when ready",
      waitingForHost: "Squad ready — waiting for the host to start",
      starting: "Starting the shared run",
      startFailed: "Unable to start the shared run"
    },
    community: {
      kicker: "Alcheme Circle",
      title: "Strategy Community",
      subtitle: "Patterns accepted by the Circle, plus new field notes awaiting review.",
      back: "Back",
      refresh: "Refresh",
      accepted: "Circle Accepted",
      acceptedBadge: "Accepted",
      loading: "Loading Circle knowledge",
      empty: "No accepted strategies yet.",
      unavailable: "Alcheme community is not available.",
      composeLabel: "Field note",
      placeholder: "Share one concrete tactic from a run",
      publish: "Submit for review",
      submitting: "Submitting",
      submitted: "Submitted to Circle review",
      disclaimer: "Only Circle-accepted knowledge appears in the shared strategy list.",
      runAction: "Submit experience",
      runSubmitted: "Experience submitted for Circle review",
      dismiss: "Dismiss"
    }
  },
  zh: {
    eyebrow: "最后点火 • 星炉",
    title: "带走最后一团火。<br/>在环道熄灭前点亮它。",
    subtitle:
      "一款章节制动作肉鸽。你操控维修单元，试图重启一座濒死的轨道城市：接回断裂系统，回收第一枚记忆核心，把战斗压力压进最后一次点火窗口。",
    pills: ["任务制动作", "4 章手工战役", "工业复燃幻想"],
    launch: "进入发射舱",
    note: "四个章节。十六场阶段遭遇。最后一枚离轨火种。",
    railLabel: "战役轨道",
    railSubtitle: "这轮运行要完成什么",
    artFigure: "生成素材方向表",
    artAlt: "最后点火的角色、敌人、环境和战斗界面生成素材",
    chapters: [
      ["01 • 醒炉", "让外环重新上线，证明这座城仍然能醒。"],
      ["02 • 回收", "回收记忆碎片，把它们锻造成值得被送走的东西。"],
      ["03 • 过载", "在城市撕裂自身时，维持破损系统继续运行。"],
      ["04 • 最后点火", "守住发射链，把最后的火种送出轨道。"]
    ],
    stats: [
      ["任务", "重启、稳定、回收、点火。"],
      ["承诺", "你不是在刷怪。你是在阻止一座死城无声消失。"],
      ["运行结构", "三种机架、逐步升级的构筑身份，以及会记住失败尝试的章节记录。"]
    ],
    gameAria: "最后点火游戏画布",
    home: {
      title: "最后点火",
      subtitle: "从手机首屏直接进入 2-3 人协作闯关。",
      kicker: "星炉",
      solo: "单人闯关",
      multiplayer: "多人闯关",
      community: "攻略社区",
      settings: "设置",
      status: "点多人闯关即可组建 2-3 人小队。",
      quickMatch: "快速匹配",
      lobbyTitle: "小队大厅",
      lobbySubtitle: "创建或加入 2-3 人房间，网络配置自动完成。",
      soloTitle: "出击准备",
      soloSubtitle: "选择机体和关卡后，再进入环城。",
      chassis: "机体",
      stage: "关卡",
      startRun: "开始闯关",
      back: "返回",
      close: "关闭",
      selected: "已选",
      knowledgeKnown: "已发现策略",
      knowledgeCircle: "圈层攻略",
      knowledgeUnknown: "暂无策略记录",
      knowledgeUnknownBody: "通关后会把这关的规律沉淀为下一次可用的经验。",
      multiplayerStart: "进入闯关",
      squadStatus: "小队人数：2-3 人"
    },
    chat: {
      label: "小队聊天",
      placeholder: "输入房间消息",
      send: "发送",
      disabled: "需要以 Alcheme 模式打开后才能同步房间文字。",
      idle: "加入或创建 Alcheme 协作房间后开始同步文字。",
      empty: "暂无房间消息。",
      sending: "发送中",
      notReady: "未就绪",
      failed: "失败",
      messages: "条消息",
      contribute: "允许本次房间 Session 的消息被提名到绑定圈层",
      contributionHint: "可选。进入房间时签名一次；不同意仍可正常聊天。",
      contributionLockedOn: "本房间已锁定：允许提名",
      contributionLockedOff: "本房间已锁定：仅聊天，不允许提名",
      submitDraft: "提名所选消息",
      selected: "条已选",
      submitted: "消息已提交到圈层审核",
      selectMessage: "选择消息，作者",
      open: "聊天",
      cancel: "取消",
      retry: "重连文字聊天",
      review: "整理本局讨论",
      noReviewMessages: "本局暂无讨论消息。",
      submitCircle: "提交到 Circle 247 审核",
      copySourceIds: "复制 SourceMaterial IDs",
      copiedSourceIds: "SourceMaterial IDs 已复制",
      handoff: "下一步：打开 Alcheme Circle 247，由 Reviewer 接受这些来源，再由 Manager 创建 Draft，并在新页面回读确认。"
    },
    room: {
      label: "协作房间",
      subtitle: "2-3 人共享房间：准备状态、玩法同步和通关凭证上下文。",
      solo: "单人",
      create: "创建房间",
      join: "加入房间",
      ready: "准备",
      leave: "离开",
      copy: "复制邀请",
      refresh: "刷新",
      stage: "关卡",
      codePlaceholder: "房间码 / 邀请链接",
      codeExample: "room-xxxx-xxxx",
      codeHint: "支持字母、数字和短横线；也可以直接粘贴完整邀请链接。",
      recent: "查找房间",
      searchLabel: "搜索房间",
      searchPlaceholder: "房主、关卡或房间码",
      searchHint: "房间卡片会显示房主、关卡、人数、来源和房间码。",
      noRooms: "暂无可加入房间。可以创建房间或刷新列表。",
      noRoomMatches: "没有匹配的房间。",
      remoteUnavailable: "远程房间列表不可用；请使用邀请链接或房间码。",
      host: "房主",
      hostCallsign: "K-27 房主",
      guest: "队友",
      emptySlot: "等待中",
      joinRoom: "加入",
      roomCodeLabel: "房间码",
      playersLabel: "人",
      playersUnknown: "人数待确认",
      sourceLocal: "本地",
      sourceInvite: "邀请",
      sourceRemote: "远端",
      copied: "邀请已复制",
      copyFailed: "复制失败",
      invalid: "房间码无效",
      codeInvalidDetail: "仅支持字母、数字、短横线，或直接粘贴邀请链接。",
      bridgeLoading: "游戏桥接加载中",
      localMode: "本地房间壳",
      alchemeMode: "Alcheme 房间模式",
      syncedBroadcast: "同步协作：本地双开",
      syncedWebSocket: "同步协作：游戏服务器",
      syncedLiveKit: "同步协作：LiveKit 数据通道",
      syncedRelay: "同步协作：中继",
      shellOnly: "仅房间壳",
      liveKitUnavailable: "LiveKit 数据通道不可用",
      voiceOff: "语音关闭",
      textOff: "文字关闭",
      local: "本地",
      connected: "已连接",
      reconnecting: "重连中",
      restored: "房间连接已恢复",
      offline: "离线",
      open: "空位",
      connecting: "正在连接游戏服务",
      serviceFailed: "无法进入该房间",
      inviteReady: "邀请有效——点击加入房间",
      inviteUnavailable: "房间已离线或邀请已失效，请让房主重新创建房间。",
      waitingForPlayers: "等待另一名玩家加入",
      readyPrompt: "队伍已连接——所有玩家点击准备",
      enterRunPrompt: "队伍已准备——房主可开始闯关",
      waitingForHost: "队伍已准备——等待房主开始",
      starting: "正在启动同一局游戏",
      startFailed: "无法启动同一局游戏"
    },
    community: {
      kicker: "Alcheme 圈层",
      title: "攻略社区",
      subtitle: "查看圈层已采纳的规律，提交新的实战经验等待审核。",
      back: "返回",
      refresh: "刷新",
      accepted: "圈层已采纳",
      acceptedBadge: "已采纳",
      loading: "正在读取圈层知识",
      empty: "暂无已采纳攻略。",
      unavailable: "Alcheme 社区当前不可用。",
      composeLabel: "实战经验",
      placeholder: "写下一条具体、可复现的闯关规律",
      publish: "提交审核",
      submitting: "提交中",
      submitted: "已提交圈层审核",
      disclaimer: "共享攻略只展示圈层已采纳的知识。",
      runAction: "提交经验",
      runSubmitted: "经验已提交圈层审核",
      dismiss: "关闭"
    }
  }
} as const;

type AppLocale = keyof typeof LANDING_COPY;

let activeLocale: AppLocale = detectLocale();
let copy = LANDING_COPY[activeLocale];
document.documentElement.lang = activeLocale === "zh" ? "zh-CN" : "en";

type AlchemeChatSummary = {
  status: string;
  roomId?: string | null;
  roomKey?: string | null;
  messageCount: number;
  messages: Array<{
    envelopeId: string;
    senderPubkey: string;
    senderHandle: string | null;
    text: string;
    runId: string | null;
    isLocal: boolean;
  }>;
  error?: string;
} | null;

type ChatSourceReceipt = {
  envelopeId: string;
  sourceMaterialId: number;
  circleId: number;
  lifecycleStatus: string;
  senderHandle: string | null;
  senderPubkey: string;
};

type VoiceSummary = {
  provider: string;
  roomId: string;
  status: string;
  isMuted: boolean;
  participantCount: number;
  remoteParticipantCount: number;
  speakers: string[];
  error?: string;
} | null;

type CoopPlayerSummary = {
  peerId: string;
  role: "host" | "player";
  slotIndex: 0 | 1 | 2;
  displayName: string;
  ready: boolean;
  connected: boolean;
  connectionStatus?: "online" | "reconnecting" | "offline";
  isLocal: boolean;
};

type CoopSummary = {
  role: "solo" | "host" | "guest";
  roomId: string | null;
  capacity: 3;
  hostPeerId: string | null;
  localPeerId: string | null;
  players: CoopPlayerSummary[];
  localReady: boolean;
  remoteReady: boolean;
  remoteConnected: boolean;
  remoteDisplayName: string | null;
  selectedStageId?: string;
  runId?: string | null;
  launchReady: boolean;
} | null;

type SyncSummary = {
  mode: "solo" | "shell" | "websocket" | "broadcast" | "livekit" | "relay";
  status: "idle" | "connected" | "unavailable";
  dataChannelStatus: "not-requested" | "available" | "unavailable";
} | null;

type StageKnowledgeSummary = {
  assistMultiplier?: number;
  latestInsight?: unknown;
  discovered?: Record<string, {
    stageId: string;
    title: string;
    discovery: string;
    summary: string;
    verifiedCount: number;
  }>;
};

type GameSnapshot = {
  phase?: string;
  settings?: {
    locale: AppLocale;
    muted?: boolean;
  };
  chat?: AlchemeChatSummary;
  voice?: VoiceSummary;
  coop?: CoopSummary;
  sync?: SyncSummary;
  summaryConnectionLine?: string | null;
  completionReceipt?: unknown;
  solanaMemoPreview?: unknown;
  stageKnowledge?: StageKnowledgeSummary;
};

type OrbitalFoundryBridge = {
  getSnapshot(): GameSnapshot;
  setExternalRoomId(roomId: string | null): void;
  setCoopStage(stageId: string): boolean;
  setVirtualMoveVector(x: number, y: number): void;
  setVirtualDashPressed(pressed: boolean): void;
  setVirtualConfirmPressed(pressed: boolean): void;
  setAudioMuted(isMuted: boolean): void;
  toggleSettings(): void;
  startRun(chassisId?: string): void;
  hostCoopRoom(): Promise<void>;
  joinCoopRoom(): Promise<void>;
  toggleCoopReady(): void;
  startCoopRun(): Promise<void>;
  leaveCoopRoom(): Promise<void>;
  sendAlchemeChatMessage(text: string): Promise<void>;
  refreshAlchemeChat(): Promise<void>;
  retryAlchemeChat(): Promise<void>;
  submitAlchemeChatMessages(envelopeIds: string[]): Promise<Array<{
    envelopeId: string;
    sourceMaterialId: number;
    circleId: number;
    lifecycleStatus: string;
  }>>;
  connectAlchemeWallet(): Promise<void>;
};

declare global {
  interface Window {
    __orbitalFoundry?: OrbitalFoundryBridge;
  }
}

type ShellMode = "start" | "solo-prep" | "multiplayer-prep" | "community" | "game";

interface BrowserRuntimeConfig {
  alcheme: {
    enabled: boolean;
    externalAppId: string;
    roomType: string;
    primaryCircleId: number;
    publicApiBaseUrl: string;
    appRoomClaimEndpoint: string;
  };
}

interface RunExperienceDetail {
  roomId: string | null;
  stageId: string;
  title: string;
  titleZh: string;
  lesson: string;
  lessonZh: string;
  receiptId: string;
}

let browserRuntimeConfig: BrowserRuntimeConfig | null = null;
let acceptedCommunityKnowledge: AcceptedCommunityKnowledge[] = [];
let acceptedCommunityContext: CommunityKnowledgeContext | null = null;
let browserWalletPromise: ReturnType<typeof getBrowserAlchemeWallet> | null = null;
let browserPlayerSessionPromise: Promise<ReturnType<typeof createBrowserPlayerSessionClient>> | null = null;
let browserCommunityClientPromise: Promise<ReturnType<typeof createBrowserCommunityClient>> | null = null;
let communityRefreshPromise: Promise<CommunityKnowledgeContext> | null = null;
let latestRunExperience: RunExperienceDetail | null = null;
const browserRuntimeReady = loadBrowserRuntimeConfig();

const SOLO_CHASSIS_OPTIONS = [
  ["striker-frame", "Striker Frame"],
  ["bulwark-frame", "Bulwark Frame"],
  ["reclaimer-frame", "Reclaimer Frame"]
] as const;

root.innerHTML = `
  <main class="mobile-game-shell" id="mobile-game-shell" data-mode="start">
    <section class="frontdoor-screen start-screen" id="start-screen" aria-label="${copy.home.title}">
      <div class="frontdoor-art" aria-hidden="true">
        <img class="frontdoor-portrait" src="/assets/generated/k27-portrait.png" alt="" />
        <div class="frontdoor-orbit"></div>
      </div>
      <section class="frontdoor-copy">
        <p class="eyebrow">${copy.eyebrow}</p>
        <span class="frontdoor-kicker">${copy.home.kicker}</span>
        <h1 class="frontdoor-title">${copy.home.title}</h1>
        <p class="frontdoor-subtitle">${copy.home.subtitle}</p>
        <div class="frontdoor-actions">
          <button class="frontdoor-button is-primary" type="button" id="start-solo-button">${copy.home.solo}</button>
          <button class="frontdoor-button" type="button" id="start-multiplayer-button">${copy.home.multiplayer}</button>
          <button class="frontdoor-button community-entry-button" type="button" id="start-community-button">${copy.home.community}</button>
          <button class="frontdoor-icon-button" type="button" id="start-settings-button" aria-label="${copy.home.settings}">
            <span aria-hidden="true">⚙</span>
          </button>
        </div>
        <output class="frontdoor-status" id="frontdoor-status">${copy.home.status}</output>
      </section>
    </section>

    <section class="frontdoor-screen prep-screen solo-prep-screen" id="solo-prep-screen" hidden aria-label="${copy.home.soloTitle}">
      <header class="prep-header">
        <button class="frontdoor-link-button" type="button" id="solo-back-button">${copy.home.back}</button>
        <div>
          <span class="frontdoor-kicker">${copy.home.kicker}</span>
          <h2>${copy.home.soloTitle}</h2>
          <p>${copy.home.soloSubtitle}</p>
        </div>
      </header>
      <div class="solo-prep-layout">
        <figure class="prep-hero" aria-label="${copy.artFigure}">
          <img src="/assets/last-ignition-asset-sheet.png" alt="${copy.artAlt}" />
        </figure>
        <section class="prep-loadout">
          <div class="prep-field picker-field">
            <span id="solo-chassis-label">${copy.home.chassis}</span>
            <button class="mobile-picker-trigger" type="button" id="solo-chassis-picker" data-picker-target="solo-chassis-select" aria-haspopup="dialog" aria-labelledby="solo-chassis-label solo-chassis-picker-value">
              <strong id="solo-chassis-picker-value">Striker Frame</strong>
              <span class="picker-chevron" aria-hidden="true">⌄</span>
            </button>
            <select class="mobile-picker-source" id="solo-chassis-select" tabindex="-1" aria-hidden="true">
              ${SOLO_CHASSIS_OPTIONS.map(([id, label]) => `<option value="${id}">${label}</option>`).join("")}
            </select>
          </div>
          <div class="prep-field picker-field">
            <span id="solo-stage-label">${copy.home.stage}</span>
            <button class="mobile-picker-trigger" type="button" id="solo-stage-picker" data-picker-target="solo-stage-select" aria-haspopup="dialog" aria-labelledby="solo-stage-label solo-stage-picker-value">
              <strong id="solo-stage-picker-value"></strong>
              <span class="picker-chevron" aria-hidden="true">⌄</span>
            </button>
            <select class="mobile-picker-source" id="solo-stage-select" tabindex="-1" aria-hidden="true"></select>
          </div>
          <div class="prep-record" id="solo-knowledge-record" aria-live="polite">
            <strong id="solo-knowledge-title">${copy.home.knowledgeUnknown}</strong>
            <span id="solo-knowledge-body">${copy.home.knowledgeUnknownBody}</span>
          </div>
          <button class="frontdoor-button is-primary is-wide" type="button" id="solo-start-button">${copy.home.startRun}</button>
        </section>
      </div>
    </section>

    <section class="frontdoor-screen prep-screen multiplayer-prep-screen" id="multiplayer-prep-screen" hidden aria-label="${copy.home.lobbyTitle}">
      <header class="prep-header">
        <button class="frontdoor-link-button" type="button" id="multiplayer-back-button">${copy.home.back}</button>
        <div>
          <span class="frontdoor-kicker">${copy.home.squadStatus}</span>
          <h2>${copy.home.lobbyTitle}</h2>
          <p>${copy.home.lobbySubtitle}</p>
        </div>
        <button class="frontdoor-button is-gold" type="button" id="matchmaking-button">${copy.home.quickMatch}</button>
      </header>

      <section class="room-lobby" id="room-lobby">
        <div class="room-lobby-head">
          <div>
            <span class="room-lobby-label">${copy.room.label}</span>
            <p>${copy.room.subtitle}</p>
          </div>
          <output id="room-lobby-status">${copy.room.bridgeLoading}</output>
        </div>
        <div class="room-lobby-controls">
          <div class="wallet-identity-card" id="wallet-identity-card">
            <div>
              <span id="wallet-identity-label">${activeLocale === "zh" ? "玩家钱包" : "Player wallet"}</span>
              <strong id="wallet-identity-value">${activeLocale === "zh" ? "未连接" : "Not connected"}</strong>
            </div>
            <button type="button" id="wallet-connect-button">${activeLocale === "zh" ? "连接 Phantom" : "Connect Phantom"}</button>
            <a id="wallet-install-link" href="${PHANTOM_WALLET_INSTALL_URL}" target="_blank" rel="noreferrer">${activeLocale === "zh" ? "手机打开 / 安装" : "Open / install on mobile"}</a>
          </div>
          <label class="discussion-consent-card" for="discussion-contribution-consent">
            <input id="discussion-contribution-consent" type="checkbox" />
            <span>
              <strong>${copy.chat.contribute}</strong>
              <small id="discussion-contribution-status">${copy.chat.contributionHint}</small>
            </span>
          </label>
          <button type="button" id="room-solo-button">${copy.room.solo}</button>
          <button type="button" id="room-create-button">${copy.room.create}</button>
          <label class="room-code-field" id="room-code-field">
            <span>${copy.room.codePlaceholder}</span>
            <input
              id="room-code-input"
              type="text"
              maxlength="180"
              autocomplete="off"
              autocapitalize="none"
              spellcheck="false"
              inputmode="text"
              enterkeyhint="join"
              placeholder="${copy.room.codeExample}"
              aria-describedby="room-code-hint room-code-error"
              aria-invalid="false"
            />
            <small class="room-code-hint" id="room-code-hint">${copy.room.codeHint}</small>
            <small class="room-code-error" id="room-code-error" role="alert"></small>
          </label>
          <div class="room-stage-field picker-field">
            <span id="room-stage-label">${copy.room.stage}</span>
            <button class="mobile-picker-trigger" type="button" id="room-stage-picker" data-picker-target="room-stage-select" aria-haspopup="dialog" aria-labelledby="room-stage-label room-stage-picker-value">
              <strong id="room-stage-picker-value"></strong>
              <span class="picker-chevron" aria-hidden="true">⌄</span>
            </button>
            <select class="mobile-picker-source" id="room-stage-select" tabindex="-1" aria-hidden="true"></select>
          </div>
          <div class="prep-record room-knowledge-record" id="room-knowledge-record" aria-live="polite">
            <strong id="room-knowledge-title">${copy.home.knowledgeUnknown}</strong>
            <span id="room-knowledge-body">${copy.home.knowledgeUnknownBody}</span>
          </div>
          <button type="button" id="room-join-button">${copy.room.join}</button>
          <button type="button" id="room-copy-button">${copy.room.copy}</button>
          <button type="button" id="room-ready-button">${copy.room.ready}</button>
          <button type="button" id="room-leave-button">${copy.room.leave}</button>
        </div>
        <div class="room-lobby-grid">
          <div class="room-player-slots" id="room-player-slots" aria-live="polite"></div>
          <div class="room-directory">
            <div class="room-directory-head">
              <div>
                <span>${copy.room.recent}</span>
                <small id="room-directory-status">${copy.room.remoteUnavailable}</small>
              </div>
              <button type="button" id="room-refresh-button">${copy.room.refresh}</button>
            </div>
            <label class="room-search-field" id="room-search-field">
              <span>${copy.room.searchLabel}</span>
              <input id="room-search-input" type="search" inputmode="search" autocomplete="off" placeholder="${copy.room.searchPlaceholder}" />
              <small id="room-search-hint">${copy.room.searchHint}</small>
            </label>
            <div class="room-list" id="room-list"></div>
          </div>
        </div>
      </section>

      <button class="frontdoor-button is-primary is-wide multiplayer-start" type="button" id="multiplayer-start-button" hidden disabled>${copy.home.multiplayerStart}</button>
    </section>

    <form class="alcheme-chat-panel" id="alcheme-chat-form" hidden>
        <div class="alcheme-chat-head">
          <span>${copy.chat.label}</span>
          <div class="alcheme-chat-head-actions">
            <output id="alcheme-chat-status">idle</output>
            <button type="button" id="alcheme-chat-retry-button" hidden>${copy.chat.retry}</button>
            <button type="button" id="alcheme-chat-close-button" hidden aria-label="${copy.home.close}">×</button>
          </div>
        </div>
        <div class="alcheme-chat-log" id="alcheme-chat-log" aria-live="polite"></div>
        <button class="alcheme-chat-open" type="button" id="alcheme-chat-open-button">${copy.chat.open}</button>
        <div class="alcheme-chat-draft" id="alcheme-chat-draft" hidden>
          <div id="alcheme-chat-draft-contributors"></div>
          <button type="button" id="alcheme-chat-submit-selection">${copy.chat.submitDraft}</button>
        </div>
        <div class="alcheme-chat-source-receipts" id="alcheme-chat-source-receipts" hidden>
          <div id="alcheme-chat-source-receipt-list"></div>
          <button type="button" id="alcheme-chat-copy-source-ids">${copy.chat.copySourceIds}</button>
          <p id="alcheme-chat-handoff">${copy.chat.handoff}</p>
        </div>
        <div class="alcheme-chat-compose">
          <input
            id="alcheme-chat-input"
            type="text"
            maxlength="240"
            autocomplete="off"
            autocapitalize="sentences"
            inputmode="text"
            enterkeyhint="send"
            placeholder="${copy.chat.placeholder}"
          />
          <button type="submit">${copy.chat.send}</button>
          <button type="button" id="alcheme-chat-cancel-button">${copy.chat.cancel}</button>
        </div>
    </form>

    <section class="frontdoor-screen community-screen" id="community-screen" hidden aria-label="${copy.community.title}">
      <header class="community-header">
        <button class="frontdoor-link-button" type="button" id="community-back-button">${copy.community.back}</button>
        <div>
          <span class="frontdoor-kicker" id="community-kicker">${copy.community.kicker}</span>
          <h2 id="community-title">${copy.community.title}</h2>
          <p id="community-subtitle">${copy.community.subtitle}</p>
        </div>
        <button class="frontdoor-link-button" type="button" id="community-refresh-button">${copy.community.refresh}</button>
      </header>
      <div class="community-layout">
        <section class="community-feed" aria-labelledby="community-feed-title">
          <div class="community-section-head">
            <div>
              <span id="community-feed-title">${copy.community.accepted}</span>
              <small id="community-circle-label">Alcheme</small>
            </div>
            <output id="community-status" aria-live="polite">${copy.community.loading}</output>
          </div>
          <div class="community-list" id="community-list" aria-live="polite"></div>
          <p class="community-disclaimer" id="community-disclaimer">${copy.community.disclaimer}</p>
        </section>
        <form class="community-compose" id="community-compose-form">
          <label for="community-compose-input" id="community-compose-label">${copy.community.composeLabel}</label>
          <textarea id="community-compose-input" maxlength="600" rows="5" placeholder="${copy.community.placeholder}"></textarea>
          <div class="community-compose-footer">
            <output id="community-compose-status" aria-live="polite"></output>
            <button class="frontdoor-button is-primary" type="submit" id="community-submit-button">${copy.community.publish}</button>
          </div>
        </form>
      </div>
    </section>

    <section class="game-stage" id="game-stage" aria-label="${copy.gameAria}">
      <div id="game-root" aria-label="${copy.gameAria}"></div>
    </section>

    <aside class="run-community-action" id="run-community-action" hidden aria-live="polite">
      <div class="run-community-copy">
        <strong id="run-community-title"></strong>
        <span id="run-community-lesson"></span>
      </div>
      <button class="frontdoor-button is-primary" type="button" id="run-community-submit-button">${copy.community.runAction}</button>
      <button class="frontdoor-button" type="button" id="run-chat-review-button" hidden>${copy.chat.review}</button>
      <button class="run-community-dismiss" type="button" id="run-community-dismiss-button" aria-label="${copy.community.dismiss}">×</button>
      <output id="run-community-status"></output>
    </aside>

    <section class="masthead" hidden>
      <article class="card pitch">
        <p class="eyebrow">${copy.eyebrow}</p>
        <h2 class="title">${copy.title}</h2>
        <p class="subtitle">${copy.subtitle}</p>
        <div class="signal-strip">
          ${copy.pills.map((pill) => `<span class="signal-pill">${pill}</span>`).join("")}
        </div>
        <div class="action-row">
          <button class="launch-action" type="button">${copy.launch}</button>
          <p class="action-note">${copy.note}</p>
        </div>
      </article>
      <aside class="card chapter-rail">
        <div class="rail-header">
          <span class="rail-label">${copy.railLabel}</span>
          <span class="rail-subtitle">${copy.railSubtitle}</span>
        </div>
        <figure class="asset-preview" aria-label="${copy.artFigure}">
          <img src="/assets/last-ignition-asset-sheet.png" alt="${copy.artAlt}" />
        </figure>
        <ol class="chapter-list">
          ${copy.chapters.map(([title, body]) => `<li><strong>${title}</strong><span>${body}</span></li>`).join("")}
        </ol>
      </aside>
    </section>
    <section class="overview-grid" hidden>
      ${copy.stats
        .map(
          ([label, body]) => `
            <article class="card stat-panel">
              <span class="stat-label">${label}</span>
              <p class="stat-copy">${body}</p>
            </article>
          `
        )
        .join("")}
    </section>
  </main>
  <div class="mobile-controls" id="mobile-controls" aria-hidden="false">
    <div class="mobile-move-zone" id="mobile-move-zone" aria-label="move">
      <div class="mobile-move-stick" id="mobile-move-stick"></div>
    </div>
    <div class="mobile-action-cluster">
      <button type="button" id="mobile-dash-button" aria-label="dash">D</button>
      <button type="button" id="mobile-confirm-button" aria-label="confirm">✓</button>
      <button type="button" id="mobile-mute-button" aria-label="mute">M</button>
    </div>
  </div>
  <div class="mobile-picker-sheet" id="mobile-picker-sheet" hidden role="dialog" aria-modal="true" aria-labelledby="mobile-picker-title">
    <section class="mobile-picker-panel">
      <header class="mobile-picker-header">
        <span id="mobile-picker-title">Select</span>
        <button type="button" id="mobile-picker-close-button" aria-label="${copy.home.close}">${copy.home.close}</button>
      </header>
      <div class="mobile-picker-options" id="mobile-picker-options"></div>
    </section>
  </div>
`;

const gameRoot = document.querySelector<HTMLDivElement>("#game-root");

if (!gameRoot) {
  throw new Error("Missing #game-root container");
}

const gameContainer = gameRoot;
const ACTIVE_COOP_ROOM_SESSION_KEY = "last-ignition.activeCoopRoomId";
const ACTIVE_COOP_ROLE_SESSION_KEY = "last-ignition.activeCoopRole";
const launchAction = document.querySelector<HTMLButtonElement>(".launch-action");
launchAction?.addEventListener("click", () => {
  gameContainer.scrollIntoView({ behavior: "smooth", block: "center" });
});

setShellMode("start");
ensurePlayerFriendlyRuntimeDefaults();
bootGame(gameContainer);
setupHomeMenu();
setupRoomLobbyPanel();
setupMobilePickerSheet();
setupMobileControls();
setupBrowserWalletIdentity();
setupAlchemeChatPanel();
setupCommunityScreen();
setupRunExperienceAction();
void browserRuntimeReady.then(() => {
  syncSoloStageKnowledgeRecord();
  syncRoomStageKnowledgeRecord();
});

function ensurePlayerFriendlyRuntimeDefaults() {
  const params = new URLSearchParams(window.location.search);
  setDefaultLocalStorageValue("last-ignition.voiceMode", "alcheme", !params.has("voice"));
  setDefaultLocalStorageValue("last-ignition.alchemeVoiceProvider", "stub", !params.has("alchemeVoiceProvider"));
  setPlayerFriendlyCoopTransportDefault(!params.has("coopTransport"));
  setDefaultLocalStorageValue("last-ignition.alchemeApiBaseUrl", "http://127.0.0.1:4000/api/v1", !params.has("alchemeApi"));
  setDefaultLocalStorageValue("last-ignition.alchemeExternalAppId", "last-ignition", !params.has("alchemeApp"));
  setDefaultLocalStorageValue("last-ignition.alchemeRoomType", "party", !params.has("alchemeRoomType"));
  setDefaultLocalStorageValue("last-ignition.alchemeRoomClaimEndpoint", "/api/alcheme-room-claim", !params.has("alchemeRoomClaimEndpoint"));
}

function setPlayerFriendlyCoopTransportDefault(canWrite: boolean) {
  if (!canWrite) {
    return;
  }

  try {
    const current = window.localStorage.getItem("last-ignition.coopTransport");
    if (!current || current === "relay") {
      window.localStorage.setItem("last-ignition.coopTransport", "broadcast");
    }
  } catch {
    // Browser privacy modes can disable localStorage; explicit URL params still work.
  }
}

function setDefaultLocalStorageValue(key: string, value: string, canWrite: boolean) {
  if (!canWrite) {
    return;
  }

  try {
    if (!window.localStorage.getItem(key)) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Browser privacy modes can disable localStorage; explicit URL params still work.
  }
}

function setLocalStorageValue(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Runtime configuration remains available in memory if storage is blocked.
  }
}

function setupBrowserWalletIdentity() {
  const connectButton = document.querySelector<HTMLButtonElement>("#wallet-connect-button");
  const identity = document.querySelector<HTMLElement>("#wallet-identity-value");
  const installLink = document.querySelector<HTMLAnchorElement>("#wallet-install-link");
  const consent = document.querySelector<HTMLInputElement>("#discussion-contribution-consent");
  if (!connectButton || !identity || !installLink || !consent) {
    return;
  }

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const mobileHandoffUrl = isMobile ? resolvePhantomMobileHandoffUrl() : null;
  if (mobileHandoffUrl) {
    installLink.href = mobileHandoffUrl;
  }
  consent.checked = getLocalStorageValue("last-ignition.discussionContribution") === "enabled";
  consent.addEventListener("change", () => {
    setLocalStorageValue("last-ignition.discussionContribution", consent.checked ? "enabled" : "disabled");
  });

  connectButton.addEventListener("click", () => {
    const phantomMobileUrl = resolvePhantomMobileHandoffUrl();
    if (phantomMobileUrl) {
      identity.textContent = activeLocale === "zh" ? "正在打开 Phantom…" : "Opening Phantom…";
      window.location.assign(phantomMobileUrl);
      return;
    }
    connectButton.disabled = true;
    identity.textContent = activeLocale === "zh" ? "连接中…" : "Connecting…";
    void getBrowserWallet()
      .then(async (wallet) => {
        await getBrowserPlayerSessionClient().then((session) => session.ensureSession());
        await window.__orbitalFoundry?.connectAlchemeWallet();
        identity.textContent = shortenWalletAddress(wallet.publicKey);
        connectButton.textContent = activeLocale === "zh" ? "已连接" : "Connected";
      })
      .catch((error) => {
        identity.textContent = error instanceof Error ? error.message : "Wallet connection failed";
        connectButton.disabled = false;
      });
  });

  watchPhantomWalletLifecycle(() => {
    browserPlayerSessionPromise?.then((session) => session.clearSession()).catch(() => undefined);
    resetBrowserAlchemeWallet();
    browserWalletPromise = null;
    browserPlayerSessionPromise = null;
    browserCommunityClientPromise = null;
    window.location.reload();
  });

  void getBrowserAlchemeWallet({ onlyIfTrusted: true })
    .then((wallet) => {
      browserWalletPromise = Promise.resolve(wallet);
      identity.textContent = shortenWalletAddress(wallet.publicKey);
      connectButton.textContent = activeLocale === "zh" ? "已连接" : "Connected";
      connectButton.disabled = true;
    })
    .catch(() => undefined);
}

function setupHomeMenu() {
  const soloButton = document.querySelector<HTMLButtonElement>("#start-solo-button");
  const multiplayerButton = document.querySelector<HTMLButtonElement>("#start-multiplayer-button");
  const communityButton = document.querySelector<HTMLButtonElement>("#start-community-button");
  const settingsButton = document.querySelector<HTMLButtonElement>("#start-settings-button");
  const soloBackButton = document.querySelector<HTMLButtonElement>("#solo-back-button");
  const soloStartButton = document.querySelector<HTMLButtonElement>("#solo-start-button");
  const soloChassisSelect = document.querySelector<HTMLSelectElement>("#solo-chassis-select");
  const soloStageSelect = document.querySelector<HTMLSelectElement>("#solo-stage-select");
  const soloKnowledgeTitle = document.querySelector<HTMLElement>("#solo-knowledge-title");
  const soloKnowledgeBody = document.querySelector<HTMLElement>("#solo-knowledge-body");
  const multiplayerBackButton = document.querySelector<HTMLButtonElement>("#multiplayer-back-button");
  const multiplayerStartButton = document.querySelector<HTMLButtonElement>("#multiplayer-start-button");
  const matchmakingButton = document.querySelector<HTMLButtonElement>("#matchmaking-button");
  const createButton = document.querySelector<HTMLButtonElement>("#room-create-button");
  const homeStatus = document.querySelector<HTMLOutputElement>("#frontdoor-status");

  if (!soloButton || !multiplayerButton || !communityButton || !settingsButton || !soloBackButton || !soloStartButton || !soloChassisSelect || !soloStageSelect || !soloKnowledgeTitle || !soloKnowledgeBody || !multiplayerBackButton || !multiplayerStartButton || !matchmakingButton || !homeStatus) {
    return;
  }

  soloStageSelect.innerHTML = getCoopEnabledStages()
    .map((stage) => `<option value="${stage.id}">${stage.label}</option>`)
    .join("");
  syncPickerButton(soloChassisSelect);
  syncPickerButton(soloStageSelect);

  soloButton.addEventListener("click", () => {
    setShellMode("solo-prep");
    syncStageKnowledgeRecord(soloStageSelect.value, soloKnowledgeTitle, soloKnowledgeBody);
    homeStatus.value = copy.home.solo;
  });

  multiplayerButton.addEventListener("click", () => {
    setShellMode("multiplayer-prep");
    homeStatus.value = copy.home.status;
  });

  communityButton.addEventListener("click", () => {
    setShellMode("community");
    void refreshAcceptedCommunityKnowledge().catch(() => undefined);
  });

  settingsButton.addEventListener("click", () => {
    window.__orbitalFoundry?.toggleSettings();
  });

  soloBackButton.addEventListener("click", () => {
    setShellMode("start");
  });

  soloStartButton.addEventListener("click", () => {
    window.__orbitalFoundry?.setCoopStage(soloStageSelect.value);
    setShellMode("game");
    window.__orbitalFoundry?.startRun(soloChassisSelect.value);
  });

  soloStageSelect.addEventListener("change", () => {
    syncStageKnowledgeRecord(soloStageSelect.value, soloKnowledgeTitle, soloKnowledgeBody);
  });

  multiplayerBackButton.addEventListener("click", () => {
    setShellMode("start");
  });

  matchmakingButton.addEventListener("click", () => {
    setShellMode("multiplayer-prep");
    createButton?.click();
  });

  syncStageKnowledgeRecord(soloStageSelect.value, soloKnowledgeTitle, soloKnowledgeBody);
}

function setShellMode(mode: ShellMode) {
  const shell = document.querySelector<HTMLElement>("#mobile-game-shell");
  const startScreen = document.querySelector<HTMLElement>("#start-screen");
  const soloPrepScreen = document.querySelector<HTMLElement>("#solo-prep-screen");
  const multiplayerPrepScreen = document.querySelector<HTMLElement>("#multiplayer-prep-screen");
  const communityScreen = document.querySelector<HTMLElement>("#community-screen");

  if (!shell || !startScreen || !soloPrepScreen || !multiplayerPrepScreen || !communityScreen) {
    return;
  }

  shell.dataset.mode = mode;
  document.body.dataset.shellMode = mode;
  startScreen.hidden = mode !== "start";
  soloPrepScreen.hidden = mode !== "solo-prep";
  multiplayerPrepScreen.hidden = mode !== "multiplayer-prep";
  communityScreen.hidden = mode !== "community";
  if (mode !== "game") {
    hideRunExperienceAction();
  }

  if (mode === "solo-prep") {
    syncSoloStageKnowledgeRecord();
  }
  if (mode === "multiplayer-prep") {
    syncRoomStageKnowledgeRecord();
  }
}

function syncSoloStageKnowledgeRecord() {
  const stageSelect = document.querySelector<HTMLSelectElement>("#solo-stage-select");
  const title = document.querySelector<HTMLElement>("#solo-knowledge-title");
  const body = document.querySelector<HTMLElement>("#solo-knowledge-body");
  if (stageSelect && title && body) {
    syncStageKnowledgeRecord(stageSelect.value || "restore-ring", title, body);
  }
}

function syncRoomStageKnowledgeRecord() {
  const stageSelect = document.querySelector<HTMLSelectElement>("#room-stage-select");
  const title = document.querySelector<HTMLElement>("#room-knowledge-title");
  const body = document.querySelector<HTMLElement>("#room-knowledge-body");
  if (stageSelect && title && body) {
    syncStageKnowledgeRecord(stageSelect.value || "restore-ring", title, body);
  }
}

function syncStageKnowledgeRecord(stageId: string, titleElement: HTMLElement, bodyElement: HTMLElement) {
  const discovered = window.__orbitalFoundry?.getSnapshot().stageKnowledge?.discovered?.[stageId];
  const circleKnowledge = acceptedCommunityKnowledge.find((item) =>
    item.summary.toLowerCase().includes(`stage ${stageId.toLowerCase()}:`)
  );
  if (circleKnowledge) {
    titleElement.textContent = copy.home.knowledgeCircle;
    bodyElement.textContent = circleKnowledge.summary;
    return;
  }
  if (!discovered) {
    titleElement.textContent = copy.home.knowledgeUnknown;
    bodyElement.textContent = copy.home.knowledgeUnknownBody;
    return;
  }

  titleElement.textContent = copy.home.knowledgeKnown;
  bodyElement.textContent = `${discovered.discovery} (${discovered.verifiedCount}x)`;
}

function setupRoomLobbyPanel() {
  const lobby = document.querySelector<HTMLElement>("#room-lobby");
  const status = document.querySelector<HTMLOutputElement>("#room-lobby-status");
  const directoryStatus = document.querySelector<HTMLElement>("#room-directory-status");
  const roomCodeField = document.querySelector<HTMLElement>("#room-code-field");
  const roomInput = document.querySelector<HTMLInputElement>("#room-code-input");
  const roomCodeError = document.querySelector<HTMLElement>("#room-code-error");
  const soloButton = document.querySelector<HTMLButtonElement>("#room-solo-button");
  const createButton = document.querySelector<HTMLButtonElement>("#room-create-button");
  const joinButton = document.querySelector<HTMLButtonElement>("#room-join-button");
  const stageSelect = document.querySelector<HTMLSelectElement>("#room-stage-select");
  const roomKnowledgeTitle = document.querySelector<HTMLElement>("#room-knowledge-title");
  const roomKnowledgeBody = document.querySelector<HTMLElement>("#room-knowledge-body");
  const copyButton = document.querySelector<HTMLButtonElement>("#room-copy-button");
  const refreshButton = document.querySelector<HTMLButtonElement>("#room-refresh-button");
  const readyButton = document.querySelector<HTMLButtonElement>("#room-ready-button");
  const leaveButton = document.querySelector<HTMLButtonElement>("#room-leave-button");
  const playerSlots = document.querySelector<HTMLDivElement>("#room-player-slots");
  const roomList = document.querySelector<HTMLDivElement>("#room-list");
  const roomSearch = document.querySelector<HTMLInputElement>("#room-search-input");
  const multiplayerStartButton = document.querySelector<HTMLButtonElement>("#multiplayer-start-button");

  if (!lobby || !status || !directoryStatus || !roomCodeField || !roomInput || !roomCodeError || !soloButton || !createButton || !joinButton || !stageSelect || !roomKnowledgeTitle || !roomKnowledgeBody || !copyButton || !refreshButton || !readyButton || !leaveButton || !playerSlots || !roomList || !roomSearch || !multiplayerStartButton) {
    return;
  }

  const roomStatus = status;
  const roomDirectoryStatus = directoryStatus;
  const roomCodeFieldElement = roomCodeField;
  const roomCodeInput = roomInput;
  const roomCodeErrorElement = roomCodeError;
  const roomSoloButton = soloButton;
  const roomCreateButton = createButton;
  const roomJoinButton = joinButton;
  const roomStageSelect = stageSelect;
  const roomKnowledgeTitleElement = roomKnowledgeTitle;
  const roomKnowledgeBodyElement = roomKnowledgeBody;
  const roomCopyButton = copyButton;
  const roomRefreshButton = refreshButton;
  const roomReadyButton = readyButton;
  const roomLeaveButton = leaveButton;
  const roomPlayerSlots = playerSlots;
  const roomListElement = roomList;
  const roomSearchInput = roomSearch;
  const roomStartButton = multiplayerStartButton;
  const contributionConsent = document.querySelector<HTMLInputElement>("#discussion-contribution-consent");
  const contributionStatus = document.querySelector<HTMLElement>("#discussion-contribution-status");
  const localDirectory = createLocalRoomDirectory();
  let directory: RoomDirectory = localDirectory;
  let roomDirectoryReady: Promise<RoomDirectory> | null = null;
  let roomConnectionNotice: string | null = null;
  let roomOperationPending = false;
  let roomRecoveryPending = false;
  let unavailableRoomId: string | null = null;
  const initialRoomId = readRoomCodeFromUrl();
  if (initialRoomId) {
    roomCodeInput.value = initialRoomId;
    setShellMode("multiplayer-prep");
    localDirectory.rememberRoom({
      roomId: initialRoomId,
      label: getRoomDisplayLabel("guest", initialRoomId),
      createdAt: Date.now(),
      lastJoinedAt: Date.now(),
      source: "invite"
    });
  }

  roomCreateButton.addEventListener("click", () => {
    setRoomCodeError(null);
    void enterRoom("host", createRoomCode());
  });
  roomJoinButton.addEventListener("click", () => {
    void enterRoom("guest", roomCodeInput.value);
  });
  roomCodeInput.addEventListener("input", () => {
    setRoomCodeError(null);
    roomConnectionNotice = null;
    unavailableRoomId = null;
    renderRoomLobby();
  });
  roomCodeInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void enterRoom("guest", roomCodeInput.value);
    }
  });
  roomReadyButton.addEventListener("click", () => {
    window.__orbitalFoundry?.toggleCoopReady();
    renderRoomLobby();
  });
  roomStartButton.addEventListener("click", () => {
    if (roomOperationPending || !window.__orbitalFoundry) {
      return;
    }
    roomOperationPending = true;
    roomConnectionNotice = copy.room.starting;
    renderRoomLobby();
    void window.__orbitalFoundry.startCoopRun().catch((error) => {
      const message = error instanceof Error ? error.message : copy.room.startFailed;
      roomOperationPending = false;
      roomConnectionNotice = `${copy.room.startFailed}: ${message}`;
      renderRoomLobby();
    });
  });
  roomStageSelect.addEventListener("change", () => {
    window.__orbitalFoundry?.setCoopStage(roomStageSelect.value);
    syncActiveHostRoomRecord();
    renderRoomLobby();
  });
  roomLeaveButton.addEventListener("click", () => {
    const roomId = window.__orbitalFoundry?.getSnapshot().coop?.roomId ?? null;
    void Promise.allSettled([
      window.__orbitalFoundry?.leaveCoopRoom() ?? Promise.resolve(),
      leaveGameServerRoom(roomId)
    ]).finally(() => {
      rememberActiveCoopRoom(null);
      updateBrowserRoomParam(null);
      renderRoomLobby();
    });
  });
  roomSoloButton.addEventListener("click", () => {
    void window.__orbitalFoundry?.leaveCoopRoom().finally(() => {
      rememberActiveCoopRoom(null);
      updateBrowserRoomParam(null);
      renderRoomLobby();
      setShellMode("solo-prep");
    });
  });
  roomCopyButton.addEventListener("click", () => {
    void copyCurrentInvite();
  });
  roomRefreshButton.addEventListener("click", () => {
    void refreshRooms();
  });
  roomSearchInput.addEventListener("input", renderRoomLobby);
  roomListElement.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-room-id]");
    if (!button) {
      return;
    }
    roomCodeInput.value = button.dataset.roomId ?? "";
    setRoomCodeError(null);
    unavailableRoomId = null;
    void enterRoom("guest", roomCodeInput.value);
  });
  window.addEventListener("orbital-foundry:coop-state-change", renderRoomLobby);
  window.addEventListener("orbital-foundry:coop-run-start", () => {
    roomOperationPending = false;
    roomConnectionNotice = null;
    setShellMode("game");
    renderRoomLobby();
  });
  window.addEventListener("orbital-foundry:coop-transport-failed", (event) => {
    const reason = (event as CustomEvent<{ reason?: string }>).detail?.reason ?? "realtime-disconnected";
    setShellMode("multiplayer-prep");
    roomConnectionNotice = `${copy.room.serviceFailed}: ${reason}`;
    renderRoomLobby();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      return;
    }
    const roomId = readRoomCodeFromUrl();
    const role = window.__orbitalFoundry?.getSnapshot().coop?.role ?? "solo";
    if (roomId && role === "solo" && readActiveCoopRoom() === roomId) {
      void recoverRoomConnection(roomId, readActiveCoopRole());
    }
  });

  window.setInterval(renderRoomLobby, 900);
  renderRoomLobby();
  void ensureRoomDirectoryReady().then(renderRoomLobby).catch(() => renderRoomLobby());
  if (initialRoomId && readActiveCoopRoom() === initialRoomId) {
    void recoverRoomConnection(initialRoomId, readActiveCoopRole());
  }

  function ensureRoomDirectoryReady() {
    if (!roomDirectoryReady) {
      roomDirectoryReady = configureRoomDirectory(localDirectory).then((nextDirectory) => {
        directory = nextDirectory;
        renderRoomLobby();
        return directory;
      });
    }
    return roomDirectoryReady;
  }

  async function enterRoom(role: "host" | "guest", rawRoomId: string) {
    const roomId = normalizeRoomCodeInput(rawRoomId);
    if (!roomId || !window.__orbitalFoundry) {
      roomStatus.value = !roomId ? copy.room.invalid : copy.room.bridgeLoading;
      if (!roomId) {
        setRoomCodeError(copy.room.codeInvalidDetail);
      }
      return false;
    }

    setRoomCodeError(null);
    setRoomButtonsDisabled(true);
    roomConnectionNotice = null;
    unavailableRoomId = null;
    roomStatus.value = copy.room.connecting;
    try {
      await getBrowserWallet();
      await window.__orbitalFoundry.connectAlchemeWallet();
      await ensureRoomDirectoryReady();
      await registerGameServerRoom({
        role,
        roomId,
        stageId: roomStageSelect.value || "restore-ring",
        label: getRoomDisplayLabel(role, roomId)
      });
      window.__orbitalFoundry.setExternalRoomId(roomId);
      updateBrowserRoomParam(roomId);
      const roomRecord = directory.rememberRoom({
        roomId,
        label: getRoomDisplayLabel(role, roomId),
        createdAt: Date.now(),
        lastJoinedAt: Date.now(),
        source: role === "guest" ? "invite" : "local",
        playerCount: role === "host" && isAlchemeMode() ? 1 : undefined
      });
      roomCodeInput.value = roomId;
      if (role === "host") {
        await window.__orbitalFoundry.hostCoopRoom();
        await softlyAnnounceRoom(roomRecord);
      } else {
        await window.__orbitalFoundry.joinCoopRoom();
      }
      await directory.refreshRemoteRooms();
      roomConnectionNotice = null;
      unavailableRoomId = null;
      rememberActiveCoopRoom(roomId, role);
      return true;
    } catch (error) {
      const candidate = error as { code?: unknown; message?: unknown } | null;
      if (role === "guest" && candidate?.code === "room_not_found") {
        directory.forgetRoom(roomId);
        if (readActiveCoopRoom() === roomId) {
          rememberActiveCoopRoom(null);
        }
        roomConnectionNotice = copy.room.inviteUnavailable;
        unavailableRoomId = roomId;
      } else {
        const message = typeof candidate?.message === "string" ? candidate.message : copy.room.serviceFailed;
        roomConnectionNotice = `${copy.room.serviceFailed}: ${message}`;
      }
      return false;
    } finally {
      setRoomButtonsDisabled(false);
      renderRoomLobby();
    }
  }

  async function recoverRoomConnection(roomId: string, role: "host" | "guest") {
    const currentRole = window.__orbitalFoundry?.getSnapshot().coop?.role;
    if (roomRecoveryPending || !roomId || (currentRole && currentRole !== "solo")) {
      return;
    }

    roomRecoveryPending = true;
    roomConnectionNotice = copy.room.reconnecting;
    renderRoomLobby();
    try {
      for (let attempt = 0; attempt < 20 && !window.__orbitalFoundry; attempt += 1) {
        await delay(250);
      }
      if (!window.__orbitalFoundry || readRoomCodeFromUrl() !== roomId) {
        return;
      }
      const restored = await enterRoom(role, roomId);
      if (restored) {
        roomConnectionNotice = copy.room.restored;
      }
    } finally {
      roomRecoveryPending = false;
      renderRoomLobby();
    }
  }

  async function copyCurrentInvite() {
    const roomId = normalizeRoomCodeInput(roomCodeInput.value) ?? window.__orbitalFoundry?.getSnapshot().coop?.roomId ?? null;
    if (!roomId) {
      roomStatus.value = copy.room.invalid;
      setRoomCodeError(copy.room.codeInvalidDetail);
      return;
    }

    setRoomCodeError(null);
    const invite = createInviteUrl({
      baseUrl: window.location.href,
      roomId,
      apiBaseUrl: getSearchParam("alchemeApi"),
      externalAppId: getSearchParam("alchemeApp"),
      roomType: getSearchParam("alchemeRoomType")
    });
    try {
      await navigator.clipboard.writeText(invite);
      roomStatus.value = copy.room.copied;
    } catch {
      roomStatus.value = `${copy.room.copyFailed}: ${invite}`;
    }
  }

  async function refreshRooms() {
    roomRefreshButton.disabled = true;
    try {
      await ensureRoomDirectoryReady();
      const refreshed = await directory.refreshRemoteRooms();
      const activeRoomId = normalizeRoomCodeInput(roomCodeInput.value);
      if (activeRoomId && refreshed.rooms.some((room) => (
        room.roomId === activeRoomId && typeof room.playerCount === "number"
      ))) {
        unavailableRoomId = null;
        roomConnectionNotice = null;
      }
    } finally {
      roomRefreshButton.disabled = false;
      renderRoomLobby();
    }
  }

  function renderRoomLobby() {
    syncLocaleFromGame();
    const snapshot = window.__orbitalFoundry?.getSnapshot() ?? {};
    const coop = snapshot.coop ?? null;
    const voice = snapshot.voice ?? null;
    const sync = snapshot.sync ?? null;
    const roomDirectorySnapshot = directory.listRooms();
    const activeRoomId = coop?.roomId ?? normalizeRoomCodeInput(roomCodeInput.value);
    const inRoom = Boolean(coop && coop.role !== "solo" && coop.roomId);
    const targetRoom = activeRoomId
      ? roomDirectorySnapshot.rooms.find((room) => room.roomId === activeRoomId)
      : null;
    const targetUnavailable = Boolean(
      !inRoom &&
      activeRoomId &&
      (unavailableRoomId === activeRoomId || (
        roomDirectorySnapshot.remoteListStatus === "available" &&
        targetRoom?.source === "invite" &&
        typeof targetRoom.playerCount !== "number"
      ))
    );
    const modeLabel = getSyncModeLabel(sync);
    const roomCapacity = coop?.capacity ?? 3;
    const playerCount = coop?.players.length ?? 0;

    const roomProgress = inRoom
      ? playerCount < 2
        ? copy.room.waitingForPlayers
        : coop?.launchReady
          ? coop.role === "host" ? copy.room.enterRunPrompt : copy.room.waitingForHost
          : copy.room.readyPrompt
      : null;
    roomStatus.value = roomConnectionNotice ?? (inRoom
      ? `${modeLabel} • ${coop?.roomId} • ${playerCount}/${roomCapacity} • ${roomProgress}`
      : targetUnavailable
        ? copy.room.inviteUnavailable
        : activeRoomId
          ? `${copy.room.inviteReady} • ${activeRoomId}`
          : `${modeLabel} • ${roomDirectorySnapshot.remoteListStatus === "available" ? copy.room.open : copy.room.remoteUnavailable}`);
    roomDirectoryStatus.textContent = roomDirectorySnapshot.remoteListStatus === "available" ? "" : copy.room.remoteUnavailable;
    roomCopyButton.disabled = !activeRoomId;
    roomCreateButton.disabled = roomOperationPending || inRoom;
    roomJoinButton.disabled = roomOperationPending || inRoom || !activeRoomId || targetUnavailable;
    roomJoinButton.classList.toggle("is-primary", !roomJoinButton.disabled && !inRoom);
    roomReadyButton.disabled = !inRoom;
    roomLeaveButton.disabled = !inRoom;
    if (contributionConsent) {
      contributionConsent.disabled = inRoom;
    }
    if (contributionStatus) {
      contributionStatus.textContent = inRoom
        ? contributionConsent?.checked ? copy.chat.contributionLockedOn : copy.chat.contributionLockedOff
        : copy.chat.contributionHint;
    }
    roomStartButton.hidden = !coop?.launchReady || coop.role !== "host";
    roomStartButton.disabled = roomOperationPending || !coop?.launchReady || coop.role !== "host";
    roomStageSelect.innerHTML = getCoopEnabledStages()
      .map((stage) => `<option value="${stage.id}">${stage.label}</option>`)
      .join("");
    roomStageSelect.value = coop?.selectedStageId ?? "restore-ring";
    roomStageSelect.disabled = !inRoom || coop?.role !== "host" || coop.localReady;
    syncPickerButton(roomStageSelect);
    syncStageKnowledgeRecord(roomStageSelect.value, roomKnowledgeTitleElement, roomKnowledgeBodyElement);

    roomPlayerSlots.innerHTML = renderPlayerSlots(coop, voice);
    roomListElement.innerHTML = renderRoomList();
    if (roomCodeFieldElement.classList.contains("is-invalid")) {
      roomCodeErrorElement.textContent = copy.room.codeInvalidDetail;
    }
  }

  function getSyncModeLabel(sync: SyncSummary) {
    if (sync?.mode === "websocket" && sync.status === "connected") {
      return copy.room.syncedWebSocket;
    }

    if (sync?.mode === "broadcast" && sync.status === "connected") {
      return copy.room.syncedBroadcast;
    }

    if (sync?.mode === "livekit" && sync.status === "connected" && sync.dataChannelStatus === "available") {
      return copy.room.syncedLiveKit;
    }

    if (sync?.mode === "relay" && sync.status === "connected") {
      return copy.room.syncedRelay;
    }

    if (sync?.mode === "livekit") {
      return copy.room.liveKitUnavailable;
    }

    if (sync?.mode === "shell") {
      return copy.room.shellOnly;
    }

    return isAlchemeMode() ? copy.room.alchemeMode : copy.room.localMode;
  }

  function renderPlayerSlots(coop: CoopSummary, voice: VoiceSummary) {
    const capacity = coop?.capacity ?? 3;
    const players = coop?.players ?? [];
    const remoteSpeaking = voice?.speakers?.length ? ` • ${escapeHtml(voice.speakers.join(", "))}` : "";

    return Array.from({ length: capacity }, (_, index) => {
      const slotIndex = index as CoopPlayerSummary["slotIndex"];
      const player = players.find((entry) => entry.slotIndex === slotIndex);
      const roleLabel = index === 0 ? copy.room.host : `${copy.room.guest} ${index}`;
      const connectionLabel = player?.isLocal
        ? copy.room.local
        : player?.connectionStatus === "reconnecting"
          ? copy.room.reconnecting
          : player?.connectionStatus === "offline"
            ? copy.room.offline
            : player?.connected
              ? copy.room.connected
              : copy.room.open;
      const status = player
        ? [
            connectionLabel,
            player.ready ? copy.room.ready : null,
            !player.isLocal && player.connected && remoteSpeaking ? remoteSpeaking.trim() : null
          ]
            .filter(Boolean)
            .join(" • ")
        : copy.room.open;

      return `
        <article class="room-player-slot ${player?.isLocal ? "is-local" : ""}">
          <span>${escapeHtml(roleLabel)}</span>
          <strong>${escapeHtml(player?.displayName ?? copy.room.emptySlot)}</strong>
          <small>${escapeHtml(status)}</small>
        </article>
      `;
    }).join("");
  }

  function renderRoomList() {
    const allRooms = directory.listRooms().rooms;
    const searchTerm = normalizeSearchTerm(roomSearchInput.value);
    const rooms = searchTerm ? allRooms.filter((room) => roomMatchesSearch(room, searchTerm)) : allRooms;
    if (rooms.length === 0) {
      return `<p class="room-list-empty">${searchTerm ? copy.room.noRoomMatches : copy.room.noRooms}</p>`;
    }
    return rooms
      .map(
        (room) => {
          const playerRange = typeof room.playerCount === "number"
            ? `${room.playerCount}/${room.playerLimit} ${copy.room.playersLabel}`
            : copy.room.playersUnknown;
          const sourceLabel = getRoomSourceLabel(room);
          return `
          <button type="button" class="room-list-item" data-room-id="${escapeHtml(room.roomId)}">
            <span class="room-list-title">${escapeHtml(room.label)}</span>
            <small class="room-list-meta">${escapeHtml(playerRange)} • ${escapeHtml(sourceLabel)}</small>
            <small class="room-list-code">${escapeHtml(copy.room.roomCodeLabel)} ${escapeHtml(room.roomId)}</small>
            <strong>${escapeHtml(copy.room.joinRoom)}</strong>
          </button>
        `;
        }
      )
      .join("");
  }

  function syncActiveHostRoomRecord() {
    const coop = window.__orbitalFoundry?.getSnapshot().coop;
    if (!coop?.roomId || coop.role !== "host") {
      return;
    }

    const roomRecord = directory.rememberRoom({
      roomId: coop.roomId,
      label: getRoomDisplayLabel("host", coop.roomId),
      createdAt: Date.now(),
      lastJoinedAt: Date.now(),
      source: "local",
      playerCount: coop.players.length
    });
    void registerGameServerRoom({
      role: "host",
      roomId: coop.roomId,
      stageId: roomStageSelect.value || "restore-ring",
      label: roomRecord.label
    }).catch(() => undefined);
    void softlyAnnounceRoom(roomRecord);
  }

  function getRoomDisplayLabel(role: "host" | "guest", roomId: string) {
    const existingRoom = directory.listRooms().rooms.find((room) => room.roomId === roomId);
    if (role === "guest" && existingRoom?.label) {
      return existingRoom.label;
    }

    const hostName = role === "host" ? copy.room.hostCallsign : copy.room.joinRoom;
    return `${hostName} · ${getSelectedRoomStageLabel()}`;
  }

  function getSelectedRoomStageLabel() {
    const selectedStage = getCoopEnabledStages().find((stage) => stage.id === roomStageSelect.value) ?? getCoopEnabledStages()[0];
    return selectedStage?.label ?? roomStageSelect.selectedOptions[0]?.textContent?.trim() ?? copy.room.stage;
  }

  function getRoomSourceLabel(room: GameRoomRecord) {
    if (room.source === "remote") {
      return copy.room.sourceRemote;
    }
    if (room.source === "invite") {
      return copy.room.sourceInvite;
    }
    return copy.room.sourceLocal;
  }

  function roomMatchesSearch(room: GameRoomRecord, searchTerm: string) {
    const haystack = normalizeSearchTerm([
      room.label,
      room.roomId,
      getRoomSourceLabel(room),
      typeof room.playerCount === "number" ? `${room.playerCount}/${room.playerLimit}` : copy.room.playersUnknown
    ].join(" "));
    return haystack.includes(searchTerm);
  }

  function normalizeSearchTerm(value: string) {
    return value.trim().toLowerCase();
  }

  async function softlyAnnounceRoom(roomRecord: GameRoomRecord) {
    if (!directory.announceRoom) {
      return;
    }

    const announce = directory.announceRoom(roomRecord)
      .catch(() => undefined)
      .finally(renderRoomLobby);
    await Promise.race([announce, delay(1800)]);
  }

  function delay(ms: number) {
    return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  }

  function updateBrowserRoomParam(roomId: string | null) {
    const url = new URL(window.location.href);
    if (roomId) {
      url.searchParams.set("alchemeRoomId", roomId);
    } else {
      url.searchParams.delete("alchemeRoomId");
    }
    window.history.replaceState({}, "", url);
  }

  function readActiveCoopRoom() {
    try {
      return window.sessionStorage.getItem(ACTIVE_COOP_ROOM_SESSION_KEY);
    } catch {
      return null;
    }
  }

  function readActiveCoopRole(): "host" | "guest" {
    try {
      return window.sessionStorage.getItem(ACTIVE_COOP_ROLE_SESSION_KEY) === "host" ? "host" : "guest";
    } catch {
      return "guest";
    }
  }

  function rememberActiveCoopRoom(roomId: string | null, role?: "host" | "guest") {
    try {
      if (roomId) {
        window.sessionStorage.setItem(ACTIVE_COOP_ROOM_SESSION_KEY, roomId);
        window.sessionStorage.setItem(ACTIVE_COOP_ROLE_SESSION_KEY, role === "host" ? "host" : "guest");
      } else {
        window.sessionStorage.removeItem(ACTIVE_COOP_ROOM_SESSION_KEY);
        window.sessionStorage.removeItem(ACTIVE_COOP_ROLE_SESSION_KEY);
      }
    } catch {
      // Session storage may be unavailable; the server remains the membership authority.
    }
  }

  function setRoomButtonsDisabled(disabled: boolean) {
    roomOperationPending = disabled;
    roomCreateButton.disabled = disabled;
    roomJoinButton.disabled = disabled;
    roomSoloButton.disabled = disabled;
  }

  function setRoomCodeError(message: string | null) {
    roomCodeFieldElement.classList.toggle("is-invalid", Boolean(message));
    roomCodeInput.setAttribute("aria-invalid", message ? "true" : "false");
    roomCodeErrorElement.textContent = message ?? "";
  }
}

function setupMobilePickerSheet() {
  const sheet = document.querySelector<HTMLElement>("#mobile-picker-sheet");
  const title = document.querySelector<HTMLElement>("#mobile-picker-title");
  const optionsContainer = document.querySelector<HTMLElement>("#mobile-picker-options");
  const closeButton = document.querySelector<HTMLButtonElement>("#mobile-picker-close-button");

  if (!sheet || !title || !optionsContainer || !closeButton) {
    return;
  }

  const pickerSheet = sheet;
  const pickerTitle = title;
  const pickerOptions = optionsContainer;

  document.querySelectorAll<HTMLButtonElement>("[data-picker-target]").forEach((trigger) => {
    const selectId = trigger.dataset.pickerTarget;
    const select = selectId ? document.querySelector<HTMLSelectElement>(`#${CSS.escape(selectId)}`) : null;
    if (!select) {
      return;
    }

    syncPickerButton(select);
    trigger.addEventListener("click", () => {
      openPickerSheet(select, trigger);
    });
  });

  closeButton.addEventListener("click", closePickerSheet);
  pickerSheet.addEventListener("click", (event) => {
    if (event.target === pickerSheet) {
      closePickerSheet();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !pickerSheet.hidden) {
      closePickerSheet();
    }
  });

  function openPickerSheet(select: HTMLSelectElement, trigger: HTMLButtonElement) {
    const labelId = trigger.getAttribute("aria-labelledby")?.split(/\s+/)[0];
    const label = labelId ? document.getElementById(labelId)?.textContent?.trim() : null;
    pickerTitle.textContent = label || "Select";
    pickerOptions.innerHTML = Array.from(select.options)
      .map((option) => {
        const isSelected = option.value === select.value;
        return `
          <button class="mobile-picker-option ${isSelected ? "is-selected" : ""}" type="button" data-picker-value="${escapeHtml(option.value)}" aria-pressed="${isSelected}">
            <span>${escapeHtml(option.textContent ?? option.value)}</span>
            <small>${isSelected ? copy.home.selected : ""}</small>
          </button>
        `;
      })
      .join("");
    pickerSheet.hidden = false;
    document.body.dataset.pickerOpen = "true";

    pickerOptions.querySelectorAll<HTMLButtonElement>("[data-picker-value]").forEach((optionButton) => {
      optionButton.addEventListener("click", () => {
        select.value = optionButton.dataset.pickerValue ?? select.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        syncPickerButton(select);
        closePickerSheet();
      });
    });
  }

  function closePickerSheet() {
    pickerSheet.hidden = true;
    delete document.body.dataset.pickerOpen;
  }
}

function syncPickerButton(select: HTMLSelectElement) {
  const trigger = document.querySelector<HTMLButtonElement>(`[data-picker-target="${CSS.escape(select.id)}"]`);
  const value = trigger?.querySelector<HTMLElement>("strong");
  if (!trigger || !value) {
    return;
  }

  const selectedOption = select.selectedOptions[0] ?? select.options[0];
  value.textContent = selectedOption?.textContent?.trim() ?? "";
  trigger.disabled = select.disabled;
  trigger.classList.toggle("is-disabled", select.disabled);
}

async function configureRoomDirectory(localDirectory: RoomDirectory): Promise<RoomDirectory> {
  const runtime = await browserRuntimeReady;
  if (runtime?.alcheme.enabled) {
    const directory = createServerRoomDirectory({ localDirectory });
    await directory.refreshRemoteRooms();
    return directory;
  }
  const config = readAlchemeVoiceConfigFromBrowser();
  if (!config) {
    return localDirectory;
  }

  try {
    const wallet = await getBrowserWallet();
    const appRoomClaim = config.appRoomClaimEndpoint
      ? createBrowserAlchemeRoomClaimProvider(config.appRoomClaimEndpoint, (await getBrowserPlayerSessionClient()).authorizedFetch)
      : undefined;
    return createAlchemeRoomDirectory({
      apiBaseUrl: config.apiBaseUrl,
      externalAppId: config.externalAppId,
      roomType: config.roomType,
      parentCircleId: config.parentCircleId,
      appRoomClaim,
      wallet,
      localDirectory
    });
  } catch {
    return localDirectory;
  }
}

async function loadBrowserRuntimeConfig(): Promise<BrowserRuntimeConfig | null> {
  try {
    const response = await fetch("/api/config", { headers: { Accept: "application/json" } });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
      return null;
    }
    const body = await response.json() as Partial<BrowserRuntimeConfig>;
    const alcheme = body.alcheme;
    if (
      !alcheme?.enabled ||
      typeof alcheme.externalAppId !== "string" ||
      typeof alcheme.roomType !== "string" ||
      !Number.isSafeInteger(alcheme.primaryCircleId) ||
      alcheme.primaryCircleId <= 0 ||
      typeof alcheme.publicApiBaseUrl !== "string" ||
      typeof alcheme.appRoomClaimEndpoint !== "string"
    ) {
      return null;
    }
    browserRuntimeConfig = body as BrowserRuntimeConfig;
    setLocalStorageValue("last-ignition.alchemeApiBaseUrl", alcheme.publicApiBaseUrl);
    setLocalStorageValue("last-ignition.alchemeExternalAppId", alcheme.externalAppId);
    setLocalStorageValue("last-ignition.alchemeRoomType", alcheme.roomType);
    setLocalStorageValue("last-ignition.alchemeParentCircleId", String(alcheme.primaryCircleId));
    setLocalStorageValue("last-ignition.alchemeRoomClaimEndpoint", alcheme.appRoomClaimEndpoint);
    if (!getSearchParam("coopTransport")) {
      setLocalStorageValue("last-ignition.coopTransport", "websocket");
    }
    return browserRuntimeConfig;
  } catch {
    return null;
  }
}

function getBrowserWallet() {
  browserWalletPromise ??= getBrowserAlchemeWallet();
  return browserWalletPromise;
}

async function getBrowserPlayerSessionClient() {
  const runtime = await browserRuntimeReady;
  if (!runtime?.alcheme.enabled) {
    throw Object.assign(new Error("Alcheme game service is not configured."), { code: "game_service_unavailable" });
  }
  browserPlayerSessionPromise ??= getBrowserWallet().then((wallet) => createBrowserPlayerSessionClient({ wallet }));
  return await browserPlayerSessionPromise;
}

async function getBrowserCommunityClient() {
  browserCommunityClientPromise ??= browserRuntimeReady.then((runtime) => {
    if (!runtime?.alcheme.enabled) {
      throw Object.assign(new Error("Alcheme game service is not configured."), { code: "game_service_unavailable" });
    }
    return createBrowserCommunityClient({
      publicFetch: fetch,
      authorizedFetch: async (input, init) => {
        const session = await getBrowserPlayerSessionClient();
        return await session.authorizedFetch(input, init);
      }
    });
  });
  return await browserCommunityClientPromise;
}

async function registerGameServerRoom(input: {
  role: "host" | "guest";
  roomId: string;
  stageId: string;
  label: string;
}) {
  const runtime = await browserRuntimeReady;
  if (!runtime?.alcheme.enabled) {
    return null;
  }
  const session = await getBrowserPlayerSessionClient();
  const response = await session.authorizedFetch(
    input.role === "host" ? "/api/rooms/create" : "/api/rooms/join",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input.role === "host"
        ? {
            roomId: input.roomId,
            stageId: input.stageId,
            label: input.label,
            hostDisplayName: copy.room.hostCallsign
          }
        : {
            roomId: input.roomId,
            displayName: copy.room.guest
          })
    }
  );
  return await readGameApiResponse(response);
}

async function leaveGameServerRoom(roomId: string | null) {
  const runtime = await browserRuntimeReady;
  if (!runtime?.alcheme.enabled || !roomId) {
    return;
  }
  const session = await getBrowserPlayerSessionClient();
  const response = await session.authorizedFetch("/api/rooms/leave", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId })
  });
  await readGameApiResponse(response);
}

async function readGameApiResponse(response: Response) {
  const body = await response.json().catch(() => null) as { error?: unknown; message?: unknown } | null;
  if (!response.ok) {
    const code = typeof body?.error === "string" ? body.error : "game_api_request_failed";
    const message = typeof body?.message === "string" ? body.message : code;
    throw Object.assign(new Error(message), { code, status: response.status });
  }
  return body;
}

function setupCommunityScreen() {
  const backButton = document.querySelector<HTMLButtonElement>("#community-back-button");
  const refreshButton = document.querySelector<HTMLButtonElement>("#community-refresh-button");
  const form = document.querySelector<HTMLFormElement>("#community-compose-form");
  const input = document.querySelector<HTMLTextAreaElement>("#community-compose-input");
  const submitButton = document.querySelector<HTMLButtonElement>("#community-submit-button");
  const composeStatus = document.querySelector<HTMLOutputElement>("#community-compose-status");
  if (!backButton || !refreshButton || !form || !input || !submitButton || !composeStatus) {
    return;
  }

  backButton.addEventListener("click", () => setShellMode("start"));
  refreshButton.addEventListener("click", () => void refreshAcceptedCommunityKnowledge().catch(() => undefined));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || submitButton.disabled) return;
    submitButton.disabled = true;
    composeStatus.value = copy.community.submitting;
    void getBrowserCommunityClient()
      .then((client) => client.submitPost({
        text,
        clientPostId: globalThis.crypto.randomUUID()
      }))
      .then(() => {
        input.value = "";
        composeStatus.value = copy.community.submitted;
      })
      .catch((error) => {
        composeStatus.value = `${copy.community.unavailable} (${getErrorCode(error)})`;
      })
      .finally(() => {
        submitButton.disabled = false;
      });
  });
  renderCommunityKnowledge();
}

async function refreshAcceptedCommunityKnowledge() {
  if (communityRefreshPromise) {
    return await communityRefreshPromise;
  }
  const status = document.querySelector<HTMLOutputElement>("#community-status");
  const refreshButton = document.querySelector<HTMLButtonElement>("#community-refresh-button");
  if (status) status.value = copy.community.loading;
  if (refreshButton) refreshButton.disabled = true;
  communityRefreshPromise = getBrowserCommunityClient()
    .then((client) => client.fetchAcceptedKnowledge())
    .then((context) => {
      acceptedCommunityContext = context;
      acceptedCommunityKnowledge = context.items;
      renderCommunityKnowledge();
      syncSoloStageKnowledgeRecord();
      syncRoomStageKnowledgeRecord();
      return context;
    })
    .catch((error) => {
      if (status) status.value = `${copy.community.unavailable} (${getErrorCode(error)})`;
      throw error;
    })
    .finally(() => {
      communityRefreshPromise = null;
      if (refreshButton) refreshButton.disabled = false;
    });
  return await communityRefreshPromise;
}

function renderCommunityKnowledge() {
  const list = document.querySelector<HTMLElement>("#community-list");
  const status = document.querySelector<HTMLOutputElement>("#community-status");
  const circleLabel = document.querySelector<HTMLElement>("#community-circle-label");
  if (!list || !status || !circleLabel) return;

  const circleId = acceptedCommunityContext?.circleId ?? browserRuntimeConfig?.alcheme.primaryCircleId;
  circleLabel.textContent = circleId ? `Circle #${circleId}` : "Alcheme";
  if (acceptedCommunityKnowledge.length === 0) {
    list.innerHTML = `<p class="community-empty">${escapeHtml(copy.community.empty)}</p>`;
    if (acceptedCommunityContext) status.value = copy.community.empty;
    return;
  }
  status.value = `${acceptedCommunityKnowledge.length} ${copy.community.accepted}`;
  list.innerHTML = acceptedCommunityKnowledge.map((item) => `
    <article class="community-item">
      <div class="community-item-head">
        <strong>${escapeHtml(item.title)}</strong>
        <span>${escapeHtml(copy.community.acceptedBadge)}</span>
      </div>
      <p>${escapeHtml(item.summary)}</p>
      <time datetime="${escapeHtml(item.updatedAt)}">${escapeHtml(formatCommunityDate(item.updatedAt))}</time>
    </article>
  `).join("");
}

function setupRunExperienceAction() {
  const container = document.querySelector<HTMLElement>("#run-community-action");
  const submitButton = document.querySelector<HTMLButtonElement>("#run-community-submit-button");
  const dismissButton = document.querySelector<HTMLButtonElement>("#run-community-dismiss-button");
  const status = document.querySelector<HTMLOutputElement>("#run-community-status");
  if (!container || !submitButton || !dismissButton || !status) return;

  window.addEventListener("orbital-foundry:run-summary", (event) => {
    latestRunExperience = (event as CustomEvent<RunExperienceDetail>).detail;
    void browserRuntimeReady.then((runtime) => {
      if (!runtime?.alcheme.enabled || !latestRunExperience) return;
      const title = document.querySelector<HTMLElement>("#run-community-title");
      const lesson = document.querySelector<HTMLElement>("#run-community-lesson");
      if (title) title.textContent = activeLocale === "zh" ? latestRunExperience.titleZh : latestRunExperience.title;
      if (lesson) lesson.textContent = activeLocale === "zh" ? latestRunExperience.lessonZh : latestRunExperience.lesson;
      status.value = "";
      submitButton.textContent = copy.community.runAction;
      submitButton.disabled = false;
      container.hidden = false;
      document.body.dataset.runSummaryAction = "true";
    });
  });
  window.addEventListener("orbital-foundry:run-start", hideRunExperienceAction);
  dismissButton.addEventListener("click", hideRunExperienceAction);
  submitButton.addEventListener("click", () => {
    if (!latestRunExperience || submitButton.disabled) return;
    submitButton.disabled = true;
    status.value = copy.community.submitting;
    void getBrowserCommunityClient()
      .then((client) => client.submitRunExperience(latestRunExperience!))
      .then(() => {
        status.value = copy.community.runSubmitted;
        submitButton.textContent = copy.community.submitted;
        void refreshAcceptedCommunityKnowledge().catch(() => undefined);
      })
      .catch((error) => {
        status.value = `${copy.community.unavailable} (${getErrorCode(error)})`;
        submitButton.disabled = false;
      });
  });
}

function hideRunExperienceAction() {
  const container = document.querySelector<HTMLElement>("#run-community-action");
  if (container) container.hidden = true;
  delete document.body.dataset.runSummaryAction;
  latestRunExperience = null;
}

function formatCommunityDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : new Intl.DateTimeFormat(activeLocale === "zh" ? "zh-CN" : "en", {
    month: "short",
    day: "numeric"
  }).format(date);
}

function getErrorCode(error: unknown) {
  const code = (error as { code?: unknown })?.code;
  return typeof code === "string" ? code : "request_failed";
}

function setupMobileControls() {
  const moveZone = document.querySelector<HTMLElement>("#mobile-move-zone");
  const moveStick = document.querySelector<HTMLElement>("#mobile-move-stick");
  const dashButton = document.querySelector<HTMLButtonElement>("#mobile-dash-button");
  const confirmButton = document.querySelector<HTMLButtonElement>("#mobile-confirm-button");
  const muteButton = document.querySelector<HTMLButtonElement>("#mobile-mute-button");

  if (!moveZone || !moveStick || !dashButton || !confirmButton || !muteButton) {
    return;
  }

  let activePointerId: number | null = null;

  const updateMove = (event: PointerEvent) => {
    const rect = moveZone.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const radius = Math.max(1, Math.min(rect.width, rect.height) / 2);
    const rawX = (event.clientX - centerX) / radius;
    const rawY = (event.clientY - centerY) / radius;
    const length = Math.hypot(rawX, rawY);
    const x = length > 1 ? rawX / length : rawX;
    const y = length > 1 ? rawY / length : rawY;

    moveStick.style.transform = `translate(${x * 28}px, ${y * 28}px)`;
    window.__orbitalFoundry?.setVirtualMoveVector(x, y);
  };

  moveZone.addEventListener("pointerdown", (event) => {
    activePointerId = event.pointerId;
    moveZone.setPointerCapture(event.pointerId);
    updateMove(event);
  });
  moveZone.addEventListener("pointermove", (event) => {
    if (activePointerId === event.pointerId) {
      updateMove(event);
    }
  });

  const clearMove = (event: PointerEvent) => {
    if (activePointerId !== event.pointerId) {
      return;
    }
    activePointerId = null;
    moveStick.style.transform = "translate(0, 0)";
    window.__orbitalFoundry?.setVirtualMoveVector(0, 0);
  };

  moveZone.addEventListener("pointerup", clearMove);
  moveZone.addEventListener("pointercancel", clearMove);

  dashButton.addEventListener("pointerdown", () => window.__orbitalFoundry?.setVirtualDashPressed(true));
  dashButton.addEventListener("pointerup", () => window.__orbitalFoundry?.setVirtualDashPressed(false));
  dashButton.addEventListener("pointercancel", () => window.__orbitalFoundry?.setVirtualDashPressed(false));
  confirmButton.addEventListener("pointerdown", () => window.__orbitalFoundry?.setVirtualConfirmPressed(true));
  confirmButton.addEventListener("pointerup", () => window.__orbitalFoundry?.setVirtualConfirmPressed(false));
  confirmButton.addEventListener("pointercancel", () => window.__orbitalFoundry?.setVirtualConfirmPressed(false));
  muteButton.addEventListener("click", () => {
    const isMuted = window.__orbitalFoundry?.getSnapshot().settings?.muted ?? false;
    window.__orbitalFoundry?.setAudioMuted(!isMuted);
  });
}

function setupAlchemeChatPanel() {
  const form = document.querySelector<HTMLFormElement>("#alcheme-chat-form");
  const shell = document.querySelector<HTMLElement>("#mobile-game-shell");
  const multiplayerScreen = document.querySelector<HTMLElement>("#multiplayer-prep-screen");
  const input = document.querySelector<HTMLInputElement>("#alcheme-chat-input");
  const submitButton = document.querySelector<HTMLButtonElement>("#alcheme-chat-form button[type='submit']");
  const status = document.querySelector<HTMLOutputElement>("#alcheme-chat-status");
  const log = document.querySelector<HTMLDivElement>("#alcheme-chat-log");
  const openButton = document.querySelector<HTMLButtonElement>("#alcheme-chat-open-button");
  const cancelButton = document.querySelector<HTMLButtonElement>("#alcheme-chat-cancel-button");
  const closeButton = document.querySelector<HTMLButtonElement>("#alcheme-chat-close-button");
  const retryButton = document.querySelector<HTMLButtonElement>("#alcheme-chat-retry-button");
  const draft = document.querySelector<HTMLDivElement>("#alcheme-chat-draft");
  const contributors = document.querySelector<HTMLDivElement>("#alcheme-chat-draft-contributors");
  const submitSelection = document.querySelector<HTMLButtonElement>("#alcheme-chat-submit-selection");
  const sourceReceipts = document.querySelector<HTMLDivElement>("#alcheme-chat-source-receipts");
  const sourceReceiptList = document.querySelector<HTMLDivElement>("#alcheme-chat-source-receipt-list");
  const copySourceIdsButton = document.querySelector<HTMLButtonElement>("#alcheme-chat-copy-source-ids");
  const reviewButton = document.querySelector<HTMLButtonElement>("#run-chat-review-button");

  if (!form || !shell || !multiplayerScreen || !input || !submitButton || !status || !log || !openButton || !cancelButton || !closeButton || !retryButton || !draft || !contributors || !submitSelection || !sourceReceipts || !sourceReceiptList || !copySourceIdsButton || !reviewButton) {
    return;
  }

  const chatForm = form;
  const chatShell = shell;
  const chatMultiplayerScreen = multiplayerScreen;
  const chatInput = input;
  const chatSubmitButton = submitButton;
  const chatStatus = status;
  const chatLog = log;
  const chatOpenButton = openButton;
  const chatCancelButton = cancelButton;
  const chatCloseButton = closeButton;
  const chatRetryButton = retryButton;
  const chatDraft = draft;
  const chatDraftContributors = contributors;
  const chatSubmitSelection = submitSelection;
  const chatSourceReceipts = sourceReceipts;
  const chatSourceReceiptList = sourceReceiptList;
  const chatCopySourceIdsButton = copySourceIdsButton;
  const chatReviewButton = reviewButton;
  const selectedEnvelopeIds = new Set<string>();
  let latestSourceReceipts: ChatSourceReceipt[] = [];
  let chatNotice: string | null = null;
  let chatMode: "compact" | "composer" | "review" = "compact";
  let runSummaryAvailable = false;
  let chatSendPending = false;
  let sourceSubmitPending = false;

  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = chatInput.value.trim();
    const chat = window.__orbitalFoundry?.getSnapshot().chat ?? null;
    if (!text || !window.__orbitalFoundry || !chat || chat.status === "disabled" || chat.status === "connecting" || chatSendPending) {
      return;
    }

    chatNotice = null;
    chatSendPending = true;
    renderChatPanel();
    void window.__orbitalFoundry.sendAlchemeChatMessage(text).then(() => {
      const updated = window.__orbitalFoundry?.getSnapshot().chat;
      if (updated?.status === "failed") {
        throw new Error(updated.error ?? "send failed");
      }
      chatInput.value = "";
      chatMode = document.body.dataset.shellMode === "game" ? "compact" : chatMode;
    }).catch((error) => {
      chatNotice = error instanceof Error ? error.message : "send failed";
      chatMode = "composer";
    }).finally(() => {
      chatSendPending = false;
      renderChatPanel();
    });
  });

  chatOpenButton.addEventListener("click", () => {
    chatMode = "composer";
    window.__orbitalFoundry?.setVirtualMoveVector(0, 0);
    window.__orbitalFoundry?.setVirtualDashPressed(false);
    window.__orbitalFoundry?.setVirtualConfirmPressed(false);
    renderChatPanel();
    if (!chatInput.disabled) {
      chatInput.focus({ preventScroll: true });
      const end = chatInput.value.length;
      chatInput.setSelectionRange(end, end);
    }
  });
  chatCancelButton.addEventListener("click", closeChatOverlay);
  chatCloseButton.addEventListener("click", closeChatOverlay);
  chatInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeChatOverlay();
    }
    event.stopPropagation();
  });
  chatRetryButton.addEventListener("click", () => {
    if (!window.__orbitalFoundry) return;
    chatRetryButton.disabled = true;
    chatNotice = null;
    void window.__orbitalFoundry.retryAlchemeChat()
      .catch((error) => {
        chatNotice = error instanceof Error ? error.message : "text reconnect failed";
      })
      .finally(() => {
        chatRetryButton.disabled = false;
        renderChatPanel();
      });
  });
  chatReviewButton.addEventListener("click", () => {
    chatMode = "review";
    renderChatPanel();
  });
  chatCopySourceIdsButton.addEventListener("click", () => {
    const ids = latestSourceReceipts.map((receipt) => String(receipt.sourceMaterialId)).join("\n");
    if (!ids) return;
    void navigator.clipboard.writeText(ids).then(() => {
      chatNotice = copy.chat.copiedSourceIds;
      renderChatPanel();
    });
  });
  window.addEventListener("orbital-foundry:run-summary", () => {
    runSummaryAvailable = true;
    renderChatPanel();
  });
  window.addEventListener("orbital-foundry:run-start", () => {
    runSummaryAvailable = false;
    chatMode = "compact";
    selectedEnvelopeIds.clear();
    latestSourceReceipts = [];
    chatNotice = null;
    renderChatPanel();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && (chatMode === "composer" || chatMode === "review")) {
      closeChatOverlay();
    }
  });

  chatLog.addEventListener("change", (event) => {
    const checkbox = event.target as HTMLInputElement | null;
    const envelopeId = checkbox?.dataset.envelopeId;
    if (!checkbox || checkbox.type !== "checkbox" || !envelopeId) {
      return;
    }
    if (checkbox.checked) {
      selectedEnvelopeIds.add(envelopeId);
    } else {
      selectedEnvelopeIds.delete(envelopeId);
    }
    chatNotice = null;
    renderDraftPreview(window.__orbitalFoundry?.getSnapshot().chat?.messages ?? []);
  });

  chatSubmitSelection.addEventListener("click", () => {
    const envelopeIds = Array.from(selectedEnvelopeIds);
    if (!envelopeIds.length || !window.__orbitalFoundry) {
      return;
    }
    sourceSubmitPending = true;
    chatSubmitSelection.disabled = true;
    latestSourceReceipts = [];
    renderSourceReceipts();
    const visibleMessages = new Map(
      (window.__orbitalFoundry.getSnapshot().chat?.messages ?? []).map((message) => [message.envelopeId, message])
    );
    void window.__orbitalFoundry.submitAlchemeChatMessages(envelopeIds)
      .then((results) => {
        latestSourceReceipts = results.map((result) => {
          const message = visibleMessages.get(result.envelopeId);
          return {
            ...result,
            senderHandle: message?.senderHandle ?? null,
            senderPubkey: message?.senderPubkey ?? ""
          };
        });
        selectedEnvelopeIds.clear();
        chatNotice = copy.chat.submitted;
        renderChatPanel();
      })
      .catch((error) => {
        const candidate = error as {
          envelopeId?: string;
          message?: string;
          completedResults?: Array<{
            envelopeId: string;
            sourceMaterialId: number;
            circleId: number;
            lifecycleStatus: string;
          }>;
        } | null;
        latestSourceReceipts = (candidate?.completedResults ?? []).map((result) => {
          const message = visibleMessages.get(result.envelopeId);
          return {
            ...result,
            senderHandle: message?.senderHandle ?? null,
            senderPubkey: message?.senderPubkey ?? ""
          };
        });
        chatNotice = candidate?.envelopeId
          ? `${candidate.message ?? "submission failed"} (${candidate.envelopeId})`
          : candidate?.message ?? "submission failed";
        renderChatPanel();
      })
      .finally(() => {
        sourceSubmitPending = false;
        renderChatPanel();
      });
  });

  window.setInterval(() => {
    void window.__orbitalFoundry?.refreshAlchemeChat().finally(renderChatPanel);
  }, 4500);
  window.setInterval(renderChatPanel, 900);

  function renderChatPanel() {
    syncLocaleFromGame();
    const gameSnapshot = window.__orbitalFoundry?.getSnapshot();
    const chat = gameSnapshot?.chat ?? null;
    const activeRunId = gameSnapshot?.coop?.runId ?? null;
    const reviewMessages = activeRunId
      ? chat?.messages.filter((message) => message.runId === activeRunId) ?? []
      : [];
    const isDisabled = !chat || chat.status === "disabled";
    const chatUiEnabled = isChatPanelEnabled();
    const displayMode = document.body.dataset.shellMode === "multiplayer-prep" ? "lobby" : chatMode;
    const shouldPlaceInLobby = document.body.dataset.shellMode === "multiplayer-prep" && chatUiEnabled;
    const lobbyGrid = chatMultiplayerScreen.querySelector<HTMLElement>(".room-lobby-grid");
    if (shouldPlaceInLobby && lobbyGrid) {
      if (chatForm.parentElement !== lobbyGrid.parentElement || chatForm.nextElementSibling !== lobbyGrid) {
        lobbyGrid.before(chatForm);
      }
    } else if (chatForm.parentElement !== chatShell) {
      chatShell.append(chatForm);
    }
    chatForm.hidden = !chatUiEnabled;
    chatForm.dataset.chatMode = displayMode;
    if (displayMode === "composer" || displayMode === "review") {
      document.body.dataset.chatOverlay = displayMode;
    } else {
      delete document.body.dataset.chatOverlay;
    }
    const canDraft = !isDisabled;
    chatInput.disabled = !canDraft || chatSendPending;
    chatSubmitButton.disabled = isDisabled || chat.status === "connecting" || chatSendPending;
    chatOpenButton.disabled = !canDraft;
    chatOpenButton.hidden = displayMode !== "compact";
    chatCloseButton.hidden = displayMode === "compact" || displayMode === "lobby";
    chatRetryButton.hidden = !chat?.error && chat?.status !== "failed";
    chatReviewButton.hidden = !runSummaryAvailable;
    chatReviewButton.disabled = reviewMessages.length === 0;
    chatReviewButton.textContent = reviewMessages.length
      ? `${copy.chat.review} · ${reviewMessages.length}`
      : copy.chat.noReviewMessages;

    if (!chatUiEnabled) {
      return;
    }

    if (isDisabled) {
      chatStatus.value = copy.chat.notReady;
      chatLog.innerHTML = `<p class="alcheme-chat-empty">${copy.chat.disabled}</p>`;
      return;
    }

    if (chat.status === "idle") {
      chatStatus.value = copy.chat.notReady;
      chatLog.innerHTML = `<p class="alcheme-chat-empty">${copy.chat.idle}</p>`;
      return;
    }

    chatStatus.value = chatSendPending ? copy.chat.sending : chatNotice ?? (chat.error
      ? `${copy.chat.failed}: ${chat.error}`
      : `${localizeStatus(chat.status)} • ${chat.messageCount} ${copy.chat.messages}`);
    const visibleMessages = displayMode === "review"
      ? reviewMessages
      : displayMode === "compact"
        ? chat.messages.slice(-4)
        : chat.messages;
    chatLog.innerHTML =
      visibleMessages.length > 0
        ? visibleMessages
            .map(
              (message) => displayMode === "review" ? `
                <label class="alcheme-chat-message is-review ${message.isLocal ? "is-local" : ""}">
                  <input type="checkbox" data-envelope-id="${escapeHtml(message.envelopeId)}" ${selectedEnvelopeIds.has(message.envelopeId) ? "checked" : ""} aria-label="${escapeHtml(`${copy.chat.selectMessage} ${message.senderHandle ?? shortenWalletAddress(message.senderPubkey)}`)}" />
                  <span>
                    <strong>${escapeHtml(message.senderHandle ?? (message.isLocal ? "K-27" : shortenWalletAddress(message.senderPubkey)))}</strong>
                    <small>${escapeHtml(shortenWalletAddress(message.senderPubkey))}</small>
                    <span>${escapeHtml(message.text)}</span>
                  </span>
                </label>
              ` : `
                <article class="alcheme-chat-message ${message.isLocal ? "is-local" : ""}">
                  <span>
                    <strong>${escapeHtml(message.senderHandle ?? (message.isLocal ? "K-27" : shortenWalletAddress(message.senderPubkey)))}</strong>
                    <span>${escapeHtml(message.text)}</span>
                  </span>
                </article>
              `
            )
            .join("")
        : `<p class="alcheme-chat-empty">${copy.chat.empty}</p>`;
    renderDraftPreview(displayMode === "review" ? reviewMessages : []);
    renderSourceReceipts(displayMode === "review");
  }

  function renderDraftPreview(messages: Array<{ envelopeId: string; senderPubkey: string; senderHandle: string | null; text: string }>) {
    const visible = new Map(messages.map((message) => [message.envelopeId, message]));
    for (const envelopeId of selectedEnvelopeIds) {
      if (!visible.has(envelopeId)) {
        selectedEnvelopeIds.delete(envelopeId);
      }
    }
    const selected = Array.from(selectedEnvelopeIds).map((id) => visible.get(id)).filter(Boolean) as typeof messages;
    chatDraft.hidden = selected.length === 0;
    chatSubmitSelection.disabled = sourceSubmitPending || selected.length === 0;
    const grouped = new Map<string, typeof selected>();
    for (const message of selected) {
      const list = grouped.get(message.senderPubkey) ?? [];
      list.push(message);
      grouped.set(message.senderPubkey, list);
    }
    chatDraftContributors.innerHTML = Array.from(grouped.entries()).map(([wallet, items]) => `
      <section class="alcheme-chat-contributor">
        <strong>${escapeHtml(items[0]?.senderHandle ?? shortenWalletAddress(wallet))}</strong>
        <small>${escapeHtml(shortenWalletAddress(wallet))}</small>
        ${items.map((item) => `<p>${escapeHtml(item.text)}</p>`).join("")}
      </section>
    `).join("");
    chatSubmitSelection.textContent = `${copy.chat.submitCircle} · ${selected.length} ${copy.chat.selected}`;
  }

  function renderSourceReceipts(isReview = false) {
    chatSourceReceipts.hidden = !isReview || latestSourceReceipts.length === 0;
    chatSourceReceiptList.innerHTML = latestSourceReceipts.map((receipt) => `
      <article class="alcheme-chat-source-receipt">
        <strong>SourceMaterial #${receipt.sourceMaterialId}</strong>
        <span>${escapeHtml(receipt.senderHandle ?? shortenWalletAddress(receipt.senderPubkey))} · Circle ${receipt.circleId} · ${escapeHtml(receipt.lifecycleStatus)}</span>
        <small>Envelope ${escapeHtml(receipt.envelopeId)}</small>
      </article>
    `).join("");
  }

  function closeChatOverlay() {
    chatMode = "compact";
    delete document.body.dataset.chatOverlay;
    window.__orbitalFoundry?.setVirtualMoveVector(0, 0);
    renderChatPanel();
  }
}

function isChatPanelEnabled() {
  const mode = document.body.dataset.shellMode;
  const role = window.__orbitalFoundry?.getSnapshot().coop?.role;
  return role !== "solo" && (mode === "multiplayer-prep" || mode === "game");
}

function syncLocaleFromGame() {
  const nextLocale = window.__orbitalFoundry?.getSnapshot().settings?.locale;
  if (nextLocale) {
    applyDomLocale(nextLocale);
  }
}

function applyDomLocale(nextLocale: AppLocale) {
  if (nextLocale === activeLocale) {
    return;
  }

  activeLocale = nextLocale;
  copy = LANDING_COPY[activeLocale];
  document.documentElement.lang = activeLocale === "zh" ? "zh-CN" : "en";

  setText(".eyebrow", copy.eyebrow);
  setHtml(".title", copy.title);
  setText(".subtitle", copy.subtitle);
  setHtml(".signal-strip", copy.pills.map((pill) => `<span class="signal-pill">${pill}</span>`).join(""));
  setText(".launch-action", copy.launch);
  setText(".action-note", copy.note);
  setText(".rail-label", copy.railLabel);
  setText(".rail-subtitle", copy.railSubtitle);
  document.querySelector<HTMLElement>("#start-screen")?.setAttribute("aria-label", copy.home.title);
  document.querySelector<HTMLElement>("#solo-prep-screen")?.setAttribute("aria-label", copy.home.soloTitle);
  document.querySelector<HTMLElement>("#multiplayer-prep-screen")?.setAttribute("aria-label", copy.home.lobbyTitle);
  document.querySelector<HTMLElement>("#community-screen")?.setAttribute("aria-label", copy.community.title);
  setText(".frontdoor-copy .frontdoor-kicker", copy.home.kicker);
  setText(".frontdoor-title", copy.home.title);
  setText(".frontdoor-subtitle", copy.home.subtitle);
  setText("#start-solo-button", copy.home.solo);
  setText("#start-multiplayer-button", copy.home.multiplayer);
  setText("#start-community-button", copy.home.community);
  document.querySelector<HTMLElement>("#start-settings-button")?.setAttribute("aria-label", copy.home.settings);
  setText("#frontdoor-status", copy.home.status);
  setText("#solo-back-button", copy.home.back);
  setText("#solo-prep-screen .frontdoor-kicker", copy.home.kicker);
  setText("#solo-prep-screen h2", copy.home.soloTitle);
  setText("#solo-prep-screen .prep-header p", copy.home.soloSubtitle);
  setText("#solo-chassis-label", copy.home.chassis);
  setText("#solo-stage-label", copy.home.stage);
  setText("#solo-start-button", copy.home.startRun);
  const soloStageSelect = document.querySelector<HTMLSelectElement>("#solo-stage-select");
  const soloKnowledgeTitle = document.querySelector<HTMLElement>("#solo-knowledge-title");
  const soloKnowledgeBody = document.querySelector<HTMLElement>("#solo-knowledge-body");
  if (soloStageSelect && soloKnowledgeTitle && soloKnowledgeBody) {
    syncStageKnowledgeRecord(soloStageSelect.value, soloKnowledgeTitle, soloKnowledgeBody);
  }
  setText("#multiplayer-back-button", copy.home.back);
  setText("#multiplayer-prep-screen .frontdoor-kicker", copy.home.squadStatus);
  setText("#multiplayer-prep-screen h2", copy.home.lobbyTitle);
  setText("#multiplayer-prep-screen .prep-header p", copy.home.lobbySubtitle);
  setText("#multiplayer-start-button", copy.home.multiplayerStart);
  setText("#matchmaking-button", copy.home.quickMatch);
  setText("#community-back-button", copy.community.back);
  setText("#community-refresh-button", copy.community.refresh);
  setText("#community-kicker", copy.community.kicker);
  setText("#community-title", copy.community.title);
  setText("#community-subtitle", copy.community.subtitle);
  setText("#community-feed-title", copy.community.accepted);
  setText("#community-disclaimer", copy.community.disclaimer);
  setText("#community-compose-label", copy.community.composeLabel);
  setText("#community-submit-button", copy.community.publish);
  const communityInput = document.querySelector<HTMLTextAreaElement>("#community-compose-input");
  if (communityInput) communityInput.placeholder = copy.community.placeholder;
  const runSubmitButton = document.querySelector<HTMLButtonElement>("#run-community-submit-button");
  if (runSubmitButton && !runSubmitButton.disabled) runSubmitButton.textContent = copy.community.runAction;
  document.querySelector<HTMLElement>("#run-community-dismiss-button")?.setAttribute("aria-label", copy.community.dismiss);
  renderCommunityKnowledge();
  setText("#mobile-picker-close-button", copy.home.close);
  document.querySelector<HTMLElement>("#mobile-picker-close-button")?.setAttribute("aria-label", copy.home.close);
  document.querySelector<HTMLElement>(".asset-preview")?.setAttribute("aria-label", copy.artFigure);
  const artImage = document.querySelector<HTMLImageElement>(".asset-preview img");
  if (artImage) {
    artImage.alt = copy.artAlt;
  }
  setHtml(".chapter-list", copy.chapters.map(([title, body]) => `<li><strong>${title}</strong><span>${body}</span></li>`).join(""));
  setHtml(
    ".overview-grid",
    copy.stats
      .map(
        ([label, body]) => `
          <article class="card stat-panel">
            <span class="stat-label">${label}</span>
            <p class="stat-copy">${body}</p>
          </article>
        `
      )
      .join("")
  );
  document.querySelector<HTMLElement>("#game-root")?.setAttribute("aria-label", copy.gameAria);

  setText("#room-lobby .room-lobby-label", copy.room.label);
  setText(".room-lobby-head p", copy.room.subtitle);
  setText("#room-solo-button", copy.room.solo);
  setText("#room-create-button", copy.room.create);
  setText("#room-join-button", copy.room.join);
  setText("#room-copy-button", copy.room.copy);
  setText("#room-refresh-button", copy.room.refresh);
  setText("#room-ready-button", copy.room.ready);
  setText("#room-leave-button", copy.room.leave);
  setText(".room-code-field span", copy.room.codePlaceholder);
  setText("#room-code-hint", copy.room.codeHint);
  setText("#room-stage-label", copy.room.stage);
  const roomStageSelect = document.querySelector<HTMLSelectElement>("#room-stage-select");
  const roomKnowledgeTitle = document.querySelector<HTMLElement>("#room-knowledge-title");
  const roomKnowledgeBody = document.querySelector<HTMLElement>("#room-knowledge-body");
  if (roomStageSelect && roomKnowledgeTitle && roomKnowledgeBody) {
    syncStageKnowledgeRecord(roomStageSelect.value, roomKnowledgeTitle, roomKnowledgeBody);
  }
  setText(".room-directory-head span", copy.room.recent);
  setText("#room-search-field span", copy.room.searchLabel);
  setText("#room-search-hint", copy.room.searchHint);
  const roomInput = document.querySelector<HTMLInputElement>("#room-code-input");
  if (roomInput) {
    roomInput.placeholder = copy.room.codeExample;
  }
  const roomSearchInput = document.querySelector<HTMLInputElement>("#room-search-input");
  if (roomSearchInput) {
    roomSearchInput.placeholder = copy.room.searchPlaceholder;
  }
  const roomCodeError = document.querySelector<HTMLElement>("#room-code-error");
  if (roomCodeError && roomInput?.getAttribute("aria-invalid") === "true") {
    roomCodeError.textContent = copy.room.codeInvalidDetail;
  }

  setText(".alcheme-chat-head span", copy.chat.label);
  const chatInput = document.querySelector<HTMLInputElement>("#alcheme-chat-input");
  if (chatInput) {
    chatInput.placeholder = copy.chat.placeholder;
  }
  setText("#alcheme-chat-form button[type='submit']", copy.chat.send);
  document.querySelectorAll<HTMLSelectElement>(".mobile-picker-source").forEach(syncPickerButton);
}

function localizeStatus(status: string) {
  if (activeLocale === "en") {
    return status;
  }

  const labels: Record<string, string> = {
    connected: "已连接",
    connecting: "连接中",
    idle: "空闲",
    disabled: "未启用",
    failed: "失败",
    left: "已离开",
    reconnecting: "重连中"
  };
  return labels[status] ?? status;
}

function setText(selector: string, value: string) {
  const element = document.querySelector<HTMLElement>(selector);
  if (element) {
    element.textContent = value;
  }
}

function setHtml(selector: string, value: string) {
  const element = document.querySelector<HTMLElement>(selector);
  if (element) {
    element.innerHTML = value;
  }
}

function getSearchParam(key: string) {
  return new URLSearchParams(window.location.search).get(key);
}

function isAlchemeMode() {
  const explicitMode = getSearchParam("voice");
  if (explicitMode) {
    return explicitMode === "alcheme";
  }

  const storedMode = getLocalStorageValue("last-ignition.voiceMode");
  return storedMode ? storedMode === "alcheme" : true;
}

function getLocalStorageValue(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#039;"
    };
    return entities[char] ?? char;
  });
}
