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

const BUILDING_SPACING = (GAME_CONSTANTS.Z_MAX - GAME_CONSTANTS.Z_MIN) / 5;
const BUILDINGS_PER_SIDE = Math.ceil((GAME_CONSTANTS.STREET_DEPTH - GAME_CONSTANTS.Z_MIN) / BUILDING_SPACING) + 1;
const BUILDING_LANE = GAME_CONSTANTS.SIDEWALK_EDGE_LANE;
const BUILDING_DEPTH = BUILDING_SPACING + 2;
const FOG_KEY = 'street_fog';
const FACADE_COLORS = [0x211f1a, 0x29251f, 0x1c201e];
const ASH_TEXTURE = 'fx_ash_dots';
const WINDOW_ROWS = [0.35, 0.65];
const WINDOW_COLS = [0.3, 0.7];
const SIGN_GLYPHS = {
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  L: ['100', '100', '100', '100', '111'],
  O: ['010', '101', '101', '101', '010'],
  R: ['110', '101', '110', '101', '101'],
  T: ['111', '010', '010', '010', '010'],
  X: ['101', '101', '010', '101', '101']
};
const SIGNS = [
  { label: 'HOTEL', color: 0xc67957 },
  { label: 'BAR', color: 0xb55954 },
  { label: 'EXIT', color: 0x789f90 }
];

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
    this.nextUfoTimer = Phaser.Math.FloatBetween(18, 32);
    this.fogTimer = Phaser.Math.FloatBetween(3, 7);
    this.fogAge = 0;
    if (!scene.textures.exists(FOG_KEY)) {
      const texture = scene.textures.createCanvas(FOG_KEY, 160, 40);
      const ctx = texture.context;
      ctx.scale(1, 0.25);
      ctx.translate(0, 60);
      const flattened = ctx.createRadialGradient(80, 20, 1, 80, 20, 78);
      flattened.addColorStop(0, 'rgba(152,151,132,0.65)');
      flattened.addColorStop(1, 'rgba(152,151,132,0)');
      ctx.fillStyle = flattened;
      ctx.fillRect(0, -60, 160, 160);
      ctx.resetTransform();
      texture.refresh();
    }
    this.fog = scene.add.image(0, 0, FOG_KEY).setDepth(1400).setVisible(false);

    // Above the road (3), below gameplay objects (10+)
    this.buildingGraphics = scene.add.graphics().setDepth(4);
    this.speedGraphics = scene.add.graphics().setDepth(1501);

    this.facadePoints = Array.from({ length: 4 }, () => ({}));
    this.lampPoints = [{}, {}];
    this.signSpacing = 0;
    this.buildings = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < BUILDINGS_PER_SIDE; i++) {
        const z = GAME_CONSTANTS.Z_MIN + i * BUILDING_SPACING;
        const building = this.randomizeBuilding({ side, z });
        if (side === 1 && i === 4) building.sign = Phaser.Math.RND.pick(SIGNS);
        this.buildings.push(building);
      }
    }
    this.signSpacing = Phaser.Math.Between(10, 16);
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
    building.sign = null;
    building.height = Phaser.Math.Between(235, 440);
    building.facade = Phaser.Math.Between(0, 2);
    building.hasLamp = building.facade !== 1;
    building.hasAlien = Math.random() < 0.4;
    building.hasRoofWatcher = Math.random() < 0.26;
    building.watchedWindow = Phaser.Math.Between(0, WINDOW_COLS.length - 1);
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
    this.updateFog(deltaSeconds);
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
        this.nextUfoTimer = Phaser.Math.FloatBetween(25, 48);
      }
    }
    this.ufo.update(deltaSeconds);
  }

  updateFog(delta) {
    if (!this.fog.visible) {
      this.fogTimer -= delta;
      if (this.fogTimer > 0) return;
      this.fogAge = 0;
      this.fogDuration = Phaser.Math.FloatBetween(5, 9);
      this.fogDirection = Math.random() < 0.5 ? -1 : 1;
      this.fogY = Phaser.Math.FloatBetween(0.53, 0.73);
      this.fog.setVisible(true);
    }
    this.fogAge += delta;
    const progress = Math.min(1, this.fogAge / this.fogDuration);
    this.fog.setPosition(VIEW.cx + VIEW.width * (progress - 0.5) * this.fogDirection, VIEW.height * this.fogY)
      .setDisplaySize(VIEW.width * 1.4, VIEW.height * 0.35)
      .setAlpha(Math.sin(progress * Math.PI) * (settings.get('quality') === 'low' ? 0.23 : 0.42));
    if (progress === 1) {
      this.fog.setVisible(false);
      this.fogTimer = Phaser.Math.FloatBetween(6, 16);
    }
  }

  updateBuildings(deltaSeconds, playerSpeed, playerState) {
    const { Z_MIN } = GAME_CONSTANTS;
    const g = this.buildingGraphics;
    g.clear();

    let recycled = false;
    for (const b of this.buildings) {
      b.z -= playerSpeed * deltaSeconds;
      if (b.z + BUILDING_SPACING <= Z_MIN) {
        b.z += BUILDINGS_PER_SIDE * BUILDING_SPACING;
        this.randomizeBuilding(b);
        b.signPending = true;
        recycled = true;
      }
      if (b.signPending && b.z < GAME_CONSTANTS.Z_MAX) {
        b.signPending = false;
        if (--this.signSpacing <= 0) {
          b.sign = Phaser.Math.RND.pick(SIGNS);
          this.signSpacing = Phaser.Math.Between(10, 16);
        }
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
    const zFar = Math.min(GAME_CONSTANTS.STREET_DEPTH, b.z + BUILDING_DEPTH);
    const zNear = Math.max(GAME_CONSTANTS.Z_MIN, b.z);
    if (zFar <= zNear) return;

    const points = this.facadePoints;
    const [baseNear, roofNear, roofFar, baseFar] = points;
    const project = PerspectiveEngine.project;
    project(lane, ground, zNear, playerX, cameraY, baseNear);
    project(lane, ground, zFar, playerX, cameraY, baseFar);

    // Skip facades completely outside the screen
    const minX = Math.min(baseNear.x, baseFar.x);
    const maxX = Math.max(baseNear.x, baseFar.x);
    if (maxX < 0 || minX > VIEW.width) return;

    // Facade facing the street
    project(lane, ground - b.height, zNear, playerX, cameraY, roofNear);
    project(lane, ground - b.height, zFar, playerX, cameraY, roofFar);
    g.fillStyle(FACADE_COLORS[b.facade], 1);
    g.fillPoints(points, true);
    g.lineStyle(zNear > GAME_CONSTANTS.Z_MAX ? 1 : 2, COLORS.ASPHALT_BLACK, 1);
    g.beginPath();
    g.moveTo(baseNear.x, baseNear.y);
    g.lineTo(roofNear.x, roofNear.y);
    g.lineTo(roofFar.x, roofFar.y);
    g.lineTo(baseFar.x, baseFar.y);
    g.strokePath();

    const middleZ = (zNear + zFar) / 2;
    if (b.hasLamp) this.drawStreetlamp(g, b, middleZ, playerX, cameraY);
    if (middleZ > GAME_CONSTANTS.Z_MAX * 1.25) return;
    if (b.sign) this.drawNeonSign(g, b, PerspectiveEngine.projectTemp(lane, ground - b.height * 0.50, middleZ, playerX, cameraY));
    const peek = (this.time + b.blink) % 5.8;
    if (b.hasRoofWatcher && peek > 3.1 && peek < 4.8) {
      const roof = PerspectiveEngine.projectTemp(lane, ground - b.height, middleZ, playerX, cameraY);
      this.drawRoofWatcher(g, roof, peek);
    }

    if (quality.windows) {
      for (const row of WINDOW_ROWS) {
        for (let col = 0; col < WINDOW_COLS.length; col++) {
          const z = zNear + (zFar - zNear) * WINDOW_COLS[col];
          const p = PerspectiveEngine.projectTemp(lane, ground - b.height * row, z, playerX, cameraY);
          const watches = b.hasAlien && row === WINDOW_ROWS[0] && col === b.watchedWindow;
          this.drawWindow(g, b, p, watches, playerX);
        }
      }
    }
  }

  drawRoofWatcher(g, roof, time) {
    const px = Math.max(1, Math.round(Math.min(5 * VIEW.zoom, roof.scale * 4)));
    const rise = Math.min(1, (time - 3.1) * 3, (4.8 - time) * 3);
    const height = Math.round(10 * rise);
    if (height < 1) return;
    const x = Math.round(roof.x);
    const y = Math.round(roof.y) - height * px;
    g.fillStyle(0x080807, 1);
    g.fillRect(x - 2 * px, y, 4 * px, px);
    if (height > 1) g.fillRect(x - 3 * px, y + px, 6 * px, (height - 1) * px);
    if (height > 7) {
      g.fillRect(x - 5 * px, y + 7 * px, 10 * px, (height - 7) * px);
      g.fillStyle(0xa44a40, 0.95);
      g.fillRect(x - 2 * px, y + 3 * px, px, px);
      g.fillRect(x + px, y + 3 * px, px, px);
    }
  }

  drawWindow(g, building, point, watches, playerX) {
    const unit = Math.max(1, Math.round(Math.min(5 * VIEW.zoom, 3.8 * point.scale)));
    const x = Math.round(point.x) - unit * 4;
    const y = Math.round(point.y) - unit * 4;
    g.fillStyle(0x453a30, 0.8);
    g.fillRect(x, y, unit * 8, unit * 9);
    g.fillStyle(0x0d0d0c, 1);
    g.fillRect(x + unit, y + unit, unit * 6, unit * 7);

    if (watches) {
      const closed = settings.get('flashes') && (this.time + building.blink) % 3.8 < 0.18;
      if (!closed) {
        const gaze = Math.round(Phaser.Math.Clamp(playerX / GAME_CONSTANTS.LANE_WIDTH, -1, 1) * unit * 0.5);
        g.fillStyle(0xbba17d, 0.83);
        g.fillRect(x + 2 * unit + gaze, y + 4 * unit, unit, unit);
        g.fillRect(x + 5 * unit + gaze, y + 4 * unit, unit, unit);
      }
    } else if (building.facade === 2) {
      g.fillStyle(0x50453a, 1);
      g.fillRect(x + unit, y + 3 * unit, 6 * unit, unit);
      g.fillRect(x + unit, y + 5 * unit, 6 * unit, unit);
    } else {
      g.fillStyle(0x2b2721, 1);
      g.fillRect(x + 4 * unit, y + unit, unit, unit * 7);
    }
  }

  drawStreetlamp(g, building, z, playerX, cameraY) {
    const lane = building.side * 2.07;
    const ground = GAME_CONSTANTS.BASE_WORLD_Y;
    const foot = PerspectiveEngine.project(lane, ground, z, playerX, cameraY, this.lampPoints[0]);
    const top = PerspectiveEngine.project(lane, ground - 215, z, playerX, cameraY, this.lampPoints[1]);
    if (z > GAME_CONSTANTS.Z_MAX * 1.25) {
      if (top.x >= 0 && top.x < VIEW.width) {
        const depth = Math.max(0, 1 - z / GAME_CONSTANTS.STREET_DEPTH);
        const x = Math.round(top.x);
        g.fillStyle(0x383128, depth).fillRect(x, Math.round(top.y), 1, foot.y - top.y);
        g.fillStyle(0xb78e5a, depth).fillRect(x - building.side * 2, Math.round(top.y), 2, 1);
      }
      return;
    }
    const unit = Math.max(1, Math.round(3 * top.scale));
    if (top.x < -unit * 24 || top.x > VIEW.width + unit * 24) return;
    const x = Math.round(top.x);
    const y = Math.round(top.y);
    const head = x - building.side * unit * 7;
    const dim = settings.get('flashes') && (this.time + building.blink) % 7.7 < 0.28;

    g.fillStyle(0x171613, 1);
    g.fillRect(x - unit, y, unit * 2, Math.max(0, foot.y - y));
    g.fillRect(Math.min(x, head), y, Math.abs(x - head) + unit, unit * 2);
    g.fillStyle(0x806544, 1);
    g.fillRect(head - unit * 2, y + unit, unit * 4, unit * 2);
    if (!dim) {
      g.fillStyle(0xcb9758, 0.09);
      g.fillTriangle(head, y + unit * 2, head - unit * 15, foot.y, head + unit * 15, foot.y);
      g.fillStyle(0xd1a66b, 0.85);
      g.fillRect(head - unit, y + unit * 2, unit * 2, unit);
    }
  }

  drawNeonSign(g, building, anchor) {
    const unit = Math.max(1, Math.round(Math.min(4 * VIEW.zoom, 3.7 * anchor.scale)));
    const { label, color } = building.sign;
    const width = label.length * 4 + 3;
    const x = Math.round(anchor.x - (width * unit) / 2);
    const y = Math.round(anchor.y - 5 * unit);
    const phase = (this.time + building.blink) % 4.8;
    const dim = settings.get('flashes') && (phase < 0.13 || (phase > 0.25 && phase < 0.39));
    g.fillStyle(color, dim ? 0.025 : 0.12);
    g.fillRect(x - unit, y - unit, (width + 2) * unit, 11 * unit);
    g.fillStyle(0x0e0d0b, 1);
    g.fillRect(x, y, width * unit, 9 * unit);
    g.lineStyle(unit, color, dim ? 0.16 : 0.64);
    g.strokeRect(x + unit / 2, y + unit / 2, (width - 1) * unit, 8 * unit);
    g.fillStyle(color, dim ? 0.17 : 0.94);
    for (let letter = 0; letter < label.length; letter++) {
      const glyph = SIGN_GLYPHS[label[letter]];
      for (let row = 0; row < glyph.length; row++) {
        for (let col = 0; col < 3; col++) {
          if (glyph[row][col] === '1') {
            g.fillRect(x + (2 + letter * 4 + col) * unit, y + (2 + row) * unit, unit, unit);
          }
        }
      }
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

    const color = chaseSystem.shortcutTimer > 0 ? 0x9ba89f : 0x89857b;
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
