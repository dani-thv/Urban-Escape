import { GAME_CONSTANTS as WORLD } from '../config/GameConfig.js';
import { ALIEN_CONFIG } from '../config/GameplayBalance.js';
import { settings } from '../config/Settings.js';
import { PerspectiveEngine } from '../systems/PerspectiveEngine.js';
import { drawAlien, drawFire, drawMaulerFist } from '../ui/AlienArt.js';

export const ALIEN = 'alien';
const CONTACT = WORLD.COLLISION_Z_THRESHOLD;
const IMPACT_TIME = 0.26;
const COLLAPSE_TIME = 0.42;
const IMPACT_COLORS = [0xf1ad79, 0xd36a57, 0x94363a];

export class RoadAlien {
  constructor(scene) {
    this.type = ALIEN;
    this.ink = scene.add.graphics().setDepth(8).setVisible(false);
  }

  spawn(lane, z, encounter) {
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

  update(delta, speed) {
    const next = this.z - delta * speed;
    this.z = this.resolved || this.dead ? next : Math.max(CONTACT, next);
  }

  get targetable() {
    return !this.dead && this.exposed && this.z >= WORLD.DESPAWN_Z;
  }

  shoot(damage) {
    this.health = Math.max(0, this.health - damage);
    this.impactAge = 0;
    this.hitDirection *= -1;
    this.dead = this.health === 0;
    if (this.dead) this.punches.length = 0;
    return this.dead;
  }

  isDespawned() {
    return this.z < WORLD.DESPAWN_Z && !this.bolt && !this.punches.length && (!this.dead || this.impactAge >= COLLAPSE_TIME);
  }
  deactivate() { this.ink.clear().setVisible(false); }
  destroy() { this.ink.destroy(); }

  render({ playerX, cameraY }, captive = false) {
    const g = this.ink;
    const depth = captive ? 1199 : 10 + Math.max(0, Math.round(WORLD.Z_MAX - this.z));
    if (g.depth !== depth) g.setDepth(depth);
    g.clear();
    if (this.dead ? this.impactAge < COLLAPSE_TIME : this.z >= WORLD.DESPAWN_Z) {
      const z = this.dead ? Math.max(this.z, CONTACT + 42) : this.z;
      const ground = PerspectiveEngine.projectTemp(this.laneIndex, WORLD.BASE_WORLD_Y, z, playerX, cameraY);
      const pixel = Math.max(1, Math.round(ground.scale * 8));
      const impact = Math.max(0, 1 - this.impactAge / IMPACT_TIME);
      const collapse = this.dead ? this.impactAge / COLLAPSE_TIME : 0;
      g.fillStyle(0x0d0c0d, 0.8).fillRect(ground.x - 8 * pixel, ground.y - pixel, 16 * pixel, 2 * pixel);
      if (this.id === 'cocoon') {
        const fragments = 8;
        for (let i = 0; i < fragments; i++) {
          const x = ground.x + (i - 4) * 2 * pixel;
          const y = ground.y + ((i * 3) % 5 - 2) * pixel - Math.sin(this.rise * Math.PI) * (i % 3) * pixel * 5;
          g.fillStyle(i % 2 ? 0x635045 : 0x3e302e, 0.9).fillRect(x, y, 2 * pixel, pixel);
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
        drawAlien(g, this.id, x, base, bodyPixel, this.age, reveal * (1 - collapse), attack, red);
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
      for (let i = 4; i > 0; i--) {
        const tail = PerspectiveEngine.projectTemp(lane - this.bolt.turn * i * 0.07, -18, z + i * 48, playerX, cameraY);
        drawFire(g, tail.x, tail.y, Math.max(1, Math.round(tail.scale * (5 - i * 0.7))), this.age + i * 0.07, 0.66 - i * 0.11);
      }
      const { x, y, scale } = PerspectiveEngine.projectTemp(lane, -18, z, playerX, cameraY);
      drawFire(g, x, y, Math.max(1, Math.round(scale * 8)), this.age);
    }
    for (const punch of this.punches) {
      const shoulder = PerspectiveEngine.projectTemp(this.laneIndex + punch.side * 0.25, -34,
        Math.max(95, this.z), playerX, cameraY);
      const sx = shoulder.x;
      const sy = shoulder.y;
      const fist = PerspectiveEngine.projectTemp(this.laneIndex + punch.side * 0.09, -8, punch.z, playerX, cameraY);
      drawMaulerFist(g, sx, sy, fist.x, fist.y, Math.max(2, Math.round(fist.scale * 7)), punch.side);
    }
  }

  renderImpact(x, y, pixel, energy) {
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
