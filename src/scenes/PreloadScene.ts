import { SCENES } from '@core/SceneKeys';
import Phaser from 'phaser';
import { ASSET_KEYS, OBJECT_SIZES } from '../config/GameConfig';

/**
 * Keys of the asset files that exist in public/assets. Add a key here when you
 * drop its file into the folder (see public/assets/README.md); everything not
 * listed is generated procedurally, without requesting a missing file.
 * Example: [ASSET_KEYS.IMAGES.BG_FAR, ASSET_KEYS.AUDIO.HIT]
 */
type DrawRect = (color: string, x: number, y: number, width: number, height: number) => void;
type DrawTexture = (rect: DrawRect, width: number, height: number) => void;

const AVAILABLE_ASSETS: string[] = [];

export class PreloadScene extends Phaser.Scene {
  declare failedTextures: Set<string>;
  declare loadedTextures: Set<string>;

  constructor() {
    super(SCENES.PRELOAD);
  }

  preload() {
    // Track failed asset keys so we generate procedural fallbacks
    this.failedTextures = new Set();
    this.loadedTextures = new Set();

    this.load.on('loaderror', (fileObj: Phaser.Loader.File) => {
      if (fileObj.type === 'image' || fileObj.type === 'spritesheet') {
        this.failedTextures.add(fileObj.key);
      }
    });

    this.load.on('filecomplete', (key: string, type: string) => {
      if (type === 'image' || type === 'spritesheet') {
        this.loadedTextures.add(key);
      }
    });

    // Attempt to load external assets from public directory
    this.loadAssetsFromDisk();
  }

  loadAssetsFromDisk() {
    // Only request files that actually exist in public/assets (see AVAILABLE_ASSETS):
    // every missing file costs a 404 round-trip and delays the start.
    const has = (key: string) => AVAILABLE_ASSETS.includes(key);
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

    this.scene.start(SCENES.MENU);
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
  removeMagentaBackground(textureKey: string) {
    const texture = this.textures.get(textureKey);
    const source = texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    if (!source || !source.width) return;

    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d')!;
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

    // 8. Street Scrap & Wooden Barricades (matches Valla & Puesto pixel density and weathered palette)
    if (!this.textures.exists('scrap_boards')) {
      this.generateScrapTextures();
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
  paint(key: string, width: number, height: number, pixel: number, draw: DrawTexture,
    sheet?: Phaser.Types.Loader.FileTypes.ImageFrameConfig) {
    const small = document.createElement('canvas');
    small.width = Math.ceil(width / pixel);
    small.height = Math.ceil(height / pixel);
    const ctx = small.getContext('2d')!;
    const rect: DrawRect = (color, x, y, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    draw(rect, small.width, small.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const output = canvas.getContext('2d')!;
    output.imageSmoothingEnabled = false;
    output.drawImage(small, 0, 0, width, height);
    // Phaser accepts canvas sources here even though its declaration omits them.
    if (sheet) this.textures.addSpriteSheet(key, canvas as unknown as HTMLImageElement, sheet);
    else this.textures.addCanvas(key, canvas);
  }

  generateFarBackgroundTexture() {
    this.paint(ASSET_KEYS.IMAGES.BG_FAR, 1280, 720, 4, (r, w, h) => {
      // Smooth, dusty night sky gradient (no harsh horizontal cut)
      const skyBands = [
        '#0d0f0f', '#101212', '#131615', '#171a18', '#1c1f1c',
        '#212420', '#272924', '#2d2e28', '#33322b', '#38362e'
      ];
      const horizonY = 112;
      const bandH = Math.ceil(horizonY / skyBands.length);
      r(skyBands[skyBands.length - 1], 0, 0, w, h);
      skyBands.forEach((color, i) => {
        r(color, 0, i * bandH, w, bandH + 1);
      });

      // Sparse, muted stars in the upper sky
      for (let i = 0; i < 42; i++) {
        const sx = (i * 73 + 19) % w;
        const sy = 14 + (i * 29 + 7) % 52;
        const starColor = i % 5 === 0 ? '#8c8472' : (i % 2 === 0 ? '#5c5a52' : '#43433d');
        r(starColor, sx, sy, 1, 1);
      }

      // Weathered full moon with subtle smoky halo (upper-right, clear of HUD)
      const mx = 216;
      const my = 44;
      const fillCircle = (cx: number, cy: number, radius: number, color: string) => {
        for (let dy = -radius; dy <= radius; dy++) {
          const span = Math.floor(Math.sqrt(radius * radius - dy * dy));
          r(color, cx - span, cy + dy, span * 2 + 1, 1);
        }
      };
      fillCircle(mx, my, 25, '#20221e');
      fillCircle(mx, my, 19, '#2a2b25');
      fillCircle(mx, my, 15, '#35342c');
      // Moon disc (aged parchment/bone tone, not bright white)
      fillCircle(mx, my, 12, '#8d846f');
      fillCircle(mx - 1, my - 1, 11, '#b5ab93');
      fillCircle(mx - 3, my - 3, 7, '#c7bea5');
      // Weathered craters / maria
      fillCircle(mx + 3, my - 2, 3, '#978e78');
      fillCircle(mx - 4, my + 3, 2, '#918772');
      fillCircle(mx + 2, my + 5, 2, '#7d7461');
      r('#7d7461', mx - 1, my - 6, 3, 2);
      r('#8a816c', mx + 5, my + 2, 2, 2);

      // Drifting smoky clouds (including a wisp grazing the lower moon)
      const clouds: [number, number, number, number, string][] = [
        [18, 34, 46, 3, '#1a1c19'],
        [28, 37, 62, 4, '#21231f'],
        [96, 46, 54, 3, '#1f211d'],
        [110, 49, 44, 3, '#282923'],
        [188, 52, 58, 3, '#252621'],
        [204, 55, 48, 3, '#2e2d27'],
        [258, 38, 52, 4, '#1c1e1b'],
        [62, 62, 74, 3, '#2a2a24'],
        [168, 66, 68, 3, '#2d2c26']
      ];
      for (const [cx, cy, cw, ch, col] of clouds) {
        r(col, cx, cy, cw, ch);
        r(col, cx + 6, cy - 1, Math.max(4, cw - 12), 1);
      }

      // Far hazy ruined skyline (taller, framing the sky)
      for (let x = 0, i = 0; x < w; i++) {
        const bw = 12 + (i * 17) % 18;
        const centerDip = Math.abs(x + bw / 2 - w / 2) < 42 ? 16 : 0;
        const roof = 48 + (i * 23) % 28 + centerDip;
        r('#20211c', x, roof, bw, h - roof);
        // Faint moonlight rim on the side facing the moon
        const rimX = x + bw / 2 < mx ? x + bw - 1 : x;
        r('#33322a', rimX, roof, 1, h - roof);
        if (i % 3 === 0) {
          r('#2a2a24', x + Math.floor(bw / 2), roof - 7, 1, 7);
        }
        x += bw + 1;
      }

      // Closer darker city skyline (stronger silhouette + sparse dim windows)
      for (let x = -4, i = 0; x < w; i++) {
        const bw = 14 + (i * 13) % 20;
        const centerGap = Math.abs(x + bw / 2 - w / 2) < 36 ? 20 : 0;
        const roof = 62 + (i * 29) % 26 + centerGap;
        r('#151613', x, roof, bw, h - roof);
        // Subtle moonlit roof & side edge
        r('#282822', x, roof, bw, 1);
        const rimX = x + bw / 2 < mx ? x + bw - 2 : x;
        r('#23231e', rimX, roof + 1, 2, h - roof);
        // Occasional broken roof notch or water tank
        if (i % 4 === 1 && bw >= 18) {
          r('#151613', x + 4, roof - 5, 7, 5);
          r('#282822', x + 4, roof - 5, 7, 1);
        } else if (i % 5 === 2) {
          r('#23231e', x + Math.floor(bw / 2), roof - 9, 1, 9);
        }
        // Sparse dim dusty-ochre windows
        for (let y = roof + 7; y < horizonY - 4; y += 7) {
          for (let c = 3; c < bw - 4; c += 5) {
            const hash = (y * 3 + c * 7 + i * 11) % 13;
            if (hash < 2) r(hash === 0 ? '#574935' : '#3d3427', x + c, y, 2, 2);
          }
        }
        x += bw + 2;
      }

      // Low horizon smog streaks blending skyline into the street
      for (let i = 0; i < 64; i++) {
        const sx = (i * 67) % w;
        const sy = horizonY - 22 + (i * 11) % 26;
        r(i % 2 === 0 ? '#36342c' : '#292923', sx, sy, 8 + (i % 14), 1);
      }
    });
  }

  generateMidgroundTexture() {
    this.paint(ASSET_KEYS.IMAGES.BG_MID, 1280, 720, 5, (r, w, h) => {
      for (let side = 0; side < 2; side++) {
        const block: DrawRect = (color, x, y, width, height) => r(color, side ? w - x - width : x, y, width, height);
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

  paintObject(key: string, size: { width: number; height: number }, draw: DrawTexture) {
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
    // 1. Original abandoned car (preserved as-is)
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

    // 2. Abandoned weathered Police Cruiser (charcoal + dusty ivory roof, cracked blue/red lightbar)
    this.paintObject('wrecked_car_police', OBJECT_SIZES.CAR, (r, w, h) => {
      r('#141312', 10, h - 20, 15, 20);
      r('#141312', w - 25, h - 20, 15, 20);
      // Cracked roof lightbar (weathered muted red & dusty steel-blue)
      r('#171614', 32, 4, w - 64, 7);
      r('#8a3c38', 34, 5, 11, 5);
      r('#b55c54', 35, 5, 5, 2);
      r('#4c4a43', 45, 5, w - 90, 5);
      r('#3f5f73', w - 45, 5, 11, 5);
      r('#698ea3', w - 43, 5, 5, 2);
      // Cabin (dusty weathered white/bone roof)
      for (let y = 11; y < 39; y++) {
        const inset = Math.max(9, 27 - Math.floor((y - 11) * 0.62));
        r('#7a7669', inset, y, w - inset * 2, 1);
        if (y > 16) r('#161b1c', inset + 4, y, w - (inset + 4) * 2, 1);
      }
      r('#9c9684', 26, 11, w - 52, 2);
      // Charcoal-black police trunk & dusty white side stripe
      r('#2c2d2b', 9, 38, w - 18, 9);
      r('#212220', 3, 47, w - 6, 22);
      r('#827d6e', 5, 45, w - 10, 3); // weathered cruiser stripe
      r('#54524a', 3, 66, w - 6, 5);
      r('#171614', 1, 71, w - 2, 5);
      // Rear tail lights & license plate
      r('#8f3e37', 8, 50, 16, 6);
      r('#8f3e37', w - 24, 50, 16, 6);
      r('#30322f', 28, 52, w - 56, 12);
      r('#a8a08a', 40, 58, 16, 4);
      // Grime & window crack
      for (let i = 0; i < 10; i++) {
        r('#38322a', 7 + i * 9 % (w - 14), 41 + i * 11 % 26, 4, 2);
        r('#636d6e', 39 + Math.floor(i / 2), 19 + i, 1, 1);
      }
    });

    // 3. Weathered Urban Taxi (dusty ochre-yellow, checkered band, roof sign)
    this.paintObject('wrecked_car_taxi', OBJECT_SIZES.CAR, (r, w, h) => {
      r('#171614', 10, h - 20, 15, 20);
      r('#171614', w - 25, h - 20, 15, 20);
      // Cracked TAXI roof sign
      r('#1b1813', 38, 5, w - 76, 6);
      r('#a88c4f', 40, 6, w - 80, 4);
      r('#2e261a', 43, 7, w - 86, 2);
      // Cabin
      for (let y = 11; y < 39; y++) {
        const inset = Math.max(9, 27 - Math.floor((y - 11) * 0.62));
        r('#7d6738', inset, y, w - inset * 2, 1);
        if (y > 16) r('#191d1c', inset + 4, y, w - (inset + 4) * 2, 1);
      }
      r('#9e854d', 26, 11, w - 52, 2);
      // Dusty ochre body
      r('#8a713e', 9, 38, w - 18, 9);
      r('#6e5a31', 3, 47, w - 6, 22);
      // Faded checkered taxi band
      for (let cx = 6; cx < w - 10; cx += 6) {
        r('#211e18', cx, 47, 3, 2);
        r('#9c8a5c', cx + 3, 47, 3, 2);
        r('#9c8a5c', cx, 49, 3, 2);
        r('#211e18', cx + 3, 49, 3, 2);
      }
      r('#54472c', 3, 66, w - 6, 5);
      r('#1c1a16', 1, 71, w - 2, 5);
      r('#964b3d', 8, 52, 15, 5);
      r('#964b3d', w - 23, 52, 15, 5);
      r('#383124', 28, 54, w - 56, 10);
      r('#b0a17d', 40, 58, 16, 4);
      for (let i = 0; i < 10; i++) {
        r('#3d3221', 6 + i * 8 % (w - 14), 40 + i * 11 % 26, 4, 2);
      }
    });

    // 4. Rusted Cargo Van (boxy silhouette, twin rear doors, roof rack)
    this.paintObject('wrecked_car_van', OBJECT_SIZES.CAR, (r, w, h) => {
      r('#151412', 9, h - 19, 16, 19);
      r('#151412', w - 25, h - 19, 16, 19);
      // Roof rack bars
      r('#262420', 14, 3, w - 28, 2);
      r('#262420', 18, 5, 3, 3);
      r('#262420', w - 21, 5, 3, 3);
      // Boxy van upper body
      r('#1c1b18', 7, 7, w - 14, 65);
      r('#4c5452', 9, 8, w - 18, 62);
      r('#67706c', 11, 8, w - 22, 3);
      // Twin dirty rear windows
      r('#181d1e', 13, 14, Math.floor(w / 2) - 16, 19);
      r('#181d1e', Math.floor(w / 2) + 3, 14, Math.floor(w / 2) - 16, 19);
      r('#3d4748', 15, 16, 6, 3);
      // Center vertical door seam + handles
      r('#1e211f', Math.floor(w / 2) - 1, 10, 2, 58);
      r('#242420', Math.floor(w / 2) - 5, 42, 3, 4);
      r('#242420', Math.floor(w / 2) + 2, 42, 3, 4);
      // Lower body trim, bumper & vertical tail lights
      r('#383e3c', 8, 37, w - 16, 31);
      r('#8a4338', 10, 44, 6, 14);
      r('#8a4338', w - 16, 44, 6, 14);
      r('#211f1b', 3, 67, w - 6, 6);
      r('#9c927a', Math.floor(w / 2) - 8, 55, 16, 4);
      // Rust patches
      for (let i = 0; i < 9; i++) {
        r('#5c3829', 11 + i * 9 % (w - 22), 38 + i * 7 % 26, 5, 2);
      }
    });

    // 5. Abandoned City Bus (tall transit silhouette, wide cracked rear glass, transit stripes)
    this.paintObject('wrecked_car_bus', OBJECT_SIZES.CAR, (r, w, h) => {
      // Heavy dual rear tires
      r('#121110', 6, h - 18, 19, 18);
      r('#121110', w - 25, h - 18, 19, 18);
      // Tall full-height bus body
      r('#191815', 3, 1, w - 6, 71);
      // Faded dusty cream upper half
      r('#7a7461', 5, 3, w - 10, 34);
      r('#948d77', 7, 3, w - 14, 3);
      // Route / destination plate at top
      r('#1e1d19', 26, 6, w - 52, 6);
      r('#a8874e', 30, 8, w - 60, 2);
      // Wide cracked rear passenger window (dark interior with seat silhouettes)
      r('#151a1b', 9, 14, w - 18, 21);
      r('#262c2b', 14, 24, 10, 9);
      r('#262c2b', w - 24, 24, 10, 9);
      r('#545e5c', 22, 16, 1, 8);
      r('#545e5c', 23, 21, 5, 1);
      // Lower faded transit slate-blue & ochre stripe
      r('#3d4d52', 5, 37, w - 10, 32);
      r('#8c7142', 5, 37, w - 10, 4);
      r('#2c373b', 5, 58, w - 10, 10);
      // Rear engine vent grille
      r('#1e2120', 22, 46, w - 44, 14);
      for (let gy = 48; gy < 59; gy += 3) {
        r('#3a3d3a', 24, gy, w - 48, 1);
      }
      // Dual rear tail lights & amber blinkers
      r('#913f36', 8, 46, 9, 6);
      r('#913f36', w - 17, 46, 9, 6);
      r('#9e7c42', 8, 53, 9, 4);
      r('#9e7c42', w - 17, 53, 9, 4);
      // Heavy iron bumper
      r('#22201c', 1, 68, w - 2, 6);
      r('#47433b', 3, 69, w - 6, 2);
      // Grime streaks
      for (let i = 0; i < 8; i++) {
        r('#2e2a22', 9 + i * 11 % (w - 18), 41 + i * 7 % 24, 5, 2);
      }
    });
  }

  generateBarrierTexture() {
    this.paintObject(ASSET_KEYS.IMAGES.OBS_JUMP, OBJECT_SIZES.BARRIER, (r, w, h) => {
      const legW = 6;
      const leftLegX = 8;
      const rightLegX = w - 8 - legW;

      // Weathered steel legs & weighted feet (open transparent gap in the center)
      for (const lx of [leftLegX, rightLegX]) {
        r('#17140f', lx - 1, 17, legW + 2, h - 17);
        r('#3c3832', lx, 17, legW, h - 19);
        r('#5b554b', lx, 17, 2, h - 20);
        r('#282520', lx + legW - 2, 17, 2, h - 20);
        // Weighted foot plate
        r('#17140f', lx - 3, h - 4, legW + 6, 4);
        r('#2e2b26', lx - 2, h - 3, legW + 4, 2);
        r('#524d44', lx - 2, h - 3, legW + 4, 1);
      }

      // Dim weathered reflectors mounted above each leg (matches streetlamp tone)
      for (const lx of [leftLegX, rightLegX]) {
        r('#17140f', lx, 1, legW, 4);
        r('#8f744c', lx + 1, 2, legW - 2, 2);
        r('#b59a6e', lx + 2, 2, legW - 4, 1);
      }

      // Main hazard board frame
      r('#17140f', 1, 4, w - 2, 14);
      // Top weathered metal bevel
      r('#5e5546', 2, 5, w - 4, 2);
      r('#786d5a', 2, 5, w - 4, 1);

      // Dusty weathered ochre hazard rail with subtle top/bottom shading
      r('#96805e', 2, 7, w - 4, 9);
      r('#ab9572', 2, 7, w - 4, 1);
      r('#705e44', 2, 15, w - 4, 1);

      // Clean diagonal warm-charcoal hazard stripes, clipped to the rail
      const minX = 2;
      const maxX = w - 2;
      for (let startX = -6; startX < w; startX += 14) {
        for (let row = 0; row < 9; row++) {
          const sx = Math.max(minX, startX + row);
          const ex = Math.min(maxX, startX + row + 6);
          if (ex > sx) r('#352e25', sx, 7 + row, ex - sx, 1);
        }
      }

      // Bottom steel lip & bolts aligning with the legs
      r('#332e27', 2, 16, w - 4, 1);
      for (const lx of [leftLegX, rightLegX]) {
        r('#17140f', lx + 2, 5, 2, 2);
        r('#8a8173', lx + 2, 5, 1, 1);
      }
    });
  }

  generateFoodStandTexture() {
    this.paintObject(ASSET_KEYS.IMAGES.OBS_DUCK, OBJECT_SIZES.STAND, (r, w, h) => {
      const postW = 6;
      const leftX = 4;
      const rightX = w - 4 - postW;

      // Weathered rusting steel support posts & bolted foot plates (clean open gap to duck under)
      for (const px of [leftX, rightX]) {
        r('#171410', px - 1, 34, postW + 2, h - 34);
        r('#38332c', px, 34, postW, h - 36);
        r('#595146', px, 34, 2, h - 37);
        r('#25211c', px + postW - 2, 34, 2, h - 37);
        // Rust streaks on posts
        r('#59382a', px + 1, 46, 3, 5);
        r('#4a2f24', px + 2, 62, 2, 6);
        // Bolted foot plate on asphalt
        r('#171410', px - 3, h - 4, postW + 6, 4);
        r('#2e2a24', px - 2, h - 3, postW + 4, 2);
        r('#524b41', px - 2, h - 3, postW + 4, 1);
      }

      // Diagonal corner iron knee-braces supporting the awning
      for (let i = 0; i < 7; i++) {
        r('#171410', leftX + postW + i, 44 - i, 3, 3);
        r('#4a4339', leftX + postW + i, 44 - i, 2, 2);
        r('#171410', rightX - 3 - i, 44 - i, 3, 3);
        r('#4a4339', rightX - 2 - i, 44 - i, 2, 2);
      }

      // Upper weathered metal roof beam & faded wooden signboard
      r('#171410', 1, 4, w - 2, 12);
      r('#2e261f', 2, 5, w - 4, 10);
      r('#4a3f34', 2, 5, w - 4, 2);
      // Faded signboard plaque in center of top header
      r('#1a1612', 16, 7, w - 32, 6);
      r('#3d342a', 17, 8, w - 34, 4);
      // Worn scratched lettering marks on the board
      for (let lx = 22; lx < w - 24; lx += 7) {
        r('#8f7e63', lx, 9, 4, 2);
      }

      // Tattered weathered striped street-stall awning
      r('#171410', 0, 15, w, 24);
      for (let sx = 2; sx < w - 2; sx += 10) {
        const sw = Math.min(10, w - 2 - sx);
        const stripeA = Math.floor((sx - 2) / 10) % 2 === 0;
        const base = stripeA ? '#69473c' : '#453b34';
        const hi = stripeA ? '#80594b' : '#574b42';
        const sh = stripeA ? '#4a322a' : '#302924';
        r(base, sx, 16, sw, 20);
        r(hi, sx, 16, 2, 19);
        r(sh, sx + sw - 2, 16, 2, 19);
        // Subtle water/grime stain near top fold
        r('#2b231d', sx, 16, sw, 2);
      }

      // Scalloped / frayed hanging valance hem along bottom of awning (with a couple weathered tears)
      for (let vx = 2; vx < w - 2; vx += 6) {
        if (vx === 20 || vx === w - 26) continue; // frayed missing notch
        const vw = Math.min(5, w - 2 - vx);
        r('#171410', vx, 36, vw, 4);
        r('#594438', vx + 1, 36, Math.max(1, vw - 2), 2);
      }

      // Lower steel clearance bar + weathered ochre warning edge
      r('#171410', 2, 34, w - 4, 3);
      r('#96805e', 3, 35, w - 6, 1);

      // Two dim warm-amber bare bulbs hanging just under the awning (matches city streetlamps)
      for (const bx of [22, w - 24]) {
        r('#171410', bx + 1, 37, 1, 3);
        r('#171410', bx, 39, 3, 3);
        r('#b08f56', bx + 1, 40, 1, 2);
      }

      // Subtle weathered downward chevron indicators on the awning (clear "duck under" read)
      const cx = Math.floor(w / 2);
      for (const ox of [-10, 10]) {
        for (let i = 0; i < 5; i++) {
          r('#1a1612', cx + ox - (4 - i) - 1, 22 + i, (4 - i) * 2 + 3, 2);
          r('#b8a484', cx + ox - (4 - i), 22 + i, (4 - i) * 2 + 1, 1);
        }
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

  generateScrapTextures() {
    type Painter = (color: string, x: number, y: number, w: number, h: number) => void;

    // Helper: draw a crisp weathered rubber tire matching Valla/Puesto pixel density
    const drawTire = (r: Painter, cx: number, cy: number, rx: number, ry: number) => {
      for (let dy = -ry; dy <= ry; dy++) {
        const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
        r('#141210', cx - span - 1, cy + dy, span * 2 + 2, 1);
        r('#211f1c', cx - span, cy + dy, span * 2, 1);
        if (dy < 0) r('#33302b', cx - Math.max(1, span - 2), cy + dy, Math.max(2, (span - 2) * 2), 1);
      }
      // Steel wheel rim & hollow dark hub
      const irx = Math.max(3, Math.round(rx * 0.48));
      const iry = Math.max(3, Math.round(ry * 0.48));
      for (let dy = -iry; dy <= iry; dy++) {
        const span = Math.round(irx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (iry * iry))));
        r('#4d4941', cx - span, cy + dy, span * 2, 1);
        if (dy === -iry + 1) r('#6e685d', cx - Math.max(1, span - 1), cy + dy, Math.max(1, (span - 1) * 2), 1);
        if (Math.abs(dy) <= Math.max(1, iry - 2)) {
          const hSpan = Math.max(1, span - 2);
          r('#141210', cx - hSpan, cy + dy, hSpan * 2, 1);
        }
      }
    };

    // Helper: draw a battered corrugated steel plate with subtle rust streaks
    const drawMetalPlate = (r: Painter, x: number, y: number, w: number, h: number) => {
      r('#171410', x - 1, y - 1, w + 2, h + 2);
      r('#3d3a34', x, y, w, h);
      r('#5e594f', x, y, w, 2);
      for (let rx = x + 3; rx < x + w - 2; rx += 5) {
        r('#2c2924', rx, y + 2, 2, h - 3);
        r('#524e45', rx + 2, y + 2, 1, h - 3);
      }
      // Subtle muted rust patches (matches Puesto rust tone)
      r('#59382a', x + 3, y + Math.floor(h * 0.45), Math.min(9, w - 6), 4);
      r('#4a2f24', x + Math.max(2, w - 11), y + Math.floor(h * 0.25), 7, 3);
    };

    // Helper: draw a crushed weathered oil drum
    const drawDrum = (r: Painter, x: number, y: number, w: number, h: number) => {
      r('#171410', x - 1, y - 1, w + 2, h + 2);
      r('#333633', x, y, w, h);
      r('#4c504b', x + 2, y + 1, 5, h - 2);
      r('#222421', x + w - 5, y + 1, 4, h - 2);
      // Horizontal drum ribs
      r('#171410', x, y + Math.floor(h * 0.33), w, 2);
      r('#5b5e57', x, y + Math.floor(h * 0.33) - 1, w, 1);
      r('#171410', x, y + Math.floor(h * 0.66), w, 2);
      r('#5b5e57', x, y + Math.floor(h * 0.66) - 1, w, 1);
      // Muted rust stain
      r('#59382a', x + 4, y + Math.floor(h * 0.42), Math.min(8, w - 8), 5);
    };

    // 1. Indestructible Scrap Pile A (Left): tall stacked tires on outer edge, crushed drum, tilted metal & concrete rubble spanning full width
    this.paintObject('scrap_metal_left', OBJECT_SIZES.CAR, (r, w, h) => {
      // Bent rebar rods jutting out
      r('#171410', 16, 4, 3, 26);
      r('#4d4840', 17, 5, 1, 24);
      r('#171410', 68, 14, 3, 24);
      r('#59382a', 69, 15, 1, 22);

      // Asymmetric corrugated metal plates extending all the way to the inner right edge (x = w)
      drawMetalPlate(r, 2, 14, 42, 54);
      drawMetalPlate(r, 40, 26, 38, 44);
      drawMetalPlate(r, 72, 32, w - 72, 38); // bridges seamlessly into adjacent lane

      // Crushed oil drum wedged in center
      drawDrum(r, 46, 30, 24, 40);

      // Continuous cracked concrete & rubble base across 0..w (no edge cutoff)
      r('#171410', 0, h - 16, w, 16);
      r('#2e2b26', 0, h - 15, w, 14);
      r('#4a453c', 0, h - 15, w, 2);
      r('#3a3630', 4, h - 11, w - 4, 6);

      // Stacked tires on left + leaning tire on inner right edge overlapping the seam
      drawTire(r, 20, h - 22, 15, 15);
      drawTire(r, 24, h - 46, 13, 12);
      drawTire(r, w - 12, h - 19, 13, 13);

      // Weathered hazard plate scrap
      r('#171410', 38, h - 25, 20, 10);
      r('#8f7a5a', 39, h - 24, 18, 8);
      r('#352e25', 41, h - 24, 5, 8);
      r('#352e25', 50, h - 24, 5, 8);
    });

    // 2. Indestructible Scrap Pile B (Right): distinct asymmetric layout (no mirror!) —
    //    smashed car hood/bumper, low concrete slab, staggered drums & tires bridging 0..w
    this.paintObject('scrap_metal_right', OBJECT_SIZES.CAR, (r, w, h) => {
      // Bent pipe & broken road-sign post
      r('#171410', 30, 8, 3, 28);
      r('#5b554b', 31, 9, 1, 26);
      r('#171410', 80, 10, 3, 26);
      r('#4d4840', 81, 11, 1, 24);

      // Distinct staggered metal plates extending cleanly from x = 0 to w
      drawMetalPlate(r, 0, 30, 32, 40); // bridges seamlessly from center planks
      drawMetalPlate(r, 24, 18, 44, 50);
      drawMetalPlate(r, 62, 10, w - 64, 58);

      // Battered olive-grey salvaged car door / hood panel wedged on left-center
      r('#171410', 14, 34, 34, 28);
      r('#3a4240', 15, 35, 32, 26);
      r('#525c59', 15, 35, 32, 3);
      r('#1a1f1f', 19, 39, 20, 10); // broken car window frame
      r('#59382a', 24, 52, 12, 4);  // rust streak

      // Crushed oil drum on far right
      drawDrum(r, w - 26, 26, 22, 44);

      // Continuous rubble & concrete base across 0..w
      r('#171410', 0, h - 16, w, 16);
      r('#2e2b26', 0, h - 15, w, 14);
      r('#4a453c', 0, h - 15, w, 2);
      r('#3a3630', 0, h - 11, w - 4, 6);

      // Asymmetric tire placement (low inner tire + mid-right tire, NOT mirrored!)
      drawTire(r, 14, h - 18, 13, 13);
      drawTire(r, 56, h - 22, 15, 15);
      drawTire(r, 68, h - 44, 12, 11);
    });

    // 3 & 4. Breakable Wooden Plank Barricades (intact & damaged) — clean wood, no stray square icon
    for (const [key, damaged] of [['scrap_boards', false], ['scrap_boards_damaged', true]] as const) {
      this.paintObject(key, OBJECT_SIZES.CAR, (r, w, h) => {
        // Low matching rubble base connecting seamlessly to the left & right scrap heaps
        r('#171410', 0, h - 14, w, 14);
        r('#2e2b26', 0, h - 13, w, 12);
        r('#4a453c', 0, h - 13, w, 2);

        // Two weathered vertical timber posts
        for (const px of [16, w - 24]) {
          r('#171410', px - 1, 10, 10, h - 20);
          r('#4d3828', px, 11, 8, h - 22);
          r('#664c36', px, 11, 3, h - 22);
          r('#36271c', px + 6, 11, 2, h - 22);
        }

        // Helper: draw a crisp weathered horizontal wooden plank with grain, outline & nails
        const drawPlank = (py: number, ph: number, x0 = 0, x1 = w) => {
          r('#171410', x0, py - 1, x1 - x0, ph + 2);
          r('#75573e', x0, py, x1 - x0, ph);
          r('#917052', x0, py, x1 - x0, 2);
          r('#543d2b', x0, py + ph - 2, x1 - x0, 2);
          r('#614732', x0 + 8, py + 4, 24, 1);
          r('#87684b', x0 + 42, py + 3, 28, 1);
          r('#59412e', x0 + 20, py + ph - 4, 34, 1);
          for (const nx of [19, w - 21]) {
            r('#171410', nx - 1, py + 3, 3, 3);
            r('#8a8579', nx, py + 4, 1, 1);
            r('#171410', nx - 1, py + ph - 5, 3, 3);
            r('#8a8579', nx, py + ph - 4, 1, 1);
          }
        };

        // 3 horizontal planks spanning cleanly edge-to-edge into adjacent scrap piles
        drawPlank(18, 12);
        drawPlank(40, 12);
        drawPlank(60, 11);

        // One bold diagonal cross-brace plank nailed across the front
        const braceStartX = 12;
        const braceEndX = w - 18;
        const braceStartY = 16;
        const braceEndY = 64;
        const steps = braceEndX - braceStartX;
        for (let i = 0; i <= steps; i++) {
          const bx = braceStartX + i;
          const by = Math.round(braceStartY + (braceEndY - braceStartY) * (i / steps));
          r('#171410', bx, by - 1, 2, 11);
          r('#7d5e43', bx, by, 2, 9);
          r('#997858', bx, by, 2, 2);
          r('#59412e', bx, by + 7, 2, 2);
        }
        // Nails anchoring the diagonal brace
        for (const [nx, ny] of [[18, 22], [Math.floor(w / 2), 42], [w - 22, 62]]) {
          r('#171410', nx - 1, ny - 1, 3, 3);
          r('#8f8a7d', nx, ny, 1, 1);
        }

        // Damaged state: dark splintered cracks & bullet holes after taking a shot
        if (damaged) {
          for (const [hx, hy] of [[32, 23], [56, 45], [44, 38], [64, 21]]) {
            r('#14110e', hx - 2, hy - 2, 5, 5);
            r('#a86952', hx - 3, hy - 1, 2, 1);
            r('#a86952', hx + 2, hy + 1, 3, 1);
          }
          for (let i = 0; i < 10; i++) {
            r('#14110e', 48 + (i % 2), 40 + i, 2, 1);
          }
        }
      });
    }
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
