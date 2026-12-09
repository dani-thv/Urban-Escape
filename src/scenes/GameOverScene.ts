import { SCENES } from '@core/SceneKeys';
import { SaveService } from '@core/SaveService';
import Phaser from 'phaser';
import { ASSET_KEYS } from '../config/GameConfig';
import { settings } from '../config/Settings';
import { AudioManager } from '@systems/audio/AudioManager';
import { FONT, MENU_TONES, bindResize, createComicButton, drawPanel, MenuNavigator, type ComicButton } from '@ui/common/UiKit';
import { TentacleCapture, CAPTURE_OPEN_MS, CAPTURE_REVEAL_MS, CAPTURE_RESULTS_MS, CAPTURE_BREATHS, CAPTURE_HEARTBEATS } from '@ui/vfx/TentacleCapture';
import { UndergroundCapture, DRAG_SCARE_MS, DRAG_RESULTS_MS } from '@ui/vfx/UndergroundCapture';
import { StreetCrash, CRASH_SCARE_MS, CRASH_RESULTS_MS, CRASH_LAMP_OUTAGES } from '@ui/vfx/StreetCrash';
import { AlienDeath, ALIEN_DEATHS } from '@ui/vfx/AlienDeath';
import { HomunculusDeath, HOMUNCULUS_DEATHS } from '@ui/vfx/HomunculusDeath';
import { formatMeters, saveEndlessStats } from '../config/EndlessConfig';
import { saveNightmareBestDistance, saveNightmareEndlessStats } from '@config/NightmareConfig';
import { BEST_DISTANCE_KEY, publishCommunityProfile } from '@core/Community';
import { Achievements } from '@systems/progression/Achievements';
import type { Pistol } from '@systems/combat/Pistol';

export interface GameOverData {
  reason: string;
  distance: number;
  time: number;
  lane: number;
  health: number;
  weapon: Pistol['id'];
  golden: boolean;
  cycle?: number;
  bossesDefeated?: number;
  nightmare?: boolean;
}

const homunculusDeaths: Partial<Record<string, typeof HOMUNCULUS_DEATHS[keyof typeof HOMUNCULUS_DEATHS]>> = HOMUNCULUS_DEATHS;
const alienDeaths: Partial<Record<string, { title: string; end: number; cues: [number, string][] }>> = ALIEN_DEATHS;

export class GameOverScene extends Phaser.Scene {
  declare leaving: boolean;
  declare capture: TentacleCapture | UndergroundCapture | StreetCrash | AlienDeath | HomunculusDeath | null;
  declare clawsLeft: Phaser.GameObjects.Sprite | null;
  declare clawsRight: Phaser.GameObjects.Sprite | undefined;
  declare audio: AudioManager;
  declare bg: Phaser.GameObjects.Rectangle;
  declare redFlash: Phaser.GameObjects.Rectangle;
  declare resultsContainer: Phaser.GameObjects.Container;
  declare nav: MenuNavigator;
  declare restartBtn: ComicButton;
  declare menuBtn: ComicButton;
  declare cycleReached: number;
  declare bossesDefeated: number;
  declare nightmareMode: boolean;

  constructor() {
    super(SCENES.GAME_OVER);
  }

  create(data: GameOverData) {
    this.leaving = false;
    this.capture = null;
    this.clawsLeft = null;
    const tentacles = data.reason === 'tentacles';
    const dragged = data.reason === 'underground';
    const scrap = data.reason === 'scrap';
    const homunculus = homunculusDeaths[data.reason];
    const alienDeath = alienDeaths[data.reason];
    const resultsDelay = homunculus?.duration ?? alienDeath?.end ??
      (scrap ? CRASH_RESULTS_MS : dragged ? DRAG_RESULTS_MS : tentacles ? CAPTURE_RESULTS_MS : 450);
    const distanceMeters = Math.floor(data.distance || 0);
    const timeSeconds = Math.floor(data.time || 0);
    const cycleReached = Math.max(1, Math.floor(data.cycle || 1));
    const bossesDefeated = Math.max(0, Math.floor(data.bossesDefeated || 0));
    this.nightmareMode = Boolean(data.nightmare);
    if (this.nightmareMode) {
      saveNightmareEndlessStats(cycleReached, bossesDefeated);
    } else {
      saveEndlessStats(cycleReached, bossesDefeated);
    }
    this.cycleReached = cycleReached;
    this.bossesDefeated = bossesDefeated;

    // Personal best (stored separately for Normal vs Nightmare)
    let previousBest = 0;
    let isRecord = false;
    let displayBest = distanceMeters;
    if (this.nightmareMode) {
      const nm = saveNightmareBestDistance(distanceMeters);
      previousBest = nm.previousBest;
      isRecord = nm.isRecord;
      displayBest = nm.best;
    } else {
      previousBest = Number(SaveService.get(BEST_DISTANCE_KEY, '') || 0);
      isRecord = distanceMeters > previousBest;
      if (isRecord) {
        try { SaveService.set(BEST_DISTANCE_KEY, String(distanceMeters)); } catch { /* ignore */ }
      }
      displayBest = isRecord ? distanceMeters : previousBest;
    }
    publishCommunityProfile(0);
    Achievements.notify('run_end', {
      distance: distanceMeters,
      time: timeSeconds,
      isRecord,
      previousBest
    });

    this.audio = new AudioManager(this);

    // 1. Dark background
    this.bg = this.add.rectangle(0, 0, 10, 10, MENU_TONES.INK).setOrigin(0);

    if (homunculus) {
      this.capture = new HomunculusDeath(this, data.reason === 'homunculus-acid', settings.get('screenShake'));
    } else if (alienDeath) {
      this.capture = new AlienDeath(this, { ...data, reason: data.reason as keyof typeof ALIEN_DEATHS, screenShake: settings.get('screenShake') });
      for (const [offset, cue] of alienDeath.cues) {
        this.time.delayedCall(offset, () => this.audio.playAlienCue(cue));
      }
    } else if (scrap) {
      this.capture = new StreetCrash(this, {
        lane: data.lane, flashes: settings.get('flashes'), screenShake: settings.get('screenShake')
      });
      this.audio.playPistolCue('collapse');
      this.time.delayedCall(180, () => this.audio.playCrashStun());
      this.time.delayedCall(1040, () => this.audio.playCaptureBreath(0.43));
      this.time.delayedCall(2240, () => this.audio.playCaptureBreath(0.53));
      this.time.delayedCall(4620, () => this.audio.playCaptureBreath(0.68));
      if (settings.get('flashes')) {
        for (const [off, on] of CRASH_LAMP_OUTAGES) {
          this.time.delayedCall(off, () => this.audio.playPistolCue('empty'));
          this.time.delayedCall(on, () => this.audio.playPistolCue('metal'));
        }
      }
      this.time.delayedCall(CRASH_SCARE_MS, () => this.playCaptureImpact());
    } else if (dragged) {
      this.capture = new UndergroundCapture(this);
      this.audio.playSlimeImpact();
      for (const [cue, strain] of [[400, 0.55], [1010, 0.65], [1910, 0.95], [2640, 0.72]]) {
        this.time.delayedCall(cue, () => this.audio.playTentacleStrain(strain));
      }
      for (const [cue, panic] of [[260, 0.5], [950, 0.8], [1640, 1]]) {
        this.time.delayedCall(cue, () => this.audio.playCaptureBreath(panic));
      }
      this.time.delayedCall(DRAG_SCARE_MS, () => this.playCaptureImpact());
    } else if (tentacles) {
      this.capture = new TentacleCapture(this, data.health);
      CAPTURE_BREATHS.forEach((cue, index) => {
        this.time.delayedCall(cue, () => this.audio.playCaptureBreath(index / (CAPTURE_BREATHS.length - 1)));
      });
      CAPTURE_HEARTBEATS.forEach(cue => {
        this.time.delayedCall(cue, () => this.audio.playHeartbeat(cue < CAPTURE_REVEAL_MS ? 0.24 : 0.15));
      });
      for (const [cue, strain] of [[420, 0.4], [1440, 0.65], [CAPTURE_OPEN_MS, 1]]) {
        this.time.delayedCall(cue, () => this.audio.playTentacleStrain(strain));
      }
      this.time.delayedCall(CAPTURE_REVEAL_MS, () => this.playCaptureImpact());
    } else {
      this.clawsLeft = this.add.sprite(0, 0, ASSET_KEYS.SHEETS.CLAWS, 0).setDepth(50).setOrigin(0, 0.5);
      this.clawsRight = this.add.sprite(0, 0, ASSET_KEYS.SHEETS.CLAWS, 0).setFlipX(true).setDepth(50).setOrigin(1, 0.5);
      this.clawsLeft.play('claws_grab');
      this.clawsRight.play('claws_grab');
      this.clawsLeft.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        this.tweens.add({ targets: [this.clawsLeft, this.clawsRight], alpha: 0.85, duration: 450 });
      });
    }

    this.redFlash = this.add.rectangle(0, 0, 10, 10, 0x63352b, 0).setOrigin(0).setDepth(56);
    if (!this.capture && !homunculus) this.playCaptureImpact();

    // 5. Results card (fades in after the claw grab)
    this.resultsContainer = this.add.container(0, 0).setAlpha(0).setDepth(100);
    const title = homunculus?.title ?? alienDeath?.title ??
      (scrap ? 'CHOCASTE CON LA CHATARRA' : 'LNX TE ATRAPÓ');
    this.createResultsUI(distanceMeters, timeSeconds, displayBest, isRecord, title);

    this.time.delayedCall(resultsDelay, () => {
      this.tweens.add({ targets: this.resultsContainer, alpha: 1, duration: 400, ease: 'Cubic.easeOut' });
    });

    // 6. Keyboard / gamepad / mouse navigation (R restarts directly)
    this.nav = new MenuNavigator(this, [this.restartBtn, this.menuBtn], {
      onBack: () => this.gotoMenu(),
      onMove: () => this.audio.playUiMove()
    });
    const retry = () => { if (this.nav.enabled) this.restartGame(); };
    this.input.keyboard!.on('keydown-R', retry);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard!.off('keydown-R', retry);
      this.audio.destroy();
    });

    // Short input lock so a jump key held at the moment of death does not skip this screen
    this.nav.enabled = false;
    this.time.delayedCall(resultsDelay + (this.capture ? 320 : 150), () => { this.nav.enabled = true; });

    bindResize(this, (w, h) => this.layout(w, h));
  }

  playCaptureImpact() {
    this.audio.playClawCatch();
    if (settings.get('screenShake')) this.cameras.main.shake(360, 0.018);
    if (settings.get('flashes')) {
      this.redFlash.setAlpha(0.28);
      this.tweens.add({ targets: this.redFlash, alpha: 0, duration: 370 });
    }
  }

  update(_time: number, delta: number) {
    this.capture?.update(delta);
  }

  layout(w: number, h: number) {
    const cx = w / 2;
    const cy = h / 2;
    const s = Math.min(w / 640, h / 650, 1.5);

    this.bg.setSize(w, h);
    this.redFlash.setSize(w, h);
    const bleed = Math.ceil(Math.max(w, h) * 0.035);
    if (this.capture) {
      this.capture.resize(w, h);
    } else if (this.clawsLeft) {
      this.clawsLeft.setPosition(-bleed, cy).setDisplaySize(cx + bleed * 2, h + bleed * 2);
      this.clawsRight!.setPosition(w + bleed, cy).setDisplaySize(cx + bleed * 2, h + bleed * 2);
    }
    this.resultsContainer.setPosition(cx, cy).setScale(s);
  }

  createResultsUI(distance: number, time: number, best: number, isRecord: boolean, reasonTitle: string) {
    const card = this.add.graphics();
    drawPanel(card, 0, 0, 480, 504);

    const skull = this.add.graphics();
    const pixels = [
      '...######...', '..########..', '.##########.', '############',
      '##...##...##', '##...##...##', '.####..####.', '..########..',
      '...#.#.#....', '...#####....'
    ];
    skull.fillStyle(this.nightmareMode ? 0xd94336 : MENU_TONES.AMBER, 1);
    pixels.forEach((line, y) => [...line].forEach((pixel, x) => {
      if (pixel === '#') skull.fillRect(x * 5 - 30, y * 5 - 220, 5, 5);
    }));

    const modeTag = this.nightmareMode
      ? this.add.text(0, -162, 'MODO PESADILLA', {
        fontFamily: FONT, fontSize: '12px', fontStyle: '900', color: '#ff6e5e'
      }).setOrigin(0.5)
      : null;

    const title = this.add.text(0, -132, reasonTitle, {
      fontFamily: FONT, fontSize: reasonTitle.length > 17 ? '26px' : '32px', fontStyle: 'bold', color: MENU_TONES.STR.IVORY
    }).setOrigin(0.5);

    const distLabel = this.add.text(0, -75, 'DISTANCIA RECORRIDA', {
      fontFamily: FONT, fontSize: '14px', color: MENU_TONES.STR.MUTED
    }).setOrigin(0.5);
    const distVal = this.add.text(0, -35, formatMeters(distance), {
      fontFamily: FONT, fontSize: '42px', fontStyle: 'bold', color: this.nightmareMode ? '#ff6e5e' : MENU_TONES.STR.AMBER
    }).setOrigin(0.5);
    const timeVal = this.add.text(0, 14, `Tiempo   ${time} s  ·  Ciclo ${this.cycleReached ?? 1}  ·  Jefes ${this.bossesDefeated ?? 0}`, {
      fontFamily: FONT, fontSize: '15px', color: MENU_TONES.STR.MUTED
    }).setOrigin(0.5);
    const recordLabel = this.nightmareMode
      ? (isRecord ? 'NUEVO RÉCORD PESADILLA' : `Récord Pesadilla   ${formatMeters(best)}`)
      : (isRecord ? 'NUEVO RÉCORD' : `Récord   ${formatMeters(best)}`);
    const bestVal = this.add.text(0, 53, recordLabel, {
      fontFamily: FONT, fontSize: '16px',
      color: isRecord ? (this.nightmareMode ? '#ff6e5e' : MENU_TONES.STR.AMBER) : MENU_TONES.STR.MUTED
    }).setOrigin(0.5);

    this.restartBtn = createComicButton(this, 0, 124, 'REINTENTAR [R]', null, () => this.restartGame(), { width: 336, height: 46, fontSize: 16 });
    this.menuBtn = createComicButton(this, 0, 184, 'MENÚ PRINCIPAL [ESC]', null, () => this.gotoMenu(), { width: 336, height: 46, fontSize: 16 });
    this.resultsContainer.add([card, skull, ...(modeTag ? [modeTag] : []), title, distLabel, distVal, timeVal, bestVal, this.restartBtn, this.menuBtn]);
  }

  restartGame() {
    if (this.leaving) return;
    this.leaving = true;
    this.audio.playUiMove();
    this.scene.start(SCENES.GAME, { tutorial: false, nightmare: this.nightmareMode });
  }

  gotoMenu() {
    if (this.leaving) return;
    this.leaving = true;
    this.audio.playUiMove();
    this.scene.start(SCENES.MENU);
  }
}
