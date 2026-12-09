import type Phaser from 'phaser';
import type { PlayerState } from '@entities/PlayerState';
import type { SpawnerSystem } from '@systems/world/SpawnerSystem';
import type { ChaseSystem } from '@systems/world/ChaseSystem';
import type { RunUpgrades } from '@systems/progression/RunUpgrades';
import type { AudioManager } from '@systems/audio/AudioManager';
import type { Pistol } from '@systems/combat/Pistol';
import type { InputActions } from '@input/InputManager';
import type { RoadEntity } from '@entities/WorldObject';
import type { RoadTools } from './RoadTools';
import { GAME_CONSTANTS as WORLD, VIEW } from '@config/GameConfig';
import { ALIEN_CONFIG, LEVEL_CONFIG, wingCarrySeconds, wingFirstSide, type AlienId } from '@config/GameplayBalance';
import { ALIEN, type RoadAlien } from '@entities/RoadAlien';
import { motionTime } from '@systems/world/SegmentRules';
import { settings } from '@config/Settings';
import { drawAlienGrip, drawFire, drawMaulerFist, drawWingTalons } from '@ui/art/AlienArt';
import { Achievements } from '@systems/progression/Achievements';
import { PlayerProfile } from '@systems/progression/PlayerProfile';

interface AlienCombatScene extends Phaser.Scene {
  playerState: PlayerState;
  spawnerSystem: SpawnerSystem;
  chaseSystem: ChaseSystem;
  upgrades: RunUpgrades;
  audioManager: AudioManager;
  pistol: Pistol;
  roadTools: RoadTools;
  isGameOver: boolean;
  tutorialMode: boolean;
  triggerGameOver(reason: AlienId, detail: string): void;
}

type AlienProfile<Id extends AlienId> = typeof ALIEN_CONFIG.types[Id];
type Carry = {
  path: number[];
  lane: number;
  impactDamage: number;
  slow: number;
  damage: number;
  duration: number;
  remaining: number;
};

const CONTACT = WORLD.COLLISION_Z_THRESHOLD;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const ease = (value: number) => value * value * (3 - 2 * value);

export class AlienCombat {
  declare scene: AlienCombatScene;
  declare effect: Phaser.GameObjects.Graphics;
  declare captive: RoadAlien | null;
  declare carry: Carry | null;
  declare burn: { remaining: number; dps: number } | null;
  declare emberBlast: number;
  declare wingFlash: number;
  declare dropStun: number;
  declare fistImpact: { side: number; left: number } | null;
  declare slowTime: number;
  declare slow: number;
  declare stunTime: number;
  declare stunTotal: number;
  declare stunCamDirty: boolean;
  declare age: number;
  declare nextPainAt: number;

  constructor(scene: AlienCombatScene) {
    this.scene = scene;
    this.effect = scene.add.graphics().setDepth(1200);
    this.reset();
  }

  reset() {
    this.captive = null;
    this.carry = null;
    this.burn = null;
    this.emberBlast = 0;
    this.wingFlash = 0;
    this.dropStun = 0;
    this.slowTime = 0;
    this.slow = 1;
    this.stunTime = 0;
    this.stunTotal = 1;
    this.clearStunCamera();
    this.age = 0;
    this.nextPainAt = 0;
    this.fistImpact = null;
    this.effect.clear();
  }

  private clearStunCamera() {
    if (!this.stunCamDirty) return;
    const cam = this.scene.cameras?.main;
    if (cam) {
      cam.setRotation(0);
      cam.setZoom(1);
    }
    this.stunCamDirty = false;
  }

  get movementMultiplier() {
    if (this.carry) return this.carry.slow;
    if (this.stunned) return ALIEN_CONFIG.types.mauler.stunSpeed;
    return this.slowTime > 0 ? this.slow : 1;
  }

  get stunned() { return this.stunTime > 0; }
  get busy() { return Boolean(this.captive || this.carry || this.stunned); }

  releaseWing() {
    const player = this.scene.playerState;
    player.setLane(Math.round(player.playerX / WORLD.LANE_WIDTH));
    this.carry = null;
  }

  playerActions(actions: InputActions): InputActions {
    if (!this.busy) return actions;
    return { ...actions, moveLeft: false, moveRight: false, jump: false, duck: false,
      targetLane: this.carry?.lane ?? this.captive?.laneIndex ?? null };
  }

  damage(id: AlienId, amount: number, sustained = false) {
    if (this.scene.upgrades.parrying || (id === 'ember' && this.scene.upgrades.fireproof)) return false;
    const { chaseSystem: chase, audioManager: audio, upgrades } = this.scene;
    if (id === 'ember') amount = upgrades.absorbFire(amount);
    if (amount <= 0) return false;
    const fireMultiplier = id === 'ember' ? 1 - upgrades.fireResistance : 1;
    chase.takeDamage(amount, 0, fireMultiplier);
    if (!this.scene.tutorialMode && chase.health > 0) {
      Achievements.notify('damage_taken', { health: chase.health, tutorial: false });
    }
    if (chase.health <= 0) {
      const detailed = id === 'ember' ? (sustained ? 'ember-burn' : 'ember-hit') : id;
      this.scene.triggerGameOver(id, detailed);
    } else if (!sustained || this.age >= this.nextPainAt) {
      audio.playAlienPain(id, sustained);
      this.nextPainAt = this.age + 0.66;
      if (!sustained && settings.get('screenShake')) {
        this.scene.cameras.main.shake(id === 'mauler' ? 230 : 150, id === 'mauler' ? 0.014 : 0.008);
      }
    }
    return true;
  }

  hitAlien(alien: RoadAlien, damage: number, weapon: string = this.scene.pistol.id) {
    if (alien.dead) return;
    const { pistol, audioManager } = this.scene;
    const killed = alien.shoot(damage);
    audioManager.playAlienImpact(alien.id, weapon, killed);
    if (!killed) return;
    if (!this.scene.tutorialMode) PlayerProfile.recordKill(alien.id);
    if (this.captive === alien) {
      this.captive = null;
      this.scene.playerState.setInvulnerable(0.45);
      audioManager.playAlienCue('release');
    }
    pistol.collect(alien.ammoReward);
  }

  damageDuringCarry(amount: number) {
    const carry = this.carry;
    if (!carry) return false;
    const profile = ALIEN_CONFIG.types.wing;
    const budget = Math.min(profile.impactPerObstacle, profile.carryImpactCap - carry.impactDamage, amount);
    if (budget <= 0 || !this.damage('wing', budget)) return false;
    carry.impactDamage += budget;
    return true;
  }

  update(delta: number, worldDelta: number, travel: number, objects: RoadEntity[]) {
    this.age += delta;
    if (this.fistImpact) {
      this.fistImpact.left -= delta;
      if (this.fistImpact.left <= 0) this.fistImpact = null;
    }
    this.slowTime = Math.max(0, this.slowTime - delta);
    this.stunTime = Math.max(0, this.stunTime - delta);
    this.emberBlast = Math.max(0, this.emberBlast - delta);
    this.wingFlash = Math.max(0, this.wingFlash - delta);
    this.dropStun = Math.max(0, this.dropStun - delta);
    if ((this.stunTime <= 0 && this.dropStun <= 0) || this.scene.isGameOver) this.clearStunCamera();
    if (this.scene.upgrades.fireproof) this.burn = null;
    if (this.burn) {
      const burn = this.burn;
      const active = Math.min(delta, burn.remaining);
      burn.remaining -= active;
      this.damage('ember', burn.dps * active, true);
      if (burn.remaining <= 0) this.burn = null;
    }
    if (this.scene.isGameOver) return;

    if (this.captive) {
      const profile = this.captive.profile as AlienProfile<'cocoon'>;
      this.damage('cocoon', (profile.drain + this.captive.tier * profile.drainStep) * delta, true);
      if (this.scene.isGameOver) return;
    }
    if (this.carry) {
      const carry = this.carry;
      carry.remaining -= delta;
      if (carry.remaining <= 0) {
        this.damage('wing', carry.damage);
        if (!this.scene.isGameOver) {
          this.scene.audioManager.playAlienCue('drop');
          this.dropStun = 0.72;
          if (settings.get('screenShake')) {
            this.scene.cameras.main.shake(320, 0.024);
          }
        }
        this.releaseWing();
      } else {
        const progress = 1 - carry.remaining / carry.duration;
        const turns = carry.path.length - 1;
        const segment = Math.min(turns - 1, Math.floor(progress * turns));
        const t = ease(clamp((progress * turns - segment) * 1.34, 0, 1));
        carry.lane = carry.path[segment] + (carry.path[segment + 1] - carry.path[segment]) * t;
      }
    }
    if (this.scene.isGameOver) return;
    for (const object of objects) {
      if (object.type !== ALIEN) continue;
      this.updateAlien(object, delta, worldDelta, travel);
      if (this.scene.isGameOver) return;
    }
    if (!this.scene.isGameOver) this.render();
  }

  updateAlien(alien: RoadAlien, delta: number, worldDelta: number, travel: number) {
    const { playerState: player, audioManager: audio, upgrades } = this.scene;
    const lane = player.playerX / WORLD.LANE_WIDTH;
    alien.age += delta;
    alien.impactAge += delta;
    alien.boltAge += delta;
    if (alien.bolt) {
      const bolt = alien.bolt;
      const { tier } = alien;
      const profile = alien.profile as AlienProfile<'ember'>;
      const projectileSpeed = profile.projectileSpeed + tier * profile.speedStep;
      const changeLane = motionTime({ lane: 0, action: 'clear' }, { lane: 1, action: 'clear' }) - LEVEL_CONFIG.reactionSeconds;
      const lockDepth = Math.min(alien.cue, Math.max(profile.lockDepth - tier * profile.lockStep, CONTACT +
        (this.scene.chaseSystem.playerSpeed + projectileSpeed) * changeLane));
      if (!bolt.locked && bolt.z > lockDepth) {
        const turnRate = profile.turnRate + tier * profile.turnStep;
        bolt.turn = clamp((lane - bolt.lane) * turnRate, -turnRate, turnRate);
        bolt.lane += bolt.turn * worldDelta;
      } else {
        bolt.locked = true;
        bolt.turn = 0;
      }
      bolt.z -= travel + projectileSpeed * worldDelta;
      if (bolt.z <= CONTACT) {
        if (Math.abs(lane - bolt.lane) < 0.44 && player.jumpHeight < 100) this.ignite(alien, alien.damage);
        alien.bolt = null;
      }
    }
    if (this.scene.isGameOver || alien.dead) return;
    if (!alien.signaled && alien.z <= alien.cue && alien.age >= alien.interruptUntil) {
      alien.signaled = true;
      alien.exposed = true;
      audio.playAlienCue(alien.id);
    }
    if (alien.signaled && this.scene.spawnerSystem.progress >= alien.attackAfter) {
      if (alien.id === 'ember' && !alien.boltFired && !alien.resolved && alien.age >= alien.interruptUntil) {
        alien.boltFired = true;
        alien.boltAge = 0;
        alien.bolt = { z: alien.z, lane: alien.laneIndex, turn: 0, locked: false };
      }
      if (alien.id === 'mauler') this.updatePunches(alien, worldDelta, travel, lane);
    }
    if (this.scene.isGameOver) return;
    if (alien.id === 'cocoon' && alien.exposed) alien.rise = Math.min(1, alien.rise + worldDelta * 3.8);
    if (alien.resolved || alien.z > CONTACT) return;
    alien.resolved = true;
    if (Math.abs(lane - alien.laneIndex) >= 0.42 || upgrades.parrying) return;
    if (alien.id !== 'wing' && this.scene.roadTools.aboveTraffic) return;

    if (alien.id === 'mauler') {
      if (alien.age < alien.interruptUntil) return;
      const profile = alien.profile as AlienProfile<'mauler'>;
      this.damage('mauler', profile.contactDamage + alien.tier * profile.damageStep);
      if (this.scene.isGameOver) return;
      this.stunTime = profile.stunSeconds;
      this.stunTotal = profile.stunSeconds;
      player.setLane(alien.laneIndex);
      audio.playAlienCue('slam');
      audio.playAlienCue('mauler-scream');
      if (settings.get('screenShake')) {
        this.scene.cameras.main.shake(310, 0.022);
      }
    } else if (alien.id === 'ember') {
      if (alien.age < alien.interruptUntil) return;
      const profile = alien.profile as AlienProfile<'ember'>;
      alien.detonateEmber();
      this.emberBlast = 0.42;
      audio.playAlienCue('ember-explode');
      if (settings.get('screenShake')) {
        this.scene.cameras.main.shake(290, 0.02);
      }
      this.ignite(alien, profile.contactDamage + alien.tier * profile.damageStep);
    } else if (alien.id === 'cocoon') {
      this.captive = alien;
      this.damage('cocoon', alien.damage);
      if (!this.scene.isGameOver) audio.playTentacleStrain(0.84);
    } else if (alien.id === 'wing') {
      if (alien.age < alien.interruptUntil || this.scene.roadTools.evadeWing()) return;
      if (upgrades.anchored) {
        audio.playAlienCue('release');
        return;
      }
      this.scene.roadTools.airborne = false;
      const duration = wingCarrySeconds(alien.tier);
      const side = wingFirstSide(alien.laneIndex);
      const profile = alien.profile as AlienProfile<'wing'>;
      const turns = profile.turns[alien.tier];
      const path = [lane, ...Array.from({ length: turns }, (_, index) => index % 2 === 0 ? side : -side)];
      this.carry = { path, lane, impactDamage: 0,
        slow: profile.slow, damage: alien.damage, duration, remaining: duration };
      this.wingFlash = 0.48;
      audio.playAlienCue('snatch');
      if (settings.get('screenShake')) {
        this.scene.cameras.main.shake(220, 0.015);
      }
    }
  }

  ignite(alien: RoadAlien, damage: number) {
    if (!this.damage('ember', damage) || this.scene.isGameOver) return;
    const profile = alien.profile as AlienProfile<'ember'>;
    this.burn = {
      remaining: profile.burnTime + alien.tier * profile.burnTimeStep,
      dps: profile.burnDps + alien.tier * profile.burnDpsStep
    };
    this.scene.audioManager.playAlienCue('ignite');
  }

  updatePunches(alien: RoadAlien, worldDelta: number, travel: number, lane: number) {
    const { tier } = alien;
    const profile = alien.profile as AlienProfile<'mauler'>;
    const { playerState, audioManager } = this.scene;
    alien.punchTimer -= worldDelta;
    if (alien.age >= alien.interruptUntil && alien.punchTimer <= 0 && alien.z > CONTACT + 38 &&
        alien.punchesThrown < (tier >= profile.extraPunchTier ? 3 : 2)) {
      const side = alien.punchesThrown % 2 === 0 ? -1 : 1;
      alien.punches.push({ z: alien.z, side });
      alien.punchesThrown++;
      alien.punchTimer = profile.punchInterval - tier * profile.intervalStep;
      audioManager.playAlienCue('punch');
    }
    for (let i = 0; i < alien.punches.length;) {
      const punch = alien.punches[i];
      punch.z -= travel + (profile.punchSpeed + tier * profile.speedStep) * worldDelta;
      if (punch.z > CONTACT) {
        i++;
        continue;
      }
      alien.punches.splice(i, 1);
      if (Math.abs(lane - alien.laneIndex) >= 0.44 ||
          playerState.duckFactor >= profile.duckClearance + tier * profile.clearanceStep) continue;
      if (!this.damage('mauler', alien.damage) || this.scene.isGameOver) return;
      this.slowTime = profile.duration;
      this.slow = profile.slow;
      this.fistImpact = { side: punch.side, left: 0.19 };
      audioManager.playAlienCue('slam');
    }
  }

  render() {
    const { width, height } = VIEW;
    const g = this.effect;
    g.clear();
    if (this.emberBlast > 0) {
      const f = this.emberBlast / 0.42;
      // Blinding fiery explosion wash across the player's visor when Cenizo detonates on contact
      g.fillStyle(0xd45828, f * 0.34).fillRect(0, 0, width, height);
      if (f > 0.55) {
        const hot = (f - 0.55) / 0.45;
        g.fillStyle(0xffe4a3, hot * 0.32).fillRect(0, 0, width, height);
      }
      const flamePx = Math.max(4, Math.round(height / 85));
      for (let i = 0; i < 12; i++) {
        const x = width * ((i + 0.5) / 12);
        const rise = (1 - f) * height * 0.28;
        drawFire(g, x, height - flamePx * 4 - rise + (i % 3) * flamePx * 3, flamePx * 2, this.age + i * 0.13, f * 0.9);
      }
    }
    if (this.burn) {
      const px = Math.max(3, Math.round(height / 135));
      for (let i = 0; i < 14; i++) {
        const x = width * (i / 13);
        const y = height - px * (2 + Math.sin(this.age * 9 + i * 3) * 2);
        drawFire(g, x, y, px, this.age + i * 0.08, 0.68);
      }
    }
    if (this.captive) {
      const flinch = Math.max(0, 1 - this.captive.impactAge / 0.23);
      drawAlienGrip(g, 'cocoon', width, height, this.age, 0.88 - flinch * 0.18, 1,
        settings.get('flashes') && flinch > 0.36);
    }
    if (this.carry) {
      const progress = 1 - this.carry.remaining / this.carry.duration;
      drawWingTalons(g, width, height, this.age, 0.55 + 0.32 * Math.sin(progress * Math.PI));
      this.scene.playerState.cameraY -= (34 + 26 * Math.abs(this.carry.lane)) * Math.sin(progress * Math.PI);
    }
    if (this.wingFlash > 0) {
      const f = this.wingFlash / 0.48;
      // Blinding celestial flash when El Testigo del Coro seizes and lifts the player
      g.fillStyle(0xfff7e6, f * 0.78).fillRect(0, 0, width, height);
      g.fillStyle(0x95c3cf, f * 0.24).fillRect(0, 0, width, height);
    }
    if (this.dropStun > 0 && this.stunTime <= 0) {
      const intensity = this.dropStun / 0.72;
      const cam = this.scene.cameras?.main;
      if (cam) {
        // Hard ground-impact bounce & dizzy roll after being dropped from the sky
        const sway = Math.sin(this.age * 15) * 0.065 * intensity;
        const zoom = 1 + 0.05 * intensity * Math.sin(intensity * Math.PI);
        cam.setRotation(sway);
        cam.setZoom(zoom);
        this.stunCamDirty = true;
      }
      // Heavy downward slam bounce on cameraY
      const slamBounce = intensity > 0.72 ? (intensity - 0.72) / 0.28 * 38 : Math.sin(this.age * 14) * 14 * intensity;
      this.scene.playerState.cameraY += slamBounce;

      // Dusty concussed blur veil + dark closing vignette + asphalt dust puffs
      g.fillStyle(0x1b191a, 0.34 * intensity).fillRect(0, 0, width, height);
      const bandH = Math.max(6, Math.round(height / 34));
      for (let y = 0; y < height; y += bandH * 2) {
        const drift = Math.cos(this.age * 17 + y * 0.04) * 16 * intensity;
        g.fillStyle(0x8a8278, 0.12 * intensity).fillRect(Math.round(drift), y, width, bandH);
      }
      const edgeX = Math.round(width * 0.16 * intensity);
      const edgeY = Math.round(height * 0.22 * intensity);
      g.fillStyle(0x0c0a0d, 0.56 * intensity)
        .fillRect(0, 0, width, edgeY)
        .fillRect(0, height - edgeY, width, edgeY)
        .fillRect(0, edgeY, edgeX, height - edgeY * 2)
        .fillRect(width - edgeX, edgeY, edgeX, height - edgeY * 2);
    }
    if (this.stunTime > 0) {
      const intensity = Math.min(1, this.stunTime / Math.max(0.01, this.stunTotal));
      const cam = this.scene.cameras?.main;
      if (cam) {
        const sway = Math.sin(this.age * 16) * 0.055 * intensity;
        const pulse = 1 + (0.045 + 0.025 * Math.sin(this.age * 21)) * intensity;
        cam.setRotation(sway);
        cam.setZoom(pulse);
        this.stunCamDirty = true;
      }
      this.scene.playerState.cameraY += Math.sin(this.age * 15) * 20 * intensity;

      // Blurred/dizzy vision veil: soft milky-crimson haze + horizontal double-vision blur bands + heavy vignette
      g.fillStyle(0x24161a, 0.30 * intensity).fillRect(0, 0, width, height);
      const bandH = Math.max(6, Math.round(height / 36));
      for (let y = 0; y < height; y += bandH * 2) {
        const drift = Math.sin(this.age * 18 + y * 0.05) * 18 * intensity;
        g.fillStyle(0x7d5d58, 0.11 * intensity)
          .fillRect(Math.round(drift), y, width, bandH);
      }
      // Heavy darkened dizzy vignette closing around peripheral vision
      const edgeX = Math.round(width * 0.18 * intensity);
      const edgeY = Math.round(height * 0.20 * intensity);
      g.fillStyle(0x11070a, 0.48 * intensity)
        .fillRect(0, 0, width, edgeY)
        .fillRect(0, height - edgeY, width, edgeY)
        .fillRect(0, edgeY, edgeX, height - edgeY * 2)
        .fillRect(width - edgeX, edgeY, edgeX, height - edgeY * 2);
      // Brief crimson ringing flash right after collision
      if (intensity > 0.65) {
        const flash = (intensity - 0.65) / 0.35;
        g.fillStyle(0x8c1c26, flash * 0.26).fillRect(0, 0, width, height);
      }
    }
    if (this.fistImpact) {
      const { side, left } = this.fistImpact;
      const fraction = left / 0.19;
      const sweep = 1 - fraction;
      // Visceral close-up crimson flash & splatter smear across the lens
      g.fillStyle(0x6e141c, fraction * 0.24).fillRect(0, 0, width, height);
      const fistPx = Math.max(6, Math.round(height / 42 * (0.75 + fraction * 0.6)));
      const fx = width * (0.5 + side * (0.04 - sweep * 0.22));
      const fy = height * (0.48 + sweep * 0.08);
      const sx = width * (0.5 + side * 0.62);
      const sy = height * (0.64 + sweep * 0.12);
      drawMaulerFist(g, sx, sy, fx, fy, fistPx, side, Math.min(1, fraction * 1.25));
      // Motion blood droplets flung off the impact knuckles
      const dropPx = Math.max(3, Math.round(height / 140));
      for (let i = 0; i < 6; i++) {
        const dx = fx - side * (i * 14 + sweep * 95);
        const dy = fy + ((i % 3) - 1) * 26 + sweep * 24;
        g.fillStyle(i % 2 === 0 ? 0xb83037 : 0x7c1c24, fraction * 0.85)
          .fillRect(Math.round(dx), Math.round(dy), dropPx * (2 + i % 2), dropPx);
      }
    }
  }
}
