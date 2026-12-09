import type Phaser from 'phaser';
import type { PlayerState } from './PlayerState';
import { GAME_CONSTANTS as WORLD } from '../config/GameConfig';
import { LEVEL_CONFIG } from '../config/GameplayBalance';
import { PerspectiveEngine } from '@systems/world/PerspectiveEngine';

export const ROAD_HOLE = 'ROAD_HOLE';
const PLAYER_DEPTH = WORLD.Z_MIN + 16;
const { length: LENGTH, rimRadius: RIM_RADIUS, clearance: CLEARANCE } = LEVEL_CONFIG.roadHole;
// Uneven points around the lip, in lane widths and fractions of hole length.
const LIP_POINTS = [
  [-0.39, -0.12], [-0.33, -0.34], [-0.14, -0.48], [0.09, -0.43],
  [0.29, -0.48], [0.41, -0.24], [0.37, 0.04], [0.45, 0.21],
  [0.28, 0.38], [0.08, 0.49], [-0.17, 0.41], [-0.39, 0.31], [-0.44, 0.10]
];
const clamp = (value: number) => Math.max(0, Math.min(1, value));

type Projection = ReturnType<typeof PerspectiveEngine.project>;

export class RoadHole {
  declare type: typeof ROAD_HOLE;
  declare graphics: Phaser.GameObjects.Graphics;
  declare points: Projection[];
  declare crackPoints: Projection[];
  declare despawned: boolean;
  declare laneIndex: number;
  declare z: number;
  declare age: number;
  declare resolved: boolean;
  declare openSound: boolean;

  constructor(scene: Phaser.Scene) {
    this.type = ROAD_HOLE;
    this.graphics = scene.add.graphics().setDepth(7);
    this.points = LIP_POINTS.map(() => ({ x: 0, y: 0, scale: 0, visible: false }));
    this.crackPoints = Array.from({ length: 3 }, () => ({ x: 0, y: 0, scale: 0, visible: false }));
    this.despawned = true;
  }

  spawn(lane: number, z: number) {
    this.laneIndex = lane;
    this.z = z;
    this.age = 0;
    this.openSound = false;
    this.resolved = false;
    this.despawned = false;
  }

  update(delta: number, speed: number) {
    this.z -= delta * speed;
    if (this.z < 885 && this.age < 0.5) {
      const previous = this.age;
      this.age += delta;
      if (previous < 0.10 && this.age >= 0.10) this.openSound = true;
    }
    this.despawned = this.z + LENGTH < WORLD.Z_MIN;
  }

  consumeOpenSound() {
    const pending = this.openSound;
    this.openSound = false;
    return pending;
  }

  catches(player: Pick<PlayerState, 'jumpHeight' | 'playerX'>) {
    if (this.resolved || this.despawned || player.jumpHeight >= CLEARANCE) return false;
    const radius = RIM_RADIUS * this.opening;
    if (radius <= 0) return false;

    const depth = (PLAYER_DEPTH - this.z - LENGTH / 2) / (LENGTH * radius);
    if (Math.abs(depth) > 0.5) return false;

    // Use the same irregular rim as the drawing, even during a lane change.
    const lane = (player.playerX / WORLD.LANE_WIDTH - this.laneIndex) / radius;
    let inside = false;
    let [prevX, prevZ] = LIP_POINTS[LIP_POINTS.length - 1];
    for (const [nextX, nextZ] of LIP_POINTS) {
      if ((prevZ > depth) !== (nextZ > depth)) {
        const edgeX = prevX + (nextX - prevX) * (depth - prevZ) / (nextZ - prevZ);
        if (lane < edgeX) inside = !inside;
      }
      prevX = nextX;
      prevZ = nextZ;
    }
    this.resolved = inside;
    return inside;
  }

  get opening() {
    const growth = clamp((this.age - 0.075) / 0.32);
    return 1 - (1 - growth) ** 2;
  }

  render(playerX: number, cameraY: number) {
    const g = this.graphics;
    g.clear();
    if (this.age <= 0) return;
    if (this.z > WORLD.Z_MAX || this.z + LENGTH < WORLD.Z_MIN) return;

    const split = clamp(this.age / 0.13);
    const opening = this.opening;
    const center = this.z + LENGTH / 2;
    const ground = WORLD.BASE_WORLD_Y + 0.5;
    const project = (lane: number, z: number, out: Projection) => PerspectiveEngine.project(
      this.laneIndex + lane, ground, Math.max(WORLD.Z_MIN, Math.min(WORLD.Z_MAX, z)), playerX, cameraY, out
    );

    // Branching fractures propagate outward before their center drops away.
    const [start, elbow, end] = this.crackPoints;
    for (let i = 0; i < LIP_POINTS.length; i += 2) {
      const [x, z] = LIP_POINTS[i];
      const reach = split * (1.05 + i % 3 * 0.17);
      project(0, center, start);
      project(x * reach * 0.52, center + z * LENGTH * reach * 0.62 + 7, elbow);
      project(x * reach, center + z * LENGTH * reach, end);
      g.lineStyle(Math.min(5, Math.max(1, end.scale * 1.8)), 0x776052, 0.86);
      g.beginPath();
      g.moveTo(start.x, start.y);
      g.lineTo(elbow.x, elbow.y);
      g.lineTo(end.x, end.y);
      g.strokePath();
    }

    if (opening <= 0) return;
    const band = (radius: number, color: number) => {
      LIP_POINTS.forEach(([x, z], i) => {
        project(x * radius * opening, center + z * LENGTH * radius * opening, this.points[i]);
      });
      g.fillStyle(color, 1);
      g.fillPoints(this.points, true);
    };
    band(1.17, 0x5f4e41);
    band(RIM_RADIUS, 0x352822);
    band(0.86, 0x080709);

    if (this.age >= 0.49) return;
    const flight = clamp((this.age - 0.10) / 0.39);
    for (let i = 0; i < LIP_POINTS.length; i += 2) {
      const [x, z] = LIP_POINTS[i];
      const spread = opening * (0.72 + flight * 0.61);
      const p = project(x * spread, center + z * LENGTH * spread, end);
      const unit = Math.max(1, Math.min(12, Math.round(p.scale * (4 + i % 3))));
      const lift = Math.sin(Math.PI * flight) * unit * (3 + i % 3);
      g.fillStyle(i % 4 ? 0x826a55 : 0x55463a, 1 - flight);
      g.fillRect(Math.round(p.x), Math.round(p.y - lift), unit * 2, unit);
    }
  }

  deactivate() {
    this.despawned = true;
    this.graphics.clear();
  }

  isDespawned() { return this.despawned; }
  destroy() { this.graphics.destroy(); }
}
