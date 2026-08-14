export interface CombatHudModel {
  buildName: string;
  dashLabel: string;
  directivesLabel?: string | null;
  objectiveLabel: string;
  objectivePrompt: string;
  pressureLabel: string;
  scrap: number;
  scrapLabel: string;
  stageLabel: string;
  statusLabel: string;
  statusTitle: string;
  threatLabel: string;
  threatTitle: string;
  buildTitle: string;
}

export function buildCombatHudLines(model: CombatHudModel) {
  const resourceLine = [
    model.dashLabel,
    `${model.scrapLabel} ${model.scrap}`,
    model.directivesLabel,
    model.pressureLabel
  ]
    .filter((entry): entry is string => Boolean(entry))
    .join(" • ");

  return [
    `${model.stageLabel} • ${model.objectiveLabel}`,
    `${model.statusTitle} ${model.statusLabel}`,
    `${model.buildTitle} ${model.buildName}`,
    `${model.threatTitle} ${model.threatLabel}`,
    resourceLine
  ];
}
