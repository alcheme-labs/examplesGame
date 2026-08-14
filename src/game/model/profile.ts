import type { DiscoveredStageKnowledge } from "./stageKnowledge";

export interface AttemptArchiveEntry {
  result: "victory" | "defeat";
  chapter: number;
  stageId: string;
  stageLabel: string;
  scrapEarned: number;
  buildName: string;
  archiveLine: string;
}

export interface ChapterLedgerEntry {
  attempts: number;
  victories: number;
  bestScrap: number;
  latestStageId: string;
  latestStageLabel: string;
  latestBuildName: string;
  latestArchiveLine: string;
}

export interface ForgeProfile {
  lifetimeScrap: number;
  bestScrap: number;
  selectedChassisId: string;
  attemptLog: AttemptArchiveEntry[];
  chapterLedger: Record<number, ChapterLedgerEntry>;
  discoveredStageKnowledge: Record<string, DiscoveredStageKnowledge>;
}

const BASE_UNLOCKED_MODULE_IDS = [
  "pulse-cannon",
  "arc-battery",
  "slag-saw",
  "field-plating",
  "ion-fan"
];

const MODULE_UNLOCK_THRESHOLDS = [
  { moduleId: "magnet-spike", threshold: 60 },
  { moduleId: "coolant-loop", threshold: 100 },
  { moduleId: "flare-lance", threshold: 150 },
  { moduleId: "bulwark-node", threshold: 210 },
  { moduleId: "shatter-pulse", threshold: 280 },
  { moduleId: "storm-array", threshold: 340 },
  { moduleId: "ward-anchor", threshold: 420 },
  { moduleId: "meltdown-injector", threshold: 500 }
];

function createEmptyChapterLedgerEntry(): ChapterLedgerEntry {
  return {
    attempts: 0,
    victories: 0,
    bestScrap: 0,
    latestStageId: "",
    latestStageLabel: "",
    latestBuildName: "",
    latestArchiveLine: ""
  };
}

function createChapterLedger() {
  return {
    1: createEmptyChapterLedgerEntry(),
    2: createEmptyChapterLedgerEntry(),
    3: createEmptyChapterLedgerEntry(),
    4: createEmptyChapterLedgerEntry()
  } satisfies Record<number, ChapterLedgerEntry>;
}

export function createInitialProfile(): ForgeProfile {
  return {
    lifetimeScrap: 0,
    bestScrap: 0,
    selectedChassisId: "striker-frame",
    attemptLog: [],
    chapterLedger: createChapterLedger(),
    discoveredStageKnowledge: {}
  };
}

export function sanitizeProfile(value: unknown): ForgeProfile {
  if (!value || typeof value !== "object") {
    return createInitialProfile();
  }

  const record = value as Partial<ForgeProfile>;

  return {
    lifetimeScrap: Math.max(0, Math.round(record.lifetimeScrap ?? 0)),
    bestScrap: Math.max(0, Math.round(record.bestScrap ?? 0)),
    selectedChassisId: typeof record.selectedChassisId === "string" ? record.selectedChassisId : "striker-frame",
    attemptLog: Array.isArray(record.attemptLog)
      ? (record.attemptLog as unknown[])
          .filter((entry): entry is Partial<AttemptArchiveEntry> => Boolean(entry) && typeof entry === "object")
          .map((entry): AttemptArchiveEntry => ({
            result: entry.result === "victory" ? "victory" : "defeat",
            chapter: Math.max(1, Math.round(entry.chapter ?? 1)),
            stageId: typeof entry.stageId === "string" ? entry.stageId : "unknown-stage",
            stageLabel: typeof entry.stageLabel === "string" ? entry.stageLabel : "Unknown Stage",
            scrapEarned: Math.max(0, Math.round(entry.scrapEarned ?? 0)),
            buildName: typeof entry.buildName === "string" ? entry.buildName : "Salvage Hybrid",
            archiveLine:
              typeof entry.archiveLine === "string"
                ? entry.archiveLine
                : "The archive retained only a partial trace of this ignition attempt."
          }))
          .slice(0, 6)
      : [],
    chapterLedger: sanitizeChapterLedger(record.chapterLedger),
    discoveredStageKnowledge: sanitizeDiscoveredStageKnowledge(record.discoveredStageKnowledge)
  };
}

function sanitizeDiscoveredStageKnowledge(value: unknown): Record<string, DiscoveredStageKnowledge> {
  if (!value || typeof value !== "object") {
    return {};
  }

  const entries: Array<[string, DiscoveredStageKnowledge]> = [];
  for (const [key, rawValue] of Object.entries(value as Record<string, Partial<DiscoveredStageKnowledge>>)) {
    if (!rawValue || typeof rawValue !== "object" || rawValue.stageId !== key) {
      continue;
    }
    if (!/^[a-z0-9_-]+$/i.test(rawValue.stageId)) {
      continue;
    }
    if (
      typeof rawValue.title !== "string" ||
      rawValue.title.trim().length === 0 ||
      typeof rawValue.discovery !== "string" ||
      rawValue.discovery.trim().length === 0 ||
      typeof rawValue.summary !== "string" ||
      rawValue.summary.trim().length === 0
    ) {
      continue;
    }

    entries.push([
      key,
      {
        stageId: rawValue.stageId,
        title: rawValue.title.trim(),
        discovery: rawValue.discovery.trim(),
        summary: rawValue.summary.trim(),
        verifiedCount: Math.max(1, Math.round(rawValue.verifiedCount ?? 1))
      }
    ]);
  }

  return Object.fromEntries(entries);
}

function sanitizeChapterLedger(value: unknown): Record<number, ChapterLedgerEntry> {
  const ledger = createChapterLedger();

  if (!value || typeof value !== "object") {
    return ledger;
  }

  for (const chapter of [1, 2, 3, 4] as const) {
    const raw = (value as Record<number, Partial<ChapterLedgerEntry>>)[chapter];

    if (!raw || typeof raw !== "object") {
      continue;
    }

    ledger[chapter] = {
      attempts: Math.max(0, Math.round(raw.attempts ?? 0)),
      victories: Math.max(0, Math.round(raw.victories ?? 0)),
      bestScrap: Math.max(0, Math.round(raw.bestScrap ?? 0)),
      latestStageId: typeof raw.latestStageId === "string" ? raw.latestStageId : "",
      latestStageLabel: typeof raw.latestStageLabel === "string" ? raw.latestStageLabel : "",
      latestBuildName: typeof raw.latestBuildName === "string" ? raw.latestBuildName : "",
      latestArchiveLine: typeof raw.latestArchiveLine === "string" ? raw.latestArchiveLine : ""
    };
  }

  return ledger;
}

export function getUnlockedModuleIds(profile: ForgeProfile) {
  const unlocked = [...BASE_UNLOCKED_MODULE_IDS];

  for (const unlock of MODULE_UNLOCK_THRESHOLDS) {
    if (profile.lifetimeScrap >= unlock.threshold) {
      unlocked.push(unlock.moduleId);
    }
  }

  return unlocked;
}

export function getNextUnlock(profile: ForgeProfile) {
  const next = MODULE_UNLOCK_THRESHOLDS.find((unlock) => profile.lifetimeScrap < unlock.threshold);

  if (!next) {
    return null;
  }

  return {
    moduleId: next.moduleId,
    threshold: next.threshold,
    remaining: next.threshold - profile.lifetimeScrap
  };
}

export function recordRun(
  profile: ForgeProfile,
  scrapEarned: number,
  attempt?: Omit<AttemptArchiveEntry, "scrapEarned">
) {
  const clampedScrap = Math.max(0, Math.round(scrapEarned));
  const beforeUnlocked = new Set(getUnlockedModuleIds(profile));
  const nextAttemptLog = attempt
    ? [
        {
          ...attempt,
          scrapEarned: clampedScrap
        },
        ...profile.attemptLog
      ].slice(0, 6)
    : profile.attemptLog;
  const chapterLedger = { ...profile.chapterLedger };

  if (attempt) {
    const previous = chapterLedger[attempt.chapter] ?? createEmptyChapterLedgerEntry();
    chapterLedger[attempt.chapter] = {
      attempts: previous.attempts + 1,
      victories: previous.victories + (attempt.result === "victory" ? 1 : 0),
      bestScrap: Math.max(previous.bestScrap, clampedScrap),
      latestStageId: attempt.stageId,
      latestStageLabel: attempt.stageLabel,
      latestBuildName: attempt.buildName,
      latestArchiveLine: attempt.archiveLine
    };
  }

  const nextProfile: ForgeProfile = {
    ...profile,
    lifetimeScrap: profile.lifetimeScrap + clampedScrap,
    bestScrap: Math.max(profile.bestScrap, clampedScrap),
    attemptLog: nextAttemptLog,
    chapterLedger
  };
  const unlockedModuleIds = getUnlockedModuleIds(nextProfile).filter((moduleId) => !beforeUnlocked.has(moduleId));

  return {
    profile: nextProfile,
    newlyUnlockedModuleIds: unlockedModuleIds
  };
}
