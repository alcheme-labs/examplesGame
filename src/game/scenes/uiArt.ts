import Phaser from "phaser";

export const UI_ART = {
  ink: 0x041018,
  panel: 0x07131e,
  panelRaised: 0x0c1b2a,
  panelLine: 0x24465f,
  panelHot: 0x8cffc8,
  panelGold: 0xffd479,
  danger: 0xff7676,
  text: "#edf6ff",
  muted: "#98b6d0",
  cyan: "#8cffc8",
  gold: "#ffd479",
  dangerText: "#ff7676"
} as const;

export interface EnemyVisualProfile {
  points: number[];
  strokeColor: number;
  strokeAlpha: number;
  strokeWidth: number;
  innerScale: number;
}

const DEFAULT_PROFILE: EnemyVisualProfile = {
  points: [0, -34, 24, -20, 34, 0, 24, 20, 0, 34, -24, 20, -34, 0, -24, -20],
  strokeColor: 0xffebc9,
  strokeAlpha: 0.34,
  strokeWidth: 3,
  innerScale: 0.46
};

export function getEnemyVisualProfile(kind: string): EnemyVisualProfile {
  const profiles: Record<string, EnemyVisualProfile> = {
    scrapling: {
      points: [0, -15, 14, -2, 8, 14, -8, 14, -14, -2],
      strokeColor: 0xffd4d0,
      strokeAlpha: 0.4,
      strokeWidth: 2,
      innerScale: 0.38
    },
    rammer: {
      points: [0, -22, 18, 12, 5, 8, 0, 20, -5, 8, -18, 12],
      strokeColor: 0xfff0d4,
      strokeAlpha: 0.38,
      strokeWidth: 2,
      innerScale: 0.42
    },
    "sniper-drone": {
      points: [0, -12, 22, -6, 22, 6, 0, 12, -22, 6, -22, -6],
      strokeColor: 0xdbe9ff,
      strokeAlpha: 0.36,
      strokeWidth: 2,
      innerScale: 0.44
    },
    "shard-caster": {
      points: [0, -19, 14, -9, 18, 10, 0, 18, -18, 10, -14, -9],
      strokeColor: 0xd9f3ff,
      strokeAlpha: 0.42,
      strokeWidth: 2,
      innerScale: 0.4
    },
    "relay-leech": {
      points: [0, -21, 16, -13, 22, 0, 16, 13, 0, 21, -16, 13, -22, 0, -16, -13],
      strokeColor: 0xf3dcff,
      strokeAlpha: 0.42,
      strokeWidth: 2,
      innerScale: 0.36
    },
    "siege-priest": {
      points: [0, -28, 22, -14, 28, 10, 0, 29, -28, 10, -22, -14],
      strokeColor: 0xfff0cf,
      strokeAlpha: 0.42,
      strokeWidth: 3,
      innerScale: 0.5
    },
    crusher: {
      points: [0, -25, 24, -14, 26, 14, 0, 25, -26, 14, -24, -14],
      strokeColor: 0xffe4be,
      strokeAlpha: 0.35,
      strokeWidth: 3,
      innerScale: 0.46
    },
    "forge-warden": DEFAULT_PROFILE
  };

  return profiles[kind] ?? DEFAULT_PROFILE;
}

export function createEnemySilhouette(
  scene: Phaser.Scene,
  kind: string,
  x: number,
  y: number,
  color: number
) {
  const profile = getEnemyVisualProfile(kind);

  return scene.add
    .polygon(x, y, profile.points, color, 0.94)
    .setStrokeStyle(profile.strokeWidth, profile.strokeColor, profile.strokeAlpha);
}

export function addPanelFrame(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  options: {
    fill?: number;
    alpha?: number;
    line?: number;
    hotLine?: number;
  } = {}
) {
  const frame = scene.add.container(0, 0);
  const fill = options.fill ?? UI_ART.panel;
  const line = options.line ?? UI_ART.panelLine;
  const hotLine = options.hotLine ?? UI_ART.panelHot;

  frame.add(scene.add.rectangle(x, y, width, height, fill, options.alpha ?? 0.94));
  frame.add(scene.add.rectangle(x, y - height / 2 + 5, width - 18, 2, hotLine, 0.2));
  frame.add(scene.add.rectangle(x, y, width, height).setStrokeStyle(1, line, 0.92));
  frame.add(scene.add.rectangle(x - width / 2 + 18, y - height / 2 + 18, 36, 3, hotLine, 0.74));
  frame.add(scene.add.rectangle(x - width / 2 + 18, y - height / 2 + 18, 3, 36, hotLine, 0.74));
  frame.add(scene.add.rectangle(x + width / 2 - 18, y + height / 2 - 18, 36, 3, hotLine, 0.46));
  frame.add(scene.add.rectangle(x + width / 2 - 18, y + height / 2 - 18, 3, 36, hotLine, 0.46));

  return frame;
}

export function addActionButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  onPress: () => void,
  textureKey?: string
) {
  const button = scene.add.container(0, 0);
  const backing = textureKey
    ? scene.add.image(x, y, textureKey).setDisplaySize(width, height)
    : scene.add.rectangle(x, y, width, height, 0x123148, 0.96).setStrokeStyle(2, UI_ART.panelHot, 0.9);
  const hit = scene.add.rectangle(x, y, width, height, 0x000000, 0.01);
  hit.setInteractive({ useHandCursor: true });
  hit.on("pointerdown", onPress);
  hit.on("pointerover", () => backing.setAlpha(1));
  hit.on("pointerout", () => backing.setAlpha(0.9));
  backing.setAlpha(0.9);

  button.add([
    backing,
    hit,
    scene.add.text(x, y, label, {
      fontFamily: "Trebuchet MS, sans-serif",
      fontSize: "14px",
      fontStyle: "bold",
      color: UI_ART.text
    }).setOrigin(0.5)
  ]);

  return button;
}

export function addSignalChip(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  color: number = UI_ART.panelHot
) {
  const chip = scene.add.container(0, 0);
  const width = Math.max(104, label.length * 7.2 + 28);

  chip.add(scene.add.rectangle(x, y, width, 24, 0x0b1b2a, 0.9).setStrokeStyle(1, color, 0.38));
  chip.add(scene.add.circle(x - width / 2 + 13, y, 4, color, 0.9));
  chip.add(scene.add.text(x + 8, y, label, {
    fontFamily: "Trebuchet MS, sans-serif",
    fontSize: "11px",
    color: UI_ART.text
  }).setOrigin(0.5));

  return chip;
}
