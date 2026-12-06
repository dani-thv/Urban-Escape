import Phaser from 'phaser';
import { GAME_CONSTANTS, updateView } from './config/GameConfig.js';
import { BootScene } from './scenes/BootScene.js';
import { PreloadScene } from './scenes/PreloadScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { GameScene } from './scenes/GameScene.js';
import { HUDScene } from './scenes/HUDScene.js';
import { GameOverScene } from './scenes/GameOverScene.js';
import { PauseScene } from './scenes/PauseScene.js';
import { SettingsScene } from './scenes/SettingsScene.js';
import { ControlsScene } from './scenes/ControlsScene.js';
import { RunOverlay } from './scenes/RunOverlay.js';
import { AchievementsScene } from './scenes/AchievementsScene.js';
import { AlmanacScene } from './scenes/AlmanacScene.js';
import { initTouchControls } from './input/TouchControls.js';

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_CONSTANTS.WIDTH,
  height: GAME_CONSTANTS.HEIGHT,
  backgroundColor: '#0b0b0b',
  pixelArt: true,
  render: {
    antialias: false,
    powerPreference: 'high-performance',
    batchSize: 4096
  },
  fps: {
    target: 60,
    smoothStep: true
  },
  input: {
    keyboard: true,
    gamepad: true
  },
  scale: {
    // Fill the whole browser window: the base 1280x720 area is always visible
    // and the extra space is added on the longer side (no stretching, no bars)
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    fullscreenTarget: 'game-container',
    width: GAME_CONSTANTS.WIDTH,
    height: GAME_CONSTANTS.HEIGHT
  },
  scene: [
    BootScene,
    PreloadScene,
    MenuScene,
    GameScene,
    HUDScene,
    GameOverScene,
    PauseScene,
    SettingsScene,
    ControlsScene,
    RunOverlay,
    AchievementsScene,
    AlmanacScene
  ]
};

window.addEventListener('DOMContentLoaded', () => {
  const game = new Phaser.Game(config);
  initTouchControls(game);

  // Keep the shared viewport in sync with the canvas size. Registered before any
  // scene's own resize listener, so scenes always read an up-to-date VIEW.
  game.scale.on(Phaser.Scale.Events.RESIZE, (gameSize) => {
    updateView(gameSize.width, gameSize.height);
  });
});
