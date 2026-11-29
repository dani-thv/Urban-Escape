/**
 * Urban Escape - Ambient effects: UFOs, abduction beams, side buildings with
 * lurking aliens, floating ashes and speed lines. Purely visual.
 */
import Phaser from 'phaser';
import { GAME_CONSTANTS, COLORS } from '../config/GameConfig.js';
import { PerspectiveEngine } from './PerspectiveEngine.js';
import { BackgroundUFO } from '../entities/BackgroundUFO.js';

const BUILDINGS_PER_SIDE = 5;
const BUILDING_SPACING = (GAME_CONSTANTS.Z_MAX - GAME_CONSTANTS.Z_MIN) / BUILDINGS_PER_SIDE;
const BUILDING_LANE = 2.5;   // Beyond the sidewalk (road + curb end at 1.97 lanes)
const BUILDING_DEPTH = 120;  // World Z length of each facade
const ASH_COUNT = 45;
const LINE_COUNT = 28;

export class BackgroundEffects {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;

    // Between the far (1) and mid (2) background layers
    this.ufos = [];
    this.nextUfoTimer = Phaser.Math.FloatBetween(3, 6);

    // Above the road (3), below gameplay objects (10+)
    this.buildingGraphics = scene.add.graphics().setDepth(4);
    this.ashGraphics = scene.add.graphics().setDepth(1500);
    this.speedGraphics = scene.add.graphics().setDepth(1501);

    this.buildings = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < BUILDINGS_PER_SIDE; i++) {
        const z = GAME_CONSTANTS.Z_MIN + (i + 1) * BUILDING_SPACING;
        this.buildings.push(this.randomizeBuilding({ side, z }));
      }
    }

    this.ashes = Array.from({ length: ASH_COUNT }, () => ({
      x: Math.random() * GAME_CONSTANTS.WIDTH,
      y: Math.random() * GAME_CONSTANTS.HEIGHT,
      speed: Phaser.Math.FloatBetween(15, 55),
      size: Phaser.Math.FloatBetween(1, 2.6),
      phase: Math.random() * Math.PI * 2,
      color: Math.random() < 0.3 ? COLORS.WARM_ORANGE : COLORS.METALLIC_GRAY
    }));

    this.speedIntensity = 0;
  }

  randomizeBuilding(building) {
    building.height = Phaser.Math.Between(180, 340);
    building.hasAlien = Math.random() < 0.28;
    building.blink = Math.random() * 10;
    return building;
  }

  update(deltaSeconds, chaseSystem, playerState) {
    this.time += deltaSeconds;
    this.updateUfos(deltaSeconds);
    this.updateBuildings(deltaSeconds, chaseSystem.playerSpeed, playerState);
    this.updateAshes(deltaSeconds, chaseSystem.playerSpeed);
    this.updateSpeedLines(deltaSeconds, chaseSystem);
  }

  updateUfos(deltaSeconds) {
    this.nextUfoTimer -= deltaSeconds;
    if (this.nextUfoTimer <= 0) {
      this.ufos.push(new BackgroundUFO(this.scene));
      this.nextUfoTimer = Phaser.Math.FloatBetween(8, 15);
    }

    for (let i = this.ufos.length - 1; i >= 0; i--) {
      const ufo = this.ufos[i];
      ufo.update(deltaSeconds);
      if (ufo.finished) {
        ufo.destroy();
        this.ufos.splice(i, 1);
      }
    }
  }

  updateBuildings(deltaSeconds, playerSpeed, playerState) {
    const { Z_MIN, Z_MAX } = GAME_CONSTANTS;
    const g = this.buildingGraphics;
    g.clear();

    for (const b of this.buildings) {
      b.z -= playerSpeed * deltaSeconds;
      if (b.z < Z_MIN) {
        b.z += Z_MAX - Z_MIN;
        this.randomizeBuilding(b);
      }
    }

    // Far to near
    this.buildings.sort((a, b) => b.z - a.z);
    for (const b of this.buildings) {
      this.drawBuilding(g, b, playerState.playerX, playerState.cameraY);
    }
  }

  drawBuilding(g, b, playerX, cameraY) {
    const ground = GAME_CONSTANTS.BASE_WORLD_Y;
    const lane = b.side * BUILDING_LANE;
    const zFar = Math.min(GAME_CONSTANTS.Z_MAX, b.z + BUILDING_DEPTH);
    const zNear = Math.max(GAME_CONSTANTS.Z_MIN * 3, b.z);
    if (zFar <= zNear) return;

    const project = (y, z) => PerspectiveEngine.project(lane, y, z, playerX, cameraY);
    const baseNear = project(ground, zNear);
    const baseFar = project(ground, zFar);
    const roofNear = project(ground - b.height, zNear);
    const roofFar = project(ground - b.height, zFar);

    // Facade facing the street
    const points = [baseNear, roofNear, roofFar, baseFar];
    g.fillStyle(COLORS.NIGHT_BLUE, 1);
    g.fillPoints(points, true);
    g.lineStyle(2, COLORS.ASPHALT_BLACK, 1);
    g.strokePoints(points, true);

    // Two rows of lit windows
    g.fillStyle(COLORS.WARM_ORANGE, 0.55);
    for (const rowY of [ground - b.height * 0.35, ground - b.height * 0.65]) {
      for (const t of [0.3, 0.7]) {
        const p = project(rowY, zNear + (zFar - zNear) * t);
        const size = Math.min(26, 18 * p.scale);
        g.fillRect(p.x - size / 2, p.y - size / 2, size * 0.7, size);
      }
    }

    if (b.hasAlien) {
      this.drawAlien(g, b, project(ground - b.height, (zNear + zFar) / 2));
    }
  }

  /** Head peeking over the roof edge with glowing red eyes. */
  drawAlien(g, b, roof) {
    const s = Math.min(3.5, roof.scale);
    const r = 22 * s;

    g.fillStyle(COLORS.ASPHALT_BLACK, 1);
    g.fillEllipse(roof.x, roof.y - r * 0.5, r * 1.6, r * 1.9);

    // Fingers gripping the edge
    for (const offset of [-1.1, -0.9, 0.9, 1.1]) {
      g.fillRect(roof.x + offset * r - r * 0.07, roof.y - r * 0.2, r * 0.14, r * 0.55);
    }

    // Blink from time to time
    if ((this.time + b.blink) % 3.2 > 0.15) {
      g.fillStyle(COLORS.ALARM_RED, 0.3);
      g.fillCircle(roof.x - r * 0.32, roof.y - r * 0.65, r * 0.3);
      g.fillCircle(roof.x + r * 0.32, roof.y - r * 0.65, r * 0.3);
      g.fillStyle(COLORS.ALARM_RED, 1);
      g.fillEllipse(roof.x - r * 0.32, roof.y - r * 0.65, r * 0.36, r * 0.2);
      g.fillEllipse(roof.x + r * 0.32, roof.y - r * 0.65, r * 0.36, r * 0.2);
    }
  }

  updateAshes(deltaSeconds, playerSpeed) {
    const { WIDTH, HEIGHT } = GAME_CONSTANTS;
    const g = this.ashGraphics;
    g.clear();

    const drift = playerSpeed / GAME_CONSTANTS.BASE_SPEED;
    for (const ash of this.ashes) {
      ash.phase += deltaSeconds * 2;
      ash.y -= ash.speed * deltaSeconds;
      // Drift away from the center, as if running through them
      ash.x += ((ash.x - WIDTH / 2) * 0.12 * drift + Math.sin(ash.phase) * 14) * deltaSeconds;

      if (ash.y < 0 || ash.x < 0 || ash.x > WIDTH) {
        ash.x = Math.random() * WIDTH;
        ash.y = Phaser.Math.FloatBetween(HEIGHT * 0.4, HEIGHT);
      }

      g.fillStyle(ash.color, 0.5);
      g.fillCircle(ash.x, ash.y, ash.size);
    }
  }

  updateSpeedLines(deltaSeconds, chaseSystem) {
    const { WIDTH, HEIGHT, HORIZON_Y, MAX_SPEED } = GAME_CONSTANTS;
    const fromSpeed = Phaser.Math.Clamp((chaseSystem.playerSpeed - 600) / (MAX_SPEED - 600), 0, 1);
    const target = chaseSystem.shortcutTimer > 0 ? 1 : fromSpeed * 0.7;
    this.speedIntensity = Phaser.Math.Linear(this.speedIntensity, target, Math.min(1, deltaSeconds * 6));

    const g = this.speedGraphics;
    g.clear();
    if (this.speedIntensity < 0.03) return;

    const color = chaseSystem.shortcutTimer > 0 ? COLORS.NEON_CYAN : COLORS.METALLIC_GRAY;
    const count = Math.ceil(LINE_COUNT * this.speedIntensity);
    for (let i = 0; i < count; i++) {
      // Lateral wedges only, so the track stays clear
      const side = i % 2 === 0 ? 0 : Math.PI;
      const angle = side + ((((i * 53) % 100) / 100) - 0.5) * 1.3;
      const travel = (this.time * 1.8 + (i * 29 % 17) / 17) % 1;
      const start = 420 + travel * 320;
      const end = start + 60 + 140 * this.speedIntensity;

      g.lineStyle(1 + 2 * travel, color, this.speedIntensity * 0.6);
      g.lineBetween(
        WIDTH / 2 + Math.cos(angle) * start,
        HORIZON_Y + Math.sin(angle) * start * (HEIGHT / WIDTH),
        WIDTH / 2 + Math.cos(angle) * end,
        HORIZON_Y + Math.sin(angle) * end * (HEIGHT / WIDTH)
      );
    }
  }
}
