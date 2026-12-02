/**
 * Urban Escape - Ambient effects: UFOs, abduction beams, side buildings with
 * lurking aliens, floating ashes and speed lines. Purely visual.
 * The amount of detail follows the "quality" setting.
 */
import Phaser from 'phaser';
import { GAME_CONSTANTS, COLORS, VIEW } from '../config/GameConfig.js';
import { settings } from '../config/Settings.js';
import { PerspectiveEngine } from './PerspectiveEngine.js';
import { BackgroundUFO } from '../entities/BackgroundUFO.js';

const BUILDINGS_PER_SIDE = 5;
const BUILDING_SPACING = (GAME_CONSTANTS.Z_MAX - GAME_CONSTANTS.Z_MIN) / BUILDINGS_PER_SIDE;
const BUILDING_LANE = 2.5;   // Beyond the sidewalk (road + curb end at 1.97 lanes)
const BUILDING_DEPTH = 120;  // World Z length of each facade
const ASH_TEXTURE = 'fx_ash_dots';
const WINDOW_ROWS = [0.35, 0.65];
const WINDOW_COLS = [0.3, 0.7];

/**
 * Small texture with 4 frames (2 sizes x 2 colors) so every ash is drawn by a
 * single Blitter (one batched draw call instead of dozens of Graphics circles).
 */
function ensureAshTexture(scene) {
  if (scene.textures.exists(ASH_TEXTURE)) return;
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 6;
  const ctx = canvas.getContext('2d');
  const dots = [
    { name: 'gray_s', color: '#7B8FA8', r: 1.2 },
    { name: 'gray_l', color: '#7B8FA8', r: 2.5 },
    { name: 'orange_s', color: '#F4A261', r: 1.2 },
    { name: 'orange_l', color: '#F4A261', r: 2.5 }
  ];
  dots.forEach((d, i) => {
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(i * 6 + 3, 3, d.r, 0, Math.PI * 2);
    ctx.fill();
  });
  const texture = scene.textures.addCanvas(ASH_TEXTURE, canvas);
  dots.forEach((d, i) => texture.add(d.name, 0, i * 6, 0, 6, 6));
}

export class BackgroundEffects {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} [opts] { speedLines: boolean } - menu background disables speed lines
   */
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.time = 0;
    this.enableSpeedLines = opts.speedLines !== false;

    // Between the far (1) and mid (2) background layers
    this.ufo = new BackgroundUFO(scene);
    this.nextUfoTimer = Phaser.Math.FloatBetween(3, 6);

    // Above the road (3), below gameplay objects (10+)
    this.buildingGraphics = scene.add.graphics().setDepth(4);
    this.speedGraphics = scene.add.graphics().setDepth(1501);

    this.buildings = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < BUILDINGS_PER_SIDE; i++) {
        const z = GAME_CONSTANTS.Z_MIN + (i + 1) * BUILDING_SPACING;
        this.buildings.push(this.randomizeBuilding({ side, z }));
      }
    }
    this.sortBuildings();

    ensureAshTexture(scene);
    this.ashBlitter = scene.add.blitter(0, 0, ASH_TEXTURE).setDepth(1500);
    this.ashes = [];
    this.buildAshes();

    // Rebuild ashes when the player changes the graphics quality
    this.unsubscribe = settings.onChange((key) => {
      if (key === 'quality') this.buildAshes();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsubscribe());

    this.speedIntensity = 0;
  }

  buildAshes() {
    this.ashBlitter.clear();
    this.ashes.length = 0;
    const count = settings.quality.ashes;
    for (let i = 0; i < count; i++) {
      const orange = Math.random() < 0.3;
      const large = Math.random() < 0.5;
      const frame = `${orange ? 'orange' : 'gray'}_${large ? 'l' : 's'}`;
      const bob = this.ashBlitter.create(Math.random() * VIEW.width, Math.random() * VIEW.height, frame);
      bob.setAlpha(0.5);
      this.ashes.push({ bob, speed: Phaser.Math.FloatBetween(15, 55), phase: Math.random() * Math.PI * 2 });
    }
  }

  randomizeBuilding(building) {
    building.height = Phaser.Math.Between(180, 340);
    building.hasAlien = Math.random() < 0.28;
    building.blink = Math.random() * 10;
    return building;
  }

  sortBuildings() {
    // Far to near
    this.buildings.sort((a, b) => b.z - a.z);
  }

  update(deltaSeconds, chaseSystem, playerState) {
    this.time += deltaSeconds;
    this.updateUfo(deltaSeconds);
    this.updateBuildings(deltaSeconds, chaseSystem.playerSpeed, playerState);
    this.updateAshes(deltaSeconds, chaseSystem.playerSpeed);
    if (this.enableSpeedLines) {
      this.updateSpeedLines(deltaSeconds, chaseSystem);
    }
  }

  updateUfo(deltaSeconds) {
    if (!settings.quality.ufos) {
      if (!this.ufo.finished) this.ufo.update(deltaSeconds);
      return;
    }
    if (this.ufo.finished) {
      this.nextUfoTimer -= deltaSeconds;
      if (this.nextUfoTimer <= 0) {
        this.ufo.launch();
        this.nextUfoTimer = Phaser.Math.FloatBetween(8, 15);
      }
    }
    this.ufo.update(deltaSeconds);
  }

  updateBuildings(deltaSeconds, playerSpeed, playerState) {
    const { Z_MIN, Z_MAX } = GAME_CONSTANTS;
    const g = this.buildingGraphics;
    g.clear();

    let recycled = false;
    for (const b of this.buildings) {
      b.z -= playerSpeed * deltaSeconds;
      if (b.z < Z_MIN) {
        b.z += Z_MAX - Z_MIN;
        this.randomizeBuilding(b);
        recycled = true;
      }
    }
    // Order only changes when a building wraps to the back
    if (recycled) this.sortBuildings();

    const quality = settings.quality;
    for (const b of this.buildings) {
      this.drawBuilding(g, b, playerState.playerX, playerState.cameraY, quality);
    }
  }

  drawBuilding(g, b, playerX, cameraY, quality) {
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

    // Skip facades completely outside the screen
    const minX = Math.min(baseNear.x, baseFar.x);
    const maxX = Math.max(baseNear.x, baseFar.x);
    if (maxX < 0 || minX > VIEW.width) return;

    // Facade facing the street
    const points = [baseNear, roofNear, roofFar, baseFar];
    g.fillStyle(COLORS.NIGHT_BLUE, 1);
    g.fillPoints(points, true);
    g.lineStyle(2, COLORS.ASPHALT_BLACK, 1);
    g.strokePoints(points, true);

    // Two rows of lit windows
    if (quality.windows) {
      g.fillStyle(COLORS.WARM_ORANGE, 0.55);
      for (const row of WINDOW_ROWS) {
        const rowY = ground - b.height * row;
        for (const t of WINDOW_COLS) {
          const p = PerspectiveEngine.projectTemp(lane, rowY, zNear + (zFar - zNear) * t, playerX, cameraY);
          const size = Math.min(26 * VIEW.zoom, 18 * p.scale);
          g.fillRect(p.x - size / 2, p.y - size / 2, size * 0.7, size);
        }
      }
    }

    if (b.hasAlien && quality.aliens) {
      this.drawAlien(g, b, project(ground - b.height, (zNear + zFar) / 2));
    }
  }

  /** Head peeking over the roof edge with glowing red eyes. */
  drawAlien(g, b, roof) {
    const s = Math.min(3.5 * VIEW.zoom, roof.scale);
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
    const { width, height, cx } = VIEW;
    const drift = playerSpeed / GAME_CONSTANTS.BASE_SPEED;

    for (const ash of this.ashes) {
      const bob = ash.bob;
      ash.phase += deltaSeconds * 2;
      bob.y -= ash.speed * deltaSeconds;
      // Drift away from the center, as if running through them
      bob.x += ((bob.x - cx) * 0.12 * drift + Math.sin(ash.phase) * 14) * deltaSeconds;

      if (bob.y < 0 || bob.x < 0 || bob.x > width) {
        bob.x = Math.random() * width;
        bob.y = Phaser.Math.FloatBetween(height * 0.4, height);
      }
    }
  }

  updateSpeedLines(deltaSeconds, chaseSystem) {
    const { MAX_SPEED } = GAME_CONSTANTS;
    const { width, height, cx, horizonY, zoom } = VIEW;
    const fromSpeed = Phaser.Math.Clamp((chaseSystem.playerSpeed - 600) / (MAX_SPEED - 600), 0, 1);
    const target = chaseSystem.shortcutTimer > 0 ? 1 : fromSpeed * 0.7;
    this.speedIntensity = Phaser.Math.Linear(this.speedIntensity, target, Math.min(1, deltaSeconds * 6));

    const g = this.speedGraphics;
    g.clear();
    if (this.speedIntensity < 0.03) return;

    const color = chaseSystem.shortcutTimer > 0 ? COLORS.NEON_CYAN : COLORS.METALLIC_GRAY;
    const count = Math.ceil(settings.quality.speedLines * this.speedIntensity);
    const aspect = height / width;
    for (let i = 0; i < count; i++) {
      // Lateral wedges only, so the track stays clear
      const side = i % 2 === 0 ? 0 : Math.PI;
      const angle = side + ((((i * 53) % 100) / 100) - 0.5) * 1.3;
      const travel = (this.time * 1.8 + (i * 29 % 17) / 17) % 1;
      const start = (420 + travel * 320) * zoom;
      const end = start + (60 + 140 * this.speedIntensity) * zoom;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      g.lineStyle(1 + 2 * travel, color, this.speedIntensity * 0.6);
      g.lineBetween(cx + cos * start, horizonY + sin * start * aspect, cx + cos * end, horizonY + sin * end * aspect);
    }
  }

  destroy() {
    this.unsubscribe();
    this.ufo.destroy();
  }
}
