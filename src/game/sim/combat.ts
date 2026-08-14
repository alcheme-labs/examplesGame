import { MODULE_DEFINITIONS } from "../model/content";
import type { DirectiveBonuses } from "../model/directives";
import { resolveSynergyBonuses } from "../model/synergies";
import { getSlotWorldPosition } from "./moduleSystem";

export const MODULE_COMBAT_STATS: Record<
  string,
  {
    damage: number;
    range: number;
    cooldown: number;
    projectileSpeed: number;
    heatGain: number;
    color: number;
    burstCount?: number;
    spreadAngle?: number;
    splashRadius?: number;
    splashDamageMultiplier?: number;
  }
> = {
  "pulse-cannon": {
    damage: 12,
    range: 240,
    cooldown: 0.42,
    projectileSpeed: 420,
    heatGain: 10,
    color: 0x8cffc8
  },
  "arc-battery": {
    damage: 8,
    range: 220,
    cooldown: 0.72,
    projectileSpeed: 360,
    heatGain: 12,
    color: 0x8fc7ff
  },
  "slag-saw": {
    damage: 14,
    range: 90,
    cooldown: 1.1,
    projectileSpeed: 0,
    heatGain: 16,
    color: 0xffa15d
  },
  "flare-lance": {
    damage: 20,
    range: 260,
    cooldown: 0.82,
    projectileSpeed: 520,
    heatGain: 18,
    color: 0xff6c6c
  },
  "bulwark-node": {
    damage: 10,
    range: 190,
    cooldown: 1.05,
    projectileSpeed: 300,
    heatGain: 8,
    color: 0x9de0ff
  },
  "ion-fan": {
    damage: 7,
    range: 225,
    cooldown: 0.66,
    projectileSpeed: 440,
    heatGain: 9,
    color: 0xb3f3ff,
    burstCount: 3,
    spreadAngle: 0.24
  },
  "shatter-pulse": {
    damage: 18,
    range: 260,
    cooldown: 0.92,
    projectileSpeed: 360,
    heatGain: 18,
    color: 0xffc36b,
    splashRadius: 72,
    splashDamageMultiplier: 0.55
  },
  "storm-array": {
    damage: 10,
    range: 275,
    cooldown: 0.96,
    projectileSpeed: 520,
    heatGain: 14,
    color: 0xc6f5ff,
    burstCount: 5,
    spreadAngle: 0.18
  },
  "ward-anchor": {
    damage: 9,
    range: 230,
    cooldown: 1.12,
    projectileSpeed: 320,
    heatGain: 7,
    color: 0xb7f3ff
  },
  "meltdown-injector": {
    damage: 18,
    range: 235,
    cooldown: 1.08,
    projectileSpeed: 410,
    heatGain: 22,
    color: 0xff8a80,
    burstCount: 2,
    spreadAngle: 0.16,
    splashRadius: 84,
    splashDamageMultiplier: 0.5
  }
};

export interface EnemyState {
  id: string;
  x: number;
  y: number;
  hp: number;
  radius: number;
}

export function selectNearestTarget(
  origin: { x: number; y: number },
  enemies: EnemyState[],
  range: number
) {
  let bestTarget: EnemyState | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const enemy of enemies) {
    const distance = Math.hypot(enemy.x - origin.x, enemy.y - origin.y);

    if (distance > range || distance >= bestDistance) {
      continue;
    }

    bestDistance = distance;
    bestTarget = enemy;
  }

  return bestTarget;
}

export function createFireEvent({
  moduleId,
  layout,
  slotIndex,
  player,
  enemies,
  heatLevel = 0,
  directiveBonuses
}: {
  moduleId: string;
  layout: Array<string | null>;
  slotIndex: number;
  player: { x: number; y: number };
  enemies: EnemyState[];
  heatLevel?: number;
  directiveBonuses?: DirectiveBonuses;
}) {
  const moduleStats = MODULE_COMBAT_STATS[moduleId];

  if (!moduleStats) {
    return null;
  }

  const origin = getSlotWorldPosition(player, {
    slotIndex,
    slotCount: layout.length,
    radius: 96,
    rotation: 0
  });
  const target = selectNearestTarget(origin, enemies, moduleStats.range);

  if (!target) {
    return null;
  }

  const synergy = resolveSynergyBonuses(layout, MODULE_DEFINITIONS);
  const flareBoost = moduleId === "flare-lance" && heatLevel >= 60 ? 1.4 : 1;
  const flareBurnBonus = moduleId === "flare-lance" && heatLevel >= 60 ? 0.25 : 0;
  const meltdownBoost = moduleId === "meltdown-injector" && heatLevel >= 72 ? 1.5 : 1;
  const meltdownBurnBonus = moduleId === "meltdown-injector" && heatLevel >= 72 ? 0.35 : 0;
  const meltdownBurstBonus = moduleId === "meltdown-injector" && heatLevel >= 72 ? 2 : 0;
  const electricDirectiveMultiplier =
    directiveBonuses && MODULE_DEFINITIONS.find((definition) => definition.id === moduleId)?.tags.includes("electric")
      ? directiveBonuses.electricDamageMultiplier
      : 1;
  const heatDirectiveMultiplier =
    directiveBonuses && MODULE_DEFINITIONS.find((definition) => definition.id === moduleId)?.tags.includes("heat")
      ? directiveBonuses.heatDamageMultiplier
      : 1;
  const directiveChainShots =
    directiveBonuses && MODULE_DEFINITIONS.find((definition) => definition.id === moduleId)?.tags.includes("electric")
      ? directiveBonuses.electricChainShotsBonus
      : 0;

  return {
    moduleId,
    origin,
    targetId: target.id,
    damage:
      moduleStats.damage *
      synergy.total.damageMultiplier *
      flareBoost *
      meltdownBoost *
      electricDirectiveMultiplier *
      heatDirectiveMultiplier,
    chainShots: synergy.total.chainShots + directiveChainShots,
    burnChance: synergy.total.burnChance + flareBurnBonus + meltdownBurnBonus,
    burstCount: (moduleStats.burstCount ?? 1) + meltdownBurstBonus,
    spreadAngle: moduleStats.spreadAngle ?? 0,
    splashRadius: moduleStats.splashRadius ?? 0,
    splashDamageMultiplier: moduleStats.splashDamageMultiplier ?? 0
  };
}
