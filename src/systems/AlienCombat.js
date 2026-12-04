import { GAME_CONSTANTS as WORLD, VIEW } from '../config/GameConfig.js';
import { ALIEN_CONFIG, LEVEL_CONFIG, wingCarrySeconds, wingFirstSide } from '../config/GameplayBalance.js';
import { ALIEN } from '../entities/RoadAlien.js';
import { motionTime } from './SegmentRules.js';
import { settings } from '../config/Settings.js';
import { drawAlienGrip, drawFire, drawMaulerFist, drawWingTalons } from '../ui/AlienArt.js';
import { Achievements } from './Achievements.js';

const CONTACT = WORLD.COLLISION_Z_THRESHOLD;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const ease = value => value * value * (3 - 2 * value);

export class AlienCombat {
  constructor(scene) {
    this.scene = scene;
    this.effect = scene.add.graphics().setDepth(1200);
    this.reset();
  }

  reset() {
    this.captive = null;
    this.carry = null;
    this.burn = null;
    this.slowTime = 0;
    this.slow = 1;
    this.stunTime = 0;
    this.age = 0;
    this.nextPainAt = 0;
    this.fistImpact = null;
    this.effect.clear();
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

  playerActions(actions) {
    if (!this.busy) return actions;
    return { ...actions, moveLeft: false, moveRight: false, jump: false, duck: false,
      targetLane: this.carry?.lane ?? this.captive?.laneIndex ?? null };
  }

  damage(id, amount, sustained = false) {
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

  hitAlien(alien, damage, weapon = this.scene.pistol.id) {
    if (alien.dead) return;
    const { pistol, audioManager } = this.scene;
    const killed = alien.shoot(damage);
    audioManager.playAlienImpact(alien.id, weapon, killed);
    if (!killed) return;
    if (this.captive === alien) {
      this.captive = null;
      this.scene.playerState.setInvulnerable(0.45);
      audioManager.playAlienCue('release');
    }
    pistol.collect(alien.ammoReward);
  }

  damageDuringCarry(amount) {
    const carry = this.carry;
    if (!carry) return false;
    const profile = ALIEN_CONFIG.types.wing;
    const budget = Math.min(profile.impactPerObstacle, profile.carryImpactCap - carry.impactDamage, amount);
    if (budget <= 0 || !this.damage('wing', budget)) return false;
    carry.impactDamage += budget;
    return true;
  }

  update(delta, worldDelta, travel, objects) {
    this.age += delta;
    if (this.fistImpact) {
      this.fistImpact.left -= delta;
      if (this.fistImpact.left <= 0) this.fistImpact = null;
    }
    this.slowTime = Math.max(0, this.slowTime - delta);
    this.stunTime = Math.max(0, this.stunTime - delta);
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
      this.damage('cocoon', (this.captive.profile.drain + this.captive.tier * this.captive.profile.drainStep) * delta, true);
      if (this.scene.isGameOver) return;
    }
    if (this.carry) {
      const carry = this.carry;
      carry.remaining -= delta;
      if (carry.remaining <= 0) {
        this.damage('wing', carry.damage);
        if (!this.scene.isGameOver) this.scene.audioManager.playAlienCue('drop');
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

  updateAlien(alien, delta, worldDelta, travel) {
    const { playerState: player, audioManager: audio, upgrades } = this.scene;
    const lane = player.playerX / WORLD.LANE_WIDTH;
    alien.age += delta;
    alien.impactAge += delta;
    if (alien.bolt) {
      const bolt = alien.bolt;
      const { profile, tier } = alien;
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
      this.damage('mauler', alien.profile.contactDamage + alien.tier * alien.profile.damageStep);
      if (this.scene.isGameOver) return;
      this.stunTime = alien.profile.stunSeconds;
      player.setLane(alien.laneIndex);
      audio.playAlienCue('slam');
    } else if (alien.id === 'ember') {
      if (alien.age < alien.interruptUntil) return;
      this.ignite(alien, alien.profile.contactDamage + alien.tier * alien.profile.damageStep);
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
      const turns = alien.profile.turns[alien.tier];
      const path = [lane, ...Array.from({ length: turns }, (_, index) => index % 2 === 0 ? side : -side)];
      this.carry = { path, lane, impactDamage: 0,
        slow: alien.profile.slow, damage: alien.damage, duration, remaining: duration };
      audio.playAlienCue('snatch');
    }
  }

  ignite(alien, damage) {
    if (!this.damage('ember', damage) || this.scene.isGameOver) return;
    this.burn = {
      remaining: alien.profile.burnTime + alien.tier * alien.profile.burnTimeStep,
      dps: alien.profile.burnDps + alien.tier * alien.profile.burnDpsStep
    };
    this.scene.audioManager.playAlienCue('ignite');
  }

  updatePunches(alien, worldDelta, travel, lane) {
    const { profile, tier } = alien;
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
    if (this.fistImpact) {
      const { side, left } = this.fistImpact;
      const fraction = left / 0.19;
      drawMaulerFist(g, width * (0.5 + side * 0.55), height * 0.52,
        width * (0.5 + side * (0.08 + 0.23 * (1 - fraction))), height * 0.46,
        Math.max(5, Math.round(height / 42 * (0.7 + fraction * 0.8))), side, fraction);
    }
  }
}
