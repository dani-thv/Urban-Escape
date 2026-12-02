import Phaser from 'phaser';
import { COLORS, ASSET_KEYS } from '../config/GameConfig.js';
import { settings } from '../config/Settings.js';
import { AudioManager } from '../systems/AudioManager.js';
import { FONT, bindResize, createComicButton, MenuNavigator } from '../ui/UiKit.js';
import { BEST_DISTANCE_KEY } from './MenuScene.js';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOverScene');
  }

  create(data) {
    const distanceMeters = Math.floor(data.distance || 0);
    const timeSeconds = Math.floor(data.time || 0);

    // Personal best (stored locally)
    const previousBest = Number(localStorage.getItem(BEST_DISTANCE_KEY) || 0);
    const isRecord = distanceMeters > previousBest;
    if (isRecord) {
      try { localStorage.setItem(BEST_DISTANCE_KEY, String(distanceMeters)); } catch (e) { /* ignore */ }
    }

    this.audio = new AudioManager(this);

    // 1. Dark background
    this.bg = this.add.rectangle(0, 0, 10, 10, COLORS.ASPHALT_BLACK).setOrigin(0);

    // 2. Claw catch audio & camera shake
    this.audio.playClawCatch();
    if (settings.get('screenShake')) this.cameras.main.shake(450, 0.025);

    // 3. Claws Animation (frames 0-3 at 12 FPS, no loop)
    this.clawsLeft = this.add.sprite(0, 0, ASSET_KEYS.SHEETS.CLAWS, 0).setDepth(50);
    this.clawsRight = this.add.sprite(0, 0, ASSET_KEYS.SHEETS.CLAWS, 0).setFlipX(true).setDepth(50);
    this.clawsLeft.play('claws_grab');
    this.clawsRight.play('claws_grab');

    // 4. Red flash overlay
    this.redFlash = this.add.rectangle(0, 0, 10, 10, COLORS.ALARM_RED, settings.get('flashes') ? 0.5 : 0).setOrigin(0);
    this.tweens.add({ targets: this.redFlash, alpha: 0, duration: 500 });

    // 5. Results card (fades in after the claw grab)
    this.resultsContainer = this.add.container(0, 0).setAlpha(0).setDepth(100);
    this.createResultsUI(distanceMeters, timeSeconds, isRecord ? distanceMeters : previousBest, isRecord);

    this.time.delayedCall(450, () => {
      this.tweens.add({ targets: this.resultsContainer, alpha: 1, duration: 400, ease: 'Cubic.easeOut' });
    });

    // 6. Keyboard / gamepad / mouse navigation (R restarts directly)
    this.nav = new MenuNavigator(this, [this.restartBtn, this.menuBtn], {
      onBack: () => this.gotoMenu(),
      onMove: () => this.audio.playUiMove()
    });
    this.input.keyboard.on('keydown-R', () => { if (this.nav.enabled) this.restartGame(); });

    // Short input lock so a jump key held at the moment of death does not skip this screen
    this.nav.enabled = false;
    this.time.delayedCall(600, () => { this.nav.enabled = true; });

    bindResize(this, (w, h) => this.layout(w, h));
  }

  layout(w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const s = Phaser.Math.Clamp(h / 720, 0.8, 1.5);

    this.bg.setSize(w, h);
    this.redFlash.setSize(w, h);
    this.clawsLeft.setPosition(cx - 240 * s - Math.max(0, (w - 1280) * 0.15), cy).setScale(1.6 * s);
    this.clawsRight.setPosition(cx + 240 * s + Math.max(0, (w - 1280) * 0.15), cy).setScale(1.6 * s);
    this.resultsContainer.setPosition(cx, cy).setScale(s);
  }

  createResultsUI(distance, time, best, isRecord) {
    const card = this.add.graphics();
    card.fillStyle(COLORS.ASPHALT_BLACK, 0.92);
    card.fillRoundedRect(-280, -230, 560, 470, 12);
    card.lineStyle(3, COLORS.ALARM_RED, 1);
    card.strokeRoundedRect(-280, -230, 560, 470, 12);

    const title = this.add.text(0, -170, '¡TE HAN ATRAPADO!', {
      fontFamily: FONT, fontSize: '44px', fontStyle: '900', color: COLORS.STR.ALARM_RED,
      stroke: COLORS.STR.ASPHALT_BLACK, strokeThickness: 8
    }).setOrigin(0.5);

    const sub = this.add.text(0, -120, 'Las sombras de la noche te alcanzaron...', {
      fontFamily: FONT, fontSize: '16px', color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    const distLabel = this.add.text(0, -70, 'DISTANCIA RECORRIDA', {
      fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    const distVal = this.add.text(0, -35, `${distance} METROS`, {
      fontFamily: FONT, fontSize: '38px', fontStyle: '900', color: COLORS.STR.WARM_ORANGE
    }).setOrigin(0.5);

    const timeVal = this.add.text(0, 10, `Tiempo sobrevivido: ${time}s`, {
      fontFamily: FONT, fontSize: '16px', color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    const bestVal = this.add.text(0, 40, isRecord ? '🏆 ¡NUEVO RÉCORD!' : `Récord: ${best} m`, {
      fontFamily: FONT, fontSize: '18px', fontStyle: '900',
      color: isRecord ? COLORS.STR.ENERGY_GREEN : COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    this.restartBtn = createComicButton(this, 0, 105, 'REINTENTAR ESCAPE [R]', COLORS.NEON_CYAN, () => this.restartGame(), { width: 360, height: 48, fontSize: 16 });
    this.menuBtn = createComicButton(this, 0, 170, 'MENÚ PRINCIPAL [ESC]', COLORS.METALLIC_GRAY, () => this.gotoMenu(), { width: 360, height: 48, fontSize: 16 });

    this.resultsContainer.add([card, title, sub, distLabel, distVal, timeVal, bestVal, this.restartBtn, this.menuBtn]);
  }

  restartGame() {
    if (this.leaving) return;
    this.leaving = true;
    this.audio.playShortcut();
    this.scene.start('GameScene');
  }

  gotoMenu() {
    if (this.leaving) return;
    this.leaving = true;
    this.audio.playShortcut();
    this.scene.start('MenuScene');
  }
}
