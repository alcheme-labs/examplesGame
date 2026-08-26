import type { BuildIdentity } from "./model/buildIdentity";
import type { CampaignStage, CampaignStageId } from "./model/campaign";
import type { ChassisDefinition } from "./model/chassis";
import { DIRECTIVE_DEFINITIONS } from "./model/directives";
import { FALLBACK_DRAFT_OFFERS, MODULE_DEFINITIONS } from "./model/content";
import type { DraftOffer, ModuleDefinition } from "./model/types";
import { SETTINGS_STORAGE_KEY } from "./settings/gameSettings";

export type Locale = "en" | "zh";

export function resolveLocale(languages?: readonly string[] | string | null): Locale {
  const list = Array.isArray(languages) ? languages : languages ? [languages] : [];
  for (const language of list) {
    const normalized = language.toLowerCase();
    if (normalized.startsWith("en")) {
      return "en";
    }
    if (normalized.startsWith("zh")) {
      return "zh";
    }
  }
  return "en";
}

function normalizeLocale(value: string | null | undefined): Locale | null {
  if (value === "zh" || value === "en") {
    return value;
  }

  return null;
}

export function detectLocale(): Locale {
  if (typeof window !== "undefined") {
    const urlLocale = normalizeLocale(new URLSearchParams(window.location.search).get("lang"));
    if (urlLocale) {
      return urlLocale;
    }

    try {
      const storedLocale = readSettingsLocale(
        window.localStorage.getItem(SETTINGS_STORAGE_KEY)
      );
      if (storedLocale) {
        return storedLocale;
      }
    } catch {
      // Ignore storage failures in private or embedded browser contexts.
    }
  }

  const detectedLanguages =
    typeof navigator !== "undefined"
      ? [...(navigator.languages ?? []), navigator.language].filter(Boolean)
      : [];

  const intlLocale =
    typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().locale : undefined;

  return resolveLocale([...detectedLanguages, intlLocale ?? ""]);
}

function readSettingsLocale(value: string | null | undefined): Locale | null {
  if (!value) {
    return null;
  }
  try {
    const parsed = JSON.parse(value) as { locale?: unknown };
    return normalizeLocale(typeof parsed.locale === "string" ? parsed.locale : null);
  } catch {
    return null;
  }
}

type TextPair = {
  name: string;
  summary: string;
};

type LocalizedStageText = {
  chapterTitle: string;
  label: string;
  objectiveLabel: string;
  briefing: string;
  transmissionLine: string;
  clearTransmission: string;
  summaryTitle: string;
  heroLabel: string;
  waveLabel: string;
  landmarks: Record<string, string>;
};

const MODULE_TEXT: Record<Locale, Record<string, TextPair>> = {
  en: Object.fromEntries(MODULE_DEFINITIONS.map((module) => [module.id, {
    name: module.name,
    summary: module.summary
  }])) as Record<string, TextPair>,
  zh: {
    "pulse-cannon": { name: "脉冲炮", summary: "稳定的动能火力，适合贴近导电模块。" },
    "arc-battery": { name: "电弧电容", summary: "导电电容会连锁命中，并强化相邻发射器。" },
    "slag-saw": { name: "熔渣锯", summary: "近距切割器，升温后会抛出燃烧破片。" },
    "field-plating": { name: "场域装甲", summary: "稳定装甲板，适合高耐久构筑。" },
    "magnet-spike": { name: "磁钉", summary: "回收辅助模块，会把废料拉向你。" },
    "flare-lance": { name: "耀焰枪", summary: "热能弹体模块，奖励激进打法。" },
    "bulwark-node": { name: "壁垒节点", summary: "护盾中继，会强化防御弧。" },
    "ion-fan": { name: "离子扇", summary: "三联发射器，用导电火力覆盖通道。" },
    "coolant-loop": { name: "冷却环路", summary: "被动散热环，加快排热并缩短卡炉时间。" },
    "shatter-pulse": { name: "裂解脉冲", summary: "重型脉冲弹，命中后爆成高热废料。" },
    "storm-array": { name: "风暴阵列", summary: "稀有多通道导体，让相邻发射器形成全屏风暴。" },
    "ward-anchor": { name: "守护锚", summary: "目标防御基座，增强护盾并加速稳定工作。" },
    "meltdown-injector": { name: "熔毁注入器", summary: "裂芯注入器，炉温升高后会变得非常危险。" }
  }
};

const FALLBACK_TEXT: Record<Locale, Record<string, TextPair>> = {
  en: Object.fromEntries(FALLBACK_DRAFT_OFFERS.map((offer) => [offer.id, {
    name: offer.label,
    summary: offer.description
  }])) as Record<string, TextPair>,
  zh: {
    "salvage-cache": { name: "回收储箱", summary: "获得一批废料和炉能。" },
    "emergency-repair": { name: "紧急维修", summary: "恢复一段机体完整度。" },
    "coolant-flush": { name: "冷却冲洗", summary: "降低热量并获得短暂超频窗口。" }
  }
};

const DIRECTIVE_TEXT: Record<Locale, Record<string, TextPair & { rarity: string }>> = {
  en: Object.fromEntries(DIRECTIVE_DEFINITIONS.map((directive) => [directive.id, {
    name: directive.name,
    summary: directive.summary,
    rarity: directive.rarityLabel
  }])) as Record<string, TextPair & { rarity: string }>,
  zh: {
    "conductor-oath": {
      name: "导体誓约",
      summary: "电系武器在拥挤通道里弹射更远、伤害更高。",
      rarity: "档案指令"
    },
    "furnace-vow": {
      name: "炉火誓约",
      summary: "炉体升温后，热能武器造成更高伤害。",
      rarity: "档案指令"
    },
    "ward-mandate": {
      name: "守护授权",
      summary: "更厚的护盾包络会加速目标作业。",
      rarity: "档案指令"
    },
    "salvage-doctrine": {
      name: "回收准则",
      summary: "回收废料会更强地吸向轨道，并带来更多收益。",
      rarity: "档案指令"
    },
    "ignition-rhythm": {
      name: "点火节律",
      summary: "模块节奏收紧，让构筑更快进入强势窗口。",
      rarity: "档案指令"
    }
  }
};

const CHASSIS_TEXT: Record<Locale, Record<string, TextPair>> = {
  en: {},
  zh: {
    "striker-frame": {
      name: "突击机架",
      summary: "快速开局，带导电散射火力，前期清线强。"
    },
    "bulwark-frame": {
      name: "壁垒机架",
      summary: "较慢的重装外壳，开局带装甲，适合稳住高压局。"
    },
    "reclaimer-frame": {
      name: "回收者机架",
      summary: "经济连击机架，收益更高，散热更快。"
    }
  }
};

const BUILD_TEXT: Record<Locale, Record<BuildIdentity["id"], TextPair>> = {
  en: {
    "conductive-cascade": {
      name: "Conductive Cascade",
      summary: "Linked emitters flood the arena with chained conductive fire."
    },
    "overheat-break": {
      name: "Overheat Break",
      summary: "Heat-forward forge pattern that trades stability for burst windows."
    },
    "bulwark-escort": {
      name: "Bulwark Escort",
      summary: "Shielded escort frame built to hold lanes, recover scrap, and survive pressure."
    },
    "salvage-hybrid": {
      name: "Salvage Hybrid",
      summary: "Mixed forge pattern still assembling its final combat identity."
    }
  },
  zh: {
    "conductive-cascade": {
      name: "导电级联",
      summary: "联动发射器用连锁电流覆盖战场。"
    },
    "overheat-break": {
      name: "过热破局",
      summary: "偏热能的炉体构筑，用稳定性换爆发窗口。"
    },
    "bulwark-escort": {
      name: "壁垒护航",
      summary: "带盾护航构筑，用于守线、回收并顶住压力。"
    },
    "salvage-hybrid": {
      name: "回收混合体",
      summary: "混合炉体构筑，仍在形成最终战斗身份。"
    }
  }
};

const STAGE_TEXT: Record<Locale, Record<CampaignStageId, LocalizedStageText>> = {
  en: {
    "restore-ring": {
      chapterTitle: "Rekindle",
      label: "1-1 Pressureless Outer Ring",
      objectiveLabel: "Reconnect the first power loop",
      briefing: "Stand inside the repair node and hold the first disturbance until the outer ring lights again.",
      transmissionLine: "The outer-ring power chain is cut. Take control and bring the first light strip back online.",
      clearTransmission: "Ione: The light strip is on. This place finally looks less like a frozen skeleton.",
      summaryTitle: "Outer Ring Online",
      heroLabel: "Outer Ring Cooling Wall",
      waveLabel: "Outer Ring Disturbance",
      landmarks: {
        "repair-node": "Repair Node",
        "conduit-lane": "Conduit Lane",
        "cooling-baffles": "Cooling Baffles"
      }
    },
    "stabilize-gates": {
      chapterTitle: "Rekindle",
      label: "1-2 Transfer Gate Array",
      objectiveLabel: "Balance power across both gates",
      briefing: "Move between the two gate arrays and keep both sides stable at the same time.",
      transmissionLine: "Both gate arrays need to stabilize together. Do not just clear the field; hold the current.",
      clearTransmission: "Morrow: Twin gates stable. Move to the ash vault; the first memory ingot is still inside.",
      summaryTitle: "Transfer Gates Synced",
      heroLabel: "Twin Transfer Gates",
      waveLabel: "Gate Pressure",
      landmarks: {
        "left-gate": "Left Gate",
        "right-gate": "Right Gate",
        "sync-bridge": "Sync Bridge"
      }
    },
    "recover-memory": {
      chapterTitle: "Rekindle",
      label: "1-3 Ash Vault",
      objectiveLabel: "Recover the first memory ingot",
      briefing: "Pick up the memory ingot and bring it back to the loading dock before it breaks.",
      transmissionLine: "There are still voices left in the ash vault. Bring the first memory ingot back.",
      clearTransmission: "Ione: Their voices are connected again. Take it to the wake tower.",
      summaryTitle: "Memory Archived",
      heroLabel: "Ash Vault Archive",
      waveLabel: "Ash Vault Crossfire",
      landmarks: {
        "memory-shelves": "Memory Shelves",
        "ash-well": "Ash Well",
        "archive-lift": "Archive Lift"
      }
    },
    "ignite-tower": {
      chapterTitle: "Rekindle",
      label: "1-4 Wake Tower",
      objectiveLabel: "Complete ignition for the outer-ring tower",
      briefing: "Hold the tower loading window until the ignition chain closes.",
      transmissionLine: "The tower window is open. Hold through the lockdown and light this furnace for real.",
      clearTransmission: "Morrow: Ignition chain closed. The outer ring remembers how to move again.",
      summaryTitle: "Outer Ring Rekindled",
      heroLabel: "Wake Tower Ignition",
      waveLabel: "Warden Crucible",
      landmarks: {
        "ignition-tower": "Ignition Tower",
        "furnace-rails": "Furnace Rails",
        "relay-stations": "Relay Stations"
      }
    },
    "escort-freight": {
      chapterTitle: "Reclaim",
      label: "2-1 Rail Freight Line",
      objectiveLabel: "Escort the slow cargo trolley into recovery",
      briefing: "Stay near the trolley, clear interception points early, and keep the route open.",
      transmissionLine: "The freight line can still move. Do not let the trolley stall halfway through.",
      clearTransmission: "Ione: This line used to carry daily supplies, not surviving memories.",
      summaryTitle: "Freight Secured",
      heroLabel: "Freight Transfer Line",
      waveLabel: "Convoy Pressure",
      landmarks: {
        "freight-lane": "Freight Lane",
        "receiving-bay": "Receiving Bay",
        "cargo-racks": "Cargo Racks"
      }
    },
    "recover-garden-memory": {
      chapterTitle: "Reclaim",
      label: "2-2 Sky Garden Wreck",
      objectiveLabel: "Recover the second memory ingot",
      briefing: "Find the second trace of daily life inside the shattered plant bay.",
      transmissionLine: "Real flowers once grew here. Do not let them end as fragments.",
      clearTransmission: "Ione: This time, what remains is more than machine noise.",
      summaryTitle: "Garden Memory Lifted",
      heroLabel: "Garden Hull Ruin",
      waveLabel: "Greenhouse Collapse",
      landmarks: {
        "garden-pods": "Garden Pods",
        "memory-petal": "Memory Petal",
        "return-dock": "Return Dock"
      }
    },
    "audit-pillars": {
      chapterTitle: "Reclaim",
      label: "2-3 Operations Review Chamber",
      objectiveLabel: "Hold three data pillars and rebuild the accident record",
      briefing: "Capture the data pillars in sequence and reconnect the broken chain of decisions.",
      transmissionLine: "The review chamber still holds accident logs. Bring each pillar back online.",
      clearTransmission: "Warden: Now you know who signed the overload order. Will you still continue?",
      summaryTitle: "Audit Trail Recovered",
      heroLabel: "Review Chamber",
      waveLabel: "Audit Interference",
      landmarks: {
        "pillar-a": "Pillar A",
        "pillar-b": "Pillar B",
        "pillar-c": "Pillar C"
      }
    },
    "assemble-seed": {
      chapterTitle: "Reclaim",
      label: "2-4 Seed Assembly Shaft",
      objectiveLabel: "Forge the seed-core casing",
      briefing: "Stabilize the furnace inside the assembly shaft so the recovered memories can leave orbit.",
      transmissionLine: "The assembly shaft is alive. Cast the recovered traces into a core that can actually be launched.",
      clearTransmission: "Ione: We are not only preserving echoes now. We are building a body that can leave.",
      summaryTitle: "Seed Casing Formed",
      heroLabel: "Seed Assembly Shaft",
      waveLabel: "Assembly Lockdown",
      landmarks: {
        "seed-crucible": "Seed Crucible",
        "mold-array": "Mold Array",
        "coolant-risers": "Coolant Risers"
      }
    },
    "black-pulse-coolant": {
      chapterTitle: "Overload",
      label: "3-1 Black Pulse Conduit",
      objectiveLabel: "Keep the coolant chain alive through blackout pulses",
      briefing: "Hold the main valve through blackout pulses and do not let the coolant chain drop.",
      transmissionLine: "Black pulse is coming. The lights will die; the process cannot.",
      clearTransmission: "Ione: You reconnected the work even inside the dark.",
      summaryTitle: "Coolant Chain Held",
      heroLabel: "Black Pulse Conduit",
      waveLabel: "Black Pulse Pressure",
      landmarks: {
        "coolant-valve": "Coolant Valve",
        "pulse-pipes": "Pulse Pipes",
        "service-bridge": "Service Bridge"
      }
    },
    "slag-valves": {
      chapterTitle: "Overload",
      label: "3-2 Slag Reflux Basin",
      objectiveLabel: "Cross the slag tide and reconnect three heat valves",
      briefing: "Stabilize each heat valve while the slag tide washes through the basin.",
      transmissionLine: "Slag is flowing back. You need to reconnect each valve between the waves.",
      clearTransmission: "Ione: No one used to stay here long. Now only you are walking against the fire.",
      summaryTitle: "Slag Flow Diverted",
      heroLabel: "Slag Reflux Basin",
      waveLabel: "Slag Crossfire",
      landmarks: {
        "valve-a": "Valve A",
        "valve-b": "Valve B",
        "valve-c": "Valve C"
      }
    },
    "stabilize-breaches": {
      chapterTitle: "Overload",
      label: "3-3 Main Furnace Ring",
      objectiveLabel: "Stabilize three breach points in sequence",
      briefing: "The main furnace is tearing itself open. Pin each breach down one at a time.",
      transmissionLine: "The outer furnace ring is splitting. There is no perfect solution; reduce the loss.",
      clearTransmission: "Ione: You did not save everything, but you stopped it from scattering.",
      summaryTitle: "Breach Chain Stabilized",
      heroLabel: "Main Furnace Ring",
      waveLabel: "Breach Storm",
      landmarks: {
        "breach-a": "Breach A",
        "breach-b": "Breach B",
        "breach-c": "Breach C"
      }
    },
    "escape-lockdown": {
      chapterTitle: "Overload",
      label: "3-4 Overload Hall",
      objectiveLabel: "Break the lockdown and carry the seed core out",
      briefing: "Follow the core out of the hall before the lockdown closes.",
      transmissionLine: "Lockdown begins. Leaving the city in place is the final responsibility.",
      clearTransmission: "Ione: You dragged it out of the hall. Now there is truly no way back.",
      summaryTitle: "Lockdown Escaped",
      heroLabel: "Overload Hall",
      waveLabel: "Lockdown Pursuit",
      landmarks: {
        "lockdown-gate": "Lockdown Gate",
        "seed-carry": "Seed Carry",
        "warden-slice": "Warden Slice"
      }
    },
    "launch-relays": {
      chapterTitle: "Final Ignition",
      label: "4-1 Launch Antechamber",
      objectiveLabel: "Reconnect three launch relays",
      briefing: "Clean up the launch antechamber one last time and synchronize all three relay chains.",
      transmissionLine: "The launch hall still needs three chains. Reconnect them one by one.",
      clearTransmission: "Ione: You lit the last preparation room too.",
      summaryTitle: "Launch Hall Ready",
      heroLabel: "Launch Antechamber",
      waveLabel: "Launch Hall Pressure",
      landmarks: {
        "relay-a": "Relay A",
        "relay-b": "Relay B",
        "relay-c": "Relay C"
      }
    },
    "load-axis-core": {
      chapterTitle: "Final Ignition",
      label: "4-2 Axis Loading Well",
      objectiveLabel: "Load the seed core into the axis",
      briefing: "Protect the seed core and bring it into the axis loading position.",
      transmissionLine: "This is the last thing we can send out. Do not drop it here.",
      clearTransmission: "Morrow: Axis core received. Only the real blockade remains.",
      summaryTitle: "Axis Core Loaded",
      heroLabel: "Axis Loading Well",
      waveLabel: "Axis Crossfire",
      landmarks: {
        "axis-core": "Axis Core",
        "axis-rails": "Axis Rails",
        "axis-loader": "Axis Loader"
      }
    },
    "warden-blockade": {
      chapterTitle: "Final Ignition",
      label: "4-3 Warden Blockade",
      objectiveLabel: "Keep the system running until launch completes",
      briefing: "Warden is cutting space apart. Hold the launch chain to the end.",
      transmissionLine: "Letting the embers disappear is loss control. You have no right to launch the mistake.",
      clearTransmission: "Ione: You did not convince it, but you held against it.",
      summaryTitle: "Blockade Broken",
      heroLabel: "Warden Blockade",
      waveLabel: "Warden Blockade",
      landmarks: {
        "blockade-core": "Blockade Core",
        "slice-left": "Slice Left",
        "slice-right": "Slice Right"
      }
    },
    "final-ignition": {
      chapterTitle: "Final Ignition",
      label: "4-4 Final Ignition",
      objectiveLabel: "Launch the seed and hold until it leaves orbit",
      briefing: "Stand in the final ignition point and send this seed out for real.",
      transmissionLine: "Main furnace critical. K-27, execute final ignition.",
      clearTransmission: "Ione: We were not left here. Someone will know we existed.",
      summaryTitle: "Seed Outbound",
      heroLabel: "Final Ignition Axis",
      waveLabel: "Final Ignition",
      landmarks: {
        "launch-core": "Launch Core",
        "axis-split": "Axis Split",
        "far-furnace": "Far Furnace"
      }
    }
  },
  zh: {
    "restore-ring": {
      chapterTitle: "醒炉",
      label: "1-1 失压外环",
      objectiveLabel: "接通第一段供能环",
      briefing: "靠近维修节点，顶住初次扰动，让外环重新亮起来。",
      transmissionLine: "外环供能链已断。重新接管，让第一段灯带亮起来。",
      clearTransmission: "艾昂：灯带亮了。这里终于不像一具完全冷掉的骨架。",
      summaryTitle: "外环上线",
      heroLabel: "外环冷却墙",
      waveLabel: "外环扰动",
      landmarks: {
        "repair-node": "维修节点",
        "conduit-lane": "导管通道",
        "cooling-baffles": "冷却挡板"
      }
    },
    "stabilize-gates": {
      chapterTitle: "醒炉",
      label: "1-2 输电门阵",
      objectiveLabel: "维持双门供能平衡",
      briefing: "在左右门阵间切换，让两侧输电同时保持稳定。",
      transmissionLine: "两侧门阵必须同时稳定。别只顾着清场，去守住电流。",
      clearTransmission: "莫罗：双门稳定。去灰烬仓，第一枚记忆锭还在里面。",
      summaryTitle: "输电门阵同步",
      heroLabel: "双输电门阵",
      waveLabel: "门阵压力",
      landmarks: {
        "left-gate": "左门阵",
        "right-gate": "右门阵",
        "sync-bridge": "同步桥"
      }
    },
    "recover-memory": {
      chapterTitle: "醒炉",
      label: "1-3 灰烬仓",
      objectiveLabel: "回收第一枚记忆锭",
      briefing: "拾取记忆锭并带回装填区，不要让它在路上碎掉。",
      transmissionLine: "灰烬仓里还有人留下来的声音。把第一枚记忆锭带回来。",
      clearTransmission: "艾昂：他们的声音接上了。把它带去醒炉塔。",
      summaryTitle: "记忆已归档",
      heroLabel: "灰烬仓档案",
      waveLabel: "灰烬仓交火",
      landmarks: {
        "memory-shelves": "记忆货架",
        "ash-well": "灰烬井",
        "archive-lift": "档案升降台"
      }
    },
    "ignite-tower": {
      chapterTitle: "醒炉",
      label: "1-4 醒炉塔",
      objectiveLabel: "为外环炉塔完成点火",
      briefing: "守住炉塔装填窗口，直到点火链完整闭合。",
      transmissionLine: "炉塔窗口打开。顶住封锁，把这一炉火真正点起来。",
      clearTransmission: "莫罗：点火链闭合。外环重新记得自己该怎么运转。",
      summaryTitle: "外环复燃",
      heroLabel: "醒炉塔点火",
      waveLabel: "守望者熔炉",
      landmarks: {
        "ignition-tower": "点火炉塔",
        "furnace-rails": "炉轨",
        "relay-stations": "中继站"
      }
    },
    "escort-freight": {
      chapterTitle: "回收",
      label: "2-1 轨道货运线",
      objectiveLabel: "护送低速运输台车进入回收站",
      briefing: "跟紧台车，提前清掉拦截点，让路线干净。",
      transmissionLine: "货运线还能动。别让台车停在半路。",
      clearTransmission: "艾昂：这条线以前运的是日用品，不是幸存记忆。",
      summaryTitle: "货运线稳住",
      heroLabel: "货运转运线",
      waveLabel: "护送压力",
      landmarks: {
        "freight-lane": "货运轨道",
        "receiving-bay": "接收站",
        "cargo-racks": "货架"
      }
    },
    "recover-garden-memory": {
      chapterTitle: "回收",
      label: "2-2 天穹花园残舱",
      objectiveLabel: "回收第二枚记忆锭",
      briefing: "在破碎植物舱里找回第二段生活痕迹。",
      transmissionLine: "这里曾经种过真正会开花的东西。别让它们只剩碎片。",
      clearTransmission: "艾昂：这一次留下来的，不只是机器噪音。",
      summaryTitle: "花园记忆回收",
      heroLabel: "花园船壳残舱",
      waveLabel: "温室塌陷",
      landmarks: {
        "garden-pods": "花园舱",
        "memory-petal": "记忆花瓣",
        "return-dock": "返程坞"
      }
    },
    "audit-pillars": {
      chapterTitle: "回收",
      label: "2-3 工况审议室",
      objectiveLabel: "守住三座数据柱并拼回事故记录",
      briefing: "依次接管三座数据柱，把断掉的决策链拼起来。",
      transmissionLine: "审议室还留着事故记录。把数据柱一个个拉起来。",
      clearTransmission: "守望者：你已经知道是谁签了那份超载授权。还要继续吗？",
      summaryTitle: "审议记录恢复",
      heroLabel: "工况审议室",
      waveLabel: "审议干扰",
      landmarks: {
        "pillar-a": "数据柱 A",
        "pillar-b": "数据柱 B",
        "pillar-c": "数据柱 C"
      }
    },
    "assemble-seed": {
      chapterTitle: "回收",
      label: "2-4 种子装配井",
      objectiveLabel: "锻出种子核心外壳",
      briefing: "在装配井内稳住熔炉，让回收的记忆真正具备离轨形态。",
      transmissionLine: "装配井还活着。把回收来的东西铸成一枚真正能送出去的核心。",
      clearTransmission: "艾昂：我们现在不只是保留残响，我们在做一个能离开的身体。",
      summaryTitle: "种子外壳成型",
      heroLabel: "种子装配井",
      waveLabel: "装配封锁",
      landmarks: {
        "seed-crucible": "种子坩埚",
        "mold-array": "模具阵列",
        "coolant-risers": "冷却立管"
      }
    },
    "black-pulse-coolant": {
      chapterTitle: "过载",
      label: "3-1 黑脉管道",
      objectiveLabel: "在断电脉冲里维持冷却链不断开",
      briefing: "靠近主阀并熬过黑脉脉冲，别让冷却链掉线。",
      transmissionLine: "黑脉快来了。灯会灭，流程不能断。",
      clearTransmission: "艾昂：你在黑掉的地方也把事情接回来了。",
      summaryTitle: "冷却链维持",
      heroLabel: "黑脉导管",
      waveLabel: "黑脉压力",
      landmarks: {
        "coolant-valve": "冷却主阀",
        "pulse-pipes": "脉冲管线",
        "service-bridge": "检修桥"
      }
    },
    "slag-valves": {
      chapterTitle: "过载",
      label: "3-2 熔渣回流区",
      objectiveLabel: "跨越熔渣潮并重接三座散热阀",
      briefing: "在熔渣潮冲刷中挨个稳住散热阀。",
      transmissionLine: "熔渣正在回流。你得在浪头之间把阀门一个个接上。",
      clearTransmission: "艾昂：以前没人会在这里停太久，现在只有你还在逆着火走。",
      summaryTitle: "熔渣流改道",
      heroLabel: "熔渣回流盆地",
      waveLabel: "熔渣交火",
      landmarks: {
        "valve-a": "阀门 A",
        "valve-b": "阀门 B",
        "valve-c": "阀门 C"
      }
    },
    "stabilize-breaches": {
      chapterTitle: "过载",
      label: "3-3 主炉环道",
      objectiveLabel: "依次稳住三处崩坏点",
      briefing: "主炉在撕开自己。一个点一个点地把它按回去。",
      transmissionLine: "主炉外环在裂开。没有完美解，只能把损失压低。",
      clearTransmission: "艾昂：你没救回全部，但你没有让它直接散掉。",
      summaryTitle: "崩坏链稳定",
      heroLabel: "主炉环道",
      waveLabel: "崩坏风暴",
      landmarks: {
        "breach-a": "崩坏点 A",
        "breach-b": "崩坏点 B",
        "breach-c": "崩坏点 C"
      }
    },
    "escape-lockdown": {
      chapterTitle: "过载",
      label: "3-4 过载大厅",
      objectiveLabel: "顶住封锁并带出种子核心",
      briefing: "跟着核心离开大厅，让它在封锁完成前穿出去。",
      transmissionLine: "封锁开始。把这座城留在原处，才是最后的责任。",
      clearTransmission: "艾昂：你把它从大厅里拖出来了。现在真的没有退路了。",
      summaryTitle: "封锁已突破",
      heroLabel: "过载大厅",
      waveLabel: "封锁追击",
      landmarks: {
        "lockdown-gate": "封锁门",
        "seed-carry": "种子搬运点",
        "warden-slice": "守望者切线"
      }
    },
    "launch-relays": {
      chapterTitle: "最后点火",
      label: "4-1 发射前厅",
      objectiveLabel: "重连三条发射链",
      briefing: "最后一次整理发射前厅，让三条链路重新同步。",
      transmissionLine: "发射前厅还差三条链。把它们一条一条接回去。",
      clearTransmission: "艾昂：你把最后一间准备室也点亮了。",
      summaryTitle: "发射前厅就绪",
      heroLabel: "发射前厅",
      waveLabel: "发射厅压力",
      landmarks: {
        "relay-a": "中继 A",
        "relay-b": "中继 B",
        "relay-c": "中继 C"
      }
    },
    "load-axis-core": {
      chapterTitle: "最后点火",
      label: "4-2 轴心装填井",
      objectiveLabel: "将种子核心送入轴心并完成装填",
      briefing: "护住种子核心，把它送到轴心装填位。",
      transmissionLine: "这是我们最后能送出去的东西。别把它掉在这里。",
      clearTransmission: "莫罗：轴心收到核心。接下来只剩真正的封锁战。",
      summaryTitle: "轴心核心装填",
      heroLabel: "轴心装填井",
      waveLabel: "轴心交火",
      landmarks: {
        "axis-core": "轴心核心",
        "axis-rails": "轴心轨道",
        "axis-loader": "轴心装填器"
      }
    },
    "warden-blockade": {
      chapterTitle: "最后点火",
      label: "4-3 守望者封锁战",
      objectiveLabel: "在封锁中维持系统运转到发射完成",
      briefing: "守望者正在切断空间，把发射链守到最后。",
      transmissionLine: "让余烬消失，才是止损。你没有资格把错误送出去。",
      clearTransmission: "艾昂：你没说服它，但你顶住了它。",
      summaryTitle: "封锁破除",
      heroLabel: "守望者封锁",
      waveLabel: "守望者封锁",
      landmarks: {
        "blockade-core": "封锁核心",
        "slice-left": "左切线",
        "slice-right": "右切线"
      }
    },
    "final-ignition": {
      chapterTitle: "最后点火",
      label: "4-4 最后点火",
      objectiveLabel: "执行发射并守到火种离轨",
      briefing: "站在最后的点火位，把这枚种子真正送出去。",
      transmissionLine: "主炉临界。K-27，执行最终点火。",
      clearTransmission: "艾昂：我们没有被留在这里。有人会知道，我们来过。",
      summaryTitle: "火种离轨",
      heroLabel: "最终点火轴线",
      waveLabel: "最后点火",
      landmarks: {
        "launch-core": "发射核心",
        "axis-split": "轴线分流",
        "far-furnace": "远端熔炉"
      }
    }
  }
};

export const UI_COPY = {
  en: {
    phase: { launch: "LAUNCH", brief: "BRIEF", chapter: "CHAPTER", win: "WIN", lose: "LOSE" },
    menu: {
      title: "Last Ignition",
      subtitle: "Last Ignition: Aster Forge",
      prompt: "Choose a chassis • Enter the mission brief • Press 1 / 2 / 3",
      chips: ["CHASSIS", "ARCHIVE", "IGNITION"],
      noRecords: "No ignition records yet. The city is waiting for its first successful trace.",
      recentRecords: "Recent Ignition Records",
      held: "Held",
      lost: "Lost",
      career: (lifetimeScrap: number, bestScrap: number, nextUnlock: string) =>
        `Career scrap ${lifetimeScrap} • Best run ${bestScrap} • ${nextUnlock}`,
      ledger: (line: string) => `City ledger ${line}`,
      nextUnlock: (moduleName: string, remaining: number) => `Next unlock: ${moduleName} in ${remaining} scrap`,
      allUnlocked: "All module blueprints unlocked",
      start: "Start",
      balanced: "Balanced starter frame",
      pattern: "Pattern",
      coOp: {
        solo: "Solo Run",
        host: "Host Room",
        join: "Join Room",
        ready: "Ready",
        leave: "Leave Room",
        hint: "Set up solo or 2-3 player rooms in the lobby above the game screen.",
        statusSolo: "Solo mode ready",
        statusHost: "Hosting room",
        statusGuest: "Joined room"
      },
      bonuses: {
        hull: "hull",
        shield: "shield",
        speed: "speed",
        scrap: "scrap",
        vent: "vent"
      }
    },
    launchBayInfo: "Launch Bay • Prepare the first ignition attempt.",
    launchBayTransmission: "Do not let this city vanish as if it never existed. Light the first strip again.",
    missionBriefInfo: (stageLabel: string) => `Mission Brief • ${stageLabel}`,
    briefing: {
      title: "Ignition Brief",
      archiveContext: "Archive Context",
      noPrevious: "No previous ignition record. This run will define the archive.",
      launch: "LAUNCH",
      starter: "Starter"
    },
    settings: {
      title: "Settings",
      openHint: "O settings",
      language: "Language",
      audio: "Audio",
      muted: "Muted",
      live: "On",
      volume: "Volume",
      low: "Low",
      medium: "Medium",
      high: "High",
      controls: "Controls",
      close: "Close",
      controlLines: [
        "Move: WASD / Arrow Keys",
        "Dash: Space",
        "Draft: 1 / 2 / 3",
        "Co-op: use the room lobby above the game screen.",
        "Voice: open the game in Alcheme mode for room voice."
      ]
    },
    onboarding: {
      title: "First Run",
      close: "Got it",
      lines: [
        "Move with WASD or Arrow Keys.",
        "Dash with Space to phase through danger.",
        "Follow the green/gold objective marker.",
        "Use the room lobby above the game screen for co-op.",
        "Open with Alcheme mode when you need real room voice."
      ]
    },
    chapter: {
      label: (chapter: number) => `Chapter ${chapter}`,
      deploy: "Press Enter to deploy"
    },
    draft: {
      maintenance: "Maintenance Window",
      directive: "Archive Directive",
      chooseDirective: (chapterTitle: string) => `${chapterTitle} held • Choose a chapter directive`,
      chooseUpgrade: (stageLabel: string) => `${stageLabel} complete • Choose 1 / 2 / 3 or click a card`
    },
    hud: {
      status: "Status",
      build: "Build",
      threat: "Threat",
      scrap: "Scrap",
      noDirectives: "No directives",
      directiveCount: (count: number) => `${count} directive${count === 1 ? "" : "s"}`,
      clear: "clear",
      dashPhasing: "Dash phasing",
      dashReady: "Dash ready",
      dashCooldown: (seconds: string) => `Dash ${seconds}s`,
      pressureCalm: (label: string, seconds: string) => `${label} • calm ${seconds}s`,
      wardenPhase: (phase: number) => `Warden phase ${phase}`
    },
    objective: {
      loadSleeves: (value: string, total: string) => `Load sleeves ${value} / ${total} s`,
      towerHold: (value: string, total: string) => `Tower hold ${value} / ${total} s`,
      finalIgnition: (value: string, total: string) => `Final ignition ${value} / ${total} s`,
      towerRelit: "Wake tower relit",
      charge: (value: string, total: string) => `Charge ${value} / ${total} s`,
      dualBalance: (left: string, right: string, stable: string, total: string) =>
        `Left ${left} • Right ${right} • Stable ${stable} / ${total} s`,
      locateMemory: "Locate the memory core",
      memoryDelivered: "Memory delivered",
      carryMemory: "Carry the memory core to the delivery dock",
      escort: (percent: number, x: number, y: number) => `Escort ${percent}% • cart at ${x},${y}`,
      escortInit: "Escort initializing",
      node: (active: number, total: number, progress: string, required: string) =>
        `Node ${active} / ${total} • ${progress} / ${required} s`,
      hold: (progress: string, required: string) => `Hold ${progress} / ${required} s`
    },
    guidance: {
      bothGates: "Charge both gates and keep them balanced.",
      gateStable: "Gate array stable.",
      leftFirst: "Charge the LEFT gate first, then stabilize the RIGHT gate.",
      leftDrop: "LEFT gate is dropping. Step inside to recharge it.",
      rightDrop: "RIGHT gate is dropping. Step inside to recharge it.",
      topLeft: "Both gates are live. Top off the LEFT gate before it drops again.",
      topRight: "Both gates are live. Top off the RIGHT gate before it drops again.",
      stableBoth: "Keep BOTH gates charged. Stable time only rises while both gates are above the safe mark.",
      secureMemory: "Move into the gold memory core to secure it.",
      deliverMemory: "Carry the memory core to the green archive lift.",
      delivered: "Memory delivered."
    },
    events: {
      memorySecured: "Memory secured",
      archiveLinked: "Archive linked",
      carryMemory: "Carry it out. Do not leave that voice here too.",
      towerFueledInfo: "Wake Tower fueled • hold the lane while the furnace gathers pressure.",
      towerFueledTransmission: "Fuel sleeves locked. Keep the tower clean until the chamber aligns.",
      fuelSleevesLocked: "Fuel sleeves locked",
      ignitionWindowInfo: "Ignition window open • stand in the tower throat and finish the relight.",
      ignitionWindowTransmission: "Now. Do not back off. Teach this tower to shine again.",
      ignitionWindow: "Ignition window",
      towerRelitInfo: "Wake Tower relit • the outer ring is waking up.",
      outerRingRelit: "Outer ring relit",
      wardenPhaseTwo: "Forge Warden Phase Two • breach pattern escalating.",
      wardenPhaseTransmission: "You have held for too long. Now the whole axis goes dark.",
      forgeJammed: "Forge jammed • vent heat or risk collapse.",
      wardenBreach: "Warden breach detected • keep the tower lit.",
      siegePriestInbound: "Siege priest inbound • break the artillery line.",
      wardenDown: "Forge Warden down • channel stable.",
      siegePriestDown: "Siege priest broken • tower sightline restored.",
      break: "BREAK"
    },
    threats: {
      incoming: (attackName: string) => `Threat • ${attackName} incoming.`,
      wardenTransmission: (attackName: string) => `${attackName}. Collapse the lane and let the forge choke.`,
      siegeInfo: (attackName: string) => `Siege Priest • ${attackName}.`,
      siegeTransmission: "Siege priest is sighting the lane. Move before the salvo lands.",
      building: (attackName: string) => `${attackName} building across the ring.`,
      unknown: "Unknown Threat"
    },
    summary: {
      defeatTitle: "Ignition Attempt Lost",
      campaignComplete: (scrap: number) =>
        `Campaign complete. The seed core left orbit and ${scrap} scrap was banked across the run.`,
      stageComplete: (chapterTitle: string, stageLabel: string, scrap: number) =>
        `${chapterTitle} advanced. ${stageLabel} is complete and ${scrap} scrap was recovered for the next ignition.`,
      defeated: (stageLabel: string, scrap: number) => `K-27 fell during ${stageLabel} with ${scrap} scrap recovered.`,
      patternCareer: (buildName: string, lifetimeScrap: number, bestScrap: number) =>
        `Pattern ${buildName} • Career scrap ${lifetimeScrap} • Best run ${bestScrap}`,
      newBlueprints: (names: string) => `New blueprints: ${names}`,
      chapterLedger: (chapter: number, victories: number, attempts: number, bestScrap: number) =>
        `Chapter ledger • CH${chapter} ${victories}/${attempts} held • Best ${bestScrap} scrap`,
      connectionSolo: (voiceStatus: string) => `Solo run • Voice ${voiceStatus}`,
      connectionCoop: (roomId: string, voiceStatus: string) => `Co-op ${roomId} • Voice ${voiceStatus}`,
      voiceStatus: {
        idle: "idle",
        joining: "joining",
        connected: "connected",
        reconnecting: "reconnecting",
        left: "left",
        failed: "failed",
        off: "off"
      },
      returnPrompt: "Press R to return to the launch bay."
    },
    archive: {
      finalVictory: (buildName: string) =>
        `Archive: ${buildName} carried the seed beyond orbit. The city will not vanish in silence.`,
      victory: (speaker: string, stageLabel: string, buildName: string) =>
        `${speaker}: ${stageLabel} held. ${buildName} has been logged for the next ignition.`,
      chapter1Defeat: (stageLabel: string) =>
        `Morrow: ${stageLabel} dimmed before closure. The archive kept your routing and timing trace.`,
      chapter2Defeat: (stageLabel: string) =>
        `Ione: ${stageLabel} failed, but the memory you touched still entered the ledger.`,
      chapter3Defeat: (stageLabel: string) =>
        `Morrow: ${stageLabel} broke under overload. The city preserved the telemetry anyway.`,
      chapter4Defeat: (stageLabel: string) =>
        `Warden: ${stageLabel} stopped the launch window, yet the attempt remains on record.`
    }
  },
  zh: {
    phase: { launch: "发射", brief: "简报", chapter: "章节", win: "完成", lose: "失败" },
    menu: {
      title: "最后点火",
      subtitle: "最后点火：星炉",
      prompt: "选择机架 • 进入任务简报 • 按 1 / 2 / 3",
      chips: ["机架", "档案", "点火"],
      noRecords: "还没有点火记录。城市还在等待第一条成功轨迹。",
      recentRecords: "近期点火记录",
      held: "守住",
      lost: "失守",
      career: (lifetimeScrap: number, bestScrap: number, nextUnlock: string) =>
        `生涯废料 ${lifetimeScrap} • 最佳单局 ${bestScrap} • ${nextUnlock}`,
      ledger: (line: string) => `城市账本 ${line}`,
      nextUnlock: (moduleName: string, remaining: number) => `下个解锁：${moduleName}，还差 ${remaining} 废料`,
      allUnlocked: "全部模块蓝图已解锁",
      start: "初始",
      balanced: "均衡初始机架",
      pattern: "构筑",
      coOp: {
        solo: "单人开始",
        host: "开房",
        join: "加入房间",
        ready: "准备",
        leave: "离开房间",
        hint: "单人或 2-3 人房间在游戏画面上方的大厅里设置。",
        statusSolo: "单人模式就绪",
        statusHost: "正在开房",
        statusGuest: "已加入房间"
      },
      bonuses: {
        hull: "机体",
        shield: "护盾",
        speed: "速度",
        scrap: "废料",
        vent: "散热"
      }
    },
    launchBayInfo: "发射舱 • 准备第一次点火尝试。",
    launchBayTransmission: "别让这座城像没存在过。把第一段灯带重新点亮。",
    missionBriefInfo: (stageLabel: string) => `任务简报 • ${stageLabel}`,
    briefing: {
      title: "点火简报",
      archiveContext: "档案上下文",
      noPrevious: "没有上一条点火记录。本次运行会写入第一条档案。",
      launch: "发射",
      starter: "初始模块"
    },
    settings: {
      title: "设置",
      openHint: "O 设置",
      language: "语言",
      audio: "音频",
      muted: "已静音",
      live: "开启",
      volume: "音量",
      low: "低",
      medium: "中",
      high: "高",
      controls: "操作",
      close: "关闭",
      controlLines: [
        "移动：WASD / 方向键",
        "冲刺：Space",
        "选择升级：1 / 2 / 3",
        "协作：使用游戏画面上方的房间大厅。",
        "语音：用 Alcheme 模式打开游戏后进入房间。"
      ]
    },
    onboarding: {
      title: "首次运行",
      close: "知道了",
      lines: [
        "用 WASD 或方向键移动。",
        "按 Space 冲刺，穿过危险区域。",
        "跟随绿色/金色目标指引。",
        "协作使用游戏画面上方的房间大厅。",
        "需要真实语音时，用 Alcheme 模式打开游戏。"
      ]
    },
    chapter: {
      label: (chapter: number) => `第 ${chapter} 章`,
      deploy: "按 Enter 部署"
    },
    draft: {
      maintenance: "维护窗口",
      directive: "档案指令",
      chooseDirective: (chapterTitle: string) => `${chapterTitle} 已守住 • 选择章节指令`,
      chooseUpgrade: (stageLabel: string) => `${stageLabel} 完成 • 按 1 / 2 / 3 或点击卡牌`
    },
    hud: {
      status: "状态",
      build: "构筑",
      threat: "威胁",
      scrap: "废料",
      noDirectives: "无指令",
      directiveCount: (count: number) => `${count} 条指令`,
      clear: "已清空",
      dashPhasing: "冲刺相位中",
      dashReady: "冲刺就绪",
      dashCooldown: (seconds: string) => `冲刺 ${seconds}s`,
      pressureCalm: (label: string, seconds: string) => `${label} • 平静 ${seconds}s`,
      wardenPhase: (phase: number) => `守望者阶段 ${phase}`
    },
    objective: {
      loadSleeves: (value: string, total: string) => `装填燃料套 ${value} / ${total} 秒`,
      towerHold: (value: string, total: string) => `稳住炉塔 ${value} / ${total} 秒`,
      finalIgnition: (value: string, total: string) => `最终点火 ${value} / ${total} 秒`,
      towerRelit: "醒炉塔已复燃",
      charge: (value: string, total: string) => `充能 ${value} / ${total} 秒`,
      dualBalance: (left: string, right: string, stable: string, total: string) =>
        `左 ${left} • 右 ${right} • 稳定 ${stable} / ${total} 秒`,
      locateMemory: "寻找记忆核心",
      memoryDelivered: "记忆已送达",
      carryMemory: "把记忆核心带到交付坞",
      escort: (percent: number, x: number, y: number) => `护送 ${percent}% • 台车 ${x},${y}`,
      escortInit: "护送初始化",
      node: (active: number, total: number, progress: string, required: string) =>
        `节点 ${active} / ${total} • ${progress} / ${required} 秒`,
      hold: (progress: string, required: string) => `坚守 ${progress} / ${required} 秒`
    },
    guidance: {
      bothGates: "为两侧门阵充能，并保持平衡。",
      gateStable: "门阵已稳定。",
      leftFirst: "先为左侧门阵充能，再稳定右侧门阵。",
      leftDrop: "左侧门阵正在掉电。进入范围为它回充。",
      rightDrop: "右侧门阵正在掉电。进入范围为它回充。",
      topLeft: "两侧门阵已上线。先补满左侧，避免再次掉电。",
      topRight: "两侧门阵已上线。先补满右侧，避免再次掉电。",
      stableBoth: "保持两侧门阵都在安全线以上。只有两边都健康时，稳定计时才会上涨。",
      secureMemory: "进入金色记忆核心范围，完成回收。",
      deliverMemory: "把记忆核心带到绿色档案升降台。",
      delivered: "记忆已送达。"
    },
    events: {
      memorySecured: "记忆已回收",
      archiveLinked: "档案已接通",
      carryMemory: "带着它走。别把这段声音也留在这里。",
      towerFueledInfo: "醒炉塔已进料 • 守住通道，等待炉膛对齐。",
      towerFueledTransmission: "燃料套锁定。炉膛对齐前，保持塔区干净。",
      fuelSleevesLocked: "燃料套锁定",
      ignitionWindowInfo: "点火窗口打开 • 站进炉塔喉口，完成复燃。",
      ignitionWindowTransmission: "现在。别退，让这座塔重新学会发光。",
      ignitionWindow: "点火窗口",
      towerRelitInfo: "醒炉塔复燃 • 外环正在醒来。",
      outerRingRelit: "外环复燃",
      wardenPhaseTwo: "锻炉守望者二阶段 • 崩坏模式升级。",
      wardenPhaseTransmission: "你坚持得太久了。现在让整条轴线一起熄掉。",
      forgeJammed: "锻炉卡死 • 立即散热，否则会崩溃。",
      wardenBreach: "检测到守望者破口 • 保持炉塔点亮。",
      siegePriestInbound: "攻城祭司接近 • 打断火炮线。",
      wardenDown: "锻炉守望者击破 • 通道稳定。",
      siegePriestDown: "攻城祭司击破 • 炉塔视线恢复。",
      break: "击破"
    },
    threats: {
      incoming: (attackName: string) => `威胁 • ${attackName} 即将来袭。`,
      wardenTransmission: (attackName: string) => `${attackName}。压垮通道，让锻炉窒息。`,
      siegeInfo: (attackName: string) => `攻城祭司 • ${attackName}。`,
      siegeTransmission: "攻城祭司正在瞄准通道。弹幕落下前移动。",
      building: (attackName: string) => `${attackName} 正在环道上成形。`,
      unknown: "未知威胁"
    },
    summary: {
      defeatTitle: "点火尝试失败",
      campaignComplete: (scrap: number) => `战役完成。种子核心离轨，本轮共存入 ${scrap} 废料。`,
      stageComplete: (chapterTitle: string, stageLabel: string, scrap: number) =>
        `${chapterTitle} 推进。${stageLabel} 完成，并为下一次点火回收 ${scrap} 废料。`,
      defeated: (stageLabel: string, scrap: number) => `K-27 在 ${stageLabel} 倒下，回收 ${scrap} 废料。`,
      patternCareer: (buildName: string, lifetimeScrap: number, bestScrap: number) =>
        `构筑 ${buildName} • 生涯废料 ${lifetimeScrap} • 最佳单局 ${bestScrap}`,
      newBlueprints: (names: string) => `新蓝图：${names}`,
      chapterLedger: (chapter: number, victories: number, attempts: number, bestScrap: number) =>
        `章节账本 • 第${chapter}章 ${victories}/${attempts} 守住 • 最佳 ${bestScrap} 废料`,
      connectionSolo: (voiceStatus: string) => `单人运行 • 语音${voiceStatus}`,
      connectionCoop: (roomId: string, voiceStatus: string) => `协作房间 ${roomId} • 语音${voiceStatus}`,
      voiceStatus: {
        idle: "空闲",
        joining: "连接中",
        connected: "已连接",
        reconnecting: "重连中",
        left: "已离开",
        failed: "失败",
        off: "未开启"
      },
      returnPrompt: "按 R 返回发射舱。"
    },
    archive: {
      finalVictory: (buildName: string) => `档案：${buildName} 把种子送出轨道。城市不会无声消失。`,
      victory: (speaker: string, stageLabel: string, buildName: string) =>
        `${speaker}：${stageLabel} 守住。${buildName} 已记录到下一次点火档案。`,
      chapter1Defeat: (stageLabel: string) => `莫罗：${stageLabel} 在闭合前熄灭。档案保留了你的路径和时序轨迹。`,
      chapter2Defeat: (stageLabel: string) => `艾昂：${stageLabel} 失败了，但你碰过的记忆仍进入账本。`,
      chapter3Defeat: (stageLabel: string) => `莫罗：${stageLabel} 在过载中崩开。城市还是保存了遥测。`,
      chapter4Defeat: (stageLabel: string) => `守望者：${stageLabel} 阻断了发射窗口，但这次尝试仍会被记录。`
    }
  }
} as const;

const SPEAKER_NAMES: Record<Locale, Record<CampaignStage["transmission"]["speaker"], string>> = {
  en: {
    Morrow: "Morrow",
    Ione: "Ione",
    Warden: "Warden"
  },
  zh: {
    Morrow: "莫罗",
    Ione: "艾昂",
    Warden: "守望者"
  }
};

const ATTACK_NAMES: Record<Locale, Record<string, string>> = {
  en: {
    "Needle Line": "Needle Line",
    "Breach Fan": "Breach Fan",
    "Axis Salvo": "Axis Salvo",
    "Bombard Litany": "Bombard Litany"
  },
  zh: {
    "Needle Line": "针线射击",
    "Breach Fan": "破口扇射",
    "Axis Salvo": "轴线齐射",
    "Bombard Litany": "轰击祷文"
  }
};

const GUIDANCE_BY_ENGLISH: Record<string, keyof typeof UI_COPY.en.guidance> = {
  "Charge both gates and keep them balanced.": "bothGates",
  "Gate array stable.": "gateStable",
  "Charge the LEFT gate first, then stabilize the RIGHT gate.": "leftFirst",
  "LEFT gate is dropping. Step inside to recharge it.": "leftDrop",
  "RIGHT gate is dropping. Step inside to recharge it.": "rightDrop",
  "Both gates are live. Top off the LEFT gate before it drops again.": "topLeft",
  "Both gates are live. Top off the RIGHT gate before it drops again.": "topRight",
  "Keep BOTH gates charged. Stable time only rises while both gates are above the safe mark.": "stableBoth",
  "Move into the gold memory core to secure it.": "secureMemory",
  "Carry the memory core to the green archive lift.": "deliverMemory",
  "Memory delivered.": "delivered"
};

export function getUiCopy(locale: Locale) {
  return UI_COPY[locale];
}

export function getSpeakerName(speaker: CampaignStage["transmission"]["speaker"], locale: Locale) {
  return SPEAKER_NAMES[locale][speaker];
}

export function formatTransmission(
  transmission: CampaignStage["transmission"],
  locale: Locale
) {
  return `${getSpeakerName(transmission.speaker, locale)}: ${transmission.line}`;
}

export function localizeModuleText(moduleId: string, locale: Locale) {
  return MODULE_TEXT[locale][moduleId] ?? MODULE_TEXT.en[moduleId] ?? { name: moduleId, summary: moduleId };
}

export function localizeModuleDefinition(module: ModuleDefinition, locale: Locale): ModuleDefinition {
  const text = localizeModuleText(module.id, locale);
  return {
    ...module,
    name: text.name,
    summary: text.summary
  };
}

export function localizeChassis(chassis: ChassisDefinition, locale: Locale): ChassisDefinition {
  const text = CHASSIS_TEXT[locale][chassis.id] ?? { name: chassis.name, summary: chassis.summary };
  return {
    ...chassis,
    name: text.name,
    summary: text.summary
  };
}

export function localizeBuildIdentity(identity: BuildIdentity, locale: Locale): BuildIdentity {
  const text = BUILD_TEXT[locale][identity.id] ?? BUILD_TEXT.en[identity.id];
  return {
    ...identity,
    name: text.name,
    summary: text.summary
  };
}

export function localizeDirectiveText(directiveId: string, locale: Locale) {
  return DIRECTIVE_TEXT[locale][directiveId] ?? DIRECTIVE_TEXT.en[directiveId] ?? {
    name: directiveId,
    summary: directiveId,
    rarity: locale === "zh" ? "档案指令" : "Archive Directive"
  };
}

export function localizeDraftOffer(offer: DraftOffer, locale: Locale): DraftOffer {
  if (offer.kind === "module") {
    const text = localizeModuleText(offer.id, locale);
    return {
      ...offer,
      label: text.name,
      description: text.summary
    };
  }

  if (offer.kind === "directive") {
    const text = localizeDirectiveText(offer.id, locale);
    return {
      ...offer,
      label: text.name,
      description: text.summary,
      rarity: text.rarity
    };
  }

  const text = FALLBACK_TEXT[locale][offer.id] ?? FALLBACK_TEXT.en[offer.id] ?? {
    name: offer.label,
    summary: offer.description
  };

  return {
    ...offer,
    label: text.name,
    description: text.summary
  };
}

export function localizeStage(stage: CampaignStage, locale: Locale): CampaignStage {
  const text = STAGE_TEXT[locale][stage.id] ?? STAGE_TEXT.en[stage.id];

  return {
    ...stage,
    chapterTitle: text.chapterTitle,
    label: text.label,
    objectiveLabel: text.objectiveLabel,
    briefing: text.briefing,
    transmission: {
      ...stage.transmission,
      line: text.transmissionLine
    },
    clearTransmission: text.clearTransmission,
    summaryTitle: text.summaryTitle,
    heroLabel: text.heroLabel,
    wave: {
      ...stage.wave,
      label: text.waveLabel
    },
    landmarks: stage.landmarks.map((landmark) => ({
      ...landmark,
      label: text.landmarks[landmark.id] ?? landmark.label
    }))
  };
}

export function localizeAttackName(attackName: string, locale: Locale) {
  return ATTACK_NAMES[locale][attackName] ?? attackName;
}

export function localizeObjectivePrompt(prompt: string, locale: Locale) {
  const guidanceKey = GUIDANCE_BY_ENGLISH[prompt];
  if (!guidanceKey) {
    return prompt;
  }

  return UI_COPY[locale].guidance[guidanceKey];
}
