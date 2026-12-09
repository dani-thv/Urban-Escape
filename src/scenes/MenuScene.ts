import { SCENES, type SceneKey } from '@core/SceneKeys';
import { SaveService } from '@core/SaveService';
import Phaser from 'phaser';
import { settings } from '../config/Settings';
import { AudioManager } from '@systems/audio/AudioManager';
import { FONT, MENU_TONES, bindResize, MenuNavigator, type MenuItem } from '@ui/common/UiKit';
import { drawMenuRoom } from '@ui/art/MenuRoom';
import { drawProfileAvatar } from '@ui/art/StatsBodyArt';
import { drawPixelIcon } from '@ui/common/PixelIcons';
import { PlayerProfile, getSurvivorRank } from '@systems/progression/PlayerProfile';
import { isTutorialCompleted } from '@systems/tutorial/Tutorial';
import { getNightmareBestDistance, isNightmareUnlocked } from '@config/NightmareConfig';
import { playNightmareStartOverlay } from '@ui/vfx/NightmareOverlays';
import { BEST_DISTANCE_KEY } from '@core/Community';
import { CommunityBoard } from '@ui/hud/CommunityBoard';
import { NowPlayingPlayer } from '@ui/hud/NowPlayingPlayer';

type MenuChoice = Phaser.GameObjects.Container & MenuItem;

// TEMP: PRUEBAS — Cambiar a `true` para volver a mostrar el botón PRUEBAS en el menú (ver TEST_LAB.md)
const SHOW_TEST_LAB = false;

export class MenuScene extends Phaser.Scene {
  declare audio: AudioManager;
  declare nav: MenuNavigator;
  declare room: Phaser.GameObjects.Image;
  declare lamp: Phaser.GameObjects.Image;
  declare alien: Phaser.GameObjects.Image;
  declare title: Phaser.GameObjects.Image;
  declare kicker: Phaser.GameObjects.Text;
  declare profileTray: MenuChoice;
  declare profileBg: Phaser.GameObjects.Graphics;
  declare profileAvatar: Phaser.GameObjects.Graphics;
  declare profileName: Phaser.GameObjects.Text;
  declare profileRank: Phaser.GameObjects.Text;
  declare profileRecord: Phaser.GameObjects.Text;
  declare profileTag: Phaser.GameObjects.Text;
  declare profileFocused: boolean;
  declare communityBoard: CommunityBoard;
  declare nowPlayingPlayer: NowPlayingPlayer;
  declare unsubscribeTrack: (() => void) | null;
  declare elapsed: number;
  declare buttons: MenuChoice[];

  constructor() {
    super(SCENES.MENU);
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

    const startMusic = () => this.audio.startMusic('menu');
    const openModal = (sceneKey: SceneKey) => {
      this.nav.enabled = false;
      this.scene.pause();
      this.scene.launch(sceneKey, { returnTo: SCENES.MENU });
    };

    // Clickable & WASD-navigable industrial Profile & Record tray at bottom-left
    this.profileFocused = false;
    this.profileTray = this.add.container(0, 0).setSize(324, 66) as MenuChoice;
    this.profileBg = this.add.graphics();
    this.profileAvatar = this.add.graphics();
    this.profileName = this.add.text(68, 12, '', {
      fontFamily: FONT, fontSize: '13px', fontStyle: '900', color: MENU_TONES.STR.IVORY
    });
    this.profileRank = this.add.text(312, 13, '', {
      fontFamily: FONT, fontSize: '11px', fontStyle: '900', color: MENU_TONES.STR.AMBER
    }).setOrigin(1, 0);
    this.profileRecord = this.add.text(68, 31, '', {
      fontFamily: FONT, fontSize: '14px', fontStyle: '900', color: MENU_TONES.STR.AMBER
    });
    this.profileTag = this.add.text(312, 33, 'PERFIL ▸', {
      fontFamily: FONT, fontSize: '11px', fontStyle: '700', color: MENU_TONES.STR.MUTED
    }).setOrigin(1, 0);
    const trayHit = this.add.zone(162, 33, 324, 66).setInteractive({ useHandCursor: true });
    this.profileTray.setFocused = (focused) => {
      this.profileFocused = focused;
      this.refreshProfileTray();
      return this.profileTray;
    };
    this.profileTray.activate = () => {
      this.audio.playUiMove();
      openModal(SCENES.PROFILE);
    };
    trayHit.on('pointerover', () => this.profileTray.emit('focusrequest'));
    trayHit.on('pointerdown', () => {
      if (this.nav.enabled) this.profileTray.activate();
    });
    this.profileTray.add([
      this.profileBg, this.profileAvatar, this.profileName,
      this.profileRank, this.profileRecord, this.profileTag, trayHit
    ]);
    this.refreshProfileTray();
    const highlightTutorial = !isTutorialCompleted();
    const nightmareUnlocked = isNightmareUnlocked();
    const launchNightmare = () => {
      if (!this.nav.enabled) return;
      this.nav.enabled = false;
      this.audio.stopMusic();
      playNightmareStartOverlay(this, () => {
        this.scene.start(SCENES.GAME, { tutorial: false, nightmare: true });
      });
    };
    this.buttons = [
      this.createChoice('JUGAR', () => this.scene.start(SCENES.GAME, { tutorial: false })),
      ...(nightmareUnlocked
        ? [this.createChoice('MODO PESADILLA', launchNightmare, 'skullNightmare', false, true)]
        : []),
      this.createChoice('TUTORIAL', () => this.scene.start(SCENES.GAME, { tutorial: true }), null, highlightTutorial),
      this.createChoice('LOGROS', () => openModal(SCENES.ACHIEVEMENTS), 'trophy'),
      this.createChoice('ALMANAQUE', () => openModal(SCENES.ALMANAC), 'book'),
      this.createChoice('AJUSTES', () => openModal(SCENES.SETTINGS)),
      ...(SHOW_TEST_LAB ? [this.createChoice('PRUEBAS', () => void this.openTestLab())] : []) // TEMP: PRUEBAS
    ];
    this.communityBoard = new CommunityBoard();
    this.communityBoard.show();
    this.nowPlayingPlayer = new NowPlayingPlayer(this, 30, { permanent: true, settingKey: 'showNowPlayingMenu' });

    this.unsubscribeTrack = this.audio.onTrackChange((meta) => {
      if (!this.nowPlayingPlayer) return;
      this.nowPlayingPlayer.show(meta);
    });

    this.nav = new MenuNavigator(this, [...this.buttons, this.profileTray], { onMove: () => this.audio.playUiMove() });
    const anchorMusic = () => this.layoutMusic();
    const observer = new ResizeObserver(() => this.layout(this.scale.width, this.scale.height));
    observer.observe(this.communityBoard.musicSlot);
    const dpad = document.querySelector('#touch-controls .tc-dpad');
    if (dpad) observer.observe(dpad);
    const unsubscribeSettings = settings.onChange(key => {
      if (key !== 'showNowPlayingMenu') return;
      anchorMusic();
      if (settings.get(key)) this.nowPlayingPlayer.show(this.audio.getCurrentTrack());
    });
    bindResize(this, (w, h) => this.layout(w, h));
    if (this.audio.audioContext?.state === 'running') {
      startMusic();
    } else {
      this.input.keyboard!.once('keydown', startMusic);
      this.input.once('pointerdown', startMusic);
    }
    this.events.on('pause', () => this.communityBoard.hide());
    this.events.on('resume', () => {
      this.communityBoard.show();
      anchorMusic();
      this.nav.enabled = true;
      this.refreshProfileTray();
    });
    this.events.once('shutdown', () => {
      observer.disconnect();
      unsubscribeSettings();
      this.communityBoard.destroy();
      this.input.keyboard!.off('keydown', startMusic);
      this.input.off('pointerdown', startMusic);
      this.unsubscribeTrack?.();
      this.unsubscribeTrack = null;
      this.audio.destroy();
    });

    const loading = document.getElementById('game-loading');
    if (loading) {
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => loading.remove());
    }
  }

  createChoice(label: string, activate: () => void, iconId: string | null = null, highlight = false, nightmare = false): MenuChoice {
    const row = this.add.container(0, 0).setSize(310, 44) as MenuChoice;
    const hit = this.add.rectangle(0, 0, 310, 44).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
    const marker = this.add.rectangle(0, 0, 7, 7, nightmare ? 0xd94336 : MENU_TONES.AMBER).setOrigin(0, 0.5);
    const icon = iconId ? this.add.graphics() : null;
    const textX = iconId ? 48 : 22;
    const text = this.add.text(textX, 0, label, {
      fontFamily: FONT, fontSize: '22px', fontStyle: 'bold'
    }).setOrigin(0, 0.5);
    const badge = highlight
      ? this.add.text(textX + text.width + 12, 0, 'NUEVO', {
        fontFamily: FONT, fontSize: '11px', fontStyle: '900',
        color: MENU_TONES.STR.INK, backgroundColor: MENU_TONES.STR.AMBER,
        padding: { x: 5, y: 2 }
      }).setOrigin(0, 0.5)
      : null;
    row.add([hit, marker, ...(icon ? [icon] : []), text, ...(badge ? [badge] : [])]);
    row.setFocused = focused => {
      marker.setVisible(focused);
      const idleColor = nightmare ? '#c95346' : (highlight ? MENU_TONES.STR.AMBER : MENU_TONES.STR.MUTED);
      const focusColor = nightmare ? '#ff7466' : MENU_TONES.STR.IVORY;
      text.setColor(focused ? focusColor : idleColor);
      if (icon) {
        icon.clear();
        drawPixelIcon(icon, iconId!, 28, 0, 2, focused ? {} : { alpha: nightmare ? 0.85 : 0.6 });
      }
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

  refreshProfileTray() {
    const w = 324;
    const h = 66;
    const bestNormal = Number(SaveService.get(BEST_DISTANCE_KEY, '') || 0);
    const bestNightmare = getNightmareBestDistance();
    const best = Math.max(bestNormal, bestNightmare);
    const rank = getSurvivorRank(best);
    const app = PlayerProfile.getAppearance();
    const frac = rank.nextMeters
      ? Phaser.Math.Clamp((best - rank.minMeters) / Math.max(1, rank.nextMeters - rank.minMeters), 0, 1)
      : 1;

    this.profileBg.clear();
    this.profileBg.fillStyle(this.profileFocused ? 0x1f1a15 : 0x12100e, 0.92).fillRect(0, 0, w, h);
    this.profileBg.lineStyle(this.profileFocused ? 2 : 1, this.profileFocused ? MENU_TONES.AMBER : 0x423a2f, 0.95)
      .strokeRect(0, 0, w, h);
    // Amber corner ticks
    this.profileBg.fillStyle(MENU_TONES.AMBER, this.profileFocused ? 1 : 0.8);
    this.profileBg.fillRect(0, 0, 10, 2).fillRect(0, 0, 2, 10);
    this.profileBg.fillRect(w - 10, h - 2, 10, 2).fillRect(w - 2, h - 10, 2, 10);

    // Avatar frame (left) with warm backlit concrete tone so black hair pops
    this.profileBg.fillStyle(0x29241e, 1).fillRect(9, 9, 48, 48);
    this.profileBg.fillStyle(0x473f33, 0.38).fillRect(15, 13, 36, 38);
    this.profileBg.lineStyle(1, 0x4a4236, 1).strokeRect(9, 9, 48, 48);

    // Thin rank progress bar at bottom right
    const barX = 68;
    const barY = 53;
    const barW = 244;
    this.profileBg.fillStyle(0x211e1a, 1).fillRect(barX, barY, barW, 5);
    this.profileBg.fillStyle(MENU_TONES.AMBER, 0.92).fillRect(barX, barY, Math.round(barW * frac), 5);

    // Contoured pixel-art bust portrait
    this.profileAvatar.clear();
    drawProfileAvatar(this.profileAvatar, 33, 35, 2, app);

    this.profileName.setText(app.name);
    this.profileRank.setText(rank.title).setColor(rank.color);
    const showDual = isNightmareUnlocked() || bestNightmare > 0;
    const recordText = showDual
      ? `N ${Math.round(bestNormal).toLocaleString('es-ES')}m · P ${Math.round(bestNightmare).toLocaleString('es-ES')}m`
      : (bestNormal > 0 ? `RÉCORD  ${Math.round(bestNormal).toLocaleString('es-ES')} m` : 'SIN RÉCORD AÚN');
    this.profileRecord.setText(recordText);
    this.profileTag.setColor(this.profileFocused ? MENU_TONES.STR.AMBER : MENU_TONES.STR.MUTED);
  }

  async openTestLab() {
    if (!this.scene.get(SCENES.TEST_LAB)) {
      const { TestLabScene } = await import('./TestLabScene');
      if (!this.scene.isActive()) return;
      if (!this.scene.get(SCENES.TEST_LAB)) this.scene.add(SCENES.TEST_LAB, TestLabScene);
    }
    this.scene.start(SCENES.TEST_LAB);
  }

  layout(w: number, h: number) {
    const cover = Math.max(w / 320, h / 180);
    for (const layer of [this.room, this.lamp, this.alien]) {
      layer.setDisplaySize(320 * cover, 180 * cover).setPosition(w / 2, h / 2);
    }
    const touch = document.body.classList.contains('touch-game');
    const scale = Math.min(w / (touch ? 1280 : 1120), h / 720, 1.45);
    const canvas = this.game.canvas.getBoundingClientRect();
    const dpad = touch ? document.querySelector('#touch-controls .tc-dpad')?.getBoundingClientRect() : undefined;
    const padRight = dpad?.width && canvas.width ? (dpad.right - canvas.left) * w / canvas.width : 0;
    const x = Math.round(touch ? Math.max(h * 0.49, padRight + 15 * scale) : w * 0.105);
    const y = Math.round(h * (touch ? 0.13 : 0.17));
    this.kicker.setPosition(x, y).setScale(scale);
    this.title.setPosition(x, y + 40 * scale).setScale(scale);
    const rowStep = this.buttons.length > 5 ? 37 : 44;
    const firstRow = y + 165 * scale;
    this.buttons.forEach((row, i) => row.setPosition(x, firstRow + rowStep * i * scale).setScale(scale));
    const lastRow = firstRow + rowStep * (this.buttons.length - 1) * scale;
    this.profileTray.setPosition(x, touch ? lastRow + 60 * scale : h - 86 * scale).setScale(scale);
    this.layoutMusic();
  }

  layoutMusic() {
    const slot = this.communityBoard.musicSlot;
    slot.hidden = !settings.get('showNowPlayingMenu');
    const rect = slot.getBoundingClientRect();
    const canvas = this.game.canvas.getBoundingClientRect();
    if (!rect.width || !canvas.width || !canvas.height) return;
    const xScale = this.scale.width / canvas.width;
    const yScale = this.scale.height / canvas.height;
    this.nowPlayingPlayer.setAnchor(
      (rect.left - canvas.left) * xScale, (rect.top - canvas.top) * yScale, rect.width * xScale / 296
    );
  }

  update(_time: number, delta: number) {
    this.nowPlayingPlayer.update(delta);
    this.elapsed += Math.min(delta, 100);
    const phase = this.elapsed % 9700;
    const flicker = settings.get('flashes');
    const reveal = flicker && phase >= 7720 && phase < 8090;
    const dim = flicker && ((phase >= 7400 && phase < 7720) || (phase >= 8090 && phase < 8400));
    this.lamp.setAlpha(dim ? 0.12 : reveal ? 0.73 : 0.92);
    this.alien.setVisible(reveal);
  }
}
