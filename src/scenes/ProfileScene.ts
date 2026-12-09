import { SCENES, type SceneKey } from '@core/SceneKeys';
import { SaveService } from '@core/SaveService';
import { ENDLESS_CONFIG } from '@config/EndlessConfig';
import { getNightmareBestDistance, isNightmareUnlocked, loadNightmareEndlessStats } from '@config/NightmareConfig';
import Phaser from 'phaser';
import { AudioManager } from '@systems/audio/AudioManager';
import { Achievements } from '@systems/progression/Achievements';
import { Almanac } from '@systems/progression/Almanac';
import {
  BODY_TYPES,
  BOTTOM_COLORS,
  BOTTOM_STYLES,
  COAT_STYLES,
  HAIR_COLORS,
  HAIR_STYLES,
  HEADGEAR_OPTIONS,
  PlayerProfile,
  SHIRT_COLORS,
  SKIN_TONES,
  TOP_STYLES,
  getSurvivorRank,
  sanitizeProfileName
} from '@systems/progression/PlayerProfile';
import './ProfileScene.css';
import { drawStatsSurvivor } from '@ui/art/StatsBodyArt';
import { drawPixelIcon } from '@ui/common/PixelIcons';
import {
  FONT,
  MENU_TONES,
  MenuNavigator,
  bindResize,
  createBackdrop,
  createComicButton,
  drawPanel,
  titleText,
  type ComicButton,
  type MenuItem
} from '@ui/common/UiKit';

type ProfileTab = 'dossier' | 'traits' | 'clothes';

const BEST_DISTANCE_KEY = 'urbanEscape.bestDistance';
const PANEL_W = 860;
const PANEL_H = 610;

const TABS: { id: ProfileTab; label: string }[] = [
  { id: 'dossier', label: 'EXPEDIENTE' },
  { id: 'traits', label: 'RASGOS' },
  { id: 'clothes', label: 'ROPA' }
];

const TAB_ICONS: Record<ProfileTab, string[]> = {
  dossier: [
    '.aaaaaaa...',
    '.a.....aa..',
    '.a.hhh..a..',
    '.a......a..',
    '.a.hhhh.a..',
    '.a.hhhh.a..',
    '.a.hhh..a..',
    '.aaaaaaaa..',
    '...........'
  ],
  traits: [
    '....aaa....',
    '...ahHha...',
    '...aaaaa...',
    '....aaa....',
    '..aaaaaaa..',
    '.aaasssaaa.',
    '.aaasssaaa.',
    '..aa...aa..',
    '...........'
  ],
  clothes: [
    '..aa...aa..',
    '.aaah.haaa.',
    'aaaashsaaaa',
    'aa.asssa.aa',
    '...asssa...',
    '...asssa...',
    '...asssa...',
    '...aaaaa...',
    '...........'
  ]
};

function drawTabIcon(g: Phaser.GameObjects.Graphics, id: ProfileTab, cx: number, cy: number, active: boolean) {
  const grid = TAB_ICONS[id];
  const px = 2;
  const left = Math.round(cx - (grid[0].length * px) / 2);
  const top = Math.round(cy - (grid.length * px) / 2);
  const mainCol = active ? MENU_TONES.AMBER : 0x8f8676;
  const hiCol = active ? 0xf2dfc0 : 0xb8af9e;
  const shadeCol = active ? 0x54432a : 0x2a2621;
  for (let r = 0; r < grid.length; r++) {
    const line = grid[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '.') continue;
      const col = ch === 'a' ? mainCol : ch === 'h' || ch === 'H' ? hiCol : shadeCol;
      g.fillStyle(col, 1).fillRect(left + c * px, top + r * px, px, px);
    }
  }
}

function cycle<T>(list: readonly T[], current: T, dir: number): T {
  const i = list.indexOf(current);
  return list[(((i < 0 ? 0 : i) + dir) % list.length + list.length) % list.length];
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function formatMeters(m: number): string {
  return `${Math.round(m).toLocaleString('es-ES')} m`;
}

export class ProfileScene extends Phaser.Scene {
  declare audio: AudioManager;
  declare nav: MenuNavigator;
  declare returnTo: SceneKey;
  declare backdrop: Phaser.GameObjects.Rectangle;
  declare root: Phaser.GameObjects.Container;
  declare tabContent: Phaser.GameObjects.Container;
  declare survivorGfx: Phaser.GameObjects.Graphics;
  declare callsignText: Phaser.GameObjects.Text;
  declare tabButtons: {
    id: ProfileTab;
    bg: Phaser.GameObjects.Graphics;
    txt: Phaser.GameObjects.Text;
    hit: Phaser.GameObjects.Zone;
    hovered: boolean;
  }[];
  declare activeTab: ProfileTab;
  declare resetLookBtn: ComicButton;
  declare backBtn: ComicButton;
  declare ageMs: number;
  declare chamberCenterX: number;
  declare chamberCenterY: number;
  declare editingName: boolean;
  declare nameEditor: HTMLFormElement | null;
  declare nameValueText: Phaser.GameObjects.Text | null;

  constructor() {
    super(SCENES.PROFILE);
  }

  create(data?: { returnTo?: SceneKey }) {
    this.returnTo = (data && data.returnTo) || SCENES.MENU;
    this.scene.bringToTop();
    this.audio = new AudioManager(this);
    this.activeTab = 'dossier';
    this.ageMs = 0;
    this.editingName = false;
    this.nameEditor = null;
    this.nameValueText = null;

    this.backdrop = createBackdrop(this, 0.78);
    this.root = this.add.container(0, 0);

    const hw = PANEL_W / 2;
    const hh = PANEL_H / 2;

    // Outer dossier frame + industrial amber corner brackets
    const panel = this.add.graphics();
    drawPanel(panel, 0, 0, PANEL_W, PANEL_H);
    const cl = 20;
    panel.fillStyle(MENU_TONES.AMBER, 0.92);
    panel.fillRect(-hw, -hh, cl, 2).fillRect(-hw, -hh, 2, cl);
    panel.fillRect(hw - cl, -hh, cl, 2).fillRect(hw - 2, -hh, 2, cl);
    panel.fillRect(-hw, hh - 2, cl, 2).fillRect(-hw, hh - cl, 2, cl);
    panel.fillRect(hw - cl, hh - 2, cl, 2).fillRect(hw - 2, hh - cl, 2, cl);
    panel.fillStyle(0x3b352c, 0.75).fillRect(-hw + 30, -hh + 122, PANEL_W - 60, 1);

    const title = titleText(this, 0, -hh + 38, 'PERFIL DEL SUJETO', 38);

    // Top tab bar (EXPEDIENTE | RASGOS | ROPA)
    const tabY = -hh + 92;
    const tabW = 210;
    const tabH = 40;
    const tabGap = 14;
    const totalTabsW = TABS.length * tabW + (TABS.length - 1) * tabGap;
    this.tabButtons = [];
    const tabObjs: Phaser.GameObjects.GameObject[] = [];

    TABS.forEach((tab, idx) => {
      const tx = -totalTabsW / 2 + tabW / 2 + idx * (tabW + tabGap);
      const bg = this.add.graphics();
      const txt = this.add.text(tx + 14, tabY, tab.label, {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: '900',
        color: MENU_TONES.STR.MUTED
      }).setOrigin(0.5);
      const hit = this.add.zone(tx, tabY, tabW, tabH).setInteractive({ useHandCursor: true });
      const entry = { id: tab.id, bg, txt, hit, hovered: false };
      hit.on('pointerover', () => {
        entry.hovered = true;
        this.redrawTabs();
      });
      hit.on('pointerout', () => {
        entry.hovered = false;
        this.redrawTabs();
      });
      hit.on('pointerdown', () => {
        if (this.activeTab !== tab.id) {
          this.audio.playUiMove();
          this.switchTab(tab.id);
        }
      });
      this.tabButtons.push(entry);
      tabObjs.push(bg, txt, hit);
    });

    // --- LEFT SPECIMEN CHAMBER (live animated customized survivor + rank progress) ---
    const boxX = -hw + 34;
    const boxY = -hh + 138;
    const boxW = 244;
    const boxH = 368;
    this.chamberCenterX = boxX + boxW / 2;
    this.chamberCenterY = boxY + 186;

    const chamberBg = this.add.graphics();
    // Warm backlit dusty-concrete interrogation backdrop so black hair & dark clothes pop clearly
    chamberBg.fillStyle(0x24201b, 0.98).fillRect(boxX, boxY, boxW, boxH);
    // Subtle overhead lamp spotlight cone behind the survivor (echoes the Menu room lamp)
    for (let i = 0; i < 12; i++) {
      const f = i / 12;
      const bandY = boxY + 46 + f * (boxH - 102);
      const bandH = (boxH - 102) / 12 + 1;
      const hwSpot = boxW * (0.18 + f * 0.28);
      chamberBg.fillStyle(0x473f33, 0.30 - f * 0.14).fillRect(this.chamberCenterX - hwSpot, bandY, hwSpot * 2, bandH);
    }
    chamberBg.fillStyle(0x5c5140, 0.24).fillRect(this.chamberCenterX - 52, boxY + 76, 104, 150);
    // Subtle dark CRT scanlines
    chamberBg.fillStyle(0x14120f, 0.34);
    for (let sy = boxY + 4; sy < boxY + boxH - 4; sy += 6) {
      chamberBg.fillRect(boxX + 3, sy, boxW - 6, 2);
    }
    chamberBg.lineStyle(1, 0x3b352c, 0.95).strokeRect(boxX, boxY, boxW, boxH);
    const bcl = 12;
    chamberBg.fillStyle(MENU_TONES.AMBER, 0.9);
    chamberBg.fillRect(boxX, boxY, bcl, 2).fillRect(boxX, boxY, 2, bcl);
    chamberBg.fillRect(boxX + boxW - bcl, boxY, bcl, 2).fillRect(boxX + boxW - 2, boxY, 2, bcl);
    chamberBg.fillRect(boxX, boxY + boxH - 2, bcl, 2).fillRect(boxX, boxY + boxH - bcl, 2, bcl);
    chamberBg.fillRect(boxX + boxW - bcl, boxY + boxH - 2, bcl, 2).fillRect(boxX + boxW - 2, boxY + boxH - bcl, 2, bcl);

    const bestNormal = Number(SaveService.get(BEST_DISTANCE_KEY, '') || 0);
    const bestNightmare = getNightmareBestDistance();
    const best = Math.max(bestNormal, bestNightmare);
    const rank = getSurvivorRank(best);
    const app = PlayerProfile.getAppearance();

    this.callsignText = this.add.text(this.chamberCenterX, boxY + 20, app.name, {
      fontFamily: FONT,
      fontSize: '16px',
      fontStyle: '900',
      color: MENU_TONES.STR.IVORY
    }).setOrigin(0.5);

    const rankText = this.add.text(this.chamberCenterX, boxY + 40, rank.title, {
      fontFamily: FONT,
      fontSize: '12px',
      fontStyle: '900',
      color: rank.color
    }).setOrigin(0.5);

    this.survivorGfx = this.add.graphics();

    // Rank progress bar at bottom of specimen chamber
    const barW = boxW - 28;
    const barX = boxX + 14;
    const barY = boxY + boxH - 44;
    const frac = rank.nextMeters
      ? Phaser.Math.Clamp((best - rank.minMeters) / Math.max(1, rank.nextMeters - rank.minMeters), 0, 1)
      : 1;
    chamberBg.fillStyle(0x1f1c18, 1).fillRect(barX, barY, barW, 8);
    chamberBg.fillStyle(MENU_TONES.AMBER, 0.92).fillRect(barX, barY, Math.round(barW * frac), 8);
    chamberBg.lineStyle(1, 0x4a4236, 0.9).strokeRect(barX, barY, barW, 8);

    const rankGoal = rank.nextMeters
      ? `${formatMeters(best)} / ${formatMeters(rank.nextMeters)}`
      : `RANGO MÁXIMO · ${formatMeters(best)}`;
    const rankGoalTxt = this.add.text(this.chamberCenterX, barY + 20, rankGoal, {
      fontFamily: FONT,
      fontSize: '11px',
      fontStyle: '700',
      color: MENU_TONES.STR.MUTED
    }).setOrigin(0.5);

    this.tabContent = this.add.container(0, 0);

    // Footer (consistent with SettingsScene: RESTAURAR ASPECTO | VOLVER [ESC] on customization tabs)
    this.resetLookBtn = createComicButton(this, -148, hh - 48, 'RESTAURAR ASPECTO', null, () => {
      this.audio.playUiMove();
      PlayerProfile.resetAppearance();
      this.callsignText.setText(PlayerProfile.getAppearance().name);
      this.switchTab(this.activeTab);
    }, { width: 256, height: 42, fontSize: 14 });
    this.backBtn = createComicButton(this, 148, hh - 48, 'VOLVER [ESC]', null, () => this.close(), {
      width: 256,
      height: 42,
      fontSize: 15
    });
    const hint = this.add.text(0, hh - 16, 'Q / E pestaña  ·  WASD navegar / elegir  ·  clic directo  ·  ESC volver', {
      fontFamily: FONT,
      fontSize: '11px',
      fontStyle: '700',
      color: MENU_TONES.STR.MUTED
    }).setOrigin(0.5);

    this.root.add([
      panel, title, ...tabObjs,
      chamberBg, this.callsignText, rankText, this.survivorGfx, rankGoalTxt,
      this.tabContent, this.resetLookBtn, this.backBtn, hint
    ]);

    const onKeyDown = (event: KeyboardEvent) => {
      if (!this.nav?.enabled) return;
      if (event.code === 'KeyQ' || event.code === 'KeyE') {
        const next = cycle(TABS.map(t => t.id), this.activeTab, event.code === 'KeyE' ? 1 : -1);
        this.audio.playUiMove();
        this.switchTab(next);
      }
    };
    const openNameWithEnter = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat || event.isComposing || !this.nav?.enabled
        || this.activeTab !== 'traits' || this.nav.current() !== this.nameValueText?.parentContainer) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.startNameEdit();
    };
    window.addEventListener('keydown', openNameWithEnter, true);
    this.input.keyboard?.on('keydown', onKeyDown);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', openNameWithEnter, true);
      this.input.keyboard?.off('keydown', onKeyDown);
      this.removeNameEditor();
    });

    this.switchTab('dossier');
    bindResize(this, (w, h) => this.layout(w, h));
  }

  redrawTabs() {
    const hh = PANEL_H / 2;
    const tabY = -hh + 92;
    const tabW = 210;
    const tabH = 40;
    const tabGap = 14;
    const totalTabsW = TABS.length * tabW + (TABS.length - 1) * tabGap;

    this.tabButtons.forEach((btn, idx) => {
      const tx = -totalTabsW / 2 + tabW / 2 + idx * (tabW + tabGap);
      const isActive = btn.id === this.activeTab;
      const isHi = isActive || btn.hovered;
      btn.bg.clear();
      btn.bg.fillStyle(isActive ? 0x292219 : btn.hovered ? 0x1f1b16 : 0x151310, 0.96);
      btn.bg.fillRect(tx - tabW / 2, tabY - tabH / 2, tabW, tabH);
      btn.bg.lineStyle(isActive ? 2 : 1, isActive ? MENU_TONES.AMBER : btn.hovered ? 0x73634b : 0x3b352c, 1);
      btn.bg.strokeRect(tx - tabW / 2, tabY - tabH / 2, tabW, tabH);
      if (isActive) {
        btn.bg.fillStyle(MENU_TONES.AMBER, 1);
        btn.bg.fillRect(tx - tabW / 2 + 2, tabY + tabH / 2 - 3, tabW - 4, 3);
      }
      drawTabIcon(btn.bg, btn.id, tx - tabW / 2 + 30, tabY, isHi);
      btn.txt.setColor(isActive ? MENU_TONES.STR.AMBER : btn.hovered ? MENU_TONES.STR.IVORY : MENU_TONES.STR.MUTED);
    });
  }

  switchTab(tab: ProfileTab) {
    if (this.editingName) this.stopNameEdit();
    this.activeTab = tab;
    this.redrawTabs();
    this.nameValueText = null;
    this.tabContent.removeAll(true);

    const hw = PANEL_W / 2;
    const hh = PANEL_H / 2;
    const rightX = -hw + 298;
    const rightW = PANEL_W - 332;
    const topY = -hh + 138;

    const items: MenuItem[] = [];

    if (tab === 'dossier') {
      const bestNormal = Number(SaveService.get(BEST_DISTANCE_KEY, '') || 0);
      const bestNightmare = getNightmareBestDistance();
      const nightmareUnlocked = isNightmareUnlocked() || bestNightmare > 0;
      const bestCycleNormal = Math.max(1, parseInt(SaveService.get(ENDLESS_CONFIG.storage.BEST_CYCLE_KEY, ''), 10) || 1);
      const bestBossesNormal = Math.max(0, parseInt(SaveService.get(ENDLESS_CONFIG.storage.BEST_BOSSES_KEY, ''), 10) || 0);
      const nmEndless = loadNightmareEndlessStats();
      const bestCycle = Math.max(bestCycleNormal, nmEndless.bestCycle);
      const bestBosses = Math.max(bestBossesNormal, nmEndless.bestBosses);
      const life = Achievements.getLifetimeStats();
      const career = PlayerProfile.getStats();
      const achUnlocked = Achievements.getUnlockedCount();
      const achTotal = Achievements.getTotalCount();
      const almUnlocked = Almanac.getUnlockedCount();
      const almTotal = Almanac.getTotalCount();

      const g = this.add.graphics();
      this.tabContent.add(g);

      // 1. RÉCORDS DE HUIDA (2x3 metric cards — Normal & Pesadilla side by side)
      const sec1 = this.add.text(rightX, topY + 2, 'RÉCORDS DE HUIDA', {
        fontFamily: FONT, fontSize: '12px', fontStyle: '900', color: MENU_TONES.STR.AMBER
      });
      this.tabContent.add(sec1);

      const cards: { label: string; value: string; accent?: string; border?: number }[] = [
        { label: 'RÉCORD NORMAL', value: formatMeters(bestNormal), accent: MENU_TONES.STR.AMBER, border: MENU_TONES.AMBER },
        {
          label: 'RÉCORD PESADILLA',
          value: nightmareUnlocked ? formatMeters(bestNightmare) : 'BLOQUEADO',
          accent: nightmareUnlocked ? '#ff6e5e' : MENU_TONES.STR.MUTED,
          border: nightmareUnlocked ? 0xd94336 : 0x353028
        },
        { label: 'CICLO MÁXIMO', value: `CICLO ${bestCycle} · ${bestBosses} JEFES` },
        { label: 'DISTANCIA TOTAL', value: formatMeters(life.totalDistance) },
        { label: 'TIEMPO SOBREVIVIDO', value: formatDuration(career.totalTimeSeconds) },
        { label: 'PARTIDAS · TÚNELES', value: `${life.runsPlayed}  ·  ${career.tunnelsEscaped}` }
      ];

      const cardGapX = 10;
      const cardGapY = 8;
      const cardW = Math.floor((rightW - cardGapX * 2) / 3);
      const cardH = 54;
      const gridY = topY + 22;

      cards.forEach((c, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const cx = rightX + col * (cardW + cardGapX);
        const cy = gridY + row * (cardH + cardGapY);
        g.fillStyle(0x141210, 0.92).fillRect(cx, cy, cardW, cardH);
        g.lineStyle(1, c.border ?? 0x353028, 0.95).strokeRect(cx, cy, cardW, cardH);
        const lbl = this.add.text(cx + 10, cy + 12, c.label, {
          fontFamily: FONT, fontSize: '10px', fontStyle: '700', color: MENU_TONES.STR.MUTED
        });
        const val = this.add.text(cx + 10, cy + 32, c.value, {
          fontFamily: FONT, fontSize: '14px', fontStyle: '900', color: c.accent ?? MENU_TONES.STR.IVORY
        });
        this.tabContent.add([lbl, val]);
      });

      // 2. COMBATE Y BAJAS
      const combatY = gridY + cardH * 2 + cardGapY + 18;
      const sec2 = this.add.text(
        rightX,
        combatY,
        `COMBATE Y BAJAS  ·  TOTAL: ${career.totalKills}  ·  DISPAROS: ${career.shotsFired}  ·  HOMÚNCULOS: ${career.bossesDefeated}`,
        { fontFamily: FONT, fontSize: '11px', fontStyle: '900', color: MENU_TONES.STR.AMBER }
      );
      this.tabContent.add(sec2);

      const enemies: { id: 'mauler' | 'ember' | 'wing' | 'cocoon'; name: string }[] = [
        { id: 'mauler', name: 'ARRASTRADO' },
        { id: 'ember', name: 'CENIZO' },
        { id: 'wing', name: 'TESTIGO' },
        { id: 'cocoon', name: 'CRISÁLIDA' }
      ];
      const eGap = 8;
      const eW = Math.floor((rightW - eGap * 3) / 4);
      const eH = 74;
      const eY = combatY + 22;

      enemies.forEach((en, idx) => {
        const ex = rightX + idx * (eW + eGap);
        g.fillStyle(0x141210, 0.92).fillRect(ex, eY, eW, eH);
        g.lineStyle(1, 0x353028, 0.95).strokeRect(ex, eY, eW, eH);
        drawPixelIcon(g, en.id, ex + 24, eY + 34, 2);
        const nm = this.add.text(ex + 46, eY + 18, en.name, {
          fontFamily: FONT, fontSize: '10px', fontStyle: '700', color: MENU_TONES.STR.MUTED
        });
        const cnt = this.add.text(ex + 46, eY + 38, `${career.killsByType[en.id]}`, {
          fontFamily: FONT, fontSize: '18px', fontStyle: '900', color: MENU_TONES.STR.IVORY
        });
        this.tabContent.add([nm, cnt]);
      });

      // 3. PROGRESO GLOBAL (Achievements + Almanac bars)
      const progY = eY + eH + 22;
      const sec3 = this.add.text(rightX, progY, 'PROGRESO DEL EXPEDIENTE', {
        fontFamily: FONT, fontSize: '12px', fontStyle: '900', color: MENU_TONES.STR.AMBER
      });
      this.tabContent.add(sec3);

      const bars = [
        { label: 'LOGROS DESBLOQUEADOS', cur: achUnlocked, max: Math.max(1, achTotal), col: MENU_TONES.AMBER },
        { label: 'ALMANAQUE DESCUBIERTO', cur: almUnlocked, max: Math.max(1, almTotal), col: 0x8bae8c }
      ];
      const halfW = Math.floor((rightW - 14) / 2);
      bars.forEach((b, idx) => {
        const bx = rightX + idx * (halfW + 14);
        const by = progY + 22;
        g.fillStyle(0x141210, 0.92).fillRect(bx, by, halfW, 56);
        g.lineStyle(1, 0x353028, 0.95).strokeRect(bx, by, halfW, 56);
        const l1 = this.add.text(bx + 12, by + 12, b.label, {
          fontFamily: FONT, fontSize: '10px', fontStyle: '700', color: MENU_TONES.STR.MUTED
        });
        const l2 = this.add.text(bx + halfW - 12, by + 12, `${b.cur} / ${b.max}`, {
          fontFamily: FONT, fontSize: '11px', fontStyle: '900', color: MENU_TONES.STR.IVORY
        }).setOrigin(1, 0);
        const bw = halfW - 24;
        g.fillStyle(0x211e1a, 1).fillRect(bx + 12, by + 35, bw, 9);
        g.fillStyle(b.col, 0.92).fillRect(bx + 12, by + 35, Math.round(bw * (b.cur / b.max)), 9);
        this.tabContent.add([l1, l2]);
      });
    } else {
      // Visual RASGOS / ROPA customizer with interactive color swatch squares & visual option tiles!
      const centerRightX = rightX + rightW / 2;
      let y = topY + 22;

      const addSwatchRow = <T extends string>(
        label: string,
        swatches: { id: T; label: string; main: number; hi: number }[],
        getId: () => T,
        setId: (id: T) => void
      ) => {
        const rowH = 52;
        const row = this.add.container(centerRightX, y).setSize(rightW, rowH) as Phaser.GameObjects.Container & MenuItem;
        const bg = this.add.graphics();
        const lbl = this.add.text(-rightW / 2 + 16, -8, label, {
          fontFamily: FONT, fontSize: '14px', fontStyle: '800', color: MENU_TONES.STR.MUTED
        }).setOrigin(0, 0.5);
        const curName = this.add.text(-rightW / 2 + 16, 11, '', {
          fontFamily: FONT, fontSize: '11px', fontStyle: '900', color: MENU_TONES.STR.AMBER
        }).setOrigin(0, 0.5);
        row.add([bg, lbl, curName]);

        const swSize = 26;
        const swGap = 8;
        const startX = rightW / 2 - 16 - (swatches.length * swSize + (swatches.length - 1) * swGap);
        let focused = false;

        const redraw = () => {
          const activeId = getId();
          const activeSwatch = swatches.find(s => s.id === activeId);
          curName.setText(activeSwatch?.label ?? '');
          bg.clear();
          bg.fillStyle(focused ? MENU_TONES.FOCUS : MENU_TONES.ROW, focused ? 0.95 : 0.82);
          bg.fillRect(-rightW / 2, -rowH / 2, rightW, rowH);
          bg.lineStyle(2, focused ? MENU_TONES.AMBER : MENU_TONES.INK, 1);
          bg.strokeRect(-rightW / 2, -rowH / 2, rightW, rowH);
          lbl.setColor(focused ? '#FFFFFF' : MENU_TONES.STR.MUTED);

          swatches.forEach((s, idx) => {
            const sx = startX + idx * (swSize + swGap);
            const sy = -swSize / 2;
            const selected = s.id === activeId;
            // Swatch frame + 2-tone pixel bevel
            bg.fillStyle(0x0b0a09, 1).fillRect(sx - 2, sy - 2, swSize + 4, swSize + 4);
            bg.fillStyle(s.main, 1).fillRect(sx, sy, swSize, swSize);
            bg.fillStyle(s.hi, 1).fillRect(sx, sy, swSize, 6);
            bg.fillStyle(s.hi, 0.7).fillRect(sx, sy, 5, swSize);
            if (selected) {
              bg.lineStyle(2, MENU_TONES.AMBER, 1).strokeRect(sx - 3, sy - 3, swSize + 6, swSize + 6);
            }
          });
        };

        swatches.forEach((s, idx) => {
          const sx = startX + idx * (swSize + swGap) + swSize / 2;
          const hit = this.add.zone(sx, 0, swSize + 4, swSize + 8).setInteractive({ useHandCursor: true });
          hit.on('pointerover', () => row.emit('focusrequest'));
          hit.on('pointerdown', () => {
            setId(s.id);
            this.audio.playUiMove();
            redraw();
          });
          row.add(hit);
        });

        row.setInteractive({ useHandCursor: true });
        row.on('pointerover', () => row.emit('focusrequest'));
        row.setFocused = (f) => { focused = f; redraw(); return row; };
        row.adjust = (dir) => {
          const ids = swatches.map(s => s.id);
          setId(cycle(ids, getId(), dir));
          redraw();
        };
        row.activate = () => {
          row.adjust!(1);
          this.audio.playUiMove();
        };
        redraw();
        items.push(row);
        this.tabContent.add(row);
        y += rowH + 8;
      };

      const addChipRow = <T extends string>(
        label: string,
        options: { id: T; label: string }[],
        getId: () => T,
        setId: (id: T) => void,
        colsPerRow = options.length
      ) => {
        const numRows = Math.ceil(options.length / colsPerRow);
        const chipH = 26;
        const chipGapY = 6;
        const rowH = numRows === 1 ? 52 : 30 + numRows * chipH + (numRows - 1) * chipGapY + 8;
        const row = this.add.container(centerRightX, y + (rowH - 52) / 2).setSize(rightW, rowH) as Phaser.GameObjects.Container & MenuItem;
        const bg = this.add.graphics();
        const lblY = numRows === 1 ? 0 : -rowH / 2 + 15;
        const lbl = this.add.text(-rightW / 2 + 16, lblY, label, {
          fontFamily: FONT, fontSize: '14px', fontStyle: '800', color: MENU_TONES.STR.MUTED
        }).setOrigin(0, 0.5);
        row.add([bg, lbl]);

        const chipGapX = 6;
        const areaLeft = numRows === 1 ? -rightW / 2 + 156 : -rightW / 2 + 16;
        const areaW = rightW / 2 - 16 - areaLeft;
        const chipW = Math.floor((areaW - (colsPerRow - 1) * chipGapX) / colsPerRow);
        const chipTexts: Phaser.GameObjects.Text[] = [];
        let focused = false;

        options.forEach((opt, idx) => {
          const c = idx % colsPerRow;
          const rIdx = Math.floor(idx / colsPerRow);
          const cx = areaLeft + c * (chipW + chipGapX) + chipW / 2;
          const cy = numRows === 1 ? 0 : -rowH / 2 + 30 + rIdx * (chipH + chipGapY) + chipH / 2;
          const txt = this.add.text(cx, cy, opt.label, {
            fontFamily: FONT, fontSize: '11px', fontStyle: '900', color: MENU_TONES.STR.MUTED
          }).setOrigin(0.5);
          if (txt.width > chipW - 8) txt.setScale((chipW - 8) / txt.width);
          const hit = this.add.zone(cx, cy, chipW, chipH).setInteractive({ useHandCursor: true });
          hit.on('pointerover', () => row.emit('focusrequest'));
          hit.on('pointerdown', () => {
            setId(opt.id);
            this.audio.playUiMove();
            redraw();
          });
          chipTexts.push(txt);
          row.add([txt, hit]);
        });

        const redraw = () => {
          const activeId = getId();
          bg.clear();
          bg.fillStyle(focused ? MENU_TONES.FOCUS : MENU_TONES.ROW, focused ? 0.95 : 0.82);
          bg.fillRect(-rightW / 2, -rowH / 2, rightW, rowH);
          bg.lineStyle(2, focused ? MENU_TONES.AMBER : MENU_TONES.INK, 1);
          bg.strokeRect(-rightW / 2, -rowH / 2, rightW, rowH);
          lbl.setColor(focused ? '#FFFFFF' : MENU_TONES.STR.MUTED);

          options.forEach((opt, idx) => {
            const c = idx % colsPerRow;
            const rIdx = Math.floor(idx / colsPerRow);
            const cx = areaLeft + c * (chipW + chipGapX);
            const cy = numRows === 1 ? -chipH / 2 : -rowH / 2 + 30 + rIdx * (chipH + chipGapY);
            const selected = opt.id === activeId;
            bg.fillStyle(selected ? 0x33281b : 0x12100e, 0.96).fillRect(cx, cy, chipW, chipH);
            bg.lineStyle(selected ? 2 : 1, selected ? MENU_TONES.AMBER : 0x383229, 1).strokeRect(cx, cy, chipW, chipH);
            chipTexts[idx].setColor(selected ? MENU_TONES.STR.AMBER : MENU_TONES.STR.MUTED);
          });
        };

        row.setInteractive({ useHandCursor: true });
        row.on('pointerover', () => row.emit('focusrequest'));
        row.setFocused = (f) => { focused = f; redraw(); return row; };
        row.adjust = (dir) => {
          const ids = options.map(o => o.id);
          setId(cycle(ids, getId(), dir));
          redraw();
        };
        row.activate = () => {
          row.adjust!(1);
          this.audio.playUiMove();
        };
        redraw();
        items.push(row);
        this.tabContent.add(row);
        y += rowH + 8;
      };

      if (tab === 'traits') {
        // Editable Name row (press J / Enter or click to type custom name)
        const nameRow = this.add.container(centerRightX, y).setSize(rightW, 42) as Phaser.GameObjects.Container & MenuItem;
        const nameBg = this.add.graphics();
        const nameLbl = this.add.text(-rightW / 2 + 16, 0, 'Nombre', {
          fontFamily: FONT, fontSize: '14px', fontStyle: '800', color: MENU_TONES.STR.MUTED
        }).setOrigin(0, 0.5);
        const nameVal = this.add.text(rightW / 2 - 16, 0, PlayerProfile.getAppearance().name, {
          fontFamily: FONT, fontSize: '15px', fontStyle: '900', color: MENU_TONES.STR.AMBER
        }).setOrigin(1, 0.5);
        nameRow.add([nameBg, nameLbl, nameVal]);
        nameRow.setInteractive({ useHandCursor: true });
        this.nameValueText = nameVal;

        let nameFocused = false;
        const drawNameBg = () => {
          nameBg.clear();
          const active = nameFocused || this.editingName;
          nameBg.fillStyle(this.editingName ? 0x2c2216 : active ? MENU_TONES.FOCUS : MENU_TONES.ROW, active ? 0.95 : 0.82);
          nameBg.fillRect(-rightW / 2, -21, rightW, 42);
          nameBg.lineStyle(2, active ? MENU_TONES.AMBER : MENU_TONES.INK, 1);
          nameBg.strokeRect(-rightW / 2, -21, rightW, 42);
          nameLbl.setColor(active ? '#FFFFFF' : MENU_TONES.STR.MUTED);
        };
        nameRow.setFocused = (f) => { nameFocused = f; drawNameBg(); return nameRow; };
        nameRow.activate = () => this.startNameEdit();
        nameRow.on('pointerover', () => nameRow.emit('focusrequest'));
        nameRow.on('pointerup', () => {
          nameRow.emit('focusrequest');
          nameRow.activate();
        });
        drawNameBg();
        items.push(nameRow);
        this.tabContent.add(nameRow);
        y += 50;

        addChipRow(
          'Cuerpo',
          BODY_TYPES,
          () => PlayerProfile.getAppearance().bodyType,
          (id) => PlayerProfile.setAppearance('bodyType', id)
        );
        addSwatchRow(
          'Tono de piel',
          SKIN_TONES.map(t => ({ id: t.id, label: t.label, main: t.a, hi: t.k })),
          () => PlayerProfile.getAppearance().skinTone,
          (id) => PlayerProfile.setAppearance('skinTone', id)
        );
        addChipRow(
          'Peinado',
          HAIR_STYLES,
          () => PlayerProfile.getAppearance().hairStyle,
          (id) => PlayerProfile.setAppearance('hairStyle', id),
          4
        );
        addSwatchRow(
          'Color de cabello',
          HAIR_COLORS.map(h => ({ id: h.id, label: h.label, main: h.m, hi: h.h })),
          () => PlayerProfile.getAppearance().hairColor,
          (id) => PlayerProfile.setAppearance('hairColor', id)
        );
        addChipRow(
          'Accesorio',
          HEADGEAR_OPTIONS,
          () => PlayerProfile.getAppearance().headgear,
          (id) => PlayerProfile.setAppearance('headgear', id)
        );
      } else {
        addChipRow(
          'Prenda superior',
          TOP_STYLES,
          () => PlayerProfile.getAppearance().topStyle,
          (id) => PlayerProfile.setAppearance('topStyle', id)
        );
        addSwatchRow(
          'Color abrigo / chaq.',
          COAT_STYLES.map(c => ({ id: c.id, label: c.label, main: c.m, hi: c.h })),
          () => PlayerProfile.getAppearance().coatStyle,
          (id) => PlayerProfile.setAppearance('coatStyle', id)
        );
        addSwatchRow(
          'Color camiseta',
          SHIRT_COLORS.map(s => ({ id: s.id, label: s.label, main: s.m, hi: s.h })),
          () => PlayerProfile.getAppearance().shirtColor,
          (id) => PlayerProfile.setAppearance('shirtColor', id)
        );
        addChipRow(
          'Prenda inferior',
          BOTTOM_STYLES,
          () => PlayerProfile.getAppearance().bottomStyle,
          (id) => PlayerProfile.setAppearance('bottomStyle', id)
        );
        addSwatchRow(
          'Color inferior',
          BOTTOM_COLORS.map(b => ({ id: b.id, label: b.label, main: b.m, hi: b.h })),
          () => PlayerProfile.getAppearance().bottomColor,
          (id) => PlayerProfile.setAppearance('bottomColor', id)
        );
      }
    }

    const showReset = tab !== 'dossier';
    this.resetLookBtn.setVisible(showReset);
    this.backBtn.setX(showReset ? 148 : 0);
    if (showReset) items.push(this.resetLookBtn);
    items.push(this.backBtn);
    if (this.nav) this.nav.destroy();
    this.nav = new MenuNavigator(this, items, {
      onBack: () => this.close(),
      onMove: () => this.audio.playUiMove()
    });
  }

  startNameEdit() {
    if (this.editingName || !this.nameValueText) return;
    this.audio.playUiMove();
    this.editingName = true;
    this.nav.enabled = false;
    this.nav.focus(this.nav.index, true);
    this.nameValueText.setVisible(false);

    const form = document.createElement('form');
    form.className = 'profile-name-editor';
    form.innerHTML = `
      <input id="survivor-name" aria-label="Nombre del personaje" type="text"
        inputmode="text" enterkeyhint="done" maxlength="14" autocomplete="off"
        autocapitalize="characters" spellcheck="false">
      <button type="submit" aria-label="Guardar nombre">[ENTER]</button>
    `;
    const input = form.querySelector('input')!;
    input.value = PlayerProfile.getAppearance().name;

    form.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        this.stopNameEdit();
      } else if (event.target === input && event.key === 'Enter') {
        event.preventDefault();
        if (!event.repeat) this.stopNameEdit(input.value);
      }
    });
    form.addEventListener('keyup', event => event.stopPropagation());
    form.addEventListener('submit', event => {
      event.preventDefault();
      this.stopNameEdit(input.value);
    });

    this.nameEditor = form;
    document.body.classList.add('profile-editing');
    document.body.appendChild(form);
    this.positionNameEditor();
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', this.positionNameEditor);
    viewport?.addEventListener('scroll', this.positionNameEditor);
    document.addEventListener('pointerdown', this.cancelNameEditOutside, true);
    input.focus({ preventScroll: true });
    input.select();
  }

  private cancelNameEditOutside = (event: PointerEvent) => {
    if (event.target instanceof Node && !this.nameEditor?.contains(event.target)) this.stopNameEdit();
  };

  private positionNameEditor = () => {
    if (!this.nameEditor || !this.nameValueText) return;

    const bounds = this.game.canvas.getBoundingClientRect();
    const scaleX = bounds.width / this.scale.width;
    const scaleY = bounds.height / this.scale.height;
    if (!scaleX || !scaleY) return;

    this.root.setY(this.scale.height / 2);
    const anchor = this.nameValueText.getWorldTransformMatrix();
    const width = this.nameEditor.offsetWidth * anchor.a * scaleX;
    const height = this.nameEditor.offsetHeight * anchor.d * scaleY;
    const viewport = window.visualViewport;
    const top = bounds.top + anchor.ty * scaleY - height / 2;
    const visibleTop = (viewport?.offsetTop ?? 0) + 4;
    const visibleBottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 4;
    const alignedTop = Math.max(visibleTop, Math.min(top, visibleBottom - height));
    // Move the canvas row with its input if the onscreen keyboard covers it.
    this.root.y += (alignedTop - top) / scaleY;
    this.nameEditor.style.left = `${bounds.left + anchor.tx * scaleX - width}px`;
    this.nameEditor.style.top = `${alignedTop}px`;
    this.nameEditor.style.transform = `scale(${anchor.a * scaleX}, ${anchor.d * scaleY})`;
  };

  removeNameEditor() {
    if (!this.nameEditor) return;
    const viewport = window.visualViewport;
    viewport?.removeEventListener('resize', this.positionNameEditor);
    viewport?.removeEventListener('scroll', this.positionNameEditor);
    document.removeEventListener('pointerdown', this.cancelNameEditOutside, true);
    this.nameEditor.remove();
    this.nameEditor = null;
    this.nameValueText?.setVisible(true);
    this.root.setY(this.scale.height / 2);
    document.body.classList.remove('profile-editing');
  }

  stopNameEdit(value?: string) {
    if (!this.editingName) return;
    this.editingName = false;
    this.removeNameEditor();
    this.nav.enabled = true;
    this.nav.focus(this.nav.index, true);
    if (value !== undefined) {
      const clean = sanitizeProfileName(value);
      PlayerProfile.setAppearance('name', clean);
      this.callsignText.setText(clean);
      this.nameValueText?.setText(clean);
      this.audio.playUiMove();
    }
  }

  update(_time: number, delta: number) {
    this.ageMs += Math.min(delta, 50);
    this.survivorGfx.clear();
    drawStatsSurvivor(this.survivorGfx, this.chamberCenterX, this.chamberCenterY, 3, null, this.ageMs);
  }

  layout(w: number, h: number) {
    this.backdrop.setSize(w, h);
    const touch = document.body.classList.contains('touch-game');
    const scale = Math.min(1, (h - (touch ? 12 : 28)) / PANEL_H, (w - 28) / PANEL_W);
    this.root.setScale(scale);
    this.root.setPosition(w / 2, h / 2);
    this.positionNameEditor();
  }

  close() {
    this.audio.playUiMove();
    this.scene.stop();
    this.scene.resume(this.returnTo);
  }
}
