import Phaser from "phaser";

import { SoundDirector } from "../audio/SoundDirector";
import type { SoundCueName } from "../audio/soundRecipes";
import { getBuildIdentity } from "../model/buildIdentity";
import { CHASSIS_DEFINITIONS, getChassisDefinition } from "../model/chassis";
import {
  CAMPAIGN_STAGES,
  getCampaignStageByIndex,
  type CampaignStage,
  type CampaignTarget
} from "../model/campaign";
import { getObjectiveGuidance } from "../model/objectiveGuidance";
import { FALLBACK_DRAFT_OFFERS, MODULE_DEFINITIONS } from "../model/content";
import {
  buildDirectiveDraft,
  computeDirectiveBonuses,
  type DirectiveBonuses
} from "../model/directives";
import type { DraftOffer } from "../model/types";
import {
  createInitialProfile,
  getNextUnlock,
  getUnlockedModuleIds,
  recordRun,
  sanitizeProfile,
  type ForgeProfile
} from "../model/profile";
import {
  createStageKnowledgeTelemetry,
  evaluateStageKnowledgeAttempt,
  getStageKnowledgeAssistMultiplier,
  mergeDiscoveredStageKnowledge,
  recordStageKnowledgeTelemetry,
  type StageKnowledgeAttemptInsight,
  type StageKnowledgeTelemetry
} from "../model/stageKnowledge";
import {
  detectLocale,
  formatTransmission,
  getSpeakerName,
  getUiCopy,
  localizeAttackName,
  localizeBuildIdentity,
  localizeChassis,
  localizeDirectiveText,
  localizeDraftOffer,
  localizeModuleText,
  localizeObjectivePrompt,
  localizeStage,
  type Locale
} from "../i18n";
import { resolveSynergyBonuses } from "../model/synergies";
import { getWaveEnemyKind } from "../model/waves";
import {
  createDashState,
  getDashDamageMultiplier,
  getDashMovementMultiplier,
  startDash,
  tickDash,
  type DashState
} from "../sim/dash";
import {
  MODULE_COMBAT_STATS,
  createFireEvent,
  type EnemyState
} from "../sim/combat";
import { buildEnemyAttackPlan, computeEnemySteering, type EnemyAttackPlan } from "../sim/enemyPatterns";
import { computeLoadoutBonuses } from "../sim/loadoutBonuses";
import {
  createEmptyLoadout,
  getSlotWorldPosition,
  installModule,
  type LoadoutLayout
} from "../sim/moduleSystem";
import { applyHeat, createOverheatState, tickOverheat, type OverheatState } from "../sim/overheat";
import { createPlayerState, movePlayer, type ArenaBounds, type PlayerState } from "../sim/player";
import { splitFixedTimeSteps } from "../sim/timeStep";
import {
  buildStageCoverZones,
  resolveCircleAgainstCoverZones,
  resolveEntityAgainstCoverZones
} from "../sim/coverZones";
import { createWaveState, tickWaveState, type WaveState } from "../sim/waveSystem";
import {
  createEscortState,
  createHoldZoneState,
  createSequentialNodesState,
  tickEscortState,
  tickHoldZoneState,
  tickSequentialNodesState,
  type EscortState,
  type HoldZoneState,
  type SequentialNodesState
} from "../sim/campaignObjectives";
import { buildUpgradeDraft } from "../model/upgradeDraft";
import {
  createGateBalanceState,
  createNodeChargeState,
  createRecoveryState,
  deliverRecoveredCore,
  pickUpRecoveryCore,
  tickGateBalanceState,
  tickNodeChargeState,
  type GateBalanceState,
  type NodeChargeState,
  type RecoveryState
} from "../model/chapterOne";
import {
  createIgnitionTowerState,
  tickIgnitionTowerState,
  type IgnitionTowerState
} from "../model/ignitionTower";
import { buildCombatHudLines } from "./combatHud";
import {
  UI_ART,
  addActionButton,
  addPanelFrame,
  addSignalChip,
  createEnemySilhouette
} from "./uiArt";
import {
  createDemoCoopRoomId,
  createInitialDemoCoopState,
  hostDemoCoopRoom as createHostedDemoCoopRoom,
  isDemoCoopLaunchReady,
  joinDemoCoopRoom as createJoinedDemoCoopRoom,
  leaveDemoCoopRoom as resetDemoCoopRoom,
  toggleDemoCoopReady as toggleDemoCoopReadyState,
  type DemoCoopPlayer,
  type DemoCoopState
} from "../multiplayer/demoCoopState";
import {
  createBrowserAlchemeRoomClaimProvider
} from "../alcheme/browserClaims";
import { createBrowserMessageSourceSubmitter } from "../alcheme/browserMessageSources";
import { getBrowserAlchemeWallet } from "../alcheme/browserWallet";
import { createBroadcastChannelTransport } from "../multiplayer/broadcastChannelTransport";
import { createAlchemeRelayTransport } from "../multiplayer/alchemeRelayTransport";
import { COOP_INPUT_HZ, COOP_SNAPSHOT_HZ } from "../multiplayer/coopConfig";
import {
  applyCoopGameSnapshot,
  buildCoopGameSnapshot,
  type GuestAppliedSnapshotState
} from "../multiplayer/gameSnapshot";
import { createLiveKitDataTransport } from "../multiplayer/liveKitDataTransport";
import { createWebSocketTransport } from "../multiplayer/webSocketTransport";
import {
  COOP_PROTOCOL_VERSION,
  type CoopGameEntitySnapshot,
  type CoopGameSnapshotMessage,
  type CoopGameObjectiveSnapshot,
  type CoopInputAction,
  type CoopInputMessage,
  type CoopMessage,
  type CoopPingMessage,
  type CoopReadyMessage,
  type CoopResultMessage,
  type CoopRunStartMessage,
  type CoopRunResult
} from "../multiplayer/protocol";
import type { CoopTransport, CoopTransportState } from "../multiplayer/transport";
import {
  TEAM_REVIVE_REQUIRED_SECONDS,
  TEAM_REVIVE_RADIUS,
  countLivingPlayersWithin,
  createTeamState,
  getNearestLivingPlayer,
  isTeamDefeated,
  tickTeamRevives,
  type TeamPlayerState
} from "../team/teamState";
import {
  computeTeamChargeDelta,
  computeTeamEscortMultiplier
} from "../team/teamObjective";
import {
  SETTINGS_STORAGE_KEY,
  createDefaultSettings,
  parseStoredSettings,
  serializeSettings,
  updateSettings,
  type GameSettings
} from "../settings/gameSettings";
import {
  createAlchemeTextRoomAdapter,
  type AlchemeTextRoomConnection,
  type AlchemeTextRoomSnapshot
} from "../chat/alchemeTextRoomAdapter";
import {
  createAlchemeVoiceRoomAdapter,
  createLocalAlchemeVoiceProviderClient,
  readAlchemeVoiceConfigFromBrowser,
  type AlchemeVoiceProviderMode,
  type AlchemeVoiceRoomAdapterOptions
} from "../voice/alchemeVoiceRoomAdapter";
import { createBrowserLiveKitVoiceProviderClient } from "../voice/liveKitBrowserProviderClient";
import { createMockVoiceRoomAdapter } from "../voice/mockVoiceRoomAdapter";
import { summarizeVoiceRoom, type VoiceRoomAdapter, type VoiceRoomConnection, type VoiceRoomSnapshot } from "../voice/voiceRoomAdapter";
import { createRunResultMemo } from "../chain/solanaMatch";
import { createCompletionReceipt, type CompletionReceipt } from "../web3/completionReceipt";

const ARENA: ArenaBounds = {
  width: 960,
  height: 540,
  padding: 28
};

const SLOT_RADIUS = 96;

function isDiscussionContributionAuthorized() {
  try {
    return window.localStorage.getItem("last-ignition.discussionContribution") === "enabled";
  } catch {
    return false;
  }
}

function readCommunicationSession(connection: VoiceRoomConnection | null) {
  return (connection as (VoiceRoomConnection & {
    communicationSession?: { roomKey: string; communicationAccessToken: string };
  }) | null)?.communicationSession;
}
const SLOT_COUNT = 6;
const PROJECTILE_RADIUS = 5;
const PROJECTILE_LIFETIME = 1.2;
const ENEMY_PROJECTILE_LIFETIME = 3;
const BASE_SCRAP_PICKUP_RADIUS = 28;
const HUD_PANEL = 0x0d1623;
const HUD_PANEL_DARK = 0x08111b;
const PROFILE_STORAGE_KEY = "orbital-foundry.profile";
const ONBOARDING_STORAGE_KEY = "last-ignition.onboarding.dismissed";
const COOP_PEER_SESSION_PREFIX = "last-ignition.coop.peer";
const COOP_RECONNECTING_AFTER_MS = 1600;
const COOP_OFFLINE_AFTER_MS = 5000;
const COOP_PRESENCE_PING_HZ = 2;

type DemoVoiceConnection = VoiceRoomConnection & {
  setLocalSpeaking?(isSpeaking: boolean): Promise<void>;
};
interface RemotePlayerView {
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
}
type PendingCoopRelayRetry = {
  message: CoopMessage;
  onSuccess?: () => void;
  onFailure?: () => void;
};
type AlchemeTextRoomAdapter = ReturnType<typeof createAlchemeTextRoomAdapter>;
const ART_SHEET_KEY = "last-ignition-asset-sheet";
const ART_SHEET_URL = "/assets/last-ignition-asset-sheet.png";
const ART_FRAMES = {
  arena: { name: "arena-repair-node", x: 8, y: 488, width: 620, height: 320 },
  hero: { name: "hero-k27", x: 24, y: 80, width: 420, height: 392 },
  enemyLineup: { name: "enemy-lineup", x: 820, y: 86, width: 820, height: 372 },
  hudPanel: { name: "painted-hud-panel", x: 958, y: 508, width: 680, height: 124 }
} as const;

type ArtFrameId = keyof typeof ART_FRAMES;

const GENERATED_ASSETS = {
  playerFlight: { key: "generated-k27-flight", url: "/assets/generated/k27-flight.png" },
  playerPortrait: { key: "generated-k27-portrait", url: "/assets/generated/k27-portrait.png" },
  enemyScrapDrone: { key: "generated-enemy-scrap-drone", url: "/assets/generated/enemy-scrap-drone.png" },
  enemyCrusher: { key: "generated-enemy-crusher", url: "/assets/generated/enemy-crusher.png" },
  enemyRelayLeech: { key: "generated-enemy-relay-leech", url: "/assets/generated/enemy-relay-leech.png" },
  repairNode: { key: "generated-repair-node", url: "/assets/generated/repair-node.png" },
  hudPanel: { key: "generated-hud-panel", url: "/assets/generated/hud-panel.png" },
  uiButtonsIcons: { key: "generated-ui-buttons-icons", url: "/assets/generated/ui-buttons-icons.png" },
  buildingReactor: { key: "generated-building-reactor", url: "/assets/generated/building-reactor.png" },
  buildingGantry: { key: "generated-building-gantry", url: "/assets/generated/building-gantry.png" },
  buildingTiles: { key: "generated-building-tiles", url: "/assets/generated/building-tiles.png" },
  propTransferGateLeft: {
    key: "generated-prop-transfer-gate-left",
    url: "/assets/generated/prop-transfer-gate-left.png"
  },
  propTransferGateRight: {
    key: "generated-prop-transfer-gate-right",
    url: "/assets/generated/prop-transfer-gate-right.png"
  },
  propSyncBridge: { key: "generated-prop-sync-bridge", url: "/assets/generated/prop-sync-bridge.png" },
  propMemoryShelves: { key: "generated-prop-memory-shelves", url: "/assets/generated/prop-memory-shelves.png" },
  propAshWell: { key: "generated-prop-ash-well", url: "/assets/generated/prop-ash-well.png" },
  propArchiveLift: { key: "generated-prop-archive-lift", url: "/assets/generated/prop-archive-lift.png" },
  propIgnitionTower: { key: "generated-prop-ignition-tower", url: "/assets/generated/prop-ignition-tower.png" },
  propFurnaceRails: { key: "generated-prop-furnace-rails", url: "/assets/generated/prop-furnace-rails.png" },
  propRelayStation: { key: "generated-prop-relay-station", url: "/assets/generated/prop-relay-station.png" },
  propCoverBaffle: { key: "generated-prop-cover-baffle", url: "/assets/generated/prop-cover-baffle-a.png" },
  propCoverBarricade: { key: "generated-prop-cover-barricade", url: "/assets/generated/prop-cover-barricade-a.png" },
  pickupMemoryCore: { key: "generated-pickup-memory-core", url: "/assets/generated/pickup-memory-core.png" },
  scrapShardA: { key: "generated-scrap-shard-a", url: "/assets/generated/scrap-shard-a.png" },
  scrapShardB: { key: "generated-scrap-shard-b", url: "/assets/generated/scrap-shard-b.png" },
  scrapShardC: { key: "generated-scrap-shard-c", url: "/assets/generated/scrap-shard-c.png" },
  moduleTarget: { key: "generated-module-target", url: "/assets/generated/module-icon-target.png" },
  moduleShield: { key: "generated-module-shield", url: "/assets/generated/module-icon-shield.png" },
  moduleBolt: { key: "generated-module-bolt", url: "/assets/generated/module-icon-bolt.png" },
  moduleFlame: { key: "generated-module-flame", url: "/assets/generated/module-icon-flame.png" },
  moduleCross: { key: "generated-module-cross", url: "/assets/generated/module-icon-cross.png" },
  moduleArrow: { key: "generated-module-arrow", url: "/assets/generated/module-icon-arrow.png" },
  uiCombatVitalsFrame: { key: "generated-ui-combat-vitals-frame", url: "/assets/generated/ui-combat-vitals-frame.png" },
  uiCombatStatusFrame: { key: "generated-ui-combat-status-frame", url: "/assets/generated/ui-combat-status-frame.png" },
  uiUpgradeCardFrame: { key: "generated-ui-upgrade-card-frame", url: "/assets/generated/ui-upgrade-card-frame.png" },
  uiButtonLaunch: { key: "generated-ui-button-launch", url: "/assets/generated/ui-button-launch.png" },
  uiButtonConfirm: { key: "generated-ui-button-confirm", url: "/assets/generated/ui-button-confirm.png" },
  uiButtonReroll: { key: "generated-ui-button-reroll", url: "/assets/generated/ui-button-reroll.png" },
  uiBarHullFrame: { key: "generated-ui-bar-hull-frame", url: "/assets/generated/ui-bar-hull-frame.png" },
  uiBarShieldFrame: { key: "generated-ui-bar-shield-frame", url: "/assets/generated/ui-bar-shield-frame.png" },
  uiBarHeatFrame: { key: "generated-ui-bar-heat-frame", url: "/assets/generated/ui-bar-heat-frame.png" },
  uiBarDashFrame: { key: "generated-ui-bar-dash-frame", url: "/assets/generated/ui-bar-dash-frame.png" },
  uiIconHeart: { key: "generated-ui-icon-heart", url: "/assets/generated/ui-icon-heart.png" },
  uiIconShield: { key: "generated-ui-icon-shield", url: "/assets/generated/ui-icon-shield.png" },
  uiIconHeat: { key: "generated-ui-icon-heat", url: "/assets/generated/ui-icon-heat.png" },
  uiIconDash: { key: "generated-ui-icon-dash", url: "/assets/generated/ui-icon-dash.png" },
  uiIconTarget: { key: "generated-ui-icon-target", url: "/assets/generated/ui-icon-target.png" },
  fxRailBolt: { key: "generated-fx-rail-bolt", url: "/assets/generated/fx-rail-bolt.png" },
  fxEnemyBolt: { key: "generated-fx-enemy-bolt", url: "/assets/generated/fx-enemy-bolt.png" },
  fxMuzzleFlash: { key: "generated-fx-muzzle-flash", url: "/assets/generated/fx-muzzle-flash.png" },
  fxHitSlash: { key: "generated-fx-hit-slash", url: "/assets/generated/fx-hit-slash.png" },
  fxImpactCore: { key: "generated-fx-impact-core", url: "/assets/generated/fx-impact-core.png" },
  fxShockwaveRing: { key: "generated-fx-shockwave-ring", url: "/assets/generated/fx-shockwave-ring.png" },
  fxChargeHalo: { key: "generated-fx-charge-halo", url: "/assets/generated/fx-charge-halo.png" },
  fxScorchDecal: { key: "generated-fx-scorch-decal", url: "/assets/generated/fx-scorch-decal.png" }
} as const;

type GeneratedAssetId = keyof typeof GENERATED_ASSETS;

const SCRAP_ASSET_KEYS = [
  GENERATED_ASSETS.scrapShardA.key,
  GENERATED_ASSETS.scrapShardB.key,
  GENERATED_ASSETS.scrapShardC.key
] as const;

const LANDMARK_ASSET_BY_ID: Partial<Record<string, GeneratedAssetId>> = {
  "repair-node": "repairNode",
  "conduit-lane": "propSyncBridge",
  "cooling-baffles": "propCoverBaffle",
  "left-gate": "propTransferGateLeft",
  "right-gate": "propTransferGateRight",
  "sync-bridge": "propSyncBridge",
  "memory-shelves": "propMemoryShelves",
  "ash-well": "propAshWell",
  "archive-lift": "propArchiveLift",
  "ignition-tower": "propIgnitionTower",
  "furnace-rails": "propFurnaceRails",
  "relay-stations": "propRelayStation",
  "freight-lane": "propSyncBridge",
  "receiving-bay": "propArchiveLift",
  "cargo-racks": "propMemoryShelves",
  "return-dock": "propArchiveLift",
  "service-bridge": "propSyncBridge"
};

const LANDMARK_ASSET_BY_KIND: Record<CampaignStage["landmarks"][number]["kind"], GeneratedAssetId> = {
  tower: "repairNode",
  gate: "propTransferGateLeft",
  shelves: "propMemoryShelves",
  catwalk: "propSyncBridge",
  reactor: "propRelayStation",
  dock: "propArchiveLift"
};

const SPRITE_SHEETS = {
  playerFlight: { key: "generated-k27-flight-anim", url: "/assets/generated/k27-flight-anim.png", frameWidth: 96, frameHeight: 72 },
  enemyScrapDrone: { key: "generated-enemy-scrap-drone-anim", url: "/assets/generated/enemy-scrap-drone-anim.png", frameWidth: 96, frameHeight: 96 },
  enemyRelayLeech: { key: "generated-enemy-relay-leech-anim", url: "/assets/generated/enemy-relay-leech-anim.png", frameWidth: 108, frameHeight: 128 },
  enemyCrusher: { key: "generated-enemy-crusher-anim", url: "/assets/generated/enemy-crusher-anim.png", frameWidth: 136, frameHeight: 120 },
  enemyDeathBurst: { key: "generated-enemy-death-burst", url: "/assets/generated/enemy-death-burst.png", frameWidth: 96, frameHeight: 96 }
} as const;

const ANIM_KEYS = {
  playerFlight: "k27-flight-loop",
  scrapDroneFlight: "scrap-drone-flight-loop",
  relayLeechFloat: "relay-leech-float-loop",
  crusherIdle: "crusher-idle-loop",
  enemyDeathBurst: "enemy-death-burst"
} as const;

const ENEMY_ASSET_BY_KIND: Record<keyof typeof ENEMY_ARCHETYPES, keyof typeof GENERATED_ASSETS> = {
  scrapling: "enemyScrapDrone",
  rammer: "enemyScrapDrone",
  "sniper-drone": "enemyScrapDrone",
  "shard-caster": "enemyRelayLeech",
  "relay-leech": "enemyRelayLeech",
  "siege-priest": "enemyCrusher",
  crusher: "enemyCrusher",
  "forge-warden": "enemyCrusher"
};

const ENEMY_SHEET_BY_KIND: Record<keyof typeof ENEMY_ARCHETYPES, keyof typeof SPRITE_SHEETS> = {
  scrapling: "enemyScrapDrone",
  rammer: "enemyScrapDrone",
  "sniper-drone": "enemyScrapDrone",
  "shard-caster": "enemyRelayLeech",
  "relay-leech": "enemyRelayLeech",
  "siege-priest": "enemyCrusher",
  crusher: "enemyCrusher",
  "forge-warden": "enemyCrusher"
};

const ENEMY_ANIM_BY_KIND: Record<keyof typeof ENEMY_ARCHETYPES, string> = {
  scrapling: ANIM_KEYS.scrapDroneFlight,
  rammer: ANIM_KEYS.scrapDroneFlight,
  "sniper-drone": ANIM_KEYS.scrapDroneFlight,
  "shard-caster": ANIM_KEYS.relayLeechFloat,
  "relay-leech": ANIM_KEYS.relayLeechFloat,
  "siege-priest": ANIM_KEYS.crusherIdle,
  crusher: ANIM_KEYS.crusherIdle,
  "forge-warden": ANIM_KEYS.crusherIdle
};


const MODULE_ICON_ASSETS = [
  GENERATED_ASSETS.moduleTarget.key,
  GENERATED_ASSETS.moduleBolt.key,
  GENERATED_ASSETS.moduleFlame.key,
  GENERATED_ASSETS.moduleShield.key,
  GENERATED_ASSETS.moduleCross.key,
  GENERATED_ASSETS.moduleArrow.key
] as const;

const MODULE_ICON_BY_ID: Record<string, string> = {
  "pulse-cannon": GENERATED_ASSETS.moduleTarget.key,
  "arc-battery": GENERATED_ASSETS.moduleBolt.key,
  "slag-saw": GENERATED_ASSETS.moduleFlame.key,
  "field-plating": GENERATED_ASSETS.moduleShield.key,
  "magnet-spike": GENERATED_ASSETS.moduleTarget.key,
  "flare-lance": GENERATED_ASSETS.moduleFlame.key,
  "bulwark-node": GENERATED_ASSETS.moduleShield.key,
  "ion-fan": GENERATED_ASSETS.moduleArrow.key,
  "coolant-loop": GENERATED_ASSETS.moduleCross.key,
  "shatter-pulse": GENERATED_ASSETS.moduleBolt.key,
  "storm-array": GENERATED_ASSETS.moduleTarget.key,
  "ward-anchor": GENERATED_ASSETS.moduleShield.key,
  "meltdown-injector": GENERATED_ASSETS.moduleFlame.key
};

const MODULE_COLORS: Record<string, number> = {
  "pulse-cannon": 0x8cffc8,
  "arc-battery": 0x8fc7ff,
  "slag-saw": 0xffa15d,
  "field-plating": 0xe4f0ff,
  "magnet-spike": 0xc7a3ff,
  "flare-lance": 0xff6c6c,
  "bulwark-node": 0x9de0ff,
  "ion-fan": 0xb3f3ff,
  "coolant-loop": 0x79ffd4,
  "shatter-pulse": 0xffc36b,
  "storm-array": 0xc6f5ff,
  "ward-anchor": 0xb7f3ff,
  "meltdown-injector": 0xff8a80
};

const ENEMY_ARCHETYPES = {
  scrapling: {
    hp: 22,
    speed: 54,
    radius: 13,
    touchDamage: 14,
    scrapReward: 9,
    color: 0xff8a80
  },
  rammer: {
    hp: 38,
    speed: 78,
    radius: 17,
    touchDamage: 24,
    scrapReward: 16,
    color: 0xffd479
  },
  "sniper-drone": {
    hp: 28,
    speed: 42,
    radius: 15,
    touchDamage: 18,
    scrapReward: 14,
    color: 0x8fc7ff
  },
  "shard-caster": {
    hp: 34,
    speed: 58,
    radius: 15,
    touchDamage: 16,
    scrapReward: 18,
    color: 0xa3d8ff
  },
  "relay-leech": {
    hp: 86,
    speed: 52,
    radius: 18,
    touchDamage: 18,
    scrapReward: 34,
    color: 0xc7a3ff
  },
  "siege-priest": {
    hp: 156,
    speed: 38,
    radius: 26,
    touchDamage: 24,
    scrapReward: 58,
    color: 0xffc36b
  },
  crusher: {
    hp: 72,
    speed: 48,
    radius: 22,
    touchDamage: 32,
    scrapReward: 28,
    color: 0xffb36b
  },
  "forge-warden": {
    hp: 420,
    speed: 24,
    radius: 34,
    touchDamage: 36,
    scrapReward: 120,
    color: 0xffa15d
  }
} satisfies Record<
  string,
  {
    hp: number;
    speed: number;
    radius: number;
    touchDamage: number;
    scrapReward: number;
    color: number;
  }
>;

interface EnemyRuntime extends EnemyState {
  kind: keyof typeof ENEMY_ARCHETYPES;
  sprite: Phaser.GameObjects.Shape;
  artSprite: Phaser.GameObjects.Sprite;
  speed: number;
  maxHp: number;
  touchDamage: number;
  scrapReward: number;
  burnTimer: number;
  attackCooldown: number;
  hitFlashTimer: number;
  attackKickTimer: number;
  bossPhase: number;
  pendingAttack: {
    plan: EnemyAttackPlan;
    timer: number;
    duration: number;
  } | null;
}

interface ProjectileRuntime {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  burnChance: number;
  chainShots: number;
  splashRadius: number;
  splashDamageMultiplier: number;
}

interface EnemyProjectileRuntime {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  radius: number;
  color: number;
}

interface ScrapRuntime {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  spin: number;
}

function createEmptyGuestAppliedSnapshotState(): GuestAppliedSnapshotState {
  return {
    latestTick: -1,
    players: [],
    enemies: [],
    objective: { kind: "none", progress: 0, isComplete: false },
    scrap: 0,
    events: []
  };
}

interface CorpseRuntime {
  sprite: Phaser.GameObjects.Image;
  age: number;
  lifetime: number;
  driftX: number;
  driftY: number;
  spin: number;
}

interface CombatDecalRuntime {
  sprite: Phaser.GameObjects.Image;
  age: number;
  lifetime: number;
  baseAlpha: number;
  spin: number;
}

type RunPhase = "menu" | "briefing" | "chapter-card" | "combat" | "draft" | "win" | "lose";

interface ChapterCardState {
  chapter: number;
  title: string;
  headline: string;
  body: string;
}

export class GameScene extends Phaser.Scene {
  private soundDirector = new SoundDirector();
  private locale: Locale = detectLocale();
  private gameSettings: GameSettings = createDefaultSettings(this.locale);
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private player!: PlayerState;
  private playerPainted!: Phaser.GameObjects.Sprite;
  private playerTrailSprites: Phaser.GameObjects.Image[] = [];
  private modulePodSprites: Phaser.GameObjects.Image[] = [];
  private combatVitalsFrame!: Phaser.GameObjects.Image;
  private combatStatusFrame!: Phaser.GameObjects.Image;
  private combatBarFrames: Phaser.GameObjects.Image[] = [];
  private combatBarIcons: Phaser.GameObjects.Image[] = [];
  private combatBarLabels: Phaser.GameObjects.Text[] = [];
  private buildingDecals: Phaser.GameObjects.Image[] = [];
  private landmarkArtSprites: Phaser.GameObjects.Image[] = [];
  private coverArtSprites: Phaser.GameObjects.Image[] = [];
  private pickupCoreArt?: Phaser.GameObjects.Image;
  private carriedCoreArt?: Phaser.GameObjects.Image;
  private ringGraphics!: Phaser.GameObjects.Graphics;
  private arenaGraphics!: Phaser.GameObjects.Graphics;
  private hudGraphics!: Phaser.GameObjects.Graphics;
  private fxGraphics!: Phaser.GameObjects.Graphics;
  private artBackdrop?: Phaser.GameObjects.Image;
  private objectiveArt?: Phaser.GameObjects.Image;
  private infoText!: Phaser.GameObjects.Text;
  private objectivePromptText!: Phaser.GameObjects.Text;
  private hudText!: Phaser.GameObjects.Text;
  private phaseText!: Phaser.GameObjects.Text;
  private transmissionText!: Phaser.GameObjects.Text;
  private voiceHudText!: Phaser.GameObjects.Text;
  private coopHudText!: Phaser.GameObjects.Text;
  private menuOverlay?: Phaser.GameObjects.Container;
  private briefingOverlay?: Phaser.GameObjects.Container;
  private chapterCardOverlay?: Phaser.GameObjects.Container;
  private draftOverlay?: Phaser.GameObjects.Container;
  private summaryOverlay?: Phaser.GameObjects.Container;
  private settingsOverlay?: Phaser.GameObjects.Container;
  private onboardingOverlay?: Phaser.GameObjects.Container;

  private profile: ForgeProfile = createInitialProfile();
  private currentChassisId = "striker-frame";
  private lastRunUnlocks: string[] = [];
  private loadout: LoadoutLayout = createEmptyLoadout(SLOT_COUNT);
  private loadoutBonuses = computeLoadoutBonuses(this.loadout);
  private directiveIds: string[] = [];
  private directiveBonuses: DirectiveBonuses = computeDirectiveBonuses([]);
  private moduleCooldowns: number[] = Array.from({ length: SLOT_COUNT }, () => 0);
  private waveState: WaveState = createWaveState();
  private overheat: OverheatState = createOverheatState();
  private dash: DashState = createDashState();
  private phase: RunPhase = "menu";
  private waveIndex = 0;
  private scrap = 0;
  private shield = 0;
  private maxShield = 0;
  private shieldRegenDelay = 0;
  private bossSpawnedForWave = false;
  private enemies: EnemyRuntime[] = [];
  private projectiles: ProjectileRuntime[] = [];
  private enemyProjectiles: EnemyProjectileRuntime[] = [];
  private scrapDrops: ScrapRuntime[] = [];
  private corpses: CorpseRuntime[] = [];
  private combatDecals: CombatDecalRuntime[] = [];
  private nextEnemyId = 0;
  private ringRotation = 0;
  private draftOffers: DraftOffer[] = [];
  private draftMode: "module" | "directive" = "module";
  private runtimeClock = 0;
  private pickupSoundCooldown = 0;
  private playerShotSoundCooldown = 0;
  private enemyHitSoundCooldown = 0;
  private damageSoundCooldown = 0;
  private damageFlash = 0;
  private killFlash = 0;
  private heatFlash = 0;
  private comboTimer = 0;
  private comboCount = 0;
  private repairNodeState: NodeChargeState = createNodeChargeState(6);
  private gateBalanceState: GateBalanceState = createGateBalanceState();
  private recoveryState: RecoveryState = createRecoveryState();
  private escortState?: EscortState;
  private sequentialNodesState?: SequentialNodesState;
  private holdZoneState?: HoldZoneState;
  private ignitionTowerState: IgnitionTowerState = createIgnitionTowerState();
  private stageBreatherTimer = 0;
  private chapterCardTimer = 0;
  private playerFacingAngle = -Math.PI / 2;
  private queuedChassisId = "striker-frame";
  private activeChapterCard: ChapterCardState | null = null;
  private stageKnowledgeTelemetry: StageKnowledgeTelemetry = createStageKnowledgeTelemetry();
  private latestStageKnowledgeInsight: StageKnowledgeAttemptInsight | null = null;
  private stageKnowledgeStageStartedAt = 0;
  private demoCoopState: DemoCoopState = createInitialDemoCoopState();
  private remoteTeamPlayers: TeamPlayerState[] = [];
  private remotePlayerViews = new Map<string, RemotePlayerView>();
  private coopTransport: CoopTransport | null = null;
  private unsubscribeCoopTransport?: () => void;
  private unsubscribeCoopTransportState?: () => void;
  private coopRelayMigrationPending = false;
  private coopRelayRetryMessages: PendingCoopRelayRetry[] = [];
  private coopInputSequence = 0;
  private coopLastInputPublishAt = 0;
  private coopLastPresencePingAt = 0;
  private coopLastSnapshotPublishAt = 0;
  private coopRemoteInputs = new Map<string, CoopInputAction>();
  private coopRemotePresenceSeenAt = new Map<string, number>();
  private guestAppliedSnapshot: GuestAppliedSnapshotState = createEmptyGuestAppliedSnapshotState();
  private selectedCoopStageId: CampaignStage["id"] = "restore-ring";
  private activeCoopRunId: string | null = null;
  private recoveryCarrierPlayerId: string | null = null;
  private localReviveProgress = 0;
  private latestCompletionReceipt: CompletionReceipt | null = null;
  private publishedCoopResultKey: string | null = null;
  private appliedCoopResultKey: string | null = null;
  private virtualMoveVector = { x: 0, y: 0 };
  private virtualDashPressed = false;
  private virtualDashWasPressed = false;
  private virtualConfirmPressed = false;
  private voiceAdapter: VoiceRoomAdapter = createMockVoiceRoomAdapter();
  private voiceConnection: DemoVoiceConnection | null = null;
  private demoRemoteVoiceConnection: DemoVoiceConnection | null = null;
  private unsubscribeVoice?: () => void;
  private voiceSnapshot: VoiceRoomSnapshot | null = null;
  private voiceActionPending = false;
  private demoRemoteSpeaking = false;
  private alchemeTextAdapter: AlchemeTextRoomAdapter | null = null;
  private alchemeTextConnection: AlchemeTextRoomConnection | null = null;
  private alchemeTextSnapshot: AlchemeTextRoomSnapshot | null = null;
  private alchemeTextActionPending = false;
  private externalRoomIdOverride: string | null = null;
  private onboardingDismissed = false;

  constructor() {
    super("game");
  }

  preload() {
    this.load.image(ART_SHEET_KEY, ART_SHEET_URL);
    for (const asset of Object.values(GENERATED_ASSETS)) {
      this.load.image(asset.key, asset.url);
    }
    for (const sheet of Object.values(SPRITE_SHEETS)) {
      this.load.spritesheet(sheet.key, sheet.url, {
        frameWidth: sheet.frameWidth,
        frameHeight: sheet.frameHeight
      });
    }
  }

  create() {
    const keyboard = this.input.keyboard;

    if (!keyboard) {
      throw new Error("Keyboard input unavailable");
    }

    this.keys = keyboard.addKeys({
      up: "W",
      down: "S",
      left: "A",
      right: "D",
      altUp: Phaser.Input.Keyboard.KeyCodes.UP,
      altDown: Phaser.Input.Keyboard.KeyCodes.DOWN,
      altLeft: Phaser.Input.Keyboard.KeyCodes.LEFT,
      altRight: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      one: Phaser.Input.Keyboard.KeyCodes.ONE,
      two: Phaser.Input.Keyboard.KeyCodes.TWO,
      three: Phaser.Input.Keyboard.KeyCodes.THREE,
      enter: Phaser.Input.Keyboard.KeyCodes.ENTER,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE,
      restart: Phaser.Input.Keyboard.KeyCodes.R,
      voice: Phaser.Input.Keyboard.KeyCodes.V,
      mute: Phaser.Input.Keyboard.KeyCodes.M,
      talk: Phaser.Input.Keyboard.KeyCodes.T,
      hostRoom: Phaser.Input.Keyboard.KeyCodes.H,
      joinRoom: Phaser.Input.Keyboard.KeyCodes.J,
      readyRoom: Phaser.Input.Keyboard.KeyCodes.Y,
      leaveRoom: Phaser.Input.Keyboard.KeyCodes.L,
      settings: Phaser.Input.Keyboard.KeyCodes.O,
      escape: Phaser.Input.Keyboard.KeyCodes.ESC
    }) as Record<string, Phaser.Input.Keyboard.Key>;

    this.cameras.main.setBackgroundColor("#07101a");
    this.createRuntimeAnimations();

    this.artBackdrop = this.addArtFrame(ARENA.width / 2, ARENA.height / 2, "arena", ARENA.width - 40, ARENA.height - 44, 0.24)
      .setDepth(-2)
      .setBlendMode(Phaser.BlendModes.SCREEN);
    this.arenaGraphics = this.add.graphics();
    this.ringGraphics = this.add.graphics();
    this.fxGraphics = this.add.graphics().setDepth(16).setBlendMode(Phaser.BlendModes.ADD);
    this.hudGraphics = this.add.graphics().setDepth(18);
    this.playerPainted = this.add
      .sprite(ARENA.width / 2, ARENA.height / 2, SPRITE_SHEETS.playerFlight.key)
      .setDisplaySize(70, 46)
      .setAlpha(0.96)
      .setDepth(10);
    this.playerPainted.play(ANIM_KEYS.playerFlight);
    this.objectiveArt = this.add
      .image(ARENA.width / 2, ARENA.height / 2, GENERATED_ASSETS.repairNode.key)
      .setDisplaySize(72, 148)
      .setAlpha(0)
      .setDepth(-1)
      .setBlendMode(Phaser.BlendModes.SCREEN);
    this.pickupCoreArt = this.add
      .image(ARENA.width / 2, ARENA.height / 2, GENERATED_ASSETS.pickupMemoryCore.key)
      .setDisplaySize(46, 46)
      .setAlpha(0)
      .setVisible(false)
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.SCREEN);
    this.carriedCoreArt = this.add
      .image(ARENA.width / 2, ARENA.height / 2, GENERATED_ASSETS.pickupMemoryCore.key)
      .setDisplaySize(30, 30)
      .setAlpha(0)
      .setVisible(false)
      .setDepth(12)
      .setBlendMode(Phaser.BlendModes.SCREEN);
    this.buildingDecals = this.createBuildingDecals();
    this.playerTrailSprites = Array.from({ length: 5 }, (_, index) =>
      this.add
        .image(ARENA.width / 2, ARENA.height / 2, GENERATED_ASSETS.playerFlight.key)
        .setDisplaySize(62 - index * 4, 40 - index * 2)
        .setAlpha(0)
        .setTint(index % 2 === 0 ? 0x8cffc8 : 0x8fc7ff)
        .setDepth(4 - index * 0.02)
        .setBlendMode(Phaser.BlendModes.ADD)
    );
    this.modulePodSprites = Array.from({ length: SLOT_COUNT }, (_, index) =>
      this.add
        .image(ARENA.width / 2, ARENA.height / 2, MODULE_ICON_ASSETS[index % MODULE_ICON_ASSETS.length])
        .setDisplaySize(32, 32)
        .setAlpha(0)
        .setDepth(11)
        .setBlendMode(Phaser.BlendModes.SCREEN)
    );
    this.combatVitalsFrame = this.add
      .image(166, 466, GENERATED_ASSETS.uiCombatVitalsFrame.key)
      .setDisplaySize(324, 108)
      .setDepth(17)
      .setVisible(false);
    this.combatStatusFrame = this.add
      .image(780, 446, GENERATED_ASSETS.uiCombatStatusFrame.key)
      .setDisplaySize(332, 132)
      .setDepth(17)
      .setVisible(false);
    this.combatBarFrames = [
      GENERATED_ASSETS.uiBarHullFrame.key,
      GENERATED_ASSETS.uiBarShieldFrame.key,
      GENERATED_ASSETS.uiBarHeatFrame.key
    ].map((key) =>
      this.add
        .image(166, 438, key)
        .setDisplaySize(252, 28)
        .setDepth(18)
        .setVisible(false)
    );
    this.combatBarIcons = [
      GENERATED_ASSETS.uiIconHeart.key,
      GENERATED_ASSETS.uiIconShield.key,
      GENERATED_ASSETS.uiIconHeat.key
    ].map((key) =>
      this.add
        .image(42, 438, key)
        .setDisplaySize(30, 30)
        .setDepth(19)
        .setVisible(false)
    );
    this.combatBarLabels = [
      { label: "HULL", color: "#ff8a80" },
      { label: "SHLD", color: "#9de0ff" },
      { label: "HEAT", color: "#ffd479" }
    ].map((entry) =>
      this.add
        .text(58, 438, entry.label, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "9px",
          color: entry.color,
          fontStyle: "bold"
        })
        .setOrigin(0, 0.5)
        .setDepth(20)
        .setVisible(false)
    );

    this.infoText = this.add.text(30, 24, "", {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "16px",
      color: "#edf6ff"
    }).setDepth(20);
    this.objectivePromptText = this.add.text(ARENA.width / 2, 58, "", {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "18px",
      color: "#edf6ff",
      align: "center",
      wordWrap: { width: 560 }
    }).setDepth(20);
    this.objectivePromptText.setOrigin(0.5, 0);

    this.phaseText = this.add.text(930, 24, "", {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "14px",
      color: "#8cffc8",
      align: "right"
    }).setDepth(20);
    this.phaseText.setOrigin(1, 0);

    this.transmissionText = this.add.text(28, 376, "", {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "13px",
      color: "#d9e7f4",
      lineSpacing: 3,
      wordWrap: { width: 560 }
    }).setDepth(20);

    this.voiceHudText = this.add.text(30, 76, "", {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "11px",
      color: "#9de0ff",
      lineSpacing: 2,
      wordWrap: { width: 360 }
    }).setDepth(60);

    this.coopHudText = this.add.text(30, 112, "", {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "11px",
      color: "#8cffc8",
      lineSpacing: 2,
      wordWrap: { width: 430 }
    }).setDepth(60);

    this.hudText = this.add.text(646, 396, "", {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "11px",
      color: "#98b6d0",
      lineSpacing: 3,
      wordWrap: { width: 270 }
    }).setDepth(20);

    this.input.on("pointerdown", () => this.soundDirector.unlock());
    keyboard.on("keydown", () => this.soundDirector.unlock());
    this.gameSettings = this.loadSettings();
    this.applyGameSettings(this.gameSettings, { persist: false, refresh: false });
    this.externalRoomIdOverride = readExternalRoomIdOverrideFromBrowser();
    this.onboardingDismissed = this.loadOnboardingDismissed();
    this.profile = this.loadProfile();
    this.currentChassisId = this.profile.selectedChassisId;
    this.registerDebugBridge();
    void this.configureInitialVoiceAdapter();
    this.showMenu();
  }

  update(_time: number, delta: number) {
    const dt = Math.min(0.05, delta / 1000);
    this.runtimeClock += delta;
    this.pickupSoundCooldown = Math.max(0, this.pickupSoundCooldown - dt);
    this.playerShotSoundCooldown = Math.max(0, this.playerShotSoundCooldown - dt);
    this.enemyHitSoundCooldown = Math.max(0, this.enemyHitSoundCooldown - dt);
    this.damageSoundCooldown = Math.max(0, this.damageSoundCooldown - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
    this.killFlash = Math.max(0, this.killFlash - dt * 2.2);
    this.heatFlash = Math.max(0, this.heatFlash - dt * 2.6);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer === 0) {
      this.comboCount = 0;
    }
    this.syncAmbienceMood();
    this.syncAudioIntensity();

    if (Phaser.Input.Keyboard.JustDown(this.keys.restart)) {
      if (this.phase === "win" || this.phase === "lose") {
        this.showMenu();
      } else if (this.phase === "menu") {
        this.showLaunchBriefing(this.currentChassisId);
      } else if (this.phase === "briefing") {
        this.beginCombatRun(this.currentChassisId);
      } else {
        this.beginCombatRun(this.currentChassisId);
      }
      return;
    }

    if (
      this.onboardingOverlay &&
      (Phaser.Input.Keyboard.JustDown(this.keys.enter) || Phaser.Input.Keyboard.JustDown(this.keys.escape))
    ) {
      this.dismissOnboarding();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.settings)) {
      this.toggleSettingsOverlay();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.voice)) {
      this.toggleDemoVoiceRoom();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.mute)) {
      void this.toggleDemoVoiceMute();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.talk)) {
      void this.toggleDemoRemoteSpeaking();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.hostRoom)) {
      void this.hostDemoCoopRoom();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.joinRoom)) {
      void this.joinDemoCoopRoom();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.readyRoom)) {
      this.toggleDemoCoopReady();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.leaveRoom)) {
      void this.leaveDemoCoopRoom();
    }

    this.ringRotation += dt * 0.45;

    if (this.phase === "menu") {
      this.handleMenuInput();
      this.updateVisuals();
      return;
    }

    if (this.phase === "draft") {
      this.handleDraftInput();
      this.updateVisuals();
      return;
    }

    if (this.phase === "briefing") {
      this.handleBriefingInput();
      this.updateVisuals();
      return;
    }

    if (this.phase === "chapter-card") {
      this.handleChapterCard(dt);
      this.updateVisuals();
      return;
    }

    if (this.phase === "win" || this.phase === "lose") {
      this.updateVisuals();
      return;
    }

    const localDowned = this.isLocalPlayerDowned();
    const movement = localDowned ? { x: 0, y: 0 } : this.readMovementVector();
    if (!localDowned) {
      this.handleDashInput(movement);
    }
    const activeMovement = localDowned ? { x: 0, y: 0 } : this.dash.isDashing ? this.dash.direction : movement;
    const basePlayerSpeed = this.player.speed;
    const coverZones = this.getStageCoverZones();
    if (!localDowned) {
      const movedPlayer = movePlayer(
        {
          ...this.player,
          speed: basePlayerSpeed * getDashMovementMultiplier(this.dash)
        },
        activeMovement,
        ARENA,
        dt
      );
      this.player = {
        ...resolveEntityAgainstCoverZones(
          movedPlayer,
          coverZones,
          ARENA,
          this.player.radius
        ),
        speed: basePlayerSpeed
      };
      if (activeMovement.x !== 0 || activeMovement.y !== 0) {
        this.playerFacingAngle = Math.atan2(activeMovement.y, activeMovement.x) + Math.PI / 2;
      }
    }
    this.publishGuestInput(activeMovement);
    this.publishGuestPresencePing();
    this.dash = tickDash(this.dash, dt);
    const chassis = getChassisDefinition(this.currentChassisId);
    this.overheat = tickOverheat(this.overheat, dt, {
      coolRateMultiplier:
        this.loadoutBonuses.heatDissipationMultiplier * chassis.bonuses.coolRateMultiplier
    });
    this.updateShield(dt);
    this.applyStageEnvironment(dt);

    if (this.demoCoopState.role === "guest") {
      this.updateCorpses(dt);
      this.updateCombatDecals(dt);
      this.updateVisuals();
      return;
    }

    const wave = this.getCurrentWave();

    if (this.stageBreatherTimer > 0) {
      this.stageBreatherTimer = Math.max(0, this.stageBreatherTimer - dt);

      if (this.stageBreatherTimer === 0) {
        if (this.waveIndex >= CAMPAIGN_STAGES.length - 1) {
          this.showSummary(true);
        } else {
          this.showDraft();
        }
      }
    } else {
      const spawnStartIndex = this.waveState.spawnedCount;
      const waveTick = tickWaveState(this.waveState, wave, dt);
      this.waveState = waveTick.state;

      for (let i = 0; i < waveTick.spawnCount; i += 1) {
        this.spawnEnemy(getWaveEnemyKind(wave, spawnStartIndex + i) as keyof typeof ENEMY_ARCHETYPES);
      }

      if (wave.bossKind && !this.bossSpawnedForWave && this.waveState.spawnedCount >= wave.maxSpawns) {
        this.spawnEnemy(wave.bossKind as keyof typeof ENEMY_ARCHETYPES);
        this.bossSpawnedForWave = true;
        const events = this.getUiText().events;
        this.infoText.setText(
          wave.bossKind === "forge-warden"
            ? events.wardenBreach
            : events.siegePriestInbound
        );
        this.cameras.main.shake(180, 0.006);
        this.soundDirector.play("boss-spawn", 1.1);
      }
    }

    this.updateRemoteTeamPlayers(dt);
    this.updateTeamRevives(dt);
    this.updateEnemies(dt);
    if (!this.isLocalPlayerDowned()) {
      this.fireModules(dt);
    }
    this.updateProjectiles(dt);
    this.updateEnemyProjectiles(dt);
    this.updateScrapDrops(dt);
    this.cleanupEnemies();
    this.updateCorpses(dt);
    this.updateCombatDecals(dt);
    this.updateCurrentStageObjective(dt);
    this.recordCurrentStageKnowledgeTelemetry(dt);
    this.applyObjectiveSabotage(dt);
    this.publishHostSnapshot();

    if (this.isEveryTeamPlayerDown()) {
      this.showSummary(false);
    } else if (
      this.stageBreatherTimer <= 0 &&
      this.isCurrentStageObjectiveComplete() &&
      this.waveState.isComplete &&
      this.enemies.length === 0
    ) {
      this.infoText.setText(this.getStageClearLine());
      this.celebrateStageClear();
      this.stageBreatherTimer = 2.4;
    }

    this.updateVisuals();
  }

  private showMenu() {
    this.clearOverlay();
    this.clearRuntime();
    this.resetChapterState();

    const chassis = getChassisDefinition(this.currentChassisId);
    const ui = this.getUiText();

    this.phase = "menu";
    this.player = createPlayerState(ARENA);
    this.overheat = createOverheatState();
    this.dash = createDashState();
    this.waveIndex = 0;
    this.waveState = createWaveState();
    this.scrap = 0;
    this.runtimeClock = 0;
    this.bossSpawnedForWave = false;
    this.loadout = createEmptyLoadout(SLOT_COUNT);
    this.moduleCooldowns = Array.from({ length: SLOT_COUNT }, () => 0);
    this.lastRunUnlocks = [];
    this.directiveIds = [];
    this.directiveBonuses = computeDirectiveBonuses([]);
    this.localReviveProgress = 0;

    for (const moduleId of chassis.starterModules) {
      this.loadout = installModule(this.loadout, moduleId).layout;
    }

    this.recalculateLoadoutState(false);
    this.infoText.setText(ui.launchBayInfo);
    this.transmissionText.setText(`${getSpeakerName("Ione", this.locale)}: ${ui.launchBayTransmission}`);
    this.menuOverlay = this.createMenuOverlay();
    this.updateVisuals();
  }

  private showLaunchBriefing(chassisId: string) {
    const chassis = getChassisDefinition(chassisId);
    const stage = this.getLocalizedStage(getCampaignStageByIndex(0));
    const build = localizeBuildIdentity(getBuildIdentity(chassis.starterModules), this.locale);
    const ui = this.getUiText();

    this.currentChassisId = chassis.id;
    this.queuedChassisId = chassis.id;
    this.profile = {
      ...this.profile,
      selectedChassisId: chassis.id
    };
    this.saveProfile();
    this.phase = "briefing";
    this.soundDirector.play("ui-confirm", 0.92);
    this.loadout = createEmptyLoadout(SLOT_COUNT);
    for (const moduleId of chassis.starterModules) {
      this.loadout = installModule(this.loadout, moduleId).layout;
    }
    this.recalculateLoadoutState(false);
    this.clearOverlay();
    this.infoText.setText(ui.missionBriefInfo(stage.label));
    this.transmissionText.setText(formatTransmission(stage.transmission, this.locale));
    this.briefingOverlay = this.createBriefingOverlay(chassis.id, build.name, stage.briefing);
    this.updateVisuals();
  }

  private beginCombatRun(chassisId: string) {
    const chassis = getChassisDefinition(chassisId);
    window.dispatchEvent(new Event("orbital-foundry:run-start"));

    this.currentChassisId = chassis.id;
    this.profile = {
      ...this.profile,
      selectedChassisId: chassis.id
    };
    this.saveProfile();
    this.clearOverlay();
    this.clearRuntime();
    this.soundDirector.play("launch-start", 1);

    const basePlayer = createPlayerState(ARENA);
    const maxHull = basePlayer.maxHull + chassis.bonuses.hullBonus;
    this.player = {
      ...basePlayer,
      speed: Math.round(basePlayer.speed * chassis.bonuses.speedMultiplier),
      hull: maxHull,
      maxHull
    };
    this.overheat = createOverheatState();
    this.dash = createDashState();
    this.waveIndex = 0;
    this.waveState = createWaveState();
    this.scrap = 0;
    this.shieldRegenDelay = 0;
    this.bossSpawnedForWave = false;
    this.runtimeClock = 0;
    this.pickupSoundCooldown = 0;
    this.playerShotSoundCooldown = 0;
    this.enemyHitSoundCooldown = 0;
    this.damageSoundCooldown = 0;
    this.damageFlash = 0;
    this.killFlash = 0;
    this.heatFlash = 0;
    this.comboTimer = 0;
    this.comboCount = 0;
    this.phase = "combat";
    this.loadout = createEmptyLoadout(SLOT_COUNT);
    this.moduleCooldowns = Array.from({ length: SLOT_COUNT }, () => 0);
    this.lastRunUnlocks = [];
    this.directiveIds = [];
    this.directiveBonuses = computeDirectiveBonuses([]);

    for (const moduleId of chassis.starterModules) {
      this.loadout = installModule(this.loadout, moduleId).layout;
    }

    this.recalculateLoadoutState(false);
    this.resetChapterState();
    const startStageIndex =
      this.demoCoopState.role === "solo"
        ? 0
        : Math.max(0, CAMPAIGN_STAGES.findIndex((stage) => stage.id === this.selectedCoopStageId));
    this.beginStage(startStageIndex, { skipChapterCard: false });
    this.updateVisuals();
  }

  private resetChapterState() {
    this.waveIndex = 0;
    this.stageBreatherTimer = 0;
    this.repairNodeState = createNodeChargeState(6);
    this.gateBalanceState = createGateBalanceState();
    this.recoveryState = createRecoveryState();
    this.escortState = undefined;
    this.sequentialNodesState = undefined;
    this.holdZoneState = undefined;
    this.ignitionTowerState = createIgnitionTowerState();
  }

  private beginStage(stageIndex: number, options: { skipChapterCard?: boolean } = {}) {
    const nextIndex = Phaser.Math.Clamp(stageIndex, 0, CAMPAIGN_STAGES.length - 1);
    const stage = getCampaignStageByIndex(nextIndex);
    const stageText = this.getLocalizedStage(stage);

    this.waveIndex = nextIndex;
    this.waveState = createWaveState();
    this.bossSpawnedForWave = false;
    this.stageBreatherTimer = 0;
    this.stageKnowledgeTelemetry = createStageKnowledgeTelemetry();
    this.stageKnowledgeStageStartedAt = this.runtimeClock;
    this.latestStageKnowledgeInsight = null;
    this.resetObjectiveStateForStage(stage);
    this.infoText.setText(`${stageText.label} • ${stageText.objectiveLabel}`);
    this.transmissionText.setText(formatTransmission(stageText.transmission, this.locale));

    if (!options.skipChapterCard && this.shouldShowChapterCard(nextIndex)) {
      this.showChapterCard(stageText);
      return;
    }

    this.phase = "combat";
  }

  private getCurrentStage() {
    return getCampaignStageByIndex(this.waveIndex);
  }

  private setSelectedCoopStage(stageId: string) {
    const stage = CAMPAIGN_STAGES.find((entry) => entry.id === stageId && entry.coop?.enabled);
    if (!stage) {
      return false;
    }

    this.selectedCoopStageId = stage.id;
    return true;
  }

  private debugAddRemotePlayer(player: Partial<TeamPlayerState> & { id: string }) {
    const maxHull = player.maxHull ?? 100;
    const hull = player.hull ?? maxHull;
    const status = player.status ?? (hull > 0 && (player.isAlive ?? true) ? "alive" : "downed");
    this.remoteTeamPlayers = [
      ...this.remoteTeamPlayers.filter((entry) => entry.id !== player.id),
      {
        id: player.id,
        displayName: player.displayName ?? player.id,
        x: player.x ?? this.player.x + 36,
        y: player.y ?? this.player.y,
        hull: status === "downed" ? 0 : hull,
        maxHull,
        heat: player.heat ?? 0,
        isAlive: status === "alive",
        status,
        reviveProgress: player.reviveProgress ?? 0
      }
    ];
  }

  private debugBreakCoopDataChannelPublish() {
    const dataChannel = this.voiceConnection?.dataChannel;
    if (!dataChannel) {
      return false;
    }

    dataChannel.publishData = async () => {
      throw new Error("debug data channel publish failure");
    };
    return true;
  }

  private setVirtualMoveVector(x: number, y: number) {
    const safeX = Number.isFinite(x) ? x : 0;
    const safeY = Number.isFinite(y) ? y : 0;
    const length = Math.hypot(safeX, safeY);
    this.virtualMoveVector =
      length > 1
        ? {
            x: safeX / length,
            y: safeY / length
          }
        : {
            x: safeX,
            y: safeY
          };
  }

  private getLocalPeerId() {
    return this.demoCoopState.localPeerId ?? "host";
  }

  private createDemoPlayerPeerId(roomId: string) {
    const storageKey = `${COOP_PEER_SESSION_PREFIX}:${roomId}`;
    if (typeof window !== "undefined") {
      try {
        const existingPeerId = window.sessionStorage.getItem(storageKey);
        if (existingPeerId?.trim()) {
          return existingPeerId;
        }
      } catch {
        // Session storage can be unavailable in hardened browser contexts.
      }
    }

    const random = Math.random().toString(36).slice(2, 8);
    const peerId = `player-${Date.now().toString(36)}-${random}`;
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(storageKey, peerId);
      } catch {
        // A volatile peer id is acceptable when storage is unavailable.
      }
    }

    return peerId;
  }

  private getCurrentTeamState() {
    const localPeerId = this.getLocalPeerId();
    const localRoomPlayer = this.demoCoopState.players.find((player) => player.peerId === localPeerId);
    return createTeamState({
      localPeerId,
      players: [
        {
          id: localPeerId,
          displayName: localRoomPlayer?.displayName ?? (this.demoCoopState.role === "guest" ? "Morrow" : "K-27"),
          x: this.player.x,
          y: this.player.y,
          hull: this.player.hull,
          maxHull: this.player.maxHull,
          heat: this.overheat.heat,
          status: this.isLocalPlayerDowned() ? "downed" : "alive",
          reviveProgress: this.localReviveProgress
        },
        ...this.remoteTeamPlayers
      ]
    });
  }

  private getObjectiveParticipantCount(point: CampaignTarget) {
    return countLivingPlayersWithin(this.getCurrentTeamState(), {
      x: point.x,
      y: point.y,
      radius: point.radius
    });
  }

  private getGateParticipantCount(point: CampaignTarget) {
    const stage = this.getCurrentStage();
    const gateLandmark = stage.landmarks.find((landmark) => landmark.id === point.id && landmark.kind === "gate");

    if (!gateLandmark) {
      return this.getObjectiveParticipantCount(point);
    }

    const tolerance = 10;
    return this.getCurrentTeamState().players.filter((player) => (
      player.isAlive &&
      Math.abs(player.x - gateLandmark.x) <= gateLandmark.width / 2 + tolerance &&
      Math.abs(player.y - gateLandmark.y) <= gateLandmark.height / 2 + tolerance
    )).length;
  }

  private isAnyTeamMemberWithinObjective(point: CampaignTarget) {
    return this.getObjectiveParticipantCount(point) > 0;
  }

  private getLocalizedStage(stage = this.getCurrentStage()) {
    return localizeStage(stage, this.locale);
  }

  private getLocalizedBuildIdentity(loadout = this.loadout) {
    return localizeBuildIdentity(getBuildIdentity(loadout), this.locale);
  }

  private getModuleName(moduleId: string) {
    return localizeModuleText(moduleId, this.locale).name;
  }

  private getUiText() {
    return getUiCopy(this.locale);
  }

  private formatChapterCode(chapter: number) {
    return this.locale === "zh" ? `第${chapter}章` : `CH${chapter}`;
  }

  private getCurrentWave() {
    const wave = this.getLocalizedStage().wave;
    const tuning = this.getCurrentCoopTuning();
    return tuning
      ? {
          ...wave,
          spawnInterval: wave.spawnInterval / tuning.enemySpawnMultiplier,
          maxSpawns: Math.ceil(wave.maxSpawns * tuning.enemySpawnMultiplier)
        }
      : wave;
  }

  private getCurrentCoopTuning(stage = this.getCurrentStage()) {
    const teamSize = this.getCurrentTeamState().players.length;
    const coopActive = teamSize >= 2 && teamSize <= 3;
    return coopActive ? stage.coop ?? null : null;
  }

  private applyStageEnvironment(dt: number) {
    const stage = this.getCurrentStage();

    if (stage.hazardBandY) {
      const [safeTop, safeBottom] = stage.hazardBandY;
      if (this.player.y < safeTop || this.player.y > safeBottom) {
        this.applyPlayerDamage(7 * dt);
      }
    }
  }

  private isBlackoutActive() {
    const stage = this.getCurrentStage();

    if (!stage.blackoutPulse) {
      return false;
    }

    const cycle = stage.blackoutPulse.period;
    return this.runtimeClock / 1000 % cycle < stage.blackoutPulse.duration;
  }

  private isWithinObjectiveRadius(point: CampaignTarget) {
    return this.getGateParticipantCount(point) > 0;
  }

  private resetObjectiveStateForStage(stage: CampaignStage) {
    const objectiveTimeMultiplier = this.getCurrentCoopTuning(stage)?.objectiveTimeMultiplier ?? 1;
    this.repairNodeState = createNodeChargeState(
      stage.objective.kind === "single-node" ? stage.objective.requiredSeconds * objectiveTimeMultiplier : 6
    );
    this.gateBalanceState = createGateBalanceState(
      stage.objective.kind === "dual-balance"
        ? {
            requiredStableTime: stage.objective.requiredStableSeconds * objectiveTimeMultiplier,
            relayFillPerSecond: 1.05,
            relayDrainPerSecond: 0.42,
            minimumHealthyCharge: stage.objective.minimumHealthyCharge
          }
        : {
            requiredStableTime: 16,
            relayFillPerSecond: 1.05,
            relayDrainPerSecond: 0.42,
            minimumHealthyCharge: 1.2
          }
    );
    this.recoveryState = createRecoveryState();
    this.escortState =
      stage.objective.kind === "escort"
        ? createEscortState({ path: stage.objective.path, speed: stage.objective.speed })
        : undefined;
    this.sequentialNodesState =
      stage.objective.kind === "sequential-nodes"
        ? createSequentialNodesState(stage.objective.targets.length, stage.objective.requiredSeconds * objectiveTimeMultiplier)
        : undefined;
    this.holdZoneState =
      stage.objective.kind === "hold-zone"
        ? createHoldZoneState(stage.objective.requiredSeconds * objectiveTimeMultiplier)
        : undefined;
    this.ignitionTowerState =
      stage.id === "ignite-tower"
        ? createIgnitionTowerState({
            requiredLoadSeconds: 3.4 * objectiveTimeMultiplier,
            requiredStabilizeSeconds: 6.2 * objectiveTimeMultiplier,
            requiredIgnitionSeconds: 2.6 * objectiveTimeMultiplier
          })
        : createIgnitionTowerState();
  }

  private updateCurrentStageObjective(dt: number) {
    const stage = this.getCurrentStage();
    const objectiveMultiplier =
      this.loadoutBonuses.objectiveChargeMultiplier *
      this.directiveBonuses.objectiveChargeMultiplier *
      this.getCurrentStageKnowledgeAssistMultiplier(stage);
    const towerParticipantCount =
      stage.objective.kind === "single-node" ? this.getObjectiveParticipantCount(stage.objective.target) : 0;
    const towerInside = towerParticipantCount > 0;

    if (stage.id === "ignite-tower" && stage.objective.kind === "single-node") {
      const previousPhase = this.ignitionTowerState.phase;
      const nextState = tickIgnitionTowerState(
        this.ignitionTowerState,
        towerInside
          ? computeTeamChargeDelta({
              deltaSeconds: dt,
              playerCount: towerParticipantCount,
              baseMultiplier: objectiveMultiplier
            })
          : dt,
        {
          isInsideTowerRadius: towerInside,
          battlefieldClear: this.waveState.isComplete && this.enemies.length === 0
        }
      );

      this.ignitionTowerState = nextState;

      if (nextState.phase !== previousPhase) {
        this.handleIgnitionTowerPhaseChange(previousPhase, nextState.phase, stage.objective.target);
      }
      return;
    }

    if (stage.objective.kind === "single-node") {
      const playerCount = this.getObjectiveParticipantCount(stage.objective.target);
      const isCharging = playerCount > 0;
      const nextState = tickNodeChargeState(
        this.repairNodeState,
        isCharging
          ? computeTeamChargeDelta({
              deltaSeconds: dt,
              playerCount,
              baseMultiplier: objectiveMultiplier
            })
          : dt,
        isCharging
      );
      this.repairNodeState = nextState;
      return;
    }

    if (stage.objective.kind === "dual-balance") {
      this.gateBalanceState = tickGateBalanceState(
        this.gateBalanceState,
        dt,
        this.getGateParticipantCount(stage.objective.left) > 0,
        this.getGateParticipantCount(stage.objective.right) > 0
      );
      return;
    }

    if (stage.objective.kind === "pickup-deliver") {
      if (!this.recoveryState.isCollected && this.isWithinObjectiveRadius(stage.objective.pickup)) {
        this.recoveryState = pickUpRecoveryCore(this.recoveryState);
        this.soundDirector.play("core-pickup", 0.9);
        this.addFloatingText(stage.objective.pickup.x, stage.objective.pickup.y - 22, this.getUiText().events.memorySecured, "#ffd479");
        this.transmissionText.setText(`${getSpeakerName("Ione", this.locale)}: ${this.getUiText().events.carryMemory}`);
      }

      if (
        this.recoveryState.isCollected &&
        !this.recoveryState.isDelivered &&
        this.isWithinObjectiveRadius(stage.objective.deliver)
      ) {
        this.recoveryState = deliverRecoveredCore(this.recoveryState);
        this.soundDirector.play("stage-clear", 0.88);
        this.addFloatingText(stage.objective.deliver.x, stage.objective.deliver.y - 24, this.getUiText().events.archiveLinked, "#8cffc8");
      }

      return;
    }

    if (stage.objective.kind === "escort" && this.escortState) {
      const escortingPlayers = countLivingPlayersWithin(this.getCurrentTeamState(), {
        x: this.escortState.position.x,
        y: this.escortState.position.y,
        radius: stage.objective.escortRadius
      });
      this.escortState = tickEscortState(
        this.escortState,
        dt * computeTeamEscortMultiplier(escortingPlayers),
        escortingPlayers > 0
      );
      return;
    }

    if (stage.objective.kind === "sequential-nodes" && this.sequentialNodesState) {
      const activeTarget = stage.objective.targets[this.sequentialNodesState.activeNodeIndex];
      const playerCount = activeTarget ? this.getObjectiveParticipantCount(activeTarget) : 0;
      const isCharging = playerCount > 0;
      this.sequentialNodesState = tickSequentialNodesState(
        this.sequentialNodesState,
        isCharging
          ? computeTeamChargeDelta({
              deltaSeconds: dt,
              playerCount,
              baseMultiplier: objectiveMultiplier
            })
          : dt,
        isCharging
      );
      return;
    }

    if (stage.objective.kind === "hold-zone" && this.holdZoneState) {
      const playerCount = this.getObjectiveParticipantCount(stage.objective.target);
      const isHolding = playerCount > 0;
      this.holdZoneState = tickHoldZoneState(
        this.holdZoneState,
        isHolding
          ? computeTeamChargeDelta({
              deltaSeconds: dt,
              playerCount,
              baseMultiplier: objectiveMultiplier
            })
          : dt,
        isHolding
      );
    }
  }

  private getCurrentStageKnowledgeAssistMultiplier(stage = this.getCurrentStage()) {
    return getStageKnowledgeAssistMultiplier(this.profile.discoveredStageKnowledge, stage.id);
  }

  private recordCurrentStageKnowledgeTelemetry(dt: number) {
    const stage = this.getCurrentStage();
    const elapsedSeconds = Math.max(0, (this.runtimeClock - this.stageKnowledgeStageStartedAt) / 1000);

    if (stage.id === "restore-ring" && stage.objective.kind === "single-node") {
      const playerCount = this.getObjectiveParticipantCount(stage.objective.target);
      if (playerCount > 0) {
        const nextLowPressureSeconds =
          this.stageKnowledgeTelemetry.bestLowPressureObjectiveSeconds +
          (this.enemies.length <= 2 ? dt : 0);
        this.stageKnowledgeTelemetry = recordStageKnowledgeTelemetry(this.stageKnowledgeTelemetry, {
          firstObjectiveEntrySeconds: elapsedSeconds,
          maxEnemiesDuringObjective: this.enemies.length,
          bestLowPressureObjectiveSeconds: nextLowPressureSeconds
        });
      }
      return;
    }

    if (stage.id === "stabilize-gates" && stage.objective.kind === "dual-balance") {
      const hasLeft = this.getGateParticipantCount(stage.objective.left) > 0;
      const hasRight = this.getGateParticipantCount(stage.objective.right) > 0;
      if (hasLeft && hasRight) {
        this.stageKnowledgeTelemetry = recordStageKnowledgeTelemetry(this.stageKnowledgeTelemetry, {
          splitObjectiveSeconds: this.stageKnowledgeTelemetry.splitObjectiveSeconds + dt
        });
      }
      return;
    }

    if (stage.id === "recover-memory" && stage.objective.kind === "pickup-deliver") {
      if (this.recoveryState.isCollected && !this.recoveryState.isDelivered && this.enemies.length <= 3) {
        this.stageKnowledgeTelemetry = recordStageKnowledgeTelemetry(this.stageKnowledgeTelemetry, {
          carrierEscortSeconds: this.stageKnowledgeTelemetry.carrierEscortSeconds + dt
        });
      }
    }
  }

  private isCurrentStageObjectiveComplete() {
    const stage = this.getCurrentStage();

    if (stage.id === "ignite-tower") {
      return this.ignitionTowerState.isComplete;
    }

    if (stage.objective.kind === "single-node") {
      return this.repairNodeState.isComplete;
    }

    if (stage.objective.kind === "dual-balance") {
      return this.gateBalanceState.isComplete;
    }

    if (stage.objective.kind === "pickup-deliver") {
      return this.recoveryState.isDelivered;
    }

    if (stage.objective.kind === "escort") {
      return this.escortState?.isComplete ?? false;
    }

    if (stage.objective.kind === "sequential-nodes") {
      return this.sequentialNodesState?.isComplete ?? false;
    }

    return this.holdZoneState?.isComplete ?? false;
  }

  private isEveryTeamPlayerDown() {
    return isTeamDefeated(this.getCurrentTeamState());
  }

  private getCurrentObjectiveProgressValue() {
    const stage = this.getCurrentStage();

    if (stage.id === "ignite-tower") {
      return this.ignitionTowerState.loadProgress +
        this.ignitionTowerState.stabilizeProgress +
        this.ignitionTowerState.ignitionProgress;
    }

    if (stage.objective.kind === "single-node") {
      return this.repairNodeState.progress;
    }

    if (stage.objective.kind === "dual-balance") {
      return this.gateBalanceState.stableTime;
    }

    if (stage.objective.kind === "pickup-deliver") {
      return this.recoveryState.isDelivered ? 2 : this.recoveryState.isCollected ? 1 : 0;
    }

    if (stage.objective.kind === "escort") {
      return this.escortProgressRatio();
    }

    if (stage.objective.kind === "sequential-nodes") {
      return this.sequentialNodesState?.progress.reduce((sum, value) => sum + value, 0) ?? 0;
    }

    return this.holdZoneState?.progress ?? 0;
  }

  private getObjectiveStatusLine() {
    const stage = this.getCurrentStage();
    const objective = this.getUiText().objective;

    if (stage.id === "ignite-tower") {
      if (this.ignitionTowerState.phase === "load") {
        return objective.loadSleeves(
          this.ignitionTowerState.loadProgress.toFixed(1),
          this.ignitionTowerState.requiredLoadSeconds.toFixed(1)
        );
      }

      if (this.ignitionTowerState.phase === "stabilize") {
        return objective.towerHold(
          this.ignitionTowerState.stabilizeProgress.toFixed(1),
          this.ignitionTowerState.requiredStabilizeSeconds.toFixed(1)
        );
      }

      if (this.ignitionTowerState.phase === "ignite") {
        return objective.finalIgnition(
          this.ignitionTowerState.ignitionProgress.toFixed(1),
          this.ignitionTowerState.requiredIgnitionSeconds.toFixed(1)
        );
      }

      return objective.towerRelit;
    }

    if (stage.objective.kind === "single-node") {
      return objective.charge(
        this.repairNodeState.progress.toFixed(1),
        this.repairNodeState.requiredProgress.toFixed(0)
      );
    }

    if (stage.objective.kind === "dual-balance") {
      return objective.dualBalance(
        this.gateBalanceState.leftCharge.toFixed(1),
        this.gateBalanceState.rightCharge.toFixed(1),
        this.gateBalanceState.stableTime.toFixed(1),
        this.gateBalanceState.requiredStableTime.toFixed(0)
      );
    }

    if (stage.objective.kind === "pickup-deliver") {
      if (!this.recoveryState.isCollected) {
        return objective.locateMemory;
      }

      return this.recoveryState.isDelivered ? objective.memoryDelivered : objective.carryMemory;
    }

    if (stage.objective.kind === "escort") {
      return this.escortState
        ? objective.escort(
            Math.round(this.escortProgressRatio() * 100),
            Math.round(this.escortState.position.x),
            Math.round(this.escortState.position.y)
          )
        : objective.escortInit;
    }

    if (stage.objective.kind === "sequential-nodes") {
      const activeIndex = this.sequentialNodesState?.activeNodeIndex ?? 0;
      const progress = this.sequentialNodesState?.progress[activeIndex] ?? 0;
      const total = stage.objective.targets.length;
      return objective.node(
        Math.min(activeIndex + 1, total),
        total,
        progress.toFixed(1),
        stage.objective.requiredSeconds.toFixed(0)
      );
    }

    return objective.hold(
      this.holdZoneState?.progress.toFixed(1) ?? "0.0",
      stage.objective.requiredSeconds.toFixed(0)
    );
  }

  private getStageClearLine() {
    return this.getLocalizedStage().summaryTitle;
  }

  private celebrateStageClear() {
    const stage = this.getCurrentStage();
    const stageText = this.getLocalizedStage(stage);
    const isIgnitionClimax = stage.id === "ignite-tower";
    this.soundDirector.play(
      stage.objective.kind === "hold-zone" || isIgnitionClimax ? "boss-spawn" : "stage-clear",
      stage.objective.kind === "hold-zone" || isIgnitionClimax ? 0.96 : 0.82
    );
    this.cameras.main.shake(
      stage.objective.kind === "hold-zone" || isIgnitionClimax ? 210 : 120,
      stage.objective.kind === "hold-zone" || isIgnitionClimax ? 0.0048 : 0.0028
    );
    this.transmissionText.setText(stageText.clearTransmission);
    this.addFloatingText(this.getCelebrationAnchor().x, this.getCelebrationAnchor().y - 56, stageText.summaryTitle, `#${stage.accentColor.toString(16).padStart(6, "0")}`);
  }

  private handleIgnitionTowerPhaseChange(
    previousPhase: IgnitionTowerState["phase"],
    nextPhase: IgnitionTowerState["phase"],
    towerTarget: CampaignTarget
  ) {
    const events = this.getUiText().events;

    if (previousPhase === "load" && nextPhase === "stabilize") {
      this.infoText.setText(events.towerFueledInfo);
      this.transmissionText.setText(`${getSpeakerName("Morrow", this.locale)}: ${events.towerFueledTransmission}`);
      this.addFloatingText(towerTarget.x, towerTarget.y - 82, events.fuelSleevesLocked, "#ffd479");
      this.soundDirector.play("core-pickup", 0.86);
      return;
    }

    if (previousPhase === "stabilize" && nextPhase === "ignite") {
      this.infoText.setText(events.ignitionWindowInfo);
      this.transmissionText.setText(`${getSpeakerName("Ione", this.locale)}: ${events.ignitionWindowTransmission}`);
      this.addFloatingText(towerTarget.x, towerTarget.y - 92, events.ignitionWindow, "#8cffc8");
      this.cameras.main.shake(170, 0.0044);
      this.soundDirector.play("boss-charge", 1.04);
      return;
    }

    if (previousPhase === "ignite" && nextPhase === "complete") {
      this.infoText.setText(events.towerRelitInfo);
      this.addFloatingText(towerTarget.x, towerTarget.y - 100, events.outerRingRelit, "#edf6ff");
      this.cameras.main.flash(260, 255, 220, 180, true);
      this.soundDirector.play("stage-clear", 1.12);
    }
  }

  private getPrimaryObjectiveAnchor() {
    const objective = this.getCurrentStage().objective;

    if (objective.kind === "single-node" || objective.kind === "hold-zone") {
      return objective.target;
    }

    if (objective.kind === "dual-balance") {
      return {
        id: "balance-center",
        x: (objective.left.x + objective.right.x) / 2,
        y: (objective.left.y + objective.right.y) / 2,
        radius: 0
      };
    }

    if (objective.kind === "pickup-deliver") {
      return this.recoveryState.isCollected ? objective.deliver : objective.pickup;
    }

    if (objective.kind === "escort") {
      if (this.escortState) {
        return {
          id: "escort-cart",
          x: this.escortState.position.x,
          y: this.escortState.position.y,
          radius: objective.escortRadius
        };
      }

      const destination = objective.path[objective.path.length - 1]!;
      return {
        id: "escort-destination",
        x: destination.x,
        y: destination.y,
        radius: objective.escortRadius
      };
    }

    const activeIndex = this.sequentialNodesState?.activeNodeIndex ?? 0;
    return objective.targets[Math.min(activeIndex, objective.targets.length - 1)]!;
  }

  private applyObjectiveSabotage(dt: number) {
    const leeches = this.enemies.filter((enemy) => enemy.kind === "relay-leech");

    if (leeches.length === 0) {
      return;
    }

    const stage = this.getCurrentStage();
    const drainPerSecond = 0.9 * leeches.length;

    if (stage.id === "ignite-tower") {
      const target = stage.objective.kind === "single-node" ? stage.objective.target : null;

      if (target && leeches.some((enemy) => Phaser.Math.Distance.Between(enemy.x, enemy.y, target.x, target.y) <= target.radius + 36)) {
        if (this.ignitionTowerState.phase === "load") {
          this.ignitionTowerState = {
            ...this.ignitionTowerState,
            loadProgress: Math.max(0, this.ignitionTowerState.loadProgress - drainPerSecond * dt)
          };
        } else if (this.ignitionTowerState.phase === "stabilize") {
          this.ignitionTowerState = {
            ...this.ignitionTowerState,
            stabilizeProgress: Math.max(0, this.ignitionTowerState.stabilizeProgress - drainPerSecond * dt)
          };
        } else if (this.ignitionTowerState.phase === "ignite") {
          this.ignitionTowerState = {
            ...this.ignitionTowerState,
            ignitionProgress: Math.max(0, this.ignitionTowerState.ignitionProgress - drainPerSecond * dt)
          };
        }
      }
      return;
    }

    if (stage.objective.kind === "single-node") {
      const objective = stage.objective;
      if (leeches.some((enemy) => Phaser.Math.Distance.Between(enemy.x, enemy.y, objective.target.x, objective.target.y) <= objective.target.radius + 36)) {
        this.repairNodeState = {
          ...this.repairNodeState,
          progress: Math.max(0, this.repairNodeState.progress - drainPerSecond * dt)
        };
      }
      return;
    }

    if (stage.objective.kind === "dual-balance") {
      const objective = stage.objective;
      const leftDrains = leeches.filter((enemy) => Phaser.Math.Distance.Between(enemy.x, enemy.y, objective.left.x, objective.left.y) <= objective.left.radius + 36).length;
      const rightDrains = leeches.filter((enemy) => Phaser.Math.Distance.Between(enemy.x, enemy.y, objective.right.x, objective.right.y) <= objective.right.radius + 36).length;
      this.gateBalanceState = {
        ...this.gateBalanceState,
        leftCharge: Math.max(0, this.gateBalanceState.leftCharge - leftDrains * dt),
        rightCharge: Math.max(0, this.gateBalanceState.rightCharge - rightDrains * dt),
        stableTime:
          leftDrains > 0 || rightDrains > 0
            ? Math.max(0, this.gateBalanceState.stableTime - (leftDrains + rightDrains) * dt)
            : this.gateBalanceState.stableTime
      };
      return;
    }

    if (stage.objective.kind === "sequential-nodes" && this.sequentialNodesState) {
      const activeIndex = this.sequentialNodesState.activeNodeIndex;
      const target = stage.objective.targets[Math.min(activeIndex, stage.objective.targets.length - 1)]!;

      if (leeches.some((enemy) => Phaser.Math.Distance.Between(enemy.x, enemy.y, target.x, target.y) <= target.radius + 36)) {
        const progress = [...this.sequentialNodesState.progress];
        progress[activeIndex] = Math.max(0, progress[activeIndex]! - drainPerSecond * dt);
        this.sequentialNodesState = {
          ...this.sequentialNodesState,
          progress
        };
      }
      return;
    }

    if (stage.objective.kind === "hold-zone" && this.holdZoneState) {
      const objective = stage.objective;
      if (leeches.some((enemy) => Phaser.Math.Distance.Between(enemy.x, enemy.y, objective.target.x, objective.target.y) <= objective.target.radius + 36)) {
        this.holdZoneState = {
          ...this.holdZoneState,
          progress: Math.max(0, this.holdZoneState.progress - drainPerSecond * dt)
        };
      }
    }
  }

  private escortProgressRatio() {
    if (!this.escortState) {
      return 0;
    }

    const path = this.escortState.path;
    let total = 0;
    for (let index = 1; index < path.length; index += 1) {
      total += Phaser.Math.Distance.Between(path[index - 1]!.x, path[index - 1]!.y, path[index]!.x, path[index]!.y);
    }

    const currentDistance = Phaser.Math.Distance.Between(path[0]!.x, path[0]!.y, this.escortState.position.x, this.escortState.position.y);
    return total <= 0 ? 0 : Phaser.Math.Clamp(currentDistance / total, 0, 1);
  }

  private getCelebrationAnchor() {
    const stage = this.getCurrentStage();
    const objective = stage.objective;

    if (objective.kind === "single-node" || objective.kind === "hold-zone") {
      return objective.target;
    }

    if (objective.kind === "dual-balance") {
      return {
        id: "center",
        x: (objective.left.x + objective.right.x) / 2,
        y: objective.left.y,
        radius: 0
      };
    }

    if (objective.kind === "pickup-deliver") {
      return objective.deliver;
    }

    if (objective.kind === "escort") {
      return {
        id: "escort",
        x: this.escortState?.position.x ?? objective.path[objective.path.length - 1]!.x,
        y: this.escortState?.position.y ?? objective.path[objective.path.length - 1]!.y,
        radius: 0
      };
    }

    const activeTarget = objective.targets[objective.targets.length - 1]!;
    return activeTarget;
  }

  private clearRuntime() {
    for (const enemy of this.enemies) {
      this.destroyEnemy(enemy);
    }

    for (const projectile of this.projectiles) {
      projectile.sprite.destroy();
    }

    for (const projectile of this.enemyProjectiles) {
      projectile.sprite.destroy();
    }

    for (const scrap of this.scrapDrops) {
      scrap.sprite.destroy();
    }

    for (const corpse of this.corpses) {
      corpse.sprite.destroy();
    }

    for (const decal of this.combatDecals) {
      decal.sprite.destroy();
    }

    this.enemies = [];
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.scrapDrops = [];
    this.corpses = [];
    this.combatDecals = [];
    this.nextEnemyId = 0;
    this.localReviveProgress = 0;
    this.guestAppliedSnapshot = createEmptyGuestAppliedSnapshotState();
    this.publishedCoopResultKey = null;
    this.appliedCoopResultKey = null;
  }

  private clearOverlay() {
    this.menuOverlay?.destroy(true);
    this.briefingOverlay?.destroy(true);
    this.chapterCardOverlay?.destroy(true);
    this.draftOverlay?.destroy(true);
    this.summaryOverlay?.destroy(true);
    this.settingsOverlay?.destroy(true);
    this.onboardingOverlay?.destroy(true);
    this.menuOverlay = undefined;
    this.briefingOverlay = undefined;
    this.chapterCardOverlay = undefined;
    this.draftOverlay = undefined;
    this.summaryOverlay = undefined;
    this.settingsOverlay = undefined;
    this.onboardingOverlay = undefined;
    this.draftOffers = [];
    this.activeChapterCard = null;
  }

  private loadProfile() {
    try {
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);

      if (!raw) {
        return createInitialProfile();
      }

      return sanitizeProfile(JSON.parse(raw));
    } catch {
      return createInitialProfile();
    }
  }

  private saveProfile() {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage errors in private browsing or restricted environments.
    }
  }

  private ensureArtFrame(frameId: ArtFrameId) {
    const frame = ART_FRAMES[frameId];
    const texture = this.textures.get(ART_SHEET_KEY);

    if (!texture.has(frame.name)) {
      texture.add(frame.name, 0, frame.x, frame.y, frame.width, frame.height);
    }

    return frame.name;
  }

  private addArtFrame(
    x: number,
    y: number,
    frameId: ArtFrameId,
    width: number,
    height: number,
    alpha = 1
  ) {
    return this.add
      .image(x, y, ART_SHEET_KEY, this.ensureArtFrame(frameId))
      .setDisplaySize(width, height)
      .setAlpha(alpha);
  }

  private createBuildingDecals() {
    return [
      this.add
        .image(114, 248, GENERATED_ASSETS.buildingReactor.key)
        .setDisplaySize(152, 180)
        .setAlpha(0.34)
        .setDepth(-1.45)
        .setBlendMode(Phaser.BlendModes.SCREEN),
      this.add
        .image(515, 270, GENERATED_ASSETS.buildingGantry.key)
        .setDisplaySize(176, 246)
        .setAlpha(0.24)
        .setDepth(-1.45)
        .setBlendMode(Phaser.BlendModes.SCREEN),
      this.add
        .image(816, 158, GENERATED_ASSETS.buildingTiles.key)
        .setDisplaySize(108, 110)
        .setAlpha(0.26)
        .setDepth(-1.45)
        .setBlendMode(Phaser.BlendModes.SCREEN)
    ];
  }

  private getLandmarkArtSprite(index: number) {
    if (!this.landmarkArtSprites[index]) {
      this.landmarkArtSprites[index] = this.add
        .image(0, 0, GENERATED_ASSETS.repairNode.key)
        .setVisible(false)
        .setDepth(-0.72);
    }

    return this.landmarkArtSprites[index]!;
  }

  private getCoverArtSprite(index: number) {
    if (!this.coverArtSprites[index]) {
      this.coverArtSprites[index] = this.add
        .image(0, 0, GENERATED_ASSETS.propCoverBaffle.key)
        .setVisible(false)
        .setDepth(-0.66);
    }

    return this.coverArtSprites[index]!;
  }

  private getLandmarkAssetId(landmark: CampaignStage["landmarks"][number]): GeneratedAssetId {
    const directAsset = LANDMARK_ASSET_BY_ID[landmark.id];

    if (directAsset) {
      return directAsset;
    }

    if (landmark.kind === "gate" && landmark.id.includes("right")) {
      return "propTransferGateRight";
    }

    return LANDMARK_ASSET_BY_KIND[landmark.kind];
  }

  private getLandmarkArtLayout(landmark: CampaignStage["landmarks"][number], assetId: GeneratedAssetId) {
    if (assetId === "propSyncBridge") {
      return { width: landmark.width * 1.08, height: Math.max(34, landmark.width * 0.18), y: landmark.y, alpha: 0.88 };
    }

    if (assetId === "propFurnaceRails") {
      return { width: landmark.width * 1.18, height: Math.max(58, landmark.width * 0.24), y: landmark.y, alpha: 0.9 };
    }

    if (assetId === "propTransferGateLeft" || assetId === "propTransferGateRight") {
      return {
        width: landmark.width * 1.45,
        height: landmark.height * 1.45,
        y: landmark.y,
        alpha: 0.94
      };
    }

    if (assetId === "propIgnitionTower") {
      return {
        width: landmark.width * 1.24,
        height: landmark.height * 1.52,
        y: landmark.y + 6,
        alpha: 0.94
      };
    }

    if (assetId === "propMemoryShelves") {
      return {
        width: landmark.width * 1.18,
        height: landmark.height * 1.22,
        y: landmark.y,
        alpha: 0.9
      };
    }

    if (assetId === "propAshWell") {
      const size = Math.max(landmark.width, landmark.height) * 1.45;
      return { width: size, height: size, y: landmark.y, alpha: 0.94 };
    }

    if (assetId === "propArchiveLift") {
      return {
        width: landmark.width * 1.48,
        height: landmark.height * 1.5,
        y: landmark.y,
        alpha: 0.92
      };
    }

    if (assetId === "propRelayStation") {
      return {
        width: landmark.width * 1.18,
        height: landmark.height * 1.46,
        y: landmark.y,
        alpha: 0.9
      };
    }

    if (assetId === "propCoverBaffle" || assetId === "propCoverBarricade") {
      return {
        width: landmark.width * 1.2,
        height: landmark.height * 1.24,
        y: landmark.y,
        alpha: 0.86
      };
    }

    return {
      width: landmark.width * 1.18,
      height: landmark.height * 1.32,
      y: landmark.y + 8,
      alpha: 0.82
    };
  }

  private syncStageArtSprites() {
    const visible = this.phase === "combat" || this.phase === "draft";

    if (!visible) {
      for (const sprite of this.landmarkArtSprites) {
        sprite.setVisible(false);
      }
      for (const sprite of this.coverArtSprites) {
        sprite.setVisible(false);
      }
      return;
    }

    const stage = this.getCurrentStage();
    const stageAlpha = this.phase === "draft" ? 0.52 : 1;

    stage.landmarks.forEach((landmark, index) => {
      const assetId = this.getLandmarkAssetId(landmark);
      const asset = GENERATED_ASSETS[assetId];
      const layout = this.getLandmarkArtLayout(landmark, assetId);
      const sprite = this.getLandmarkArtSprite(index);
      const bob = Math.sin(this.runtimeClock * 0.003 + index * 1.7) * (landmark.kind === "tower" ? 1.2 : 0.4);

      sprite
        .setVisible(true)
        .setTexture(asset.key)
        .setPosition(landmark.x, layout.y + bob)
        .setDisplaySize(layout.width, layout.height)
        .setAlpha(layout.alpha * stageAlpha)
        .setRotation(0);
    });

    for (let index = stage.landmarks.length; index < this.landmarkArtSprites.length; index += 1) {
      this.landmarkArtSprites[index]?.setVisible(false);
    }

    const coverZones = this.getStageCoverZones().filter((zone) => !zone.id.startsWith("landmark-"));

    coverZones.forEach((zone, index) => {
      const isFurnace = zone.id.includes("furnace") || zone.id.includes("blockade") || zone.id.includes("clamp");
      const asset = isFurnace ? GENERATED_ASSETS.propCoverBarricade : GENERATED_ASSETS.propCoverBaffle;
      const sprite = this.getCoverArtSprite(index);

      sprite
        .setVisible(true)
        .setTexture(asset.key)
        .setPosition(zone.x, zone.y)
        .setDisplaySize(zone.width * 1.15, zone.height * 1.06)
        .setAlpha(0.84 * stageAlpha)
        .setRotation(zone.id.includes("right") ? Math.PI : 0);
    });

    for (let index = coverZones.length; index < this.coverArtSprites.length; index += 1) {
      this.coverArtSprites[index]?.setVisible(false);
    }
  }

  private createRuntimeAnimations() {
    if (!this.anims.exists(ANIM_KEYS.playerFlight)) {
      this.anims.create({
        key: ANIM_KEYS.playerFlight,
        frames: this.anims.generateFrameNumbers(SPRITE_SHEETS.playerFlight.key, { start: 0, end: 7 }),
        frameRate: 14,
        repeat: -1
      });
    }

    if (!this.anims.exists(ANIM_KEYS.scrapDroneFlight)) {
      this.anims.create({
        key: ANIM_KEYS.scrapDroneFlight,
        frames: this.anims.generateFrameNumbers(SPRITE_SHEETS.enemyScrapDrone.key, { start: 0, end: 5 }),
        frameRate: 10,
        repeat: -1
      });
    }

    if (!this.anims.exists(ANIM_KEYS.relayLeechFloat)) {
      this.anims.create({
        key: ANIM_KEYS.relayLeechFloat,
        frames: this.anims.generateFrameNumbers(SPRITE_SHEETS.enemyRelayLeech.key, { start: 0, end: 5 }),
        frameRate: 8,
        repeat: -1
      });
    }

    if (!this.anims.exists(ANIM_KEYS.crusherIdle)) {
      this.anims.create({
        key: ANIM_KEYS.crusherIdle,
        frames: this.anims.generateFrameNumbers(SPRITE_SHEETS.enemyCrusher.key, { start: 0, end: 5 }),
        frameRate: 7,
        repeat: -1
      });
    }

    if (!this.anims.exists(ANIM_KEYS.enemyDeathBurst)) {
      this.anims.create({
        key: ANIM_KEYS.enemyDeathBurst,
        frames: this.anims.generateFrameNumbers(SPRITE_SHEETS.enemyDeathBurst.key, { start: 0, end: 6 }),
        frameRate: 18,
        repeat: 0
      });
    }
  }

  private createMenuOverlay() {
    const overlay = this.add.container(0, 0);
    const ui = this.getUiText();
    overlay.setDepth(25);
    overlay.add(addPanelFrame(this, ARENA.width / 2, ARENA.height / 2, 920, 458, {
      fill: UI_ART.ink,
      alpha: 0.95,
      hotLine: UI_ART.panelGold
    }));
    overlay.add(
      this.add
        .image(176, 252, GENERATED_ASSETS.playerPortrait.key)
        .setDisplaySize(170, 192)
        .setAlpha(0.38)
        .setBlendMode(Phaser.BlendModes.SCREEN)
    );
    overlay.add(this.add.image(720, 152, GENERATED_ASSETS.hudPanel.key).setDisplaySize(360, 66).setAlpha(0.72));
    overlay.add(this.add.rectangle(ARENA.width / 2, 78, 740, 44, 0x10283b, 0.34));

    overlay.add(
      this.add
        .text(ARENA.width / 2, 102, ui.menu.title, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "36px",
          color: "#edf6ff"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 138, ui.menu.subtitle, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "16px",
          color: "#8cffc8"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 164, ui.menu.prompt, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#8cffc8"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 192, ui.menu.coOp.hint, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#98b6d0",
          align: "center",
          wordWrap: { width: 720 }
        })
        .setOrigin(0.5)
    );

    const nextUnlock = getNextUnlock(this.profile);
    const nextUnlockText = nextUnlock
      ? ui.menu.nextUnlock(this.getModuleName(nextUnlock.moduleId), nextUnlock.remaining)
      : ui.menu.allUnlocked;
    const chapterLedgerLine = [1, 2, 3, 4]
      .map((chapter) => {
        const entry = this.profile.chapterLedger[chapter];
        return `${this.formatChapterCode(chapter)} ${entry.victories}/${entry.attempts}`;
      })
      .join(" • ");

    overlay.add(
      this.add
        .text(ARENA.width / 2, 220, ui.menu.career(this.profile.lifetimeScrap, this.profile.bestScrap, nextUnlockText), {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#98b6d0",
          align: "center",
          wordWrap: { width: 720 }
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 238, ui.menu.ledger(chapterLedgerLine), {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "12px",
          color: "#ffd479",
          align: "center",
          wordWrap: { width: 700 }
        })
        .setOrigin(0.5)
    );

    const recentArchive = this.profile.attemptLog.slice(0, 3);
    const archiveText =
      recentArchive.length > 0
        ? recentArchive
            .map(
              (entry, index) =>
                `${index + 1}. ${this.formatChapterCode(entry.chapter)} ${entry.stageLabel} • ${entry.result === "victory" ? ui.menu.held : ui.menu.lost} • ${entry.buildName}`
            )
            .join("\n")
        : ui.menu.noRecords;

    overlay.add(addPanelFrame(this, ARENA.width / 2, 450, 668, 58, {
      fill: UI_ART.panelRaised,
      alpha: 0.86,
      hotLine: UI_ART.panelGold
    }));
    overlay.add(
      this.add
        .text(ARENA.width / 2, 418, ui.menu.recentRecords, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#ffd479"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 450, archiveText, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "11px",
          color: "#d7e6f4",
          align: "center",
          wordWrap: { width: 620 },
          lineSpacing: 3
        })
        .setOrigin(0.5)
    );

    CHASSIS_DEFINITIONS.forEach((chassis, index) => {
      const chassisText = localizeChassis(chassis, this.locale);
      const x = 190 + index * 258;
      const y = 328;
      const starterBuild = localizeBuildIdentity(getBuildIdentity(chassis.starterModules), this.locale);
      const selected = chassis.id === this.currentChassisId;
      const card = this.add.rectangle(x, y, 220, 148, 0x102030, 0.95).setStrokeStyle(
        2,
        selected ? 0x8cffc8 : 0x31526a,
        0.9
      );

      card.setInteractive({ useHandCursor: true });
      card.on("pointerdown", () => this.showLaunchBriefing(chassis.id));

      const bonusLines = [
        chassis.bonuses.hullBonus > 0 ? `+${chassis.bonuses.hullBonus} ${ui.menu.bonuses.hull}` : null,
        chassis.bonuses.shieldBonus > 0 ? `+${chassis.bonuses.shieldBonus} ${ui.menu.bonuses.shield}` : null,
        chassis.bonuses.speedMultiplier !== 1
          ? `${Math.round((chassis.bonuses.speedMultiplier - 1) * 100)}% ${ui.menu.bonuses.speed}`
          : null,
        chassis.bonuses.scrapGainMultiplier !== 1
          ? `+${Math.round((chassis.bonuses.scrapGainMultiplier - 1) * 100)}% ${ui.menu.bonuses.scrap}`
          : null,
        chassis.bonuses.coolRateMultiplier !== 1
          ? `+${Math.round((chassis.bonuses.coolRateMultiplier - 1) * 100)}% ${ui.menu.bonuses.vent}`
          : null
      ]
        .filter((entry): entry is string => Boolean(entry))
        .join(" • ");

      overlay.add([
        addPanelFrame(this, x, y, 232, 160, {
          fill: selected ? 0x123046 : UI_ART.panelRaised,
          alpha: selected ? 0.72 : 0.46,
          hotLine: selected ? UI_ART.panelHot : UI_ART.panelLine
        }),
        card,
        this.add.circle(x - 84, y - 52, 12, selected ? 0x8cffc8 : 0x31526a, 0.72),
        this.add.rectangle(x - 84, y - 52, 18, 4, 0x06111a, 0.78),
        this.add
          .text(x, y - 42, `${index + 1}. ${chassisText.name}`, {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "19px",
            color: "#edf6ff",
            align: "center",
            wordWrap: { width: 186 }
          })
          .setOrigin(0.5),
        this.add
          .text(x, y - 8, chassisText.summary, {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "13px",
            color: "#98b6d0",
            align: "center",
            wordWrap: { width: 184 }
          })
          .setOrigin(0.5),
        this.add
          .text(x, y + 24, `${ui.menu.start}: ${chassis.starterModules.map((moduleId) => this.getModuleName(moduleId)).join(" + ")}`, {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "12px",
            color: "#8cffc8",
            align: "center",
            wordWrap: { width: 184 }
          })
          .setOrigin(0.5),
        this.add
          .text(x, y + 48, bonusLines || ui.menu.balanced, {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "11px",
            color: "#d7e6f4",
            align: "center",
            wordWrap: { width: 184 }
          })
          .setOrigin(0.5),
        this.add
          .text(x, y + 68, `${ui.menu.pattern}: ${starterBuild.name}`, {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "11px",
            color: "#ffd479",
            align: "center",
            wordWrap: { width: 184 }
          })
          .setOrigin(0.5)
      ]);
    });

    return overlay;
  }

  private createBriefingOverlay(chassisId: string, buildName: string, stageBriefing: string) {
    const overlay = this.add.container(0, 0);
    const chassis = getChassisDefinition(chassisId);
    const chassisText = localizeChassis(chassis, this.locale);
    const stage = this.getLocalizedStage(getCampaignStageByIndex(0));
    const latestAttempt = this.profile.attemptLog[0];
    const ui = this.getUiText();

    overlay.setDepth(28);
    overlay.add(addPanelFrame(this, ARENA.width / 2, ARENA.height / 2, 700, 360, {
      fill: UI_ART.ink,
      alpha: 0.95,
      hotLine: UI_ART.panelGold
    }));
    overlay.add(addPanelFrame(this, ARENA.width / 2, 152, 612, 86, {
      fill: UI_ART.panelRaised,
      alpha: 0.9
    }));
    overlay.add(
      this.add
        .text(ARENA.width / 2, 108, ui.briefing.title, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "30px",
          color: "#edf6ff"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 150, `${stage.label} • ${stage.objectiveLabel}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "16px",
          color: "#8cffc8"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 176, stageBriefing, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#d7e6f4",
          wordWrap: { width: 560 },
          align: "center"
        })
        .setOrigin(0.5)
    );

    overlay.add(addPanelFrame(this, 252, 274, 252, 122, {
      fill: UI_ART.panelRaised,
      alpha: 0.86,
      hotLine: UI_ART.panelGold
    }));
    overlay.add(
      this.add
        .image(252, 292, GENERATED_ASSETS.playerPortrait.key)
        .setDisplaySize(132, 148)
        .setAlpha(0.26)
        .setBlendMode(Phaser.BlendModes.SCREEN)
    );
    overlay.add(
      this.add
        .text(252, 228, `${chassisText.name} • ${buildName}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#ffd479",
          align: "center",
          wordWrap: { width: 220 }
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(252, 278, `${chassisText.summary}\n${ui.briefing.starter}: ${chassis.starterModules.map((moduleId) => this.getModuleName(moduleId)).join(" + ")}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "12px",
          color: "#d7e6f4",
          align: "center",
          wordWrap: { width: 214 },
          lineSpacing: 3
        })
        .setOrigin(0.5)
    );

    overlay.add(addPanelFrame(this, 596, 274, 252, 122, {
      fill: UI_ART.panelRaised,
      alpha: 0.86
    }));
    overlay.add(this.addArtFrame(596, 296, "enemyLineup", 228, 104, 0.34).setBlendMode(Phaser.BlendModes.SCREEN));
    overlay.add(
      this.add
        .text(596, 228, ui.briefing.archiveContext, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#ffd479"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(
          596,
          278,
          latestAttempt
            ? `${latestAttempt.stageLabel} • ${latestAttempt.result === "victory" ? ui.menu.held : ui.menu.lost}\n${latestAttempt.archiveLine}`
            : ui.briefing.noPrevious,
          {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "12px",
            color: "#d7e6f4",
            align: "center",
            wordWrap: { width: 214 },
            lineSpacing: 3
          }
        )
        .setOrigin(0.5)
    );

    overlay.add(addActionButton(
      this,
      ARENA.width / 2,
      390,
      192,
      52,
      ui.briefing.launch,
      () => this.beginCombatRun(chassisId),
      GENERATED_ASSETS.uiButtonLaunch.key
    ));

    return overlay;
  }

  private shouldShowChapterCard(stageIndex: number) {
    return stageIndex === 0 || getCampaignStageByIndex(stageIndex - 1).chapter !== getCampaignStageByIndex(stageIndex).chapter;
  }

  private showChapterCard(stage: CampaignStage) {
    this.clearOverlay();
    this.phase = "chapter-card";
    this.chapterCardTimer = 1.8;
    const ui = this.getUiText();
    this.activeChapterCard = {
      chapter: stage.chapter,
      title: stage.chapterTitle,
      headline: stage.heroLabel,
      body: stage.briefing
    };

    const overlay = this.add.container(0, 0);
    overlay.setDepth(29);
    overlay.add(addPanelFrame(this, ARENA.width / 2, ARENA.height / 2, 720, 340, {
      fill: UI_ART.ink,
      alpha: 0.95,
      hotLine: stage.accentColor
    }));
    overlay.add(addPanelFrame(this, ARENA.width / 2, ARENA.height / 2, 632, 254, {
      fill: UI_ART.panelRaised,
      alpha: 0.86,
      hotLine: stage.accentColor
    }));
    overlay.add(this.add.circle(ARENA.width / 2, 128, 24, stage.accentColor, 0.12).setStrokeStyle(1, stage.accentColor, 0.72));
    overlay.add(
      this.add
        .text(ARENA.width / 2, 156, ui.chapter.label(stage.chapter), {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#8cffc8",
          letterSpacing: 3
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 190, stage.chapterTitle, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "40px",
          color: "#edf6ff"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 230, stage.label, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "16px",
          color: "#ffd479"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 272, `${stage.heroLabel}\n${stage.briefing}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#d7e6f4",
          align: "center",
          wordWrap: { width: 500 },
          lineSpacing: 4
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 366, ui.chapter.deploy, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#8cffc8"
        })
        .setOrigin(0.5)
    );

    this.chapterCardOverlay = overlay;
  }

  private dismissChapterCard() {
    this.chapterCardOverlay?.destroy(true);
    this.chapterCardOverlay = undefined;
    this.chapterCardTimer = 0;
    this.phase = "combat";
    const stage = this.getLocalizedStage();
    this.infoText.setText(`${stage.label} • ${stage.objectiveLabel}`);
    this.transmissionText.setText(formatTransmission(stage.transmission, this.locale));
    this.showOnboardingIfNeeded();
  }

  private handleMenuInput() {
    if (Phaser.Input.Keyboard.JustDown(this.keys.one)) {
      this.showLaunchBriefing(CHASSIS_DEFINITIONS[0]?.id ?? "striker-frame");
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.two)) {
      this.showLaunchBriefing(CHASSIS_DEFINITIONS[1]?.id ?? "bulwark-frame");
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.three)) {
      this.showLaunchBriefing(CHASSIS_DEFINITIONS[2]?.id ?? "reclaimer-frame");
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.enter)) {
      this.showLaunchBriefing(this.currentChassisId);
    }
  }

  private handleBriefingInput() {
    if (Phaser.Input.Keyboard.JustDown(this.keys.enter)) {
      this.beginCombatRun(this.queuedChassisId);
    }
  }

  private handleChapterCard(dt: number) {
    this.chapterCardTimer = Math.max(0, this.chapterCardTimer - dt);

    if (Phaser.Input.Keyboard.JustDown(this.keys.enter) || this.chapterCardTimer === 0) {
      this.dismissChapterCard();
    }
  }

  private readMovementVector() {
    const x =
      (this.keys.right.isDown || this.keys.altRight.isDown ? 1 : 0) -
      (this.keys.left.isDown || this.keys.altLeft.isDown ? 1 : 0);
    const y =
      (this.keys.down.isDown || this.keys.altDown.isDown ? 1 : 0) -
      (this.keys.up.isDown || this.keys.altUp.isDown ? 1 : 0);

    const keyboardVector = { x, y };
    const keyboardMagnitude = Math.hypot(keyboardVector.x, keyboardVector.y);
    const virtualMagnitude = Math.hypot(this.virtualMoveVector.x, this.virtualMoveVector.y);
    return virtualMagnitude > keyboardMagnitude ? this.virtualMoveVector : keyboardVector;
  }

  private handleDashInput(movement: { x: number; y: number }) {
    const virtualDashJustPressed = this.virtualDashPressed && !this.virtualDashWasPressed;
    this.virtualDashWasPressed = this.virtualDashPressed;

    if (!Phaser.Input.Keyboard.JustDown(this.keys.space) && !virtualDashJustPressed) {
      return;
    }

    const previousDash = this.dash;
    const facingDirection = {
      x: Math.cos(this.playerFacingAngle - Math.PI / 2),
      y: Math.sin(this.playerFacingAngle - Math.PI / 2)
    };
    this.dash = startDash(this.dash, movement, facingDirection);

    if (this.dash === previousDash) {
      return;
    }

    this.addImpactBurst(this.player.x, this.player.y, 0x8cffc8, 34);
    this.soundDirector.play("draft-select", 0.28);
  }

  private createEnemyShape(kind: keyof typeof ENEMY_ARCHETYPES, x: number, y: number) {
    const color = ENEMY_ARCHETYPES[kind].color;
    return createEnemySilhouette(this, kind, x, y, color).setVisible(false).setAlpha(0);
  }

  private createEnemyArt(kind: keyof typeof ENEMY_ARCHETYPES, x: number, y: number, radius: number) {
    const sheet = SPRITE_SHEETS[ENEMY_SHEET_BY_KIND[kind]];
    const sprite = this.add.sprite(x, y, sheet.key).setAlpha(0.94);
    const size = this.getEnemyArtSize(kind, radius);

    sprite.setDisplaySize(size.width, size.height);
    sprite.play(ENEMY_ANIM_BY_KIND[kind]);

    if (kind === "relay-leech" || kind === "shard-caster") {
      sprite.setBlendMode(Phaser.BlendModes.SCREEN);
    }

    return sprite;
  }

  private getNearestLivingTeamPlayer(point: { x: number; y: number }) {
    return getNearestLivingPlayer(this.getCurrentTeamState(), point) ?? this.getCurrentTeamState().players[0]!;
  }

  private getTeamPlayerRadius(playerId: string) {
    return playerId === this.getLocalPeerId() ? this.player.radius : 16;
  }

  private isLocalPlayerDowned() {
    return this.player.hull <= 0;
  }

  private isConfirmHeld() {
    return this.keys.enter.isDown || this.virtualConfirmPressed;
  }

  private applyTeamPlayerDamage(playerId: string, amount: number) {
    if (playerId === this.getLocalPeerId()) {
      this.applyPlayerDamage(amount);
      return;
    }

    this.remoteTeamPlayers = this.remoteTeamPlayers.map((player) =>
      player.id === playerId ? this.damageRemotePlayer(player, amount) : player
    );
  }

  private damageRemotePlayer(player: TeamPlayerState, amount: number): TeamPlayerState {
    const hull = Math.max(0, player.hull - amount);
    const status = hull > 0 && player.status !== "downed" ? "alive" : "downed";
    return {
      ...player,
      hull: status === "downed" ? 0 : hull,
      isAlive: status === "alive",
      status,
      reviveProgress: status === "downed" ? 0 : player.reviveProgress
    };
  }

  private updateTeamRevives(dt: number) {
    const activeReviverIds = [
      this.isConfirmHeld() ? this.getLocalPeerId() : null,
      ...[...this.coopRemoteInputs.entries()]
        .filter(([, action]) => action.confirm)
        .map(([playerId]) => playerId)
    ].filter((playerId): playerId is string => Boolean(playerId));
    const previous = this.getCurrentTeamState();
    const next = tickTeamRevives(previous, {
      deltaSeconds: dt,
      activeReviverIds,
      radius: TEAM_REVIVE_RADIUS
    });

    this.applyTeamStateReviveResult(previous, next);
  }

  private applyTeamStateReviveResult(previous: ReturnType<GameScene["getCurrentTeamState"]>, next: ReturnType<GameScene["getCurrentTeamState"]>) {
    const localPeerId = this.getLocalPeerId();
    const local = next.players.find((player) => player.id === localPeerId);
    if (local) {
      this.player.hull = local.hull;
      this.localReviveProgress = local.reviveProgress;
    }

    this.remoteTeamPlayers = this.remoteTeamPlayers.map((player) => {
      const nextPlayer = next.players.find((entry) => entry.id === player.id);
      if (!nextPlayer) {
        return player;
      }

      const wasDowned = previous.players.find((entry) => entry.id === player.id)?.status === "downed";
      if (wasDowned && nextPlayer.status === "alive") {
        this.addFloatingText(nextPlayer.x, nextPlayer.y - 32, "REVIVED", "#8cffc8");
        this.soundDirector.play("ui-confirm", 0.72);
      }

      return {
        ...player,
        hull: nextPlayer.hull,
        isAlive: nextPlayer.isAlive,
        status: nextPlayer.status,
        reviveProgress: nextPlayer.reviveProgress
      };
    });
  }

  private getEnemyArtSize(kind: keyof typeof ENEMY_ARCHETYPES, radius: number) {
    if (kind === "relay-leech" || kind === "shard-caster") {
      return { width: radius * 4.6, height: radius * 5.7 };
    }

    if (kind === "crusher" || kind === "siege-priest" || kind === "forge-warden") {
      return { width: radius * 5.1, height: radius * 4.7 };
    }

    return { width: radius * 5.2, height: radius * 4.2 };
  }

  private syncEnemyArt(enemy: EnemyRuntime, steering: { x: number; y: number }, hpRatio: number) {
    const baseScale =
      enemy.kind === "forge-warden" && enemy.bossPhase === 2
        ? 1.14
        : enemy.kind === "siege-priest" && hpRatio <= 0.45
          ? 1.08
          : 1;
    const size = this.getEnemyArtSize(enemy.kind, enemy.radius);
    const chargeProgress = enemy.pendingAttack
      ? Phaser.Math.Clamp(1 - enemy.pendingAttack.timer / enemy.pendingAttack.duration, 0, 1)
      : 0;
    const chargeScale = enemy.pendingAttack
      ? 1 + chargeProgress * 0.14 + Math.sin(this.runtimeClock * 0.048) * 0.025
      : 1;
    const hitScale = enemy.hitFlashTimer > 0 ? 1 + enemy.hitFlashTimer * 1.6 : 1;
    const kickScale = enemy.attackKickTimer > 0 ? 1 + enemy.attackKickTimer * 0.72 : 1;
    const scale = baseScale * chargeScale * hitScale * kickScale;
    const jitter = enemy.pendingAttack
      ? Math.sin(this.runtimeClock * 0.075 + enemy.radius) * chargeProgress * 2.2
      : 0;

    enemy.artSprite
      .setPosition(enemy.x + jitter, enemy.y - Math.abs(jitter) * 0.35)
      .setDisplaySize(size.width * scale, size.height * scale)
      .setAlpha(enemy.pendingAttack ? 1 : enemy.burnTimer > 0 || enemy.hitFlashTimer > 0 ? 1 : 0.94);

    if (steering.x !== 0 || steering.y !== 0) {
      const angle = Math.atan2(steering.y, steering.x);
      enemy.artSprite.setRotation(
        enemy.kind === "crusher" || enemy.kind === "siege-priest" || enemy.kind === "forge-warden"
          ? angle * 0.08 + jitter * 0.005
          : angle + jitter * 0.01
      );
    }

    if (enemy.hitFlashTimer > 0) {
      enemy.artSprite.setTint(0xffffff);
    } else if (enemy.pendingAttack) {
      enemy.artSprite.setTint(enemy.pendingAttack.plan.color);
    } else if (enemy.burnTimer > 0) {
      enemy.artSprite.setTint(0xffd1a3);
    } else {
      enemy.artSprite.clearTint();
    }
  }

  private destroyEnemy(enemy: EnemyRuntime) {
    enemy.sprite.destroy();
    enemy.artSprite.destroy();
  }

  private spawnEnemy(kind: keyof typeof ENEMY_ARCHETYPES) {
    const archetype = ENEMY_ARCHETYPES[kind];
    const enemyHealthMultiplier = this.getCurrentCoopTuning()?.enemyHealthMultiplier ?? 1;
    const enemyHull = Math.ceil(archetype.hp * enemyHealthMultiplier);
    const side = Phaser.Math.Between(0, 3);
    const margin = 18;
    let x = 0;
    let y = 0;

    if (kind === "forge-warden") {
      x = ARENA.width / 2;
      y = 78;
    } else if (side === 0) {
      x = Phaser.Math.Between(margin, ARENA.width - margin);
      y = margin;
    } else if (side === 1) {
      x = ARENA.width - margin;
      y = Phaser.Math.Between(margin, ARENA.height - margin);
    } else if (side === 2) {
      x = Phaser.Math.Between(margin, ARENA.width - margin);
      y = ARENA.height - margin;
    } else {
      x = margin;
      y = Phaser.Math.Between(margin, ARENA.height - margin);
    }

    const sprite = this.createEnemyShape(kind, x, y);
    const artSprite = this.createEnemyArt(kind, x, y, archetype.radius);

    this.enemies.push({
      id: `enemy-${this.nextEnemyId}`,
      kind,
      x,
      y,
      hp: enemyHull,
      maxHp: enemyHull,
      radius: archetype.radius,
      speed: archetype.speed,
      touchDamage: archetype.touchDamage,
      scrapReward: archetype.scrapReward,
      burnTimer: 0,
      attackCooldown: kind === "forge-warden" ? 1.4 : Phaser.Math.FloatBetween(0.4, 1.1),
      hitFlashTimer: 0,
      attackKickTimer: 0,
      bossPhase: 1,
      pendingAttack: null,
      sprite,
      artSprite
    });
    this.nextEnemyId += 1;
  }

  private updateEnemies(dt: number) {
    for (const enemy of this.enemies) {
      const objectiveAnchor = enemy.kind === "relay-leech" ? this.getPrimaryObjectiveAnchor() : undefined;
      const targetPlayer = this.getNearestLivingTeamPlayer({ x: enemy.x, y: enemy.y });
      const steering = computeEnemySteering(
        enemy.kind,
        { x: enemy.x, y: enemy.y },
        { x: targetPlayer.x, y: targetPlayer.y },
        this.runtimeClock,
        objectiveAnchor ? { x: objectiveAnchor.x, y: objectiveAnchor.y } : undefined
      );
      const dx = targetPlayer.x - enemy.x;
      const dy = targetPlayer.y - enemy.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const speedMultiplier =
        enemy.kind === "crusher" && enemy.hp <= enemy.maxHp * 0.5
          ? 1.25
          : enemy.kind === "relay-leech" && objectiveAnchor
            ? 1.15
            : 1;

      const resolvedPosition = resolveCircleAgainstCoverZones(
        {
          x: Phaser.Math.Clamp(enemy.x + steering.x * enemy.speed * speedMultiplier * dt, 24, ARENA.width - 24),
          y: Phaser.Math.Clamp(enemy.y + steering.y * enemy.speed * speedMultiplier * dt, 24, ARENA.height - 24)
        },
        enemy.radius,
        this.getStageCoverZones(),
        ARENA
      );
      enemy.x = resolvedPosition.x;
      enemy.y = resolvedPosition.y;
      enemy.sprite.setPosition(enemy.x, enemy.y);
      if (steering.x !== 0 || steering.y !== 0) {
        enemy.sprite.setRotation(Math.atan2(steering.y, steering.x) + Math.PI / 2);
      }
      if (!enemy.pendingAttack) {
        enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      }
      enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      enemy.attackKickTimer = Math.max(0, enemy.attackKickTimer - dt);

      if (enemy.burnTimer > 0) {
        enemy.burnTimer = Math.max(0, enemy.burnTimer - dt);
        enemy.hp -= 7 * dt;
        enemy.sprite.setFillStyle(0xffb36b);
      } else {
        enemy.sprite.setFillStyle(ENEMY_ARCHETYPES[enemy.kind].color);
      }

      const hpRatio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
      if (enemy.kind === "forge-warden") {
        const nextPhase = hpRatio <= 0.4 ? 2 : 1;
        if (nextPhase !== enemy.bossPhase) {
          enemy.bossPhase = nextPhase;
          enemy.attackCooldown = 0.45;
          this.infoText.setText(this.getUiText().events.wardenPhaseTwo);
          this.transmissionText.setText(`${getSpeakerName("Warden", this.locale)}: ${this.getUiText().events.wardenPhaseTransmission}`);
          this.cameras.main.shake(240, 0.007);
          this.soundDirector.play("boss-spawn", 1.18);
        }
        enemy.sprite.setScale(enemy.bossPhase === 2 ? 1.08 : 1);
      } else if (enemy.kind === "siege-priest") {
        enemy.sprite.setScale(hpRatio <= 0.45 ? 1.05 : 1);
      }
      this.syncEnemyArt(enemy, steering, hpRatio);

      if (enemy.pendingAttack) {
        enemy.pendingAttack.timer = Math.max(0, enemy.pendingAttack.timer - dt);

        if (enemy.pendingAttack.timer === 0) {
          const pending = enemy.pendingAttack;
          enemy.pendingAttack = null;
          this.spawnEnemyVolley(enemy, pending.plan);
          enemy.attackCooldown = pending.plan.cooldown;
        }
      } else if (enemy.attackCooldown <= 0) {
        this.queueEnemyAttack(enemy);
      }

      if (distance <= enemy.radius + this.getTeamPlayerRadius(targetPlayer.id) + 6) {
        this.applyTeamPlayerDamage(targetPlayer.id, enemy.touchDamage * dt);
      }
    }
  }

  private fireModules(dt: number) {
    this.moduleCooldowns = this.moduleCooldowns.map((cooldown) => Math.max(0, cooldown - dt));

    if (this.overheat.isJammed) {
      return;
    }

    for (let slotIndex = 0; slotIndex < this.loadout.length; slotIndex += 1) {
      const moduleId = this.loadout[slotIndex];

      if (!moduleId || this.moduleCooldowns[slotIndex] > 0) {
        continue;
      }

      const event = createFireEvent({
        moduleId,
        layout: this.loadout,
        slotIndex,
        player: this.player,
        enemies: this.enemies,
        heatLevel: this.overheat.heat,
        directiveBonuses: this.directiveBonuses
      });

      if (!event) {
        continue;
      }

      const stats = MODULE_COMBAT_STATS[moduleId];
      const target = this.enemies.find((enemy) => enemy.id === event.targetId);

      if (!target) {
        continue;
      }

      const angle = Phaser.Math.Angle.Between(event.origin.x, event.origin.y, target.x, target.y);
      const centerIndex = (event.burstCount - 1) / 2;
      this.addMuzzleFlash(event.origin.x, event.origin.y, angle, stats.color, moduleId);
      this.addShotTracer(event.origin.x, event.origin.y, target.x, target.y, stats.color, event.burstCount > 1);

      for (let burstIndex = 0; burstIndex < event.burstCount; burstIndex += 1) {
        const burstAngle = angle + (burstIndex - centerIndex) * event.spreadAngle;
        const sprite = this.add
          .image(event.origin.x, event.origin.y, GENERATED_ASSETS.fxRailBolt.key)
          .setDisplaySize(moduleId === "shatter-pulse" ? 42 : event.burstCount > 1 ? 32 : 36, moduleId === "shatter-pulse" ? 16 : 12)
          .setRotation(burstAngle)
          .setTint(stats.color)
          .setAlpha(0.96)
          .setDepth(5)
          .setBlendMode(Phaser.BlendModes.ADD);

        this.projectiles.push({
          sprite,
          vx: Math.cos(burstAngle) * stats.projectileSpeed,
          vy: Math.sin(burstAngle) * stats.projectileSpeed,
          life: PROJECTILE_LIFETIME,
          damage: event.damage,
          burnChance: event.burnChance,
          chainShots: event.chainShots,
          splashRadius: event.splashRadius,
          splashDamageMultiplier: event.splashDamageMultiplier
        });
      }

      this.moduleCooldowns[slotIndex] = stats.cooldown * this.directiveBonuses.cooldownMultiplier;
      const jammedBefore = this.overheat.isJammed;
      this.overheat = applyHeat(this.overheat, stats.heatGain, {
        jamDurationMultiplier: this.loadoutBonuses.jamDurationMultiplier
      });

      if (this.playerShotSoundCooldown <= 0) {
        this.soundDirector.play(
          this.getModuleShotCue(moduleId),
          event.burstCount >= 5 ? 1.08 : event.burstCount >= 3 ? 0.94 : 0.86
        );
        this.playerShotSoundCooldown = moduleId === "ion-fan" ? 0.08 : 0.05;
      }

      if (!jammedBefore && this.overheat.isJammed) {
        this.infoText.setText(this.getUiText().events.forgeJammed);
        this.cameras.main.shake(140, 0.004);
        this.heatFlash = 1;
        this.soundDirector.play("jam");
      }
    }
  }

  private getModuleShotCue(moduleId: string): SoundCueName {
    if (moduleId === "shatter-pulse") {
      return "heavy-shot";
    }

    if (moduleId === "arc-battery" || moduleId === "storm-array") {
      return "arc-shot";
    }

    if (moduleId === "slag-saw" || moduleId === "flare-lance" || moduleId === "meltdown-injector") {
      return "flare-shot";
    }

    if (moduleId === "ion-fan") {
      return "fan-shot";
    }

    if (moduleId === "bulwark-node" || moduleId === "ward-anchor" || moduleId === "field-plating") {
      return "shield-shot";
    }

    return "pulse-shot";
  }

  private updateProjectiles(dt: number) {
    for (let index = this.projectiles.length - 1; index >= 0; index -= 1) {
      const projectile = this.projectiles[index];
      projectile.life -= dt;
      projectile.sprite.x += projectile.vx * dt;
      projectile.sprite.y += projectile.vy * dt;

      const hitEnemy = this.enemies.find((enemy) => {
        const distance = Math.hypot(projectile.sprite.x - enemy.x, projectile.sprite.y - enemy.y);
        return distance <= enemy.radius + PROJECTILE_RADIUS + 2;
      });

      if (hitEnemy) {
        hitEnemy.hp -= projectile.damage;
        hitEnemy.hitFlashTimer = 0.14;
        hitEnemy.sprite.setScale(1.14);
        hitEnemy.artSprite.setAlpha(1);
        hitEnemy.artSprite.setTint(hitEnemy.kind === "forge-warden" ? 0xfff0c0 : 0xe6fff8);
        this.tweens.add({
          targets: hitEnemy.sprite,
          scale: 1,
          duration: 90
        });
        this.tweens.add({
          targets: hitEnemy.artSprite,
          alpha: 0.94,
          duration: 130,
          onComplete: () => hitEnemy.artSprite.clearTint()
        });
        this.addFloatingText(
          hitEnemy.x + Phaser.Math.FloatBetween(-8, 8),
          hitEnemy.y - hitEnemy.radius - 10,
          `-${Math.round(projectile.damage)}`,
          hitEnemy.kind === "forge-warden" ? "#ffd479" : "#edf6ff",
          "hit"
        );
        this.addImpactBurst(
          hitEnemy.x,
          hitEnemy.y,
          hitEnemy.kind === "forge-warden" ? 0xffd479 : 0xe6fff8,
          hitEnemy.kind === "forge-warden" ? 30 : 18
        );
        this.addSparkBurst(hitEnemy.x, hitEnemy.y, hitEnemy.kind === "forge-warden" ? 0xffd479 : 0xe6fff8, 7);
        this.addHitSlash(
          hitEnemy.x,
          hitEnemy.y,
          Math.atan2(projectile.vy, projectile.vx),
          hitEnemy.kind === "forge-warden" ? 0xffd479 : 0xe6fff8
        );
        this.addCombatDecal(
          hitEnemy.x,
          hitEnemy.y + hitEnemy.radius * 0.34,
          hitEnemy.kind === "relay-leech" || hitEnemy.kind === "shard-caster" ? 0x47335f : 0x3c2721,
          hitEnemy.kind === "forge-warden" ? 58 : 34,
          3.8
        );
        if (this.enemyHitSoundCooldown <= 0) {
          this.soundDirector.play("hit", hitEnemy.kind === "forge-warden" ? 0.94 : 0.72);
          this.enemyHitSoundCooldown = hitEnemy.kind === "forge-warden" ? 0.07 : 0.045;
        }

        if (projectile.burnChance > 0 && Math.random() < projectile.burnChance) {
          hitEnemy.burnTimer = Math.max(hitEnemy.burnTimer, 2.2);
        }

        if (projectile.chainShots > 0) {
          this.applyChainDamage(hitEnemy, projectile.damage, projectile.chainShots);
        }

        if (projectile.splashRadius > 0) {
          this.applySplashDamage(
            hitEnemy,
            projectile.damage,
            projectile.splashRadius,
            projectile.splashDamageMultiplier
          );
        }

        projectile.sprite.destroy();
        this.projectiles.splice(index, 1);
        continue;
      }

      if (
        projectile.life <= 0 ||
        projectile.sprite.x < -12 ||
        projectile.sprite.y < -12 ||
        projectile.sprite.x > ARENA.width + 12 ||
        projectile.sprite.y > ARENA.height + 12
      ) {
        projectile.sprite.destroy();
        this.projectiles.splice(index, 1);
      }
    }
  }

  private updateEnemyProjectiles(dt: number) {
    for (let index = this.enemyProjectiles.length - 1; index >= 0; index -= 1) {
      const projectile = this.enemyProjectiles[index];
      projectile.life -= dt;
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.sprite.setPosition(projectile.x, projectile.y);

      const hitPlayer = this.getCurrentTeamState().players.find((player) => {
        if (!player.isAlive || player.status !== "alive") {
          return false;
        }
        const distance = Math.hypot(projectile.x - player.x, projectile.y - player.y);
        return distance <= projectile.radius + this.getTeamPlayerRadius(player.id) + 2;
      });

      if (hitPlayer) {
        this.applyTeamPlayerDamage(hitPlayer.id, projectile.damage);
        this.addImpactBurst(projectile.x, projectile.y, 0xff9d92, 18);
        this.addHitSlash(projectile.x, projectile.y, Math.atan2(projectile.vy, projectile.vx), 0xff9d92);
        projectile.sprite.destroy();
        this.enemyProjectiles.splice(index, 1);
        continue;
      }

      if (
        projectile.life <= 0 ||
        projectile.x < -14 ||
        projectile.y < -14 ||
        projectile.x > ARENA.width + 14 ||
        projectile.y > ARENA.height + 14
      ) {
        projectile.sprite.destroy();
        this.enemyProjectiles.splice(index, 1);
      }
    }
  }

  private applyChainDamage(primaryTarget: EnemyRuntime, damage: number, chainShots: number) {
    const secondaryTargets = this.enemies
      .filter((enemy) => enemy.id !== primaryTarget.id)
      .sort((left, right) => {
        const leftDistance = Math.hypot(left.x - primaryTarget.x, left.y - primaryTarget.y);
        const rightDistance = Math.hypot(right.x - primaryTarget.x, right.y - primaryTarget.y);

        return leftDistance - rightDistance;
      })
      .slice(0, chainShots);

    for (const enemy of secondaryTargets) {
      const distance = Math.hypot(enemy.x - primaryTarget.x, enemy.y - primaryTarget.y);

      if (distance > 140) {
        continue;
      }

      enemy.hp -= damage * 0.45;
      enemy.hitFlashTimer = Math.max(enemy.hitFlashTimer, 0.1);
      enemy.sprite.setFillStyle(0xc9f4ff);
      enemy.artSprite.setTint(0xc9f4ff);
      const line = this.add
        .line(0, 0, primaryTarget.x, primaryTarget.y, enemy.x, enemy.y, 0xc9f4ff, 0.65)
        .setLineWidth(2)
        .setDepth(5)
        .setAlpha(0.9);

      this.tweens.add({
        targets: line,
        alpha: 0,
        duration: 120,
        onComplete: () => line.destroy()
      });
    }
  }

  private applySplashDamage(
    primaryTarget: EnemyRuntime,
    damage: number,
    radius: number,
    splashDamageMultiplier: number
  ) {
    for (const enemy of this.enemies) {
      if (enemy.id === primaryTarget.id) {
        continue;
      }

      const distance = Math.hypot(enemy.x - primaryTarget.x, enemy.y - primaryTarget.y);

      if (distance > radius) {
        continue;
      }

      enemy.hp -= damage * splashDamageMultiplier;
      enemy.hitFlashTimer = Math.max(enemy.hitFlashTimer, 0.11);
      enemy.sprite.setFillStyle(0xffd6a3);
      enemy.artSprite.setTint(0xffd6a3);
    }

    this.addImpactBurst(primaryTarget.x, primaryTarget.y, 0xffc36b, radius);
  }

  private spawnEnemyVolley(enemy: EnemyRuntime, attackPlan: EnemyAttackPlan) {
    enemy.attackKickTimer = enemy.kind === "forge-warden" || enemy.kind === "siege-priest" ? 0.28 : 0.18;

    for (const shot of attackPlan.shots) {
      const angle = Math.atan2(shot.dy, shot.dx);
      const sprite = this.add
        .image(enemy.x, enemy.y, GENERATED_ASSETS.fxEnemyBolt.key)
        .setDisplaySize(attackPlan.radius * 4.2, attackPlan.radius * 1.9)
        .setRotation(angle)
        .setTint(attackPlan.color)
        .setAlpha(0.95)
        .setDepth(3)
        .setBlendMode(Phaser.BlendModes.ADD);

      this.enemyProjectiles.push({
        sprite,
        x: enemy.x,
        y: enemy.y,
        vx: shot.dx * attackPlan.speed,
        vy: shot.dy * attackPlan.speed,
        life: ENEMY_PROJECTILE_LIFETIME,
        damage: attackPlan.damage,
        radius: attackPlan.radius,
        color: attackPlan.color
      });
    }

    this.addEnemyMuzzleFlash(enemy, attackPlan);
    if (enemy.kind === "forge-warden" || enemy.kind === "siege-priest") {
      this.cameras.main.shake(enemy.kind === "forge-warden" ? 130 : 90, enemy.kind === "forge-warden" ? 0.004 : 0.0028);
    }
    this.soundDirector.play("enemy-shot", attackPlan.shots.length > 1 ? 1.1 : 0.8);
  }

  private queueEnemyAttack(enemy: EnemyRuntime) {
    const hpRatio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
    const targetPlayer = this.getNearestLivingTeamPlayer({ x: enemy.x, y: enemy.y });
    const attackPlan = buildEnemyAttackPlan(enemy.kind, { x: enemy.x, y: enemy.y }, targetPlayer, {
      hpRatio
    });

    if (!attackPlan) {
      return;
    }

    enemy.pendingAttack = {
      plan: attackPlan,
      timer: attackPlan.telegraphSeconds,
      duration: attackPlan.telegraphSeconds
    };
    this.addEnemyChargeEffect(enemy, attackPlan);
    this.announceThreat(enemy.kind, attackPlan);
  }

  private announceThreat(kind: EnemyRuntime["kind"], attackPlan: EnemyAttackPlan) {
    const attackName = localizeAttackName(attackPlan.attackName, this.locale);
    const threat = this.getUiText().threats;

    if (kind === "forge-warden") {
      this.infoText.setText(threat.incoming(attackName));
      this.transmissionText.setText(`${getSpeakerName("Warden", this.locale)}: ${threat.wardenTransmission(attackName)}`);
      this.cameras.main.shake(90, 0.0022);
      this.soundDirector.play("boss-charge", 0.78);
      return;
    }

    if (kind === "siege-priest") {
      this.infoText.setText(threat.siegeInfo(attackName));
      this.transmissionText.setText(`${getSpeakerName("Morrow", this.locale)}: ${threat.siegeTransmission}`);
      this.soundDirector.play("enemy-charge", 0.74);
      return;
    }

    this.infoText.setText(threat.building(attackName));
    this.soundDirector.play("enemy-charge", 0.55);
  }

  private cleanupEnemies() {
    for (let index = this.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = this.enemies[index];

      if (enemy.hp > 0) {
        continue;
      }

      this.spawnScrap(enemy.x, enemy.y, Math.max(1, Math.ceil(enemy.scrapReward / 6)));
      this.comboCount += 1;
      this.comboTimer = 2.4;
      this.killFlash = 1;
      this.addImpactBurst(
        enemy.x,
        enemy.y,
        enemy.kind === "forge-warden" ? 0xffd479 : 0xff8a80,
        enemy.radius + 32
      );
      this.addShockwave(enemy.x, enemy.y, enemy.kind === "forge-warden" ? 0xffd479 : 0xff8a80, enemy.radius + 46);
      this.addSparkBurst(enemy.x, enemy.y, enemy.kind === "relay-leech" ? 0xc7a3ff : 0xffa15d, enemy.kind === "forge-warden" ? 22 : 12);
      this.addCombatDecal(
        enemy.x,
        enemy.y + enemy.radius * 0.42,
        enemy.kind === "relay-leech" || enemy.kind === "shard-caster" ? 0x4a355f : 0x4a2b1f,
        enemy.kind === "forge-warden" ? 108 : enemy.kind === "siege-priest" ? 82 : 54,
        enemy.kind === "forge-warden" ? 7 : 5.2
      );
      this.addFloatingText(
        enemy.x,
        enemy.y - enemy.radius - 18,
        this.comboCount >= 3 ? `${this.getUiText().events.break} x${this.comboCount}` : this.getUiText().events.break,
        enemy.kind === "forge-warden" ? "#ffd479" : "#ffb36b",
        "kill"
      );

      if (enemy.kind === "forge-warden") {
        this.cameras.main.shake(280, 0.008);
        this.infoText.setText(this.getUiText().events.wardenDown);
      } else if (enemy.kind === "siege-priest") {
        this.infoText.setText(this.getUiText().events.siegePriestDown);
      }

      this.spawnCorpse(enemy);
      this.soundDirector.play("enemy-destroyed", enemy.kind === "forge-warden" ? 1.15 : 0.9);
      this.destroyEnemy(enemy);
      this.enemies.splice(index, 1);
    }
  }

  private spawnCorpse(enemy: EnemyRuntime) {
    const corpseAsset = GENERATED_ASSETS[ENEMY_ASSET_BY_KIND[enemy.kind]];
    const burst = this.add
      .sprite(enemy.x, enemy.y, SPRITE_SHEETS.enemyDeathBurst.key)
      .setDisplaySize(enemy.radius * 4.6, enemy.radius * 4.6)
      .setDepth(9)
      .setBlendMode(Phaser.BlendModes.ADD);
    burst.play(ANIM_KEYS.enemyDeathBurst);
    burst.once("animationcomplete", () => burst.destroy());

    const corpse = this.add
      .image(enemy.x, enemy.y, corpseAsset.key)
      .setDisplaySize(enemy.artSprite.displayWidth * 0.68, enemy.artSprite.displayHeight * 0.38)
      .setRotation(enemy.artSprite.rotation + Phaser.Math.FloatBetween(-0.7, 0.7))
      .setAlpha(enemy.kind === "forge-warden" || enemy.kind === "siege-priest" ? 0.58 : 0.46)
      .setTint(enemy.kind === "relay-leech" ? 0x62516f : 0x4f4038)
      .setDepth(2);

    this.corpses.push({
      sprite: corpse,
      age: 0,
      lifetime: enemy.kind === "forge-warden" ? 14 : 8,
      driftX: Phaser.Math.FloatBetween(-4, 4),
      driftY: Phaser.Math.FloatBetween(-2, 5),
      spin: Phaser.Math.FloatBetween(-0.08, 0.08)
    });
  }

  private updateCorpses(dt: number) {
    for (let index = this.corpses.length - 1; index >= 0; index -= 1) {
      const corpse = this.corpses[index];
      corpse.age += dt;
      corpse.sprite.x += corpse.driftX * dt;
      corpse.sprite.y += corpse.driftY * dt;
      corpse.sprite.rotation += corpse.spin * dt;

      const fadeStart = corpse.lifetime * 0.55;
      const fadeRatio = corpse.age <= fadeStart ? 0 : (corpse.age - fadeStart) / (corpse.lifetime - fadeStart);
      corpse.sprite.setAlpha(Phaser.Math.Clamp(0.56 * (1 - fadeRatio), 0, 0.56));

      if (corpse.age >= corpse.lifetime) {
        corpse.sprite.destroy();
        this.corpses.splice(index, 1);
      }
    }
  }

  private showDraft() {
    if (this.phase !== "combat") {
      return;
    }

    this.phase = "draft";
    this.draftMode = this.isChapterBreak(this.waveIndex)
      ? "directive"
      : "module";
    const hasOpenSlot = this.loadout.some((slot) => slot === null);
    const unlockedModuleIds = new Set(getUnlockedModuleIds(this.profile));
    this.draftOffers =
      this.draftMode === "directive"
        ? buildDirectiveDraft({
            acquiredDirectiveIds: this.directiveIds,
            size: 3,
            rng: Math.random
          })
        : hasOpenSlot
          ? buildUpgradeDraft({
              size: 3,
              installedModuleIds: this.loadout.filter((slot): slot is string => Boolean(slot)),
              modulePool: MODULE_DEFINITIONS.filter((module) => unlockedModuleIds.has(module.id)),
              rng: Math.random
            })
          : FALLBACK_DRAFT_OFFERS.slice(0, 3);

    const overlay = this.add.container(0, 0);
    const stageText = this.getLocalizedStage();
    const ui = this.getUiText();
    overlay.setDepth(20);
    overlay.add(addPanelFrame(this, ARENA.width / 2, ARENA.height / 2, 760, 340, {
      fill: UI_ART.ink,
      alpha: 0.93,
      hotLine: this.draftMode === "directive" ? UI_ART.panelGold : UI_ART.panelHot
    }));
    overlay.add(
      this.add
        .text(ARENA.width / 2, 126, this.draftMode === "directive" ? ui.draft.directive : ui.draft.maintenance, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "32px",
          color: "#edf6ff"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(
          ARENA.width / 2,
          164,
          this.draftMode === "directive"
            ? ui.draft.chooseDirective(stageText.chapterTitle)
            : ui.draft.chooseUpgrade(stageText.label),
          {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#8cffc8"
          }
        )
        .setOrigin(0.5)
    );

    this.draftOffers.forEach((offer, index) => {
      const offerText = localizeDraftOffer(offer, this.locale);
      const x = 220 + index * 260;
      const y = 300;
      const frame = this.add
        .image(x, y, GENERATED_ASSETS.uiUpgradeCardFrame.key)
        .setDisplaySize(236, 176)
        .setAlpha(0.94)
        .setTint(offer.kind === "directive" ? 0xffd479 : 0xffffff);
      const card = this.add.rectangle(x, y, 220, 170, 0x000000, 0.01);
      card.setInteractive({ useHandCursor: true });
      card.on("pointerdown", () => this.pickDraft(index));
      const iconKey =
        offer.kind === "module"
          ? MODULE_ICON_BY_ID[offer.id] ?? GENERATED_ASSETS.uiIconTarget.key
          : offer.kind === "directive"
            ? GENERATED_ASSETS.uiIconTarget.key
            : GENERATED_ASSETS.uiIconHeart.key;
      const offerIcon = this.add
        .image(x - 78, y - 60, iconKey)
        .setDisplaySize(34, 34)
        .setAlpha(0.92)
        .setBlendMode(Phaser.BlendModes.SCREEN);

      const label = this.add
        .text(x + 12, y - 52, `${index + 1}. ${offerText.label}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "18px",
          color: "#edf6ff",
          wordWrap: { width: 152 }
        })
        .setOrigin(0.5);

      const body = this.add
        .text(x, y + 6, offerText.description, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: offer.kind === "directive" ? "#ffd479" : "#98b6d0",
          align: "center",
          wordWrap: { width: 180 }
        })
        .setOrigin(0.5);

      overlay.add([frame, card, offerIcon, label, body]);
    });

    this.infoText.setText(this.getStageClearLine());
    this.draftOverlay = overlay;
  }

  private handleDraftInput() {
    if (Phaser.Input.Keyboard.JustDown(this.keys.one)) {
      this.pickDraft(0);
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.two)) {
      this.pickDraft(1);
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.three)) {
      this.pickDraft(2);
    }
  }

  private pickDraft(index: number) {
    const offer = this.draftOffers[index];

    if (!offer) {
      return;
    }

    if (offer.kind === "module") {
      const installation = installModule(this.loadout, offer.id);
      this.loadout = installation.layout;
      this.recalculateLoadoutState(true);
    } else if (offer.kind === "directive") {
      this.directiveIds = [...this.directiveIds, offer.id];
      this.directiveBonuses = computeDirectiveBonuses(this.directiveIds);
      this.recalculateLoadoutState(true);
    } else if (offer.id === "salvage-cache") {
      this.scrap += 40;
    } else if (offer.id === "emergency-repair") {
      this.player.hull = Math.min(this.player.maxHull, this.player.hull + 32);
    } else if (offer.id === "coolant-flush") {
      this.overheat = {
        ...this.overheat,
        heat: Math.max(0, this.overheat.heat - 45),
        isJammed: false,
        jamTimer: 0
      };
    }

    this.phase = "combat";
    this.clearOverlay();
    this.soundDirector.play("draft-select");
    this.beginStage(this.waveIndex + 1, { skipChapterCard: false });
  }

  private isChapterBreak(stageIndex: number) {
    const currentStage = getCampaignStageByIndex(stageIndex);
    const nextStage = CAMPAIGN_STAGES[stageIndex + 1];

    return Boolean(nextStage && nextStage.chapter !== currentStage.chapter);
  }

  private createLatestCompletionReceipt(
    victory: boolean,
    stageId: string,
    overrides: {
      outcome?: CompletionReceipt["outcome"];
      participants?: string[];
      completedAt?: number;
      durationSeconds?: number;
      scrap?: number;
    } = {}
  ) {
    const roomId = this.demoCoopState.roomId ?? `solo-${stageId}`;
    const matchId = `match-${roomId}`;
    const completedAt = overrides.completedAt ?? Date.now();
    const participantIds = overrides.participants ?? this.getCurrentTeamState().players.slice(0, 3).map((player) => player.id);
    const participants = participantIds.slice(0, 3).map((peerId, index) => ({
      peerId,
      slotIndex: index as 0 | 1 | 2,
      contribution: {
        damage: 0,
        objectiveSeconds: 0,
        revives: 0,
        scrap: 0
      }
    }));
    return createCompletionReceipt({
      game: "last-ignition",
      matchId,
      roomId,
      stageId,
      outcome: overrides.outcome ?? (victory ? "cleared" : "failed"),
      hostPeerId: this.demoCoopState.hostPeerId ?? this.getLocalPeerId(),
      snapshotTick: Math.max(0, Math.floor(this.runtimeClock / (1000 / COOP_SNAPSHOT_HZ))),
      participants,
      completedAt,
      durationSeconds: overrides.durationSeconds ?? this.runtimeClock / 1000,
      scrap: overrides.scrap ?? this.scrap,
      screenshotHash: `sha256:local-preview-${stageId}-${Math.round(this.runtimeClock)}-${overrides.scrap ?? this.scrap}`
    });
  }

  private showSummary(victory: boolean, options: {
    publishResult?: boolean;
    recordProgress?: boolean;
    receiptParticipants?: string[];
    receiptOutcome?: CompletionReceipt["outcome"];
    completedAt?: number;
    durationSeconds?: number;
    scrap?: number;
  } = {}) {
    const shouldRecordProgress = options.recordProgress !== false && (this.phase === "combat" || this.phase === "draft");
    const stage = this.getCurrentStage();
    const stageText = this.getLocalizedStage(stage);
    const build = this.getCurrentBuildIdentity();
    const buildText = localizeBuildIdentity(build, this.locale);
    const ui = this.getUiText();
    const archiveLine = this.getArchiveLine(victory, stageText, buildText.name);
    const knowledgeInsight = evaluateStageKnowledgeAttempt(
      stage.id,
      victory ? "victory" : "defeat",
      this.stageKnowledgeTelemetry
    );
    this.latestStageKnowledgeInsight = knowledgeInsight;

    if (shouldRecordProgress) {
      const result = recordRun(this.profile, this.scrap, {
        result: victory ? "victory" : "defeat",
        chapter: stage.chapter,
        stageId: stage.id,
        stageLabel: stageText.label,
        buildName: buildText.name,
        archiveLine
      });
      this.profile = {
        ...result.profile,
        discoveredStageKnowledge: mergeDiscoveredStageKnowledge(
          result.profile.discoveredStageKnowledge,
          knowledgeInsight
        )
      };
      this.lastRunUnlocks = result.newlyUnlockedModuleIds;
      this.saveProfile();
    } else {
      this.lastRunUnlocks = [];
    }

    this.latestCompletionReceipt = this.createLatestCompletionReceipt(victory, stage.id, {
      outcome: options.receiptOutcome,
      participants: options.receiptParticipants,
      completedAt: options.completedAt,
      durationSeconds: options.durationSeconds,
      scrap: options.scrap
    });
    if (options.publishResult !== false) {
      this.publishHostRunResult(this.createCoopRunResultFromReceipt(this.latestCompletionReceipt));
    }

    this.phase = victory ? "win" : "lose";
    if (knowledgeInsight) {
      window.dispatchEvent(new CustomEvent("orbital-foundry:run-summary", {
        detail: {
          roomId: this.demoCoopState.role === "solo" ? null : this.latestCompletionReceipt.roomId,
          stageId: stage.id,
          title: knowledgeInsight.title,
          titleZh: knowledgeInsight.titleZh,
          lesson: knowledgeInsight.verified ? knowledgeInsight.discovery : knowledgeInsight.nextTry,
          lessonZh: knowledgeInsight.verified ? knowledgeInsight.discoveryZh : knowledgeInsight.nextTryZh,
          receiptId: this.latestCompletionReceipt.memoHash
        }
      }));
    }
    this.clearOverlay();
    const nextUnlock = getNextUnlock(this.profile);
    const chapterRecord = this.profile.chapterLedger[stage.chapter];
    const unlockSummary =
      this.lastRunUnlocks.length > 0
        ? ui.summary.newBlueprints(this.lastRunUnlocks.map((moduleId) => this.getModuleName(moduleId)).join(" • "))
        : nextUnlock
          ? ui.menu.nextUnlock(this.getModuleName(nextUnlock.moduleId), nextUnlock.remaining)
          : ui.menu.allUnlocked;

    const overlay = this.add.container(0, 0);
    overlay.setDepth(90);
    overlay.add(this.add.rectangle(ARENA.width / 2, ARENA.height / 2, ARENA.width, ARENA.height, 0x02070c, 0.42));
    overlay.add(addPanelFrame(this, ARENA.width / 2, ARENA.height / 2, 680, 430, {
      fill: UI_ART.ink,
      alpha: 0.95,
      hotLine: victory ? UI_ART.panelHot : UI_ART.danger
    }));
    overlay.add(this.add.circle(ARENA.width / 2, 146, 28, victory ? UI_ART.panelHot : UI_ART.danger, 0.14));
    overlay.add(
      this.add
        .text(ARENA.width / 2, 188, victory ? stageText.summaryTitle : ui.summary.defeatTitle, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "34px",
          color: victory ? "#8cffc8" : "#ff7676"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(
          ARENA.width / 2,
          238,
          victory
            ? this.waveIndex >= CAMPAIGN_STAGES.length - 1
              ? ui.summary.campaignComplete(this.scrap)
              : ui.summary.stageComplete(stageText.chapterTitle, stageText.label, this.scrap)
            : ui.summary.defeated(stageText.label, this.scrap),
          {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "16px",
            color: "#98b6d0",
            align: "center",
            wordWrap: { width: 360 }
          }
        )
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 280, ui.summary.patternCareer(buildText.name, this.profile.lifetimeScrap, this.profile.bestScrap), {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "15px",
          color: "#8cffc8"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 318, unlockSummary, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#d8e6f3",
          align: "center",
          wordWrap: { width: 480 }
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 356, archiveLine, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#ffd479",
          align: "center",
          wordWrap: { width: 520 }
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(
          ARENA.width / 2,
          390,
          this.formatStageKnowledgeInsight(knowledgeInsight),
          {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "13px",
            color: knowledgeInsight?.verified ? "#8cffc8" : "#ffd479",
            align: "center",
            wordWrap: { width: 560 }
          }
        )
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(
          ARENA.width / 2,
          432,
          ui.summary.chapterLedger(stage.chapter, chapterRecord.victories, chapterRecord.attempts, chapterRecord.bestScrap),
          {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "12px",
            color: "#d7e6f4",
            align: "center",
            wordWrap: { width: 520 }
          }
        )
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 462, this.getSummaryConnectionLine(), {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "12px",
          color: "#9de0ff",
          align: "center",
          wordWrap: { width: 520 }
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 492, ui.summary.returnPrompt, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "16px",
          color: "#edf6ff"
        })
        .setOrigin(0.5)
    );

    this.summaryOverlay = overlay;
    this.infoText.setText(archiveLine);
  }

  private formatStageKnowledgeInsight(insight: StageKnowledgeAttemptInsight | null) {
    if (!insight) {
      return this.locale === "zh"
        ? "经验卡 • 当前关卡暂无可沉淀规律。"
        : "Experience Card • No stage pattern recorded for this run.";
    }

    if (this.locale === "zh") {
      return insight.verified
        ? `经验卡 • ${insight.titleZh}\n已验证：${insight.discoveryZh}`
        : `经验卡 • ${insight.titleZh}\n线索：${insight.nextTryZh}`;
    }

    return insight.verified
      ? `Experience Card • ${insight.title}\nVerified: ${insight.discovery}`
      : `Experience Card • ${insight.title}\nHint: ${insight.nextTry}`;
  }

  private createCoopRunResultFromReceipt(receipt: CompletionReceipt): CoopRunResult {
    return {
      stageId: receipt.stageId,
      outcome: receipt.outcome,
      durationSeconds: receipt.durationSeconds,
      scrap: receipt.scrap,
      completedAt: receipt.completedAt,
      participants: receipt.participantIds
    };
  }

  private publishHostRunResult(result: CoopRunResult) {
    if (
      this.demoCoopState.role !== "host" ||
      this.coopTransport?.status !== "connected"
    ) {
      return;
    }

    const resultKey = this.getCoopResultKey(result);
    if (this.publishedCoopResultKey === resultKey) {
      return;
    }

    this.publishedCoopResultKey = resultKey;
    const message: CoopResultMessage = {
      type: "result",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: this.getCoopMatchId(),
      sender: this.createCoopSender(),
      sentAt: Date.now(),
      result
    };
    this.publishCoopMessage(message, {
      onFailure: () => {
        if (this.publishedCoopResultKey === resultKey) {
          this.publishedCoopResultKey = null;
        }
      },
      retryAfterRelayMigration: {
        onSuccess: () => {
          this.publishedCoopResultKey = resultKey;
        },
        onFailure: () => {
          if (this.publishedCoopResultKey === resultKey) {
            this.publishedCoopResultKey = null;
          }
        }
      }
    });
  }

  private applyHostRunResult(result: CoopRunResult) {
    const resultKey = this.getCoopResultKey(result);
    if (this.appliedCoopResultKey === resultKey) {
      return;
    }

    this.appliedCoopResultKey = resultKey;
    this.ensureStageForHostSnapshot(result.stageId);
    this.scrap = result.scrap;
    this.runtimeClock = result.durationSeconds * 1000;
    this.showSummary(result.outcome === "cleared", {
      publishResult: false,
      recordProgress: false,
      receiptParticipants: result.participants,
      receiptOutcome: result.outcome,
      completedAt: result.completedAt,
      durationSeconds: result.durationSeconds,
      scrap: result.scrap
    });
  }

  private getCoopResultKey(result: CoopRunResult) {
    return [
      result.stageId,
      result.outcome,
      Math.round(result.completedAt),
      result.participants.join(",")
    ].join("|");
  }

  private getSummaryConnectionLine() {
    const summary = this.getUiText().summary;
    const voiceStatus = this.voiceSnapshot
      ? summary.voiceStatus[this.voiceSnapshot.status]
      : summary.voiceStatus.off;
    const memoLabel = "Solana memo preview";

    if (this.demoCoopState.role === "solo" || !this.demoCoopState.roomId) {
      return `${summary.connectionSolo(voiceStatus)} • ${memoLabel}`;
    }

    return `${summary.connectionCoop(this.demoCoopState.roomId, voiceStatus)} • ${memoLabel}`;
  }

  private toggleSettingsOverlay() {
    if (this.settingsOverlay) {
      this.closeSettingsOverlay();
      return;
    }

    this.showSettingsOverlay();
  }

  private showSettingsOverlay() {
    this.closeSettingsOverlay();
    const ui = this.getUiText();
    const settings = ui.settings;
    const overlay = this.add.container(0, 0);
    overlay.setDepth(85);
    overlay.add(this.add.rectangle(ARENA.width / 2, ARENA.height / 2, ARENA.width, ARENA.height, 0x02070c, 0.48));
    overlay.add(addPanelFrame(this, ARENA.width / 2, ARENA.height / 2, 620, 400, {
      fill: UI_ART.ink,
      alpha: 0.96,
      hotLine: UI_ART.panelGold
    }));
    overlay.add(
      this.add
        .text(ARENA.width / 2, 126, settings.title, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "30px",
          color: "#edf6ff"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(228, 174, settings.language, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#ffd479"
        })
        .setOrigin(0.5)
    );
    overlay.add(addActionButton(this, 330, 174, 84, 30, "EN", () => this.setSettingsLocale("en")));
    overlay.add(addActionButton(this, 430, 174, 84, 30, "中文", () => this.setSettingsLocale("zh")));

    overlay.add(
      this.add
        .text(228, 220, `${settings.audio}: ${this.gameSettings.muted ? settings.muted : settings.live}`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#ffd479"
        })
        .setOrigin(0.5)
    );
    overlay.add(addActionButton(
      this,
      386,
      220,
      150,
      30,
      this.gameSettings.muted ? settings.live : settings.muted,
      () => this.setAudioMuted(!this.gameSettings.muted)
    ));

    overlay.add(
      this.add
        .text(228, 266, `${settings.volume}: ${Math.round(this.gameSettings.masterVolume * 100)}%`, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#ffd479"
        })
        .setOrigin(0.5)
    );
    overlay.add(addActionButton(this, 330, 266, 84, 30, settings.low, () => this.setVolume(0.35)));
    overlay.add(addActionButton(this, 430, 266, 84, 30, settings.medium, () => this.setVolume(0.7)));
    overlay.add(addActionButton(this, 530, 266, 84, 30, settings.high, () => this.setVolume(1)));

    overlay.add(
      this.add
        .text(ARENA.width / 2, 316, settings.controls, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "14px",
          color: "#8cffc8"
        })
        .setOrigin(0.5)
    );
    overlay.add(
      this.add
        .text(ARENA.width / 2, 370, settings.controlLines.join("\n"), {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "12px",
          color: "#d7e6f4",
          align: "center",
          lineSpacing: 5,
          wordWrap: { width: 520 }
        })
        .setOrigin(0.5)
    );
    overlay.add(addActionButton(this, ARENA.width / 2, 460, 132, 34, settings.close, () => this.closeSettingsOverlay()));
    this.settingsOverlay = overlay;
  }

  private closeSettingsOverlay() {
    this.settingsOverlay?.destroy(true);
    this.settingsOverlay = undefined;
  }

  private showOnboardingIfNeeded() {
    if (this.onboardingDismissed || this.phase !== "combat" || this.onboardingOverlay) {
      return;
    }

    const ui = this.getUiText().onboarding;
    const overlay = this.add.container(0, 0);
    overlay.setDepth(84);
    overlay.add(addPanelFrame(this, 600, 466, 390, 110, {
      fill: UI_ART.ink,
      alpha: 0.94,
      hotLine: UI_ART.panelGold
    }));
    overlay.add(
      this.add
        .text(430, 430, ui.title, {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "16px",
          color: "#ffd479"
        })
        .setOrigin(0, 0.5)
    );
    overlay.add(
      this.add
        .text(430, 474, ui.lines.join("\n"), {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "11px",
          color: "#d7e6f4",
          lineSpacing: 3,
          wordWrap: { width: 225 }
        })
        .setOrigin(0, 0.5)
    );
    overlay.add(addActionButton(this, 732, 470, 116, 34, ui.close, () => this.dismissOnboarding()));
    this.onboardingOverlay = overlay;
  }

  private dismissOnboarding() {
    this.onboardingOverlay?.destroy(true);
    this.onboardingOverlay = undefined;
    this.onboardingDismissed = true;

    if (typeof window === "undefined") {
      return;
    }

    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
    } catch {
      // Onboarding dismissal is non-critical if storage is unavailable.
    }
  }

  private setSettingsLocale(locale: Locale) {
    this.applyGameSettings(updateSettings(this.gameSettings, { locale }), { refresh: true });
  }

  private setVolume(masterVolume: number) {
    this.applyGameSettings(updateSettings(this.gameSettings, { masterVolume }), { refresh: true });
  }

  private setAudioMuted(muted: boolean) {
    this.applyGameSettings(updateSettings(this.gameSettings, { muted }), { refresh: true });
  }

  private loadSettings() {
    if (typeof window === "undefined") {
      return createDefaultSettings(this.locale);
    }

    try {
      return parseStoredSettings(window.localStorage.getItem(SETTINGS_STORAGE_KEY), this.locale);
    } catch {
      return createDefaultSettings(this.locale);
    }
  }

  private loadOnboardingDismissed() {
    if (typeof window === "undefined") {
      return false;
    }

    try {
      return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  }

  private saveSettings() {
    if (typeof window === "undefined") {
      return;
    }

    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, serializeSettings(this.gameSettings));
    } catch {
      // Settings are still applied for the current session if storage is unavailable.
    }
  }

  private applyGameSettings(
    settings: GameSettings,
    options: { persist?: boolean; refresh?: boolean } = {}
  ) {
    const previousLocale = this.locale;
    const settingsWasOpen = Boolean(this.settingsOverlay);
    this.gameSettings = settings;
    this.locale = settings.locale;
    this.soundDirector.setMasterVolume(settings.masterVolume);
    this.soundDirector.setMuted(settings.muted);

    if (options.persist !== false) {
      this.saveSettings();
    }

    if (options.refresh === false) {
      return;
    }

    if (this.phase === "menu" && previousLocale !== settings.locale) {
      this.showMenu();
    } else {
      this.updateVisuals();
    }

    if (settingsWasOpen) {
      this.showSettingsOverlay();
    }
  }

  private registerDebugBridge() {
    const debugWindow = window as Window & {
      __orbitalFoundry?: {
        getSnapshot: () => ReturnType<GameScene["getSnapshot"]>;
        getAudioState: () => ReturnType<SoundDirector["getDebugState"]>;
        getLocale: () => Locale;
        setLocale: (locale: Locale) => void;
        toggleSettings: () => void;
        setVolume: (value: number) => void;
        setAudioMuted: (isMuted: boolean) => void;
        setVirtualMoveVector: (x: number, y: number) => void;
        setVirtualDashPressed: (pressed: boolean) => void;
        setVirtualConfirmPressed: (pressed: boolean) => void;
        dismissOnboarding: () => void;
        forceDraft: () => void;
        forceSummary: (victory: boolean) => void;
        pickDraft: (index: number) => void;
        showBriefing: (chassisId?: string) => void;
        startRun: (chassisId?: string) => void;
        dismissChapterCard: () => void;
        setScrap: (amount: number) => void;
        setPlayerPosition: (x: number, y: number) => void;
        setStage: (stageIndex: number) => void;
        clearEnemies: () => void;
        setIgnitionTowerPhase: (phase: "load" | "stabilize" | "ignite" | "complete") => void;
        spawnEnemy: (kind: keyof typeof ENEMY_ARCHETYPES) => void;
        primeThreatTelegraph: (kind?: keyof typeof ENEMY_ARCHETYPES) => void;
        connectVoiceRoom: () => Promise<void>;
        leaveVoiceRoom: () => Promise<void>;
        failNextVoiceJoin: () => void;
        enableAlchemeVoice: (config?: Partial<Pick<AlchemeVoiceRoomAdapterOptions, "apiBaseUrl" | "externalAppId" | "roomType" | "parentCircleId">> & { providerMode?: AlchemeVoiceProviderMode }) => Promise<void>;
        setExternalRoomId: (roomId: string | null) => void;
        setCoopStage: (stageId: string) => boolean;
        __debugAddRemotePlayer: (player: Partial<TeamPlayerState> & { id: string }) => void;
        __debugDamageTeamPlayer: (playerId: string, amount: number) => void;
        __debugSpawnScrapDrop: (x: number, y: number, value?: number) => void;
        __debugBreakCoopDataChannelPublish: () => boolean;
        sendAlchemeChatMessage: (text: string) => Promise<void>;
        refreshAlchemeChat: () => Promise<void>;
        retryAlchemeChat: () => Promise<void>;
        submitAlchemeChatMessages: (envelopeIds: string[]) => Promise<Array<{
          envelopeId: string;
          sourceMaterialId: number;
          circleId: number;
          lifecycleStatus: string;
        }>>;
        connectAlchemeWallet: () => Promise<void>;
        useMockVoice: () => Promise<void>;
        toggleVoiceMute: () => Promise<void>;
        setRemoteVoiceSpeaking: (isSpeaking: boolean) => Promise<void>;
        hostCoopRoom: () => Promise<void>;
        joinCoopRoom: () => Promise<void>;
        toggleCoopReady: () => void;
        startCoopRun: () => Promise<void>;
        leaveCoopRoom: () => Promise<void>;
        restart: () => void;
      };
      render_game_to_text?: () => string;
      advanceTime?: (ms: number) => void | Promise<void>;
    };

    debugWindow.__orbitalFoundry = {
      getSnapshot: () => this.getSnapshot(),
      getAudioState: () => this.soundDirector.getDebugState(),
      getLocale: () => this.locale,
      setLocale: (locale: Locale) => {
        this.setSettingsLocale(locale);
      },
      toggleSettings: () => this.toggleSettingsOverlay(),
      setVolume: (value: number) => this.setVolume(value),
      setAudioMuted: (isMuted: boolean) => this.setAudioMuted(isMuted),
      setVirtualMoveVector: (x: number, y: number) => this.setVirtualMoveVector(x, y),
      setVirtualDashPressed: (pressed: boolean) => {
        this.virtualDashPressed = pressed;
      },
      setVirtualConfirmPressed: (pressed: boolean) => {
        this.virtualConfirmPressed = pressed;
      },
      dismissOnboarding: () => this.dismissOnboarding(),
      forceDraft: () => this.showDraft(),
      forceSummary: (victory: boolean) => this.showSummary(victory),
      pickDraft: (index: number) => this.pickDraft(index),
      showBriefing: (chassisId?: string) => this.showLaunchBriefing(chassisId ?? this.currentChassisId),
      startRun: (chassisId?: string) => this.beginCombatRun(chassisId ?? this.currentChassisId),
      dismissChapterCard: () => this.dismissChapterCard(),
      setScrap: (amount: number) => {
        this.scrap = Math.max(0, Math.round(amount));
      },
      setPlayerPosition: (x: number, y: number) => {
        this.player.x = Phaser.Math.Clamp(Math.round(x), ARENA.padding, ARENA.width - ARENA.padding);
        this.player.y = Phaser.Math.Clamp(Math.round(y), ARENA.padding, ARENA.height - ARENA.padding);
      },
      setStage: (stageIndex: number) => {
        this.clearOverlay();
        this.clearRuntime();
        this.beginStage(stageIndex, { skipChapterCard: true });
      },
      clearEnemies: () => {
        for (const enemy of this.enemies) {
          this.destroyEnemy(enemy);
        }
        this.enemies = [];
        this.enemyProjectiles.forEach((projectile) => projectile.sprite.destroy());
        this.enemyProjectiles = [];
      },
      setIgnitionTowerPhase: (phase: "load" | "stabilize" | "ignite" | "complete") => {
        if (this.getCurrentStage().id !== "ignite-tower") {
          return;
        }

        if (phase === "load") {
          this.ignitionTowerState = createIgnitionTowerState();
          return;
        }

        if (phase === "stabilize") {
          this.ignitionTowerState = {
            ...createIgnitionTowerState(),
            phase: "stabilize",
            loadProgress: 3.4
          };
          return;
        }

        if (phase === "ignite") {
          this.ignitionTowerState = {
            ...createIgnitionTowerState(),
            phase: "ignite",
            loadProgress: 3.4,
            stabilizeProgress: 6.2
          };
          return;
        }

        this.ignitionTowerState = {
          ...createIgnitionTowerState(),
          phase: "complete",
          loadProgress: 3.4,
          stabilizeProgress: 6.2,
          ignitionProgress: 2.6,
          isComplete: true
        };
      },
      spawnEnemy: (kind: keyof typeof ENEMY_ARCHETYPES) => this.spawnEnemy(kind),
      __debugSpawnScrapDrop: (x: number, y: number, value = 6) => this.debugSpawnScrapDrop(x, y, value),
      primeThreatTelegraph: (kind?: keyof typeof ENEMY_ARCHETYPES) => {
        const target = kind
          ? this.enemies.find((enemy) => enemy.kind === kind)
          : this.enemies.find((enemy) => enemy.kind === "forge-warden" || enemy.kind === "siege-priest");

        if (!target) {
          return;
        }

        this.queueEnemyAttack(target);
      },
      __debugDamageTeamPlayer: (playerId: string, amount: number) => this.applyTeamPlayerDamage(playerId, amount),
      __debugBreakCoopDataChannelPublish: () => this.debugBreakCoopDataChannelPublish(),
      connectVoiceRoom: () => this.connectDemoVoiceRoom(),
      leaveVoiceRoom: () => this.leaveDemoVoiceRoom(),
      failNextVoiceJoin: () => this.failNextDemoVoiceJoin(),
      enableAlchemeVoice: (config) => this.enableAlchemeVoiceAdapter(config),
      setExternalRoomId: (roomId) => this.setExternalRoomIdOverride(roomId),
      setCoopStage: (stageId) => this.setSelectedCoopStage(stageId),
      __debugAddRemotePlayer: (player) => this.debugAddRemotePlayer(player),
      sendAlchemeChatMessage: (text: string) => this.sendAlchemeChatMessage(text),
      refreshAlchemeChat: () => this.refreshAlchemeChat(),
      retryAlchemeChat: () => this.retryAlchemeChat(),
      submitAlchemeChatMessages: (envelopeIds: string[]) => this.submitAlchemeChatMessages(envelopeIds),
      connectAlchemeWallet: () => this.connectAlchemeWallet(),
      useMockVoice: () => this.useMockVoiceAdapter(),
      toggleVoiceMute: () => this.toggleDemoVoiceMute(),
      setRemoteVoiceSpeaking: (isSpeaking: boolean) => this.setDemoRemoteSpeaking(isSpeaking),
      hostCoopRoom: () => this.hostDemoCoopRoom(),
      joinCoopRoom: () => this.joinDemoCoopRoom(),
      toggleCoopReady: () => this.toggleDemoCoopReady(),
      startCoopRun: () => this.startCoopRun(),
      leaveCoopRoom: () => this.leaveDemoCoopRoom(),
      restart: () => this.beginCombatRun(this.currentChassisId)
    };
    debugWindow.render_game_to_text = () => this.renderGameToText();
    debugWindow.advanceTime = (ms: number) => {
      for (const step of splitFixedTimeSteps(ms, 50)) {
        this.update(this.runtimeClock, step);
      }

      return new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
      });
    };
  }

  private getSnapshot() {
    return {
      phase: this.phase,
      locale: this.locale,
      settings: { ...this.gameSettings },
      onboardingVisible: Boolean(this.onboardingOverlay),
      currentChassisId: this.currentChassisId,
      waveIndex: this.waveIndex,
      stageId: this.getCurrentStage().id,
      hull: Math.round(this.player.hull),
      shield: Math.round(this.shield),
      heat: Math.round(this.overheat.heat),
      dash: {
        ready: this.dash.cooldownRemaining <= 0,
        active: this.dash.isDashing,
        cooldownRemaining: Number(this.dash.cooldownRemaining.toFixed(2))
      },
      combo: this.comboCount,
      scrap: this.scrap,
      enemies: this.enemies.length,
      corpses: this.corpses.length,
      combatDecals: this.combatDecals.length,
      profile: { ...this.profile },
      unlockedModuleIds: getUnlockedModuleIds(this.profile),
      loadout: [...this.loadout],
      draftOffers: this.draftOffers.map((offer) => offer.id),
      localizedDraftOffers: this.draftOffers.map((offer) => localizeDraftOffer(offer, this.locale)),
      stageObjective: this.getObjectiveStatusLine(),
      build: this.getLocalizedBuildIdentity().name,
      directives: [...this.directiveIds],
      telegraphs: this.enemies
        .filter((enemy) => enemy.pendingAttack)
        .map((enemy) => ({
          kind: enemy.kind,
          name: enemy.pendingAttack ? localizeAttackName(enemy.pendingAttack.plan.attackName, this.locale) : this.getUiText().threats.unknown,
          secondsRemaining: Number((enemy.pendingAttack?.timer ?? 0).toFixed(2))
        })),
      audio: this.soundDirector.getDebugState(),
      voice: this.getVoiceSummary(),
      chat: this.getAlchemeTextSummary(),
      coop: this.getDemoCoopSummary(),
      sync: this.getCoopSyncSummary(),
      summaryConnectionLine: this.summaryOverlay ? this.getSummaryConnectionLine() : null,
      completionReceipt: this.latestCompletionReceipt,
      solanaMemoPreview: this.latestCompletionReceipt
        ? createRunResultMemo({
            cluster: "devnet",
            matchId: this.latestCompletionReceipt.matchId,
            result: this.latestCompletionReceipt
          })
        : null,
      stageKnowledge: {
        assistMultiplier: Number(this.getCurrentStageKnowledgeAssistMultiplier().toFixed(2)),
        latestInsight: this.latestStageKnowledgeInsight,
        discovered: this.profile.discoveredStageKnowledge
      },
      team: {
        localPeerId: this.getCurrentTeamState().localPeerId,
        players: this.getCurrentTeamState().players.map((player) => ({
          id: player.id,
          displayName: player.displayName,
          x: Math.round(player.x),
          y: Math.round(player.y),
          hull: Math.round(player.hull),
          isLocal: Boolean(player.isLocal),
          isAlive: player.isAlive,
          status: player.status,
          reviveProgress: Number(player.reviveProgress.toFixed(2))
        }))
      },
      objectiveDebug: {
        kind: this.getCurrentStage().objective.kind,
        progress: this.getCurrentObjectiveProgressValue(),
        isComplete: this.isCurrentStageObjectiveComplete()
      }
    };
  }

  private renderGameToText() {
    if (this.phase === "menu") {
      const nextUnlock = getNextUnlock(this.profile);
      const stage = this.getLocalizedStage();
      const ui = this.getUiText();

      return JSON.stringify({
        coordinateSystem: "origin top-left; +x right; +y down",
        locale: this.locale,
        settings: { ...this.gameSettings },
        onboardingVisible: Boolean(this.onboardingOverlay),
        phase: this.phase,
        currentChassisId: this.currentChassisId,
        chapter: {
          number: stage.chapter,
          title: stage.chapterTitle,
          stageId: stage.id
        },
        career: {
          lifetimeScrap: this.profile.lifetimeScrap,
          bestScrap: this.profile.bestScrap,
          attemptLog: this.profile.attemptLog.slice(0, 3),
          chapterLedger: this.profile.chapterLedger,
          discoveredStageKnowledge: this.profile.discoveredStageKnowledge
        },
        directives: this.directiveIds.map((directiveId) => localizeDirectiveText(directiveId, this.locale).name),
	        nextUnlock: nextUnlock
	          ? {
	              moduleId: nextUnlock.moduleId,
	              remaining: nextUnlock.remaining
	            }
	          : null,
        voice: this.getVoiceSummary(),
        chat: this.getAlchemeTextSummary(),
        coop: this.getDemoCoopSummary(),
        menuControls: [ui.menu.coOp.solo, ui.menu.coOp.hint],
	        options: CHASSIS_DEFINITIONS.map((chassis) => ({
          id: chassis.id,
          starterModules: chassis.starterModules,
          starterBuild: localizeBuildIdentity(getBuildIdentity(chassis.starterModules), this.locale).name
        }))
      });
    }

    if (this.phase === "briefing") {
      const stage = this.getLocalizedStage();

      return JSON.stringify({
        coordinateSystem: "origin top-left; +x right; +y down",
        locale: this.locale,
        settings: { ...this.gameSettings },
        onboardingVisible: Boolean(this.onboardingOverlay),
        phase: this.phase,
        currentChassisId: this.currentChassisId,
        chapter: {
          number: stage.chapter,
          title: stage.chapterTitle,
          stageId: stage.id,
          label: stage.label,
          objective: stage.objectiveLabel,
          briefing: stage.briefing
        },
	        build: this.getLocalizedBuildIdentity(),
	        directives: this.directiveIds.map((directiveId) => localizeDirectiveText(directiveId, this.locale).name),
      latestArchive: this.profile.attemptLog[0] ?? null,
      stageKnowledge: {
        assistMultiplier: Number(this.getCurrentStageKnowledgeAssistMultiplier().toFixed(2)),
        latestInsight: this.latestStageKnowledgeInsight,
        discovered: this.profile.discoveredStageKnowledge
      },
      voice: this.getVoiceSummary(),
		        chat: this.getAlchemeTextSummary(),
		        coop: this.getDemoCoopSummary()
	      });
    }

    if (this.phase === "chapter-card") {
      const stage = this.getLocalizedStage();

      return JSON.stringify({
        coordinateSystem: "origin top-left; +x right; +y down",
        locale: this.locale,
        settings: { ...this.gameSettings },
        onboardingVisible: Boolean(this.onboardingOverlay),
        phase: this.phase,
        chapter: {
          number: stage.chapter,
          title: stage.chapterTitle,
          stageId: stage.id,
          label: stage.label
	        },
	        chapterCard: this.activeChapterCard,
	        timer: Number(this.chapterCardTimer.toFixed(2)),
		        voice: this.getVoiceSummary(),
		        chat: this.getAlchemeTextSummary(),
		        coop: this.getDemoCoopSummary()
	      });
    }

    const stage = this.getLocalizedStage();

    return JSON.stringify({
      coordinateSystem: "origin top-left; +x right; +y down",
      locale: this.locale,
      settings: { ...this.gameSettings },
      onboardingVisible: Boolean(this.onboardingOverlay),
      phase: this.phase,
      waveIndex: this.waveIndex,
      chapter: {
        number: stage.chapter,
        title: stage.chapterTitle,
        stageId: stage.id,
        label: stage.label,
        objective: stage.objectiveLabel,
        briefing: stage.briefing,
        status: this.getObjectiveStatusLine(),
        breatherSeconds: Number(this.stageBreatherTimer.toFixed(2))
      },
      currentChassisId: this.currentChassisId,
      player: {
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
        hull: Math.round(this.player.hull),
        shield: Math.round(this.shield),
        heat: Math.round(this.overheat.heat),
        dashReady: this.dash.cooldownRemaining <= 0,
        dashActive: this.dash.isDashing,
        dashCooldown: Number(this.dash.cooldownRemaining.toFixed(2))
      },
      combo: this.comboCount,
      enemies: this.enemies.slice(0, 8).map((enemy) => ({
        kind: enemy.kind,
        x: Math.round(enemy.x),
        y: Math.round(enemy.y),
        hp: Math.round(enemy.hp)
      })),
      enemyShots: this.enemyProjectiles.slice(0, 8).map((projectile) => ({
        x: Math.round(projectile.x),
        y: Math.round(projectile.y),
        damage: projectile.damage,
        color: projectile.color
      })),
      scrapDrops: this.scrapDrops.length,
      corpses: this.corpses.length,
      combatDecals: this.combatDecals.length,
      career: {
        lifetimeScrap: this.profile.lifetimeScrap,
        bestScrap: this.profile.bestScrap,
        discoveredStageKnowledge: this.profile.discoveredStageKnowledge
      },
      stageKnowledge: {
        assistMultiplier: Number(this.getCurrentStageKnowledgeAssistMultiplier().toFixed(2)),
        latestInsight: this.latestStageKnowledgeInsight,
        discovered: this.profile.discoveredStageKnowledge
      },
      objectivePrompt: this.getObjectiveGuidanceModel().prompt,
      missionObjects: this.describeMissionObjects(),
      modules: this.loadout.filter((moduleId): moduleId is string => Boolean(moduleId)),
      build: this.getLocalizedBuildIdentity(),
      directives: this.directiveIds.map((directiveId) => localizeDirectiveText(directiveId, this.locale).name),
      telegraphs: this.enemies
        .filter((enemy) => enemy.pendingAttack)
        .map((enemy) => ({
          kind: enemy.kind,
          name: enemy.pendingAttack ? localizeAttackName(enemy.pendingAttack.plan.attackName, this.locale) : this.getUiText().threats.unknown,
          secondsRemaining: Number((enemy.pendingAttack?.timer ?? 0).toFixed(2)),
          shots: enemy.pendingAttack?.plan.shots.length ?? 0
        })),
	      audio: this.soundDirector.getDebugState(),
		      voice: this.getVoiceSummary(),
		      chat: this.getAlchemeTextSummary(),
		      coop: this.getDemoCoopSummary(),
	      ignitionTower:
          this.getCurrentStage().id === "ignite-tower"
            ? {
                phase: this.ignitionTowerState.phase,
                load: Number(this.ignitionTowerState.loadProgress.toFixed(2)),
                stabilize: Number(this.ignitionTowerState.stabilizeProgress.toFixed(2)),
                ignite: Number(this.ignitionTowerState.ignitionProgress.toFixed(2))
              }
            : null,
      boss: this.enemies.find((enemy) => enemy.kind === "forge-warden")
        ? {
            hp: Math.round(this.enemies.find((enemy) => enemy.kind === "forge-warden")?.hp ?? 0),
            phase: this.enemies.find((enemy) => enemy.kind === "forge-warden")?.bossPhase ?? 1
          }
        : null
    });
  }

  private getCurrentBuildIdentity() {
    return getBuildIdentity(this.loadout);
  }

  private getObjectiveGuidanceModel() {
    const guidance = getObjectiveGuidance(this.getLocalizedStage(), {
      gateBalanceState: this.gateBalanceState,
      recoveryState: this.recoveryState
    });

    return {
      ...guidance,
      prompt: localizeObjectivePrompt(guidance.prompt, this.locale)
    };
  }

  private getArchiveLine(victory: boolean, stage: CampaignStage, buildName: string) {
    const archive = this.getUiText().archive;

    if (victory && stage.id === "final-ignition") {
      return archive.finalVictory(buildName);
    }

    if (victory) {
      return archive.victory(getSpeakerName(stage.transmission.speaker, this.locale), stage.label, buildName);
    }

    if (stage.chapter === 1) {
      return archive.chapter1Defeat(stage.label);
    }

    if (stage.chapter === 2) {
      return archive.chapter2Defeat(stage.label);
    }

    if (stage.chapter === 3) {
      return archive.chapter3Defeat(stage.label);
    }

    return archive.chapter4Defeat(stage.label);
  }

  private describeMissionObjects() {
    const objective = this.getCurrentStage().objective;

    if (objective.kind === "single-node") {
      return {
        kind: objective.kind,
        targetId: objective.target.id,
        progress: Number(this.repairNodeState.progress.toFixed(2))
      };
    }

    if (objective.kind === "dual-balance") {
      return {
        kind: objective.kind,
        left: Number(this.gateBalanceState.leftCharge.toFixed(2)),
        right: Number(this.gateBalanceState.rightCharge.toFixed(2)),
        stable: Number(this.gateBalanceState.stableTime.toFixed(2))
      };
    }

    if (objective.kind === "pickup-deliver") {
      return {
        kind: objective.kind,
        collected: this.recoveryState.isCollected,
        delivered: this.recoveryState.isDelivered
      };
    }

    if (objective.kind === "escort") {
      return {
        kind: objective.kind,
        progress: Number(this.escortProgressRatio().toFixed(2)),
        position: this.escortState
          ? {
              x: Math.round(this.escortState.position.x),
              y: Math.round(this.escortState.position.y)
            }
          : null
      };
    }

    if (objective.kind === "sequential-nodes") {
      return {
        kind: objective.kind,
        activeNodeIndex: this.sequentialNodesState?.activeNodeIndex ?? 0,
        progress: this.sequentialNodesState?.progress.map((entry) => Number(entry.toFixed(2))) ?? []
      };
    }

    return {
      kind: objective.kind,
      progress: Number((this.holdZoneState?.progress ?? 0).toFixed(2))
    };
  }

  private recalculateLoadoutState(preserveExistingShield: boolean) {
    const previousMaxShield = this.maxShield;
    const chassis = getChassisDefinition(this.currentChassisId);
    this.loadoutBonuses = computeLoadoutBonuses(this.loadout);
    this.maxShield =
      this.loadoutBonuses.shieldMaxBonus +
      chassis.bonuses.shieldBonus +
      this.directiveBonuses.shieldMaxBonus;

    if (this.maxShield <= 0) {
      this.shield = 0;
      return;
    }

    if (!preserveExistingShield || previousMaxShield === 0) {
      this.shield = this.maxShield;
      return;
    }

    this.shield = Math.min(this.maxShield, this.shield + (this.maxShield - previousMaxShield));
  }

  private updateShield(dt: number) {
    this.shieldRegenDelay = Math.max(0, this.shieldRegenDelay - dt);

    if (this.maxShield <= 0 || this.shieldRegenDelay > 0) {
      return;
    }

    this.shield = Math.min(this.maxShield, this.shield + this.loadoutBonuses.shieldRegenPerSecond * dt);
  }

  private applyPlayerDamage(amount: number) {
    amount *= getDashDamageMultiplier(this.dash);
    this.shieldRegenDelay = 1.1;

    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, amount);
      this.shield -= absorbed;
      amount -= absorbed;
    }

    if (amount > 0) {
      this.player.hull = Math.max(0, this.player.hull - amount);
      if (this.player.hull <= 0) {
        this.localReviveProgress = 0;
      }
      this.damageFlash = Math.min(1, this.damageFlash + 0.35);
    }

    this.cameras.main.shake(80, 0.0025);
    if (this.damageSoundCooldown <= 0) {
      this.soundDirector.play("player-hurt", amount > 10 ? 1 : 0.74);
      this.damageSoundCooldown = 0.08;
    }
  }

  private spawnScrap(x: number, y: number, count: number) {
    for (let index = 0; index < count; index += 1) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const speed = Phaser.Math.FloatBetween(18, 46);
      const assetKey = SCRAP_ASSET_KEYS[(this.scrapDrops.length + index) % SCRAP_ASSET_KEYS.length];
      const size = Phaser.Math.FloatBetween(13, 18);
      const sprite = this.add
        .image(x, y, assetKey)
        .setDisplaySize(size, size)
        .setRotation(angle)
        .setAlpha(0.92)
        .setDepth(3)
        .setBlendMode(Phaser.BlendModes.SCREEN);

      this.scrapDrops.push({
        sprite,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        value: 6,
        spin: Phaser.Math.FloatBetween(-4.5, 4.5)
      });
    }
  }

  private debugSpawnScrapDrop(x: number, y: number, value: number) {
    const assetKey = SCRAP_ASSET_KEYS[this.scrapDrops.length % SCRAP_ASSET_KEYS.length];
    const sprite = this.add
      .image(x, y, assetKey)
      .setDisplaySize(16, 16)
      .setRotation(0)
      .setAlpha(0.92)
      .setDepth(3)
      .setBlendMode(Phaser.BlendModes.SCREEN);

    this.scrapDrops.push({
      sprite,
      x,
      y,
      vx: 0,
      vy: 0,
      value: Math.max(1, Math.round(value)),
      spin: 0
    });
  }

  private updateScrapDrops(dt: number) {
    const pullRadius =
      BASE_SCRAP_PICKUP_RADIUS +
      this.loadoutBonuses.scrapMagnetRadius +
      this.directiveBonuses.magnetRadiusBonus;
    const chassis = getChassisDefinition(this.currentChassisId);

    for (let index = this.scrapDrops.length - 1; index >= 0; index -= 1) {
      const scrap = this.scrapDrops[index];
      const collector = this.getNearestScrapCollector(scrap);
      if (!collector) {
        continue;
      }

      const dx = collector.x - scrap.x;
      const dy = collector.y - scrap.y;
      const distance = Math.max(1, Math.hypot(dx, dy));

      scrap.vx *= 0.94;
      scrap.vy *= 0.94;

      if (distance <= pullRadius) {
        const pull = distance < 44 ? 240 : 120;
        scrap.vx += (dx / distance) * pull * dt;
        scrap.vy += (dy / distance) * pull * dt;
      }

      scrap.x += scrap.vx * dt;
      scrap.y += scrap.vy * dt;
      scrap.sprite.setPosition(scrap.x, scrap.y).setRotation(scrap.sprite.rotation + scrap.spin * dt);

      if (distance <= 20) {
        const gained = Math.round(
          scrap.value *
            this.loadoutBonuses.scrapBonusMultiplier *
            this.directiveBonuses.scrapBonusMultiplier *
            chassis.bonuses.scrapGainMultiplier
        );
        this.scrap += gained;
        this.addFloatingText(scrap.x, scrap.y - 8, `+${gained}`, "#ffd479");
        if (this.pickupSoundCooldown <= 0) {
          this.soundDirector.play("scrap-pickup");
          this.pickupSoundCooldown = 0.05;
        }
        scrap.sprite.destroy();
        this.scrapDrops.splice(index, 1);
      }
    }
  }

  private getNearestScrapCollector(scrap: { x: number; y: number }) {
    return this.getCurrentTeamState().players
      .filter((player) => player.isAlive && player.status === "alive")
      .sort((left, right) => {
        const leftDistance = Math.hypot(left.x - scrap.x, left.y - scrap.y);
        const rightDistance = Math.hypot(right.x - scrap.x, right.y - scrap.y);
        return leftDistance - rightDistance;
      })[0] ?? null;
  }

  private addImpactBurst(x: number, y: number, color: number, radius: number) {
    const pulse = this.add
      .image(x, y, GENERATED_ASSETS.fxShockwaveRing.key)
      .setDisplaySize(radius * 2.25, radius * 2.25)
      .setTint(color)
      .setScale(0.22)
      .setAlpha(0.78)
      .setDepth(7)
      .setBlendMode(Phaser.BlendModes.ADD);
    const core = this.add
      .image(x, y, GENERATED_ASSETS.fxImpactCore.key)
      .setDisplaySize(Math.max(46, radius * 1.55), Math.max(46, radius * 1.55))
      .setTint(color)
      .setScale(0.34)
      .setAlpha(0.9)
      .setDepth(8)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: pulse,
      scale: 1,
      alpha: 0,
      duration: 300,
      onComplete: () => pulse.destroy()
    });
    this.tweens.add({
      targets: core,
      scale: 1.08,
      alpha: 0,
      duration: 150,
      onComplete: () => core.destroy()
    });
  }

  private addShockwave(x: number, y: number, color: number, radius: number) {
    const ring = this.add
      .image(x, y, GENERATED_ASSETS.fxShockwaveRing.key)
      .setDisplaySize(radius * 2.2, radius * 2.2)
      .setTint(color)
      .setScale(0.18)
      .setAlpha(0.78)
      .setDepth(8)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 460,
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy()
    });
  }

  private addSparkBurst(x: number, y: number, color: number, count: number) {
    for (let index = 0; index < count; index += 1) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const distance = Phaser.Math.FloatBetween(18, 46);
      const spark = this.add
        .image(x, y, GENERATED_ASSETS.fxRailBolt.key)
        .setDisplaySize(Phaser.Math.FloatBetween(10, 20), Phaser.Math.FloatBetween(4, 7))
        .setTint(color)
        .setAlpha(0.9)
        .setRotation(angle)
        .setDepth(8)
        .setBlendMode(Phaser.BlendModes.ADD);

      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        alpha: 0,
        scaleX: 0.35,
        duration: Phaser.Math.Between(180, 320),
        ease: "Cubic.easeOut",
        onComplete: () => spark.destroy()
      });
    }
  }

  private addHitSlash(x: number, y: number, angle: number, color: number) {
    const slash = this.add
      .image(x, y, GENERATED_ASSETS.fxHitSlash.key)
      .setDisplaySize(54, 14)
      .setTint(color)
      .setAlpha(0.9)
      .setRotation(angle + Math.PI / 2 + Phaser.Math.FloatBetween(-0.35, 0.35))
      .setDepth(9)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: slash,
      alpha: 0,
      scaleX: 1.45,
      scaleY: 0.7,
      duration: 150,
      ease: "Cubic.easeOut",
      onComplete: () => slash.destroy()
    });
  }

  private addCombatDecal(x: number, y: number, color: number, size: number, lifetime: number) {
    if (this.combatDecals.length >= 28) {
      const oldest = this.combatDecals.shift();
      oldest?.sprite.destroy();
    }

    const decal = this.add
      .image(
        x + Phaser.Math.FloatBetween(-3, 3),
        y + Phaser.Math.FloatBetween(-2, 4),
        GENERATED_ASSETS.fxScorchDecal.key
      )
      .setDisplaySize(size * Phaser.Math.FloatBetween(0.95, 1.35), size * Phaser.Math.FloatBetween(0.48, 0.7))
      .setTint(color)
      .setAlpha(0.3)
      .setRotation(Phaser.Math.FloatBetween(-0.9, 0.9))
      .setDepth(1);

    this.combatDecals.push({
      sprite: decal,
      age: 0,
      lifetime,
      baseAlpha: 0.28,
      spin: Phaser.Math.FloatBetween(-0.06, 0.06)
    });
  }

  private updateCombatDecals(dt: number) {
    for (let index = this.combatDecals.length - 1; index >= 0; index -= 1) {
      const decal = this.combatDecals[index];
      decal.age += dt;
      decal.sprite.rotation += decal.spin * dt;

      const fadeRatio = Phaser.Math.Clamp(decal.age / decal.lifetime, 0, 1);
      decal.sprite.setAlpha(decal.baseAlpha * (1 - fadeRatio));

      if (decal.age >= decal.lifetime) {
        decal.sprite.destroy();
        this.combatDecals.splice(index, 1);
      }
    }
  }

  private addMuzzleFlash(x: number, y: number, angle: number, color: number, moduleId: string) {
    const length = moduleId === "shatter-pulse" || moduleId === "flare-lance" ? 62 : 44;
    const flash = this.add
      .image(x, y, GENERATED_ASSETS.fxMuzzleFlash.key)
      .setDisplaySize(length, moduleId === "shatter-pulse" || moduleId === "flare-lance" ? 28 : 20)
      .setTint(color)
      .setAlpha(0.86)
      .setRotation(angle)
      .setDepth(8)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: flash,
      alpha: 0,
      scaleX: 1.35,
      scaleY: 0.48,
      duration: 120,
      onComplete: () => flash.destroy()
    });
  }

  private addEnemyChargeEffect(enemy: EnemyRuntime, attackPlan: EnemyAttackPlan) {
    const ring = this.add
      .image(enemy.x, enemy.y, GENERATED_ASSETS.fxChargeHalo.key)
      .setDisplaySize(enemy.radius * 5.2, enemy.radius * 5.2)
      .setTint(attackPlan.color)
      .setScale(0.5)
      .setAlpha(0.8)
      .setDepth(8)
      .setBlendMode(Phaser.BlendModes.ADD);
    const core = this.add
      .image(enemy.x, enemy.y, GENERATED_ASSETS.fxImpactCore.key)
      .setDisplaySize(enemy.radius * 2.1, enemy.radius * 2.1)
      .setTint(attackPlan.color)
      .setScale(0.34)
      .setAlpha(0.42)
      .setDepth(8)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: ring,
      scale: enemy.kind === "forge-warden" ? 1.85 : 1.42,
      alpha: 0,
      duration: Math.max(140, attackPlan.telegraphSeconds * 1000),
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy()
    });
    this.tweens.add({
      targets: core,
      scale: enemy.kind === "forge-warden" ? 3.4 : 2.4,
      alpha: 0,
      duration: Math.max(120, attackPlan.telegraphSeconds * 1000 * 0.8),
      ease: "Cubic.easeIn",
      onComplete: () => core.destroy()
    });
  }

  private addEnemyMuzzleFlash(enemy: EnemyRuntime, attackPlan: EnemyAttackPlan) {
    for (const shot of attackPlan.shots) {
      const angle = Math.atan2(shot.dy, shot.dx);
      const length = enemy.kind === "forge-warden" ? 78 : enemy.kind === "siege-priest" ? 62 : 46;
      const flash = this.add
        .image(enemy.x, enemy.y, GENERATED_ASSETS.fxMuzzleFlash.key)
        .setDisplaySize(length, enemy.kind === "forge-warden" ? 34 : 24)
        .setTint(attackPlan.color)
        .setAlpha(0.88)
        .setRotation(angle)
        .setDepth(8)
        .setBlendMode(Phaser.BlendModes.ADD);

      this.tweens.add({
        targets: flash,
        alpha: 0,
        scaleX: 1.45,
        scaleY: 0.45,
        duration: enemy.kind === "forge-warden" ? 180 : 130,
        ease: "Cubic.easeOut",
        onComplete: () => flash.destroy()
      });
    }
  }

  private addShotTracer(x1: number, y1: number, x2: number, y2: number, color: number, heavy: boolean) {
    const length = Phaser.Math.Distance.Between(x1, y1, x2, y2);
    const angle = Phaser.Math.Angle.Between(x1, y1, x2, y2);
    const tracer = this.add
      .image((x1 + x2) / 2, (y1 + y2) / 2, GENERATED_ASSETS.fxRailBolt.key)
      .setDisplaySize(length, heavy ? 24 : 16)
      .setRotation(angle)
      .setTint(color)
      .setAlpha(heavy ? 0.55 : 0.34)
      .setDepth(4)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: tracer,
      alpha: 0,
      duration: heavy ? 180 : 120,
      onComplete: () => tracer.destroy()
    });
  }

  private addFloatingText(x: number, y: number, label: string, color: string, tone: "normal" | "hit" | "kill" = "normal") {
    const text = this.add.text(x, y, label, {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: tone === "kill" ? "20px" : tone === "hit" ? "13px" : "14px",
      fontStyle: tone === "kill" ? "bold" : "normal",
      color,
      stroke: tone === "kill" ? "#160b07" : "#07111b",
      strokeThickness: tone === "kill" ? 5 : 3
    });
    text.setOrigin(0.5).setDepth(21);

    this.tweens.add({
      targets: text,
      y: y - (tone === "kill" ? 38 : 24),
      alpha: 0,
      scale: tone === "kill" ? 1.24 : 1,
      duration: tone === "kill" ? 860 : 420,
      onComplete: () => text.destroy()
    });
  }

  private syncAmbienceMood() {
    if (this.phase === "menu" || this.phase === "briefing" || this.phase === "chapter-card") {
      this.soundDirector.setAmbience("ruin");
      return;
    }

    if (this.phase === "win") {
      this.soundDirector.setAmbience("afterglow");
      return;
    }

    if (this.phase === "lose") {
      this.soundDirector.setAmbience("ruin");
      return;
    }

    if (
      this.getCurrentStage().id === "ignite-tower" &&
      (this.ignitionTowerState.phase === "ignite" || this.ignitionTowerState.phase === "complete")
    ) {
      this.soundDirector.setAmbience("ignition");
      return;
    }

    if (this.enemies.some((enemy) => enemy.kind === "forge-warden" || enemy.kind === "siege-priest")) {
      this.soundDirector.setAmbience("ignition");
      return;
    }

    this.soundDirector.setAmbience("pressure");
  }

  private syncAudioIntensity() {
    if (this.phase !== "combat" && this.phase !== "draft") {
      this.soundDirector.setIntensity(0.08);
      return;
    }

    const heatRatio = this.overheat.maxHeat > 0 ? this.overheat.heat / this.overheat.maxHeat : 0;
    const hullRisk = this.player.maxHull > 0 ? 1 - this.player.hull / this.player.maxHull : 0;
    const bossPressure = this.enemies.some((enemy) => enemy.kind === "forge-warden")
      ? 0.35
      : this.enemies.some((enemy) => enemy.kind === "siege-priest" || enemy.kind === "crusher")
        ? 0.2
        : 0;
    const telegraphPressure = Math.min(
      0.28,
      this.enemies.filter((enemy) => enemy.pendingAttack).length * 0.16
    );
    const crowdPressure = Math.min(0.28, this.enemies.length * 0.035);
    const intensity = Phaser.Math.Clamp(
      crowdPressure + bossPressure + telegraphPressure + heatRatio * 0.22 + hullRisk * 0.18,
      0.1,
      1
    );

    this.soundDirector.setIntensity(intensity);
  }

  private async configureInitialVoiceAdapter() {
    const config = readAlchemeVoiceConfigFromBrowser();
    if (!config) {
      return;
    }

    await this.enableAlchemeVoiceAdapter(config, { onlyIfTrusted: true });
  }

  private async enableAlchemeVoiceAdapter(
    config: Partial<Pick<AlchemeVoiceRoomAdapterOptions, "apiBaseUrl" | "externalAppId" | "roomType" | "parentCircleId">> & { providerMode?: AlchemeVoiceProviderMode; appRoomClaimEndpoint?: string } = {},
    walletOptions: { onlyIfTrusted?: boolean } = {}
  ) {
    if (this.voiceConnection) {
      await this.leaveDemoVoiceRoom();
    }

    try {
      const wallet = await getBrowserAlchemeWallet(walletOptions);
      const apiBaseUrl = config.apiBaseUrl ?? "http://127.0.0.1:4000/api/v1";
      const externalAppId = config.externalAppId ?? "last-ignition";
      const roomType = config.roomType ?? "party";
      const providerMode = config.providerMode ?? "livekit";
      const appRoomClaim = config.appRoomClaimEndpoint
        ? createBrowserAlchemeRoomClaimProvider(config.appRoomClaimEndpoint)
        : undefined;
      const contributionGrant = () => isDiscussionContributionAuthorized() && config.parentCircleId
        ? {
            externalAppId,
            circleId: config.parentCircleId,
            grantExpiresAt: new Date(Date.now() + 7_140_000).toISOString()
          }
        : undefined;
      this.voiceAdapter = createAlchemeVoiceRoomAdapter({
        apiBaseUrl,
        externalAppId,
        roomType,
        parentCircleId: config.parentCircleId,
        appRoomClaim,
        contributionGrant,
        wallet,
        providerClient: providerMode === "stub"
          ? createLocalAlchemeVoiceProviderClient(wallet)
          : createBrowserLiveKitVoiceProviderClient()
      });
      this.alchemeTextAdapter = createAlchemeTextRoomAdapter({
        apiBaseUrl,
        externalAppId,
        roomType,
        parentCircleId: config.parentCircleId,
        appRoomClaim,
        contributionGrant,
        messageMetadata: () => this.activeCoopRunId ? { runId: this.activeCoopRunId } : {},
        messageSourceSubmitter: createBrowserMessageSourceSubmitter(),
        wallet
      });
      this.alchemeTextConnection = null;
      this.alchemeTextSnapshot = null;
      this.voiceSnapshot = null;
    } catch (error) {
      this.voiceSnapshot = {
        provider: "livekit",
        roomId: this.getDemoVoiceRoomId(),
        status: "failed",
        localParticipantId: "k27-local",
        isMuted: false,
        participants: [],
        error: error instanceof Error ? error.message : "Alcheme voice adapter failed"
      };
    } finally {
      this.updateVoiceHud();
    }
  }

  private async connectAlchemeWallet() {
    const config = readAlchemeVoiceConfigFromBrowser();
    if (!config) {
      throw new Error("Alcheme multiplayer is not configured.");
    }
    await getBrowserAlchemeWallet();
    await this.enableAlchemeVoiceAdapter(config);
  }

  private async useMockVoiceAdapter() {
    if (this.voiceConnection) {
      await this.leaveDemoVoiceRoom();
    }

    this.voiceAdapter = createMockVoiceRoomAdapter();
    this.alchemeTextAdapter = null;
    this.alchemeTextConnection = null;
    this.alchemeTextSnapshot = null;
    this.voiceSnapshot = null;
    this.updateVoiceHud();
  }

  private getCoopTransportMode() {
    return readCoopTransportModeFromBrowser();
  }

  private getCoopMatchId() {
    return this.demoCoopState.roomId ?? this.externalRoomIdOverride ?? "room-local";
  }

  private getCoopTopic() {
    return `coop:${this.getCoopMatchId()}`;
  }

  private createCoopSender() {
    const isPlayerPeer = this.demoCoopState.role === "guest";
    const role = isPlayerPeer ? "player" : "host";
    return {
      id: this.getLocalPeerId(),
      role,
      displayName: isPlayerPeer ? "Morrow" : "K-27"
    } as const;
  }

  private async createAlchemeRelayCoopTransport() {
    const config = readAlchemeVoiceConfigFromBrowser();
    if (!config) {
      return null;
    }

    const wallet = await getBrowserAlchemeWallet();
    const appRoomClaim = config.appRoomClaimEndpoint
      ? createBrowserAlchemeRoomClaimProvider(config.appRoomClaimEndpoint)
      : undefined;
    return createAlchemeRelayTransport({
      apiBaseUrl: config.apiBaseUrl,
      externalAppId: config.externalAppId,
      roomType: config.roomType,
      parentCircleId: config.parentCircleId,
      appRoomClaim,
      externalRoomId: this.getDemoVoiceRoomId(),
      wallet,
      communicationSession: readCommunicationSession(this.voiceConnection)
    });
  }

  private async connectCoopSyncTransport() {
    const mode = this.getCoopTransportMode();
    if ((mode !== "websocket" && mode !== "broadcast" && mode !== "livekit" && mode !== "relay") || this.demoCoopState.role === "solo") {
      return;
    }

    await this.disconnectCoopSyncTransport();
    let transport: CoopTransport | null = null;
    if (mode === "websocket") {
      transport = createWebSocketTransport({ roomId: this.getCoopMatchId() });
    } else if (mode === "livekit") {
      transport = this.voiceConnection?.dataChannel
        ? createLiveKitDataTransport({ connection: this.voiceConnection })
        : await this.createAlchemeRelayCoopTransport();
    } else if (mode === "relay") {
      transport = await this.createAlchemeRelayCoopTransport();
    } else {
      transport = createBroadcastChannelTransport();
    }
    if (!transport) {
      return;
    }

    this.coopTransport = transport;
    this.unsubscribeCoopTransport = this.coopTransport.subscribe((event) => {
      this.handleCoopTransportMessage(event.message);
    });
    this.unsubscribeCoopTransportState = this.coopTransport.subscribeState?.((state) => {
      this.handleCoopTransportState(state);
    });
    if (mode === "websocket") {
      await this.coopTransport.connect(this.getCoopTopic());
    } else {
      await this.coopTransport.connect(this.getCoopTopic()).catch(() => undefined);
    }
  }

  private async disconnectCoopSyncTransport() {
    this.unsubscribeCoopTransport?.();
    this.unsubscribeCoopTransport = undefined;
    this.unsubscribeCoopTransportState?.();
    this.unsubscribeCoopTransportState = undefined;
    await this.coopTransport?.disconnect();
    this.coopTransport = null;
    this.coopRemoteInputs.clear();
    this.coopRemotePresenceSeenAt.clear();
    this.coopLastInputPublishAt = 0;
    this.coopLastPresencePingAt = 0;
    this.coopLastSnapshotPublishAt = 0;
    this.coopInputSequence = 0;
    this.guestAppliedSnapshot = createEmptyGuestAppliedSnapshotState();
    this.activeCoopRunId = null;
    this.publishedCoopResultKey = null;
    this.appliedCoopResultKey = null;
    this.coopRelayRetryMessages = [];
  }

  private async replaceCoopSyncTransport(nextTransport: CoopTransport) {
    this.unsubscribeCoopTransport?.();
    this.unsubscribeCoopTransport = undefined;
    this.unsubscribeCoopTransportState?.();
    this.unsubscribeCoopTransportState = undefined;
    const previousTransport = this.coopTransport;
    this.coopTransport = nextTransport;
    await previousTransport?.disconnect().catch(() => undefined);
    this.unsubscribeCoopTransport = nextTransport.subscribe((event) => {
      this.handleCoopTransportMessage(event.message);
    });
    this.unsubscribeCoopTransportState = nextTransport.subscribeState?.((state) => {
      this.handleCoopTransportState(state);
    });
    await nextTransport.connect(this.getCoopTopic()).catch(() => undefined);
  }

  private handleCoopTransportState(state: CoopTransportState) {
    if (state.identity && state.status === "connected") {
      const previousLocalPeerId = this.demoCoopState.localPeerId;
      const previousPlayers = new Map(this.demoCoopState.players.map((player) => [player.peerId, player]));
      const peers = state.peers.some((peer) => peer.peerId === state.identity?.peerId)
        ? state.peers
        : [
            ...state.peers,
            {
              peerId: state.identity.peerId,
              role: state.identity.role,
              displayName: state.identity.displayName
            }
          ];
      const players = [...peers]
        .sort((left, right) => Number(right.role === "host") - Number(left.role === "host") || left.peerId.localeCompare(right.peerId))
        .slice(0, 3)
        .map((peer, index) => {
          const existing = previousPlayers.get(peer.peerId) ?? (
            peer.peerId === state.identity?.peerId && previousLocalPeerId
              ? previousPlayers.get(previousLocalPeerId)
              : undefined
          );
          const isLocal = peer.peerId === state.identity?.peerId;
          return {
            peerId: peer.peerId,
            role: peer.role,
            slotIndex: index as 0 | 1 | 2,
            displayName: peer.displayName,
            ready: isLocal ? this.demoCoopState.localReady : existing?.ready ?? false,
            connected: true,
            connectionStatus: "online" as const,
            isLocal
          };
        });
      const remote = players.find((player) => !player.isLocal) ?? null;
      this.demoCoopState = {
        ...this.demoCoopState,
        role: state.identity.role === "host" ? "host" : "guest",
        roomId: state.identity.roomId,
        hostPeerId: players.find((player) => player.role === "host")?.peerId ?? null,
        localPeerId: state.identity.peerId,
        players,
        remoteReady: remote?.ready ?? false,
        remoteConnected: Boolean(remote),
        remoteDisplayName: remote?.displayName ?? null
      };
      this.updateCoopHud();
      this.notifyCoopStateChanged();
      return;
    }

    if (
      (state.status === "failed" || state.status === "disconnected") &&
      this.getCoopTransportMode() === "websocket" &&
      this.demoCoopState.role !== "solo"
    ) {
      this.demoCoopState = resetDemoCoopRoom();
      this.activeCoopRunId = null;
      this.remoteTeamPlayers = [];
      this.coopRemoteInputs.clear();
      if (this.phase !== "menu") {
        this.showMenu();
      }
      this.updateCoopHud();
      this.notifyCoopStateChanged();
      window.dispatchEvent(new CustomEvent("orbital-foundry:coop-transport-failed", {
        detail: { reason: state.reason ?? "realtime-disconnected" }
      }));
    }
  }

  private publishCoopMessage(
    message: CoopMessage,
    options: { onFailure?: () => void; retryAfterRelayMigration?: Omit<PendingCoopRelayRetry, "message"> } = {}
  ) {
    const transport = this.coopTransport;
    if (!transport) {
      return;
    }

    void transport.publish(message).catch(() => {
      if (options.retryAfterRelayMigration && transport.kind === "livekit-data") {
        this.coopRelayRetryMessages.push({
          message,
          ...options.retryAfterRelayMigration
        });
      }
      options.onFailure?.();
      if (transport === this.coopTransport) {
        void this.migrateLiveKitCoopTransportToRelay();
      } else {
        this.flushCoopRelayRetryMessages();
      }
    });
  }

  private async migrateLiveKitCoopTransportToRelay() {
    if (
      this.coopRelayMigrationPending ||
      this.getCoopTransportMode() !== "livekit" ||
      this.demoCoopState.role === "solo" ||
      this.coopTransport?.kind !== "livekit-data"
    ) {
      return;
    }

    this.coopRelayMigrationPending = true;
    try {
      const relayTransport = await this.createAlchemeRelayCoopTransport();
      if (!relayTransport) {
        return;
      }
      await this.replaceCoopSyncTransport(relayTransport);
      this.publishGuestPresencePing(true);
      this.flushCoopRelayRetryMessages();
    } finally {
      this.coopRelayMigrationPending = false;
    }
  }

  private flushCoopRelayRetryMessages() {
    const transport = this.coopTransport;
    if (transport?.kind !== "alcheme-relay" || transport.status !== "connected" || this.coopRelayRetryMessages.length === 0) {
      return;
    }

    const retryMessages = this.coopRelayRetryMessages.splice(0);
    for (const retry of retryMessages) {
      void transport.publish(retry.message)
        .then(() => retry.onSuccess?.())
        .catch(() => retry.onFailure?.());
    }
  }

  private handleCoopTransportMessage(message: CoopMessage) {
    if (message.matchId !== this.getCoopMatchId() || message.sender.id === this.getLocalPeerId()) {
      return;
    }

    if (message.type === "ping") {
      if (message.sender.role === "player" && this.demoCoopState.role === "host") {
        this.markRemoteCoopPeerOnline(message.sender.id, message.sender.displayName ?? "Morrow");
      }
      return;
    }

    if (message.type === "ready") {
      this.applyRemoteReadyMessage(message);
      return;
    }

    if (message.type === "run-start" && message.sender.role === "host") {
      this.applyCoopRunStart(message);
      return;
    }

    if (message.type === "input" && this.demoCoopState.role === "host") {
      this.markRemoteCoopPeerOnline(message.sender.id, message.sender.displayName ?? "Morrow");
      this.coopRemoteInputs.set(message.action.playerId, message.action);
      return;
    }

    if (message.type === "result" && this.demoCoopState.role === "guest" && message.sender.role === "host") {
      this.applyHostRunResult(message.result);
      return;
    }

    if (message.type === "game-snapshot" && this.demoCoopState.role === "guest") {
      const nextSnapshot = applyCoopGameSnapshot(this.guestAppliedSnapshot, message.snapshot);
      if (nextSnapshot === this.guestAppliedSnapshot) {
        return;
      }
      this.ensureStageForHostSnapshot(message.snapshot.stageId);
      this.guestAppliedSnapshot = nextSnapshot;
      this.applyHostAuthoritativeSnapshot(nextSnapshot);
    }
  }

  private applyRemoteReadyMessage(message: CoopReadyMessage) {
    if (this.demoCoopState.role === "solo") {
      return;
    }

    const displayName = message.sender.displayName ?? (message.sender.role === "host" ? "K-27 Host" : "Morrow");
    this.upsertDemoCoopPlayer({
      peerId: message.sender.id,
      role: message.sender.role === "host" ? "host" : "player",
      displayName,
      ready: message.ready,
      connected: true,
      connectionStatus: "online",
      isLocal: false
    });
    this.demoCoopState = {
      ...this.demoCoopState,
      remoteReady: message.ready,
      remoteConnected: true,
      remoteDisplayName: displayName
    };
    this.updateCoopHud();
    this.notifyCoopStateChanged();
  }

  private publishCoopReadyState() {
    if (this.demoCoopState.role === "solo") {
      return;
    }

    const message: CoopReadyMessage = {
      type: "ready",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: this.getCoopMatchId(),
      sender: this.createCoopSender(),
      sentAt: Date.now(),
      ready: this.demoCoopState.localReady
    };
    this.publishCoopMessage(message);
  }

  private async startCoopRun() {
    if (
      this.demoCoopState.role !== "host" ||
      !isDemoCoopLaunchReady(this.demoCoopState) ||
      this.coopTransport?.status !== "connected" ||
      (this.phase !== "menu" && this.phase !== "briefing")
    ) {
      throw new Error("coop_run_not_ready");
    }

    const now = Date.now();
    const message: CoopRunStartMessage = {
      type: "run-start",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: this.getCoopMatchId(),
      sender: this.createCoopSender(),
      sentAt: now,
      runId: `run-${now}-${Math.random().toString(36).slice(2, 10)}`,
      stageId: this.selectedCoopStageId,
      startedAt: now
    };

    await this.coopTransport.publish(message);
    this.applyCoopRunStart(message);
  }

  private applyCoopRunStart(message: CoopRunStartMessage) {
    if (
      message.sender.role !== "host" ||
      this.activeCoopRunId === message.runId ||
      (this.phase !== "menu" && this.phase !== "briefing") ||
      !this.setSelectedCoopStage(message.stageId)
    ) {
      return;
    }

    this.activeCoopRunId = message.runId;
    this.beginCombatRun(this.currentChassisId);
    window.dispatchEvent(new CustomEvent("orbital-foundry:coop-run-start", {
      detail: {
        runId: message.runId,
        stageId: message.stageId,
        startedAt: message.startedAt
      }
    }));
  }

  private ensureStageForHostSnapshot(stageId: string) {
    const stageIndex = CAMPAIGN_STAGES.findIndex((stage) => stage.id === stageId);
    if (stageIndex < 0) {
      return;
    }

    if (this.phase === "win" || this.phase === "lose") {
      return;
    }

    if (this.phase === "menu" || this.phase === "briefing") {
      this.beginCombatRun(this.currentChassisId);
    }

    const stageChanged = this.getCurrentStage().id !== stageId;
    if (!stageChanged && this.phase === "combat") {
      return;
    }

    this.clearOverlay();
    if (stageChanged || this.phase !== "combat") {
      this.clearRuntime();
    }
    this.beginStage(stageIndex, { skipChapterCard: true });
  }

  private applyHostAuthoritativeSnapshot(snapshot: GuestAppliedSnapshotState) {
    this.applySnapshotPlayers(snapshot.players);
    this.applySnapshotEnemies(snapshot.enemies);
    this.applySnapshotObjective(snapshot.objective);
    this.scrap = snapshot.scrap;
    this.syncDemoCoopPlayersFromSnapshot(snapshot.players);
  }

  private applySnapshotPlayers(players: GuestAppliedSnapshotState["players"]) {
    const localPeerId = this.getLocalPeerId();
    const localSnapshot = players.find((player) => player.id === localPeerId);
    if (localSnapshot) {
      this.player.x = Phaser.Math.Clamp(localSnapshot.x, ARENA.padding, ARENA.width - ARENA.padding);
      this.player.y = Phaser.Math.Clamp(localSnapshot.y, ARENA.padding, ARENA.height - ARENA.padding);
      this.player.hull = localSnapshot.status === "downed" ? 0 : Phaser.Math.Clamp(localSnapshot.hull, 0, this.player.maxHull);
      this.overheat = {
        ...this.overheat,
        heat: Phaser.Math.Clamp(localSnapshot.heat, 0, this.overheat.maxHeat)
      };
      this.localReviveProgress = localSnapshot.reviveProgress;
    }

    this.remoteTeamPlayers = players
      .filter((player) => player.id !== localPeerId)
      .map((player) => ({
        id: player.id,
        displayName: player.id === "host" ? "K-27" : "Morrow",
        x: player.x,
        y: player.y,
        hull: player.hull,
        maxHull: 100,
        heat: player.heat,
        isAlive: player.status === "alive" && player.hull > 0,
        status: player.status,
        reviveProgress: player.reviveProgress
      }));
  }

  private applySnapshotEnemies(enemies: GuestAppliedSnapshotState["enemies"]) {
    const existingEnemies = new Map(this.enemies.map((enemy) => [enemy.id, enemy]));
    const nextEnemies: EnemyRuntime[] = [];

    for (const enemySnapshot of enemies) {
      const kind = this.getSnapshotEnemyKind(enemySnapshot);
      if (!kind) {
        continue;
      }

      const existing = existingEnemies.get(enemySnapshot.id);
      existingEnemies.delete(enemySnapshot.id);

      if (existing && existing.kind === kind) {
        this.updateEnemyFromSnapshot(existing, enemySnapshot, kind);
        nextEnemies.push(existing);
        continue;
      }

      if (existing) {
        this.destroyEnemy(existing);
      }

      nextEnemies.push(this.createEnemyFromSnapshot(enemySnapshot, kind));
    }

    for (const enemy of existingEnemies.values()) {
      this.destroyEnemy(enemy);
    }

    this.enemies = nextEnemies;
  }

  private getSnapshotEnemyKind(enemy: CoopGameEntitySnapshot): keyof typeof ENEMY_ARCHETYPES | null {
    return enemy.kind in ENEMY_ARCHETYPES ? enemy.kind as keyof typeof ENEMY_ARCHETYPES : null;
  }

  private createEnemyFromSnapshot(enemy: CoopGameEntitySnapshot, kind: keyof typeof ENEMY_ARCHETYPES): EnemyRuntime {
    const archetype = ENEMY_ARCHETYPES[kind];
    const enemyHealthMultiplier = this.getCurrentCoopTuning()?.enemyHealthMultiplier ?? 1;
    const maxHp = Math.max(1, Math.ceil(archetype.hp * enemyHealthMultiplier), Math.ceil(enemy.hull));
    const sprite = this.createEnemyShape(kind, enemy.x, enemy.y);
    const artSprite = this.createEnemyArt(kind, enemy.x, enemy.y, archetype.radius);
    return {
      id: enemy.id,
      kind,
      x: enemy.x,
      y: enemy.y,
      hp: Phaser.Math.Clamp(enemy.hull, 0, maxHp),
      maxHp,
      radius: archetype.radius,
      speed: archetype.speed,
      touchDamage: archetype.touchDamage,
      scrapReward: archetype.scrapReward,
      burnTimer: 0,
      attackCooldown: 0,
      hitFlashTimer: 0,
      attackKickTimer: 0,
      bossPhase: 1,
      pendingAttack: null,
      sprite,
      artSprite
    };
  }

  private updateEnemyFromSnapshot(enemy: EnemyRuntime, snapshot: CoopGameEntitySnapshot, kind: keyof typeof ENEMY_ARCHETYPES) {
    const archetype = ENEMY_ARCHETYPES[kind];
    enemy.x = Phaser.Math.Clamp(snapshot.x, 0, ARENA.width);
    enemy.y = Phaser.Math.Clamp(snapshot.y, 0, ARENA.height);
    enemy.maxHp = Math.max(enemy.maxHp, Math.ceil(snapshot.hull), Math.ceil(archetype.hp * (this.getCurrentCoopTuning()?.enemyHealthMultiplier ?? 1)));
    enemy.hp = Phaser.Math.Clamp(snapshot.hull, 0, enemy.maxHp);
    enemy.sprite.setPosition(enemy.x, enemy.y);
    enemy.artSprite.setPosition(enemy.x, enemy.y);
  }

  private applySnapshotObjective(objective: CoopGameObjectiveSnapshot) {
    const stage = this.getCurrentStage();
    const progress = Math.max(0, objective.progress);

    if (stage.id === "ignite-tower") {
      this.applyIgnitionTowerSnapshotProgress(progress, objective.isComplete);
      return;
    }

    if (stage.objective.kind === "single-node") {
      this.repairNodeState = {
        ...this.repairNodeState,
        progress: Math.min(this.repairNodeState.requiredProgress, progress),
        isComplete: objective.isComplete
      };
      return;
    }

    if (stage.objective.kind === "dual-balance") {
      const activeCharge = progress > 0 ? this.gateBalanceState.minimumHealthyCharge : 0;
      this.gateBalanceState = {
        ...this.gateBalanceState,
        leftCharge: activeCharge,
        rightCharge: activeCharge,
        stableTime: Math.min(this.gateBalanceState.requiredStableTime, progress),
        isComplete: objective.isComplete
      };
      return;
    }

    if (stage.objective.kind === "pickup-deliver") {
      this.recoveryState = {
        isCollected: progress >= 1 || objective.isComplete,
        isDelivered: progress >= 2 || objective.isComplete
      };
      return;
    }

    if (stage.objective.kind === "escort" && this.escortState) {
      const ratio = Phaser.Math.Clamp(progress, 0, 1);
      const escortPosition = this.getEscortPositionAtRatio(this.escortState.path, ratio);
      this.escortState = {
        ...this.escortState,
        segmentIndex: escortPosition.segmentIndex,
        position: escortPosition.position,
        isComplete: objective.isComplete
      };
      return;
    }

    if (stage.objective.kind === "sequential-nodes" && this.sequentialNodesState) {
      const nodeProgress = this.distributeSequentialProgress(progress, this.sequentialNodesState.progress.length, this.sequentialNodesState.requiredSeconds);
      const activeNodeIndex = Math.min(
        nodeProgress.findIndex((entry) => entry < this.sequentialNodesState!.requiredSeconds),
        nodeProgress.length - 1
      );
      this.sequentialNodesState = {
        ...this.sequentialNodesState,
        progress: nodeProgress,
        activeNodeIndex: activeNodeIndex < 0 ? nodeProgress.length - 1 : activeNodeIndex,
        isComplete: objective.isComplete
      };
      return;
    }

    if (this.holdZoneState) {
      this.holdZoneState = {
        ...this.holdZoneState,
        progress: Math.min(this.holdZoneState.requiredSeconds, progress),
        isComplete: objective.isComplete
      };
    }
  }

  private applyIgnitionTowerSnapshotProgress(progress: number, isComplete: boolean) {
    let remaining = progress;
    const loadProgress = Math.min(this.ignitionTowerState.requiredLoadSeconds, remaining);
    remaining = Math.max(0, remaining - loadProgress);
    const stabilizeProgress = Math.min(this.ignitionTowerState.requiredStabilizeSeconds, remaining);
    remaining = Math.max(0, remaining - stabilizeProgress);
    const ignitionProgress = Math.min(this.ignitionTowerState.requiredIgnitionSeconds, remaining);
    const phase =
      isComplete
        ? "complete"
        : loadProgress < this.ignitionTowerState.requiredLoadSeconds
          ? "load"
          : stabilizeProgress < this.ignitionTowerState.requiredStabilizeSeconds
            ? "stabilize"
            : "ignite";

    this.ignitionTowerState = {
      ...this.ignitionTowerState,
      phase,
      loadProgress,
      stabilizeProgress,
      ignitionProgress,
      isComplete
    };
  }

  private getEscortPositionAtRatio(path: Array<{ x: number; y: number }>, ratio: number) {
    if (path.length <= 1) {
      return { segmentIndex: 0, position: { ...(path[0] ?? { x: ARENA.width / 2, y: ARENA.height / 2 }) } };
    }

    const segmentLengths = path.slice(0, -1).map((point, index) => {
      const next = path[index + 1]!;
      return Math.hypot(next.x - point.x, next.y - point.y);
    });
    const totalLength = segmentLengths.reduce((sum, length) => sum + length, 0);
    let distance = totalLength * ratio;

    for (let index = 0; index < segmentLengths.length; index += 1) {
      const segmentLength = segmentLengths[index]!;
      const start = path[index]!;
      const end = path[index + 1]!;
      if (distance <= segmentLength || index === segmentLengths.length - 1) {
        const segmentRatio = segmentLength <= 0 ? 0 : Phaser.Math.Clamp(distance / segmentLength, 0, 1);
        return {
          segmentIndex: index,
          position: {
            x: start.x + (end.x - start.x) * segmentRatio,
            y: start.y + (end.y - start.y) * segmentRatio
          }
        };
      }
      distance -= segmentLength;
    }

    return { segmentIndex: path.length - 1, position: { ...path[path.length - 1]! } };
  }

  private distributeSequentialProgress(totalProgress: number, nodeCount: number, requiredSeconds: number) {
    let remaining = Math.max(0, totalProgress);
    return Array.from({ length: nodeCount }, () => {
      const value = Math.min(requiredSeconds, remaining);
      remaining = Math.max(0, remaining - value);
      return value;
    });
  }

  private upsertDemoCoopPlayer(input: {
    peerId: string;
    role: "host" | "player";
    displayName: string;
    ready: boolean;
    connected: boolean;
    connectionStatus?: DemoCoopPlayer["connectionStatus"];
    isLocal: boolean;
  }) {
    if (this.demoCoopState.role === "solo") {
      return;
    }

    const existing = this.demoCoopState.players.find((player) => player.peerId === input.peerId);
    const nextPlayers = existing
      ? this.demoCoopState.players.map((player) =>
          player.peerId === input.peerId
            ? {
                ...player,
                role: input.role,
                displayName: input.displayName,
                ready: input.ready,
                connected: input.connected,
                connectionStatus: input.connectionStatus ?? (input.connected ? "online" : "offline"),
                isLocal: input.isLocal
              }
            : player
        )
      : this.demoCoopState.players.length < this.demoCoopState.capacity
        ? [
            ...this.demoCoopState.players,
            {
              peerId: input.peerId,
              role: input.role,
              slotIndex: this.getNextDemoCoopSlotIndex(),
              displayName: input.displayName,
              ready: input.ready,
              connected: input.connected,
              connectionStatus: input.connectionStatus ?? (input.connected ? "online" : "offline"),
              isLocal: input.isLocal
            }
          ]
        : this.demoCoopState.players;

    this.demoCoopState = {
      ...this.demoCoopState,
      players: this.normalizeDemoCoopPlayerSlots(nextPlayers)
    };
  }

  private syncDemoCoopPlayersFromSnapshot(players: Array<{ id: string }>) {
    if (this.demoCoopState.role === "solo") {
      return;
    }

    const localPeerId = this.getLocalPeerId();
    const hostPeerId = this.demoCoopState.hostPeerId ?? "host";
    const nextPlayers = players.slice(0, this.demoCoopState.capacity).map((player, index) => {
      const existing = this.demoCoopState.players.find((entry) => entry.peerId === player.id);
      return {
        peerId: player.id,
        role: player.id === hostPeerId ? "host" as const : "player" as const,
        slotIndex: index as DemoCoopPlayer["slotIndex"],
        displayName: existing?.displayName ?? (player.id === hostPeerId ? "K-27 Host" : "Morrow"),
        ready: existing?.ready ?? true,
        connected: true,
        connectionStatus: existing?.connectionStatus ?? "online",
        isLocal: player.id === localPeerId
      };
    });

    this.demoCoopState = {
      ...this.demoCoopState,
      players: this.normalizeDemoCoopPlayerSlots(nextPlayers)
    };
  }

  private getNextDemoCoopSlotIndex(): DemoCoopPlayer["slotIndex"] {
    const usedSlots = new Set(this.demoCoopState.players.map((player) => player.slotIndex));
    for (const slot of [0, 1, 2] as const) {
      if (!usedSlots.has(slot)) {
        return slot;
      }
    }
    return 2;
  }

  private normalizeDemoCoopPlayerSlots(players: DemoCoopPlayer[]) {
    const hostPeerId = this.demoCoopState.hostPeerId ?? "host";
    return [...players]
      .sort((a, b) => {
        if (a.peerId === hostPeerId) {
          return -1;
        }
        if (b.peerId === hostPeerId) {
          return 1;
        }
        return a.slotIndex - b.slotIndex;
      })
      .slice(0, this.demoCoopState.capacity)
      .map((player, index) => ({
        ...player,
        slotIndex: index as DemoCoopPlayer["slotIndex"],
        role: player.peerId === hostPeerId ? "host" as const : "player" as const
      }));
  }

  private updateRemoteCoopPresence() {
    if (this.demoCoopState.role !== "host" || this.phase !== "combat") {
      return;
    }

    for (const player of this.demoCoopState.players) {
      if (player.isLocal || player.role === "host") {
        continue;
      }

      const seenAt = this.coopRemotePresenceSeenAt.get(player.peerId);
      if (typeof seenAt !== "number") {
        continue;
      }

      const ageMs = this.runtimeClock - seenAt;
      const connectionStatus =
        ageMs >= COOP_OFFLINE_AFTER_MS
          ? "offline"
          : ageMs >= COOP_RECONNECTING_AFTER_MS
            ? "reconnecting"
            : "online";
      if (player.connectionStatus !== connectionStatus) {
        this.setDemoCoopPlayerConnectionStatus(player.peerId, connectionStatus);
      }
    }
  }

  private setDemoCoopPlayerConnectionStatus(peerId: string, connectionStatus: DemoCoopPlayer["connectionStatus"]) {
    if (this.demoCoopState.role === "solo") {
      return;
    }

    this.demoCoopState = {
      ...this.demoCoopState,
      players: this.demoCoopState.players.map((player) =>
        player.peerId === peerId
          ? {
              ...player,
              connected: connectionStatus === "online",
              connectionStatus
            }
          : player
      )
    };
  }

  private markRemoteCoopPeerOnline(peerId: string, displayName: string) {
    if (this.demoCoopState.role !== "host") {
      return;
    }

    this.coopRemotePresenceSeenAt.set(peerId, this.runtimeClock);
    if (this.phase === "combat") {
      this.ensureRemotePlayer(peerId, displayName);
    }

    const existing = this.demoCoopState.players.find((player) => player.peerId === peerId);
    this.upsertDemoCoopPlayer({
      peerId,
      role: "player",
      displayName,
      ready: existing?.ready ?? false,
      connected: true,
      connectionStatus: "online",
      isLocal: false
    });
    this.updateCoopHud();
    this.notifyCoopStateChanged();
  }

  private publishGuestInput(move: { x: number; y: number }) {
    if (
      this.demoCoopState.role !== "guest" ||
      this.coopTransport?.status !== "connected" ||
      this.phase !== "combat"
    ) {
      return;
    }

    const minIntervalMs = 1000 / COOP_INPUT_HZ;
    if (this.runtimeClock - this.coopLastInputPublishAt < minIntervalMs) {
      return;
    }

    this.coopLastInputPublishAt = this.runtimeClock;
    this.coopInputSequence += 1;
    const action: CoopInputAction = {
      tick: Math.floor(this.runtimeClock / minIntervalMs),
      playerId: this.getLocalPeerId(),
      move,
      dash: !this.isLocalPlayerDowned() && this.dash.isDashing,
      confirm: this.isConfirmHeld(),
      sequence: this.coopInputSequence,
      sentAt: Date.now()
    };
    const message: CoopInputMessage = {
      type: "input",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: this.getCoopMatchId(),
      sender: this.createCoopSender(),
      sentAt: Date.now(),
      action
    };
    this.publishCoopMessage(message);
  }

  private publishGuestPresencePing(force = false) {
    if (
      this.demoCoopState.role !== "guest" ||
      this.coopTransport?.status !== "connected"
    ) {
      return;
    }

    const minIntervalMs = 1000 / COOP_PRESENCE_PING_HZ;
    if (!force && this.runtimeClock - this.coopLastPresencePingAt < minIntervalMs) {
      return;
    }

    this.coopLastPresencePingAt = this.runtimeClock;
    const message: CoopPingMessage = {
      type: "ping",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: this.getCoopMatchId(),
      sender: this.createCoopSender(),
      sentAt: Date.now(),
      nonce: `${this.getLocalPeerId()}:${Date.now()}:${this.coopInputSequence}`
    };
    this.publishCoopMessage(message);
  }

  private updateRemoteTeamPlayers(dt: number) {
    if (this.demoCoopState.role !== "host") {
      return;
    }

    this.updateRemoteCoopPresence();
    for (const action of this.coopRemoteInputs.values()) {
      this.moveRemoteTeamPlayer(action.playerId, action.move, dt);
    }
  }

  private publishHostSnapshot() {
    if (
      this.demoCoopState.role !== "host" ||
      this.coopTransport?.status !== "connected" ||
      this.phase !== "combat"
    ) {
      return;
    }

    const minIntervalMs = 1000 / COOP_SNAPSHOT_HZ;
    if (this.runtimeClock - this.coopLastSnapshotPublishAt < minIntervalMs) {
      return;
    }

    this.coopLastSnapshotPublishAt = this.runtimeClock;
    const snapshot = buildCoopGameSnapshot({
      tick: Math.floor(this.runtimeClock / minIntervalMs),
      stageId: this.getCurrentStage().id,
      hostPeerId: this.demoCoopState.hostPeerId ?? "host",
      players: this.getCurrentTeamState().players.map((player) => ({
        id: player.id,
        x: player.x,
        y: player.y,
        hull: player.hull,
        heat: player.heat ?? 0,
        status: player.status,
        reviveProgress: player.reviveProgress
      })),
      enemies: this.enemies.map((enemy) => ({
        id: enemy.id,
        kind: enemy.kind,
        x: enemy.x,
        y: enemy.y,
        hull: enemy.hp
      })),
      objective: {
        kind: this.getCurrentStage().objective.kind,
        progress: this.getCurrentObjectiveProgressValue(),
        isComplete: this.isCurrentStageObjectiveComplete()
      },
      scrap: this.scrap,
      events: []
    });
    const message: CoopGameSnapshotMessage = {
      type: "game-snapshot",
      protocolVersion: COOP_PROTOCOL_VERSION,
      matchId: this.getCoopMatchId(),
      sender: this.createCoopSender(),
      sentAt: Date.now(),
      snapshot
    };
    this.publishCoopMessage(message);
  }

  private ensureRemotePlayer(peerId: string, displayName: string) {
    if (this.remoteTeamPlayers.some((player) => player.id === peerId)) {
      return;
    }

    this.remoteTeamPlayers = [
      ...this.remoteTeamPlayers,
      {
        id: peerId,
        displayName,
        x: this.player.x + (peerId === "host" ? -36 : 36),
        y: this.player.y,
        hull: this.player.maxHull,
        maxHull: this.player.maxHull,
        heat: 0,
        isAlive: true,
        status: "alive",
        reviveProgress: 0
      }
    ];
  }

  private moveRemoteTeamPlayer(peerId: string, move: { x: number; y: number }, dt: number) {
    this.ensureRemotePlayer(peerId, peerId === "host" ? "K-27" : "Morrow");
    this.remoteTeamPlayers = this.remoteTeamPlayers.map((player) => {
      if (player.id !== peerId || !player.isAlive || player.status !== "alive") {
        return player;
      }

      const moved = movePlayer(
        {
          x: player.x,
          y: player.y,
          speed: this.player.speed,
          radius: this.player.radius,
          hull: player.hull,
          maxHull: player.maxHull,
          heat: player.heat ?? 0,
          maxHeat: this.overheat.maxHeat
        },
        move,
        ARENA,
        dt
      );
      return {
        ...player,
        x: moved.x,
        y: moved.y,
        hull: moved.hull,
        isAlive: moved.hull > 0,
        status: moved.hull > 0 ? "alive" : "downed",
        reviveProgress: moved.hull > 0 ? player.reviveProgress : 0
      };
    });
  }

  private toggleDemoVoiceRoom() {
    if (this.voiceConnection) {
      void this.leaveDemoVoiceRoom();
      return;
    }

    void this.connectDemoVoiceRoom();
  }

  private async hostDemoCoopRoom() {
    if (this.voiceConnection) {
      await this.leaveDemoVoiceRoom();
    }

    this.remoteTeamPlayers = [];
    this.guestAppliedSnapshot = createEmptyGuestAppliedSnapshotState();
    this.publishedCoopResultKey = null;
    this.appliedCoopResultKey = null;
    this.demoCoopState = this.withExternalRoomIdOverride(createHostedDemoCoopRoom(this.getCurrentStage().id));
    this.updateCoopHud();
    this.notifyCoopStateChanged();
    await this.connectDemoVoiceRoom();
    await this.connectCoopSyncTransport();
  }

  private async joinDemoCoopRoom() {
    if (this.voiceConnection) {
      await this.leaveDemoVoiceRoom();
    }

    this.remoteTeamPlayers = [];
    this.guestAppliedSnapshot = createEmptyGuestAppliedSnapshotState();
    this.publishedCoopResultKey = null;
    this.appliedCoopResultKey = null;
    const roomId = this.externalRoomIdOverride ?? createDemoCoopRoomId(this.getCurrentStage().id);
    this.demoCoopState = this.withExternalRoomIdOverride(
      createJoinedDemoCoopRoom(this.getCurrentStage().id, this.createDemoPlayerPeerId(roomId))
    );
    this.updateCoopHud();
    this.notifyCoopStateChanged();
    await this.connectDemoVoiceRoom();
    await this.connectCoopSyncTransport();
    this.publishGuestPresencePing(true);
  }

  private toggleDemoCoopReady() {
    const wasReady = isDemoCoopLaunchReady(this.demoCoopState);
    this.demoCoopState = toggleDemoCoopReadyState(this.demoCoopState);
    const launchReady = isDemoCoopLaunchReady(this.demoCoopState);

    if (!wasReady && launchReady) {
      this.soundDirector.play("ui-confirm", 0.52);
    }

    this.updateCoopHud();
    this.notifyCoopStateChanged();
    this.publishCoopReadyState();
  }

  private async leaveDemoCoopRoom() {
    this.demoCoopState = resetDemoCoopRoom();
    this.remoteTeamPlayers = [];
    this.guestAppliedSnapshot = createEmptyGuestAppliedSnapshotState();
    this.publishedCoopResultKey = null;
    this.appliedCoopResultKey = null;
    this.syncRemotePlayerViews();
    await this.disconnectCoopSyncTransport();
    this.alchemeTextConnection = null;
    this.alchemeTextSnapshot = null;
    await this.leaveDemoVoiceRoom();
    this.updateCoopHud();
    this.notifyCoopStateChanged();
  }

  private async connectDemoVoiceRoom() {
    if (this.voiceActionPending) {
      return;
    }

    if (this.voiceConnection) {
      await this.connectAlchemeTextRoom();
      return;
    }

    this.voiceActionPending = true;
    const roomId = this.getDemoVoiceRoomId();

    try {
      this.voiceConnection = await this.voiceAdapter.joinRoom({
        roomId,
        participantId: "k27-local",
        displayName: "K-27"
      }) as DemoVoiceConnection;
      this.voiceSnapshot = this.voiceConnection.getSnapshot();
      this.unsubscribeVoice = this.voiceConnection.subscribe((snapshot) => {
        this.voiceSnapshot = snapshot;
      });
      if (this.voiceAdapter.provider === "mock") {
        this.demoRemoteVoiceConnection = await this.voiceAdapter.joinRoom({
          roomId,
          participantId: "morrow-remote",
          displayName: "Morrow"
        }) as DemoVoiceConnection;
      }
      if (this.getCoopTransportMode() === "livekit" && this.demoCoopState.role !== "solo") {
        await this.connectCoopSyncTransport();
      }
    } catch (error) {
      this.unsubscribeVoice?.();
      this.unsubscribeVoice = undefined;
      await this.demoRemoteVoiceConnection?.leave();
      await this.voiceConnection?.leave();
      this.demoRemoteVoiceConnection = null;
      this.voiceConnection = null;
      this.demoRemoteSpeaking = false;
      this.voiceSnapshot = {
        provider: this.voiceAdapter.provider,
        roomId,
        status: "failed",
        localParticipantId: "k27-local",
        isMuted: false,
        participants: [],
        error: error instanceof Error ? error.message : "Voice room failed"
      };
    } finally {
      this.voiceActionPending = false;
      this.updateVoiceHud();
    }
    await this.connectAlchemeTextRoom(roomId);
  }

  private failNextDemoVoiceJoin() {
    this.voiceAdapter = createMockVoiceRoomAdapter({ failNextJoin: true });
    this.voiceSnapshot = null;
    this.updateVoiceHud();
  }

  private async leaveDemoVoiceRoom() {
    if (this.voiceActionPending) {
      return;
    }

    this.voiceActionPending = true;

    try {
      if (this.getCoopTransportMode() === "livekit") {
        await this.disconnectCoopSyncTransport();
      }
      this.unsubscribeVoice?.();
      this.unsubscribeVoice = undefined;
      await this.demoRemoteVoiceConnection?.leave();
      await this.voiceConnection?.leave();
    } finally {
      this.demoRemoteVoiceConnection = null;
      this.voiceConnection = null;
      this.voiceSnapshot = null;
      this.alchemeTextConnection = null;
      this.alchemeTextSnapshot = null;
      this.demoRemoteSpeaking = false;
      this.voiceActionPending = false;
      this.updateVoiceHud();
    }
  }

  private async toggleDemoVoiceMute() {
    if (!this.voiceConnection) {
      await this.connectDemoVoiceRoom();
    }

    if (!this.voiceConnection) {
      return;
    }

    await this.voiceConnection.setMuted(!this.voiceConnection.getSnapshot().isMuted);
    this.voiceSnapshot = this.voiceConnection.getSnapshot();
    this.updateVoiceHud();
  }

  private async toggleDemoRemoteSpeaking() {
    await this.setDemoRemoteSpeaking(!this.demoRemoteSpeaking);
  }

  private async setDemoRemoteSpeaking(isSpeaking: boolean) {
    if (this.voiceAdapter.provider !== "mock") {
      this.demoRemoteSpeaking = false;
      this.updateVoiceHud();
      return;
    }

    if (!this.demoRemoteVoiceConnection) {
      await this.connectDemoVoiceRoom();
    }

    if (!this.demoRemoteVoiceConnection?.setLocalSpeaking) {
      return;
    }

    this.demoRemoteSpeaking = isSpeaking;
    await this.demoRemoteVoiceConnection.setLocalSpeaking(isSpeaking);
    this.voiceSnapshot = this.voiceConnection?.getSnapshot() ?? this.voiceSnapshot;
    this.updateVoiceHud();
  }

  private getDemoVoiceRoomId() {
    return this.demoCoopState.roomId ?? this.externalRoomIdOverride ?? `last-ignition-demo-${this.getCurrentStage().id}`;
  }

  private setExternalRoomIdOverride(roomId: string | null) {
    this.externalRoomIdOverride = normalizeExternalRoomId(roomId);
    if (this.demoCoopState.role !== "solo") {
      this.demoCoopState = this.withExternalRoomIdOverride(this.demoCoopState);
      this.updateCoopHud();
      this.notifyCoopStateChanged();
    }
  }

  private withExternalRoomIdOverride(state: DemoCoopState): DemoCoopState {
    return this.externalRoomIdOverride ? { ...state, roomId: this.externalRoomIdOverride } : state;
  }

  private getVoiceSummary() {
    if (this.voiceConnection) {
      this.voiceSnapshot = this.voiceConnection.getSnapshot();
    }
    return this.voiceSnapshot ? summarizeVoiceRoom(this.voiceSnapshot) : null;
  }

  private getAlchemeTextSummary() {
    if (this.alchemeTextSnapshot) {
      return {
        provider: this.alchemeTextSnapshot.provider,
        roomId: this.alchemeTextSnapshot.roomId,
        roomKey: this.alchemeTextSnapshot.roomKey,
        status: this.alchemeTextActionPending ? "connecting" : this.alchemeTextSnapshot.status,
        messageCount: this.alchemeTextSnapshot.messages.length,
        messages: [...this.alchemeTextSnapshot.messages],
        error: this.alchemeTextSnapshot.error
      };
    }

    if (this.alchemeTextAdapter) {
      return {
        provider: "alcheme",
        roomId: this.getDemoVoiceRoomId(),
        roomKey: null,
        status: "idle",
        messageCount: 0,
        messages: [],
        error: undefined
      };
    }

    return {
      provider: "alcheme",
      roomId: this.getDemoVoiceRoomId(),
      roomKey: null,
      status: "disabled",
      messageCount: 0,
      messages: [],
      error: undefined
    };
  }

  private async connectAlchemeTextRoom(roomId = this.getDemoVoiceRoomId()) {
    if (!this.alchemeTextAdapter || this.alchemeTextActionPending) {
      return;
    }
    if (this.alchemeTextConnection?.roomId === roomId && this.alchemeTextSnapshot?.status === "connected") {
      return;
    }

    this.alchemeTextActionPending = true;
    this.alchemeTextSnapshot = {
      provider: "alcheme",
      roomId,
      roomKey: null,
      status: "connecting",
      messages: []
    };

    try {
      this.alchemeTextConnection = await this.alchemeTextAdapter.joinRoom({
        roomId,
        displayName: this.demoCoopState.role === "guest" ? "Morrow" : "K-27",
        communicationSession: readCommunicationSession(this.voiceConnection)
      });
      this.alchemeTextSnapshot = this.alchemeTextConnection.getSnapshot();
    } catch (error) {
      this.alchemeTextConnection = null;
      this.alchemeTextSnapshot = {
        provider: "alcheme",
        roomId,
        roomKey: null,
        status: "failed",
        messages: [],
        error: error instanceof Error ? error.message : "Alcheme text room failed"
      };
    } finally {
      this.alchemeTextActionPending = false;
    }
  }

  private async sendAlchemeChatMessage(text: string) {
    if (!this.alchemeTextAdapter) {
      this.alchemeTextSnapshot = {
        provider: "alcheme",
        roomId: this.getDemoVoiceRoomId(),
        roomKey: null,
        status: "disabled",
        messages: [],
        error: undefined
      };
      return;
    }

    if (!this.alchemeTextConnection) {
      await this.connectAlchemeTextRoom();
    }
    if (!this.alchemeTextConnection) {
      return;
    }

    this.alchemeTextActionPending = true;
    try {
      this.alchemeTextSnapshot = await this.alchemeTextConnection.sendText(text);
    } finally {
      this.alchemeTextActionPending = false;
    }
  }

  private async refreshAlchemeChat() {
    if (!this.alchemeTextConnection || this.alchemeTextActionPending) {
      return;
    }

    this.alchemeTextActionPending = true;
    try {
      this.alchemeTextSnapshot = await this.alchemeTextConnection.refresh();
    } finally {
      this.alchemeTextActionPending = false;
    }
  }

  private async retryAlchemeChat() {
    this.alchemeTextConnection = null;
    await this.connectAlchemeTextRoom();
    if (this.alchemeTextSnapshot?.status === "failed") {
      throw new Error(this.alchemeTextSnapshot.error ?? "Alcheme text room failed");
    }
  }

  private async submitAlchemeChatMessages(envelopeIds: string[]) {
    if (!this.alchemeTextConnection) {
      throw new Error("Alcheme discussion room is not connected.");
    }
    return this.alchemeTextConnection.submitSelectedMessages(envelopeIds);
  }

  private getDemoCoopSummary() {
    return {
      ...this.demoCoopState,
      selectedStageId: this.selectedCoopStageId,
      runId: this.activeCoopRunId,
      launchReady: isDemoCoopLaunchReady(this.demoCoopState)
    };
  }

  private notifyCoopStateChanged() {
    window.dispatchEvent(new CustomEvent("orbital-foundry:coop-state-change", {
      detail: this.getDemoCoopSummary()
    }));
  }

  private getCoopSyncSummary() {
    if (this.demoCoopState.role === "solo") {
      return {
        mode: "solo" as const,
        status: "idle" as const,
        dataChannelStatus: "not-requested" as const
      };
    }

    if (this.getCoopTransportMode() === "broadcast") {
      return {
        mode: "broadcast" as const,
        status: this.coopTransport?.status === "connected" ? "connected" as const : "idle" as const,
        dataChannelStatus: "not-requested" as const
      };
    }

    if (this.getCoopTransportMode() === "websocket") {
      return {
        mode: "websocket" as const,
        status: this.coopTransport?.kind === "game-websocket" && this.coopTransport.status === "connected"
          ? "connected" as const
          : "unavailable" as const,
        dataChannelStatus: "not-requested" as const
      };
    }

    if (this.getCoopTransportMode() === "livekit") {
      const dataChannelAvailable = Boolean(this.voiceConnection?.dataChannel);
      const connected = this.coopTransport?.kind === "livekit-data" && this.coopTransport.status === "connected";
      const relayConnected = this.coopTransport?.kind === "alcheme-relay" && this.coopTransport.status === "connected";
      if (relayConnected) {
        return {
          mode: "relay" as const,
          status: "connected" as const,
          dataChannelStatus: dataChannelAvailable ? "available" as const : "unavailable" as const
        };
      }
      return {
        mode: "livekit" as const,
        status: connected ? "connected" as const : "unavailable" as const,
        dataChannelStatus: dataChannelAvailable ? "available" as const : "unavailable" as const
      };
    }

    if (this.getCoopTransportMode() === "relay") {
      return {
        mode: "relay" as const,
        status: this.coopTransport?.kind === "alcheme-relay" && this.coopTransport.status === "connected" ? "connected" as const : "unavailable" as const,
        dataChannelStatus: "not-requested" as const
      };
    }

    return {
      mode: "shell" as const,
      status: "idle" as const,
      dataChannelStatus: "not-requested" as const
    };
  }

  private updateCoopHud() {
    const launchReady = isDemoCoopLaunchReady(this.demoCoopState);
    const labels =
      this.locale === "zh"
        ? {
            solo: "协作房间：使用上方大厅开房或加入",
            host: "房主",
            guest: "队友",
            ready: "已准备",
            waiting: "未准备",
            teammate: "队友",
            connected: "在线",
            launchReady: "可开始",
            launchWaiting: "等待准备",
            controls: "在上方大厅准备或离开"
          }
        : {
            solo: "Co-op room: use the lobby above to create or join",
            host: "host",
            guest: "guest",
            ready: "ready",
            waiting: "not ready",
            teammate: "teammate",
            connected: "online",
            launchReady: "launch ready",
            launchWaiting: "waiting",
            controls: "ready or leave from the lobby above"
          };

    if (this.demoCoopState.role === "solo") {
      this.coopHudText.setColor("#8cffc8");
      this.coopHudText.setText(labels.solo);
      return;
    }

    const roleLabel = this.demoCoopState.role === "host" ? labels.host : labels.guest;
    const localReady = this.demoCoopState.localReady ? labels.ready : labels.waiting;
    const teammate =
      this.demoCoopState.remoteConnected && this.demoCoopState.remoteDisplayName
        ? `${labels.teammate}: ${this.demoCoopState.remoteDisplayName} ${labels.connected}`
        : `${labels.teammate}: ${labels.launchWaiting}`;

    this.coopHudText.setColor(launchReady ? "#8cffc8" : "#ffd479");
    const prefix = this.locale === "zh" ? `协作${roleLabel}` : `CO-OP ${roleLabel}`;
    this.coopHudText.setText(
      `${prefix} • ${this.demoCoopState.roomId} • ${localReady} • ${
        launchReady ? labels.launchReady : labels.launchWaiting
      }\n${teammate} • ${labels.controls}`
    );
  }

  private updateVoiceHud() {
    const summary = this.getVoiceSummary();
    const labels =
      this.locale === "zh"
        ? {
            off: "语音：未连接",
            pending: "语音连接中...",
            controls: "语音由房间大厅和 Alcheme 模式管理",
            muted: "已静音",
            live: "麦克风开",
            speaking: "正在说话",
            connected: "已连接",
            failed: "连接失败",
            left: "已离开",
            reconnecting: "重连中",
            idle: "未连接",
            users: "人在线"
          }
        : {
            off: "Voice: not connected",
            pending: "Voice connecting...",
            controls: "voice is managed by the room lobby and Alcheme mode",
            muted: "muted",
            live: "mic live",
            speaking: "speaking",
            connected: "connected",
            failed: "failed",
            left: "left",
            reconnecting: "reconnecting",
            idle: "idle",
            users: "users"
          };

    if (this.voiceActionPending) {
      this.voiceHudText.setColor("#ffd479");
      this.voiceHudText.setText(labels.pending);
      return;
    }

    if (!summary) {
      this.voiceHudText.setColor("#9de0ff");
      this.voiceHudText.setText(labels.off);
      return;
    }

    const speaking = summary.speakers.length > 0 ? ` • ${labels.speaking}: ${summary.speakers.join(", ")}` : "";
    const isConnected = summary.status === "connected";
    this.voiceHudText.setColor(isConnected ? "#9de0ff" : "#ffd479");
    const statusLabel =
      summary.status === "connected"
        ? labels.connected
        : summary.status === "failed"
          ? labels.failed
          : summary.status === "left"
            ? labels.left
            : summary.status === "reconnecting"
              ? labels.reconnecting
              : labels.idle;
    const prefix =
      summary.provider === "mock"
        ? this.locale === "zh"
          ? "本地语音"
          : "VOICE local"
        : summary.provider === "livekit"
          ? this.locale === "zh"
            ? "Alcheme 语音"
            : "VOICE Alcheme"
          : this.locale === "zh"
            ? "语音"
            : `VOICE ${summary.provider}`;
    const error = summary.error ? ` • ${summary.error}` : "";
    this.voiceHudText.setText(
      `${prefix} ${statusLabel} • ${summary.participantCount} ${labels.users} • ${
        summary.isMuted ? labels.muted : labels.live
      }${speaking}${error}\n${labels.controls}`
    );
  }

  private drawStageBackdrop() {
    const stage = this.getCurrentStage();
    const pulse = (Math.sin(this.runtimeClock * 0.006) + 1) * 0.5;

    for (const band of stage.backdropBands) {
      this.arenaGraphics.fillStyle(band.color, band.alpha);
      this.arenaGraphics.fillRoundedRect(36, band.y, ARENA.width - 72, band.height, 20);
    }

    for (const landmark of stage.landmarks) {
      this.drawLandmark(landmark, stage.accentColor, stage.dangerColor, pulse);
    }

    for (const coverZone of this.getStageCoverZones()) {
      this.drawCoverZone(coverZone, stage.accentColor);
    }

    this.arenaGraphics.lineStyle(1, 0xffffff, 0.06);
    for (let x = 56; x <= ARENA.width - 56; x += 72) {
      this.arenaGraphics.lineBetween(x, 48, x, ARENA.height - 48);
    }

    this.arenaGraphics.fillStyle(0xffffff, stage.fogAlpha);
    this.arenaGraphics.fillRoundedRect(28, 28, ARENA.width - 56, ARENA.height - 56, 24);
  }

  private drawLandmark(
    landmark: CampaignStage["landmarks"][number],
    accentColor: number,
    dangerColor: number,
    pulse: number
  ) {
    const x = landmark.x - landmark.width / 2;
    const y = landmark.y - landmark.height / 2;
    const glowAlpha = 0.12 + pulse * 0.08;

    if (landmark.kind === "tower") {
      this.arenaGraphics.fillStyle(0x112230, 0.04);
      this.arenaGraphics.fillRoundedRect(x, y, landmark.width, landmark.height, 18);
      this.arenaGraphics.lineStyle(2, accentColor, 0.1);
      this.arenaGraphics.strokeRoundedRect(x, y, landmark.width, landmark.height, 18);
      this.arenaGraphics.fillStyle(accentColor, glowAlpha * 0.28);
      this.arenaGraphics.fillRoundedRect(x + 16, y + 14, landmark.width - 32, landmark.height - 28, 14);
      return;
    }

    if (landmark.kind === "gate") {
      this.arenaGraphics.fillStyle(0x0d1d2b, 0.035);
      this.arenaGraphics.fillRoundedRect(x, y, landmark.width, landmark.height, 18);
      this.arenaGraphics.fillStyle(accentColor, 0.04 + pulse * 0.035);
      this.arenaGraphics.fillRect(x + landmark.width * 0.5 - 5, y + 18, 10, landmark.height - 36);
      this.arenaGraphics.lineStyle(2, accentColor, 0.12);
      this.arenaGraphics.strokeRoundedRect(x, y, landmark.width, landmark.height, 18);
      return;
    }

    if (landmark.kind === "shelves") {
      this.arenaGraphics.fillStyle(0x1b1714, 0.035);
      this.arenaGraphics.fillRoundedRect(x, y, landmark.width, landmark.height, 12);
      this.arenaGraphics.lineStyle(2, 0xffd479, 0.08);
      this.arenaGraphics.strokeRoundedRect(x, y, landmark.width, landmark.height, 12);
      for (let row = 0; row < 3; row += 1) {
        const rowY = y + 20 + row * 28;
        this.arenaGraphics.lineBetween(x + 12, rowY, x + landmark.width - 12, rowY);
      }
      return;
    }

    if (landmark.kind === "catwalk") {
      this.arenaGraphics.fillStyle(0x10202e, 0.03);
      this.arenaGraphics.fillRoundedRect(x, y, landmark.width, landmark.height, 10);
      this.arenaGraphics.lineStyle(2, accentColor, 0.08);
      this.arenaGraphics.strokeRoundedRect(x, y, landmark.width, landmark.height, 10);
      for (let stripe = 0; stripe < 6; stripe += 1) {
        const stripeX = x + 18 + stripe * ((landmark.width - 36) / 5);
        this.arenaGraphics.lineBetween(stripeX, y + 4, stripeX, y + landmark.height - 4);
      }
      return;
    }

    if (landmark.kind === "dock") {
      this.arenaGraphics.fillStyle(0x10292a, 0.04);
      this.arenaGraphics.fillRoundedRect(x, y, landmark.width, landmark.height, 16);
      this.arenaGraphics.lineStyle(2, accentColor, 0.1);
      this.arenaGraphics.strokeRoundedRect(x, y, landmark.width, landmark.height, 16);
      this.arenaGraphics.fillStyle(accentColor, 0.04 + pulse * 0.035);
      this.arenaGraphics.fillCircle(landmark.x, landmark.y, Math.min(landmark.width, landmark.height) * 0.18);
      return;
    }

    this.arenaGraphics.fillStyle(0x141c25, 0.035);
    this.arenaGraphics.fillRoundedRect(x, y, landmark.width, landmark.height, 18);
    this.arenaGraphics.lineStyle(2, dangerColor, 0.08);
    this.arenaGraphics.strokeRoundedRect(x, y, landmark.width, landmark.height, 18);
  }

  private drawCoverZone(zone: ReturnType<GameScene["getStageCoverZones"]>[number], accentColor: number) {
    const x = zone.x - zone.width / 2;
    const y = zone.y - zone.height / 2;

    this.arenaGraphics.fillStyle(0x09131d, 0.04);
    this.arenaGraphics.fillRoundedRect(x, y, zone.width, zone.height, 16);
    this.arenaGraphics.lineStyle(2, accentColor, 0.07);
    this.arenaGraphics.strokeRoundedRect(x, y, zone.width, zone.height, 16);
    this.arenaGraphics.lineStyle(1, 0xffffff, 0.02);
    this.arenaGraphics.strokeRoundedRect(x + 8, y + 8, zone.width - 16, zone.height - 16, 12);
  }

  private getStageCoverZones() {
    return buildStageCoverZones(this.getCurrentStage());
  }

  private drawCurrentObjective() {
    const stage = this.getCurrentStage();
    const pulse = (Math.sin(this.runtimeClock * 0.009) + 1) * 0.5;

    if (stage.id === "ignite-tower" && stage.objective.kind === "single-node") {
      this.drawIgnitionTowerObjective(stage.objective.target, stage.accentColor, pulse);
      return;
    }

    if (stage.objective.kind === "single-node") {
      const target = stage.objective.target;
      const ratio = this.repairNodeState.progress / this.repairNodeState.requiredProgress;
      this.drawNodeObjective(target, stage.accentColor, ratio, pulse);
      return;
    }

    if (stage.objective.kind === "dual-balance") {
      const stableRatio = this.gateBalanceState.stableTime / this.gateBalanceState.requiredStableTime;
      const leftRatio = Phaser.Math.Clamp(this.gateBalanceState.leftCharge / 3.2, 0, 1);
      const rightRatio = Phaser.Math.Clamp(this.gateBalanceState.rightCharge / 3.2, 0, 1);
      this.drawGateObjective(stage.objective.left, stage.objective.right, stage.accentColor, stableRatio, leftRatio, rightRatio);
      return;
    }

    if (stage.objective.kind === "pickup-deliver") {
      this.drawPickupDeliverObjective(stage.objective.pickup, stage.objective.deliver);
      return;
    }

    if (stage.objective.kind === "escort") {
      this.drawEscortObjective(stage.objective, pulse);
      return;
    }

    if (stage.objective.kind === "sequential-nodes") {
      this.drawSequentialObjective(stage.objective.targets, stage.accentColor, pulse);
      return;
    }

    this.drawNodeObjective(
      stage.objective.target,
      stage.accentColor,
      (this.holdZoneState?.progress ?? 0) / stage.objective.requiredSeconds,
      pulse
    );
  }

  private drawStageEffects() {
    const stage = this.getCurrentStage();

    if (stage.id === "ignite-tower") {
      const relightRatio =
        this.ignitionTowerState.phase === "load"
          ? this.ignitionTowerState.loadProgress / this.ignitionTowerState.requiredLoadSeconds
          : this.ignitionTowerState.phase === "stabilize"
            ? this.ignitionTowerState.stabilizeProgress / this.ignitionTowerState.requiredStabilizeSeconds
            : this.ignitionTowerState.phase === "ignite"
              ? this.ignitionTowerState.ignitionProgress / this.ignitionTowerState.requiredIgnitionSeconds
              : 1;

      this.arenaGraphics.fillStyle(stage.accentColor, 0.04 + relightRatio * 0.12);
      this.arenaGraphics.fillRoundedRect(52, 58, ARENA.width - 104, 42, 14);
      this.arenaGraphics.fillRoundedRect(52, 110, ARENA.width - 104, 18, 8);
      this.arenaGraphics.fillRoundedRect(52, 438, ARENA.width - 104, 22, 8);

      if (this.ignitionTowerState.phase === "ignite" || this.ignitionTowerState.phase === "complete") {
        this.arenaGraphics.fillStyle(0xfff2c7, 0.06 + relightRatio * 0.18);
        for (let band = 0; band < 5; band += 1) {
          const y = 150 + band * 54;
          this.arenaGraphics.fillRoundedRect(74, y, (ARENA.width - 148) * relightRatio, 16, 8);
        }
      }
    }

    if (stage.hazardBandY) {
      const [safeTop, safeBottom] = stage.hazardBandY;
      this.arenaGraphics.fillStyle(stage.dangerColor, 0.08);
      this.arenaGraphics.fillRect(36, 36, ARENA.width - 72, safeTop - 36);
      this.arenaGraphics.fillRect(36, safeBottom, ARENA.width - 72, ARENA.height - safeBottom - 36);
    }

    if (this.isBlackoutActive()) {
      this.arenaGraphics.fillStyle(0x02060b, 0.38);
      this.arenaGraphics.fillRoundedRect(24, 24, ARENA.width - 48, ARENA.height - 48, 24);
      this.arenaGraphics.lineStyle(2, 0xffffff, 0.16);
      this.arenaGraphics.strokeRoundedRect(30, 30, ARENA.width - 60, ARENA.height - 60, 22);
    }
  }

  private drawNodeObjective(target: CampaignTarget, color: number, ratio: number, pulse: number) {
    this.arenaGraphics.fillStyle(color, 0.04 + ratio * 0.1);
    this.arenaGraphics.fillRoundedRect(target.x - 22, target.y - 54, 44, 108, 12);
    this.arenaGraphics.fillStyle(color, 0.7);
    this.arenaGraphics.fillRoundedRect(target.x - 7, target.y + 40 - 84 * ratio, 14, 84 * ratio, 7);
    this.arenaGraphics.lineStyle(2, color, 0.78);
    this.arenaGraphics.strokeRoundedRect(target.x - 22, target.y - 54, 44, 108, 12);
    this.arenaGraphics.fillStyle(color, 0.1 + pulse * 0.08);
    this.arenaGraphics.fillCircle(target.x, target.y - target.radius - 10, 10);
  }

  private drawGateObjective(
    left: CampaignTarget,
    right: CampaignTarget,
    color: number,
    stableRatio: number,
    leftRatio: number,
    rightRatio: number
  ) {
    this.arenaGraphics.fillStyle(color, 0.08 + leftRatio * 0.14);
    this.arenaGraphics.fillRect(left.x - 20, left.y - 52, 40, 104);
    this.arenaGraphics.fillStyle(color, 0.08 + rightRatio * 0.14);
    this.arenaGraphics.fillRect(right.x - 20, right.y - 52, 40, 104);
    this.arenaGraphics.lineStyle(4, color, Phaser.Math.Linear(0.18, 0.74, Phaser.Math.Clamp(stableRatio, 0, 1)));
    this.arenaGraphics.lineBetween(left.x + 22, left.y, right.x - 22, right.y);
    this.arenaGraphics.fillStyle(color, 0.08 + stableRatio * 0.18);
    this.arenaGraphics.fillRect(left.x + 22, left.y - 6, (right.x - left.x - 44) * stableRatio, 12);
  }

  private drawPickupDeliverObjective(pickup: CampaignTarget, deliver: CampaignTarget) {
    if (!this.recoveryState.isCollected) {
      this.arenaGraphics.fillStyle(0xffd479, 0.2);
      this.arenaGraphics.fillTriangle(pickup.x, pickup.y - 18, pickup.x + 18, pickup.y, pickup.x, pickup.y + 18);
      this.arenaGraphics.fillTriangle(pickup.x, pickup.y - 18, pickup.x - 18, pickup.y, pickup.x, pickup.y + 18);
      this.arenaGraphics.lineStyle(2, 0xffd479, 0.92);
      this.arenaGraphics.strokeCircle(pickup.x, pickup.y, pickup.radius);
    }

    this.arenaGraphics.fillStyle(0x8cffc8, this.recoveryState.isDelivered ? 0.24 : 0.08);
    this.arenaGraphics.fillRoundedRect(deliver.x - 26, deliver.y - 20, 52, 40, 10);
    this.arenaGraphics.lineStyle(2, 0x8cffc8, 0.84);
    this.arenaGraphics.strokeRoundedRect(deliver.x - 26, deliver.y - 20, 52, 40, 10);

    if (this.recoveryState.isCollected && !this.recoveryState.isDelivered) {
      this.arenaGraphics.fillStyle(0xffd479, 0.18);
      this.arenaGraphics.fillTriangle(
        this.player.x + 22,
        this.player.y - 28,
        this.player.x + 32,
        this.player.y - 18,
        this.player.x + 22,
        this.player.y - 8
      );
      this.arenaGraphics.fillTriangle(
        this.player.x + 22,
        this.player.y - 28,
        this.player.x + 12,
        this.player.y - 18,
        this.player.x + 22,
        this.player.y - 8
      );
      this.arenaGraphics.lineStyle(2, 0xffd479, 0.52);
      this.arenaGraphics.lineBetween(this.player.x, this.player.y, deliver.x, deliver.y);
    }
  }

  private drawIgnitionTowerObjective(target: CampaignTarget, color: number, pulse: number) {
    const loadRatio = this.ignitionTowerState.loadProgress / this.ignitionTowerState.requiredLoadSeconds;
    const stabilizeRatio =
      this.ignitionTowerState.stabilizeProgress / this.ignitionTowerState.requiredStabilizeSeconds;
    const igniteRatio =
      this.ignitionTowerState.ignitionProgress / this.ignitionTowerState.requiredIgnitionSeconds;
    const isIgniting = this.ignitionTowerState.phase === "ignite" || this.ignitionTowerState.phase === "complete";

    this.arenaGraphics.fillStyle(color, 0.04 + loadRatio * 0.1);
    this.arenaGraphics.fillRoundedRect(target.x - 28, target.y - 72, 56, 144, 16);
    this.arenaGraphics.fillStyle(color, 0.76);
    this.arenaGraphics.fillRoundedRect(target.x - 8, target.y + 54 - 110 * loadRatio, 16, 110 * loadRatio, 8);
    this.arenaGraphics.lineStyle(3, color, 0.76);
    this.arenaGraphics.strokeRoundedRect(target.x - 28, target.y - 72, 56, 144, 16);

    this.arenaGraphics.lineStyle(4, color, 0.2 + stabilizeRatio * 0.45);
    this.arenaGraphics.strokeCircle(target.x, target.y, target.radius + 16 + pulse * 4);
    this.arenaGraphics.lineStyle(2, 0xfff2c7, isIgniting ? 0.42 + igniteRatio * 0.34 : 0.08);
    this.arenaGraphics.strokeCircle(target.x, target.y, target.radius + 34 + pulse * 8);

    if (isIgniting) {
      this.arenaGraphics.fillStyle(0xfff2c7, 0.12 + igniteRatio * 0.18);
      this.arenaGraphics.fillTriangle(
        target.x,
        target.y - 108,
        target.x - 14 - igniteRatio * 12,
        target.y - 24,
        target.x + 14 + igniteRatio * 12,
        target.y - 24
      );
      this.arenaGraphics.fillStyle(0xfff2c7, 0.08 + igniteRatio * 0.18);
      this.arenaGraphics.fillRect(target.x - 4, target.y - 128, 8, 100);
    }
  }

  private syncObjectiveArt() {
    if (!this.objectiveArt || this.phase !== "combat") {
      this.objectiveArt?.setVisible(false);
      return;
    }

    const stage = this.getCurrentStage();

    if (stage.objective.kind !== "single-node") {
      this.objectiveArt.setVisible(false);
      return;
    }

    const target = stage.objective.target;
    const isIgnitionTower = stage.id === "ignite-tower";
    const textureKey = isIgnitionTower ? GENERATED_ASSETS.propIgnitionTower.key : GENERATED_ASSETS.repairNode.key;
    const progressRatio = isIgnitionTower
      ? this.ignitionTowerState.loadProgress / this.ignitionTowerState.requiredLoadSeconds
      : this.repairNodeState.progress / this.repairNodeState.requiredProgress;

    this.objectiveArt
      .setVisible(true)
      .setTexture(textureKey)
      .setPosition(target.x, target.y + (isIgnitionTower ? 8 : 14))
      .setDisplaySize(isIgnitionTower ? 106 : 68, isIgnitionTower ? 190 : 136)
      .setAlpha(0.42 + Phaser.Math.Clamp(progressRatio, 0, 1) * 0.18);
  }

  private syncRecoveryObjectiveArt() {
    const stage = this.getCurrentStage();
    const visible = this.phase === "combat" && stage.objective.kind === "pickup-deliver";

    if (!visible || stage.objective.kind !== "pickup-deliver") {
      this.pickupCoreArt?.setVisible(false);
      this.carriedCoreArt?.setVisible(false);
      return;
    }

    const bob = Math.sin(this.runtimeClock * 0.009) * 3;
    const pickupVisible = !this.recoveryState.isCollected && !this.recoveryState.isDelivered;
    const carriedVisible = this.recoveryState.isCollected && !this.recoveryState.isDelivered;

    this.pickupCoreArt
      ?.setVisible(pickupVisible)
      .setPosition(stage.objective.pickup.x, stage.objective.pickup.y + bob)
      .setRotation(this.runtimeClock * 0.0018)
      .setAlpha(pickupVisible ? 0.96 : 0)
      .setDisplaySize(52 + Math.sin(this.runtimeClock * 0.012) * 2, 52 + Math.sin(this.runtimeClock * 0.012) * 2);

    this.carriedCoreArt
      ?.setVisible(carriedVisible)
      .setPosition(this.player.x + 24, this.player.y - 28 + bob * 0.45)
      .setRotation(this.runtimeClock * 0.0024)
      .setAlpha(carriedVisible ? 0.96 : 0)
      .setDisplaySize(34, 34);
  }

  private isPlayerMovingForVisuals() {
    if (this.phase !== "combat") {
      return false;
    }

    return (
      this.dash.isDashing ||
      this.keys.left.isDown ||
      this.keys.right.isDown ||
      this.keys.up.isDown ||
      this.keys.down.isDown ||
      this.keys.altLeft.isDown ||
      this.keys.altRight.isDown ||
      this.keys.altUp.isDown ||
      this.keys.altDown.isDown
    );
  }

  private syncPlayerMotionFx(isMoving: boolean) {
    const directionX = Math.cos(this.playerFacingAngle - Math.PI / 2);
    const directionY = Math.sin(this.playerFacingAngle - Math.PI / 2);
    const normalX = -directionY;
    const normalY = directionX;
    const intensity = this.dash.isDashing ? 1 : isMoving ? 0.62 : 0.16;

    this.playerTrailSprites.forEach((sprite, index) => {
      const delay = index + 1;
      const wobble = Math.sin(this.runtimeClock * 0.014 + index * 1.9) * (2 + index * 0.8);
      const distance = 16 + delay * (this.dash.isDashing ? 15 : 10);

      sprite
        .setVisible(this.phase === "combat")
        .setPosition(
          this.player.x - directionX * distance + normalX * wobble,
          this.player.y - directionY * distance + normalY * wobble
        )
        .setRotation(this.playerFacingAngle - Math.PI / 2)
        .setAlpha(Math.max(0, intensity - index * 0.12))
        .setDisplaySize(
          (this.dash.isDashing ? 84 : 62) - index * 5,
          (this.dash.isDashing ? 50 : 36) - index * 3
        );
    });
  }

  private syncModulePods() {
    const visible = this.phase === "combat" || this.phase === "draft";

    this.modulePodSprites.forEach((sprite, index) => {
      if (!visible) {
        sprite.setVisible(false);
        return;
      }

      const moduleId = this.loadout[index];
      const position = getSlotWorldPosition(this.player, {
        slotIndex: index,
        slotCount: SLOT_COUNT,
        radius: SLOT_RADIUS + 4 + Math.sin(this.runtimeClock * 0.003 + index) * 2,
        rotation: this.ringRotation
      });
      const iconKey = moduleId
        ? MODULE_ICON_BY_ID[moduleId] ?? MODULE_ICON_ASSETS[index % MODULE_ICON_ASSETS.length]
        : MODULE_ICON_ASSETS[index % MODULE_ICON_ASSETS.length];
      const color = moduleId ? MODULE_COLORS[moduleId] ?? 0xffffff : 0x31526a;
      const pulse = moduleId ? 1 + Math.sin(this.runtimeClock * 0.008 + index) * 0.08 : 0.86;

      sprite
        .setVisible(true)
        .setTexture(iconKey)
        .setPosition(
          Phaser.Math.Clamp(position.x, 32, ARENA.width - 32),
          Phaser.Math.Clamp(position.y, 32, ARENA.height - 32)
        )
        .setRotation(-this.ringRotation * 0.6 + index * 0.08)
        .setDisplaySize((moduleId ? 34 : 26) * pulse, (moduleId ? 34 : 26) * pulse)
        .setAlpha(moduleId ? 0.92 : 0.24)
        .setTint(color);
    });
  }

  private syncCombatHudFrames(panelX: number, panelY: number, panelAccent: number, panelPulse: number) {
    const visible = this.phase === "combat";
    const barRows = [
      { x: 166, y: 434 },
      { x: 166, y: 462 },
      { x: 166, y: 490 }
    ];

    this.combatVitalsFrame
      .setVisible(visible)
      .setAlpha(visible ? 0.9 + panelPulse * 0.08 : 0)
      .setPosition(166, 466);
    this.combatStatusFrame
      .setVisible(visible)
      .setAlpha(visible ? 0.88 + panelPulse * 0.08 : 0)
      .setPosition(panelX + 152, panelY + 58)
      .setTint(panelPulse > 0 ? panelAccent : 0xffffff);

    this.combatBarFrames.forEach((sprite, index) => {
      const row = barRows[index]!;
      sprite
        .setVisible(visible)
        .setPosition(row.x, row.y)
        .setAlpha(visible ? 0.96 : 0);
    });
    this.combatBarIcons.forEach((sprite, index) => {
      const row = barRows[index]!;
      sprite
        .setVisible(visible)
        .setPosition(38, row.y)
        .setAlpha(visible ? 0.94 : 0);
    });
    this.combatBarLabels.forEach((text, index) => {
      const row = barRows[index]!;
      text
        .setVisible(visible)
        .setPosition(58, row.y);
    });
  }

  private drawEscortObjective(
    objective: Extract<CampaignStage["objective"], { kind: "escort" }>,
    pulse: number
  ) {
    const escort = this.escortState;
    const destination = objective.path[objective.path.length - 1]!;
    const ratio = this.escortProgressRatio();

    this.arenaGraphics.lineStyle(3, 0x8cffc8, 0.28);
    for (let index = 1; index < objective.path.length; index += 1) {
      this.arenaGraphics.lineBetween(
        objective.path[index - 1]!.x,
        objective.path[index - 1]!.y,
        objective.path[index]!.x,
        objective.path[index]!.y
      );
    }

    this.arenaGraphics.fillStyle(0x8cffc8, 0.12 + ratio * 0.16);
    this.arenaGraphics.fillRoundedRect(destination.x - 32, destination.y - 24, 64, 48, 12);
    this.arenaGraphics.lineStyle(2, 0x8cffc8, 0.8);
    this.arenaGraphics.strokeRoundedRect(destination.x - 32, destination.y - 24, 64, 48, 12);

    if (escort) {
      this.arenaGraphics.fillStyle(0xffd479, 0.9);
      this.arenaGraphics.fillRoundedRect(escort.position.x - 22, escort.position.y - 16, 44, 32, 8);
      this.arenaGraphics.lineStyle(2, 0xffd479, 0.84);
      this.arenaGraphics.strokeRoundedRect(escort.position.x - 22, escort.position.y - 16, 44, 32, 8);
      this.arenaGraphics.fillStyle(0xffd479, 0.18 + pulse * 0.12);
      this.arenaGraphics.fillCircle(escort.position.x, escort.position.y, objective.escortRadius);
    }
  }

  private drawSequentialObjective(targets: CampaignTarget[], color: number, pulse: number) {
    const activeIndex = this.sequentialNodesState?.activeNodeIndex ?? 0;

    targets.forEach((target, index) => {
      const isActive = index === activeIndex;
      const ratio = Phaser.Math.Clamp(
        (this.sequentialNodesState?.progress[index] ?? 0) /
          (this.sequentialNodesState?.requiredSeconds ?? 1),
        0,
        1
      );

      this.arenaGraphics.fillStyle(color, isActive ? 0.18 + pulse * 0.08 : 0.08 + ratio * 0.12);
      this.arenaGraphics.fillRoundedRect(target.x - 20, target.y - 46, 40, 92, 12);
      this.arenaGraphics.lineStyle(2, color, isActive ? 0.88 : 0.42);
      this.arenaGraphics.strokeRoundedRect(target.x - 20, target.y - 46, 40, 92, 12);
      this.arenaGraphics.fillStyle(color, 0.88);
      this.arenaGraphics.fillRoundedRect(target.x - 5, target.y + 28 - 56 * ratio, 10, 56 * ratio, 5);
    });
  }

  private updateVisuals() {
    const isMoving = this.isPlayerMovingForVisuals();

    this.playerPainted
      .setPosition(this.player.x, this.player.y)
      .setRotation(this.playerFacingAngle - Math.PI / 2 + (isMoving ? Math.sin(this.runtimeClock * 0.02) * 0.035 : 0))
      .setAlpha(this.isLocalPlayerDowned() ? 0.42 : this.dash.isDashing ? 1 : 0.96)
      .setDisplaySize(
        this.dash.isDashing ? 86 : 70 + (isMoving ? Math.sin(this.runtimeClock * 0.018) * 1.8 : 0),
        this.dash.isDashing ? 56 : 46 + (isMoving ? Math.cos(this.runtimeClock * 0.018) * 1.2 : 0)
      );
    if (this.isLocalPlayerDowned()) {
      this.playerPainted.setTint(0x566273);
    } else {
      this.playerPainted.clearTint();
    }
    this.syncRemotePlayerViews();
    this.syncPlayerMotionFx(isMoving);
    this.syncObjectiveArt();
    this.syncRecoveryObjectiveArt();
    this.syncStageArtSprites();

    this.arenaGraphics.clear();
    this.arenaGraphics.lineStyle(2, 0x17324c, 0.88);
    this.arenaGraphics.strokeRoundedRect(18, 18, ARENA.width - 36, ARENA.height - 36, 20);
    this.drawStageBackdrop();
    this.drawCurrentObjective();
    this.drawStageEffects();
    this.drawEnemyPresenceAuras();
    this.drawThreatLinks();
    this.drawEnemyTelegraphs();

    const synergy = resolveSynergyBonuses(this.loadout, MODULE_DEFINITIONS);

    this.ringGraphics.clear();
    this.ringGraphics.lineStyle(2, 0x1f3b55, 0.46);
    this.ringGraphics.strokeCircle(this.player.x, this.player.y, SLOT_RADIUS);
    this.syncModulePods();

    for (const rule of synergy.triggeredRules) {
      const from = getSlotWorldPosition(this.player, {
        slotIndex: rule.slots[0],
        slotCount: SLOT_COUNT,
        radius: SLOT_RADIUS,
        rotation: this.ringRotation
      });
      const to = getSlotWorldPosition(this.player, {
        slotIndex: rule.slots[1],
        slotCount: SLOT_COUNT,
        radius: SLOT_RADIUS,
        rotation: this.ringRotation
      });

      this.ringGraphics.lineStyle(3, 0x8cffc8, 0.5);
      this.ringGraphics.lineBetween(from.x, from.y, to.x, to.y);
    }

    this.drawBuildPeakEffects();
    this.drawObjectiveGuidanceCue();

    this.hudGraphics.clear();
    this.fxGraphics.clear();
    this.drawEnemyProjectileTrails();
    this.drawEnemyStatusOverlays();
    this.drawBossPressureBar();
    this.drawScreenJuiceOverlay();
    this.updateVoiceHud();
    this.updateCoopHud();

    if (
      this.phase === "menu" ||
      this.phase === "briefing" ||
      this.phase === "chapter-card" ||
      this.phase === "win" ||
      this.phase === "lose"
    ) {
      const phaseText = this.getUiText().phase;
      this.phaseText.setText(
        this.phase === "menu"
          ? phaseText.launch
          : this.phase === "briefing"
            ? phaseText.brief
            : this.phase === "chapter-card"
              ? phaseText.chapter
              : this.phase === "win"
                ? phaseText.win
                : phaseText.lose
      );
      this.objectivePromptText.setText("");
      this.hudText.setText("");
      this.syncCombatHudFrames(628, 388, 0x31526a, 0);
      if (this.phase !== "menu" && this.phase !== "briefing" && this.phase !== "chapter-card") {
        this.transmissionText.setText("");
      }
      return;
    }

    if (this.phase === "draft") {
      const stage = this.getLocalizedStage();
      this.phaseText.setText(`${this.formatChapterCode(stage.chapter)} • ${stage.chapterTitle}`);
      this.objectivePromptText.setText("");
      this.hudText.setText("");
      this.syncCombatHudFrames(628, 388, 0x31526a, 0);
      return;
    }

    const boss = this.enemies.find((enemy) => enemy.kind === "forge-warden");

    const wave = this.getCurrentWave();
    const stage = this.getLocalizedStage();
    const build = this.getLocalizedBuildIdentity();
    const objectiveGuidance = this.getObjectiveGuidanceModel();
    const ui = this.getUiText();
    const directiveLabels =
      this.directiveIds.length > 0
        ? ui.hud.directiveCount(this.directiveIds.length)
        : null;
    const threatAlerts =
      this.enemies
        .filter((enemy) => enemy.pendingAttack)
        .map((enemy) => `${localizeAttackName(enemy.pendingAttack?.plan.attackName ?? "", this.locale)} ${enemy.pendingAttack?.timer.toFixed(1)}s`)
        .join(" • ") || ui.hud.clear;
    const dashLabel = this.dash.isDashing
      ? ui.hud.dashPhasing
      : this.dash.cooldownRemaining <= 0
        ? ui.hud.dashReady
        : ui.hud.dashCooldown(this.dash.cooldownRemaining.toFixed(1));
    const pressureLabel = boss
      ? ui.hud.wardenPhase(boss.bossPhase ?? 1)
      : this.stageBreatherTimer > 0
        ? ui.hud.pressureCalm(wave.label, this.stageBreatherTimer.toFixed(1))
        : wave.label;

    const panelX = this.player.x > 590 && this.player.y > 330 ? 28 : 628;
    const panelY = this.player.x > 590 && this.player.y > 330 ? 76 : 388;

    const panelAccent =
      this.killFlash > 0
        ? 0xffd479
        : this.heatFlash > 0 || this.overheat.heat / this.overheat.maxHeat > 0.72
          ? 0xffa15d
          : this.damageFlash > 0
            ? 0xff7676
            : 0x31526a;
    const panelPulse = Math.max(this.killFlash, this.heatFlash, this.damageFlash);

    this.syncCombatHudFrames(panelX, panelY, panelAccent, panelPulse);
    this.drawBar(112, 429, 170, 10, this.player.hull / this.player.maxHull, 0xff7676, HUD_PANEL);
    this.drawBar(112, 457, 170, 10, this.maxShield > 0 ? this.shield / this.maxShield : 0, 0x9de0ff, HUD_PANEL_DARK);
    this.drawBar(112, 485, 170, 10, this.overheat.heat / this.overheat.maxHeat, 0xffd479, HUD_PANEL_DARK);
    this.hudGraphics.fillStyle(panelAccent, 0.18 + panelPulse * 0.18);
    this.hudGraphics.fillRoundedRect(panelX + 28, panelY + 16, 248, 4, 2);
    this.phaseText.setText(`${this.formatChapterCode(stage.chapter)} • ${stage.chapterTitle}`);
    this.objectivePromptText.setText(objectiveGuidance.prompt);
    this.hudText.setPosition(panelX + 28, panelY + 22);
    this.hudText.setText(
      buildCombatHudLines({
        buildName: build.name,
        dashLabel,
        directivesLabel: directiveLabels,
        objectiveLabel: stage.objectiveLabel,
        objectivePrompt: objectiveGuidance.prompt,
        pressureLabel,
        scrap: this.scrap,
        scrapLabel: ui.hud.scrap,
        stageLabel: stage.label,
        statusLabel: this.getObjectiveStatusLine(),
        statusTitle: ui.hud.status,
        threatLabel: threatAlerts,
        threatTitle: ui.hud.threat,
        buildTitle: ui.hud.build
      }).join("\n")
    );
  }

  private syncRemotePlayerViews() {
    const visibleRemotePlayers =
      this.phase === "combat" || this.phase === "draft" || this.phase === "chapter-card";
    const activeIds = new Set(this.remoteTeamPlayers.map((player) => player.id));

    for (const [id, view] of this.remotePlayerViews) {
      if (!activeIds.has(id)) {
        view.sprite.destroy();
        view.label.destroy();
        this.remotePlayerViews.delete(id);
      }
    }

    for (const player of this.remoteTeamPlayers) {
      let view = this.remotePlayerViews.get(player.id);
      if (!view) {
        const sprite = this.add
          .sprite(player.x, player.y, SPRITE_SHEETS.playerFlight.key)
          .setDisplaySize(64, 42)
          .setAlpha(0.72)
          .setDepth(9);
        sprite.play(ANIM_KEYS.playerFlight);
        const label = this.add
          .text(player.x, player.y - 38, player.displayName, {
            fontFamily: "Trebuchet MS, sans-serif",
            fontSize: "11px",
            color: "#9de0ff"
          })
          .setOrigin(0.5)
          .setDepth(11);
        view = { sprite, label };
        this.remotePlayerViews.set(player.id, view);
      }

      view.sprite
        .setVisible(visibleRemotePlayers)
        .setPosition(player.x, player.y)
        .setAlpha(player.status === "alive" ? 0.72 : 0.36)
        .setTint(player.status === "alive" ? 0x9de0ff : 0x566273);
      view.label
        .setVisible(visibleRemotePlayers)
        .setPosition(player.x, player.y - 38)
        .setText(this.getRemotePlayerLabel(player));
    }
  }

  private getRemotePlayerLabel(player: TeamPlayerState) {
    if (player.status !== "downed") {
      return player.displayName;
    }

    const progress = Math.round((player.reviveProgress / TEAM_REVIVE_REQUIRED_SECONDS) * 100);
    return progress > 0 ? `${player.displayName} REVIVE ${progress}%` : `${player.displayName} DOWN`;
  }

  private drawThreatLinks() {
    const anchor = this.getPrimaryObjectiveAnchor();

    for (const enemy of this.enemies) {
      if (enemy.kind !== "relay-leech") {
        continue;
      }

      const distance = Phaser.Math.Distance.Between(enemy.x, enemy.y, anchor.x, anchor.y);
      if (distance > (anchor.radius || 48) + 42) {
        continue;
      }

      this.arenaGraphics.lineStyle(3, 0xc7a3ff, 0.42);
      this.arenaGraphics.lineBetween(enemy.x, enemy.y, anchor.x, anchor.y);
      this.arenaGraphics.fillStyle(0xc7a3ff, 0.1);
      this.arenaGraphics.fillCircle(anchor.x, anchor.y, (anchor.radius || 42) + 10);
    }
  }

  private drawEnemyPresenceAuras() {
    if (this.phase !== "combat" && this.phase !== "draft") {
      return;
    }

    for (const enemy of this.enemies) {
      const hpRatio = enemy.maxHp > 0 ? Phaser.Math.Clamp(enemy.hp / enemy.maxHp, 0, 1) : 1;
      const isElite = enemy.kind === "forge-warden" || enemy.kind === "siege-priest" || enemy.kind === "crusher";
      const chargeProgress = enemy.pendingAttack
        ? Phaser.Math.Clamp(1 - enemy.pendingAttack.timer / enemy.pendingAttack.duration, 0, 1)
        : 0;

      if (!isElite && chargeProgress <= 0) {
        continue;
      }

      const color = enemy.pendingAttack?.plan.color ?? (enemy.kind === "forge-warden" ? 0xffd479 : 0xff8a80);
      const pulse = (Math.sin(this.runtimeClock * 0.012 + enemy.radius) + 1) * 0.5;
      const radius = enemy.radius + (isElite ? 22 : 12) + chargeProgress * 18 + pulse * 4;

      this.arenaGraphics.fillStyle(color, (isElite ? 0.035 : 0.025) + chargeProgress * 0.07);
      this.arenaGraphics.fillCircle(enemy.x, enemy.y, radius);
      this.arenaGraphics.lineStyle(isElite ? 2 : 1, color, 0.18 + chargeProgress * 0.42 + (1 - hpRatio) * 0.08);
      this.arenaGraphics.strokeCircle(enemy.x, enemy.y, radius + 3);
    }
  }

  private getObjectiveGuidanceAnchor() {
    const stage = this.getCurrentStage();
    const guidance = this.getObjectiveGuidanceModel();

    if (stage.objective.kind === "dual-balance") {
      if (guidance.anchorId === stage.objective.left.id) {
        return stage.objective.left;
      }

      if (guidance.anchorId === stage.objective.right.id) {
        return stage.objective.right;
      }
    }

    return this.getPrimaryObjectiveAnchor();
  }

  private drawObjectiveGuidanceCue() {
    if (this.phase !== "combat") {
      return;
    }

    const anchor = this.getObjectiveGuidanceAnchor();
    const pulse = (Math.sin(this.runtimeClock * 0.008) + 1) * 0.5;

    this.arenaGraphics.lineStyle(2, 0x8cffc8, 0.22 + pulse * 0.12);
    this.arenaGraphics.lineBetween(this.player.x, this.player.y, anchor.x, anchor.y);
    this.arenaGraphics.fillStyle(0x8cffc8, 0.06 + pulse * 0.1);
    this.arenaGraphics.fillCircle(anchor.x, anchor.y, (anchor.radius || 26) + 18 + pulse * 8);
  }

  private drawEnemyTelegraphs() {
    for (const enemy of this.enemies) {
      if (!enemy.pendingAttack) {
        continue;
      }

      const progress = Phaser.Math.Clamp(1 - enemy.pendingAttack.timer / enemy.pendingAttack.duration, 0, 1);
      const alpha = 0.14 + progress * 0.3;
      const warningColor = enemy.pendingAttack.plan.color;
      const reach = enemy.kind === "forge-warden" ? 260 : enemy.kind === "siege-priest" ? 220 : 170;

      this.arenaGraphics.lineStyle(2, warningColor, alpha);
      this.arenaGraphics.strokeCircle(enemy.x, enemy.y, enemy.radius + 12 + progress * 10);

      for (const shot of enemy.pendingAttack.plan.shots) {
        const endX = enemy.x + shot.dx * reach;
        const endY = enemy.y + shot.dy * reach;
        const normalX = -shot.dy;
        const normalY = shot.dx;
        const laneWidth = (enemy.kind === "forge-warden" ? 14 : 9) + progress * 14;

        this.arenaGraphics.fillStyle(warningColor, 0.035 + progress * 0.075);
        this.arenaGraphics.fillTriangle(
          enemy.x,
          enemy.y,
          endX + normalX * laneWidth,
          endY + normalY * laneWidth,
          endX - normalX * laneWidth,
          endY - normalY * laneWidth
        );
        this.arenaGraphics.lineStyle(3, warningColor, alpha);
        this.arenaGraphics.lineBetween(enemy.x, enemy.y, endX, endY);
        this.arenaGraphics.fillStyle(warningColor, 0.08 + progress * 0.12);
        this.arenaGraphics.fillCircle(endX, endY, 10 + progress * 6);
      }
    }
  }

  private drawBuildPeakEffects() {
    const build = this.getCurrentBuildIdentity();

    if (build.id === "conductive-cascade") {
      const targets = this.enemies.slice(0, 3);
      targets.forEach((enemy, index) => {
        this.ringGraphics.lineStyle(2, 0xc9f4ff, 0.18 + index * 0.08);
        this.ringGraphics.lineBetween(this.player.x, this.player.y, enemy.x, enemy.y);
      });
      return;
    }

    if (build.id === "overheat-break" && this.overheat.heat >= 60) {
      this.ringGraphics.fillStyle(0xffa15d, 0.08);
      this.ringGraphics.fillCircle(this.player.x, this.player.y, 132);
      this.ringGraphics.lineStyle(2, 0xffc36b, 0.38);
      this.ringGraphics.strokeCircle(this.player.x, this.player.y, 124 + Math.sin(this.runtimeClock * 0.014) * 6);
      return;
    }

    if (build.id === "bulwark-escort") {
      const anchor = this.getPrimaryObjectiveAnchor();
      this.ringGraphics.lineStyle(3, 0xb7f3ff, 0.36);
      this.ringGraphics.strokeCircle(this.player.x, this.player.y, 114);
      this.ringGraphics.lineBetween(this.player.x, this.player.y, anchor.x, anchor.y);
    }
  }

  private drawEnemyProjectileTrails() {
    if (this.phase !== "combat") {
      return;
    }

    for (const projectile of this.enemyProjectiles) {
      const speed = Math.hypot(projectile.vx, projectile.vy) || 1;
      const tailLength = projectile.radius >= 8 ? 48 : 34;
      const tailX = projectile.x - (projectile.vx / speed) * tailLength;
      const tailY = projectile.y - (projectile.vy / speed) * tailLength;

      this.fxGraphics.lineStyle(projectile.radius >= 8 ? 4 : 2, projectile.color, 0.32);
      this.fxGraphics.lineBetween(tailX, tailY, projectile.x, projectile.y);
      this.fxGraphics.fillStyle(0xffffff, 0.22);
      this.fxGraphics.fillCircle(projectile.x, projectile.y, Math.max(3, projectile.radius * 0.55));
    }
  }

  private drawEnemyStatusOverlays() {
    if (this.phase !== "combat" && this.phase !== "draft") {
      return;
    }

    for (const enemy of this.enemies) {
      const hpRatio = enemy.maxHp > 0 ? Phaser.Math.Clamp(enemy.hp / enemy.maxHp, 0, 1) : 1;
      const showBar =
        hpRatio < 0.98 ||
        enemy.pendingAttack !== null ||
        enemy.kind === "forge-warden" ||
        enemy.kind === "siege-priest" ||
        enemy.kind === "crusher";

      if (!showBar) {
        continue;
      }

      const width = enemy.kind === "forge-warden" ? 82 : enemy.kind === "siege-priest" ? 62 : 42;
      const height = enemy.kind === "forge-warden" ? 6 : 4;
      const rawY = enemy.y - Math.max(enemy.radius + 22, enemy.artSprite.displayHeight * 0.46);
      const y = Phaser.Math.Clamp(rawY < 48 ? enemy.y + enemy.radius + 16 : rawY, 40, ARENA.height - 40);
      const x = Phaser.Math.Clamp(enemy.x - width / 2, 30, ARENA.width - width - 30);
      const dangerColor = hpRatio <= 0.35 ? 0xff8a80 : enemy.pendingAttack ? enemy.pendingAttack.plan.color : 0xffd479;

      this.fxGraphics.fillStyle(0x07111b, 0.66);
      this.fxGraphics.fillRoundedRect(x, y, width, height, 3);
      this.fxGraphics.fillStyle(dangerColor, 0.86);
      this.fxGraphics.fillRoundedRect(x, y, width * hpRatio, height, 3);
      this.fxGraphics.lineStyle(1, dangerColor, enemy.pendingAttack ? 0.82 : 0.38);
      this.fxGraphics.strokeRoundedRect(x - 1, y - 1, width + 2, height + 2, 4);

      if (enemy.pendingAttack) {
        const chargeRatio = Phaser.Math.Clamp(1 - enemy.pendingAttack.timer / enemy.pendingAttack.duration, 0, 1);
        this.fxGraphics.lineStyle(2, enemy.pendingAttack.plan.color, 0.52 + chargeRatio * 0.36);
        this.fxGraphics.lineBetween(x, y - 5, x + width * chargeRatio, y - 5);
      }
    }
  }

  private drawBossPressureBar() {
    if (this.phase !== "combat" && this.phase !== "draft") {
      return;
    }

    const boss = this.enemies.find((enemy) => enemy.kind === "forge-warden")
      ?? this.enemies.find((enemy) => enemy.kind === "siege-priest");

    if (!boss) {
      return;
    }

    const hpRatio = boss.maxHp > 0 ? Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1) : 1;
    const width = boss.kind === "forge-warden" ? 360 : 250;
    const x = (ARENA.width - width) / 2;
    const y = 88;
    const accent = boss.kind === "forge-warden" ? 0xffa15d : 0xffc36b;
    const pulse = boss.pendingAttack ? 0.16 + Math.sin(this.runtimeClock * 0.035) * 0.08 : 0;

    this.hudGraphics.fillStyle(0x050b12, 0.72);
    this.hudGraphics.fillRoundedRect(x, y, width, 14, 7);
    this.hudGraphics.fillStyle(accent, 0.16 + pulse);
    this.hudGraphics.fillRoundedRect(x + 3, y + 3, width - 6, 8, 4);
    this.hudGraphics.fillStyle(accent, 0.84);
    this.hudGraphics.fillRoundedRect(x + 3, y + 3, (width - 6) * hpRatio, 8, 4);
    this.hudGraphics.lineStyle(1, accent, boss.pendingAttack ? 0.92 : 0.5);
    this.hudGraphics.strokeRoundedRect(x, y, width, 14, 7);
    for (let tick = 1; tick < 4; tick += 1) {
      const tickX = x + (width * tick) / 4;
      this.hudGraphics.lineStyle(1, 0xffffff, 0.14);
      this.hudGraphics.lineBetween(tickX, y + 2, tickX, y + 12);
    }
  }

  private drawScreenJuiceOverlay() {
    if (this.phase !== "combat" && this.phase !== "draft") {
      return;
    }

    const heatRatio = this.overheat.maxHeat > 0 ? this.overheat.heat / this.overheat.maxHeat : 0;
    const heatAlpha = Math.max(this.heatFlash * 0.34, Math.max(0, heatRatio - 0.62) * 0.42);
    const damageAlpha = this.damageFlash * 0.34;
    const killAlpha = this.killFlash * 0.24;
    const dashAlpha = this.dash.isDashing ? 0.2 : 0;

    if (heatAlpha > 0.01) {
      this.fxGraphics.fillStyle(0xff7a32, heatAlpha);
      this.fxGraphics.fillRect(0, 0, ARENA.width, 14);
      this.fxGraphics.fillRect(0, ARENA.height - 14, ARENA.width, 14);
      this.fxGraphics.fillRect(0, 0, 16, ARENA.height);
      this.fxGraphics.fillRect(ARENA.width - 16, 0, 16, ARENA.height);
      this.fxGraphics.lineStyle(2, 0xffc36b, heatAlpha * 1.4);
      this.fxGraphics.strokeRoundedRect(22, 22, ARENA.width - 44, ARENA.height - 44, 20);
    }

    if (damageAlpha > 0.01) {
      this.fxGraphics.fillStyle(0xff5b5b, damageAlpha);
      this.fxGraphics.fillRect(0, 0, ARENA.width, 20);
      this.fxGraphics.fillRect(0, ARENA.height - 20, ARENA.width, 20);
      this.fxGraphics.fillRect(0, 0, 22, ARENA.height);
      this.fxGraphics.fillRect(ARENA.width - 22, 0, 22, ARENA.height);
    }

    if (killAlpha > 0.01) {
      this.fxGraphics.lineStyle(3, 0xffd479, killAlpha);
      this.fxGraphics.strokeRoundedRect(18, 18, ARENA.width - 36, ARENA.height - 36, 20);
      for (let line = 0; line < 5; line += 1) {
        const y = 70 + line * 86 + Math.sin(this.runtimeClock * 0.01 + line) * 8;
        this.fxGraphics.lineStyle(1, 0xffd479, killAlpha * 0.24);
        this.fxGraphics.lineBetween(42, y, ARENA.width - 42, y + 16);
      }
    }

    if (dashAlpha > 0.01) {
      this.fxGraphics.lineStyle(2, 0x8cffc8, dashAlpha);
      this.fxGraphics.strokeCircle(this.player.x, this.player.y, 72 + Math.sin(this.runtimeClock * 0.02) * 8);
      this.fxGraphics.strokeCircle(this.player.x, this.player.y, 116);
    }
  }

  private drawBar(
    x: number,
    y: number,
    width: number,
    height: number,
    ratio: number,
    fillColor: number,
    bgColor: number
  ) {
    this.hudGraphics.fillStyle(bgColor, 0.95);
    this.hudGraphics.fillRoundedRect(x, y, width, height, 6);
    this.hudGraphics.fillStyle(0xffffff, 0.04);
    this.hudGraphics.fillRoundedRect(x + 2, y + 2, width - 4, Math.max(2, height * 0.34), 4);
    this.hudGraphics.fillStyle(fillColor, 0.95);
    this.hudGraphics.fillRoundedRect(x, y, Math.max(0, width * Phaser.Math.Clamp(ratio, 0, 1)), height, 6);
    this.hudGraphics.lineStyle(1, fillColor, 0.24);
    this.hudGraphics.strokeRoundedRect(x, y, width, height, 6);
  }
}

function readExternalRoomIdOverrideFromBrowser() {
  if (typeof window === "undefined") {
    return null;
  }

  return normalizeExternalRoomId(new URLSearchParams(window.location.search).get("alchemeRoomId"));
}

function readCoopTransportModeFromBrowser() {
  if (typeof window === "undefined") {
    return "shell";
  }

  const mode = new URLSearchParams(window.location.search).get("coopTransport") ?? readLocalStorageValue("last-ignition.coopTransport");
  return mode === "websocket" || mode === "broadcast" || mode === "livekit" || mode === "relay" || mode === "shell"
    ? mode
    : "broadcast";
}

function readLocalStorageValue(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function normalizeExternalRoomId(raw: string | null) {
  if (!raw) {
    return null;
  }

  const normalized = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
  return normalized || null;
}
