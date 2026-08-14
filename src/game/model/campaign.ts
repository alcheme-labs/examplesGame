import type { BackdropBand, StageLandmark, StagePresentation } from "./stagePresentation";

export type CampaignStageId =
  | "restore-ring"
  | "stabilize-gates"
  | "recover-memory"
  | "ignite-tower"
  | "escort-freight"
  | "recover-garden-memory"
  | "audit-pillars"
  | "assemble-seed"
  | "black-pulse-coolant"
  | "slag-valves"
  | "stabilize-breaches"
  | "escape-lockdown"
  | "launch-relays"
  | "load-axis-core"
  | "warden-blockade"
  | "final-ignition";

export interface CampaignTarget {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export type CampaignObjective =
  | { kind: "single-node"; target: CampaignTarget; requiredSeconds: number }
  | {
      kind: "dual-balance";
      left: CampaignTarget;
      right: CampaignTarget;
      requiredStableSeconds: number;
      minimumHealthyCharge: number;
    }
  | { kind: "pickup-deliver"; pickup: CampaignTarget; deliver: CampaignTarget }
  | {
      kind: "escort";
      escortRadius: number;
      speed: number;
      path: { x: number; y: number }[];
    }
  | { kind: "sequential-nodes"; targets: CampaignTarget[]; requiredSeconds: number }
  | { kind: "hold-zone"; target: CampaignTarget; requiredSeconds: number };

export interface CampaignCoopTuning {
  enabled: boolean;
  playerLimit: 3;
  roleHint: "shared-charge" | "split-hold" | "carrier-escort" | "convoy" | "finale";
  enemyHealthMultiplier: number;
  enemySpawnMultiplier: number;
  objectiveTimeMultiplier: number;
}

export interface StageWave {
  label: string;
  duration: number;
  spawnInterval: number;
  maxSpawns: number;
  enemyKinds: string[];
  bossKind?: string;
}

export interface CampaignStage extends StagePresentation<CampaignStageId> {
  id: CampaignStageId;
  chapter: 1 | 2 | 3 | 4;
  chapterTitle: string;
  label: string;
  objectiveLabel: string;
  briefing: string;
  transmission: {
    speaker: "Morrow" | "Ione" | "Warden";
    line: string;
  };
  clearTransmission: string;
  summaryTitle: string;
  objective: CampaignObjective;
  wave: StageWave;
  blackoutPulse?: {
    period: number;
    duration: number;
  };
  hazardBandY?: [number, number];
  coop?: CampaignCoopTuning;
}

const commonBackdrop = (a: BackdropBand, b: BackdropBand) => [a, b];

export const CAMPAIGN_STAGES: CampaignStage[] = [
  {
    id: "restore-ring",
    stageId: "restore-ring",
    chapter: 1,
    chapterTitle: "醒炉",
    label: "1-1 失压外环",
    objectiveLabel: "接通第一段供能环",
    briefing: "靠近维修节点，顶住初次扰动，让外环重新亮起来。",
    transmission: { speaker: "Morrow", line: "外环供能链已断。重新接管，让第一段灯带亮起来。" },
    clearTransmission: "Ione: 灯带亮了。这里终于不像一具完全冷掉的骨架。",
    summaryTitle: "Outer Ring Online",
    heroLabel: "Outer Ring Cooling Wall",
    accentColor: 0x8cffc8,
    dangerColor: 0xff8a80,
    fogAlpha: 0.06,
    backdropBands: commonBackdrop(
      { y: 66, height: 88, alpha: 0.14, color: 0x122539 },
      { y: 372, height: 102, alpha: 0.18, color: 0x091723 }
    ),
    landmarks: [
      { id: "repair-node", label: "Repair Node", x: 746, y: 164, width: 84, height: 84, kind: "tower" },
      { id: "conduit-lane", label: "Conduit Lane", x: 708, y: 132, width: 180, height: 26, kind: "catwalk" },
      { id: "cooling-baffles", label: "Cooling Baffles", x: 152, y: 404, width: 180, height: 112, kind: "reactor" }
    ],
    objective: {
      kind: "single-node",
      target: { id: "repair-node", x: 746, y: 164, radius: 42 },
      requiredSeconds: 6
    },
    coop: {
      enabled: true,
      playerLimit: 3,
      roleHint: "shared-charge",
      enemyHealthMultiplier: 1.15,
      enemySpawnMultiplier: 1.1,
      objectiveTimeMultiplier: 1.15
    },
    wave: {
      label: "Outer Ring Disturbance",
      duration: 12,
      spawnInterval: 1,
      maxSpawns: 8,
      enemyKinds: ["scrapling"]
    }
  },
  {
    id: "stabilize-gates",
    stageId: "stabilize-gates",
    chapter: 1,
    chapterTitle: "醒炉",
    label: "1-2 输电门阵",
    objectiveLabel: "维持双门供能平衡",
    briefing: "在左右门阵间切换，让两侧输电同时保持稳定。",
    transmission: { speaker: "Morrow", line: "两侧门阵必须同时稳定。别只顾着清场，去守住电流。" },
    clearTransmission: "Morrow: 双门稳定。去灰烬仓，第一枚记忆锭还在里面。",
    summaryTitle: "Transfer Gates Synced",
    heroLabel: "Twin Transfer Gates",
    accentColor: 0x8fc7ff,
    dangerColor: 0xffd479,
    fogAlpha: 0.05,
    backdropBands: commonBackdrop(
      { y: 88, height: 76, alpha: 0.12, color: 0x10233a },
      { y: 326, height: 118, alpha: 0.18, color: 0x0b1725 }
    ),
    landmarks: [
      { id: "left-gate", label: "Left Gate", x: 188, y: 272, width: 84, height: 132, kind: "gate" },
      { id: "right-gate", label: "Right Gate", x: 772, y: 272, width: 84, height: 132, kind: "gate" },
      { id: "sync-bridge", label: "Sync Bridge", x: 480, y: 272, width: 420, height: 28, kind: "catwalk" }
    ],
    objective: {
      kind: "dual-balance",
      left: { id: "left-gate", x: 188, y: 272, radius: 42 },
      right: { id: "right-gate", x: 772, y: 272, radius: 42 },
      requiredStableSeconds: 16,
      minimumHealthyCharge: 1.2
    },
    coop: {
      enabled: true,
      playerLimit: 3,
      roleHint: "split-hold",
      enemyHealthMultiplier: 1.2,
      enemySpawnMultiplier: 1.15,
      objectiveTimeMultiplier: 1
    },
    wave: {
      label: "Gate Pressure",
      duration: 15,
      spawnInterval: 0.82,
      maxSpawns: 14,
      enemyKinds: ["scrapling", "rammer"]
    }
  },
  {
    id: "recover-memory",
    stageId: "recover-memory",
    chapter: 1,
    chapterTitle: "醒炉",
    label: "1-3 灰烬仓",
    objectiveLabel: "回收第一枚记忆锭",
    briefing: "拾取记忆锭并带回装填区，不要让它在路上碎掉。",
    transmission: { speaker: "Ione", line: "灰烬仓里还有人留下来的声音。把第一枚记忆锭带回来。" },
    clearTransmission: "Ione: 他们的声音接上了。把它带去醒炉塔。",
    summaryTitle: "Memory Archived",
    heroLabel: "Ash Vault Archive",
    accentColor: 0xffd479,
    dangerColor: 0xff8a80,
    fogAlpha: 0.09,
    backdropBands: commonBackdrop(
      { y: 94, height: 98, alpha: 0.14, color: 0x201a16 },
      { y: 348, height: 108, alpha: 0.2, color: 0x121a21 }
    ),
    landmarks: [
      { id: "memory-shelves", label: "Memory Shelves", x: 218, y: 172, width: 164, height: 116, kind: "shelves" },
      { id: "ash-well", label: "Ash Well", x: 480, y: 184, width: 88, height: 88, kind: "reactor" },
      { id: "archive-lift", label: "Archive Lift", x: 480, y: 404, width: 110, height: 82, kind: "dock" }
    ],
    objective: {
      kind: "pickup-deliver",
      pickup: { id: "memory-core", x: 480, y: 184, radius: 28 },
      deliver: { id: "archive-lift", x: 480, y: 404, radius: 36 }
    },
    coop: {
      enabled: true,
      playerLimit: 3,
      roleHint: "carrier-escort",
      enemyHealthMultiplier: 1.1,
      enemySpawnMultiplier: 1.2,
      objectiveTimeMultiplier: 1
    },
    wave: {
      label: "Ash Vault Crossfire",
      duration: 18,
      spawnInterval: 0.92,
      maxSpawns: 15,
      enemyKinds: ["scrapling", "shard-caster", "crusher"]
    }
  },
  {
    id: "ignite-tower",
    stageId: "ignite-tower",
    chapter: 1,
    chapterTitle: "醒炉",
    label: "1-4 醒炉塔",
    objectiveLabel: "为外环炉塔完成点火",
    briefing: "守住炉塔装填窗口，直到点火链完整闭合。",
    transmission: { speaker: "Morrow", line: "炉塔窗口打开。顶住封锁，把这一炉火真正点起来。" },
    clearTransmission: "Morrow: 点火链闭合。外环重新记得自己该怎么运转。",
    summaryTitle: "Outer Ring Rekindled",
    heroLabel: "Wake Tower Ignition",
    accentColor: 0xffa15d,
    dangerColor: 0xff8a80,
    fogAlpha: 0.08,
    backdropBands: commonBackdrop(
      { y: 72, height: 96, alpha: 0.16, color: 0x221711 },
      { y: 336, height: 112, alpha: 0.18, color: 0x10161d }
    ),
    landmarks: [
      { id: "ignition-tower", label: "Ignition Tower", x: 480, y: 120, width: 120, height: 150, kind: "tower" },
      { id: "furnace-rails", label: "Furnace Rails", x: 480, y: 228, width: 300, height: 26, kind: "catwalk" },
      { id: "relay-stations", label: "Relay Stations", x: 760, y: 392, width: 170, height: 96, kind: "reactor" }
    ],
    objective: {
      kind: "single-node",
      target: { id: "ignition-tower", x: 480, y: 120, radius: 48 },
      requiredSeconds: 8
    },
    coop: {
      enabled: true,
      playerLimit: 3,
      roleHint: "shared-charge",
      enemyHealthMultiplier: 1.25,
      enemySpawnMultiplier: 1.15,
      objectiveTimeMultiplier: 1.15
    },
    wave: {
      label: "Warden Crucible",
      duration: 24,
      spawnInterval: 1,
      maxSpawns: 12,
      enemyKinds: ["rammer", "shard-caster", "crusher", "relay-leech"],
      bossKind: "forge-warden"
    }
  },
  {
    id: "escort-freight",
    stageId: "escort-freight",
    chapter: 2,
    chapterTitle: "回收",
    label: "2-1 轨道货运线",
    objectiveLabel: "护送低速运输台车进入回收站",
    briefing: "跟紧台车，提前清掉拦截点，让路线干净。",
    transmission: { speaker: "Morrow", line: "货运线还能动。别让台车停在半路。" },
    clearTransmission: "Ione: 这条线以前运的是日用品，不是幸存记忆。",
    summaryTitle: "Freight Secured",
    heroLabel: "Freight Transfer Line",
    accentColor: 0x9de0ff,
    dangerColor: 0xff8a80,
    fogAlpha: 0.05,
    backdropBands: commonBackdrop(
      { y: 86, height: 84, alpha: 0.12, color: 0x10243a },
      { y: 352, height: 108, alpha: 0.18, color: 0x0b1722 }
    ),
    landmarks: [
      { id: "freight-lane", label: "Freight Lane", x: 480, y: 244, width: 480, height: 30, kind: "catwalk" },
      { id: "receiving-bay", label: "Receiving Bay", x: 818, y: 244, width: 98, height: 106, kind: "dock" },
      { id: "cargo-racks", label: "Cargo Racks", x: 182, y: 390, width: 184, height: 100, kind: "shelves" }
    ],
    objective: {
      kind: "escort",
      escortRadius: 86,
      speed: 42,
      path: [
        { x: 166, y: 244 },
        { x: 388, y: 244 },
        { x: 618, y: 244 },
        { x: 812, y: 244 }
      ]
    },
    coop: {
      enabled: true,
      playerLimit: 3,
      roleHint: "convoy",
      enemyHealthMultiplier: 1.15,
      enemySpawnMultiplier: 1.2,
      objectiveTimeMultiplier: 1
    },
    wave: {
      label: "Convoy Pressure",
      duration: 18,
      spawnInterval: 0.8,
      maxSpawns: 16,
      enemyKinds: ["scrapling", "rammer", "shard-caster"]
    }
  },
  {
    id: "recover-garden-memory",
    stageId: "recover-garden-memory",
    chapter: 2,
    chapterTitle: "回收",
    label: "2-2 天穹花园残舱",
    objectiveLabel: "回收第二枚记忆锭",
    briefing: "在破碎植物舱里找回第二段生活痕迹。",
    transmission: { speaker: "Ione", line: "这里曾经种过真正会开花的东西。别让它们只剩碎片。" },
    clearTransmission: "Ione: 这一次留下来的，不只是机器噪音。",
    summaryTitle: "Garden Memory Lifted",
    heroLabel: "Garden Hull Ruin",
    accentColor: 0x79ffd4,
    dangerColor: 0xffd479,
    fogAlpha: 0.08,
    backdropBands: commonBackdrop(
      { y: 92, height: 88, alpha: 0.12, color: 0x13211f },
      { y: 350, height: 110, alpha: 0.18, color: 0x10181f }
    ),
    landmarks: [
      { id: "garden-pods", label: "Garden Pods", x: 188, y: 182, width: 164, height: 114, kind: "reactor" },
      { id: "memory-petal", label: "Memory Petal", x: 694, y: 176, width: 84, height: 84, kind: "tower" },
      { id: "return-dock", label: "Return Dock", x: 480, y: 406, width: 110, height: 78, kind: "dock" }
    ],
    objective: {
      kind: "pickup-deliver",
      pickup: { id: "garden-memory", x: 694, y: 176, radius: 30 },
      deliver: { id: "garden-dock", x: 480, y: 406, radius: 34 }
    },
    wave: {
      label: "Greenhouse Collapse",
      duration: 20,
      spawnInterval: 0.88,
      maxSpawns: 16,
      enemyKinds: ["scrapling", "shard-caster", "sniper-drone", "relay-leech"]
    }
  },
  {
    id: "audit-pillars",
    stageId: "audit-pillars",
    chapter: 2,
    chapterTitle: "回收",
    label: "2-3 工况审议室",
    objectiveLabel: "守住三座数据柱并拼回事故记录",
    briefing: "依次接管三座数据柱，把断掉的决策链拼起来。",
    transmission: { speaker: "Morrow", line: "审议室还留着事故记录。把数据柱一个个拉起来。" },
    clearTransmission: "Warden: 你已经知道是谁签了那份超载授权。还要继续吗？",
    summaryTitle: "Audit Trail Recovered",
    heroLabel: "Review Chamber",
    accentColor: 0xc7a3ff,
    dangerColor: 0xff8a80,
    fogAlpha: 0.07,
    backdropBands: commonBackdrop(
      { y: 90, height: 90, alpha: 0.12, color: 0x1c1826 },
      { y: 344, height: 108, alpha: 0.18, color: 0x10151e }
    ),
    landmarks: [
      { id: "pillar-a", label: "Pillar A", x: 250, y: 180, width: 74, height: 124, kind: "tower" },
      { id: "pillar-b", label: "Pillar B", x: 480, y: 250, width: 74, height: 124, kind: "tower" },
      { id: "pillar-c", label: "Pillar C", x: 710, y: 180, width: 74, height: 124, kind: "tower" }
    ],
    objective: {
      kind: "sequential-nodes",
      targets: [
        { id: "pillar-a", x: 250, y: 180, radius: 40 },
        { id: "pillar-b", x: 480, y: 250, radius: 40 },
        { id: "pillar-c", x: 710, y: 180, radius: 40 }
      ],
      requiredSeconds: 3
    },
    wave: {
      label: "Audit Interference",
      duration: 22,
      spawnInterval: 0.78,
      maxSpawns: 18,
      enemyKinds: ["scrapling", "rammer", "shard-caster", "sniper-drone"]
    }
  },
  {
    id: "assemble-seed",
    stageId: "assemble-seed",
    chapter: 2,
    chapterTitle: "回收",
    label: "2-4 种子装配井",
    objectiveLabel: "锻出种子核心外壳",
    briefing: "在装配井内稳住熔炉，让回收的记忆真正具备离轨形态。",
    transmission: { speaker: "Morrow", line: "装配井还活着。把回收来的东西铸成一枚真正能送出去的核心。" },
    clearTransmission: "Ione: 我们现在不只是保留残响，我们在做一个能离开的身体。",
    summaryTitle: "Seed Casing Formed",
    heroLabel: "Seed Assembly Shaft",
    accentColor: 0xffc36b,
    dangerColor: 0xff7676,
    fogAlpha: 0.08,
    backdropBands: commonBackdrop(
      { y: 74, height: 104, alpha: 0.14, color: 0x271d14 },
      { y: 336, height: 110, alpha: 0.18, color: 0x121619 }
    ),
    landmarks: [
      { id: "seed-crucible", label: "Seed Crucible", x: 480, y: 204, width: 140, height: 140, kind: "reactor" },
      { id: "mold-array", label: "Mold Array", x: 250, y: 392, width: 180, height: 90, kind: "dock" },
      { id: "coolant-risers", label: "Coolant Risers", x: 720, y: 392, width: 180, height: 90, kind: "reactor" }
    ],
    objective: {
      kind: "single-node",
      target: { id: "seed-crucible", x: 480, y: 204, radius: 52 },
      requiredSeconds: 10
    },
    wave: {
      label: "Assembly Lockdown",
      duration: 24,
      spawnInterval: 0.76,
      maxSpawns: 18,
      enemyKinds: ["rammer", "shard-caster", "crusher", "sniper-drone", "relay-leech"],
      bossKind: "siege-priest"
    }
  },
  {
    id: "black-pulse-coolant",
    stageId: "black-pulse-coolant",
    chapter: 3,
    chapterTitle: "过载",
    label: "3-1 黑脉管道",
    objectiveLabel: "在断电脉冲里维持冷却链不断开",
    briefing: "靠近主阀并熬过黑脉脉冲，别让冷却链掉线。",
    transmission: { speaker: "Morrow", line: "黑脉快来了。灯会灭，流程不能断。" },
    clearTransmission: "Ione: 你在黑掉的地方也把事情接回来了。",
    summaryTitle: "Coolant Chain Held",
    heroLabel: "Black Pulse Conduit",
    accentColor: 0x9de0ff,
    dangerColor: 0xffffff,
    fogAlpha: 0.1,
    blackoutPulse: { period: 5.5, duration: 1.6 },
    backdropBands: commonBackdrop(
      { y: 80, height: 96, alpha: 0.14, color: 0x14171f },
      { y: 344, height: 112, alpha: 0.2, color: 0x080d14 }
    ),
    landmarks: [
      { id: "coolant-valve", label: "Coolant Valve", x: 480, y: 188, width: 108, height: 120, kind: "tower" },
      { id: "pulse-pipes", label: "Pulse Pipes", x: 200, y: 386, width: 180, height: 90, kind: "reactor" },
      { id: "service-bridge", label: "Service Bridge", x: 738, y: 248, width: 180, height: 26, kind: "catwalk" }
    ],
    objective: {
      kind: "single-node",
      target: { id: "coolant-valve", x: 480, y: 188, radius: 48 },
      requiredSeconds: 8
    },
    wave: {
      label: "Black Pulse Pressure",
      duration: 22,
      spawnInterval: 0.74,
      maxSpawns: 18,
      enemyKinds: ["scrapling", "shard-caster", "sniper-drone", "crusher"]
    }
  },
  {
    id: "slag-valves",
    stageId: "slag-valves",
    chapter: 3,
    chapterTitle: "过载",
    label: "3-2 熔渣回流区",
    objectiveLabel: "跨越熔渣潮并重接三座散热阀",
    briefing: "在熔渣潮冲刷中挨个稳住散热阀。",
    transmission: { speaker: "Morrow", line: "熔渣正在回流。你得在浪头之间把阀门一个个接上。" },
    clearTransmission: "Ione: 以前没人会在这里停太久，现在只有你还在逆着火走。",
    summaryTitle: "Slag Flow Diverted",
    heroLabel: "Slag Reflux Basin",
    accentColor: 0xffa15d,
    dangerColor: 0xff7676,
    fogAlpha: 0.09,
    hazardBandY: [156, 452],
    backdropBands: commonBackdrop(
      { y: 86, height: 94, alpha: 0.14, color: 0x241a14 },
      { y: 350, height: 104, alpha: 0.18, color: 0x11161b }
    ),
    landmarks: [
      { id: "valve-a", label: "Valve A", x: 226, y: 242, width: 72, height: 112, kind: "tower" },
      { id: "valve-b", label: "Valve B", x: 480, y: 156, width: 72, height: 112, kind: "tower" },
      { id: "valve-c", label: "Valve C", x: 728, y: 242, width: 72, height: 112, kind: "tower" }
    ],
    objective: {
      kind: "sequential-nodes",
      targets: [
        { id: "valve-a", x: 226, y: 242, radius: 38 },
        { id: "valve-b", x: 480, y: 156, radius: 38 },
        { id: "valve-c", x: 728, y: 242, radius: 38 }
      ],
      requiredSeconds: 3
    },
    wave: {
      label: "Slag Crossfire",
      duration: 24,
      spawnInterval: 0.72,
      maxSpawns: 20,
      enemyKinds: ["rammer", "shard-caster", "crusher"]
    }
  },
  {
    id: "stabilize-breaches",
    stageId: "stabilize-breaches",
    chapter: 3,
    chapterTitle: "过载",
    label: "3-3 主炉环道",
    objectiveLabel: "依次稳住三处崩坏点",
    briefing: "主炉在撕开自己。一个点一个点地把它按回去。",
    transmission: { speaker: "Morrow", line: "主炉外环在裂开。没有完美解，只能把损失压低。" },
    clearTransmission: "Ione: 你没救回全部，但你没有让它直接散掉。",
    summaryTitle: "Breach Chain Stabilized",
    heroLabel: "Main Furnace Ring",
    accentColor: 0xffd479,
    dangerColor: 0xff7676,
    fogAlpha: 0.08,
    backdropBands: commonBackdrop(
      { y: 74, height: 100, alpha: 0.16, color: 0x231811 },
      { y: 334, height: 114, alpha: 0.2, color: 0x0c1116 }
    ),
    landmarks: [
      { id: "breach-a", label: "Breach A", x: 236, y: 180, width: 76, height: 116, kind: "tower" },
      { id: "breach-b", label: "Breach B", x: 480, y: 112, width: 76, height: 116, kind: "tower" },
      { id: "breach-c", label: "Breach C", x: 714, y: 180, width: 76, height: 116, kind: "tower" }
    ],
    objective: {
      kind: "sequential-nodes",
      targets: [
        { id: "breach-a", x: 236, y: 180, radius: 38 },
        { id: "breach-b", x: 480, y: 112, radius: 38 },
        { id: "breach-c", x: 714, y: 180, radius: 38 }
      ],
      requiredSeconds: 3.5
    },
    wave: {
      label: "Breach Storm",
      duration: 24,
      spawnInterval: 0.66,
      maxSpawns: 21,
      enemyKinds: ["rammer", "shard-caster", "sniper-drone", "crusher", "relay-leech"],
      bossKind: "siege-priest"
    }
  },
  {
    id: "escape-lockdown",
    stageId: "escape-lockdown",
    chapter: 3,
    chapterTitle: "过载",
    label: "3-4 过载大厅",
    objectiveLabel: "顶住封锁并带出种子核心",
    briefing: "跟着核心离开大厅，让它在封锁完成前穿出去。",
    transmission: { speaker: "Warden", line: "封锁开始。把这座城留在原处，才是最后的责任。" },
    clearTransmission: "Ione: 你把它从大厅里拖出来了。现在真的没有退路了。",
    summaryTitle: "Lockdown Escaped",
    heroLabel: "Overload Hall",
    accentColor: 0xc7a3ff,
    dangerColor: 0xffffff,
    fogAlpha: 0.11,
    blackoutPulse: { period: 6.2, duration: 1.2 },
    backdropBands: commonBackdrop(
      { y: 88, height: 94, alpha: 0.13, color: 0x171623 },
      { y: 344, height: 110, alpha: 0.2, color: 0x090d14 }
    ),
    landmarks: [
      { id: "lockdown-gate", label: "Lockdown Gate", x: 802, y: 246, width: 112, height: 150, kind: "gate" },
      { id: "seed-carry", label: "Seed Carry", x: 180, y: 246, width: 88, height: 88, kind: "dock" },
      { id: "warden-slice", label: "Warden Slice", x: 480, y: 110, width: 280, height: 24, kind: "catwalk" }
    ],
    objective: {
      kind: "escort",
      escortRadius: 90,
      speed: 38,
      path: [
        { x: 182, y: 246 },
        { x: 380, y: 246 },
        { x: 612, y: 246 },
        { x: 804, y: 246 }
      ]
    },
    wave: {
      label: "Lockdown Pursuit",
      duration: 26,
      spawnInterval: 0.68,
      maxSpawns: 22,
      enemyKinds: ["rammer", "shard-caster", "sniper-drone", "crusher"],
      bossKind: "forge-warden"
    }
  },
  {
    id: "launch-relays",
    stageId: "launch-relays",
    chapter: 4,
    chapterTitle: "最后点火",
    label: "4-1 发射前厅",
    objectiveLabel: "重连三条发射链",
    briefing: "最后一次整理发射前厅，让三条链路重新同步。",
    transmission: { speaker: "Morrow", line: "发射前厅还差三条链。把它们一条一条接回去。" },
    clearTransmission: "Ione: 你把最后一间准备室也点亮了。",
    summaryTitle: "Launch Hall Ready",
    heroLabel: "Launch Antechamber",
    accentColor: 0x8cffc8,
    dangerColor: 0xffd479,
    fogAlpha: 0.06,
    backdropBands: commonBackdrop(
      { y: 76, height: 88, alpha: 0.13, color: 0x132231 },
      { y: 346, height: 108, alpha: 0.18, color: 0x0a141c }
    ),
    landmarks: [
      { id: "relay-a", label: "Relay A", x: 232, y: 192, width: 74, height: 118, kind: "tower" },
      { id: "relay-b", label: "Relay B", x: 480, y: 248, width: 74, height: 118, kind: "tower" },
      { id: "relay-c", label: "Relay C", x: 726, y: 192, width: 74, height: 118, kind: "tower" }
    ],
    objective: {
      kind: "sequential-nodes",
      targets: [
        { id: "relay-a", x: 232, y: 192, radius: 40 },
        { id: "relay-b", x: 480, y: 248, radius: 40 },
        { id: "relay-c", x: 726, y: 192, radius: 40 }
      ],
      requiredSeconds: 3
    },
    wave: {
      label: "Launch Hall Pressure",
      duration: 22,
      spawnInterval: 0.7,
      maxSpawns: 20,
      enemyKinds: ["scrapling", "rammer", "shard-caster", "sniper-drone"]
    }
  },
  {
    id: "load-axis-core",
    stageId: "load-axis-core",
    chapter: 4,
    chapterTitle: "最后点火",
    label: "4-2 轴心装填井",
    objectiveLabel: "将种子核心送入轴心并完成装填",
    briefing: "护住种子核心，把它送到轴心装填位。",
    transmission: { speaker: "Ione", line: "这是我们最后能送出去的东西。别把它掉在这里。" },
    clearTransmission: "Morrow: 轴心收到核心。接下来只剩真正的封锁战。",
    summaryTitle: "Axis Core Loaded",
    heroLabel: "Axis Loading Well",
    accentColor: 0xffd479,
    dangerColor: 0xff7676,
    fogAlpha: 0.08,
    backdropBands: commonBackdrop(
      { y: 70, height: 102, alpha: 0.15, color: 0x241811 },
      { y: 340, height: 110, alpha: 0.18, color: 0x0c1118 }
    ),
    landmarks: [
      { id: "axis-core", label: "Axis Core", x: 196, y: 284, width: 88, height: 88, kind: "dock" },
      { id: "axis-rails", label: "Axis Rails", x: 480, y: 284, width: 410, height: 28, kind: "catwalk" },
      { id: "axis-loader", label: "Axis Loader", x: 792, y: 284, width: 108, height: 108, kind: "tower" }
    ],
    objective: {
      kind: "escort",
      escortRadius: 92,
      speed: 34,
      path: [
        { x: 198, y: 284 },
        { x: 420, y: 284 },
        { x: 612, y: 284 },
        { x: 790, y: 284 }
      ]
    },
    wave: {
      label: "Axis Crossfire",
      duration: 24,
      spawnInterval: 0.68,
      maxSpawns: 20,
      enemyKinds: ["rammer", "shard-caster", "sniper-drone", "crusher", "relay-leech"],
      bossKind: "siege-priest"
    }
  },
  {
    id: "warden-blockade",
    stageId: "warden-blockade",
    chapter: 4,
    chapterTitle: "最后点火",
    label: "4-3 Warden 封锁战",
    objectiveLabel: "在封锁中维持系统运转到发射完成",
    briefing: "Warden 正在切断空间，把发射链守到最后。",
    transmission: { speaker: "Warden", line: "让余烬消失，才是止损。你没有资格把错误送出去。" },
    clearTransmission: "Ione: 你没说服它，但你顶住了它。",
    summaryTitle: "Blockade Broken",
    heroLabel: "Warden Blockade",
    accentColor: 0xc7a3ff,
    dangerColor: 0xffffff,
    fogAlpha: 0.12,
    blackoutPulse: { period: 5.4, duration: 1.1 },
    backdropBands: commonBackdrop(
      { y: 84, height: 100, alpha: 0.14, color: 0x171520 },
      { y: 340, height: 112, alpha: 0.2, color: 0x090d14 }
    ),
    landmarks: [
      { id: "blockade-core", label: "Blockade Core", x: 480, y: 152, width: 118, height: 134, kind: "tower" },
      { id: "slice-left", label: "Slice Left", x: 246, y: 300, width: 116, height: 144, kind: "gate" },
      { id: "slice-right", label: "Slice Right", x: 714, y: 300, width: 116, height: 144, kind: "gate" }
    ],
    objective: {
      kind: "hold-zone",
      target: { id: "blockade-core", x: 480, y: 152, radius: 52 },
      requiredSeconds: 10
    },
    wave: {
      label: "Warden Blockade",
      duration: 26,
      spawnInterval: 0.7,
      maxSpawns: 20,
      enemyKinds: ["shard-caster", "sniper-drone", "crusher", "relay-leech"],
      bossKind: "forge-warden"
    }
  },
  {
    id: "final-ignition",
    stageId: "final-ignition",
    chapter: 4,
    chapterTitle: "最后点火",
    label: "4-4 最后点火",
    objectiveLabel: "执行发射并守到火种离轨",
    briefing: "站在最后的点火位，把这枚种子真正送出去。",
    transmission: { speaker: "Morrow", line: "主炉临界。K-27，执行最终点火。" },
    clearTransmission: "Ione: 我们没有被留在这里。有人会知道，我们来过。",
    summaryTitle: "Seed Outbound",
    heroLabel: "Final Ignition Axis",
    accentColor: 0xffa15d,
    dangerColor: 0xffffff,
    fogAlpha: 0.14,
    blackoutPulse: { period: 4.8, duration: 0.8 },
    hazardBandY: [120, 452],
    backdropBands: commonBackdrop(
      { y: 58, height: 112, alpha: 0.16, color: 0x2a1b12 },
      { y: 328, height: 120, alpha: 0.18, color: 0x0d1117 }
    ),
    landmarks: [
      { id: "launch-core", label: "Launch Core", x: 480, y: 120, width: 130, height: 156, kind: "tower" },
      { id: "axis-split", label: "Axis Split", x: 480, y: 258, width: 360, height: 30, kind: "catwalk" },
      { id: "far-furnace", label: "Far Furnace", x: 480, y: 408, width: 200, height: 98, kind: "reactor" }
    ],
    objective: {
      kind: "hold-zone",
      target: { id: "launch-core", x: 480, y: 120, radius: 54 },
      requiredSeconds: 12
    },
    coop: {
      enabled: true,
      playerLimit: 3,
      roleHint: "finale",
      enemyHealthMultiplier: 1.3,
      enemySpawnMultiplier: 1.25,
      objectiveTimeMultiplier: 1.2
    },
    wave: {
      label: "Final Ignition",
      duration: 28,
      spawnInterval: 0.64,
      maxSpawns: 22,
      enemyKinds: ["rammer", "shard-caster", "sniper-drone", "crusher"],
      bossKind: "forge-warden"
    }
  }
];

export function getCampaignStage(stageId: CampaignStageId) {
  const stage = CAMPAIGN_STAGES.find((entry) => entry.id === stageId);

  if (!stage) {
    throw new Error(`Unknown campaign stage: ${stageId}`);
  }

  return stage;
}

export function getCampaignStageByIndex(stageIndex: number) {
  return CAMPAIGN_STAGES[Math.max(0, Math.min(CAMPAIGN_STAGES.length - 1, stageIndex))]!;
}

export function getCoopEnabledStages() {
  return CAMPAIGN_STAGES.filter((stage) => stage.coop?.enabled);
}

export function getChapterIndex(stageId: CampaignStageId) {
  const stage = getCampaignStage(stageId);
  return stage.chapter - 1;
}
