import Phaser from "phaser";
import { GameScene } from "./scenes/GameScene";

let activeGame: Phaser.Game | null = null;

export function bootGame(parent: HTMLElement) {
  if (activeGame) {
    activeGame.destroy(true);
  }

  activeGame = new Phaser.Game({
    type: Phaser.CANVAS,
    width: 960,
    height: 540,
    parent,
    backgroundColor: "#04080d",
    scene: [GameScene],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH
    }
  });

  return activeGame;
}
