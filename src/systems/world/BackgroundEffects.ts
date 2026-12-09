/**
 * Urban Escape - Ambient effects: UFOs, abduction beams, side buildings with
 * lurking aliens, floating ashes and speed lines. Purely visual.
 * The amount of detail follows the "quality" setting.
 */
import Phaser from 'phaser';
import { GAME_CONSTANTS, COLORS, VIEW } from '@config/GameConfig';
import { settings } from '@config/Settings';
import { PerspectiveEngine, type Projection } from '@systems/world/PerspectiveEngine';
import { BackgroundUFO } from '@entities/BackgroundUFO';

import type { ChaseSystem } from './ChaseSystem';
import type { PlayerState } from '@entities/PlayerState';

type CameraState = Pick<PlayerState, 'playerX' | 'cameraY'>;
type Graphics = Phaser.GameObjects.Graphics;

type BuildingKind = 'apartment' | 'motel' | 'hotel' | 'shop' | 'warehouse';

type StreetProp = 'none' | 'dumpster' | 'hydrant' | 'pole';

interface Building {
  side: number;
  z: number;
  kind: BuildingKind;
  sign: typeof SIGNS[number] | null;
  height: number;
  facade: number;
  hasLamp: boolean;
  lampFlickers: boolean;
  streetProp: StreetProp;
  hasPipe: boolean;
  hasAc: boolean;
  hasRoofProp: boolean;
  damaged: boolean;
  damageSeed: number;
  hasAlien: boolean;
  hasWindowMonster: boolean;
  hasRoofWatcher: boolean;
  watchedWindow: number;
  monsterWindow: number;
  litMask: number;
  flickerMask: number;
  awningColor: number;
  blink: number;
  signPending?: boolean;
}

const BUILDING_SPACING = (GAME_CONSTANTS.Z_MAX - GAME_CONSTANTS.Z_MIN) / 5;
const BUILDINGS_PER_SIDE = Math.ceil((GAME_CONSTANTS.STREET_DEPTH - GAME_CONSTANTS.Z_MIN) / BUILDING_SPACING) + 1;
const BUILDING_LANE = GAME_CONSTANTS.SIDEWALK_EDGE_LANE;
const BUILDING_DEPTH = BUILDING_SPACING + 2;
const DETAIL_Z_MAX = GAME_CONSTANTS.Z_MAX * 1.25 + BUILDING_SPACING * 3;
const FOG_COLOR = 0x262823;
const FOG_KEY = 'street_fog';

function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

// Weathered, slightly lighter dusty city tones (concrete, aged plaster, faded slate, worn brick)
const FACADE_COLORS = [0x36312a, 0x3f372d, 0x2f3634, 0x453d33, 0x372f2c];
const TRIM_COLORS = [0x524b40, 0x5c5143, 0x46504d, 0x625749, 0x524642];
const AWNING_COLORS = [0x6b453c, 0x5c5138, 0x3d544f, 0x593d4a];

const ASH_TEXTURE = 'fx_ash_dots';
const SIGN_GLYPHS: Record<string, string[]> = {
  '2': ['111', '001', '111', '100', '111'],
  '4': ['101', '101', '111', '001', '001'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '101', '101', '101'],
  N: ['111', '101', '101', '101', '101'],
  O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'],
  R: ['110', '101', '110', '101', '101'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  X: ['101', '101', '010', '101', '101']
};
const SIGNS = [
  { label: 'HOTEL', color: 0xc97b55, kinds: ['hotel'] as BuildingKind[] },
  { label: 'MOTEL', color: 0xc45d63, kinds: ['motel'] as BuildingKind[] },
  { label: 'BAR', color: 0xb85652, kinds: ['shop', 'apartment'] as BuildingKind[] },
  { label: '24H', color: 0x6da69a, kinds: ['shop', 'motel', 'warehouse'] as BuildingKind[] },
  { label: 'OPEN', color: 0xc9a255, kinds: ['shop', 'motel'] as BuildingKind[] },
  { label: 'CAFE', color: 0xc28450, kinds: ['shop', 'apartment'] as BuildingKind[] },
  { label: 'CLUB', color: 0xa66b8c, kinds: ['shop', 'hotel'] as BuildingKind[] },
  { label: 'EXIT', color: 0x789f90, kinds: ['warehouse', 'apartment'] as BuildingKind[] }
];

/**
 * Small texture with 4 frames (2 sizes x 2 colors) so every ash is drawn by a
 * single Blitter (one batched draw call instead of dozens of Graphics circles).
 */
function ensureAshTexture(scene: Phaser.Scene) {
  if (scene.textures.exists(ASH_TEXTURE)) return;
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 6;
  const ctx = canvas.getContext('2d')!;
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
  const texture = scene.textures.addCanvas(ASH_TEXTURE, canvas)!;
  dots.forEach((d, i) => texture.add(d.name, 0, i * 6, 0, 6, 6));
}

export class BackgroundEffects {
  declare scene: Phaser.Scene;
  declare time: number;
  declare enableSpeedLines: boolean;
  declare ufo: BackgroundUFO;
  declare nextUfoTimer: number;
  declare fogTimer: number;
  declare fogAge: number;
  declare fogDuration: number;
  declare fogDirection: number;
  declare fogY: number;
  declare fog: Phaser.GameObjects.Image;
  declare buildingGraphics: Graphics;
  declare speedGraphics: Graphics;
  declare facadePoints: Projection[];
  declare quadPoints: Projection[];
  declare lampPoints: object[];
  declare signSpacing: number;
  declare buildings: Building[];
  declare ashBlitter: Phaser.GameObjects.Blitter;
  declare ashes: { bob: Phaser.GameObjects.Bob; speed: number; phase: number }[];
  declare unsubscribe: () => void;
  declare speedIntensity: number;
  private readonly fastQuadFill: boolean;
  private readonly detailDepth: number;


  /**
   * @param {Phaser.Scene} scene
   * @param {object} [opts] { speedLines: boolean } - menu background disables speed lines
   */
  constructor(scene: Phaser.Scene, opts: { speedLines?: boolean } = {}) {
    this.scene = scene;
    this.time = 0;
    this.enableSpeedLines = opts.speedLines !== false;
    this.fastQuadFill = scene.game.renderer.type === Phaser.WEBGL;
    this.detailDepth = document.body.classList.contains('touch-game')
      ? GAME_CONSTANTS.Z_MAX + BUILDING_SPACING * 1.5
      : DETAIL_Z_MAX;

    // Between the far (1) and mid (2) background layers
    this.ufo = new BackgroundUFO(scene);
    this.nextUfoTimer = Phaser.Math.FloatBetween(18, 32);
    this.fogTimer = Phaser.Math.FloatBetween(3, 7);
    this.fogAge = 0;
    if (!scene.textures.exists(FOG_KEY)) {
      const texture = scene.textures.createCanvas(FOG_KEY, 160, 40)!;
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

    this.facadePoints = Array.from({ length: 4 }, () => ({ x: 0, y: 0, scale: 0, visible: false }));
    this.quadPoints = Array.from({ length: 4 }, () => ({ x: 0, y: 0, scale: 0, visible: false }));
    this.lampPoints = [{}, {}];
    this.signSpacing = 0;
    this.buildings = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < BUILDINGS_PER_SIDE; i++) {
        const z = GAME_CONSTANTS.Z_MIN + i * BUILDING_SPACING;
        const building = this.randomizeBuilding({ side, z });
        if ((side === 1 && i === 3) || (side === -1 && i === 5)) {
          building.sign = this.pickSignForKind(building.kind);
        }
        this.buildings.push(building);
      }
    }
    this.signSpacing = Phaser.Math.Between(3, 6);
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

  pickSignForKind(kind: BuildingKind) {
    const matching = SIGNS.filter(s => s.kinds.includes(kind));
    return Phaser.Math.RND.pick(matching.length ? matching : SIGNS);
  }

  randomizeBuilding(building: Pick<Building, 'side' | 'z'> & Partial<Building>): Building {
    const roll = Math.random();
    const kind: BuildingKind = roll < 0.22 ? 'hotel'
      : roll < 0.44 ? 'motel'
        : roll < 0.68 ? 'shop'
          : roll < 0.86 ? 'apartment'
            : 'warehouse';
    building.kind = kind;
    building.sign = null;
    building.height = kind === 'hotel' ? Phaser.Math.Between(350, 460)
      : kind === 'motel' ? Phaser.Math.Between(240, 310)
        : kind === 'shop' ? Phaser.Math.Between(250, 340)
          : kind === 'warehouse' ? Phaser.Math.Between(220, 290)
            : Phaser.Math.Between(280, 420);
    building.facade = Phaser.Math.Between(0, FACADE_COLORS.length - 1);
    // Occasional streetlamps (~34%), many of which flicker
    building.hasLamp = Math.random() < 0.34;
    building.lampFlickers = Math.random() < 0.6;
    // Sidewalk prop when there is no streetlamp (dumpster, hydrant, broken pole)
    const propRoll = Math.random();
    building.streetProp = building.hasLamp ? 'none'
      : propRoll < 0.22 ? 'dumpster'
        : propRoll < 0.38 ? 'hydrant'
          : propRoll < 0.50 ? 'pole'
            : 'none';
    building.hasPipe = Math.random() < 0.45;
    building.hasAc = Math.random() < 0.42;
    building.hasRoofProp = Math.random() < 0.36;
    building.damaged = Math.random() < 0.48;
    building.damageSeed = Phaser.Math.Between(0, 99);
    building.hasAlien = Math.random() < 0.42;
    building.hasWindowMonster = Math.random() < 0.28;
    building.hasRoofWatcher = Math.random() < 0.26;
    building.watchedWindow = Phaser.Math.Between(0, 5);
    building.monsterWindow = Phaser.Math.Between(0, 5);
    // Bitmasks for which windows are lit and which of those flicker
    building.litMask = Phaser.Math.Between(0, 0x3f) & Phaser.Math.Between(0, 0x3f);
    building.flickerMask = Phaser.Math.Between(0, 0x3f);
    building.awningColor = Phaser.Math.RND.pick(AWNING_COLORS);
    building.blink = Math.random() * 12;
    return building as Building;
  }

  sortBuildings() {
    // Far to near
    this.buildings.sort((a, b) => b.z - a.z);
  }

  update(deltaSeconds: number, chaseSystem: ChaseSystem, playerState: CameraState) {
    this.time += deltaSeconds;
    this.updateUfo(deltaSeconds);
    this.updateFog(deltaSeconds);
    this.updateBuildings(deltaSeconds, chaseSystem.playerSpeed, playerState);
    this.updateAshes(deltaSeconds, chaseSystem.playerSpeed);
    if (this.enableSpeedLines) {
      this.updateSpeedLines(deltaSeconds, chaseSystem);
    }
  }

  updateUfo(deltaSeconds: number) {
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

  updateFog(delta: number) {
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

  updateBuildings(deltaSeconds: number, playerSpeed: number, playerState: CameraState) {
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
          b.sign = this.pickSignForKind(b.kind);
          this.signSpacing = Phaser.Math.Between(3, 6);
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

  /**
   * Projects a sub-rectangle (u0..u1 along building depth, v0..v1 along height)
   * directly onto the building's 3D facade plane so details lie flush on the wall.
   */
  fillWallQuad(
    g: Graphics,
    lane: number,
    ground: number,
    height: number,
    zNear: number,
    zFar: number,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    playerX: number,
    cameraY: number,
    color: number,
    alpha = 1
  ) {
    const z0 = zNear + (zFar - zNear) * u0;
    const z1 = zNear + (zFar - zNear) * u1;
    const y0 = ground - height * v0;
    const y1 = ground - height * v1;
    const q = this.quadPoints;
    PerspectiveEngine.project(lane, y0, z0, playerX, cameraY, q[0]);
    PerspectiveEngine.project(lane, y1, z0, playerX, cameraY, q[1]);
    PerspectiveEngine.project(lane, y1, z1, playerX, cameraY, q[2]);
    PerspectiveEngine.project(lane, y0, z1, playerX, cameraY, q[3]);
    g.fillStyle(color, alpha);
    if (this.fastQuadFill) {
      // The projected wall quad is convex; submit its triangles directly to WebGL.
      const [a, b, c, d] = q;
      g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
      g.fillTriangle(a.x, a.y, c.x, c.y, d.x, d.y);
    } else {
      g.fillPoints(q, true);
    }
    return q;
  }

  isFlickerOff(phase: number, period: number, seed: number) {
    if (!settings.get('flashes')) return false;
    const t = (this.time + seed) % period;
    // Irregular double-sputter flicker like a dying bulb or neon tube
    return (t < 0.11) || (t > 0.21 && t < 0.29) || (t > period * 0.62 && t < period * 0.62 + 0.08 + (phase % 0.07));
  }

  drawBuilding(g: Graphics, b: Building, playerX: number, cameraY: number, quality: typeof settings.quality) {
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

    // Facade facing the street (blended toward horizon smog in the distance)
    const middleZ = (zNear + zFar) / 2;
    const fogFactor = Phaser.Math.Clamp(
      (middleZ - GAME_CONSTANTS.Z_MAX * 0.7) / (GAME_CONSTANTS.STREET_DEPTH - GAME_CONSTANTS.Z_MAX * 0.7),
      0,
      0.92
    );
    project(lane, ground - b.height, zNear, playerX, cameraY, roofNear);
    project(lane, ground - b.height, zFar, playerX, cameraY, roofFar);
    g.fillStyle(lerpColor(FACADE_COLORS[b.facade], FOG_COLOR, fogFactor), 1);
    g.fillPoints(points, true);

    const detailed = middleZ <= this.detailDepth;
    const trimColor = TRIM_COLORS[b.facade];

    if (detailed) {
      // Base curb plinth & rooftop cornice/parapet glued in perspective
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0, 1, 0, 0.055, playerX, cameraY, 0x1d1b18, 1);
      if (b.damaged && b.damageSeed % 2 === 0) {
        // Fractured / chipped rooftop cornice with a broken gap
        const breakU = 0.25 + (b.damageSeed % 5) * 0.1;
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0, breakU, 0.94, 1.0, playerX, cameraY, trimColor, 1);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, breakU + 0.16, 1, 0.94, 1.0, playerX, cameraY, trimColor, 1);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, breakU, breakU + 0.16, 0.91, 0.96, playerX, cameraY, 0x1d1a16, 0.95);
      } else {
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0, 1, 0.94, 1.0, playerX, cameraY, trimColor, 1);
      }
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0, 1, 0.915, 0.94, playerX, cameraY, 0x1a1714, 0.9);

      // Weathered wall damage: cracked plaster patches & vertical fractures in perspective
      if (b.damaged) {
        const pu = 0.14 + (b.damageSeed % 6) * 0.11;
        const pv = 0.18 + ((b.damageSeed * 3) % 5) * 0.12;
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, pu, pu + 0.16, pv, pv + 0.09, playerX, cameraY, 0x26211c, 0.65);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, pu + 0.03, pu + 0.13, pv + 0.02, pv + 0.07, playerX, cameraY, 0x4d3a30, 0.55);
        // Jagged vertical crack descending from roofline
        const cu = 0.22 + ((b.damageSeed * 7) % 6) * 0.1;
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, cu, cu + 0.014, 0.72, 0.94, playerX, cameraY, 0x12100e, 0.85);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, cu + 0.012, cu + 0.026, 0.56, 0.74, playerX, cameraY, 0x12100e, 0.8);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, cu - 0.006, cu + 0.01, 0.44, 0.58, playerX, cameraY, 0x12100e, 0.7);
      }

      // Vertical rainwater drainpipe along one edge of the facade
      if (b.hasPipe) {
        const pu = b.damageSeed % 2 === 0 ? 0.04 : 0.93;
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, pu, pu + 0.028, 0.055, 0.94, playerX, cameraY, 0x22201d, 0.92);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, pu + 0.006, pu + 0.014, 0.055, 0.94, playerX, cameraY, 0x524c44, 0.7);
      }

      // Rooftop antenna or weathered water tank projected in perspective
      if (b.hasRoofProp && !b.hasRoofWatcher) {
        if (b.damageSeed % 2 === 0) {
          // Rooftop water tank / vent box
          this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.62, 0.82, 1.0, 1.09, playerX, cameraY, 0x262420, 1);
          this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.62, 0.82, 1.08, 1.1, playerX, cameraY, 0x4f483e, 1);
        } else {
          // Rooftop antenna mast + crossbars
          this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.72, 0.74, 1.0, 1.18, playerX, cameraY, 0x2a2723, 1);
          this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.65, 0.81, 1.12, 1.135, playerX, cameraY, 0x454038, 0.95);
          this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.68, 0.78, 1.16, 1.175, playerX, cameraY, 0x454038, 0.95);
        }
      }

      // Archetype-specific architectural features
      if (b.kind === 'motel') {
        // Exterior motel walkway ledge + dark railing across mid-level
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.03, 0.97, 0.44, 0.475, playerX, cameraY, trimColor, 1);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.03, 0.97, 0.475, 0.53, playerX, cameraY, 0x171513, 0.72);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.03, 0.97, 0.525, 0.54, playerX, cameraY, 0x61584b, 0.9);
      } else if (b.kind === 'shop') {
        // Ground-floor dark storefront + weathered striped awning
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.08, 0.92, 0.055, 0.25, playerX, cameraY, 0x12110f, 1);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.12, 0.52, 0.08, 0.23, playerX, cameraY, 0x26231e, 0.9);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.62, 0.86, 0.055, 0.22, playerX, cameraY, 0x1c1916, 1);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.05, 0.95, 0.25, 0.33, playerX, cameraY, b.awningColor, 1);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.05, 0.95, 0.25, 0.27, playerX, cameraY, 0x8d7d66, 0.85);
      } else if (b.kind === 'hotel') {
        // Horizontal stone floor bands
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0, 1, 0.33, 0.35, playerX, cameraY, trimColor, 0.85);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0, 1, 0.64, 0.66, playerX, cameraY, trimColor, 0.85);
      } else if (b.kind === 'warehouse') {
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.22, 0.78, 0.055, 0.28, playerX, cameraY, 0x1d1c1a, 1);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.24, 0.76, 0.14, 0.155, playerX, cameraY, 0x3e3a33, 0.9);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, 0.24, 0.76, 0.21, 0.225, playerX, cameraY, 0x3e3a33, 0.9);
      }
    }

    // Facade outline (softens into horizon fog at distance)
    const outlineColor = lerpColor(COLORS.ASPHALT_BLACK, FOG_COLOR, fogFactor * 0.85);
    const outlineAlpha = Math.max(0.18, 1 - fogFactor * 0.8);
    g.lineStyle(zNear > GAME_CONSTANTS.Z_MAX ? 1 : 2, outlineColor, outlineAlpha);
    g.beginPath();
    g.moveTo(baseNear.x, baseNear.y);
    g.lineTo(roofNear.x, roofNear.y);
    g.lineTo(roofFar.x, roofFar.y);
    g.lineTo(baseFar.x, baseFar.y);
    g.strokePath();

    if (detailed && quality.windows) {
      this.drawBuildingWindows(g, b, lane, ground, zNear, zFar, playerX, cameraY);
    }

    if (middleZ <= DETAIL_Z_MAX && b.sign) {
      this.drawNeonSign(g, b, lane, ground, zNear, zFar, playerX, cameraY);
    }

    // Distance fog veil over distant detailed facades so windows, trim and signs dissolve smoothly
    if (detailed && fogFactor > 0.08) {
      g.fillStyle(FOG_COLOR, fogFactor * 0.78);
      g.fillPoints(points, true);
    }

    const peek = (this.time + b.blink) % 5.8;
    if (detailed && b.hasRoofWatcher && peek > 2.8 && peek < 4.9) {
      this.drawRoofWatcher(g, b, lane, ground, zNear, zFar, playerX, cameraY, peek);
    }

    const propZ = b.z + BUILDING_DEPTH * 0.5;
    if (b.hasLamp) {
      if (propZ >= GAME_CONSTANTS.Z_MIN) this.drawStreetlamp(g, b, propZ, playerX, cameraY);
    } else if (detailed && b.streetProp !== 'none') {
      if (propZ >= GAME_CONSTANTS.Z_MIN) this.drawStreetProp(g, b, lane, ground, zNear, zFar, propZ, playerX, cameraY);
    }
  }

  drawBuildingWindows(
    g: Graphics,
    b: Building,
    lane: number,
    ground: number,
    zNear: number,
    zFar: number,
    playerX: number,
    cameraY: number
  ) {
    const rows = b.kind === 'hotel' ? [0.16, 0.44, 0.72]
      : b.kind === 'motel' ? [0.15, 0.62]
        : b.kind === 'shop' ? [0.46, 0.72]
          : b.kind === 'warehouse' ? [0.48, 0.72]
            : [0.22, 0.50, 0.76];
    const cols = b.kind === 'motel' ? [0.18, 0.50, 0.82] : [0.26, 0.74];
    const winU = b.kind === 'warehouse' ? 0.16 : b.kind === 'motel' ? 0.11 : 0.13;
    const winV = b.kind === 'hotel' ? 0.13 : b.kind === 'warehouse' ? 0.12 : 0.15;

    let idx = 0;
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < cols.length; c++) {
        const u0 = cols[c] - winU;
        const u1 = cols[c] + winU;
        const v0 = rows[r];
        const v1 = rows[r] + winV;
        const bit = 1 << (idx % 6);
        const isLit = Boolean(b.litMask & bit);
        const flickers = Boolean(b.flickerMask & bit);
        const watches = b.hasAlien && (idx % 6) === b.watchedWindow && !isLit;
        const hasMonster = b.hasWindowMonster && (idx % 6) === b.monsterWindow && !isLit && !watches;

        this.drawPerspectiveWindow(
          g, b, lane, ground, zNear, zFar, u0, u1, v0, v1,
          playerX, cameraY, isLit, flickers, watches, hasMonster, idx
        );
        idx++;
      }
    }
  }

  drawPerspectiveWindow(
    g: Graphics,
    b: Building,
    lane: number,
    ground: number,
    zNear: number,
    zFar: number,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    playerX: number,
    cameraY: number,
    isLit: boolean,
    flickers: boolean,
    watches: boolean,
    hasMonster: boolean,
    idx: number
  ) {
    // Subtle moisture/grime streak dripping under the sill on damaged buildings
    if (b.damaged && (idx + b.damageSeed) % 2 === 0) {
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, u0 + 0.02, u1 - 0.02, Math.max(0.055, v0 - 0.055), v0 - 0.016, playerX, cameraY, 0x1a1714, 0.42);
    }

    // Window sill / bottom ledge protruding slightly along the wall
    this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, u0 - 0.015, u1 + 0.015, v0 - 0.016, v0, playerX, cameraY, 0x695d4e, 0.95);

    // Occasional AC unit mounted beneath a window in perspective
    if (b.hasAc && idx === (b.damageSeed % 4) && v0 > 0.25) {
      const acU0 = u0 + (u1 - u0) * 0.1;
      const acU1 = u0 + (u1 - u0) * 0.62;
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, acU0, acU1, v0 - 0.065, v0 - 0.014, playerX, cameraY, 0x4f4b44, 0.98);
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, acU0 + 0.015, acU1 - 0.015, v0 - 0.056, v0 - 0.024, playerX, cameraY, 0x23211e, 0.95);
    }

    // Outer window frame flush with wall
    this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, u0, u1, v0, v1, playerX, cameraY, 0x52463a, 0.95);

    const padU = (u1 - u0) * 0.14;
    const padV = (v1 - v0) * 0.12;
    const iu0 = u0 + padU;
    const iu1 = u1 - padU;
    const iv0 = v0 + padV;
    const iv1 = v1 - padV;

    // Determine lit / flickering interior glow
    let interiorColor = 0x0d0d0c;
    if (isLit) {
      const off = flickers && this.isFlickerOff(idx * 0.31, 3.6 + (idx % 3) * 1.1, b.blink + idx * 1.7);
      if (!off) {
        interiorColor = (idx + b.facade) % 3 === 0 ? 0x87775a : 0xa3895d;
      } else {
        interiorColor = 0x262119;
      }
    }
    this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, iu0, iu1, iv0, iv1, playerX, cameraY, interiorColor, 1);

    if (watches) {
      const closed = settings.get('flashes') && (this.time + b.blink + idx) % 3.8 < 0.18;
      if (!closed) {
        const iw = iu1 - iu0;
        const ih = iv1 - iv0;
        const gazeU = Phaser.Math.Clamp(playerX / GAME_CONSTANTS.LANE_WIDTH, -1, 1) * iw * 0.08 * b.side;
        const eyeW = iw * 0.15;
        const eyeH = ih * 0.14;
        const eyeV0 = iv0 + ih * 0.42;
        const eyeColor = (b.facade + idx) % 3 === 0 ? 0xb54b3e : 0xcfb180;
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, iu0 + iw * 0.24 + gazeU, iu0 + iw * 0.24 + eyeW + gazeU, eyeV0, eyeV0 + eyeH, playerX, cameraY, eyeColor, 0.92);
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, iu0 + iw * 0.60 + gazeU, iu0 + iw * 0.60 + eyeW + gazeU, eyeV0, eyeV0 + eyeH, playerX, cameraY, eyeColor, 0.92);
      }
    } else if (hasMonster) {
      // Animated shadowy creature / tentacles peeking out from the bottom of the window (in perspective!)
      const cycle = (this.time * 0.9 + b.blink + idx) % 4.6;
      const emerge = cycle < 3.0 ? Math.sin((cycle / 3.0) * Math.PI) : 0;
      if (emerge > 0.08) {
        const iw = iu1 - iu0;
        const ih = iv1 - iv0;
        const topV = iv0 + ih * (0.35 + emerge * 0.52);
        const bodyU0 = iu0 + iw * 0.18;
        const bodyU1 = iu1 - iw * 0.18;
        this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, bodyU0, bodyU1, iv0, topV, playerX, cameraY, 0x070606, 0.98);
        // Reaching claw/tendril creeping over the sill
        const tendrilU = iu0 + iw * (0.5 + Math.sin(this.time * 4 + b.blink) * 0.14);
        this.fillWallQuad(
          g, lane, ground, b.height, zNear, zFar,
          tendrilU - 0.012, tendrilU + 0.012, v0 - 0.028 * emerge, iv0 + 0.02,
          playerX, cameraY, 0x0b0908, 0.95
        );
        // Glowing eyes projected directly on the creature's head plane
        if (emerge > 0.35) {
          const bw = bodyU1 - bodyU0;
          const eyeW = bw * 0.2;
          const eyeH = ih * 0.12;
          const eyeV0 = topV - ih * 0.24;
          this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, bodyU0 + bw * 0.18, bodyU0 + bw * 0.18 + eyeW, eyeV0, eyeV0 + eyeH, playerX, cameraY, 0xb54b3e, 0.94);
          this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, bodyU0 + bw * 0.62, bodyU0 + bw * 0.62 + eyeW, eyeV0, eyeV0 + eyeH, playerX, cameraY, 0xb54b3e, 0.94);
        }
      }
    } else if (b.facade === 2 || b.kind === 'warehouse') {
      // Horizontal slats / shutters in perspective
      const midV1 = iv0 + (iv1 - iv0) * 0.35;
      const midV2 = iv0 + (iv1 - iv0) * 0.65;
      const slatH = (iv1 - iv0) * 0.09;
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, iu0, iu1, midV1, midV1 + slatH, playerX, cameraY, 0x453d34, 0.9);
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, iu0, iu1, midV2, midV2 + slatH, playerX, cameraY, 0x453d34, 0.9);
    } else {
      // Classic mullion crossbars in perspective
      const midU = (iu0 + iu1) * 0.5;
      const barU = (iu1 - iu0) * 0.06;
      const midV = (iv0 + iv1) * 0.5;
      const barV = (iv1 - iv0) * 0.06;
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, midU - barU, midU + barU, iv0, iv1, playerX, cameraY, 0x2b2620, 0.9);
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, iu0, iu1, midV - barV, midV + barV, playerX, cameraY, 0x2b2620, 0.85);
    }
  }

  /**
   * Projects the rooftop watcher directly onto the building's 3D roofline plane
   * so its shoulders sit flush along the angled parapet.
   */
  drawRoofWatcher(
    g: Graphics,
    b: Building,
    lane: number,
    ground: number,
    zNear: number,
    zFar: number,
    playerX: number,
    cameraY: number,
    time: number
  ) {
    const rise = Math.min(1, (time - 2.8) * 2.8, (4.9 - time) * 2.8);
    if (rise < 0.06) return;
    const swayU = Math.sin(time * 4.5) * 0.012;
    const centerU = 0.5 + swayU;
    const hMax = 0.14 * rise;

    // Shoulders gripping the slanted parapet
    this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, centerU - 0.13, centerU + 0.13, 0.985, 1.0 + hMax * 0.32, playerX, cameraY, 0x080807, 1);
    // Head / torso rising flush above the roof
    this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, centerU - 0.075, centerU + 0.075, 1.0, 1.0 + hMax * 0.88, playerX, cameraY, 0x080807, 1);
    this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, centerU - 0.05, centerU + 0.05, 1.0 + hMax * 0.85, 1.0 + hMax, playerX, cameraY, 0x080807, 1);

    // Glowing eyes projected in perspective once risen enough
    if (rise > 0.6) {
      const eyeV0 = 1.0 + hMax * 0.54;
      const eyeV1 = 1.0 + hMax * 0.70;
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, centerU - 0.048, centerU - 0.018, eyeV0, eyeV1, playerX, cameraY, 0xa84a40, 0.95);
      this.fillWallQuad(g, lane, ground, b.height, zNear, zFar, centerU + 0.018, centerU + 0.048, eyeV0, eyeV1, playerX, cameraY, 0xa84a40, 0.95);
    }
  }

  /**
   * Sidewalk props placed occasionally between streetlamps:
   * - Dumpster projected in true 3D perspective flush along the building wall
   * - Hydrant & street sign with smooth continuous perspective scaling (no integer size jumps)
   */
  drawStreetProp(
    g: Graphics,
    building: Building,
    wallLane: number,
    ground: number,
    zNear: number,
    zFar: number,
    z: number,
    playerX: number,
    cameraY: number
  ) {
    if (building.streetProp === 'dumpster') {
      // 3D perspective dumpster aligned parallel to the building facade along the sidewalk
      const propLane = wallLane - building.side * 0.16;
      const u0 = 0.24;
      const u1 = 0.72;
      const h = building.height;
      const dH = 56 / h; // ~56 world units tall, independent of building height
      const wheelH = 8 / h;
      const lidH = 9 / h;

      // Ground contact shadow along the sidewalk
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u0 - 0.03, u1 + 0.03, 0, wheelH * 0.7, playerX, cameraY, 0x0a0a09, 0.55);
      // Wheels
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u0 + 0.04, u0 + 0.11, 0, wheelH, playerX, cameraY, 0x111110, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u1 - 0.11, u1 - 0.04, 0, wheelH, playerX, cameraY, 0x111110, 1);
      // Main ribbed weathered green-steel side facing the street
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u0, u1, wheelH, dH, playerX, cameraY, 0x2a332d, 1);
      // Vertical reinforcement ribs in perspective
      for (const ru of [0.34, 0.48, 0.62]) {
        this.fillWallQuad(g, propLane, ground, h, zNear, zFar, ru, ru + 0.025, wheelH + 0.008, dH - 0.008, playerX, cameraY, 0x1c231f, 0.95);
        this.fillWallQuad(g, propLane, ground, h, zNear, zFar, ru - 0.012, ru, wheelH + 0.008, dH - 0.008, playerX, cameraY, 0x3e4b43, 0.8);
      }
      // Top steel rim + dark plastic lid
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u0 - 0.015, u1 + 0.015, dH - 0.012, dH, playerX, cameraY, 0x434f47, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u0 - 0.02, u1 + 0.02, dH, dH + lidH, playerX, cameraY, 0x181a19, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u0 - 0.01, u1 + 0.01, dH + lidH * 0.72, dH + lidH, playerX, cameraY, 0x2f3331, 0.95);
      // Dark outline around main side
      const bodyQuad = this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u0, u1, wheelH, dH, playerX, cameraY, 0x000000, 0);
      g.lineStyle(1, 0x101211, 0.9);
      g.strokePoints(bodyQuad, true);
      // Side garbage bag resting flush against the far end of the dumpster
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u1 + 0.02, u1 + 0.13, 0, dH * 0.44, playerX, cameraY, 0x161715, 0.96);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, u1 + 0.04, u1 + 0.09, dH * 0.25, dH * 0.36, playerX, cameraY, 0x2d302c, 0.85);
      return;
    }

    if (building.streetProp === 'hydrant') {
      // 3D perspective fire hydrant aligned along the sidewalk, larger and planted on the curb
      const propLane = wallLane - building.side * 0.24;
      const h = building.height;
      const hydH = 44 / h;
      const cu = 0.5;
      const hw = 0.055; // half-width along building depth

      // Ground contact shadow on the sidewalk
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 1.45, cu + hw * 1.45, 0, hydH * 0.12, playerX, cameraY, 0x0a0a09, 0.55);
      // Flanged dark base
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 1.18, cu + hw * 1.18, 0, hydH * 0.18, playerX, cameraY, 0x181210, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 0.98, cu + hw * 0.98, hydH * 0.03, hydH * 0.16, playerX, cameraY, 0x472824, 1);
      // Main cylindrical weathered crimson-rust body
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw, cu + hw, hydH * 0.16, hydH * 0.78, playerX, cameraY, 0x181210, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 0.82, cu + hw * 0.82, hydH * 0.18, hydH * 0.76, playerX, cameraY, 0x663530, 1);
      // Specular highlight & shadow side
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 0.82, cu - hw * 0.22, hydH * 0.18, hydH * 0.74, playerX, cameraY, 0x874c44, 0.95);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu + hw * 0.28, cu + hw * 0.82, hydH * 0.18, hydH * 0.76, playerX, cameraY, 0x40211e, 0.95);
      // Side nozzle caps protruding left & right along the sidewalk axis
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 1.45, cu - hw * 0.9, hydH * 0.46, hydH * 0.66, playerX, cameraY, 0x181210, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 1.32, cu - hw * 0.9, hydH * 0.50, hydH * 0.62, playerX, cameraY, 0x7a423a, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 1.45, cu - hw * 1.25, hydH * 0.52, hydH * 0.60, playerX, cameraY, 0x8c7f6e, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu + hw * 0.9, cu + hw * 1.45, hydH * 0.46, hydH * 0.66, playerX, cameraY, 0x181210, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu + hw * 0.9, cu + hw * 1.32, hydH * 0.50, hydH * 0.62, playerX, cameraY, 0x522b26, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu + hw * 1.25, cu + hw * 1.45, hydH * 0.52, hydH * 0.60, playerX, cameraY, 0x8c7f6e, 1);
      // Center front nozzle bolt
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 0.34, cu + hw * 0.34, hydH * 0.44, hydH * 0.60, playerX, cameraY, 0x40211e, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 0.22, cu + hw * 0.14, hydH * 0.48, hydH * 0.56, playerX, cameraY, 0x9c8c78, 1);
      // Collar rim, domed cap & top pentagon nut
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 1.15, cu + hw * 1.15, hydH * 0.74, hydH * 0.86, playerX, cameraY, 0x181210, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 0.95, cu + hw * 0.95, hydH * 0.76, hydH * 0.84, playerX, cameraY, 0x784039, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 0.78, cu + hw * 0.78, hydH * 0.84, hydH * 0.94, playerX, cameraY, 0x96584f, 1);
      this.fillWallQuad(g, propLane, ground, h, zNear, zFar, cu - hw * 0.3, cu + hw * 0.3, hydH * 0.93, hydH * 1.02, playerX, cameraY, 0x8c7f6e, 1);
      return;
    }

    const lane = building.side * 2.04;
    const foot = PerspectiveEngine.project(lane, ground, z, playerX, cameraY, this.lampPoints[0]);
    const px = 2.2 * foot.scale;
    if (px < 0.35 || foot.x < -px * 24 || foot.x > VIEW.width + px * 24) return;
    const x = foot.x;
    const y = foot.y;
    const r = (color: number, ox: number, oy: number, w: number, h: number, alpha = 1) => {
      g.fillStyle(color, alpha).fillRect(x + ox * px, y + oy * px, w * px, h * px);
    };

    if (building.streetProp === 'pole') {
      // Ground shadow
      r(0x0a0a09, -3, -1, 6, 2, 0.48);
      // Weathered steel pole
      r(0x171614, -1, -24, 3, 24);
      r(0x4d4942, -1, -24, 2, 24);
      r(0x6e685f, -1, -24, 1, 23);
      // Octagonal weathered street sign head
      r(0x171412, -4, -31, 9, 9);
      r(0x171412, -5, -29, 11, 5);
      r(0x66332e, -3, -30, 7, 7);
      r(0x66332e, -4, -29, 9, 5);
      // Muted ivory inner border & bar
      r(0x9e9380, -3, -29, 7, 1);
      r(0x9e9380, -3, -24, 7, 1);
      r(0xb0a48f, -3, -27, 7, 2);
    }
  }

  drawStreetlamp(g: Graphics, building: Building, z: number, playerX: number, cameraY: number) {
    const lane = building.side * 2.07;
    const ground = GAME_CONSTANTS.BASE_WORLD_Y;
    const foot = PerspectiveEngine.project(lane, ground, z, playerX, cameraY, this.lampPoints[0]);
    const top = PerspectiveEngine.project(lane, ground - 215, z, playerX, cameraY, this.lampPoints[1]);
    const dim = building.lampFlickers && this.isFlickerOff(0.15, 4.2, building.blink);
    if (z > GAME_CONSTANTS.Z_MAX * 1.25) {
      if (top.x >= 0 && top.x < VIEW.width) {
        const depth = Math.max(0, 1 - z / GAME_CONSTANTS.STREET_DEPTH);
        const x = Math.round(top.x);
        g.fillStyle(0x383128, depth).fillRect(x, Math.round(top.y), 1, foot.y - top.y);
        if (!dim) g.fillStyle(0xb78e5a, depth).fillRect(x - building.side * 2, Math.round(top.y), 2, 1);
      }
      return;
    }
    const unit = Math.max(1, Math.round(3 * top.scale));
    if (top.x < -unit * 24 || top.x > VIEW.width + unit * 24) return;
    const x = Math.round(top.x);
    const y = Math.round(top.y);
    const head = x - building.side * unit * 7;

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

  drawNeonSign(
    g: Graphics,
    building: Building,
    lane: number,
    ground: number,
    zNear: number,
    zFar: number,
    playerX: number,
    cameraY: number
  ) {
    const { label, color } = building.sign!;
    const vCenter = building.kind === 'shop' ? 0.38 : building.kind === 'motel' ? 0.84 : 0.62;
    const halfV = 0.068;
    const halfU = Math.min(0.42, 0.09 + label.length * 0.055);
    const dim = this.isFlickerOff(0.2, 4.4, building.blink);

    // Glow halo & dark signboard projected flush onto the facade wall
    this.fillWallQuad(g, lane, ground, building.height, zNear, zFar,
      0.5 - halfU - 0.03, 0.5 + halfU + 0.03, vCenter - halfV - 0.02, vCenter + halfV + 0.02,
      playerX, cameraY, color, dim ? 0.025 : 0.13);
    const board = this.fillWallQuad(g, lane, ground, building.height, zNear, zFar,
      0.5 - halfU, 0.5 + halfU, vCenter - halfV, vCenter + halfV,
      playerX, cameraY, 0x0e0d0b, 1);

    // Neon border stroke following the perspective quad
    g.lineStyle(Math.max(1, Math.round(Math.min(3, Math.abs(board[1].y - board[0].y) * 0.08))), color, dim ? 0.18 : 0.72);
    g.strokePoints(board, true);

    // Project every neon glyph pixel in true 3D perspective directly onto the signboard plane
    const boardW = Math.abs(board[2].x - board[0].x);
    if (boardW < 10) return;

    const colsTotal = label.length * 4 - 1;
    const innerU0 = 0.5 - halfU * 0.84;
    const innerU1 = 0.5 + halfU * 0.84;
    const innerV0 = vCenter - halfV * 0.68;
    const innerV1 = vCenter + halfV * 0.68;
    const stepU = (innerU1 - innerU0) / colsTotal;
    const stepV = (innerV1 - innerV0) / 5;
    const alpha = dim ? 0.18 : 0.94;

    // On the left sidewalk (side === -1), near-to-far goes left-to-right,
    // while on the right sidewalk (side === 1), far-to-near goes left-to-right.
    const reverseU = building.side === 1;
    for (let letter = 0; letter < label.length; letter++) {
      const glyph = SIGN_GLYPHS[label[letter]];
      if (!glyph) continue;
      for (let row = 0; row < glyph.length; row++) {
        // row 0 is top of glyph -> higher v
        const pv1 = innerV1 - row * stepV;
        const pv0 = pv1 - stepV;
        for (let col = 0; col < 3; col++) {
          if (glyph[row][col] !== '1') continue;
          const idxCol = letter * 4 + col;
          const pu0 = reverseU ? innerU1 - (idxCol + 1) * stepU : innerU0 + idxCol * stepU;
          const pu1 = pu0 + stepU;
          this.fillWallQuad(g, lane, ground, building.height, zNear, zFar, pu0, pu1, pv0, pv1, playerX, cameraY, color, alpha);
        }
      }
    }
  }

  updateAshes(deltaSeconds: number, playerSpeed: number) {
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

  updateSpeedLines(deltaSeconds: number, chaseSystem: ChaseSystem) {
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
