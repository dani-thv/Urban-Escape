import { BOSS_CONFIG as BOSS } from '../config/BossConfig.js';
import { ENDLESS_CONFIG, getBossCycleScaling } from '../config/EndlessConfig.js';
import { GAME_CONSTANTS as WORLD, VIEW } from '../config/GameConfig.js';
import { MONSTER_CONFIG } from '../config/GameplayBalance.js';
import { settings } from '../config/Settings.js';
import { OBJECT_TYPES } from '../entities/WorldObject.js';
import { AMMO } from '../entities/StreetSupply.js';
import { PerspectiveEngine } from './PerspectiveEngine.js';
import { Achievements } from './Achievements.js';
import { Almanac } from './Almanac.js';

const OBSTACLES = { car: OBJECT_TYPES.CAR, duck: OBJECT_TYPES.FOOD_STAND_DUCK, jump: OBJECT_TYPES.BARRIER_JUMP };
const BODY = [
  '.........sss..........', '......sssbssss........', '.....sbbssssbbss......',
  '....sbebbsbbebbs......', '....sbbbbbbbbbbb......', '.....sbtottotbs.......',
  '...sssbtoooobsssss....', '..sbbsssttotsbsbbss...', '.sbbebssbssbssbebbs...',
  '.sbbbbbsbobsbbbbbbbs..', 'ssbsbssseoesbsbsbsbs..', 'sssbbbsboooobsbbbssss.',
  'ssbbbssbtootbssbbbsss.', 'sssssbssbbsssbssssss..', '.ssssssssssssssssss...',
  '...sssssssssssssss....'
];
const COLORS = { s: 0x261a1b, b: 0x684039, e: 0xe48063, t: 0xb79a7d, o: 0x0e090a };
const INTRO = BOSS.emergence;
const ease = (value, start, end) => {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
};

export class Homunculus {
  constructor(scene) {
    this.scene = scene;
    this.ink = scene.add.graphics().setDepth(18).setVisible(false);
    this.used = false;
    this.state = 'idle';
    this.cycleNumber = 0;
    this.defeatedCount = 0;
    this.nextSpawnMeters = ENDLESS_CONFIG.firstBossMeters;
    this.scaling = getBossCycleScaling(1);
  }

  get active() { return this.state !== 'idle'; }
  get cinematic() { return this.state === 'intro' || this.state === 'collapse'; }
  get captive() { return this.state === 'grapple'; }
  get targetable() { return this.state === 'exposed'; }
  get targetDepth() { return BOSS.targetDepth; }
  get phase() { return BOSS.phases[this.tier]; }
  get maxHp() { return Math.round(this.phase.hp * (this.scaling?.hpMultiplier ?? 1)); }
  get lane() { return Math.max(-1, Math.min(1, Math.round(this.scene.playerState.playerX / WORLD.LANE_WIDTH))); }

  start(entry = 'intro') {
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
    this.scaling = getBossCycleScaling(this.cycleNumber);
    this.tier = entry === 'intro' ? 0 : Number(entry) - 1;
    this.hp = this.maxHp;
    this.cycle = 0;
    this.cues = 0;
    this.hitFlash = 0;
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

  enter(state, duration) {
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
    let posture = Math.random() < 0.5 ? 'duck' : 'jump';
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

  squeeze(amount) {
    const { chaseSystem, audioManager } = this.scene;
    chaseSystem.takeDamage(amount, 0);
    audioManager.playHit();
    this.scene.flash(170, 112, 32, 24);
    if (chaseSystem.health <= 0) this.scene.triggerGameOver('homunculus-slam');
  }

  shootGrip(weapon) {
    if (!this.captive) return;
    this.gripLeft--;
    this.hitFlash = 0.18;
    this.scene.audioManager.playAlienImpact('cocoon', weapon, this.gripLeft === 0);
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
    if (this.attack === 'slam' && settings.get('screenShake')) this.scene.cameras.main.shake(180, 0.007);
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

  hit(damage, weapon) {
    if (!this.targetable || damage <= 0) return;
    this.hp = Math.max(0, this.hp - damage);
    this.hitFlash = 0.18;
    this.scene.audioManager.playAlienImpact('mauler', weapon, this.hp === 0);
    if (this.hp > 0) return;
    this.scene.spawnerSystem.getActiveObjects().filter(object => object.type !== AMMO)
      .forEach(object => { object.collected = true; object.sprite?.setVisible(false); });
    if (this.tier === BOSS.phases.length - 1) {
      this.defeatedCount += 1;
      this.nextSpawnMeters = this.scene.chaseSystem.totalDistanceMeters + ENDLESS_CONFIG.bossIntervalMeters;
      if (!this.scene.tutorialMode) Achievements.notify('boss_defeated', { tutorial: false, count: this.defeatedCount, cycle: this.cycleNumber });
      this.scene.audioManager.stopMusic();
      this.scene.audioManager.playBossCue('collapse');
      this.scene.pistol.hide();
      this.enter('collapse', BOSS.collapse);
    } else {
      this.enter('transform', BOSS.transform);
      this.scene.audioManager.playBossCue('roar');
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

  update(dt, travel = 0) {
    if (!this.active) return;
    this.age += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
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
      if (this.age >= INTRO.fracture && this.cues < 1) {
        this.cues = 1;
        this.scene.audioManager.playBossCue('fracture');
      }
      if (this.age >= INTRO.grip && this.cues < 2) {
        this.cues = 2;
        this.scene.audioManager.playRoadCrack(-0.45);
      }
      if (this.age >= INTRO.rise + 1.45 && this.cues < 3) {
        this.cues = 3;
        this.scene.audioManager.playRoadCrack(0.55);
      }
      if (this.age >= INTRO.roar && this.cues < 4) {
        this.cues = 4;
        this.scene.audioManager.playBossCue('face-roar');
        if (settings.get('screenShake')) this.scene.cameras.main.shake(420, 0.007);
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

  ground(lane, z) {
    const { playerX, cameraY } = this.scene.playerState;
    return PerspectiveEngine.projectGroundPoint(lane, z, playerX, cameraY);
  }

  stripe(lane, near, far, color, alpha, width = 0.37) {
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

  renderAcid(mouthX, mouthY) {
    if (this.attack !== 'acid' || (this.state !== 'warning' && this.state !== 'impact')) return;
    const g = this.ink;
    for (const lane of this.lanes) {
      const pool = this.ground(lane, BOSS.acidDepth);
      if (this.state === 'warning' && this.spitPlayed) {
        const flight = Math.max(0, Math.min(1, 1 - (this.duration - this.age) / BOSS.acidFlight));
        const x = mouthX + (pool.x - mouthX) * flight;
        const y = mouthY + (pool.y - mouthY) * flight - Math.sin(flight * Math.PI) * VIEW.height * 0.17;
        const radius = 6 + flight * Math.min(24, pool.scale * 11);
        g.fillStyle(0x536e2d, 0.26).fillCircle(x, y, radius * 1.4);
        g.fillStyle(0x90bc46, 1).fillCircle(x, y, radius);
        g.fillStyle(0xd4e986, 1).fillCircle(x - radius * 0.3, y - radius * 0.34, radius * 0.36);
      } else if (this.state === 'impact') {
        const spread = 0.45 + ease(this.age, 0, 0.27) * 0.55;
        const fade = 1 - ease(this.age, 0.86, this.duration) * 0.7;
        const width = pool.scale * WORLD.LANE_WIDTH * BOSS.acidRadius * 2 * spread;
        g.fillStyle(0x4e662b, fade).fillEllipse(pool.x, pool.y, width, width * 0.4);
        g.lineStyle(3, 0xb0cc61, fade * 0.9).strokeEllipse(pool.x, pool.y, width * 0.85, width * 0.31);
        for (let i = 0; i < 9; i++) {
          const beat = (this.age * 1.7 + i * 0.29) % 1;
          const x = pool.x + Math.cos(i * 2.4) * width * 0.41;
          const y = pool.y + Math.sin(i * 2.4) * width * 0.15 - Math.sin(beat * Math.PI) * width * 0.22;
          g.fillStyle(i % 3 ? 0xb6d864 : 0x768d3c, fade * (1 - beat * 0.75)).fillCircle(x, y, 2 + i % 4);
        }
      }
    }
  }

  renderParkour() {
    const g = this.ink;
    const objects = this.scene.spawnerSystem.getActiveObjects();
    for (let i = objects.length - 1; i >= 0; i--) {
      const object = objects[i];
      const shape = object.homunculus;
      if (!shape || object.collected || object.despawned || object.z < WORLD.Z_MIN || object.z > 1300) continue;
      const p = this.ground(object.laneIndex, object.z);
      const px = Math.max(2, Math.round(p.scale * 12));
      const alpha = 1 - ease(object.z, 930, 1300);
      const block = (col, row, wide, high, color) => g.fillStyle(color, alpha)
        .fillRect(Math.round(p.x + col * px), Math.round(p.y - row * px), wide * px, high * px);
      for (let col = -9; col <= 9; col++) {
        const edge = Math.abs(col);
        const height = shape === 'car' ? 18 - Math.floor(edge * 0.53) + (col % 3 === 0 ? 1 : 0) :
          shape === 'duck' ? 12 + Math.floor(edge * 0.32) : 3 + (col % 4 === 0 ? 2 : 1);
        const opening = shape === 'duck' && edge < 8;
        block(col, height, 1, opening ? 3 + edge % 2 : height, edge % 3 ? 0x5f322b : 0x6c392f);
        block(col, height, 1, 1, edge % 2 ? 0x9d5948 : 0xb07257);
        if (!opening && col % 3 === 0) block(col, Math.max(2, height - 3), 1, 2, 0x291918);
      }
      if (shape === 'car') {
        block(-5, 9, 4, 1, 0x381b18);
        block(2, 10, 4, 1, 0x381b18);
        block(-4, 9, 1, 1, 0xe49a71);
        block(3, 10, 1, 1, 0xe49a71);
      } else {
        const y = shape === 'duck' ? 8 : 6;
        const tip = y + (shape === 'jump' ? 2 : -2);
        block(-2, y, 1, 1, 0xf4b184);
        block(1, y, 1, 1, 0xf4b184);
        block(-1, (y + tip) / 2, 2, 1, 0xf4b184);
        block(-0.5, tip, 1, 1, 0xf4b184);
      }
    }
  }

  renderGroundSweep() {
    const g = this.ink;
    const sweep = ease(this.age, 0, 0.32);
    const retreat = ease(this.age, 0.34, 0.92);
    const draw = (x, y, w, h, color) => g.fillStyle(color).fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    for (let i = 0; i <= 28; i++) {
      const u = i / 28;
      const lane = this.mirror * (1.47 - u * (2.7 + sweep * 0.34));
      const z = 168 + retreat * 960 + (1 - sweep) * 44 + Math.sin(u * Math.PI) * 62;
      const p = this.ground(lane, z);
      const px = Math.max(3, Math.round(p.scale * (15 - u * 6)));
      draw(p.x - px, p.y - px * 1.25, px * 2.5, px * 1.18, i % 3 ? 0x58302a : 0x684037);
      draw(p.x - px, p.y - px * 1.25, px * 2.5, 3, 0x9b6050);
      if (i > 22) {
        draw(p.x - this.mirror * px, p.y - px * 0.37, px * 1.9, 4 + i % 3, 0xab7560);
      }
      if (i % 4 === 0 && retreat < 0.54) {
        const trail = (this.age * 3.4 + i * 0.18) % 1;
        draw(p.x + this.mirror * trail * px * 3, p.y - trail * px, 3 + i % 5, 3, 0xc18862);
      }
    }
  }

  renderReticle(x, y, spriteSize) {
    const g = this.ink;
    const unit = Math.max(2, Math.round(spriteSize / 4));
    const ring = ['...#####...', '..##...##..', '.##.....##.', '##.......##', '#.........#',
      '#....#....#', '#.........#', '##.......##', '.##.....##.', '..##...##..', '...#####...'];
    const lit = this.hitFlash > 0 ? 0xffe1b2 : this.captive ? 0xffa177 : 0xf1a46b;
    for (let row = 0; row < ring.length; row++) {
      for (let col = 0; col < ring[row].length; col++) {
        if (ring[row][col] !== '#') continue;
        const left = Math.round(x + (col - 5.5) * unit);
        const top = Math.round(y + (row - 5.5) * unit);
        g.fillStyle(0x300f12).fillRect(left - 1, top - 1, unit + 2, unit + 2);
        g.fillStyle(lit).fillRect(left, top, unit, unit);
      }
    }
  }

  renderGrapple() {
    const closing = this.captive ? ease(this.age, 0, 0.26) : ease(this.age, 0.36, this.duration) * 0.45;
    const px = Math.round(VIEW.height * 0.043);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 19; i++) {
        const u = i / 18;
        const x = VIEW.cx + side * VIEW.width * (0.56 - u * 0.36 * closing);
        const y = VIEW.height * (0.33 + u * u * 0.32) + Math.sin(this.age * 9 + u * 2) * px * 0.17;
        const size = px * (2.65 - u * 0.8);
        this.ink.fillStyle(i % 4 === 0 ? 0x855240 : 0x4c2823)
          .fillRect(Math.round(x - size / 2), Math.round(y), Math.round(size), Math.round(size * 1.55));
        if (i >= 16) this.ink.fillStyle(0xb77a5e)
          .fillRect(Math.round(x - size / 3), Math.round(y + size * 1.28), Math.round(size / 4), Math.round(size / 3));
      }
    }
    if (this.captive) this.renderReticle(VIEW.cx, VIEW.height * 0.48, px * 0.53);
  }

  render() {
    if (!this.active || this.state === 'return') return;
    const g = this.ink.clear();
    const { width, height, cx } = VIEW;
    const t = this.age;
    if (this.state === 'intro' && t < INTRO.fracture) {
      const turn = Math.sin(Math.PI * Math.min(1, t / INTRO.fracture));
      g.fillStyle(0x0b0909, Math.min(1, turn * 2.6)).fillRect(0, 0, width, height);
      if (t > 0.45 && t < 2.20) {
        const vanishing = cx + Math.cos(t * 1.6) * width * 0.11;
        g.fillStyle(0x201b19, turn).fillTriangle(vanishing, height * 0.53, 0, height, width, height);
        for (let i = 0; i < 9; i++) {
          const x = i * width / 8;
          const size = Math.abs(x - vanishing) * 0.22;
          g.fillStyle(0x161414, 1).fillRect(x - size, height * 0.49 - size, size, size * 1.5);
          g.fillStyle(0x816447, 0.55 * turn).fillRect(x - size, height * 0.49 - size, 3 + size / 12, 4);
        }
      }
      return;
    }
    const intro = this.state === 'intro';
    const collapsing = this.state === 'collapse';
    const rising = intro ? ease(t, INTRO.rise, INTRO.stand) : 1;
    const sinking = collapsing ? Math.min(1, t / BOSS.collapse) : 0;
    const close = intro ? ease(t, INTRO.lunge, INTRO.roar) * (1 - ease(t, INTRO.recoil, BOSS.intro - 0.2)) : 0;
    for (let lane = -1; lane <= 1; lane++) {
      for (let i = 0; i < 7; i++) {
        const crack = intro ? ease(t, INTRO.fracture + i * 0.15, INTRO.hand + 1.4 + i * 0.12) : 1;
        if (!crack) continue;
        const twist = Math.sin(i * 4.2 + lane) * 0.29;
        const nextTwist = Math.sin((i + 1) * 4.2 + lane) * 0.29;
        const from = this.ground(lane + twist, 540 + i * 99);
        const to = this.ground(lane + twist + (nextTwist - twist) * crack, 540 + (i + crack) * 99);
        const glow = (0.72 - sinking * 0.6) * crack;
        g.lineStyle(7, 0x4d211b, glow).lineBetween(from.x, from.y, to.x, to.y);
        g.lineStyle(2, 0xcf5140, glow).lineBetween(from.x, from.y, to.x, to.y);
        if (intro && t < INTRO.stand) {
          const debris = Math.sin(Math.PI * ease(t, INTRO.fracture + i * 0.15, INTRO.rise + i * 0.27));
          g.fillStyle(0x594239, glow).fillRect(to.x + 8 + lane * debris * 16, to.y - debris * (9 + i * 4), 3 + i % 3, 3);
        }
      }
    }
    if (this.state === 'warning') this.renderWarning();
    const point = this.ground(0, BOSS.bodyDepth - close * 845);
    const px = Math.max(3, Math.min(Math.round(height / 22), Math.round(point.scale * 32)));
    const aperture = this.ground(0, BOSS.bodyDepth).y;
    const x = Math.round(point.x - 11 * px);
    const groundY = point.y + (height * 0.9 - point.y) * close;
    const y = Math.round(groundY - rising * px * 15.8 + sinking * px * 18 + Math.sin(t * 4) * px * 0.12);
    const fracture = this.state === 'transform' ? 1 : this.tier / 2;
    const visibleRows = intro ? Math.max(0, Math.min(BODY.length, Math.floor((groundY - y) / px))) : BODY.length;
    for (let row = 0; row < visibleRows; row++) {
      for (let col = 0; col < BODY[row].length; col++) {
        const color = COLORS[BODY[row][col]];
        if (!color) continue;
        const seam = (row > 6 && row < 14 && Math.abs(col - 10) <= fracture * (14 - row) * 0.48);
        const spitting = this.state === 'warning' && this.attack === 'acid' && this.spitPlayed;
        const openJaw = (close > 0.25 || spitting) && row >= 5 && row <= 13 &&
          Math.abs(col - 10) <= Math.sin(Math.PI * (row - 4) / 10) * (1 + Math.max(close, spitting ? 0.4 : 0) * 5.5);
        const shade = openJaw ? ((row === 6 || (close > 0.5 && row === 12)) && col % 2 === 0 ?
          COLORS.t : spitting ? 0x475324 : row > 10 && col > 8 ? 0x41191b : 0x100609) :
          seam ? (row % 3 === 0 ? 0x943d30 : COLORS.o) :
          this.hitFlash > 0 && settings.get('flashes') && color !== COLORS.o ? 0xa43b32 : color;
        const split = this.state === 'transform' ? Math.sign(col - 10) * Math.round(Math.sin(t * Math.PI / this.duration) * px) : 0;
        const strain = close * Math.sin(t * 35 + row * 0.65) * px * 0.13;
        const jaw = close * Math.max(0, row - 10) * px * 0.13;
        g.fillStyle(shade).fillRect(Math.round(x + col * px + split + strain), Math.round(y + row * px + jaw), px, px);
      }
    }
    for (const side of [-1, 1]) {
      const gripStart = side < 0 ? INTRO.hand : INTRO.grip + 0.35;
      const grip = intro ? ease(t, gripStart, gripStart + 0.85) : 1;
      if (!grip) continue;
      if (this.state === 'impact' && this.attack === 'low' && side === this.mirror) continue;
      const attackArm = this.state === 'impact' && (this.attack === 'slam' || this.attack === 'whip') && side === this.mirror;
      const strikeLane = this.attack === 'whip' ? (Math.min(1, t / 0.48) * 2.8 - 1.4) * this.mirror :
        this.attack === 'low' ? -side * 1.65 : this.lanes?.[0];
      const reach = attackArm ? 210 + Math.max(0, t - 0.48) * 980 : 940 - close * 390;
      const end = this.ground(attackArm ? strikeLane : side * (0.55 + grip * 0.33), reach);
      const handLift = intro ? Math.sin(grip * Math.PI * 0.9) * px * 2.4 : 0;
      const endY = (attackArm && this.attack === 'whip' ? end.y - px * 7 : end.y) - handLift + sinking * px * 10;
      for (let i = 0; i <= 18; i++) {
        const blend = i / 18;
        const armX = point.x + side * px * 8;
        const armY = Math.min(groundY + px, y + px * 8);
        const size = Math.round(px * (2.4 + blend * (attackArm ? 2.1 : 0.4)));
        const sx = Math.round((armX + (end.x - armX) * blend + side * Math.sin(blend * Math.PI) * px * 4) / 3) * 3;
        const sy = Math.round((armY + (endY - armY) * blend) / 3) * 3;
        if (intro && !close && sy > aperture + px * 0.65) continue;
        g.fillStyle(i % 4 === 0 ? 0x674038 : 0x412825).fillRect(sx - size / 2, sy - size / 2, size, size);
      }
      for (let finger = -1; finger <= 1; finger++) {
        const fingerX = end.x + finger * px - px / 3;
        const length = px * (1.15 + Math.abs(finger) * 0.4) * grip;
        g.fillStyle(0x805249).fillRect(fingerX, endY, px * 0.65, length);
        g.fillStyle(0xb18a6c).fillRect(fingerX + px * 0.1, endY + length, px * 0.45, Math.max(1, px * 0.25));
      }
    }
    this.renderAcid(point.x, y + px * 8);
    if (this.state === 'impact' && this.attack === 'low') this.renderGroundSweep();
    this.renderParkour();
    if (this.targetable) {
      const weak = this.ground(this.weakLane * 0.66, BOSS.bodyDepth);
      const weakY = y + px * (this.tier === 0 ? 8 : this.tier === 1 ? 11 : 5);
      this.renderReticle(weak.x, weakY, px);
      for (let i = 0; this.hitFlash > 0 && i < 9; i++) {
        const spread = (0.2 - this.hitFlash) * px * 32;
        g.fillStyle(i % 3 ? 0x9e3a35 : 0xe58b57).fillRect(weak.x + Math.cos(i * 2.4) * spread, weakY + Math.sin(i * 2.4) * spread, 4, 4);
      }
    }
    if (this.captive || this.state === 'grab-warning') this.renderGrapple();
  }

  get label() {
    if (this.cinematic || this.state === 'return') return '';
    return `HOMÚNCULO · CICLO ${this.cycleNumber} · ${this.tier + 1}/3`;
  }
}
