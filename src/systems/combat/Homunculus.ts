import type Phaser from 'phaser';
import type { PlayerState } from '@entities/PlayerState';
import type { SpawnerSystem } from '@systems/world/SpawnerSystem';
import type { ChaseSystem } from '@systems/world/ChaseSystem';
import type { RunUpgrades } from '@systems/progression/RunUpgrades';
import type { AudioManager } from '@systems/audio/AudioManager';
import type { Pistol } from '@systems/combat/Pistol';
import type { InputManager } from '@input/InputManager';
import type { StreetSupply } from '@entities/StreetSupply';
import type { AlienCombat } from './AlienCombat';
import type { Grenade } from './Grenade';
import type { RoadTools } from './RoadTools';
import { BOSS_CONFIG as BOSS, type BossAttack, type BossStep } from '@config/BossConfig';
import { ENDLESS_CONFIG, getBossCycleScaling } from '@config/EndlessConfig';
import { NIGHTMARE_TUNING, unlockNightmare } from '@config/NightmareConfig';
import { playNightmareUnlockOverlay } from '@ui/vfx/NightmareOverlays';
import { GAME_CONSTANTS as WORLD, VIEW } from '@config/GameConfig';
import { MONSTER_CONFIG } from '@config/GameplayBalance';
import { settings } from '@config/Settings';
import { OBJECT_TYPES } from '@entities/WorldObject';
import { AMMO } from '@entities/StreetSupply';
import { PerspectiveEngine } from '@systems/world/PerspectiveEngine';
import { Achievements } from '@systems/progression/Achievements';
import { Almanac } from '@systems/progression/Almanac';
import { PlayerProfile } from '@systems/progression/PlayerProfile';
import {
  drawBloodSplatters,
  drawBossGibs,
  drawEarthquakeCraterBack,
  drawEarthquakeCraterFront,
  drawExposedOrgan,
  drawFleshParkourObstacle,
  drawGrappleHands,
  drawGroundSweep,
  drawGroundSweepTelegraph,
  drawHomunculusAcid,
  drawHomunculusArm,
  drawHomunculusBody,
  drawLnxRetreatIntro,
  drawOrganLaneVeins,
  spawnBloodBurst,
  spawnBossExplosionGibs,
  updateBloodSplatters,
  updateBossGibs,
  type BloodSplatter,
  type BossGib
} from '@ui/art/HomunculusArt';

interface HomunculusScene extends Phaser.Scene {
  playerState: PlayerState;
  spawnerSystem: SpawnerSystem;
  chaseSystem: ChaseSystem;
  upgrades: RunUpgrades;
  audioManager: AudioManager;
  pistol: Pistol;
  inputManager: InputManager;
  alienCombat: AlienCombat;
  roadTools: RoadTools;
  grenade: Grenade;
  isGameOver: boolean;
  tutorialMode: boolean;
  flash(duration: number, red: number, green: number, blue: number): void;
  triggerGameOver(reason: string): void;
  showCycleAlert?(cycle: number): void;
}

type BossState = 'idle' | 'intro' | 'collapse' | 'grapple' | 'exposed' | 'ready' |
  'grab-warning' | 'parkour' | 'approach' | 'warning' | 'impact' | 'transform' |
  'return' | 'parkour-exit' | 'settle';

const OBSTACLES = { car: OBJECT_TYPES.CAR, duck: OBJECT_TYPES.FOOD_STAND_DUCK, jump: OBJECT_TYPES.BARRIER_JUMP };
const INTRO = BOSS.emergence;
const ease = (value: number, start: number, end: number) => {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
};

export class Homunculus {
  declare scene: HomunculusScene;
  declare ink: Phaser.GameObjects.Graphics;
  declare state: BossState;
  declare attack: BossAttack;
  declare pattern: BossStep[];
  declare lanes: number[];
  declare box: StreetSupply | null;
  declare scaling: ReturnType<typeof getBossCycleScaling>;
  declare age: number;
  declare approachDepth: number;
  declare cycle: number;
  declare cycleNumber: number;
  declare defeatedCount: number;
  declare nextSpawnMeters: number;
  declare cues: number;
  declare duration: number;
  declare gripLeft: number;
  declare grabsRemaining: number;
  declare hitFlash: number;
  declare organRecoil: number;
  declare bloodSplatters: BloodSplatter[];
  declare bossGibs: BossGib[];
  declare exploded: boolean;
  declare lastWeakPos: { x: number; y: number };
  declare collapseBursts: number;
  declare hp: number;
  declare index: number;
  declare mirror: number;
  declare sequenceDamage: number;
  declare squeezeAt: number;
  declare tier: number;
  declare weakLane: number;
  declare acidHit: boolean;
  declare captureUsed: boolean;
  declare clean: boolean;
  declare spitPlayed: boolean;
  declare used: boolean;
  declare wasManual: boolean;
  declare wasPursued: boolean;

  constructor(scene: HomunculusScene) {
    this.scene = scene;
    this.ink = scene.add.graphics().setDepth(18).setVisible(false);
    this.used = false;
    this.state = 'idle';
    this.cycleNumber = 0;
    this.defeatedCount = 0;
    this.nextSpawnMeters = ENDLESS_CONFIG.firstBossMeters;
    this.scaling = getBossCycleScaling(1);
    this.bloodSplatters = [];
    this.bossGibs = [];
    this.exploded = false;
    this.organRecoil = 0;
    this.lastWeakPos = { x: VIEW.cx, y: VIEW.height * 0.45 };
    this.collapseBursts = 0;
  }

  get active() { return this.state !== 'idle'; }
  get cinematic() { return this.state === 'intro' || this.state === 'collapse'; }
  get captive() { return this.state === 'grapple'; }
  get targetable() { return this.state === 'exposed'; }
  get targetDepth() { return BOSS.targetDepth; }
  get phase() { return BOSS.phases[this.tier]; }
  get maxHp() { return Math.round(this.phase.hp * (this.scaling?.hpMultiplier ?? 1)); }
  get lane() { return Math.max(-1, Math.min(1, Math.round(this.scene.playerState.playerX / WORLD.LANE_WIDTH))); }

  start(entry: string | number = 'intro') {
    const { chaseSystem: chase, spawnerSystem, alienCombat, roadTools, grenade, pistol, audioManager } = this.scene;
    this.used = true;
    if (!this.scene.tutorialMode) Almanac.discover('homunculus', { tutorial: false });
    this.wasPursued = chase.pursuit;
    this.wasManual = spawnerSystem.manualMode;
    chase.pursuit = false;
    chase.monsterDistance = MONSTER_CONFIG.maxLead;
    chase.shortcutTimer = 0;
    chase.updateFissure(false, 0);
    spawnerSystem.resetRoad();
    spawnerSystem.manualMode = true;
    alienCombat.reset();
    roadTools.clear();
    grenade.clear();
    pistol.hide();
    audioManager.stopAmbient();
    this.ink.setVisible(true);
    this.cycleNumber += 1;
    const isNightmare = Boolean(this.scene.chaseSystem?.nightmare);
    const baseScaling = getBossCycleScaling(this.cycleNumber + (isNightmare ? NIGHTMARE_TUNING.bossCycleOffset : 0));
    this.scaling = isNightmare
      ? {
          ...baseScaling,
          hpMultiplier: baseScaling.hpMultiplier * NIGHTMARE_TUNING.bossHpScale,
          warningScale: Math.max(0.56, baseScaling.warningScale * NIGHTMARE_TUNING.bossWarningScale),
          exposureScale: Math.max(0.62, baseScaling.exposureScale * NIGHTMARE_TUNING.bossExposureScale)
        }
      : baseScaling;
    this.tier = entry === 'intro' ? 0 : Number(entry) - 1;
    this.hp = this.maxHp;
    this.cycle = 0;
    this.cues = 0;
    this.hitFlash = 0;
    this.organRecoil = 0;
    this.bloodSplatters = [];
    this.bossGibs = [];
    this.exploded = false;
    this.collapseBursts = 0;
    this.captureUsed = false;
    this.grabsRemaining = 1 + this.scaling.extraGrabs;
    this.box = null;
    this.scene.inputManager.flush();
    if (entry === 'intro') {
      if (this.cycleNumber === 1) {
        this.enter('intro', BOSS.intro);
      } else {
        this.enter('intro', ENDLESS_CONFIG.shortIntroDuration);
        this.scene.showCycleAlert?.(this.cycleNumber);
      }
    }
    else this.beginFight();
  }

  enter(state: BossState, duration: number) {
    this.state = state;
    this.age = 0;
    this.duration = duration;
  }

  beginFight() {
    this.scene.audioManager.startMusic('boss');
    this.scene.audioManager.bossPhase = this.tier + 1;
    this.enter('ready', BOSS.opening);
    this.scene.inputManager.flush();
  }

  nextPattern() {
    if (this.tier === 2 && this.grabsRemaining > 0 && (!this.captureUsed || Math.random() < 0.45)) {
      this.captureUsed = true;
      this.grabsRemaining -= 1;
      this.scene.audioManager.playBossCue('grab-warning');
      this.enter('grab-warning', BOSS.capture.warning * (this.scaling?.warningScale ?? 1));
      return;
    }
    const count = this.phase.patterns.length;
    this.pattern = this.phase.patterns[this.cycle % count];
    this.mirror = Math.floor(this.cycle / count) % 2 === 0 ? 1 : -1;
    this.cycle++;
    this.index = 0;
    this.clean = true;
    this.sequenceDamage = this.scene.chaseSystem.lastDamage;
    if (this.tier >= 1) this.startParkour();
    else this.startAttack();
  }

  startParkour() {
    const { chaseSystem, spawnerSystem } = this.scene;
    const speed = Math.max(chaseSystem.playerSpeed, chaseSystem.baseSpeedAt(chaseSystem.totalDistanceMeters) * 1.16);
    const lanes = [-1, 0, 1];
    const count = (this.tier === 2 ? 4 : 3) + (this.scaling?.parkourExtraRows ?? 0);
    let lane = this.lane;
    let posture: 'duck' | 'jump' = Math.random() < 0.5 ? 'duck' : 'jump';
    for (let row = 0; row < count; row++) {
      if (row > 0) {
        const adjacent = lanes.filter(candidate => Math.abs(candidate - lane) === 1);
        lane = adjacent[Math.floor(Math.random() * adjacent.length)];
        posture = posture === 'duck' ? 'jump' : 'duck';
      }
      this.approachDepth = WORLD.COLLISION_Z_THRESHOLD + speed * (BOSS.parkourLead + row * BOSS.parkourGap);
      for (const candidate of lanes) {
        const type = candidate === lane ? posture : 'car';
        spawnerSystem.spawnObject(OBSTACLES[type], candidate, this.approachDepth).homunculus = type;
      }
    }
    this.enter('parkour', Infinity);
  }

  grabPlayer() {
    const { pistol, roadTools, grenade, audioManager } = this.scene;
    roadTools.clear();
    grenade.clear();
    this.gripLeft = BOSS.capture.rounds + (this.scaling?.captureRoundsExtra ?? 0);
    this.squeezeAt = BOSS.capture.firstSqueeze;
    const needed = this.gripLeft - pistol.rounds - pistol.reserve;
    if (needed > 0) pistol.collect(needed);
    this.enter('grapple', Infinity);
    audioManager.playBossCue('grab');
    this.squeeze(Math.round(BOSS.capture.initialDamage * (this.scaling?.damageMultiplier ?? 1)));
  }

  squeeze(amount: number) {
    const { chaseSystem, audioManager } = this.scene;
    chaseSystem.takeDamage(amount, 0);
    audioManager.playHit();
    this.scene.flash(170, 112, 32, 24);
    if (chaseSystem.health <= 0) this.scene.triggerGameOver('homunculus-slam');
  }

  shootGrip(weapon: string) {
    if (!this.captive) return;
    this.gripLeft--;
    this.hitFlash = 0.22;
    this.organRecoil = 1;
    const isShotgun = weapon === 'shotgun';
    spawnBloodBurst(this.bloodSplatters, VIEW.cx, VIEW.height * 0.48, isShotgun ? 24 : 16, isShotgun ? 1.4 : 1.2);
    this.scene.audioManager.playBossCue('organ-hit');
    if (this.gripLeft > 0) return;
    this.scene.audioManager.playAlienCue('release');
    this.enter('ready', 0.85);
  }

  startAttack() {
    const step = this.pattern[this.index];
    this.attack = step.attack;
    this.lanes = step.lanes.map(lane => lane * this.mirror);
    if (step.approach) {
      const speed = Math.max(200, this.scene.chaseSystem.playerSpeed);
      this.approachDepth = Math.min(WORLD.SPAWN_Z, WORLD.COLLISION_Z_THRESHOLD + speed * BOSS.obstacleLead);
      for (const [type, lane] of step.approach) {
        this.scene.spawnerSystem.spawnObject(OBSTACLES[type], lane * this.mirror, this.approachDepth);
      }
      this.enter('approach', Infinity);
      return;
    }
    this.startWarning();
  }

  startWarning() {
    this.spitPlayed = false;
    this.scene.audioManager.playBossCue(this.attack, true);
    this.enter('warning', this.phase.warning * (this.scaling?.warningScale ?? 1));
  }

  resolveAttack() {
    this.scene.audioManager.playBossCue(this.attack);
    if (this.attack === 'low') {
      this.scene.audioManager.playRoadCrack(0);
      if (settings.get('screenShake')) this.scene.cameras.main.shake(260, 0.009);
    } else if (this.attack === 'slam' && settings.get('screenShake')) {
      this.scene.cameras.main.shake(180, 0.007);
    }
    this.acidHit = false;
    this.enter('impact', this.attack === 'acid' ? 1.25 : 0.92);
    if (this.attack !== 'acid' && this.attack !== 'whip') this.checkAttack();
  }

  checkAttack() {
    const { playerState: player, upgrades, chaseSystem: chase, audioManager, roadTools } = this.scene;
    const sweepLane = Math.max(-1, Math.min(1, Math.floor(this.age / 0.16) - 1)) * this.mirror;
    const acid = this.attack === 'acid';
    const lateral = player.playerX / WORLD.LANE_WIDTH;
    const inZone = acid ? this.lanes.some(lane => Math.abs(lateral - lane) <= BOSS.acidRadius) :
      this.attack === 'whip' ? this.lane === sweepLane : this.lanes.includes(this.lane);
    if (this.acidHit || !inZone) return;
    if (this.attack === 'whip' && player.isDucking && player.duckFactor >= 0.5) return;
    if (this.attack === 'low' && (player.jumpHeight >= 46 || roadTools.aboveTraffic)) return;
    if (this.attack === 'acid' && (player.jumpHeight >= 40 || roadTools.aboveTraffic)) return;
    if (upgrades.parrying || player.isInvulnerable()) return;
    this.acidHit = true;
    this.clean = false;
    player.setInvulnerable(upgrades.impactGrace);
    chase.takeDamage(Math.round(BOSS.damage[this.attack] * (this.scaling?.damageMultiplier ?? 1)), 0);
    audioManager.playHit();
    if (acid) this.scene.flash(220, 49, 111, 30);
    else this.scene.flash(200, 111, 22, 17);
    if (chase.health <= 0) this.scene.triggerGameOver(acid ? 'homunculus-acid' : 'homunculus-slam');
  }

  expose() {
    const { pistol, spawnerSystem } = this.scene;
    this.weakLane = this.lane;
    const onRoad = this.box && spawnerSystem.getActiveObjects().includes(this.box) && !this.box.collected;
    const tookDamage = this.sequenceDamage !== this.scene.chaseSystem.lastDamage;
    if (!onRoad && ((this.clean && !tookDamage) || pistol.rounds + pistol.reserve <= 2)) {
      this.box = spawnerSystem.spawnObject(AMMO, this.weakLane, 480);
    }
    this.enter('exposed', this.phase.exposure * (this.scaling?.exposureScale ?? 1));
  }

  hit(damage: number, weapon: string) {
    if (!this.targetable || damage <= 0) return;
    this.hp = Math.max(0, this.hp - damage);
    this.hitFlash = 0.22;
    this.organRecoil = 1;
    const isShotgun = weapon === 'shotgun';
    spawnBloodBurst(
      this.bloodSplatters,
      this.lastWeakPos.x,
      this.lastWeakPos.y,
      isShotgun ? 24 : 15,
      isShotgun ? 1.35 : 1.0
    );
    if (this.hp > 0) {
      this.scene.audioManager.playBossCue('organ-hit');
      return;
    }
    this.scene.spawnerSystem.getActiveObjects().filter(object => object.type !== AMMO)
      .forEach(object => {
        Object.assign(object, { collected: true });
        if ('sprite' in object) object.sprite?.setVisible(false);
      });
    if (this.tier === BOSS.phases.length - 1) {
      this.defeatedCount += 1;
      this.nextSpawnMeters = this.scene.chaseSystem.totalDistanceMeters + ENDLESS_CONFIG.bossIntervalMeters;
      if (!this.scene.tutorialMode) {
        Achievements.notify('boss_defeated', { tutorial: false, count: this.defeatedCount, cycle: this.cycleNumber });
        PlayerProfile.recordBossDefeat();
        if (unlockNightmare()) {
          this.scene.time.delayedCall(Math.round(BOSS.collapse * 720), () => {
            if (this.scene && !this.scene.isGameOver) playNightmareUnlockOverlay(this.scene);
          });
        }
      }
      this.scene.audioManager.stopMusic();
      this.scene.audioManager.playBossCue('collapse');
      spawnBloodBurst(this.bloodSplatters, this.lastWeakPos.x, this.lastWeakPos.y, 24, 1.3);
      if (settings.get('screenShake')) this.scene.cameras.main.shake(320, 0.008);
      this.collapseBursts = 0;
      this.exploded = false;
      this.bossGibs = [];
      this.scene.pistol.hide();
      this.enter('collapse', BOSS.collapse);
    } else {
      spawnBloodBurst(this.bloodSplatters, this.lastWeakPos.x, this.lastWeakPos.y, 28, 1.35);
      if (settings.get('screenShake')) this.scene.cameras.main.shake(320, 0.009);
      this.enter('transform', BOSS.transform);
      this.scene.audioManager.playBossCue('organ-rupture');
    }
  }

  finish() {
    const { chaseSystem: chase, spawnerSystem, upgrades, audioManager } = this.scene;
    this.ink.clear().setVisible(false);
    spawnerSystem.resumeFromTunnel();
    spawnerSystem.surfaceSafeTime = chase.elapsedTime + BOSS.returnGrace;
    spawnerSystem.safeUntil = spawnerSystem.progress + BOSS.returnGrace * spawnerSystem.peakSpeed(spawnerSystem.progress);
    spawnerSystem.encounters.delayUntil(spawnerSystem.surfaceSafeTime);
    spawnerSystem.manualMode = this.wasManual;
    upgrades.nextOffer = ENDLESS_CONFIG.reward.triggerBonusOffer
      ? spawnerSystem.surfaceSafeTime + 0.5
      : Math.max(upgrades.nextOffer, spawnerSystem.surfaceSafeTime);
    chase.health = Math.min(chase.maxHealth, chase.health + ENDLESS_CONFIG.reward.healthRestore(this.cycleNumber));
    this.scene.pistol?.collect(ENDLESS_CONFIG.reward.ammoRestore(this.cycleNumber));
    this.enter('return', BOSS.returnGrace);
    audioManager.stopMusic();
    audioManager.startAmbient(false);
    this.scene.inputManager.flush();
  }

  update(dt: number, travel = 0) {
    if (!this.active) return;
    this.age += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.organRecoil = Math.max(0, this.organRecoil - dt * 5.2);
    updateBloodSplatters(this.bloodSplatters, dt);
    updateBossGibs(this.bossGibs, dt);
    if (this.state === 'approach' || this.state === 'parkour') {
      this.approachDepth -= travel;
      if (this.approachDepth <= WORLD.DESPAWN_Z) {
        this.enter(this.state === 'parkour' ? 'parkour-exit' : 'settle', BOSS.obstacleRecovery);
      }
      return;
    }
    if (this.captive) {
      if (this.age >= this.squeezeAt) {
        this.squeezeAt += BOSS.capture.interval;
        this.squeeze(BOSS.capture.squeezeDamage);
      }
      return;
    }
    if (this.state === 'warning' && this.attack === 'acid' && !this.spitPlayed &&
        this.age >= this.duration - BOSS.acidFlight) {
      this.spitPlayed = true;
      this.scene.audioManager.playBossCue('spit');
    }
    if (this.state === 'intro') {
      if (this.age >= 0.55 && this.cues < 1) {
        this.cues = 1;
        this.scene.audioManager.playBossCue('lnx-retreat');
      }
      if (this.age >= INTRO.fracture && this.cues < 2) {
        this.cues = 2;
        this.scene.audioManager.playBossCue('fracture');
        if (settings.get('screenShake')) this.scene.cameras.main.shake(950, 0.0085);
      }
      if (this.age >= INTRO.grip && this.cues < 3) {
        this.cues = 3;
        this.scene.audioManager.playRoadCrack(-0.45);
        if (settings.get('screenShake')) this.scene.cameras.main.shake(260, 0.006);
      }
      if (this.age >= INTRO.rise + 1.45 && this.cues < 4) {
        this.cues = 4;
        this.scene.audioManager.playRoadCrack(0.55);
        if (settings.get('screenShake')) this.scene.cameras.main.shake(260, 0.006);
      }
      if (this.age >= INTRO.roar && this.cues < 5) {
        this.cues = 5;
        this.scene.audioManager.playBossCue('face-roar');
        if (settings.get('screenShake')) this.scene.cameras.main.shake(520, 0.011);
      }
    }
    if (this.state === 'collapse') {
      const burstAt = BOSS.collapse * 0.44;
      // Pressurized blood jets while inflating
      const preBursts = [0.35, 0.85, 1.32];
      if (this.collapseBursts < preBursts.length && this.age >= preBursts[this.collapseBursts]) {
        const pt = this.ground((this.collapseBursts % 3) - 1, BOSS.bodyDepth);
        const by = pt.y - VIEW.height * 0.24;
        spawnBloodBurst(this.bloodSplatters, pt.x, by, 18, 1.15);
        if (settings.get('screenShake')) this.scene.cameras.main.shake(180, 0.006);
        this.collapseBursts++;
      }
      // Violent detonation: body bursts into brain, heart, lungs, eyeballs, ribs & severed hands
      if (!this.exploded && this.age >= burstAt) {
        this.exploded = true;
        const pt = this.ground(0, BOSS.bodyDepth);
        const px = Math.max(2.0, Math.min(VIEW.height / 44, pt.scale * 16.5));
        const centerY = pt.y - px * 17;
        spawnBloodBurst(this.bloodSplatters, pt.x, centerY, 64, 1.85);
        spawnBossExplosionGibs(this.bossGibs, pt.x, centerY, pt.y, px);
        this.scene.flash(260, 158, 28, 28);
        if (settings.get('screenShake')) this.scene.cameras.main.shake(540, 0.017);
      }
    }
    if (this.state === 'impact' && (this.attack === 'acid' || (this.attack === 'whip' && this.age < 0.48))) {
      this.checkAttack();
    }
    if (this.scene.isGameOver || this.age < this.duration) return;
    switch (this.state) {
      case 'intro': this.beginFight(); break;
      case 'ready':
      case 'exposed': this.nextPattern(); break;
      case 'grab-warning': this.grabPlayer(); break;
      case 'parkour-exit': this.startAttack(); break;
      case 'settle': this.startWarning(); break;
      case 'warning': this.resolveAttack(); break;
      case 'impact':
        this.index++;
        if (this.index < this.pattern.length) this.startAttack();
        else this.expose();
        break;
      case 'transform':
        this.tier++;
        this.hp = this.maxHp;
        this.scene.audioManager.bossPhase = this.tier + 1;
        this.cycle = 0;
        this.nextPattern();
        break;
      case 'collapse': this.finish(); break;
      case 'return': {
        const chase = this.scene.chaseSystem;
        chase.pursuit = this.wasPursued;
        chase.lastMistake = -Infinity;
        if (chase.pursuit) this.scene.audioManager.startAmbient(true);
        this.enter('idle', 0);
        break;
      }
    }
  }

  ground(lane: number, z: number) {
    const { playerX, cameraY } = this.scene.playerState;
    return PerspectiveEngine.projectGroundPoint(lane, z, playerX, cameraY);
  }

  stripe(lane: number, near: number, far: number, color: number, alpha: number, width = 0.37) {
    const points = [this.ground(lane - width, near), this.ground(lane + width, near),
      this.ground(lane + width, far), this.ground(lane - width, far)];
    this.ink.fillStyle(color, alpha).fillPoints(points, true);
  }

  renderWarning() {
    const g = this.ink;
    const pulse = settings.get('flashes') ? 0.38 + Math.sin(this.age * 17) * 0.12 : 0.45;
    for (const lane of this.lanes) {
      if (this.attack === 'acid') {
        const { x, y, scale } = this.ground(lane, BOSS.acidDepth);
        const width = scale * WORLD.LANE_WIDTH * BOSS.acidRadius * 2;
        g.lineStyle(3, 0xc1de74, pulse).strokeEllipse(x, y, width, width * 0.4);
        continue;
      }
      const jump = this.attack === 'low';
      const color = jump ? 0xff9972 : this.attack === 'whip' ? 0xf9c4a9 : 0xe67059;
      this.stripe(lane, 32, 1480, jump ? 0xa83324 : 0x842327, pulse, 0.46);
      for (let depth = 172; depth < 820; depth += 153) {
        if (this.attack === 'slam') {
          this.stripe(lane, depth, depth + 30, color, pulse + 0.22, 0.43);
          continue;
        }
        const center = this.ground(lane, depth);
        const size = Math.min(48, Math.max(12, center.scale * 31));
        const direction = jump ? -1 : 1;
        for (let i = 0; i < 2; i++) {
          const y = center.y + i * size * 0.39;
          g.lineStyle(Math.max(2, Math.round(size * 0.11)), color, pulse + 0.38);
          g.lineBetween(center.x - size, y, center.x, y + direction * size * 0.48);
          g.lineBetween(center.x, y + direction * size * 0.48, center.x + size, y);
        }
      }
    }
  }

  renderAcid(mouthX: number, mouthY: number) {
    if (this.attack !== 'acid' || (this.state !== 'warning' && this.state !== 'impact')) return;
    drawHomunculusAcid(
      this.ink,
      (lane, z) => this.ground(lane, z),
      this.lanes,
      mouthX,
      mouthY,
      this.state,
      this.spitPlayed,
      this.age,
      this.duration
    );
  }

  renderParkour() {
    const g = this.ink;
    const objects = this.scene.spawnerSystem.getActiveObjects();
    const visible: { laneIndex: number; z: number; shape: 'car' | 'duck' | 'jump' }[] = [];
    // Emerge in front of the Homunculus's crater & hands (never clipping through its torso/arms!)
    const emergeStartZ = 920;
    const emergeEndZ = 780;
    for (let i = 0; i < objects.length; i++) {
      const object = objects[i];
      if (!('homunculus' in object)) continue;
      const shape = object.homunculus;
      if (!shape || object.collected || object.despawned || object.z < WORLD.Z_MIN || object.z > emergeStartZ) continue;
      visible.push({ laneIndex: object.laneIndex, z: object.z, shape });
    }
    // Painter's algorithm: draw farthest rows first so near obstacles properly occlude far ones
    visible.sort((a, b) => b.z - a.z);
    for (const item of visible) {
      const p = this.ground(item.laneIndex, item.z);
      const emerge = ease(emergeStartZ - item.z, 0, emergeStartZ - emergeEndZ);
      drawFleshParkourObstacle(g, p.x, p.y, p.scale, item.shape, 1, this.age, emerge);
    }
  }

  render() {
    if (!this.active || this.state === 'return') return;
    const g = this.ink.clear();
    const { width, height } = VIEW;
    const t = this.age;
    if (this.state === 'intro' && t < INTRO.fracture) {
      drawLnxRetreatIntro(g, width, height, t, INTRO.fracture);
      return;
    }
    const intro = this.state === 'intro';
    const collapsing = this.state === 'collapse';
    const rising = intro ? ease(t, INTRO.rise, INTRO.stand) : 1;
    const sinking = collapsing ? Math.min(1, t / BOSS.collapse) : 0;
    const close = intro ? ease(t, INTRO.lunge, INTRO.roar) * (1 - ease(t, INTRO.recoil, BOSS.intro - 0.2)) : 0;

    drawEarthquakeCraterBack(g, (lane, z) => this.ground(lane, z), t, intro, sinking);
    // During intro lunge (close > 0.04), Homunculus is in front of the crater -> draw crater rim behind body
    if (close > 0.04) {
      drawEarthquakeCraterFront(g, (lane, z) => this.ground(lane, z), t, intro, sinking, collapsing && sinking >= 0.44);
    }
    if (this.state === 'warning') this.renderWarning();
    if (this.targetable) {
      drawOrganLaneVeins(g, (lane, z) => this.ground(lane, z), this.weakLane, t, this.hitFlash);
    }

    const point = this.ground(0, BOSS.bodyDepth - close * 845);
    // Continuous floating-point pixel unit sized so full head + torso stay cleanly framed
    const px = Math.max(2.0, Math.min(height / 44, point.scale * 16.5));
    const aperture = this.ground(0, BOSS.bodyDepth).y;
    const x = point.x - 18 * px;
    const groundY = point.y + (height * 0.9 - point.y) * close;
    const y = groundY - rising * px * 30.2 + Math.sin(t * 4) * px * 0.22;

    drawHomunculusBody(g, {
      x,
      y,
      groundY,
      px,
      age: t,
      tier: this.tier,
      intro,
      transforming: this.state === 'transform',
      transformProgress: this.state === 'transform' ? Math.min(1, t / this.duration) : 0,
      collapsing,
      collapseProgress: sinking,
      close,
      spitting: this.state === 'warning' && this.attack === 'acid' && this.spitPlayed,
      hitFlash: this.hitFlash > 0 && settings.get('flashes')
    });

    // Foreground crater lip: buckled asphalt slabs + recessed collar overlapping the base when seated in crater
    if (close <= 0.04) {
      drawEarthquakeCraterFront(g, (lane, z) => this.ground(lane, z), t, intro, sinking, collapsing && sinking >= 0.44);
    }

    // Expanding crimson mist flash right after detonation
    if (collapsing && sinking >= 0.44) {
      const burstAge = (sinking - 0.44) / 0.56;
      const mistAlpha = Math.max(0, 1 - burstAge * 1.65) * 0.72;
      if (mistAlpha > 0.02) {
        const radius = px * (16 + burstAge * 44);
        g.fillStyle(0x9e1b22, mistAlpha).fillCircle(point.x, groundY - px * 17, radius);
        g.fillStyle(0xd43b3e, mistAlpha * 0.65).fillCircle(point.x, groundY - px * 17, radius * 0.6);
      }
    }

    // Hide resting body arms while reaching/holding the player or after bursting apart
    const hideBodyArms = this.captive || this.state === 'grab-warning' || (collapsing && sinking >= 0.44);
    for (const side of hideBodyArms ? ([] as const) : ([-1, 1] as const)) {
      const gripStart = side < 0 ? INTRO.hand : INTRO.grip + 0.35;
      const grip = intro ? ease(t, gripStart, gripStart + 0.85) : 1;
      if (!grip) continue;
      const isLowArm = (this.state === 'warning' || this.state === 'impact') && this.attack === 'low' && side === this.mirror;
      const attackArm = this.state === 'impact' && (this.attack === 'slam' || this.attack === 'whip') && side === this.mirror;
      const windupSlam = this.state === 'warning' && this.attack === 'slam' && side === this.mirror;
      const strikeLane = this.attack === 'whip' ? (Math.min(1, t / 0.48) * 2.8 - 1.4) * this.mirror : this.lanes?.[0];
      const reach = attackArm ? 210 + Math.max(0, t - 0.48) * 980 : isLowArm ? 860 : 940 - close * 390;
      const end = this.ground(attackArm ? strikeLane : side * (0.55 + grip * 0.33), reach);

      let endY = end.y;
      let buriedY: number | undefined;
      if (isLowArm) {
        if (this.state === 'warning') {
          const p = Math.min(1, t / Math.max(0.01, this.duration));
          const raise = ease(p, 0, 0.24) * (1 - ease(p, 0.24, 0.48));
          const plunge = ease(p, 0.26, 0.66);
          endY = end.y - raise * px * 10 + plunge * px * 16;
          buriedY = end.y;
        } else {
          // Stay plunged deep underground during eruption, then yank the arm back out (0.62 -> 0.92)
          const pullOut = ease(t, 0.62, 0.92);
          endY = end.y + (1 - pullOut) * px * 16 - Math.sin(pullOut * Math.PI) * px * 3.5;
          buriedY = end.y;
        }
      } else {
        const handLift = intro ? Math.sin(grip * Math.PI * 0.9) * px * 4.5 :
          windupSlam ? ease(t, 0, this.duration) * px * 15 : 0;
        endY = (attackArm && this.attack === 'whip' ? end.y - px * 12 : end.y) - handLift + sinking * px * 18;
      }

      drawHomunculusArm(g, {
        side,
        shoulderX: point.x + side * px * 13.5,
        shoulderY: Math.min(groundY + px, y + px * 14),
        endX: end.x,
        endY,
        apertureY: aperture,
        px,
        grip,
        attackArm,
        intro,
        close,
        isWhip: attackArm && this.attack === 'whip',
        age: t,
        buriedY
      });
    }

    this.renderAcid(point.x, y + px * 13);
    if (this.state === 'warning' && this.attack === 'low') {
      drawGroundSweepTelegraph(g, (lane, z) => this.ground(lane, z), Math.min(1, t / Math.max(0.01, this.duration)), t, this.mirror);
    }
    if (this.state === 'impact' && this.attack === 'low') {
      drawGroundSweep(g, (lane, z) => this.ground(lane, z), t, this.mirror);
    }
    this.renderParkour();

    if (this.targetable) {
      const weak = this.ground(this.weakLane * 0.62, BOSS.bodyDepth);
      const weakY = y + px * (this.tier === 0 ? 16.5 : this.tier === 1 ? 19.5 : 12.5);
      this.lastWeakPos = { x: weak.x, y: weakY };
      drawExposedOrgan(g, weak.x, weakY, px, this.tier, t, this.hitFlash, this.organRecoil);
    }

    if (this.captive || this.state === 'grab-warning') {
      drawGrappleHands(g, t, this.duration, this.captive, this.hitFlash);
    }
    drawBossGibs(g, this.bossGibs);
    drawBloodSplatters(g, this.bloodSplatters);
  }

  get label() {
    if (this.cinematic || this.state === 'return') return '';
    return `HOMÚNCULO · CICLO ${this.cycleNumber} · ${this.tier + 1}/3`;
  }
}
