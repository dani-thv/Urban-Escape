import Phaser from 'phaser';
import { COLORS, ASSET_KEYS, OBJECT_SIZES } from '../config/GameConfig.js';

/**
 * Keys of the asset files that exist in public/assets. Add a key here when you
 * drop its file into the folder (see public/assets/README.md); everything not
 * listed is generated procedurally, without requesting a missing file.
 * Example: [ASSET_KEYS.IMAGES.BG_FAR, ASSET_KEYS.AUDIO.HIT]
 */
const AVAILABLE_ASSETS = [];

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  preload() {
    this.createLoadingUI();

    // Track failed asset keys so we generate procedural fallbacks
    this.failedTextures = new Set();
    this.loadedTextures = new Set();

    this.load.on('loaderror', (fileObj) => {
      if (fileObj.type === 'image' || fileObj.type === 'spritesheet') {
        this.failedTextures.add(fileObj.key);
      }
    });

    this.load.on('filecomplete', (key, type) => {
      if (type === 'image' || type === 'spritesheet') {
        this.loadedTextures.add(key);
      }
    });

    // Attempt to load external assets from public directory
    this.loadAssetsFromDisk();
  }

  createLoadingUI() {
    const WIDTH = this.scale.width;
    const HEIGHT = this.scale.height;

    const bg = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, COLORS.ASPHALT_BLACK);

    const title = this.add.text(WIDTH / 2, HEIGHT / 2 - 80, 'URBAN ESCAPE', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '44px',
      fontStyle: '900',
      color: COLORS.STR.NEON_CYAN,
      stroke: COLORS.STR.ASPHALT_BLACK,
      strokeThickness: 6
    }).setOrigin(0.5);

    const subtitle = this.add.text(WIDTH / 2, HEIGHT / 2 - 30, 'CARGANDO CIUDAD NOCTURNA...', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '16px',
      color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    const progressBox = this.add.graphics();
    progressBox.lineStyle(3, COLORS.METALLIC_GRAY, 1);
    progressBox.strokeRoundedRect(WIDTH / 2 - 180, HEIGHT / 2 + 30, 360, 24, 6);

    const progressBar = this.add.graphics();

    this.load.on('progress', (value) => {
      progressBar.clear();
      progressBar.fillStyle(COLORS.NEON_CYAN, 1);
      progressBar.fillRoundedRect(WIDTH / 2 - 176, HEIGHT / 2 + 34, 352 * value, 16, 4);
    });
  }

  loadAssetsFromDisk() {
    // Only request files that actually exist in public/assets (see AVAILABLE_ASSETS):
    // every missing file costs a 404 round-trip and delays the start.
    const has = (key) => AVAILABLE_ASSETS.includes(key);
    const IMG = ASSET_KEYS.IMAGES;
    const SND = ASSET_KEYS.AUDIO;

    // Images
    const images = {
      [IMG.BG_FAR]: 'assets/images/bg_ciudad_lejana.png',
      [IMG.BG_MID]: 'assets/images/bg_edificios_medios.png',
      [IMG.ROAD_TILE]: 'assets/images/tile_asfalto.png',
      [IMG.OBS_JUMP]: 'assets/images/obs_barrera_saltar.png',
      [IMG.OBS_DUCK]: 'assets/images/obs_puesto_agacharse.png',
      [IMG.SHORTCUT]: 'assets/images/atajo_neon.png',
      [IMG.ITEM_HEAL]: 'assets/images/item_vida.png'
    };
    for (const [key, path] of Object.entries(images)) {
      if (has(key)) this.load.image(key, path);
    }

    // Sprite Sheets (4 frames for claws, 3 frames for HUD icons)
    if (has(ASSET_KEYS.SHEETS.CLAWS)) {
      this.load.spritesheet(ASSET_KEYS.SHEETS.CLAWS, 'assets/images/monstruo_garras_sheet.png', {
        frameWidth: 320,
        frameHeight: 720
      });
    }
    if (has(ASSET_KEYS.SHEETS.HUD_ICONS)) {
      this.load.spritesheet(ASSET_KEYS.SHEETS.HUD_ICONS, 'assets/images/hud_iconos_sheet.png', {
        frameWidth: 64,
        frameHeight: 64
      });
    }

    // Audio Files
    const audio = {
      [SND.STEPS]: 'assets/audio/pasos.ogg',
      [SND.GROWL]: 'assets/audio/grunido_loop.ogg',
      [SND.HIT]: 'assets/audio/golpe.ogg',
      [SND.HEAL]: 'assets/audio/curar.ogg',
      [SND.SHORTCUT]: 'assets/audio/atajo.ogg',
      [SND.CLAW_CATCH]: 'assets/audio/captura_garras.ogg'
    };
    for (const [key, path] of Object.entries(audio)) {
      if (has(key)) this.load.audio(key, path);
    }
  }

  create() {
    // Process loaded images (remove magenta if loaded from file)
    this.cleanLoadedAssetsMagenta();

    // Generate procedural textures for any missing or failed assets
    this.ensureProceduralTextures();

    // Create claws animation (0, 1, 2, 3 at 12 fps without loop)
    if (!this.anims.exists('claws_grab')) {
      this.anims.create({
        key: 'claws_grab',
        frames: this.anims.generateFrameNumbers(ASSET_KEYS.SHEETS.CLAWS, { start: 0, end: 3 }),
        frameRate: 12,
        repeat: 0
      });
    }

    this.time.delayedCall(200, () => {
      this.scene.start('MenuScene');
    });
  }

  cleanLoadedAssetsMagenta() {
    const keysToCheck = [
      ASSET_KEYS.IMAGES.OBS_JUMP,
      ASSET_KEYS.IMAGES.OBS_DUCK,
      ASSET_KEYS.IMAGES.SHORTCUT,
      ASSET_KEYS.IMAGES.ITEM_HEAL,
      ASSET_KEYS.SHEETS.CLAWS,
      ASSET_KEYS.SHEETS.HUD_ICONS
    ];

    for (const key of keysToCheck) {
      if (this.loadedTextures.has(key) && this.textures.exists(key)) {
        try {
          this.removeMagentaBackground(key);
        } catch (e) {
          console.warn(`[PreloadScene] Could not remove magenta from ${key}:`, e);
        }
      }
    }
  }

  /**
   * Section 6.4: Removes solid magenta #FF00FF background from loaded textures
   */
  removeMagentaBackground(textureKey) {
    const texture = this.textures.get(textureKey);
    const source = texture.getSourceImage();
    if (!source || !source.width) return;

    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Detect magenta #FF00FF tolerance
      if (r > 220 && g < 45 && b > 220) {
        data[i + 3] = 0;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    this.textures.remove(textureKey);
    this.textures.addCanvas(textureKey, canvas);
  }

  /**
   * Generates crisp procedural stylized comic textures using the exact 8-tone palette
   */
  ensureProceduralTextures() {
    // 1. Far Background (1280x720)
    if (!this.textures.exists(ASSET_KEYS.IMAGES.BG_FAR)) {
      this.generateFarBackgroundTexture();
    }

    // 2. Midground Buildings (1280x720)
    if (!this.textures.exists(ASSET_KEYS.IMAGES.BG_MID)) {
      this.generateMidgroundTexture();
    }

    // 3. Road Tile (256x256)
    if (!this.textures.exists(ASSET_KEYS.IMAGES.ROAD_TILE)) {
      this.generateRoadTileTexture();
    }

    // 4. Low Barrier (256x256)
    if (!this.textures.exists(ASSET_KEYS.IMAGES.OBS_JUMP)) {
      this.generateBarrierTexture();
    }

    // 5. Duck Awning (512x256)
    if (!this.textures.exists(ASSET_KEYS.IMAGES.OBS_DUCK)) {
      this.generateFoodStandTexture();
    }

    // 6. Neon Shortcut (256x256)
    if (!this.textures.exists(ASSET_KEYS.IMAGES.SHORTCUT)) {
      this.generateShortcutTexture();
    }

    // 7. Healing Item (128x128)
    if (!this.textures.exists(ASSET_KEYS.IMAGES.ITEM_HEAL)) {
      this.generateHealingItemTexture();
    }

    // 8. Claws Sprite Sheet (1280x720 -> 4 frames 320x720)
    if (!this.textures.exists(ASSET_KEYS.SHEETS.CLAWS)) {
      this.generateClawsSheetTexture();
    }

    // 9. HUD Icons Sheet (192x64 -> 3 frames 64x64)
    if (!this.textures.exists(ASSET_KEYS.SHEETS.HUD_ICONS)) {
      this.generateHudIconsTexture();
    }
  }

  generateFarBackgroundTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');

    // Deep night sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 720);
    skyGrad.addColorStop(0, '#0D1117');
    skyGrad.addColorStop(0.5, '#1E2638');
    skyGrad.addColorStop(0.85, '#3A4660');
    skyGrad.addColorStop(1, '#0D1117');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 1280, 720);

    // Warm ambient street glow near horizon
    const glow = ctx.createRadialGradient(640, 360, 20, 640, 360, 480);
    glow.addColorStop(0, 'rgba(244, 162, 97, 0.28)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 100, 1280, 500);

    // Distant skyscraper silhouettes (ink outline + flat concrete fill)
    ctx.fillStyle = '#1E2638';
    ctx.strokeStyle = '#0D1117';
    ctx.lineWidth = 2.5;

    const buildings = [
      { x: 30, w: 120, h: 260 },
      { x: 170, w: 90, h: 320 },
      { x: 280, w: 140, h: 220 },
      { x: 440, w: 80, h: 380 },
      { x: 540, w: 160, h: 290 },
      { x: 720, w: 110, h: 350 },
      { x: 850, w: 130, h: 240 },
      { x: 1000, w: 100, h: 310 },
      { x: 1120, w: 130, h: 230 }
    ];

    buildings.forEach(b => {
      const topY = 360 - b.h;
      ctx.fillRect(b.x, topY, b.w, b.h + 100);
      ctx.strokeRect(b.x, topY, b.w, b.h + 100);

      // Glowing comic windows
      ctx.fillStyle = '#F4A261';
      for (let r = 0; r < b.h / 30; r++) {
        for (let c = 0; c < b.w / 25; c++) {
          if ((r + c + b.w) % 3 === 0) {
            ctx.fillRect(b.x + 8 + c * 20, topY + 15 + r * 25, 8, 12);
          }
        }
      }
      ctx.fillStyle = '#1E2638';
    });

    this.textures.addCanvas(ASSET_KEYS.IMAGES.BG_FAR, canvas);
  }

  generateMidgroundTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');

    // Transparent layer with side architectural facades and streetlamps
    ctx.fillStyle = '#3A4660';
    ctx.strokeStyle = '#0D1117';
    ctx.lineWidth = 3;

    // Left facade
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(260, 0);
    ctx.lineTo(190, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right facade
    ctx.beginPath();
    ctx.moveTo(1020, 0);
    ctx.lineTo(1280, 0);
    ctx.lineTo(1280, 720);
    ctx.lineTo(1090, 720);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Warm streetlamps
    ctx.fillStyle = '#F4A261';
    ctx.beginPath();
    ctx.arc(220, 280, 16, 0, Math.PI * 2);
    ctx.arc(1060, 280, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Neon signs on buildings
    ctx.fillStyle = '#2EC4B6';
    ctx.fillRect(40, 160, 110, 24);
    ctx.fillStyle = '#0D1117';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('ESCAPE', 62, 177);

    ctx.fillStyle = '#E63946';
    ctx.fillRect(1130, 160, 110, 24);
    ctx.fillStyle = '#0D1117';
    ctx.fillText('DANGER', 1152, 177);

    this.textures.addCanvas(ASSET_KEYS.IMAGES.BG_MID, canvas);
  }

  generateRoadTileTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Asphalt dark base
    ctx.fillStyle = '#0D1117';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle concrete texture variation
    ctx.fillStyle = '#1E2638';
    for (let i = 0; i < 20; i++) {
      const rx = (i * 37) % 256;
      const ry = (i * 61) % 256;
      ctx.fillRect(rx, ry, 12, 6);
    }

    // Lane division dashed lines
    ctx.fillStyle = '#7B8FA8';
    ctx.fillRect(80, 30, 8, 70);
    ctx.fillRect(80, 160, 8, 70);
    ctx.fillRect(168, 30, 8, 70);
    ctx.fillRect(168, 160, 8, 70);

    // Comic border line
    ctx.strokeStyle = '#0D1117';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 256, 256);

    this.textures.addCanvas(ASSET_KEYS.IMAGES.ROAD_TILE, canvas);
  }

  /** Canvas at 2x the object's world size, so it stays crisp up close. */
  createObjectCanvas(size) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(size.width * 2);
    canvas.height = Math.round(size.height * 2);
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0D1117';
    return { canvas, ctx, w: canvas.width, h: canvas.height };
  }

  generateBarrierTexture() {
    // JUMP obstacle: low, wide, red/white stripes, resting on the ground
    const { canvas, ctx, w, h } = this.createObjectCanvas(OBJECT_SIZES.BARRIER);

    // Feet
    ctx.fillStyle = '#7B8FA8';
    for (const x of [28, w - 58]) {
      ctx.fillRect(x, h - 34, 30, 32);
      ctx.strokeRect(x, h - 34, 30, 32);
    }

    // Striped board
    const boardY = 14;
    const boardH = h - 40;
    ctx.save();
    ctx.beginPath();
    ctx.rect(4, boardY, w - 8, boardH);
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(4, boardY, w - 8, boardH);
    ctx.fillStyle = '#E63946';
    for (let x = -20; x < w + boardH; x += 70) {
      ctx.beginPath();
      ctx.moveTo(x, boardY);
      ctx.lineTo(x + 36, boardY);
      ctx.lineTo(x + 36 - boardH * 0.6, boardY + boardH);
      ctx.lineTo(x - boardH * 0.6, boardY + boardH);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = 5;
    ctx.strokeRect(4, boardY, w - 8, boardH);

    // Warning lights
    ctx.lineWidth = 3;
    ctx.fillStyle = '#E63946';
    for (const x of [30, w - 30]) {
      ctx.beginPath();
      ctx.arc(x, 13, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    this.textures.addCanvas(ASSET_KEYS.IMAGES.OBS_JUMP, canvas);
  }

  generateFoodStandTexture() {
    // DUCK obstacle: solid from the top down to the clearance line, open below
    const { canvas, ctx, w, h } = this.createObjectCanvas(OBJECT_SIZES.STAND);
    const openY = h - Math.round(OBJECT_SIZES.STAND.clearance * 2);

    // Thin posts on the very edges of the lane
    ctx.fillStyle = '#7B8FA8';
    for (const x of [2, w - 14]) {
      ctx.fillRect(x, 40, 12, h - 42);
      ctx.strokeRect(x, 40, 12, h - 42);
    }

    // Luminous sign on top
    ctx.shadowColor = '#2EC4B6';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#2EC4B6';
    ctx.fillRect(50, 6, w - 100, 48);
    ctx.shadowBlur = 0;
    ctx.strokeRect(50, 6, w - 100, 48);
    ctx.fillStyle = '#0D1117';
    ctx.font = '900 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NOODLE BAR', w / 2, 31);

    // Awning: orange / red stripes
    const awningY = 58;
    const awningH = openY - awningY - 46;
    const stripeW = (w - 4) / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#F4A261' : '#E63946';
      ctx.fillRect(2 + i * stripeW, awningY, stripeW, awningH);
    }
    ctx.strokeRect(2, awningY, w - 4, awningH);

    // Hanging band with arrows pointing at the free space below
    const bandY = awningY + awningH;
    ctx.fillStyle = '#0D1117';
    ctx.fillRect(2, bandY, w - 4, openY - bandY);
    ctx.fillStyle = '#F4A261';
    ctx.font = '900 22px sans-serif';
    ctx.fillText('AGÁCHATE', w / 2, bandY + 23);
    for (const cx of [60, w - 60]) {
      ctx.beginPath();
      ctx.moveTo(cx - 26, bandY + 10);
      ctx.lineTo(cx + 26, bandY + 10);
      ctx.lineTo(cx, bandY + 38);
      ctx.closePath();
      ctx.fill();
    }

    // Bright lower edge: marks exactly where the clearance begins
    ctx.fillStyle = '#F4A261';
    ctx.fillRect(2, openY - 6, w - 4, 6);

    this.textures.addCanvas(ASSET_KEYS.IMAGES.OBS_DUCK, canvas);
  }

  generateShortcutTexture() {
    // Vertical neon frame spanning exactly one lane, see-through inside
    const { canvas, ctx, w, h } = this.createObjectCanvas(OBJECT_SIZES.SHORTCUT);

    ctx.fillStyle = 'rgba(46, 196, 182, 0.16)';
    ctx.fillRect(18, 18, w - 36, h - 18);

    ctx.shadowColor = '#2EC4B6';
    ctx.shadowBlur = 22;
    ctx.strokeStyle = '#2EC4B6';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(18, h);
    ctx.lineTo(18, 18);
    ctx.lineTo(w - 18, 18);
    ctx.lineTo(w - 18, h);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Upward chevrons
    ctx.lineWidth = 14;
    for (const y of [150, 205, 260]) {
      ctx.beginPath();
      ctx.moveTo(w / 2 - 50, y);
      ctx.lineTo(w / 2, y - 40);
      ctx.lineTo(w / 2 + 50, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#2EC4B6';
    ctx.font = '900 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATAJO', w / 2, 76);

    this.textures.addCanvas(ASSET_KEYS.IMAGES.SHORTCUT, canvas);
  }

  generateHealingItemTexture() {
    // Bright green sphere with a medical cross
    const { canvas, ctx, w, h } = this.createObjectCanvas(OBJECT_SIZES.ITEM);
    const cx = w / 2;
    const cy = h / 2;

    ctx.shadowColor = '#52B788';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#52B788';
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();

    // Highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(cx - 16, cy - 18, 11, 0, Math.PI * 2);
    ctx.fill();

    // Cross
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - 24, cy - 8, 48, 16);
    ctx.fillRect(cx - 8, cy - 24, 16, 48);

    this.textures.addCanvas(ASSET_KEYS.IMAGES.ITEM_HEAL, canvas);
  }

  generateClawsSheetTexture() {
    // 1280 x 720 with 4 frames (each 320 x 720)
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');

    const frameWidth = 320;
    const frameHeight = 720;

    // Helper to draw a menacing stylized comic claw
    const drawClawArm = (originX, originY, tipX, tipY, width, redGlow) => {
      ctx.lineWidth = 3;
      ctx.strokeStyle = redGlow ? '#E63946' : '#0D1117';
      ctx.fillStyle = '#0D1117';

      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.quadraticCurveTo(
        (originX + tipX) / 2 + 30,
        (originY + tipY) / 2 - 20,
        tipX, tipY
      );
      ctx.quadraticCurveTo(
        (originX + tipX) / 2 - 30,
        (originY + tipY) / 2 + 40,
        originX, originY + width
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sharp glowing red tip
      ctx.fillStyle = '#E63946';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 8, 0, Math.PI * 2);
      ctx.fill();
    };

    // Frame 0: Claws just entering view from left & right borders
    const f0 = 0 * frameWidth;
    drawClawArm(f0 - 20, 180, f0 + 60, 240, 90, false);
    drawClawArm(f0 - 20, 380, f0 + 75, 420, 90, false);
    drawClawArm(f0 + frameWidth + 20, 200, f0 + frameWidth - 65, 250, 90, false);
    drawClawArm(f0 + frameWidth + 20, 400, f0 + frameWidth - 75, 430, 90, false);

    // Frame 1: Claws closing in towards center
    const f1 = 1 * frameWidth;
    drawClawArm(f1 - 20, 160, f1 + 110, 230, 100, true);
    drawClawArm(f1 - 20, 360, f1 + 125, 410, 100, true);
    drawClawArm(f1 + frameWidth + 20, 180, f1 + frameWidth - 115, 240, 100, true);
    drawClawArm(f1 + frameWidth + 20, 380, f1 + frameWidth - 125, 420, 100, true);

    // Frame 2: Claws reaching across screen, menacing hooks
    const f2 = 2 * frameWidth;
    drawClawArm(f2 - 10, 140, f2 + 155, 250, 110, true);
    drawClawArm(f2 - 10, 340, f2 + 165, 430, 110, true);
    drawClawArm(f2 + frameWidth + 10, 150, f2 + frameWidth - 155, 260, 110, true);
    drawClawArm(f2 + frameWidth + 10, 350, f2 + frameWidth - 165, 440, 110, true);

    // Frame 3: Massive claws fully grasping and closing the viewpoint
    const f3 = 3 * frameWidth;
    // Dark shadowy background overlay
    ctx.fillStyle = 'rgba(13, 17, 23, 0.7)';
    ctx.fillRect(f3, 0, frameWidth, frameHeight);

    drawClawArm(f3 - 10, 110, f3 + 210, 290, 130, true);
    drawClawArm(f3 - 10, 320, f3 + 220, 460, 130, true);
    drawClawArm(f3 + frameWidth + 10, 120, f3 + 100, 280, 130, true);
    drawClawArm(f3 + frameWidth + 10, 330, f3 + 90, 470, 130, true);

    // Register as spritesheet with 320x720 frames
    this.textures.addSpriteSheet(ASSET_KEYS.SHEETS.CLAWS, canvas, {
      frameWidth: 320,
      frameHeight: 720
    });
  }

  generateHudIconsTexture() {
    // 192 x 64 with 3 frames (each 64 x 64)
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0D1117';

    // Frame 0: Green Heart (#52B788)
    ctx.save();
    ctx.fillStyle = '#52B788';
    ctx.beginPath();
    const hx = 32, hy = 34;
    ctx.moveTo(hx, hy);
    ctx.bezierCurveTo(hx, hy - 14, hx - 22, hy - 14, hx - 22, hy + 6);
    ctx.bezierCurveTo(hx - 22, hy + 18, hx, hy + 26, hx, hy + 30);
    ctx.bezierCurveTo(hx, hy + 26, hx + 22, hy + 18, hx + 22, hy + 6);
    ctx.bezierCurveTo(hx + 22, hy - 14, hx, hy - 14, hx, hy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Frame 1: Red Warning Exclamation (#E63946)
    ctx.save();
    const exX = 64 + 32;
    // Triangle sign
    ctx.fillStyle = '#E63946';
    ctx.beginPath();
    ctx.moveTo(exX, 10);
    ctx.lineTo(exX + 26, 54);
    ctx.lineTo(exX - 26, 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner exclamation point
    ctx.fillStyle = '#0D1117';
    ctx.fillRect(exX - 3, 24, 6, 16);
    ctx.beginPath();
    ctx.arc(exX, 46, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Frame 2: Cyan Speed Lightning Bolt (#2EC4B6)
    ctx.save();
    const bx = 128 + 32;
    ctx.fillStyle = '#2EC4B6';
    ctx.beginPath();
    ctx.moveTo(bx + 4, 8);
    ctx.lineTo(bx - 16, 32);
    ctx.lineTo(bx - 2, 32);
    ctx.lineTo(bx - 8, 56);
    ctx.lineTo(bx + 16, 26);
    ctx.lineTo(bx + 2, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    this.textures.addSpriteSheet(ASSET_KEYS.SHEETS.HUD_ICONS, canvas, {
      frameWidth: 64,
      frameHeight: 64
    });
  }
}
