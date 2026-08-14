import { MODULE_DEFINITIONS } from "../model/content";
import { getAdjacentIndices } from "../model/synergies";

const DEF_MAP = new Map(MODULE_DEFINITIONS.map((definition) => [definition.id, definition]));

export function computeLoadoutBonuses(layout: Array<string | null>) {
  let shieldMaxBonus = 0;
  let shieldRegenPerSecond = 0;
  let scrapMagnetRadius = 0;
  let scrapBonusMultiplier = 1;
  let heatDissipationMultiplier = 1;
  let jamDurationMultiplier = 1;
  let objectiveChargeMultiplier = 1;

  for (let index = 0; index < layout.length; index += 1) {
    const moduleId = layout[index];

    if (!moduleId) {
      continue;
    }

    if (moduleId === "field-plating") {
      shieldMaxBonus += 30;
    }

    if (moduleId === "magnet-spike") {
      scrapMagnetRadius += 120;
      scrapBonusMultiplier += 0.15;
    }

    if (moduleId === "coolant-loop") {
      heatDissipationMultiplier += 0.35;
      jamDurationMultiplier = Math.max(0.4, jamDurationMultiplier - 0.2);
    }

    if (moduleId === "ward-anchor") {
      shieldMaxBonus += 15;
      shieldRegenPerSecond += 4;
      objectiveChargeMultiplier += 0.25;
    }

    if (moduleId !== "bulwark-node") {
      continue;
    }

    const [leftIndex, rightIndex] = getAdjacentIndices(index, layout.length);
    const neighbors = [layout[leftIndex], layout[rightIndex]]
      .filter((entry): entry is string => Boolean(entry))
      .map((entry) => DEF_MAP.get(entry));

    if (neighbors.some((neighbor) => neighbor?.tags.includes("electric"))) {
      shieldRegenPerSecond += 10;
    }
  }

  return {
    shieldMaxBonus,
    shieldRegenPerSecond,
    scrapMagnetRadius,
    scrapBonusMultiplier,
    heatDissipationMultiplier,
    jamDurationMultiplier,
    objectiveChargeMultiplier
  };
}
