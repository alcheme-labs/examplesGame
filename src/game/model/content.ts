import type { DraftFallbackOffer, ModuleDefinition, SynergyRule } from "./types";

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    id: "pulse-cannon",
    name: "Pulse Cannon",
    summary: "Reliable kinetic fire that loves conductive neighbors.",
    rarity: "common",
    tags: ["projectile"]
  },
  {
    id: "arc-battery",
    name: "Arc Battery",
    summary: "Conductive capacitor that chains hits and boosts linked emitters.",
    rarity: "common",
    tags: ["electric", "projectile", "utility"]
  },
  {
    id: "slag-saw",
    name: "Slag Saw",
    summary: "Close-range cutter that throws burning shrapnel when tempered.",
    rarity: "common",
    tags: ["heat", "melee"]
  },
  {
    id: "field-plating",
    name: "Field Plating",
    summary: "Stabilized armor plating for hull-heavy builds.",
    rarity: "common",
    tags: ["defense"]
  },
  {
    id: "magnet-spike",
    name: "Magnet Spike",
    summary: "Utility harvester that drags scrap inward.",
    rarity: "uncommon",
    tags: ["utility"]
  },
  {
    id: "flare-lance",
    name: "Flare Lance",
    summary: "Heat-tipped projectile module that rewards aggressive builds.",
    rarity: "uncommon",
    tags: ["projectile", "heat"]
  },
  {
    id: "bulwark-node",
    name: "Bulwark Node",
    summary: "Shield relay that strengthens defensive arcs.",
    rarity: "rare",
    tags: ["defense", "electric"]
  },
  {
    id: "ion-fan",
    name: "Ion Fan",
    summary: "Tri-bolt emitter that floods lanes with conductive fire.",
    rarity: "uncommon",
    tags: ["electric", "projectile"]
  },
  {
    id: "coolant-loop",
    name: "Coolant Loop",
    summary: "Passive heat sink that vents faster and shortens jams.",
    rarity: "uncommon",
    tags: ["defense", "utility"]
  },
  {
    id: "shatter-pulse",
    name: "Shatter Pulse",
    summary: "Heavy pulse shell that detonates into a hot scrap burst.",
    rarity: "rare",
    tags: ["projectile", "heat"]
  },
  {
    id: "storm-array",
    name: "Storm Array",
    summary: "Rare multi-lane conductor that turns linked emitters into a screen-wide storm.",
    rarity: "rare",
    tags: ["electric", "projectile"]
  },
  {
    id: "ward-anchor",
    name: "Ward Anchor",
    summary: "Objective bastion that thickens shields and accelerates stabilization work.",
    rarity: "rare",
    tags: ["defense", "utility"]
  },
  {
    id: "meltdown-injector",
    name: "Meltdown Injector",
    summary: "Rupture-core injector that becomes terrifying once the forge runs hot.",
    rarity: "rare",
    tags: ["heat", "utility"]
  }
];

export const SYNERGY_RULES: SynergyRule[] = [
  {
    id: "arc-link",
    requiredTags: ["projectile", "electric"],
    bonus: {
      damageBonus: 0.1,
      chainShots: 1
    }
  },
  {
    id: "temper-link",
    requiredTags: ["projectile", "heat"],
    bonus: {
      damageBonus: 0.2,
      burnChance: 0.2
    }
  }
];

export const FALLBACK_DRAFT_OFFERS: DraftFallbackOffer[] = [
  {
    id: "salvage-cache",
    kind: "fallback",
    label: "Salvage Cache",
    description: "Gain a burst of scrap and forge charge."
  },
  {
    id: "emergency-repair",
    kind: "fallback",
    label: "Emergency Repair",
    description: "Restore a chunk of hull integrity."
  },
  {
    id: "coolant-flush",
    kind: "fallback",
    label: "Coolant Flush",
    description: "Drop heat and gain a short overclock window."
  }
];
