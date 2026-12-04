import { GAME_CONSTANTS as WORLD } from '../config/GameConfig.js';
import { WEAPONS } from '../config/GameplayBalance.js';
import { PerspectiveEngine } from '../systems/PerspectiveEngine.js';

export const SCRAP = 'SCRAP';
export const AMMO = 'AMMO';

// Asymmetrical silhouettes for broken planks, bags and stacked tire treads.
const WRECKAGE = [
  ['....ii...', '...iIii..', '..iiiiiw.', '.ssiitww.', 'sstttwwws', 'sttmtwwss', 'sttttwmss', 'mmtmmmsss', 'mmmmmmmmm'],
  ['..t......', '.ttt.ii..', '.tmt.iIi.', 'ttttiiii.', 'ttmtissss', 'ttttissss', 'mmtiiwsms', 'mmiiwwmms', 'mmmmmmmmm']
];
const BOARDS = ['..w....w.', '..W....w.', '.ww...ww.', 'wwWwWwWww', 'w.w.w.w.w', 'w.W.w.W.w', 'wwwwWwwww', '.w.w.w.w.', 'wwwwwwwww'];
const MATERIAL = { w: 0x71513a, W: 0xc2a078, m: 0x35322e, s: 0x4b473f, t: 0x1b1917, i: 0x4a4c47, I: 0x74766e };
const COLLAPSE_TIME = 0.55;
const ARRIVAL_TIME = 0.62;

export class StreetSupply {
  constructor(scene, type) {
    this.type = type;
    this.graphics = scene.add.graphics().setDepth(type === SCRAP ? 9 : 7);
    this.point = {};
  }

  spawn(lane, z, health, recovery, fragile) {
    this.laneIndex = lane;
    this.z = this.previousZ = z;
    this.health = this.maxHealth = health;
    this.recovery = recovery;
    this.fragile = fragile;
    this.demolished = false;
    this.collected = false;
    this.dust = 0;
    this.age = 0;
    this.arrivalSound = false;
  }

  update(delta, speed) {
    this.previousZ = this.z;
    this.z -= delta * speed;
    this.dust = Math.max(0, this.dust - delta);
    if (this.type === SCRAP && this.laneIndex === 0 && this.age < 0.34 && this.age + delta >= 0.34) {
      this.arrivalSound = true;
    }
    this.age += delta;
  }

  consumeArrivalSound() {
    const pending = this.arrivalSound;
    this.arrivalSound = false;
    return pending;
  }

  get intact() { return this.type === SCRAP && !this.demolished && (!this.fragile || this.health > 0); }

  demolish() {
    this.demolished = true;
    this.dust = COLLAPSE_TIME;
  }

  shoot(damage) {
    if (this.fragile) this.health = Math.max(0, this.health - damage);
    this.dust = this.intact ? 0.16 : COLLAPSE_TIME;
    return !this.intact;
  }

  reaches(playerLane, tolerance = 0) {
    return this.z <= WORLD.COLLISION_Z_THRESHOLD && this.previousZ >= WORLD.DESPAWN_Z &&
      (this.recovery || Math.abs(playerLane - this.laneIndex) <= tolerance);
  }

  render(playerX, cameraY) {
    const g = this.graphics;
    g.clear();
    if (this.type === AMMO) {
      if (this.recovery) {
        for (const lane of WORLD.LANES) this.drawBox(lane, playerX, cameraY);
      } else {
        this.drawBox(this.laneIndex, playerX, cameraY);
      }
      return;
    }
    const { x, y, scale } = this.project(this.laneIndex, playerX, cameraY);
    const size = WORLD.LANE_WIDTH / 9 * scale;
    if (this.intact) {
      const sprite = this.fragile ? BOARDS : WRECKAGE[this.laneIndex === -1 ? 0 : 1];
      const arrival = Math.min(1, this.age / ARRIVAL_TIME);
      const opacity = Math.min(1, arrival * 2.2);
      g.fillStyle(0x090807, 0.6 * opacity);
      g.fillRect(x - size * 4.5, y - size * 0.25, size * 9, size * 0.52);
      sprite.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          const tile = row[c];
          const color = this.fragile && tile === 'W' && this.health < this.maxHealth ? 0x9e6151 : MATERIAL[tile];
          if (!color) continue;
          const landing = Math.min(1, Math.max(0, arrival * 1.65 - (c % 3) * 0.22 - (8 - r) * 0.035));
          const lift = (1 - landing) ** 2 * (3 + (c + r) % 3) * size;
          const bounce = Math.max(0, 1 - Math.abs(arrival - 0.73) * 9) * size * 0.24;
          g.fillStyle(color, opacity);
          const left = Math.round(x + (c - 4.5) * size);
          const top = Math.round(y + (r - 9) * size - lift - bounce);
          g.fillRect(left, top, Math.round(x + (c - 3.5) * size) - left, Math.round(y + (r - 8) * size - lift - bounce) - top);
        }
      });
      if (this.fragile) {
        const max = Math.ceil(this.maxHealth / WEAPONS.pistol.damage);
        const shots = Math.ceil(this.health / WEAPONS.pistol.damage);
        for (let i = 0; i < max; i++) {
          g.fillStyle(i < shots ? 0xd1b27c : 0x3d3029, Math.max(0, (arrival - 0.65) / 0.35));
          g.fillRect(x + (i - max / 2) * size, y - size * 10, size * 0.72, Math.max(1, size * 0.26));
        }
      }
      if (arrival > 0.48 && arrival < 1) {
        const spread = (arrival - 0.48) / 0.52;
        g.fillStyle(0x8f7960, 0.44 * (1 - spread));
        for (let i = -3; i <= 3; i++) {
          g.fillRect(x + (i * (1.2 + spread) - 0.2) * size, y - (0.4 + Math.sin(spread * Math.PI)) * size,
            size * 0.4, Math.max(1, size * 0.24));
        }
      }
    }
    if (this.dust > 0) {
      const progress = 1 - this.dust / (this.intact ? 0.16 : COLLAPSE_TIME);
      for (let i = -4; i <= 4; i++) {
        const spread = this.intact ? progress * 1.3 : 1.2 + progress * 2.1;
        const height = this.intact ? 4 + Math.abs(i % 3) : (5 + Math.abs(i % 3)) * (1 - progress ** 2);
        g.fillStyle(this.fragile ? MATERIAL[i % 2 ? 'W' : 'w'] : 0x9b8d77, 1 - progress);
        g.fillRect(x + i * spread * size, y - size * height, size * 0.44, size * (this.intact ? 0.25 : 1.1));
      }
      if (!this.intact) {
        g.fillStyle(0x8b7a64, (1 - progress) * 0.32);
        const width = size * (2 + 9 * progress);
        g.fillRect(x - width / 2, y - size * 0.9, width, size * 0.9);
      }
    }
  }

  project(lane, playerX, cameraY) {
    return PerspectiveEngine.project(lane, WORLD.BASE_WORLD_Y, this.z, playerX, cameraY, this.point);
  }

  drawBox(lane, playerX, cameraY) {
    const { x, y, scale } = this.project(lane, playerX, cameraY);
    const size = scale * 7;
    const g = this.graphics;
    g.fillStyle(0x1b1916, 1);
    g.fillRect(x - 5 * size, y - 4 * size, 10 * size, 4 * size);
    g.fillStyle(0x716047, 1);
    g.fillRect(x - 4 * size, y - 5 * size, 8 * size, 3 * size);
    g.fillStyle(0xc7a674, 1);
    for (let i = -1; i <= 1; i++) g.fillRect(x + i * size * 2 - size / 2, y - 4 * size, size, size * 2);
  }

  isDespawned() { return this.collected || this.previousZ < WORLD.DESPAWN_Z; }
  deactivate() { this.graphics.clear(); }
  destroy() { this.graphics.destroy(); }
}
