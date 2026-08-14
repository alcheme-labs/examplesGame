import { FALLBACK_DRAFT_OFFERS } from "./content";
import type { DraftModuleOffer, DraftOffer, ModuleDefinition } from "./types";

function toOffer(module: ModuleDefinition): DraftModuleOffer {
  return {
    id: module.id,
    kind: "module",
    label: module.name,
    description: module.summary,
    rarity: module.rarity
  };
}

export function buildUpgradeDraft({
  size,
  installedModuleIds,
  modulePool,
  rng
}: {
  size: number;
  installedModuleIds: string[];
  modulePool: ModuleDefinition[];
  rng: () => number;
}): DraftOffer[] {
  const installed = new Set(installedModuleIds);
  const available = modulePool.filter((module) => !installed.has(module.id));

  if (available.length < size) {
    return FALLBACK_DRAFT_OFFERS.slice(0, size);
  }

  const offers: DraftOffer[] = [];
  const pool = [...available];

  while (offers.length < size && pool.length > 0) {
    const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
    const [selected] = pool.splice(index, 1);

    if (!selected) {
      break;
    }

    offers.push(toOffer(selected));
  }

  return offers;
}
