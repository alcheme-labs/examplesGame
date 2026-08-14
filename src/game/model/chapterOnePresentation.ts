import type { ChapterOneStageDefinition } from "./chapterOne";
import type { StagePresentation } from "./stagePresentation";

type StageId = ChapterOneStageDefinition["id"];

export type ChapterOnePresentation = StagePresentation<StageId>;

export const STAGE_PRESENTATIONS: ChapterOnePresentation[] = [
  {
    stageId: "restore-ring",
    heroLabel: "Outer Ring Cooling Wall",
    accentColor: 0x8cffc8,
    dangerColor: 0xff8a80,
    fogAlpha: 0.06,
    backdropBands: [
      { y: 66, height: 88, alpha: 0.14, color: 0x122539 },
      { y: 372, height: 102, alpha: 0.18, color: 0x091723 }
    ],
    landmarks: [
      { id: "repair-node", label: "Repair Node", x: 746, y: 164, width: 84, height: 84, kind: "tower" },
      { id: "conduit-lane", label: "Conduit Lane", x: 708, y: 132, width: 180, height: 26, kind: "catwalk" },
      { id: "cooling-baffles", label: "Cooling Baffles", x: 152, y: 404, width: 180, height: 112, kind: "reactor" }
    ]
  },
  {
    stageId: "stabilize-gates",
    heroLabel: "Twin Transfer Gates",
    accentColor: 0x8fc7ff,
    dangerColor: 0xffd479,
    fogAlpha: 0.05,
    backdropBands: [
      { y: 88, height: 76, alpha: 0.12, color: 0x10233a },
      { y: 326, height: 118, alpha: 0.18, color: 0x0b1725 }
    ],
    landmarks: [
      { id: "left-gate", label: "Left Gate", x: 188, y: 272, width: 84, height: 132, kind: "gate" },
      { id: "right-gate", label: "Right Gate", x: 772, y: 272, width: 84, height: 132, kind: "gate" },
      { id: "sync-bridge", label: "Sync Bridge", x: 480, y: 272, width: 420, height: 28, kind: "catwalk" }
    ]
  },
  {
    stageId: "recover-memory",
    heroLabel: "Ash Vault Archive",
    accentColor: 0xffd479,
    dangerColor: 0xff8a80,
    fogAlpha: 0.09,
    backdropBands: [
      { y: 94, height: 98, alpha: 0.14, color: 0x201a16 },
      { y: 348, height: 108, alpha: 0.2, color: 0x121a21 }
    ],
    landmarks: [
      { id: "memory-shelves", label: "Memory Shelves", x: 218, y: 172, width: 164, height: 116, kind: "shelves" },
      { id: "ash-well", label: "Ash Well", x: 480, y: 184, width: 88, height: 88, kind: "reactor" },
      { id: "archive-lift", label: "Archive Lift", x: 480, y: 404, width: 110, height: 82, kind: "dock" }
    ]
  },
  {
    stageId: "ignite-tower",
    heroLabel: "Wake Tower Ignition",
    accentColor: 0xffa15d,
    dangerColor: 0xff8a80,
    fogAlpha: 0.08,
    backdropBands: [
      { y: 72, height: 96, alpha: 0.16, color: 0x221711 },
      { y: 336, height: 112, alpha: 0.18, color: 0x10161d }
    ],
    landmarks: [
      { id: "ignition-tower", label: "Ignition Tower", x: 480, y: 120, width: 120, height: 150, kind: "tower" },
      { id: "furnace-rails", label: "Furnace Rails", x: 480, y: 228, width: 300, height: 26, kind: "catwalk" },
      { id: "relay-stations", label: "Relay Stations", x: 760, y: 392, width: 170, height: 96, kind: "reactor" }
    ]
  }
];

export function getChapterOnePresentation(stageId: StageId) {
  const stage = STAGE_PRESENTATIONS.find((entry) => entry.stageId === stageId);

  if (!stage) {
    throw new Error(`Unknown Chapter 1 presentation: ${stageId}`);
  }

  return stage;
}
