import { SCENES } from '@core/SceneKeys';
import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  preload() {
    // Minimal boot assets if needed
  }

  create() {
    // Configure input behavior and transition to Preload
    Object.assign(this.input.keyboard!, { preventDefault: true });
    this.scene.start(SCENES.PRELOAD);
  }
}
