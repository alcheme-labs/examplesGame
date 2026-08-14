export type ModuleTag =
  | "projectile"
  | "electric"
  | "heat"
  | "melee"
  | "defense"
  | "utility";

export interface ModuleDefinition {
  id: string;
  name: string;
  summary: string;
  rarity: "common" | "uncommon" | "rare";
  tags: ModuleTag[];
}

export interface DraftFallbackOffer {
  id: string;
  kind: "fallback";
  label: string;
  description: string;
}

export interface DraftModuleOffer {
  id: string;
  kind: "module";
  label: string;
  description: string;
  rarity: ModuleDefinition["rarity"];
}

export interface DraftDirectiveOffer {
  id: string;
  kind: "directive";
  label: string;
  description: string;
  rarity: string;
}

export type DraftOffer = DraftFallbackOffer | DraftModuleOffer | DraftDirectiveOffer;

export interface SynergyRule {
  id: string;
  requiredTags: [ModuleTag, ModuleTag];
  bonus: {
    damageBonus?: number;
    chainShots?: number;
    burnChance?: number;
  };
}

export interface SynergyTotal {
  damageMultiplier: number;
  chainShots: number;
  burnChance: number;
}
