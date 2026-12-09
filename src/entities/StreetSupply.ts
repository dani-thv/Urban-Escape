import type Phaser from 'phaser';
import { GAME_CONSTANTS as WORLD } from '../config/GameConfig';
import { WEAPONS } from '../config/GameplayBalance';
import { PerspectiveEngine } from '@systems/world/PerspectiveEngine';

export const SCRAP = 'SCRAP';
export const AMMO = 'AMMO';

const COLLAPSE_TIME = 0.55;
const ARRIVAL_TIME = 0.62;

export class StreetSupply {
  declare type: typeof SCRAP | typeof AMMO;
  declare graphics: Phaser.GameObjects.Graphics;
  declare sprite: Phaser.GameObjects.Image | null;
  declare point: object;
  declare laneIndex: number;
  declare z: number;
  declare previousZ: number;
  declare health: number | undefined;
  declare maxHealth: number | undefined;
  declare recovery: boolean | undefined;
  declare dust: number;
  declare age: number;
  declare fragile: boolean | undefined;
  declare demolished: boolean;
  declare collected: boolean;
  declare arrivalSound: boolean;
  declare scrapRow: { bypassed?: boolean };

  constructor(scene: Phaser.Scene, type: typeof SCRAP | typeof AMMO) {
    this.type = type;
    this.graphics = scene.add.graphics().setDepth(type === SCRAP ? 9 : 7);
    this.sprite = type === SCRAP
      ? scene.add.image(0, 0, 'scrap_boards').setOrigin(0.5, 1).setVisible(false).setDepth(9)
      : null;
    this.point = {};
  }

  spawn(lane: number, z: number, health?: number, recovery?: boolean, fragile?: boolean) {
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
    if (this.sprite) {
      const key = fragile ? 'scrap_boards' : lane === -1 ? 'scrap_metal_left' : 'scrap_metal_right';
      if (this.sprite.texture.key !== key) this.sprite.setTexture(key);
      this.sprite.setVisible(false);
    }
  }

  update(delta: number, speed: number) {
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

  get intact() { return this.type === SCRAP && !this.demolished && (!this.fragile || this.health! > 0); }

  demolish() {
    this.demolished = true;
    this.dust = COLLAPSE_TIME;
    this.sprite?.setVisible(false);
  }

  shoot(damage: number) {
    if (this.fragile) this.health = Math.max(0, this.health! - damage);
    this.dust = this.intact ? 0.16 : COLLAPSE_TIME;
    if (!this.intact) this.sprite?.setVisible(false);
    return !this.intact;
  }

  reaches(playerLane: number, tolerance = 0) {
    return this.z <= WORLD.COLLISION_Z_THRESHOLD && this.previousZ >= WORLD.DESPAWN_Z &&
      (this.recovery || Math.abs(playerLane - this.laneIndex) <= tolerance);
  }

  render(playerX: number, cameraY: number) {
    const g = this.graphics;
    const depth = 10 + Math.max(0, Math.round(WORLD.Z_MAX - this.z));
    if (g.depth !== depth) g.setDepth(depth);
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
    const sprite = this.sprite;

    if (this.intact && sprite) {
      const arrival = Math.min(1, this.age / ARRIVAL_TIME);
      const opacity = Math.min(1, arrival * 2.2);
      const landing = Math.min(1, arrival * 1.45);
      const lift = (1 - landing) ** 2 * 3.8 * size;
      const bounce = Math.max(0, 1 - Math.abs(arrival - 0.73) * 9) * size * 0.25;

      // Ground contact shadow
      g.fillStyle(0x090807, 0.58 * opacity);
      g.fillRect(x - size * 4.7, y - size * 0.28, size * 9.4, size * 0.56);

      // Swap to damaged boards texture when shot
      if (this.fragile) {
        const wanted = this.health! < this.maxHealth! ? 'scrap_boards_damaged' : 'scrap_boards';
        if (sprite.texture.key !== wanted) sprite.setTexture(wanted);
      }

      // Render high-res weathered scrap/boards texture tucked seamlessly together (zero lane gaps!)
      const dispW = WORLD.LANE_WIDTH * (this.fragile ? 1.16 : 1.08) * scale;
      const dispH = WORLD.LANE_WIDTH * 0.88 * scale;
      sprite.setVisible(true)
        .setDepth(this.fragile ? depth - 1 : depth)
        .setAlpha(opacity)
        .setPosition(Math.round(x), Math.round(y - lift - bounce))
        .setDisplaySize(dispW, dispH);

      // Shot-count pips above fragile wooden planks
      if (this.fragile) {
        const max = Math.ceil(this.maxHealth! / WEAPONS.pistol.damage);
        const shots = Math.ceil(this.health! / WEAPONS.pistol.damage);
        for (let i = 0; i < max; i++) {
          g.fillStyle(i < shots ? 0xd1b27c : 0x3d3029, Math.max(0, (arrival - 0.65) / 0.35));
          g.fillRect(x + (i - max / 2) * size, y - dispH - size * 0.9, size * 0.72, Math.max(1, size * 0.26));
        }
      }

      // Dust cloud puff when barricades drop onto the street
      if (arrival > 0.48 && arrival < 1) {
        const spread = (arrival - 0.48) / 0.52;
        g.fillStyle(0x8f7960, 0.44 * (1 - spread));
        for (let i = -3; i <= 3; i++) {
          g.fillRect(x + (i * (1.2 + spread) - 0.2) * size, y - (0.4 + Math.sin(spread * Math.PI)) * size,
            size * 0.4, Math.max(1, size * 0.24));
        }
      }
    } else {
      sprite?.setVisible(false);
    }

    // Splinters / metal sparks on hit and full collapse
    if (this.dust > 0) {
      const progress = 1 - this.dust / (this.intact ? 0.16 : COLLAPSE_TIME);
      for (let i = -4; i <= 4; i++) {
        const spread = this.intact ? progress * 1.3 : 1.2 + progress * 2.1;
        const height = this.intact ? 4 + Math.abs(i % 3) : (5 + Math.abs(i % 3)) * (1 - progress ** 2);
        g.fillStyle(this.fragile ? (i % 2 ? 0x997858 : 0x6b4f39) : 0x9b8d77, 1 - progress);
        g.fillRect(x + i * spread * size, y - size * height, size * 0.44, size * (this.intact ? 0.25 : 1.1));
      }
      if (!this.intact) {
        g.fillStyle(0x8b7a64, (1 - progress) * 0.32);
        const width = size * (2 + 9 * progress);
        g.fillRect(x - width / 2, y - size * 0.9, width, size * 0.9);
      }
    }
  }

  project(lane: number, playerX: number, cameraY: number) {
    return PerspectiveEngine.project(lane, WORLD.BASE_WORLD_Y, this.z, playerX, cameraY, this.point);
  }

  drawBox(lane: number, playerX: number, cameraY: number) {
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
  deactivate() {
    this.graphics.clear();
    this.sprite?.setVisible(false);
  }
  destroy() {
    this.graphics.destroy();
    this.sprite?.destroy();
  }
}
