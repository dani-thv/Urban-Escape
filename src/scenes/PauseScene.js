import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig.js';
import { settings, keyLabel } from '../config/Settings.js';
import { AudioManager } from '../systems/AudioManager.js';
import { FONT, bindResize, createBackdrop, createComicButton, drawPanel, titleText, MenuNavigator } from '../ui/UiKit.js';

export class PauseScene extends Phaser.Scene {
  constructor() {
    super('PauseScene');
  }

  create({ trial = null } = {}) {
    this.trial = trial;
    this.scene.bringToTop();
    this.audio = new AudioManager(this);

    this.backdrop = createBackdrop(this, 0.6);
    this.panel = this.add.graphics();
    this.title = titleText(this, 0, 0, 'PAUSA', 52);

    this.buttons = [
      createComicButton(this, 0, 0, 'REANUDAR', null, () => this.resumeGame()),
      createComicButton(this, 0, 0, 'AJUSTES', null, () => this.openOverlay('SettingsScene')),
      createComicButton(this, 0, 0, 'CONTROLES', null, () => this.openOverlay('ControlsScene')),
      createComicButton(this, 0, 0, trial ? 'REPETIR PRUEBA' : 'REINICIAR CARRERA', null, () => this.restartGame()),
      createComicButton(this, 0, 0, trial ? 'VOLVER A PRUEBAS' : 'MENÚ PRINCIPAL', null,
        () => this.gotoMenu(), { textColor: '#FFFFFF' })
    ];

    const pauseKeys = settings.getBindings('pause').filter(Boolean).map(keyLabel).join(' / ');
    this.hint = this.add.text(0, 0, `↑↓ navegar  ·  ENTER elegir  ·  ${pauseKeys || 'ESC'} reanudar`, {
      fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    this.nav = new MenuNavigator(this, this.buttons, {
      onBack: () => this.resumeGame(),
      onMove: () => this.audio.playUiMove()
    });

    // The bound pause keys also close the menu
    this.input.keyboard.on('keydown', (event) => {
      if (!this.nav.enabled) return;
      const names = settings.getBindings('pause').filter(Boolean);
      const codes = names.map(n => Phaser.Input.Keyboard.KeyCodes[n]);
      if (codes.includes(event.keyCode) && event.code !== 'Escape') this.resumeGame();
    });

    // Resumed after closing Settings / Controls
    this.events.on(Phaser.Scenes.Events.RESUME, () => {
      this.nav.enabled = true;
    });

    bindResize(this, (w, h) => this.layout(w, h));
  }

  layout(w, h) {
    const cx = w / 2;
    const cy = h / 2;
    this.backdrop.setSize(w, h);
    drawPanel(this.panel, cx, cy, 480, 520);
    this.title.setPosition(cx, cy - 200);
    this.buttons.forEach((b, i) => b.setPosition(cx, cy - 110 + i * 72));
    this.hint.setPosition(cx, cy + 290);
  }

  openOverlay(key) {
    this.audio.playUiMove();
    this.nav.enabled = false;
    this.scene.pause();
    this.scene.launch(key, { returnTo: 'PauseScene' });
  }

  resumeGame() {
    this.audio.playUiMove();
    this.scene.stop();
    this.scene.resume('HUDScene');
    this.scene.resume('GameScene');
  }

  restartGame() {
    this.audio.playUiMove();
    this.scene.stop('HUDScene');
    this.scene.start('GameScene', { trial: this.trial }); // Restarts the paused GameScene
  }

  gotoMenu() {
    this.audio.playUiMove();
    this.scene.stop('HUDScene');
    this.scene.stop('GameScene');
    if (this.trial) this.scene.start('TrialScene', this.trial);
    else this.scene.start('MenuScene');
  }
}
