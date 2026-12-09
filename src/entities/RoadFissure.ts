import type Phaser from 'phaser';
import { GAME_CONSTANTS as WORLD, VIEW } from '../config/GameConfig';
import { PerspectiveEngine } from '@systems/world/PerspectiveEngine';

export const FISSURE = 'FISSURE';

const FRACTURES = [-0.12, 0.09, -0.15, 0.16, -0.05, 0.1, -0.09, 0.04];
const SEGMENT = WORLD.FISSURE_LENGTH / FRACTURES.length;
const ERUPTION_DISTANCE = 860;
const CRACK_CUE = 0.10;
const clamp = (value: number) => Math.max(0, Math.min(1, value));

export class RoadFissure {
  declare type: typeof FISSURE;
  declare graphics: Phaser.GameObjects.Graphics;
  declare points: object[];
  declare despawned: boolean;
  declare laneIndex: number;
  declare z: number;
  declare phase: number;
  declare eruptionTime: number;
  declare crackSoundPending: boolean;

  constructor(scene: Phaser.Scene) {
    this.type = FISSURE;
    this.graphics = scene.add.graphics().setDepth(8);
    this.points = [{}, {}, {}, {}];
    this.despawned = true;
  }

  spawn(lane: number, z: number) {
    this.laneIndex = lane;
    this.z = z;
    this.phase = Math.random() * Math.PI * 2;
    this.eruptionTime = 0;
    this.crackSoundPending = false;
    this.despawned = false;
  }

  update(delta: number, speed: number) {
    this.z -= delta * speed;
    this.phase += delta * 4;
    if (this.z <= ERUPTION_DISTANCE && this.eruptionTime < 0.7) {
      const previous = this.eruptionTime;
      this.eruptionTime += delta;
      if (previous < CRACK_CUE && this.eruptionTime >= CRACK_CUE) this.crackSoundPending = true;
    }
    this.despawned = this.z + WORLD.FISSURE_LENGTH < WORLD.Z_MIN;
  }

  consumeCrackSound() {
    const pending = this.crackSoundPending;
    this.crackSoundPending = false;
    return pending;
  }

  touches(playerX: number) {
    return !this.despawned && this.z <= WORLD.Z_MIN + 12 &&
      this.z + WORLD.FISSURE_LENGTH >= WORLD.Z_MIN &&
      Math.abs(playerX / WORLD.LANE_WIDTH - this.laneIndex) < 0.43;
  }

  render(playerX: number, cameraY: number) {
    const g = this.graphics;
    g.clear();
    if (this.eruptionTime === 0) return;
    const lane = this.laneIndex;
    const ground = WORLD.BASE_WORLD_Y;
    const project = PerspectiveEngine.project;
    const points = this.points;

    for (let i = FRACTURES.length - 1; i >= 0; i--) {
      const age = this.eruptionTime - i * 0.012;
      if (age <= 0) continue;
      const split = clamp((age - 0.07) / 0.19);
      const rise = clamp((age - 0.18) / 0.25);
      const z = this.z + i * SEGMENT;
      const near = Math.max(WORLD.Z_MIN, z);
      const far = Math.min(WORLD.Z_MAX, z + SEGMENT);
      if (near >= far) continue;
      const offsetA = FRACTURES[i];
      const offsetB = FRACTURES[(i + 1) % FRACTURES.length];
      const center = (depth: number) => lane + offsetA + (offsetB - offsetA) * (depth - z) / SEGMENT;
      const a = center(near);
      const b = center(far);
      const width = (i % 3 === 0 ? 0.37 : 0.28) * (0.05 + 0.95 * split);
      project(a - width, ground, near, playerX, cameraY, points[0]);
      project(a + width, ground, near, playerX, cameraY, points[1]);
      project(b + width, ground, far, playerX, cameraY, points[2]);
      project(b - width, ground, far, playerX, cameraY, points[3]);
      g.fillStyle(split === 0 ? 0x615043 : i % 2 ? 0x271d18 : 0x3b2b22, 1);
      g.fillPoints(points, true);
      project(a - width * 0.66, ground, near, playerX, cameraY, points[0]);
      project(a + width * 0.62, ground, near, playerX, cameraY, points[1]);
      project(b + width * 0.62, ground, far, playerX, cameraY, points[2]);
      project(b - width * 0.66, ground, far, playerX, cameraY, points[3]);
      if (split > 0) {
        g.fillStyle(0x100b0a, 1);
        g.fillPoints(points, true);
      }

      if (i % 2 === 0 && z >= WORLD.Z_MIN && z <= WORLD.Z_MAX) {
        const root = PerspectiveEngine.projectTemp(lane + offsetA, ground, z, playerX, cameraY);
        if (root.x < -VIEW.width * 0.3 || root.x > VIEW.width * 1.3) continue;
        if (rise > 0) this.drawTendril(g, root, i, 1 - (1 - rise) ** 2);
        if (split > 0 && age < 0.53) this.drawChips(g, root, age, i);
      }
    }
  }

  drawChips(g: Phaser.GameObjects.Graphics, root: ReturnType<typeof PerspectiveEngine.project>, age: number, index: number) {
    const flight = clamp((age - 0.11) / 0.42);
    for (let i = 0; i < 5; i++) {
      const direction = i % 2 ? 1 : -1;
      const x = root.x + direction * (17 + i * 7) * flight * root.scale;
      const y = root.y - (28 + (i + index) % 5 * 12) * Math.sin(flight * Math.PI) * root.scale;
      const size = Math.max(1, Math.round(root.scale * (3 + i % 3)));
      g.fillStyle(i % 2 ? 0x66574b : 0x8e7865, 1 - flight);
      g.fillRect(Math.round(x), Math.round(y), size * 2, size);
    }
  }

  drawTendril(g: Phaser.GameObjects.Graphics, root: ReturnType<typeof PerspectiveEngine.project>, index: number, rise: number) {
    const sway = Math.sin(this.phase + index) * 16;
    const direction = index % 4 ? 1 : -1;
    for (let segment = 0; segment < 11; segment++) {
      const p = segment / 10;
      const height = root.scale * segment * 8 * rise;
      const width = Math.max(2, root.scale * (21 - 17 * p));
      const x = root.x + root.scale * (direction * 68 + sway) * p ** 2 * rise;
      const y = root.y - height;
      g.fillStyle(0x4a2d28, 1);
      g.fillRect(x - width / 2, y, width, Math.max(2, root.scale * 10 * rise));
      g.fillStyle(0x775045, 0.9);
      g.fillRect(x - width / 2, y, Math.max(1, width * 0.22), Math.max(2, root.scale * 9 * rise));
    }
  }

  deactivate() {
    this.despawned = true;
    this.graphics.clear();
  }

  isDespawned() { return this.despawned; }

  destroy() { this.graphics.destroy(); }
}
