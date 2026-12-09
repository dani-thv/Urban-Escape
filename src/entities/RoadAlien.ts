import type Phaser from 'phaser';
import type { PlayerState } from './PlayerState';
import { GAME_CONSTANTS as WORLD } from '../config/GameConfig';
import { ALIEN_CONFIG, type AlienId, type alienStats } from '../config/GameplayBalance';
import { settings } from '../config/Settings';
import { PerspectiveEngine } from '@systems/world/PerspectiveEngine';
import { drawAlien, drawCocoon, drawCocoonDeath, drawEmber, drawEmberAshDeath, drawEmberExplosion, drawFire, drawMauler, drawMaulerBloodBurst, drawMaulerFist, drawWing, drawWingFlashDeath, type EmberPose, type MaulerPose, type MaulerShoulders } from '@ui/art/AlienArt';

export const ALIEN = 'alien';
const CONTACT = WORLD.COLLISION_Z_THRESHOLD;
const IMPACT_TIME = 0.26;
const COLLAPSE_TIME = 0.42;
const MAULER_BURST_TIME = 0.74;
const EMBER_ASH_TIME = 0.80;
const EMBER_EXPLODE_TIME = 0.58;
const WING_FLASH_TIME = 0.72;
const COCOON_DEATH_TIME = 0.96;
const IMPACT_COLORS = [0xf1ad79, 0xd36a57, 0x94363a];

export class RoadAlien {
  declare type: typeof ALIEN;
  declare ink: Phaser.GameObjects.Graphics;
  declare laneIndex: number;
  declare z: number;
  declare tier: number;
  declare health: number;
  declare maxHealth: number;
  declare damage: number;
  declare cue: number;
  declare attackAfter: number;
  declare ammoReward: number;
  declare interruptUntil: number;
  declare age: number;
  declare impactAge: number;
  declare hitDirection: number;
  declare rise: number;
  declare punchesThrown: number;
  declare punchTimer: number;
  declare boltFired: boolean;
  declare boltAge: number;
  declare exploded: boolean;
  declare signaled: boolean;
  declare resolved: boolean;
  declare exposed: boolean;
  declare dead: boolean;
  declare id: AlienId;
  declare profile: typeof ALIEN_CONFIG.types[AlienId];
  declare bolt: { z: number; lane: number; turn: number; locked: boolean } | null;
  declare punches: { z: number; side: number }[];

  constructor(scene: Phaser.Scene) {
    this.type = ALIEN;
    this.ink = scene.add.graphics().setDepth(8).setVisible(false);
  }

  spawn(lane: number, z: number, encounter: ReturnType<typeof alienStats> & { attackAfter?: number }) {
    this.laneIndex = lane;
    this.z = z;
    this.id = encounter.id;
    this.tier = encounter.tier;
    this.profile = ALIEN_CONFIG.types[this.id];
    this.health = this.maxHealth = encounter.health;
    this.damage = encounter.damage;
    this.cue = encounter.cue;
    this.attackAfter = encounter.attackAfter ?? -Infinity;
    this.boltFired = false;
    this.boltAge = Infinity;
    this.exploded = false;
    this.ammoReward = encounter.reward;
    this.interruptUntil = 0;
    this.age = 0;
    this.impactAge = Infinity;
    this.hitDirection = -1;
    this.signaled = false;
    this.resolved = false;
    this.exposed = this.id !== 'cocoon';
    this.rise = 0;
    this.dead = false;
    this.bolt = null;
    this.punches = [];
    this.punchesThrown = 0;
    this.punchTimer = 0;
    this.ink.setVisible(true);
  }

  update(delta: number, speed: number) {
    const next = this.z - delta * speed;
    this.z = this.resolved || this.dead ? next : Math.max(CONTACT, next);
  }

  get targetable() {
    return !this.dead && this.exposed && this.z >= WORLD.DESPAWN_Z;
  }

  shoot(damage: number) {
    this.health = Math.max(0, this.health - damage);
    this.impactAge = 0;
    this.hitDirection *= -1;
    this.dead = this.health === 0;
    if (this.dead) this.punches.length = 0;
    return this.dead;
  }

  detonateEmber() {
    this.exploded = true;
    this.dead = true;
    this.impactAge = 0;
  }

  private deathDuration() {
    if (this.id === 'mauler') return MAULER_BURST_TIME;
    if (this.id === 'ember') return this.exploded ? EMBER_EXPLODE_TIME : EMBER_ASH_TIME;
    if (this.id === 'wing') return WING_FLASH_TIME;
    if (this.id === 'cocoon') return COCOON_DEATH_TIME;
    return COLLAPSE_TIME;
  }

  isDespawned() {
    return this.z < WORLD.DESPAWN_Z && !this.bolt && !this.punches.length && (!this.dead || this.impactAge >= this.deathDuration());
  }
  deactivate() { this.ink.clear().setVisible(false); }
  destroy() { this.ink.destroy(); }

  render({ playerX, cameraY }: Pick<PlayerState, 'playerX' | 'cameraY'>, captive = false) {
    const g = this.ink;
    const depth = captive ? 1199 : 10 + Math.max(0, Math.round(WORLD.Z_MAX - this.z));
    if (g.depth !== depth) g.setDepth(depth);
    g.clear();
    let maulerShoulders: MaulerShoulders | null = null;
    let bodyRed = false;
    const deathTime = this.deathDuration();
    if (this.dead ? this.impactAge < deathTime : this.z >= WORLD.DESPAWN_Z) {
      const z = this.dead ? Math.max(this.z, CONTACT + 42) : this.z;
      const ground = PerspectiveEngine.projectTemp(this.laneIndex, WORLD.BASE_WORLD_Y, z, playerX, cameraY);
      const smoothPx = Math.max(0.5, ground.scale * 8);
      const pixel = Math.max(1, Math.round(smoothPx));
      const impact = Math.max(0, 1 - this.impactAge / IMPACT_TIME);
      const collapse = this.dead ? Math.min(1, this.impactAge / deathTime) : 0;
      if (!this.dead) {
        g.fillStyle(0x0d0c0d, 0.8).fillRect(
          Math.round(ground.x - 8 * smoothPx), Math.round(ground.y - smoothPx),
          Math.max(2, Math.round(16 * smoothPx)), Math.max(1, Math.round(2 * smoothPx))
        );
      }
      if (this.id === 'cocoon' && !this.dead) {
        // Slimy organic fissure pulsing slightly before Madre Crisálida erupts (continuous scale, no popping)
        const oozeW = Math.max(2, Math.round(10 * smoothPx));
        const oozeH = Math.max(1, Math.round(1.1 * smoothPx));
        g.fillStyle(0x7c8559, 0.55).fillRect(Math.round(ground.x - oozeW * 0.5), Math.round(ground.y - oozeH * 0.5), oozeW, oozeH);
        const fragments = 8;
        for (let i = 0; i < fragments; i++) {
          const fx = ground.x + (i - 4) * 2 * smoothPx;
          const fy = ground.y + ((i * 3) % 5 - 2) * smoothPx - Math.sin(this.rise * Math.PI) * (i % 3) * smoothPx * 5;
          const fw = Math.max(1, Math.round(2 * smoothPx));
          const fh = Math.max(1, Math.round(smoothPx));
          g.fillStyle(i % 2 ? 0x635045 : 0x3e302e, 0.9).fillRect(Math.round(fx), Math.round(fy), fw, fh);
        }
      }
      if (this.exposed) {
        const reveal = this.id === 'cocoon' ? this.rise : 1;
        const attack = Math.max(0, 1 - this.z / this.profile.cue);
        const lift = this.id === 'wing' ? (9 - attack * 7 + Math.sin(this.age * 7) * 2) * pixel * (1 - collapse) : 0;
        const base = ground.y - lift + (1 - reveal) * pixel * 13;
        const recoil = this.hitDirection * pixel * impact * 2.6;
        const x = ground.x + recoil;
        const bodyPixel = Math.max(1, Math.round(pixel * (1 - collapse * 0.42)));
        const red = settings.get('flashes') && impact > 0.38;
        bodyRed = red;
        if (this.id === 'mauler') {
          if (this.dead) {
            const burstScale = Math.max(0.5, ground.scale * 8);
            // Brief violent red bloat for ~0.09s right before rupturing into gore
            if (collapse < 0.12) {
              const bloat = 1 + (collapse / 0.12) * 0.16;
              drawMauler(g, x, base, burstScale * bloat, this.age, 1, 1, true);
            }
            drawMaulerBloodBurst(g, ground.x, ground.y, burstScale, collapse);
          } else {
            const leftPunch = this.punches.some(p => p.side < 0) ? 1 : 0;
            const rightPunch = this.punches.some(p => p.side > 0) ? 1 : 0;
            const maulerProfile = this.profile as typeof ALIEN_CONFIG.types.mauler;
            const maxPunches = this.tier >= maulerProfile.extraPunchTier ? 3 : 2;
            let windupSide = 0;
            let windup = 0;
            if (this.punchesThrown < maxPunches) {
              const nextSide = this.punchesThrown % 2 === 0 ? -1 : 1;
              const nextBusy = nextSide < 0 ? leftPunch > 0 : rightPunch > 0;
              if (!nextBusy) {
                if (!this.signaled && this.z < this.cue * 1.28) {
                  windupSide = nextSide;
                  windup = Math.max(0, Math.min(1, 1 - (this.z - this.cue) / (this.cue * 0.28)));
                } else if (this.signaled && this.punchTimer > 0) {
                  const interval = Math.max(0.15, maulerProfile.punchInterval - this.tier * maulerProfile.intervalStep);
                  windupSide = nextSide;
                  windup = Math.max(0, Math.min(1, 1 - this.punchTimer / interval));
                }
              }
            }
            const pose: MaulerPose = { leftPunch, rightPunch, windupSide, windup };
            const maulerScale = Math.max(0.5, ground.scale * 8);
            maulerShoulders = drawMauler(g, x, base, maulerScale, this.age, reveal, attack, red, pose);
          }
        } else if (this.id === 'ember') {
          const emberScale = Math.max(0.5, ground.scale * 8);
          if (this.dead) {
            if (this.exploded) {
              if (collapse < 0.18) {
                const flare = 1 + (collapse / 0.18) * 0.24;
                drawEmber(g, x, base, emberScale * flare, this.age, 1, 1, true, { spit: 1 });
              }
              drawEmberExplosion(g, ground.x, ground.y, emberScale, collapse);
            } else {
              if (collapse < 0.24) {
                const crumbleAlpha = 1 - collapse / 0.24;
                drawEmber(g, x, base + collapse * emberScale * 5, emberScale, this.age, crumbleAlpha, 0, red);
              }
              drawEmberAshDeath(g, ground.x, ground.y, emberScale, collapse);
            }
          } else {
            let charge = 0;
            let spit = 0;
            if (!this.boltFired && this.z < this.cue * 1.35) {
              charge = Math.max(0, Math.min(1, 1 - (this.z - this.cue) / (this.cue * 0.35)));
            } else if (this.boltFired && this.boltAge < 0.45) {
              spit = Math.max(0, 1 - this.boltAge / 0.45);
            }
            const pose: EmberPose = { charge, spit };
            drawEmber(g, x, base, emberScale, this.age, reveal, attack, red, pose);
          }
        } else if (this.id === 'wing') {
          const wingScale = Math.max(0.5, ground.scale * 8);
          const wingLift = (9 - attack * 7 + Math.sin(this.age * 7) * 2) * wingScale * (1 - collapse);
          const wingBase = ground.y - wingLift;
          if (this.dead) {
            if (collapse < 0.20) {
              drawWing(g, x, wingBase, wingScale * (1 + collapse * 0.6), this.age, 1 - collapse / 0.20, 1, false, { bleed: 1 });
            }
            drawWingFlashDeath(g, x, wingBase, wingScale, collapse);
          } else {
            const bleed = Math.min(1, impact * 1.45 + (1 - this.health / Math.max(1, this.maxHealth)) * 0.7);
            drawWing(g, x, wingBase, wingScale, this.age, reveal, attack, red, { bleed });
          }
        } else if (this.id === 'cocoon') {
          const cocoonScale = Math.max(0.5, ground.scale * 8);
          if (this.dead) {
            drawCocoonDeath(g, ground.x, ground.y, cocoonScale, this.age, collapse);
          } else {
            const cocoonBase = ground.y + (1 - reveal) * cocoonScale * 13;
            drawCocoon(g, x, cocoonBase, cocoonScale, this.age, reveal, attack, red, {
              damage: Math.min(1, impact * 1.4),
              rise: this.rise
            });
          }
        } else {
          drawAlien(g, this.id, x, base, bodyPixel, this.age, reveal * (1 - collapse), attack, red);
        }
        if (impact > 0) this.renderImpact(x, base - bodyPixel * 9, pixel, impact);
        if (!this.dead && this.health < this.maxHealth && this.z > CONTACT + 30) {
          const x = ground.x - 6 * pixel;
          const y = base - (this.id === 'wing' ? 15 : 20) * pixel;
          g.fillStyle(0x181415, 0.9).fillRect(x, y, 12 * pixel, 2 * pixel);
          g.fillStyle(impact > 0 ? 0xd36a57 : 0x9b6555, 1)
            .fillRect(x, y, Math.ceil(12 * pixel * this.health / this.maxHealth), pixel);
        }
      }
    }
    if (this.bolt) {
      const { lane, z } = this.bolt;
      const startZ = Math.max(this.z, this.cue, CONTACT + 1);
      // Home vertically toward the player's chest/face (including when ducking, cameraY > 0),
      // while staying low if the player jumps high over it (cameraY < 0)
      const targetY = Math.max(8, cameraY + 12);
      const boltY = (bz: number) => {
        const t = Math.max(0, Math.min(1, 1 - (bz - CONTACT) / (startZ - CONTACT)));
        const smooth = t * t * (3 - 2 * t);
        return -30 + (targetY + 30) * smooth;
      };
      for (let i = 4; i > 0; i--) {
        const tz = z + i * 48;
        const tail = PerspectiveEngine.projectTemp(lane - this.bolt.turn * i * 0.07, boltY(tz), tz, playerX, cameraY);
        drawFire(g, tail.x, tail.y, Math.max(1, Math.round(tail.scale * (5 - i * 0.7))), this.age + i * 0.07, 0.66 - i * 0.11);
      }
      const { x, y, scale } = PerspectiveEngine.projectTemp(lane, boltY(z), z, playerX, cameraY);
      drawFire(g, x, y, Math.max(1, Math.round(scale * 8)), this.age);
    }
    for (const punch of this.punches) {
      let sx: number;
      let sy: number;
      if (maulerShoulders) {
        const sh = punch.side < 0 ? maulerShoulders.left : maulerShoulders.right;
        sx = sh.x;
        sy = sh.y;
      } else {
        const shoulder = PerspectiveEngine.projectTemp(this.laneIndex + punch.side * 0.25, -34,
          Math.max(95, this.z), playerX, cameraY);
        sx = shoulder.x;
        sy = shoulder.y;
      }
      const fist = PerspectiveEngine.projectTemp(this.laneIndex + punch.side * 0.08, -8, punch.z, playerX, cameraY);
      const fistPx = Math.max(1.5, Math.min(28, fist.scale * 7));
      drawMaulerFist(g, sx, sy, fist.x, fist.y, fistPx, punch.side, 1, bodyRed);
    }
  }

  renderImpact(x: number, y: number, pixel: number, energy: number) {
    const px = Math.max(2, Math.round(pixel * 0.6));
    const progress = 1 - energy;
    for (let i = 0; i < (this.dead ? 10 : 6); i++) {
      const direction = i * 2.4;
      const radius = pixel * (1 + progress * (4 + i % 3));
      const dx = Math.round(Math.cos(direction) * radius);
      const dy = Math.round(Math.sin(direction) * radius + progress ** 2 * pixel * 2);
      this.ink.fillStyle(IMPACT_COLORS[i % IMPACT_COLORS.length], energy)
        .fillRect(Math.round(x) + dx, Math.round(y) + dy, px, px);
    }
  }
}
