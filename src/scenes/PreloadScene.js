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

    const title = this.add.text(WIDTH / 2, HEIGHT / 2 - 80, 'ESCAPE LNX', {
      fontFamily: 'monospace',
      fontSize: '44px',
      fontStyle: '900',
      color: COLORS.STR.NEON_CYAN,
      stroke: COLORS.STR.ASPHALT_BLACK,
      strokeThickness: 6
    }).setOrigin(0.5);

    const subtitle = this.add.text(WIDTH / 2, HEIGHT / 2 - 30, 'CARGANDO CIUDAD NOCTURNA...', {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    const progressBox = this.add.graphics();
    progressBox.lineStyle(3, COLORS.METALLIC_GRAY, 1);
    progressBox.strokeRect(WIDTH / 2 - 180, HEIGHT / 2 + 30, 360, 24);

    const progressBar = this.add.graphics();

    this.load.on('progress', (value) => {
      progressBar.clear();
      progressBar.fillStyle(COLORS.NEON_CYAN, 1);
      progressBar.fillRect(WIDTH / 2 - 176, HEIGHT / 2 + 34, 352 * value, 16);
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
    if (!this.textures.exists('lnx_capture_face')) this.generateLnxFace();
    if (!this.textures.exists('wrecked_car')) {
      this.generateCarTexture();
    }
    if (!this.textures.exists('lnx_wordmark')) {
      this.paint('lnx_wordmark', 240, 84, 12, r => {
        const rows = [
          '110000 110011 110011',
          '110000 111011 110011',
          '110000 111111 011110',
          '110000 110111 001100',
          '110000 110011 011110',
          '111111 110011 110011',
          '111111 110011 110011'
        ];
        rows.forEach((row, y) => [...row].forEach((cell, x) => {
          if (cell === '1') r(y > 4 ? '#a48961' : '#e7d4b3', x, y, 1, 1);
        }));
      });
    }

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

  // Paint at sprite resolution, then preserve the dimensions used by the renderer.
  paint(key, width, height, pixel, draw, sheet) {
    const small = document.createElement('canvas');
    small.width = Math.ceil(width / pixel);
    small.height = Math.ceil(height / pixel);
    const ctx = small.getContext('2d');
    const rect = (color, x, y, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    draw(rect, small.width, small.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const output = canvas.getContext('2d');
    output.imageSmoothingEnabled = false;
    output.drawImage(small, 0, 0, width, height);
    if (sheet) this.textures.addSpriteSheet(key, canvas, sheet);
    else this.textures.addCanvas(key, canvas);
  }

  generateFarBackgroundTexture() {
    this.paint(ASSET_KEYS.IMAGES.BG_FAR, 1280, 720, 5, (r, w, h) => {
      ['#111210', '#171815', '#20211d', '#282823', '#32312b'].forEach((color, i) => {
        r(color, 0, i * 18, w, h - i * 18);
      });
      for (let x = 0, i = 0; x < w; i++) {
        const width = 10 + i * 13 % 17;
        const roof = 30 + i * 23 % 39;
        r('#191a16', x, roof, width, h - roof);
        r('#2c2c25', x + 2, roof + 2, 2, 70);
        for (let y = roof + 8; y < 90; y += 7) {
          for (let c = 5; c < width - 3; c += 5) {
            if ((y + c + i) % 5 < 2) r('#4b4032', x + c, y, 2, 2);
          }
        }
        x += width + 2;
      }
      for (let i = 0; i < 62; i++) {
        r('#3c3b32', i * 67 % w, 69 + i * 11 % 22, 6 + i % 12, 1);
      }
    });
  }

  generateMidgroundTexture() {
    this.paint(ASSET_KEYS.IMAGES.BG_MID, 1280, 720, 5, (r, w, h) => {
      for (let side = 0; side < 2; side++) {
        const block = (color, x, y, width, height) => r(color, side ? w - x - width : x, y, width, height);
        for (let x = 0; x < 55; x += 9) {
          const y = 4 + x;
          block('#110e18', x, y, 9, h - y);
          block('#39283e', x + 7, y + 2, 2, h - y);
          for (let row = y + 8; row < h - 5; row += 14) {
            block('#251b2b', x + 1, row, 5, 7);
            block('#594154', x + 1, row + 6, 5, 1);
          }
        }
        block('#2f2337', 17, 51, 25, 20);
        block('#795064', 18, 52, 23, 1);
        block('#392538', 21, 55, 13, 12);
      }
    });
  }

  generateRoadTileTexture() {
    this.paint(ASSET_KEYS.IMAGES.ROAD_TILE, 256, 256, 4, (r, w, h) => {
      r('#17121d', 0, 0, w, h);
      for (let i = 0; i < 150; i++) r('#2b2231', i * 37 % w, i * 29 % h, 2, 1);
    });
  }

  paintObject(key, size, draw) {
    this.paint(key, size.width * 2, size.height * 2, 4, draw);
  }

  generateLnxFace() {
    this.paint('lnx_capture_face', 288, 288, 6, r => {
      // Asymmetric chitin plates, split jaw and recessed eyes.
      for (let y = 3; y < 47; y++) {
        const inset = Math.round(3 + Math.abs(y - 17) * 0.29 + (y < 9 ? 9 - y : 0));
        r('#17110f', inset, y, 48 - 2 * inset, 1);
        r('#48312a', inset + 1, y, 4 + y % 3, 1);
        r('#362821', 43 - inset, y, 3, 1);
      }
      for (let i = 0; i < 12; i++) {
        r('#594034', 11 + Math.floor(i / 2), 6 + i, 4, 1);
        r('#6d493a', 33 - Math.floor(i / 2), 8 + i, 3, 1);
      }
      for (const [x, y] of [[9, 18], [29, 16], [13, 24], [28, 23]]) {
        r('#0a0707', x, y, 9, 5);
        r('#8b4939', x + 2, y + 2, 5, 1);
        r('#d7a188', x + 4, y + 2, 1, 1);
      }
      for (let y = 27; y < 44; y++) {
        const spread = Math.max(2, 11 - Math.floor((y - 27) / 2));
        r('#080606', 24 - spread, y, spread * 2, 1);
        r('#7b5543', 23 - spread, y, 1, 1);
        r('#6a4839', 24 + spread, y, 1, 1);
        if (y % 3 === 0) {
          r('#b0987a', 25 - spread, y, 2, 1);
          r('#ae886d', 22 + spread, y + 1, 2, 1);
        }
      }
    });
  }

  generateCarTexture() {
    this.paintObject('wrecked_car', OBJECT_SIZES.CAR, (r, w, h) => {
      r('#171614', 10, h - 20, 15, 20);
      r('#171614', w - 25, h - 20, 15, 20);
      for (let y = 10; y < 39; y++) {
        const inset = Math.max(9, 27 - Math.floor((y - 10) * 0.62));
        r('#383a34', inset, y, w - inset * 2, 1);
        if (y > 15) r('#191e1e', inset + 4, y, w - (inset + 4) * 2, 1);
      }
      r('#77736a', 26, 10, w - 52, 2);
      r('#5c6055', 9, 38, w - 18, 9);
      r('#3f433a', 3, 47, w - 6, 22);
      r('#6e6450', 3, 66, w - 6, 6);
      r('#211e19', 1, 71, w - 2, 5);
      r('#252620', 28, 52, w - 56, 12);
      r('#985949', 9, 50, 15, 6);
      r('#603d35', w - 25, 51, 16, 5);
      r('#a4987d', 40, 58, 15, 4);
      for (let i = 0; i < 12; i++) {
        r('#302b24', 6 + i * 7 % (w - 14), 40 + i * 11 % 28, 4, 2);
        r('#676e62', 37 + Math.floor(i / 2), 18 + i, 1, 1);
      }
    });
  }

  generateBarrierTexture() {
    this.paintObject(ASSET_KEYS.IMAGES.OBS_JUMP, OBJECT_SIZES.BARRIER, (r, w, h) => {
      r('#17140f', 1, 4, w - 2, h - 5);
      r('#73634a', 2, 5, w - 4, 4);
      r('#9a815d', 2, 9, w - 4, 9);
      for (let x = 5; x < w - 12; x += 14) {
        for (let y = 0; y < 9; y++) r('#41382c', x + y, 9 + y, 6, 1);
        r('#6b4b36', x + 3, 15, 4, 3);
      }
      r('#52504a', 7, 18, 7, h - 18);
      r('#52504a', w - 14, 18, 7, h - 18);
    });
  }

  generateFoodStandTexture() {
    this.paintObject(ASSET_KEYS.IMAGES.OBS_DUCK, OBJECT_SIZES.STAND, (r, w, h) => {
      for (const x of [2, w - 8]) {
        r('#302b24', x, 16, 6, h - 16);
        r('#6b5d49', x + 1, 22, 2, h - 24);
      }
      r('#312720', 0, 7, w, 32);
      r('#745448', 0, 16, w, 20);
      for (let x = 0; x < w; x += 12) {
        r('#50423a', x, 16, 6, 20);
        r('#3a2f28', x + 2, 29, 2, 5);
      }
      r('#a48f70', 2, 35, w - 4, 2);
      for (const shift of [-10, 8]) {
        for (let i = 0; i < 6; i++) r('#d0bda1', w / 2 + shift - i, 21 + i, i * 2 + 1, 1);
      }
    });
  }

  generateShortcutTexture() {
    this.paintObject(ASSET_KEYS.IMAGES.SHORTCUT, OBJECT_SIZES.SHORTCUT, (r, w, h) => {
      r('#272b2a', 5, 8, 9, h - 8);
      r('#272b2a', w - 14, 8, 9, h - 8);
      r('#3a413f', 9, 4, w - 18, 10);
      r('#80938f', 7, 10, 2, h - 10);
      r('#80938f', w - 9, 10, 2, h - 10);
      r('#9caaa0', 9, 6, w - 18, 3);
      const cx = Math.floor(w / 2);
      for (const top of [28, 38]) {
        for (let i = 0; i < 12; i++) r('#b0b9aa', cx - i, top + i, i * 2 + 1, 2);
        for (let i = 0; i < 9; i++) r('#252d2c', cx - i, top + 4 + i, i * 2 + 1, 1);
      }
    });
  }

  generateHealingItemTexture() {
    this.paintObject(ASSET_KEYS.IMAGES.ITEM_HEAL, OBJECT_SIZES.ITEM, r => {
      r('#232820', 4, 7, 22, 20);
      r('#777e63', 6, 8, 18, 16);
      r('#989a80', 10, 4, 10, 4);
      r('#cdc6ac', 13, 10, 4, 12);
      r('#cdc6ac', 9, 14, 12, 4);
    });
  }

  generateClawsSheetTexture() {
    this.paint(ASSET_KEYS.SHEETS.CLAWS, 1280, 720, 5, (r, w, h) => {
      const frame = w / 4;
      for (let f = 0; f < 4; f++) {
        const edge = frame * f;
        const palm = 6 + f * 5;
        for (let y = 0; y < h; y++) {
          const width = palm + Math.floor(6 * Math.sin(Math.PI * y / h));
          r('#2b211b', edge, y, width, 1);
          const ridge = Math.floor(width * 0.55 + Math.sin(y * 0.12) * 2);
          r('#3a2a21', edge, y, Math.max(1, ridge), 1);
          r('#584032', edge + Math.max(0, ridge - 2), y, 2, 1);
          r('#453329', edge + width - 2, y, 2, 1);
        }
        for (let finger = 0; finger < 4; finger++) {
          const length = Math.min(frame, palm + 15 + f * 8 + (finger % 3) * 5);
          for (let x = 0; x < length; x++) {
            const reach = x / length;
            const y = Math.floor(8 + finger * 34 + (finger < 2 ? 1 : -1) * reach ** 2 * 15);
            const thick = Math.max(2, Math.ceil((1 - reach) * 25));
            const px = edge + x;
            r('#201711', px, y, 1, thick);
            r(reach > 0.82 ? '#987058' : '#644b39', px, y, 1, Math.min(thick, 2));
            if (thick > 7) {
              const ridge = Math.floor(thick * 0.42 + Math.sin(x * 0.22 + finger) * 2);
              r('#3e2c23', px, y + ridge, 1, 3);
            }
          }
        }
      }
    }, { frameWidth: 320, frameHeight: 720 });
  }

  generateHudIconsTexture() {
    const icons = [
      ['0110110','1111111','1111111','0111110','0011100','0001000'],
      ['0001000','0011100','0110110','1110111','1111111','1110111'],
      ['0001100','0011000','0111110','0011100','0011000','0110000']
    ];
    this.paint(ASSET_KEYS.SHEETS.HUD_ICONS, 192, 64, 4, r => {
      icons.forEach((rows, i) => rows.forEach((row, y) => {
        [...row].forEach((cell, x) => {
          if (cell !== '1') return;
          const color = i === 0 ? (y < 2 ? '#a56159' : '#783733') : ['#9a6855', '#b5ae8f'][i - 1];
          r(color, i * 16 + 1 + x * 2, 2 + y * 2, 2, 2);
        });
      }));
    }, { frameWidth: 64, frameHeight: 64 });
  }
}
