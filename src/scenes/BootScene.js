import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    // Minimal boot assets if needed
  }

  create() {
    // Configure input behavior and transition to Preload
    this.input.keyboard.preventDefault = true;
    this.scene.start('PreloadScene');
  }
}
