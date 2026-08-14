export interface ChassisDefinition {
  id: string;
  name: string;
  summary: string;
  starterModules: string[];
  bonuses: {
    hullBonus: number;
    shieldBonus: number;
    speedMultiplier: number;
    scrapGainMultiplier: number;
    coolRateMultiplier: number;
  };
}

export const CHASSIS_DEFINITIONS: ChassisDefinition[] = [
  {
    id: "striker-frame",
    name: "Striker Frame",
    summary: "Fast opener with conductive spread fire and strong early lane clear.",
    starterModules: ["pulse-cannon", "ion-fan"],
    bonuses: {
      hullBonus: 0,
      shieldBonus: 0,
      speedMultiplier: 1.12,
      scrapGainMultiplier: 1,
      coolRateMultiplier: 1
    }
  },
  {
    id: "bulwark-frame",
    name: "Bulwark Frame",
    summary: "Slower heavy shell that starts armored and stabilizes rough runs.",
    starterModules: ["pulse-cannon", "field-plating"],
    bonuses: {
      hullBonus: 20,
      shieldBonus: 18,
      speedMultiplier: 0.94,
      scrapGainMultiplier: 1,
      coolRateMultiplier: 1
    }
  },
  {
    id: "reclaimer-frame",
    name: "Reclaimer Frame",
    summary: "Combo economy frame that cashes out harder and vents heat faster.",
    starterModules: ["arc-battery", "slag-saw"],
    bonuses: {
      hullBonus: 0,
      shieldBonus: 0,
      speedMultiplier: 1.02,
      scrapGainMultiplier: 1.22,
      coolRateMultiplier: 1.15
    }
  }
];

const CHASSIS_MAP = new Map(CHASSIS_DEFINITIONS.map((definition) => [definition.id, definition]));

export function getChassisDefinition(chassisId: string) {
  return CHASSIS_MAP.get(chassisId) ?? CHASSIS_DEFINITIONS[0];
}
