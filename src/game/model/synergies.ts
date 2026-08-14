import { SYNERGY_RULES } from "./content";
import type { ModuleDefinition, SynergyRule, SynergyTotal } from "./types";

function hasRuleTags(module: ModuleDefinition, rule: SynergyRule): boolean {
  return rule.requiredTags.some((tag) => module.tags.includes(tag));
}

function matchesRule(left: ModuleDefinition, right: ModuleDefinition, rule: SynergyRule): boolean {
  const [firstTag, secondTag] = rule.requiredTags;
  const leftHasFirst = left.tags.includes(firstTag);
  const rightHasSecond = right.tags.includes(secondTag);
  const leftHasSecond = left.tags.includes(secondTag);
  const rightHasFirst = right.tags.includes(firstTag);

  return (leftHasFirst && rightHasSecond) || (leftHasSecond && rightHasFirst);
}

function getDefinitionMap(definitions: ModuleDefinition[]) {
  return new Map(definitions.map((definition) => [definition.id, definition]));
}

export function getAdjacentIndices(slotIndex: number, slotCount: number): [number, number] {
  const left = (slotIndex - 1 + slotCount) % slotCount;
  const right = (slotIndex + 1) % slotCount;

  return [left, right];
}

export function resolveSynergyBonuses(
  layout: Array<string | null>,
  definitions: ModuleDefinition[]
) {
  const definitionMap = getDefinitionMap(definitions);
  const triggeredRules: Array<{
    id: string;
    slots: [number, number];
  }> = [];
  const total: SynergyTotal = {
    damageMultiplier: 1,
    chainShots: 0,
    burnChance: 0
  };

  for (let index = 0; index < layout.length; index += 1) {
    const nextIndex = (index + 1) % layout.length;
    const leftId = layout[index];
    const rightId = layout[nextIndex];

    if (!leftId || !rightId) {
      continue;
    }

    const left = definitionMap.get(leftId);
    const right = definitionMap.get(rightId);

    if (!left || !right) {
      continue;
    }

    for (const rule of SYNERGY_RULES) {
      if (!hasRuleTags(left, rule) || !hasRuleTags(right, rule)) {
        continue;
      }

      if (!matchesRule(left, right, rule)) {
        continue;
      }

      triggeredRules.push({
        id: rule.id,
        slots: [index, nextIndex]
      });
      total.damageMultiplier += rule.bonus.damageBonus ?? 0;
      total.chainShots += rule.bonus.chainShots ?? 0;
      total.burnChance += rule.bonus.burnChance ?? 0;
    }
  }

  return {
    triggeredRules,
    total
  };
}
