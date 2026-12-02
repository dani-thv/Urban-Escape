import Phaser from 'phaser';
import { GAME_CONSTANTS, COLORS, ASSET_KEYS } from '../config/GameConfig.js';
import { settings, keyLabel } from '../config/Settings.js';
import { AudioManager } from '../systems/AudioManager.js';
import { BackgroundEffects } from '../systems/BackgroundEffects.js';
import { handTracker } from '../input/HandTracker.js';
import { FONT, bindResize, createComicButton, titleText, MenuNavigator } from '../ui/UiKit.js';

export const BEST_DISTANCE_KEY = 'urbanEscape.bestDistance';

// Slow "idle run" so the menu background is alive
const MENU_CHASE = { playerSpeed: 160, shortcutTimer: 0 };
const MENU_PLAYER = { playerX: 0, cameraY: 0 };

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    this.audio = new AudioManager(this);
    this.handTracker = handTracker;

    // 1. Animated background: city layers + side buildings, ashes and UFOs
    this.bgFar = this.add.image(0, 0, ASSET_KEYS.IMAGES.BG_FAR).setDepth(1);
    this.bgMid = this.add.image(0, 0, ASSET_KEYS.IMAGES.BG_MID).setDepth(2);
    this.effects = new BackgroundEffects(this, { speedLines: false });

    // Dark comic overlay for readability (above effects, below UI)
    this.overlay = this.add.rectangle(0, 0, 10, 10, COLORS.ASPHALT_BLACK, 0.55).setOrigin(0).setDepth(2000);
    this.sidePanel = this.add.graphics().setDepth(2001);

    // 2. Title & branding
    this.title = titleText(this, 0, 0, 'URBAN ESCAPE', 76).setDepth(2010);
    this.tweens.add({
      targets: this.title,
      scaleX: 1.03,
      scaleY: 1.03,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.subtitle = this.add.text(0, 0, 'FIRST-PERSON RUNNER  //  LA NOCHE TE PERSIGUE', {
      fontFamily: FONT, fontSize: '19px', fontStyle: '800', color: COLORS.STR.WARM_ORANGE,
      stroke: COLORS.STR.ASPHALT_BLACK, strokeThickness: 4
    }).setOrigin(0.5).setDepth(2010);

    const best = Number(localStorage.getItem(BEST_DISTANCE_KEY) || 0);
    this.bestText = this.add.text(0, 0, best > 0 ? `🏆 RÉCORD: ${best} m` : '', {
      fontFamily: FONT, fontSize: '18px', fontStyle: '900', color: COLORS.STR.ENERGY_GREEN,
      stroke: COLORS.STR.ASPHALT_BLACK, strokeThickness: 4
    }).setOrigin(0.5).setDepth(2010);

    // 3. Main menu buttons
    this.playBtn = createComicButton(this, 0, 0, '¡INICIAR ESCAPE!', COLORS.NEON_CYAN, () => this.startGame(), { width: 420, height: 62, fontSize: 22 });
    this.settingsBtn = createComicButton(this, 0, 0, 'AJUSTES', COLORS.METALLIC_GRAY, () => this.openOverlay('SettingsScene'), { width: 420 });
    this.controlsBtn = createComicButton(this, 0, 0, 'CONTROLES Y TECLAS', COLORS.METALLIC_GRAY, () => this.openOverlay('ControlsScene'), { width: 420 });
    this.cameraBtn = createComicButton(this, 0, 0, '', COLORS.METALLIC_GRAY, () => this.toggleCamera(), { width: 420 });
    this.fullscreenBtn = createComicButton(this, 0, 0, '', COLORS.METALLIC_GRAY, () => this.scale.toggleFullscreen(), { width: 420 });

    this.buttons = [this.playBtn, this.settingsBtn, this.controlsBtn, this.cameraBtn, this.fullscreenBtn];
    this.buttons.forEach(b => b.setDepth(2010));

    this.refreshCameraButton(); // The camera may still be on from a previous run
    this.refreshFullscreenButton();

    // 4. Quick controls card (reflects the current key bindings)
    this.controlsCard = this.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: COLORS.STR.METALLIC_GRAY,
      align: 'left', lineSpacing: 8
    }).setOrigin(0, 0.5).setDepth(2010);
    this.refreshControlsCard();

    this.footer = this.add.text(0, 0, '↑↓ navegar  ·  ENTER / ESPACIO elegir  ·  F pantalla completa  ·  C cámara', {
      fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5).setDepth(2010);

    // 5. Navigation (keyboard / gamepad / mouse)
    this.nav = new MenuNavigator(this, this.buttons, {
      onMove: () => this.audio.playUiMove()
    });

    this.input.keyboard.on('keydown-C', () => this.toggleCamera());
    this.input.keyboard.on('keydown-F', () => this.scale.toggleFullscreen());

    // 6. Keep labels in sync with the outside world
    const onFullscreen = () => this.refreshFullscreenButton();
    this.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, onFullscreen);
    this.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, onFullscreen);
    this.events.on(Phaser.Scenes.Events.RESUME, () => {
      this.nav.enabled = true;
      this.refreshControlsCard(); // Bindings may have changed in ControlsScene
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, onFullscreen);
      this.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, onFullscreen);
      this.effects.destroy();
    });

    bindResize(this, (w, h) => this.layout(w, h));

    // 7. Preload the hand-tracking model in the background (no camera yet), so
    // turning the camera on later is instant instead of a long freeze
    if (!this.handTracker.isReady) {
      this.time.delayedCall(1200, () => {
        this.handTracker.initialize().then(() => {
          if (this.sys.isActive() || this.sys.isPaused()) this.refreshCameraButton();
        });
        this.refreshCameraButton();
      });
    }
  }

  /** Responsive layout: buttons on the left, controls card on the right (stacked on narrow screens). */
  layout(w, h) {
    const cover = Math.max(w / GAME_CONSTANTS.WIDTH, h / GAME_CONSTANTS.HEIGHT) * 1.05;
    this.bgFar.setScale(cover).setPosition(w / 2, h / 2);
    this.bgMid.setScale(cover).setPosition(w / 2, h / 2);
    this.overlay.setSize(w, h);

    const wide = w >= 1100;
    const uiScale = Phaser.Math.Clamp(Math.min(w / 1280, h / 720), 0.75, 1.5);

    // Center the whole block (title + buttons) vertically on tall windows
    const blockH = 560 * uiScale;
    const y0 = Math.max(h * 0.06, (h - blockH) / 2);
    const titleY = y0 + 50 * uiScale;
    this.title.setPosition(w / 2, titleY).setFontSize(76 * uiScale);
    this.subtitle.setPosition(w / 2, titleY + 62 * uiScale);
    this.bestText.setPosition(w / 2, titleY + 96 * uiScale);

    const menuX = wide ? w * 0.34 : w / 2;
    const top = titleY + 150 * uiScale;
    const gap = 74 * uiScale;
    this.buttons.forEach((b, i) => {
      b.setPosition(menuX, top + i * gap + (i > 0 ? 10 * uiScale : 0));
      b.baseScale = uiScale;
      this.tweens.killTweensOf(b);
      b.setScale(uiScale * (b === this.nav?.current() ? 1.05 : 1));
    });

    this.sidePanel.clear();
    if (wide) {
      const cardX = w * 0.58;
      const cardW = Math.min(w * 0.36, 520);
      const cardH = 5 * gap;
      this.sidePanel.fillStyle(COLORS.NIGHT_BLUE, 0.85);
      this.sidePanel.fillRoundedRect(cardX, top - 40, cardW, cardH, 12);
      this.sidePanel.lineStyle(2, COLORS.METALLIC_GRAY, 0.8);
      this.sidePanel.strokeRoundedRect(cardX, top - 40, cardW, cardH, 12);
      this.controlsCard.setVisible(true).setPosition(cardX + 26, top - 40 + cardH / 2).setScale(uiScale);
    } else {
      this.controlsCard.setVisible(false);
    }

    this.footer.setPosition(w / 2, h - 28);
  }

  update(time, delta) {
    this.effects.update(Math.min(delta / 1000, 0.1), MENU_CHASE, MENU_PLAYER);

    // Keep the webcam guide (zones / calibration) live while in the menu.
    // The gesture events themselves are ignored here.
    if (this.handTracker.isRunning) this.handTracker.update();
  }

  refreshControlsCard() {
    const k = (action) => settings.getBindings(action).filter(Boolean).map(keyLabel).join(' / ') || '—';
    this.controlsCard.setText([
      '🕹️  CONTROLES',
      '',
      `Moverse:  ${k('left')}   |   ${k('right')}`,
      `Saltar:  ${k('jump')}`,
      `Agacharse:  ${k('duck')}`,
      `Pausa:  ${k('pause')}`,
      `Cámara de mano:  ${k('camera')}  (Shift + tecla la apaga)`,
      '',
      '⚡ Atajos neón cian: impulso y alejan al monstruo',
      '❤️ Bebidas verdes: +25 de salud',
      '🎮 Gamepad y ✋ gestos de mano también funcionan'
    ].join('\n'));
  }

  openOverlay(key) {
    this.audio.playShortcut();
    this.nav.enabled = false;
    this.scene.pause();
    this.scene.launch(key, { returnTo: 'MenuScene' });
  }

  async toggleCamera() {
    this.cameraBtn.setLabel('CÁMARA: INICIANDO...');
    if (this.handTracker.isRunning) {
      this.handTracker.stopCamera();
    } else {
      const ok = await this.handTracker.startCamera();
      if (!ok) {
        alert('No se pudo acceder a la cámara o el modelo de MediaPipe aún no está listo.');
      }
    }

    // The player may have left the menu while the camera was starting
    if (this.sys.isActive() || this.sys.isPaused()) {
      this.refreshCameraButton();
    }
  }

  refreshCameraButton() {
    const active = this.handTracker.isRunning;
    if (!active && this.handTracker.isLoading) {
      this.cameraBtn.setLabel('CÁMARA: CARGANDO MODELO...');
      this.cameraBtn.setColor(COLORS.METALLIC_GRAY);
      return;
    }
    this.cameraBtn.setLabel(`CONTROL POR CÁMARA: ${active ? 'ACTIVADO' : 'DESACTIVADO'}`);
    this.cameraBtn.setColor(active ? COLORS.ENERGY_GREEN : COLORS.METALLIC_GRAY);
  }

  refreshFullscreenButton() {
    const on = this.scale.isFullscreen;
    this.fullscreenBtn.setLabel(on ? 'SALIR DE PANTALLA COMPLETA' : 'PANTALLA COMPLETA');
  }

  startGame() {
    this.audio.playShortcut();
    this.scene.start('GameScene');
  }
}
