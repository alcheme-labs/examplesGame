import { MODULE_DEFINITIONS } from "./content";

export interface BuildIdentity {
  id: "conductive-cascade" | "overheat-break" | "bulwark-escort" | "salvage-hybrid";
  name: string;
  summary: string;
}

const MODULE_TAGS = new Map(MODULE_DEFINITIONS.map((definition) => [definition.id, definition.tags]));

export function getBuildIdentity(loadout: Array<string | null>): BuildIdentity {
  let projectile = 0;
  let electric = 0;
  let heat = 0;
  let defense = 0;
  let utility = 0;

  for (const moduleId of loadout) {
    if (!moduleId) {
      continue;
    }

    const tags = MODULE_TAGS.get(moduleId) ?? [];
    if (tags.includes("projectile")) projectile += 1;
    if (tags.includes("electric")) electric += 1;
    if (tags.includes("heat")) heat += 1;
    if (tags.includes("defense")) defense += 1;
    if (tags.includes("utility")) utility += 1;
  }

  if (heat >= 2) {
    return {
      id: "overheat-break",
      name: "Overheat Break",
      summary: "Heat-forward forge pattern that trades stability for burst windows."
    };
  }

  if (defense >= 2 || defense + utility >= 3) {
    return {
      id: "bulwark-escort",
      name: "Bulwark Escort",
      summary: "Shielded escort frame built to hold lanes, recover scrap, and survive pressure."
    };
  }

  if (projectile >= 2 && electric >= 1) {
    return {
      id: "conductive-cascade",
      name: "Conductive Cascade",
      summary: "Linked emitters flood the arena with chained conductive fire."
    };
  }

  return {
    id: "salvage-hybrid",
    name: "Salvage Hybrid",
    summary: "Mixed forge pattern still assembling its final combat identity."
  };
}
