import Phaser from 'phaser';
import { FONT, MENU_TONES } from '@ui/common/UiKit';
import { settings } from '@config/Settings';
import type { MusicTheme, TrackMeta } from '@systems/audio/SoundtrackEngine';

const BOX_W = 296;
const BOX_H = 62;
const COVER_SIZE = 42;
const HOLD_MS = 3800;
const TRACK_CYCLE_MS = 95000;

const THEME_LABELS: Record<MusicTheme, string> = {
  menu: 'CINTA DEL REFUGIO',
  run: 'CARRETERA DESIERTA',
  underground: 'BAJO EL HORMIGÓN',
  boss: 'FRECUENCIA CRÍTICA'
};

type CoverSpec = { rows: string[]; palette: Record<string, number> };

/**
 * Unique 14x14 pixel-art album cover for every track in the soundtrack.
 */
const TRACK_COVERS: Record<string, CoverSpec> = {
  // --- MENÚ ---
  // LUZ DE SODIO: warm sodium lamp hanging in dark concrete room
  'menu-sodium': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kdddddkkdddddk',
      'kdddddkkdddddk',
      'kddddllllldddk',
      'kddddlHHlddddk',
      'kdddaaaaaadddk',
      'kddaaaaaaaaddk',
      'kdaaaaaaaaaadk',
      'kdaaaaaaaaaadk',
      'kssssssssssssk',
      'kssddddddddssk',
      'kssddddddddssk',
      'kssssssssssssk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x0b0a09, d: 0x1c1815, s: 0x3b332a, a: 0x8f6b3d, l: 0xd6ab68, H: 0xfff0d7 }
  },
  // CINTA #04 (ESTÁTICA): retro cassette tape with twin reels & static label
  'menu-tape04': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kddddddddddddk',
      'kdssssssssssdk',
      'kdsllllllllsdk',
      'kdslHllllHlsdk',
      'kdssssssssssdk',
      'kdsdkkddkkdsdk',
      'kdsdkHddHkdsdk',
      'kdsdkkddkkdsdk',
      'kdssssssssssdk',
      'kdsddkkkkddsdk',
      'kdssddddddssdk',
      'kddddddddddddk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x0b0a09, d: 0x1e1b18, s: 0x4a4238, l: 0xc29e65, H: 0xfff0d7 }
  },
  // RECUERDO DEL ASFALTO: pale moon over silhouette skyline & fading highway
  'menu-asphalt-memory': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kddddddddHHddk',
      'kdddddddlHHldk',
      'kddddddddllldk',
      'kssdddddssdddk',
      'kssddsssdsddsk',
      'kssddsssdsddsk',
      'kssssssssssssk',
      'kdddddaadddddk',
      'kddddddddddddk',
      'kddddlaalddddk',
      'kddddddddddddk',
      'kdddlllllldddk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x09090b, d: 0x16171d, s: 0x2b2d36, a: 0x8a7554, l: 0xd6ab68, H: 0xf2e8d5 }
  },

  // --- CARRETERA ---
  // KILÓMETRO VACÍO: night asphalt highway with amber perspective dashes
  'run-empty-km': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kssssssssssssk',
      'kssddssssddssk',
      'ksddddddddddsk',
      'kddddddddddddk',
      'kdddaaaaaadddk',
      'kddddddddddddk',
      'kdddddlllddddk',
      'kddddddddddddk',
      'kddddllllldddk',
      'kddddddddddddk',
      'kdddlllllllddk',
      'kddddddddddddk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x090808, d: 0x161412, s: 0x2f2a24, a: 0x7a6548, l: 0xd6ab68 }
  },
  // NIEBLA EN EL PARABRISAS: misty blue-gray fog with twin hazy headlights
  'run-windshield-fog': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kddddddddddddk',
      'kddffffffffddk',
      'kdffggggggffdk',
      'kdfggggggggfdk',
      'kdffgllllgffdk',
      'kddgllHHllgddk',
      'kddgllllllgddk',
      'kddffggggffddk',
      'kdsddddddddsdk',
      'kssddddddddssk',
      'kssssssssssssk',
      'kddddddddddddk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x090b0c, d: 0x1a2024, s: 0x30383d, f: 0x49565c, g: 0x6c7c82, l: 0xc9b487, H: 0xfff3d6 }
  },
  // ECO DE LA RUTA: dark LNX silhouette with glowing eyes & radial echo waves
  'run-route-echo': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kdddaaaaaadddk',
      'kdaaddddddaadk',
      'kdaddkkkkddadk',
      'kdadkkkkkkdadk',
      'kdadkHkkHkdadk',
      'kdadkkkkkkdadk',
      'kdaddkkkkddadk',
      'kdddkkkkkkdddk',
      'kddkkkkkkkkddk',
      'kdkkdkkkkdkkdk',
      'kdkddkkkkddkdk',
      'kddddddddddddk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x090808, d: 0x1c1714, a: 0x7d5d38, H: 0xf0a64d }
  },

  // --- TÚNEL ---
  // GOTEO EN LA CISTERNA: falling drop rippling into dark cyan cistern water
  'ug-cistern': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kssssssssssssk',
      'ksddddddddddsk',
      'kddddddgdddddk',
      'kdddddgggddddk',
      'kddddddgdddddk',
      'kddddddddddddk',
      'kdddddcgcddddk',
      'kddccggggccddk',
      'kdcggggggggcdk',
      'kddccccccccddk',
      'kddcggggggcddk',
      'kddddddddddddk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x080a0a, d: 0x121918, s: 0x273330, c: 0x456b63, g: 0x7ec4b3 }
  },
  // BAJO EL HORMIGÓN: concrete tunnel arch with steel ladder to surface light
  'ug-concrete': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kssssllllssssk',
      'kssddllllldssk',
      'ksdddlkkldddsk',
      'ksdddlkkldddsk',
      'ksdddlllldddsk',
      'ksdddlkkldddsk',
      'ksdddlllldddsk',
      'ksdddlkkldddsk',
      'ksdddlllldddsk',
      'kssdddkkdddssk',
      'kssssddddssssk',
      'kssssssssssssk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x0a0b0b, d: 0x1a201f, s: 0x3b4442, l: 0x99aba3 }
  },

  // --- JEFE HOMÚNCULO ---
  // CARNE Y MEMORIA: pulsing crimson Homunculus eye embedded in flesh
  'boss-flesh-memory': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kddddddddddddk',
      'kdrrrrrrrrrrdk',
      'kdrpppppppprdk',
      'kdrpkkkkkkprdk',
      'kdrpkHHHHkprdk',
      'kdrpkHaaHkprdk',
      'kdrpkkkkkkprdk',
      'kdrpppppppprdk',
      'kdrrrrrrrrrrdk',
      'kddrrddddrrddk',
      'kddrddddddrddk',
      'kddddddddddddk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x0c0606, d: 0x240d0e, r: 0x7a2121, p: 0xb83830, a: 0xd96b3b, H: 0xfff0d7 }
  },
  // EL SEGUNDO LATIDO: crimson heartbeat / ECG pulse spike on black
  'boss-second-beat': {
    rows: [
      'kkkkkkkkkkkkkk',
      'kddddddddddddk',
      'kddddddpdddddk',
      'kddddddpdddddk',
      'kdddddppdddddk',
      'kdddddppdddddk',
      'kddrpdpprddpdk',
      'krrppdpppprppk',
      'kddddrppdddddk',
      'kddddddpdddddk',
      'kddddddpdddddk',
      'kddddddpdddddk',
      'kddddddddddddk',
      'kkkkkkkkkkkkkk'
    ],
    palette: { k: 0x0a0506, d: 0x1c0b0d, r: 0x8f2222, p: 0xff5a4a }
  }
};

const THEME_FALLBACK_COVER: Record<MusicTheme, string> = {
  menu: 'menu-sodium',
  run: 'run-empty-km',
  underground: 'ug-cistern',
  boss: 'boss-flesh-memory'
};

export class NowPlayingPlayer {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Graphics;
  private cover: Phaser.GameObjects.Graphics;
  private eq: Phaser.GameObjects.Graphics;
  private timeline: Phaser.GameObjects.Graphics;
  private kickerText: Phaser.GameObjects.Text;
  private titleText: Phaser.GameObjects.Text;
  private permanent: boolean;
  private settingKey: 'showNowPlayingMenu' | 'showNowPlayingGame';
  private anchorX = 0;
  private anchorY = 0;
  private active = false;
  private ageMs = 0;
  private eqPhase = 0;
  private lastTrackId = '';

  constructor(scene: Phaser.Scene, depth = 35, options: { permanent?: boolean; settingKey?: 'showNowPlayingMenu' | 'showNowPlayingGame' } = {}) {
    this.scene = scene;
    this.permanent = Boolean(options.permanent);
    this.settingKey = options.settingKey ?? (this.permanent ? 'showNowPlayingMenu' : 'showNowPlayingGame');
    this.container = scene.add.container(0, 0).setDepth(depth).setAlpha(0).setVisible(false);
    this.bg = scene.add.graphics();
    this.cover = scene.add.graphics();
    this.eq = scene.add.graphics();
    this.timeline = scene.add.graphics();

    this.kickerText = scene.add.text(60, 10, '', {
      fontFamily: FONT,
      fontSize: '10px',
      fontStyle: '900',
      color: MENU_TONES.STR.AMBER
    });
    this.titleText = scene.add.text(60, 25, '', {
      fontFamily: FONT,
      fontSize: '13px',
      fontStyle: '900',
      color: MENU_TONES.STR.IVORY
    });

    this.container.add([this.bg, this.cover, this.eq, this.timeline, this.kickerText, this.titleText]);
    this.drawFrame('menu', 'menu-sodium');
  }

  setAnchor(x: number, y: number, scale = 1) {
    this.anchorX = x;
    this.anchorY = y;
    this.container.setScale(scale);
    if (!this.active) {
      this.container.setPosition(x, y);
    }
  }

  show(meta: TrackMeta | null) {
    if (!meta || !settings.get(this.settingKey)) {
      if (!settings.get(this.settingKey)) this.hideImmediate();
      return;
    }
    if (meta.id === this.lastTrackId && this.active) return;
    this.lastTrackId = meta.id;

    this.drawFrame(meta.theme, meta.id);
    this.kickerText.setText(`♪  ${THEME_LABELS[meta.theme]}`);
    this.titleText.setText(meta.title);

    this.active = true;
    this.ageMs = 0;
    this.container.setVisible(true);
  }

  hideImmediate() {
    this.active = false;
    this.container.setVisible(false).setAlpha(0);
  }

  update(deltaMs: number) {
    if (!this.active) return;
    if (!settings.get(this.settingKey)) {
      this.hideImmediate();
      return;
    }

    this.ageMs += deltaMs;
    this.eqPhase += deltaMs * 0.008;

    const slideInMs = 320;
    const slideOutMs = 420;
    const totalMs = slideInMs + HOLD_MS + slideOutMs;

    if (!this.permanent && this.ageMs >= totalMs) {
      this.hideImmediate();
      return;
    }

    let alpha = 1;
    let offsetX = 0;
    if (this.ageMs < slideInMs) {
      const t = Phaser.Math.Easing.Cubic.Out(this.ageMs / slideInMs);
      alpha = t;
      offsetX = this.permanent ? 0 : (1 - t) * 28;
    } else if (!this.permanent && this.ageMs > slideInMs + HOLD_MS) {
      const t = Phaser.Math.Easing.Cubic.In((this.ageMs - slideInMs - HOLD_MS) / slideOutMs);
      alpha = 1 - t;
      offsetX = t * 24;
    }

    this.container.setPosition(this.anchorX + offsetX, this.anchorY).setAlpha(alpha);
    this.drawEqualizer();
    this.drawTimeline();
  }

  private drawFrame(theme: MusicTheme, trackId: string) {
    const accent = theme === 'boss' ? 0xd94336 : theme === 'underground' ? 0x75b5a6 : MENU_TONES.AMBER;
    this.bg.clear();
    this.bg.fillStyle(0x11100e, 0.92).fillRect(0, 0, BOX_W, BOX_H);
    this.bg.lineStyle(1, 0x423a2f, 0.95).strokeRect(0, 0, BOX_W, BOX_H);
    // Corner ticks
    this.bg.fillStyle(accent, 0.95);
    this.bg.fillRect(0, 0, 8, 2).fillRect(0, 0, 2, 8);
    this.bg.fillRect(BOX_W - 8, BOX_H - 2, 8, 2).fillRect(BOX_W - 2, BOX_H - 8, 2, 8);

    // Unique pixel-art album cover per track ID
    this.cover.clear();
    const spec = TRACK_COVERS[trackId] ?? TRACK_COVERS[THEME_FALLBACK_COVER[theme]];
    const px = 3;
    const left = 8;
    const top = Math.round((BOX_H - COVER_SIZE) / 2);
    for (let r = 0; r < spec.rows.length; r++) {
      const row = spec.rows[r];
      for (let c = 0; c < row.length; c++) {
        const col = spec.palette[row[c]] ?? 0x161412;
        this.cover.fillStyle(col, 1).fillRect(left + c * px, top + r * px, px, px);
      }
    }
    this.cover.lineStyle(1, accent, 0.75).strokeRect(left - 1, top - 1, COVER_SIZE + 2, COVER_SIZE + 2);
  }

  private drawEqualizer() {
    this.eq.clear();
    const baseX = BOX_W - 28;
    const baseY = 24;
    for (let i = 0; i < 4; i++) {
      const h = 3 + Math.round((0.5 + 0.5 * Math.sin(this.eqPhase + i * 1.35)) * 9);
      this.eq.fillStyle(MENU_TONES.AMBER, 0.88).fillRect(baseX + i * 5, baseY - h, 3, h);
    }
  }

  private drawTimeline() {
    this.timeline.clear();
    const barX = 60;
    const barY = 48;
    const barW = BOX_W - 72;
    const progress = (this.ageMs % TRACK_CYCLE_MS) / TRACK_CYCLE_MS;
    const fillW = Math.max(4, Math.round(barW * progress));

    // Track background
    this.timeline.fillStyle(0x28231d, 1).fillRect(barX, barY, barW, 3);
    // Progress fill
    this.timeline.fillStyle(MENU_TONES.AMBER, 0.92).fillRect(barX, barY, fillW, 3);
    // Spotify-style playhead knob
    this.timeline.fillStyle(MENU_TONES.IVORY, 1).fillRect(barX + fillW - 2, barY - 2, 5, 7);
  }

  destroy() {
    this.container.destroy(true);
  }
}
