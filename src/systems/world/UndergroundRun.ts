import type Phaser from 'phaser';
import type { PlayerState } from '@entities/PlayerState';
import type { AudioManager } from '@systems/audio/AudioManager';
import type { Pistol } from '@systems/combat/Pistol';
import type { ChaseSystem } from './ChaseSystem';
import { GAME_CONSTANTS as WORLD, VIEW } from '@config/GameConfig';
import { CARD_CONFIG, LEVEL_CONFIG } from '@config/GameplayBalance';
import { settings } from '@config/Settings';
import { PerspectiveEngine, type Projection } from '@systems/world/PerspectiveEngine';
import { debugRun, type SegmentPlanner, type PlannedRow, type currentPhase } from '@systems/world/SegmentPlanner';

interface TunnelOptions {
  planner: SegmentPlanner;
  random: () => number;
  phase: ReturnType<typeof currentPhase>;
  chase: ChaseSystem;
  pistol: Pistol;
}

type MovementActions = Parameters<PlayerState['update']>[2];
type ProjectPoint = (lane: number, y: number, z: number) => Projection;
type TunnelObstacle = { z: number; lane: number; type: string; passed: boolean };
type TunnelSegment = ReturnType<SegmentPlanner['next']>;

const TUNNEL = LEVEL_CONFIG.tunnel;
const EXIT = TUNNEL.exit;
const LAND_AT = 0.54;
const STAND_AT = 2.83;
const RUN_AT = 3.8;
// Time since impact and how far the eyelids are open.
const LANDING_EYELIDS = [
  [0, 0], [0.31, 0], [0.66, 1], [0.86, 1],
  [0.99, 0], [1.17, 0], [1.37, 1], [1.61, 1],
  [1.73, 0], [1.91, 0], [2.14, 1]
];
const TUNNEL_EDGE = 1.75;
const CEILING = WORLD.BASE_WORLD_Y - 315;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

function planTunnel(planner: SegmentPlanner, random: () => number, phase: TunnelOptions['phase'],
  report: (segment: TunnelSegment) => void) {
  const exitLane = Math.floor(random() * 3) - 1;
  const exit = { at: EXIT, minSeconds: TUNNEL.exitClearSeconds,
    cells: WORLD.LANES.map(lane => lane === exitLane ? 'exit' : 'wall') };
  const speed = () => TUNNEL.speed * Math.max(...CARD_CONFIG.tools.mask.tunnelSpeed);
  const rows: PlannedRow[] = [];
  while (rows.length < TUNNEL.rows) {
    const segment = planner.next({
      ...phase, difficulty: Math.max(2, phase.difficulty), speed, start: TUNNEL.startLead,
      previous: rows.at(-1), maxRows: Math.min(TUNNEL.segmentRows, TUNNEL.rows - rows.length), exit
    });
    if (!segment.rows.length) break;
    rows.push(...segment.rows);
    report(segment);
  }
  const obstacles = rows.flatMap(row => row.cells.flatMap((type, lane) =>
    type === 'clear' ? [] : [{ z: row.at, lane: lane - 1, type, passed: false }]));
  return { exitLane, obstacles };
}

export class UndergroundRun {
  declare scene: Phaser.Scene;
  declare player: PlayerState;
  declare audio: AudioManager;
  declare onLanding: () => boolean;
  declare mode: 'fall' | 'run' | 'climb';
  declare floorPoints: Projection[];
  declare obstacles: TunnelObstacle[];
  declare world: Phaser.GameObjects.Graphics;
  declare shade: Phaser.GameObjects.Graphics;
  declare surfaceLane: number;
  declare age: number;
  declare distance: number;
  declare hits: number;
  declare hitLimit: number;
  declare speed: number;
  declare exitLane: number;
  declare hitAge: number;
  declare climbLaneOffset: number;
  declare lastRung: number;
  declare hitWall: boolean;
  declare landed: boolean;
  declare fatalFall: boolean;

  constructor(scene: Phaser.Scene, player: PlayerState, audio: AudioManager, onLanding: () => boolean,
    hitLimit: number, { planner, random, phase, chase, pistol }: TunnelOptions) {
    this.scene = scene;
    this.player = player;
    this.audio = audio;
    this.onLanding = onLanding;
    this.surfaceLane = player.lane;
    this.mode = 'fall';
    this.age = 0;
    this.distance = 0;
    this.hits = 0;
    this.hitLimit = hitLimit;
    this.speed = 0;
    const tunnel = planTunnel(planner, random, phase, segment => debugRun('segmento túnel', {
      mode: segment.mode, template: segment.template, difficulty: segment.difficulty,
      spent: segment.spent, budget: segment.budget, route: segment.route,
      lead: chase.monsterDistance, health: chase.health, ammo: pistol.rounds + pistol.reserve
    }));
    this.exitLane = tunnel.exitLane;
    this.hitWall = false;
    this.hitAge = 1;
    this.landed = false;
    this.floorPoints = Array.from({ length: 4 }, () => ({ x: 0, y: 0, scale: 0, visible: false }));
    this.obstacles = tunnel.obstacles;
    this.world = scene.add.graphics().setDepth(1600);
    this.shade = scene.add.graphics().setDepth(1601);
    this.audio.playFallCry();
  }

  update(delta: number, actions: MovementActions, speedMultiplier = 1, parrying = false): 'caught' | 'surface' | null {
    this.age += delta;
    this.hitAge += delta;
    if (this.mode === 'fall' && !this.landed && this.age >= LAND_AT) {
      this.landed = true;
      this.fatalFall = !this.onLanding();
      this.player.reset();
      this.audio.playFallLanding();
    }
    if (this.mode === 'fall' && this.age >= RUN_AT) {
      if (this.fatalFall) return 'caught';
      this.mode = 'run';
      this.age = 0;
      this.audio.startMusic('underground');
    }

    if (this.mode === 'run') this.advance(delta, actions, speedMultiplier, parrying);
    if (this.mode === 'climb' && this.age >= 1.38) return 'surface';
    this.render();
    return this.hitWall || this.hits >= this.hitLimit ? 'caught' : null;
  }

  advance(delta: number, actions: MovementActions, speedMultiplier: number, parrying: boolean) {
    const baseSpeed = TUNNEL.speed * speedMultiplier * (this.hitAge < TUNNEL.hitSlowTime ? TUNNEL.hitSlowMultiplier : 1);
    this.player.update(delta, this.speed || baseSpeed, actions);
    this.speed = baseSpeed * this.player.movementMultiplier;
    this.distance += delta * this.speed;
    for (const obstacle of this.obstacles) {
      if (obstacle.passed || obstacle.z - this.distance > WORLD.COLLISION_Z_THRESHOLD) continue;
      obstacle.passed = true;
      const sameLane = Math.abs(this.player.playerX / WORLD.LANE_WIDTH - obstacle.lane) < 0.41;
      const dodged = obstacle.type === 'jump' ? this.player.jumpHeight > 66 :
        obstacle.type === 'duck' && this.player.duckFactor > 0.45;
      if (sameLane && !dodged && !parrying) {
        this.hits++;
        this.hitAge = 0;
        this.audio.playSlimeImpact();
        if (settings.get('screenShake')) this.scene.cameras.main.shake(180, 0.009);
        if (this.hits >= this.hitLimit) return;
      }
    }

    if (this.distance >= EXIT - WORLD.COLLISION_Z_THRESHOLD) {
      this.speed = 0;
      const lane = this.player.playerX / WORLD.LANE_WIDTH;
      if (Math.abs(lane - this.exitLane) >= 0.46) {
        if (parrying) {
          this.distance = EXIT - WORLD.COLLISION_Z_THRESHOLD;
          return;
        }
        this.hitWall = true;
        this.audio.playHit();
        return;
      }
      this.mode = 'climb';
      this.age = 0;
      this.climbLaneOffset = this.player.playerX / WORLD.LANE_WIDTH;
      this.lastRung = -1;
    }
  }

  render() {
    const { width: w, height: h, cx } = VIEW;
    const active = this.mode === 'run';
    this.world.clear();
    this.shade.clear();

    if (this.mode === 'climb') {
      this.drawClimb(w, h, cx);
      return;
    }

    if (this.mode === 'fall' && !this.landed) {
      const opacity = clamp(this.age / (LAND_AT - 0.06));
      this.shade.fillStyle(0x070505, opacity);
      this.shade.fillRect(0, 0, w, h);
      for (let i = 0; i < 10; i++) {
        const x = w * (0.12 + (i * 0.137) % 0.77);
        const y = h * (1 - (i * 0.21 + this.age * 3.6) % 1);
        this.shade.fillStyle(0x7b6555, opacity * (1 - opacity) * 0.55);
        this.shade.fillRect(Math.round(x), Math.round(y), 2, h * (0.04 + opacity * 0.15));
      }
      return;
    }

    const g = this.world;
    const rising = clamp((this.age - STAND_AT) / (RUN_AT - STAND_AT));
    const cameraY = active ? this.player.cameraY : 88 * (1 - rising * rising * (3 - 2 * rising));
    const playerX = this.player.playerX;
    const floor = this.floorPoints;
    const exitZ = EXIT - this.distance;
    const ground = WORLD.BASE_WORLD_Y;
    const project = PerspectiveEngine.project;
    const at: ProjectPoint = (lane, y, z) => PerspectiveEngine.projectTemp(lane, y, z, playerX, cameraY);
    g.fillStyle(0x100b0b, 1);
    g.fillRect(0, 0, w, h);
    project(-TUNNEL_EDGE, ground, WORLD.Z_MIN, playerX, cameraY, floor[0]);
    project(TUNNEL_EDGE, ground, WORLD.Z_MIN, playerX, cameraY, floor[1]);
    project(TUNNEL_EDGE, ground, WORLD.Z_MAX, playerX, cameraY, floor[2]);
    project(-TUNNEL_EDGE, ground, WORLD.Z_MAX, playerX, cameraY, floor[3]);
    g.fillStyle(0x231817, 1);
    g.fillPoints(floor, true);
    if (exitZ < WORLD.Z_MAX) this.drawExitWall(Math.max(WORLD.Z_MIN, exitZ), at);
    for (let i = 13; i >= 0; i--) {
      const ribIndex = Math.floor(this.distance / 69) + i;
      const z = 58 + i * 69 - this.distance % 69;
      if (z < 36 || z >= exitZ) continue;
      const leftFoot = at(-TUNNEL_EDGE, ground, z);
      const left = leftFoot.x;
      const bottom = leftFoot.y;
      const scale = leftFoot.scale;
      const right = at(TUNNEL_EDGE, ground, z).x;
      const top = at(-TUNNEL_EDGE, CEILING, z).y;
      const x = (left + right) / 2;
      const y = top + (bottom - top) * 0.53;
      const rib = Math.max(2, Math.round(11 * scale));
      g.fillStyle(ribIndex % 2 ? 0x3a2725 : 0x4b302c, 1);
      g.fillRect(left, top, rib, bottom - top);
      g.fillRect(right, top, rib, bottom - top);
      g.fillRect(left, top, right - left, rib);
      g.fillStyle(0x695044, 0.62);
      g.fillRect(left + rib, top + rib, right - left - rib, Math.max(1, rib * 0.33));
      g.fillStyle(0x533933, 0.75);
      for (const side of [-1, 1]) {
        for (let j = 0; j < 5; j++) {
          const xx = x + side * (TUNNEL_EDGE * WORLD.LANE_WIDTH - 20 - j * 9) * scale;
          g.fillRect(xx, y - j * 7 * scale, rib, (22 + j * 2) * scale);
        }
      }
      if (z < 425 && ribIndex % 3 === 0) {
        const side = ribIndex % 2 ? -1 : 1;
        this.drawWallTentacle(side < 0 ? left : right, y, scale, side, ribIndex);
      }
      g.fillStyle(0x705649, 0.28);
      g.fillRect(x - 98 * scale, bottom - rib, 196 * scale, rib);
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obstacle = this.obstacles[i];
      const z = obstacle.z - this.distance;
      if (z > WORLD.Z_MAX || z < WORLD.Z_MIN) continue;
      const p = at(obstacle.lane, ground, z);
      if (obstacle.type === 'wall') {
        this.drawLaneTentacle(p, obstacle.lane, z, at);
      } else {
        this.drawObstacle(p, obstacle.type, i);
      }
    }

    if (this.mode === 'fall') {
      this.drawLandingBlink(w, h);
      return;
    }

    if (active && this.hitAge < 0.34 && settings.get('flashes')) {
      this.shade.fillStyle(0x4d2019, (1 - this.hitAge / 0.34) * 0.31);
      this.shade.fillRect(0, 0, w, h);
    }
    if (active && this.hitAge < 0.43 && settings.get('flashes')) {
      const blink = this.hitAge < 0.075
        ? this.hitAge / 0.075
        : 1 - clamp((this.hitAge - 0.075) / 0.355);
      this.drawEyelids(w, h, 1 - blink * 0.97);
    }
  }

  drawLandingBlink(w: number, h: number) {
    const sinceImpact = this.age - LAND_AT;
    for (let i = 1; i < LANDING_EYELIDS.length; i++) {
      const [until, open] = LANDING_EYELIDS[i];
      if (sinceImpact > until) continue;
      const [from, prior] = LANDING_EYELIDS[i - 1];
      const progress = clamp((sinceImpact - from) / (until - from));
      this.drawEyelids(w, h, prior + (open - prior) * progress);
      return;
    }
  }

  drawEyelids(w: number, h: number, aperture: number) {
    if (aperture >= 1) return;
    const closed = Math.ceil((1 - aperture) * h / 2);
    const g = this.shade;
    g.fillStyle(0x080606, 1);
    if (aperture <= 0) {
      g.fillRect(0, 0, w, h);
      return;
    }
    g.fillRect(0, 0, w, closed);
    g.fillRect(0, h - closed, w, closed);
    g.fillStyle(0x211717, 0.76);
    g.fillRect(0, closed - 3, w, 3);
    g.fillRect(0, h - closed, w, 3);
  }

  drawWallTentacle(x: number, y: number, scale: number, side: number, index: number) {
    const g = this.world;
    const pulse = Math.sin(this.distance / 122 + index);
    for (let step = 0; step < 13; step++) {
      const p = step / 12;
      const px = Math.round(x - side * (step * 7 + pulse * p * 14) * scale);
      const py = Math.round(y + (Math.sin(p * 3.4) * 51 - p * 30) * scale);
      const width = Math.max(2, Math.ceil(10 * scale));
      const height = Math.max(2, Math.ceil((18 - 14 * p) * scale));
      g.fillStyle(0x4d2e29, 1);
      g.fillRect(px, py, width, height);
      g.fillStyle(0x735045, 0.8);
      g.fillRect(px, py, width, Math.max(1, Math.round(scale * 2)));
    }
  }

  drawExitWall(z: number, at: ProjectPoint) {
    const g = this.world;
    for (const lane of [-1, 0, 1]) {
      const left = at(lane === -1 ? -TUNNEL_EDGE : lane - 0.5, CEILING, z);
      const x = left.x;
      const top = left.y;
      const scale = left.scale;
      const right = at(lane === 1 ? TUNNEL_EDGE : lane + 0.5, WORLD.BASE_WORLD_Y, z);
      const bottom = right.y;
      const width = right.x - x;
      const height = bottom - top;
      g.fillStyle(0x3c2825, 1);
      g.fillRect(x - 1, top, width + 2, height + 1);
      g.fillStyle(0x695045, 1);
      g.fillRect(x, top, Math.max(2, scale * 8), height);
      if (lane === this.exitLane) {
        g.fillStyle(0x191310, 1);
        g.fillRect(x + width * 0.16, top + height * 0.05, width * 0.68, height * 0.95);
        g.fillStyle(0xd5a66a, 0.72);
        g.fillRect(x + width * 0.16, top + height * 0.035, width * 0.68, Math.max(2, scale * 9));
        this.drawLadder(x + width / 2, bottom, width * 0.48, height * 0.93);
      } else {
        for (let row = 1; row < 6; row++) {
          g.fillStyle(row % 2 ? 0x584039 : 0x2b1d1b, 1);
          g.fillRect(x + width * 0.07, top + height * row / 6, width * 0.87, Math.max(2, scale * 4));
        }
      }
    }
  }

  drawLaneTentacle(point: Projection, lane: number, z: number, at: ProjectPoint) {
    const g = this.world;
    const tip = point.x - lane * 58 * point.scale;
    const root = at(lane * TUNNEL_EDGE, WORLD.BASE_WORLD_Y - 130, z);
    const thickness = Math.max(4, root.scale * 28);
    const stepWidth = Math.ceil(Math.abs(tip - root.x) / 16);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const x = Math.round(root.x + (tip - root.x) * t);
      const y = Math.round(root.y + Math.sin(t * 4 + this.distance / 110) * t * 25 * root.scale);
      const body = Math.max(2, thickness * (1 - t * 0.72));
      g.fillStyle(0x6f3d33, 1);
      g.fillRect(x - stepWidth / 2, y, stepWidth + 2, body);
      g.fillStyle(0xaf7256, 0.87);
      g.fillRect(x - stepWidth / 2, y, stepWidth + 2, Math.max(1, root.scale * 4));
    }
  }

  drawObstacle(p: Projection, type: string, index: number) {
    const g = this.world;
    const s = p.scale;
    const jump = type === 'jump';
    if (!jump) {
      const roof = p.y - (WORLD.BASE_WORLD_Y - CEILING) * s;
      for (const offset of [-68, -18, 51, 76]) {
        const stem = Math.max(2, Math.round(s * (offset % 3 + 8)));
        const x = Math.round(p.x + offset * s);
        g.fillStyle(0x463431, 1);
        g.fillRect(x, roof, stem, (WORLD.BASE_WORLD_Y - CEILING - 132) * s);
        g.fillStyle(0x73534a, 0.75);
        g.fillRect(x, roof, Math.max(1, stem * 0.26), (WORLD.BASE_WORLD_Y - CEILING - 138) * s);
      }
    }
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const x = p.x + (t - 0.5) * 184 * s;
      const bulge = Math.sin(t * Math.PI);
      const ripple = Math.sin(this.distance * 0.025 + i + index) * 6;
      const y = p.y - (jump ? (12 + bulge * 52) : (126 + ripple + bulge * 11)) * s;
      const width = Math.ceil(16 * s);
      g.fillStyle(jump ? 0x644036 : 0x644d49, 1);
      g.fillRect(x, y, width, (jump ? 12 + bulge * 52 : 25 + ripple) * s);
      g.fillStyle(jump ? 0xa26c52 : 0x9b796b, 1);
      g.fillRect(x, y, width, Math.max(1, s * 4));
      if (!jump && i % 3 === 0) {
        g.fillStyle(0x8b6257, 1);
        g.fillRect(x + 4 * s, y + 20 * s, Math.max(1, 3 * s), (19 + ripple) * s);
      }
    }
  }

  drawLadder(x: number, base: number, width: number, height: number, offset = 0) {
    const g = this.world;
    const rail = Math.max(2, Math.round(width * 0.10));
    g.fillStyle(0x583f2e, 1);
    g.fillRect(x - width / 2, base - height, rail, height);
    g.fillRect(x + width / 2 - rail, base - height, rail, height);
    for (let j = 1; j <= 7; j++) {
      const y = base - j * height / 8 + offset;
      if (y >= base || y < base - height) continue;
      g.fillStyle(0xb89461, 1);
      g.fillRect(x - width / 2, Math.round(y), width, rail * 0.65);
    }
  }

  drawClimb(w: number, h: number, cx: number) {
    const progress = clamp(this.age / 1.38);
    const g = this.world;
    g.fillStyle(0x160f0e, 1);
    g.fillRect(0, 0, w, h);
    const opening = h * (0.13 + progress * 0.74);
    g.fillStyle(0xa68b62, 0.32 + progress * 0.34);
    g.fillRect(cx - w * 0.19, 0, w * 0.38, opening);
    const x = cx - this.climbLaneOffset * (1 - progress) * w * 0.095;
    this.drawLadder(x, h * 1.2, w * (0.18 + progress * 0.11), h * 1.35, (progress * h * 1.08) % (h * 1.35 / 8));
    const rung = Math.floor(progress * 7);
    if (rung !== this.lastRung && rung < 7) {
      this.lastRung = rung;
      this.audio.playLadderStep(rung % 2);
    }
    if (progress > 0.74) {
      this.shade.fillStyle(0x0a0807, clamp((progress - 0.74) / 0.22));
      this.shade.fillRect(0, 0, w, h);
    }
  }

  destroy() {
    this.world.destroy();
    this.shade.destroy();
  }
}
