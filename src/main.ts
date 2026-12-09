import { startCommunity } from '@core/Community';
import { SaveService } from '@core/SaveService';
import { SCENES } from '@core/SceneKeys';
import { settings } from './config/Settings';
import { ensureAudioContext, setAudioWindowFocused } from '@systems/audio/AudioEngine';
import { initTouchControls, isTouchDevice } from '@input/TouchControls';
import { Achievements } from '@systems/progression/Achievements';
import { Almanac } from '@systems/progression/Almanac';
import { PlayerProfile } from '@systems/progression/PlayerProfile';
import Phaser from 'phaser';
import { GAME_CONSTANTS, updateView } from './config/GameConfig';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { HUDScene } from './scenes/HUDScene';
import { GameOverScene } from './scenes/GameOverScene';
import { PauseScene } from './scenes/PauseScene';
import { SettingsScene } from './scenes/SettingsScene';
import { ControlsScene } from './scenes/ControlsScene';
import { RunOverlay } from './scenes/RunOverlay';
import { AchievementsScene } from './scenes/AchievementsScene';
import { AlmanacScene } from './scenes/AlmanacScene';
import { ProfileScene } from './scenes/ProfileScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_CONSTANTS.WIDTH,
  height: GAME_CONSTANTS.HEIGHT,
  backgroundColor: '#0b0b0b',
  pixelArt: true,
  render: {
    antialias: false,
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
    mode: Phaser.Scale.EXPAND,
    autoRound: true,
    fullscreenTarget: document.body,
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
    AlmanacScene,
    ProfileScene
  ]
};

window.addEventListener('DOMContentLoaded', async () => {
  await SaveService.init();
  settings.load();
  Achievements.load();
  Almanac.load();
  PlayerProfile.load();
  startCommunity();
  const touch = isTouchDevice();
  if (touch) {
    document.body.classList.add('touch-game');
    window.addEventListener('pointerup', ensureAudioContext, { capture: true });
  }
  const game = new Phaser.Game(touch ? {
    ...config,
    scale: { ...config.scale, width: 1152, height: 648 }
  } : config);

  // Keep the shared viewport in sync with the canvas size. Registered before any
  // scene's own resize listener, so scenes always read an up-to-date VIEW.
  game.scale.on(Phaser.Scale.Events.RESIZE, (gameSize: Phaser.Structs.Size) => {
    updateView(gameSize.width, gameSize.height, true);
  });

  const applyBrightness = () => {
    const canvas = game.canvas;
    if (!canvas) return;
    const b = settings.get('brightness');
    canvas.style.filter = Math.abs(b - 1) < 0.005 ? '' : `brightness(${b.toFixed(2)})`;
    canvas.style.imageRendering = 'pixelated';
  };

  // Real rendered-frame counter (Phaser's TimeStep.stepLimitFPS increments framesThisSecond
  // on every rAF tick even when skipped).
  let renderedFrames = 0;
  let lastFpsSample = performance.now();
  let renderedFps = 60;
  game.registry.set('renderedFps', renderedFps);
  game.events.on(Phaser.Core.Events.POST_RENDER, () => {
    renderedFrames++;
    const now = performance.now();
    const elapsed = now - lastFpsSample;
    if (elapsed >= 500) {
      renderedFps = Math.round((renderedFrames * 1000) / elapsed);
      game.registry.set('renderedFps', renderedFps);
      renderedFrames = 0;
      lastFpsSample = now;
    }
  });

  game.events.once(Phaser.Core.Events.READY, () => {
    if (touch) initTouchControls(game);
    applyBrightness();
  });

  // Global FPS badge visible in menus & Settings when "Mostrar FPS" is enabled (HUDScene draws its own during runs)
  const fpsBadge = document.createElement('div');
  fpsBadge.id = 'fps-badge';
  fpsBadge.style.cssText = [
    'position:fixed', 'z-index:9999', 'pointer-events:none',
    'font:700 12px monospace', 'color:#c3a376', 'background:rgba(12,11,10,0.72)',
    'border:1px solid #3b352c', 'padding:3px 7px', 'letter-spacing:1px', 'display:none'
  ].join(';');
  document.body.appendChild(fpsBadge);

  const syncFpsBadge = () => {
    const show = settings.get('showFps') && !game.scene.isActive(SCENES.HUD);
    fpsBadge.style.display = show ? 'block' : 'none';
    if (show) fpsBadge.textContent = `${renderedFps} FPS`;
  };
  window.setInterval(syncFpsBadge, 250);

  settings.onChange((key) => {
    if (key === 'brightness') applyBrightness();
    if (key === 'showFps') syncFpsBadge();
  });

  window.addEventListener('blur', () => {
    setAudioWindowFocused(false);
    if (settings.get('pauseOnBlur') && game.scene.isActive(SCENES.GAME)) {
      const gs = game.scene.getScene(SCENES.GAME) as GameScene | undefined;
      gs?.openPause();
    }
  });

  window.addEventListener('focus', () => {
    setAudioWindowFocused(true);
  });
});
