import { SCENES, type SceneKey } from '@core/SceneKeys';
import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { settings, keyLabel } from '../config/Settings';
import { AudioManager } from '@systems/audio/AudioManager';
import { FONT, bindResize, createBackdrop, createComicButton, drawPanel, titleText, MenuNavigator, type ComicButton } from '@ui/common/UiKit';

export class PauseScene extends Phaser.Scene {
  declare audio: AudioManager;
  declare nav: MenuNavigator;
  declare backdrop: Phaser.GameObjects.Rectangle;
  declare panel: Phaser.GameObjects.Graphics;
  declare title: Phaser.GameObjects.Text;
  declare hint: Phaser.GameObjects.Text;
  declare buttons: ComicButton[];

  constructor() {
    super(SCENES.PAUSE);
  }

  create() {
    this.scene.bringToTop();
    this.audio = new AudioManager(this);

    this.backdrop = createBackdrop(this, 0.6);
    this.panel = this.add.graphics();
    this.title = titleText(this, 0, 0, 'PAUSA', 52);

    this.buttons = [
      createComicButton(this, 0, 0, 'REANUDAR', null, () => this.resumeGame()),
      createComicButton(this, 0, 0, 'AJUSTES', null, () => this.openOverlay(SCENES.SETTINGS)),
      createComicButton(this, 0, 0, 'CONTROLES', null, () => this.openOverlay(SCENES.CONTROLS)),
      createComicButton(this, 0, 0, 'REINICIAR CARRERA', null, () => this.restartGame()),
      createComicButton(this, 0, 0, 'MENÚ PRINCIPAL', null,
        () => this.gotoMenu(), { textColor: '#FFFFFF' })
    ];

    const pauseKeys = settings.getBindings('pause').filter((name): name is string => Boolean(name)).map(keyLabel).join(' / ');
    this.hint = this.add.text(0, 0, `WASD navegar  ·  J elegir  ·  ${pauseKeys || 'ESC'} reanudar`, {
      fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    this.nav = new MenuNavigator(this, this.buttons, {
      onBack: () => this.resumeGame(),
      onMove: () => this.audio.playUiMove()
    });

    // The bound pause keys also close the menu
    this.input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (!this.nav.enabled) return;
      const names = settings.getBindings('pause').filter((name): name is string => Boolean(name));
      const keyCodes: Partial<Record<string, number>> = Phaser.Input.Keyboard.KeyCodes;
      const codes = names.map(name => keyCodes[name]);
      if (codes.includes(event.keyCode) && event.code !== 'Escape') this.resumeGame();
    });

    // Resumed after closing Settings / Controls
    this.events.on(Phaser.Scenes.Events.RESUME, () => {
      this.nav.enabled = true;
    });

    bindResize(this, (w, h) => this.layout(w, h));
  }

  layout(w: number, h: number) {
    const cx = w / 2;
    const cy = h / 2;
    this.backdrop.setSize(w, h);
    drawPanel(this.panel, cx, cy, 480, 520);
    this.title.setPosition(cx, cy - 200);
    this.buttons.forEach((b, i) => b.setPosition(cx, cy - 110 + i * 72));
    this.hint.setPosition(cx, cy + 290);
  }

  openOverlay(key: SceneKey) {
    this.audio.playUiMove();
    this.nav.enabled = false;
    this.scene.pause();
    this.scene.launch(key, { returnTo: SCENES.PAUSE });
  }

  resumeGame() {
    this.audio.playUiMove();
    this.scene.stop();
    this.scene.resume(SCENES.HUD);
    this.scene.resume(SCENES.GAME);
  }

  restartGame() {
    this.audio.playUiMove();
    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.GAME, { tutorial: false }); // Restarts the paused GameScene
  }

  gotoMenu() {
    this.audio.playUiMove();
    this.scene.stop(SCENES.HUD);
    this.scene.stop(SCENES.GAME);
    this.scene.start(SCENES.MENU);
  }
}
