export interface BackdropBand {
  y: number;
  height: number;
  alpha: number;
  color: number;
}

export interface StageLandmark {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: "tower" | "gate" | "shelves" | "catwalk" | "reactor" | "dock";
}

export interface StagePresentation<TStageId extends string = string> {
  stageId: TStageId;
  heroLabel: string;
  accentColor: number;
  dangerColor: number;
  fogAlpha: number;
  backdropBands: BackdropBand[];
  landmarks: StageLandmark[];
}
