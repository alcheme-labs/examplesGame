import type { DraftDirectiveOffer } from "./types";

export interface DirectiveDefinition {
  id: string;
  name: string;
  summary: string;
  rarityLabel: string;
}

export interface DirectiveBonuses {
  electricChainShotsBonus: number;
  electricDamageMultiplier: number;
  heatDamageMultiplier: number;
  shieldMaxBonus: number;
  objectiveChargeMultiplier: number;
  scrapBonusMultiplier: number;
  magnetRadiusBonus: number;
  cooldownMultiplier: number;
}

export const DIRECTIVE_DEFINITIONS: DirectiveDefinition[] = [
  {
    id: "conductor-oath",
    name: "Conductor Oath",
    summary: "Electric weapons arc farther and hit harder through crowded lanes.",
    rarityLabel: "Archive Directive"
  },
  {
    id: "furnace-vow",
    name: "Furnace Vow",
    summary: "Heat weapons become deadlier once the forge starts glowing.",
    rarityLabel: "Archive Directive"
  },
  {
    id: "ward-mandate",
    name: "Ward Mandate",
    summary: "Objective work accelerates under a heavier shield envelope.",
    rarityLabel: "Archive Directive"
  },
  {
    id: "salvage-doctrine",
    name: "Salvage Doctrine",
    summary: "Recovered scrap curves harder into the ring and pays out more.",
    rarityLabel: "Archive Directive"
  },
  {
    id: "ignition-rhythm",
    name: "Ignition Rhythm",
    summary: "Module cadence tightens so your build hits its power spikes sooner.",
    rarityLabel: "Archive Directive"
  }
];

const DIRECTIVE_MAP = new Map(DIRECTIVE_DEFINITIONS.map((directive) => [directive.id, directive]));

export function buildDirectiveDraft({
  acquiredDirectiveIds,
  size,
  rng
}: {
  acquiredDirectiveIds: string[];
  size: number;
  rng: () => number;
}): DraftDirectiveOffer[] {
  const acquired = new Set(acquiredDirectiveIds);
  const pool = DIRECTIVE_DEFINITIONS.filter((directive) => !acquired.has(directive.id));
  const offers: DraftDirectiveOffer[] = [];
  const remaining = [...pool];

  while (offers.length < size && remaining.length > 0) {
    const index = Math.min(remaining.length - 1, Math.floor(rng() * remaining.length));
    const [selected] = remaining.splice(index, 1);

    if (!selected) {
      break;
    }

    offers.push({
      id: selected.id,
      kind: "directive",
      label: selected.name,
      description: selected.summary,
      rarity: selected.rarityLabel
    });
  }

  return offers;
}

export function computeDirectiveBonuses(directiveIds: string[]): DirectiveBonuses {
  const bonuses: DirectiveBonuses = {
    electricChainShotsBonus: 0,
    electricDamageMultiplier: 1,
    heatDamageMultiplier: 1,
    shieldMaxBonus: 0,
    objectiveChargeMultiplier: 1,
    scrapBonusMultiplier: 1,
    magnetRadiusBonus: 0,
    cooldownMultiplier: 1
  };

  for (const directiveId of directiveIds) {
    if (!DIRECTIVE_MAP.has(directiveId)) {
      continue;
    }

    if (directiveId === "conductor-oath") {
      bonuses.electricChainShotsBonus += 1;
      bonuses.electricDamageMultiplier += 0.16;
    } else if (directiveId === "furnace-vow") {
      bonuses.heatDamageMultiplier += 0.22;
    } else if (directiveId === "ward-mandate") {
      bonuses.shieldMaxBonus += 24;
      bonuses.objectiveChargeMultiplier += 0.2;
    } else if (directiveId === "salvage-doctrine") {
      bonuses.scrapBonusMultiplier += 0.22;
      bonuses.magnetRadiusBonus += 90;
    } else if (directiveId === "ignition-rhythm") {
      bonuses.cooldownMultiplier *= 0.86;
    }
  }

  return bonuses;
}
