import Phaser from 'phaser';
import { settings } from '../config/Settings.js';
import { AudioManager } from '../systems/AudioManager.js';
import { FONT, MENU_TONES, bindResize, MenuNavigator } from '../ui/UiKit.js';
import { drawMenuRoom } from '../ui/MenuRoom.js';

export const BEST_DISTANCE_KEY = 'urbanEscape.bestDistance';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    this.audio = new AudioManager(this);
    drawMenuRoom(this);
    this.room = this.add.image(0, 0, 'menu_room');
    this.lamp = this.add.image(0, 0, 'menu_lamp');
    this.alien = this.add.image(0, 0, 'menu_alien').setVisible(false);
    this.elapsed = 0;

    this.kicker = this.add.text(0, 0, 'E S C A P E', {
      fontFamily: FONT, fontSize: '26px', color: '#c3ac87'
    });
    this.title = this.add.image(0, 0, 'lnx_wordmark').setOrigin(0, 0);
    const best = Number(localStorage.getItem(BEST_DISTANCE_KEY) || 0);
    this.footer = this.add.text(0, 0, best > 0 ? `RECORD  ${best} m  /  FLECHAS + ENTER` : 'FLECHAS + ENTER', {
      fontFamily: FONT, fontSize: '15px', color: MENU_TONES.STR.MUTED
    });

    const startMusic = () => this.audio.startMusic('menu');
    this.buttons = [
      this.createChoice('JUGAR', () => this.scene.start('GameScene', { trial: null })),
      this.createChoice('PRUEBAS', () => this.scene.start('TrialScene', {})),
      this.createChoice('AJUSTES', () => {
        this.nav.enabled = false;
        this.scene.pause();
        this.scene.launch('SettingsScene', { returnTo: 'MenuScene' });
      })
    ];
    this.nav = new MenuNavigator(this, this.buttons, { onMove: () => this.audio.playUiMove() });
    bindResize(this, (w, h) => this.layout(w, h));
    this.input.keyboard.once('keydown', startMusic);
    this.input.once('pointerdown', startMusic);
    this.events.on('resume', () => { this.nav.enabled = true; });
    this.events.once('shutdown', () => {
      this.input.keyboard.off('keydown', startMusic);
      this.input.off('pointerdown', startMusic);
      this.audio.destroy();
    });

    const loading = document.getElementById('game-loading');
    if (loading) {
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => loading.remove());
    }
  }

  createChoice(label, activate) {
    const row = this.add.container(0, 0).setSize(224, 48);
    const hit = this.add.rectangle(0, 0, 224, 48).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
    const marker = this.add.rectangle(0, 0, 7, 7, MENU_TONES.AMBER).setOrigin(0, 0.5);
    const text = this.add.text(22, 0, label, {
      fontFamily: FONT, fontSize: '23px', fontStyle: 'bold'
    }).setOrigin(0, 0.5);
    row.add([hit, marker, text]);
    row.setFocused = focused => {
      marker.setVisible(focused);
      text.setColor(focused ? MENU_TONES.STR.IVORY : MENU_TONES.STR.MUTED);
    };
    row.activate = () => {
      this.audio.playUiMove();
      activate();
    };
    hit.on('pointerover', () => row.emit('focusrequest'));
    hit.on('pointerdown', () => {
      if (this.nav.enabled) row.activate();
    });
    return row;
  }

  layout(w, h) {
    const cover = Math.max(w / 320, h / 180);
    for (const layer of [this.room, this.lamp, this.alien]) {
      layer.setDisplaySize(320 * cover, 180 * cover).setPosition(w / 2, h / 2);
    }
    const scale = Math.min(w / 1280, h / 720, 1.45);
    const x = Math.round(w * 0.105);
    const y = Math.round(h * 0.25);
    this.kicker.setPosition(x, y).setScale(scale);
    this.title.setPosition(x, y + 40 * scale).setScale(scale);
    this.buttons.forEach((row, i) => row.setPosition(x, y + (188 + 49 * i) * scale).setScale(scale));
    this.footer.setPosition(x, h - 52 * scale).setScale(scale);
  }

  update(_time, delta) {
    this.elapsed += Math.min(delta, 100);
    const phase = this.elapsed % 9700;
    const flicker = settings.get('flashes');
    const reveal = flicker && phase >= 7720 && phase < 8090;
    const dim = flicker && ((phase >= 7400 && phase < 7720) || (phase >= 8090 && phase < 8400));
    this.lamp.setAlpha(dim ? 0.12 : reveal ? 0.73 : 0.92);
    this.alien.setVisible(reveal);
  }
}
