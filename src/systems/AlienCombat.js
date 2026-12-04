import { GAME_CONSTANTS as WORLD, VIEW } from '../config/GameConfig.js';
import { ALIEN_CONFIG, wingCarrySeconds, wingFirstSide } from '../config/GameplayBalance.js';
import { settings } from '../config/Settings.js';
import { drawAlienGrip, drawFire, drawMaulerFist, drawWingTalons } from '../ui/AlienArt.js';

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
    const { chaseSystem: chase, audioManager: audio } = this.scene;
    const fireMultiplier = id === 'ember' ? 1 - this.scene.upgrades.fireResistance : 1;
    chase.takeDamage(amount * fireMultiplier, 0);
    if (chase.health <= 0) {
      this.scene.triggerGameOver(id);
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
    const { pistol, audioManager } = this.scene;
    const killed = alien.shoot(damage);
    audioManager.playAlienImpact(alien.id, weapon, killed);
    if (!killed) return;
    if (this.captive === alien) {
      this.captive = null;
      this.scene.playerState.setInvulnerable(0.45);
      audioManager.playAlienCue('release');
    }
    pistol.collect(ALIEN_CONFIG.ammoReward);
  }

  update(delta, worldDelta, travel, alien) {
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
      this.damage('cocoon', (this.captive.profile.drain + this.captive.tier * 1.6) * delta, true);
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
        const segment = Math.min(2, Math.floor(progress * 3));
        const t = ease(clamp((progress * 3 - segment) * 1.34, 0, 1));
        carry.lane = carry.path[segment] + (carry.path[segment + 1] - carry.path[segment]) * t;
      }
    }
    if (this.scene.isGameOver) return;
    if (alien) this.updateAlien(alien, delta, worldDelta, travel);
    if (!this.scene.isGameOver) this.render();
  }

  updateAlien(alien, delta, worldDelta, travel) {
    const { playerState: player, audioManager: audio, upgrades } = this.scene;
    const lane = player.playerX / WORLD.LANE_WIDTH;
    alien.age += delta;
    alien.impactAge += delta;
    if (alien.bolt) {
      const bolt = alien.bolt;
      if (bolt.z > alien.profile.lockDepth) {
        const target = alien.tier >= 2 ? lane : bolt.targetLane;
        bolt.turn = clamp((target - bolt.lane) * 5, -3.3, 3.3);
        bolt.lane += bolt.turn * worldDelta;
      } else {
        bolt.turn = 0;
      }
      bolt.z -= travel + (alien.profile.projectileSpeed + alien.tier * alien.profile.speedStep) * worldDelta;
      if (bolt.z <= CONTACT) {
        if (Math.abs(lane - bolt.lane) < 0.44 && player.jumpHeight < 100) this.ignite(alien, alien.damage);
        alien.bolt = null;
      }
    }
    if (this.scene.isGameOver || alien.dead) return;
    if (!alien.signaled && alien.z <= alien.profile.cue) {
      alien.signaled = true;
      alien.exposed = true;
      audio.playAlienCue(alien.id);
      if (alien.id === 'ember') alien.bolt = { z: alien.z, lane: alien.laneIndex, targetLane: Math.round(lane), turn: 0 };
    }
    if (alien.id === 'mauler' && alien.signaled) this.updatePunches(alien, worldDelta, travel, lane);
    if (this.scene.isGameOver) return;
    if (alien.id === 'cocoon' && alien.exposed) alien.rise = Math.min(1, alien.rise + worldDelta * 3.8);
    if (alien.resolved || alien.z > CONTACT) return;
    alien.resolved = true;
    if (Math.abs(lane - alien.laneIndex) >= 0.42 || upgrades.parrying) return;
    if (alien.id !== 'wing' && this.scene.roadTools.aboveTraffic) return;

    if (alien.id === 'mauler') {
      this.damage('mauler', alien.profile.contactDamage + alien.tier * alien.profile.damageStep);
      if (this.scene.isGameOver) return;
      this.stunTime = alien.profile.stunSeconds;
      player.setLane(alien.laneIndex);
      audio.playAlienCue('slam');
    } else if (alien.id === 'ember') {
      this.ignite(alien, alien.profile.contactDamage + alien.tier * alien.profile.damageStep);
    } else if (alien.id === 'cocoon') {
      this.captive = alien;
      this.damage('cocoon', alien.damage);
      if (!this.scene.isGameOver) audio.playTentacleStrain(0.84);
    } else if (alien.id === 'wing') {
      if (upgrades.anchored) {
        audio.playAlienCue('release');
        return;
      }
      this.scene.roadTools.airborne = false;
      const duration = wingCarrySeconds(alien.tier);
      const side = wingFirstSide(alien.laneIndex);
      this.carry = { path: [lane, side, -side, side], lane,
        slow: alien.profile.slow, damage: alien.damage, duration, remaining: duration };
      audio.playAlienCue('snatch');
    }
  }

  ignite(alien, damage) {
    if (!this.damage('ember', damage) || this.scene.isGameOver) return;
    this.burn = { remaining: alien.profile.burnTime, dps: alien.profile.burnDps + alien.tier };
    this.scene.audioManager.playAlienCue('ignite');
  }

  updatePunches(alien, worldDelta, travel, lane) {
    const { profile, tier } = alien;
    const { playerState, audioManager } = this.scene;
    alien.punchTimer -= worldDelta;
    if (alien.punchTimer <= 0 && alien.z > CONTACT + 38 && alien.punchesThrown < (tier >= 3 ? 3 : 2)) {
      const side = alien.punchesThrown % 2 === 0 ? -1 : 1;
      alien.punches.push({ z: alien.z, side });
      alien.punchesThrown++;
      alien.punchTimer += profile.punchInterval - Math.min(0.14, tier * 0.025);
      audioManager.playAlienCue('punch');
    }
    for (let i = 0; i < alien.punches.length;) {
      const punch = alien.punches[i];
      punch.z -= travel + (profile.punchSpeed + tier * 38) * worldDelta;
      if (punch.z > CONTACT) {
        i++;
        continue;
      }
      alien.punches.splice(i, 1);
      if (Math.abs(lane - alien.laneIndex) >= 0.44 || playerState.duckFactor >= profile.duckClearance) continue;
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
