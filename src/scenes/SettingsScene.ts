import { SCENES, type SceneKey } from '@core/SceneKeys';
import { publishCommunityProfile } from '@core/Community';
import { SaveService } from '@core/SaveService';
import { Achievements } from '@systems/progression/Achievements';
import { Almanac } from '@systems/progression/Almanac';
import { PlayerProfile } from '@systems/progression/PlayerProfile';
import Phaser from 'phaser';
import {
  settings,
  ACTIONS,
  ACTION_LABELS,
  keyLabel,
  QUALITY_LABELS
} from '../config/Settings';
import { AudioManager } from '@systems/audio/AudioManager';
import {
  FONT,
  MENU_TONES,
  bindResize,
  createBackdrop,
  createComicButton,
  createOptionRow,
  drawPanel,
  titleText,
  MenuNavigator,
  type ComicButton,
  type OptionRow,
  type MenuItem
} from '@ui/common/UiKit';

type SettingsTab = 'display' | 'audio' | 'game' | 'controls';
type VolumeKey = 'masterVolume' | 'musicVolume' | 'sfxVolume';
type ToggleKey = 'screenShake' | 'flashes' | 'showFps' | 'showNowPlayingMenu' | 'showNowPlayingGame' | 'muteOnBlur' | 'pauseOnBlur';
type RowDefinition = Parameters<typeof createOptionRow>[3];

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'display', label: 'PANTALLA' },
  { id: 'audio', label: 'AUDIO' },
  { id: 'controls', label: 'CONTROLES' },
  { id: 'game', label: 'JUEGO' }
];

// Gritty 11x9 pixel-art tab icons matching the game's weathered UI aesthetic
const TAB_ICONS: Record<SettingsTab, string[]> = {
  display: [
    '.aaaaaaaaa.',
    'asssssssssa',
    'ashsssssssa',
    'asssssssssa',
    'asssssssssa',
    '.aaaaaaaaa.',
    '....aaa....',
    '...aaaaa...',
    '...........'
  ],
  audio: [
    '....aa..h..',
    '...aaa...h.',
    '.aaaaa.h.h.',
    '.aaaaa..hh.',
    '.aaaaa.h.h.',
    '...aaa...h.',
    '....aa..h..',
    '...........',
    '...........'
  ],
  game: [
    '...........',
    '..aaaaaaa..',
    '.aasssssaa.',
    'aashasashaa',
    'aasssasasaa',
    'aasssssssaa',
    '.aaa...aaa.',
    '..a.....a..',
    '...........'
  ],
  controls: [
    '...........',
    '.aaaaaaaaa.',
    'as.h.h.h.sa',
    'a.h.h.h.h.a',
    'as.h.h.h.sa',
    'a..hhhhh..a',
    '.aaaaaaaaa.',
    '...........',
    '...........'
  ]
};

function drawTabIcon(
  g: Phaser.GameObjects.Graphics,
  id: SettingsTab,
  cx: number,
  cy: number,
  active: boolean
) {
  const grid = TAB_ICONS[id];
  const px = 2;
  const left = Math.round(cx - (grid[0].length * px) / 2);
  const top = Math.round(cy - (grid.length * px) / 2);
  const mainCol = active ? MENU_TONES.AMBER : 0x8f8676;
  const shadeCol = active ? 0x54432a : 0x2a2621;
  const hiCol = active ? 0xf2dfc0 : 0xb8af9e;
  for (let r = 0; r < grid.length; r++) {
    const line = grid[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '.') continue;
      const col = ch === 'a' ? mainCol : ch === 'h' ? hiCol : shadeCol;
      g.fillStyle(col, 1).fillRect(left + c * px, top + r * px, px, px);
    }
  }
}

const QUALITY_ORDER: (keyof typeof QUALITY_LABELS)[] = ['low', 'medium', 'high'];
const PANEL_W = 760;
const PANEL_H = 626;
const ROW_GAP = 52;

const pct = (v: number) => `${Math.round(v * 100)}%`;
const yesNo = (v: boolean) => (v ? 'SÍ' : 'NO');

function cycle<T>(list: readonly T[], current: T, dir: number): T {
  const i = list.indexOf(current);
  return list[(((i < 0 ? 0 : i) + dir) % list.length + list.length) % list.length];
}

const TRASH_ICON = [
  '...aaaaa...',
  '.aaaaaaaaa.',
  '..a.....a..',
  '..a.h.h.a..',
  '..a.h.h.a..',
  '..a.h.h.a..',
  '..a.h.h.a..',
  '..aaaaaaa..',
  '...........'
];

function drawTrashIcon(g: Phaser.GameObjects.Graphics, cx: number, cy: number, danger: boolean) {
  const px = 2;
  const left = Math.round(cx - (TRASH_ICON[0].length * px) / 2);
  const top = Math.round(cy - (TRASH_ICON.length * px) / 2);
  const mainCol = danger ? 0xe0524c : 0xb8746a;
  const hiCol = danger ? 0xf2a599 : 0xd4a498;
  for (let r = 0; r < TRASH_ICON.length; r++) {
    const line = TRASH_ICON[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '.') continue;
      g.fillStyle(ch === 'a' ? mainCol : hiCol, 1).fillRect(left + c * px, top + r * px, px, px);
    }
  }
}

export class SettingsScene extends Phaser.Scene {
  declare audio: AudioManager;
  declare nav: MenuNavigator;
  declare returnTo: SceneKey;
  declare backdrop: Phaser.GameObjects.Rectangle;
  declare root: Phaser.GameObjects.Container;
  declare tabContent: Phaser.GameObjects.Container;
  declare tabButtons: { id: SettingsTab; bg: Phaser.GameObjects.Graphics; txt: Phaser.GameObjects.Text; hit: Phaser.GameObjects.Zone; hovered: boolean }[];
  declare activeTab: SettingsTab;
  declare rows: OptionRow[];
  declare resetBtn: ComicButton;
  declare backBtn: ComicButton;
  declare wipeState: 'idle' | 'confirm' | 'done';

  constructor() {
    super(SCENES.SETTINGS);
  }

  create(data?: { returnTo?: SceneKey }) {
    this.returnTo = (data && data.returnTo) || SCENES.MENU;
    this.scene.bringToTop();
    this.audio = new AudioManager(this);
    this.activeTab = 'display';
    this.rows = [];
    this.wipeState = 'idle';

    this.backdrop = createBackdrop(this, 0.74);
    this.root = this.add.container(0, 0);

    const panel = this.add.graphics();
    drawPanel(panel, 0, 0, PANEL_W, PANEL_H);
    // Amber industrial corner brackets + subtle divider under tabs
    const cl = 18;
    const hw = PANEL_W / 2;
    const hh = PANEL_H / 2;
    panel.fillStyle(MENU_TONES.AMBER, 0.9);
    panel.fillRect(-hw, -hh, cl, 2).fillRect(-hw, -hh, 2, cl);
    panel.fillRect(hw - cl, -hh, cl, 2).fillRect(hw - 2, -hh, 2, cl);
    panel.fillRect(-hw, hh - 2, cl, 2).fillRect(-hw, hh - cl, 2, cl);
    panel.fillRect(hw - cl, hh - 2, cl, 2).fillRect(hw - 2, hh - cl, 2, cl);
    panel.fillStyle(0x3b352c, 0.7).fillRect(-hw + 36, -hh + 130, PANEL_W - 72, 1);

    const title = titleText(this, 0, -PANEL_H / 2 + 42, 'AJUSTES', 44);

    // Tab bar (PANTALLA | AUDIO | JUEGO | CONTROLES) with pixel-art icons
    const tabY = -PANEL_H / 2 + 100;
    const tabW = 162;
    const tabH = 42;
    const tabGap = 10;
    const totalTabsW = TABS.length * tabW + (TABS.length - 1) * tabGap;
    this.tabButtons = [];

    const tabBarObjects: Phaser.GameObjects.GameObject[] = [];
    TABS.forEach((tab, idx) => {
      const tx = -totalTabsW / 2 + tabW / 2 + idx * (tabW + tabGap);
      const bg = this.add.graphics();
      const txt = this.add.text(tx + 14, tabY, tab.label, {
        fontFamily: FONT,
        fontSize: '14px',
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
      tabBarObjects.push(bg, txt, hit);
    });

    this.tabContent = this.add.container(0, 0);

    // Persistent footer buttons
    const footerY = PANEL_H / 2 - 74;
    this.resetBtn = createComicButton(this, -162, footerY, 'RESTAURAR VALORES', null, () => this.resetAll(), {
      width: 280,
      height: 46,
      fontSize: 15
    });
    this.backBtn = createComicButton(this, 162, footerY, 'VOLVER [ESC]', null, () => this.close(), {
      width: 280,
      height: 46,
      fontSize: 15
    });

    const hint = this.add.text(0, PANEL_H / 2 - 26, 'Q / E pestaña  ·  WASD navegar / cambiar  ·  J elegir  ·  ESC volver', {
      fontFamily: FONT,
      fontSize: '12px',
      fontStyle: '700',
      color: MENU_TONES.STR.MUTED
    }).setOrigin(0.5);

    this.root.add([panel, title, ...tabBarObjects, this.tabContent, this.resetBtn, this.backBtn, hint]);

    // Q / E keyboard tab switching
    const onKeyDown = (event: KeyboardEvent) => {
      if (!this.nav?.enabled) return;
      if (event.code === 'KeyQ') {
        const prev = cycle(TABS.map(t => t.id), this.activeTab, -1);
        this.audio.playUiMove();
        this.switchTab(prev);
      } else if (event.code === 'KeyE') {
        const next = cycle(TABS.map(t => t.id), this.activeTab, 1);
        this.audio.playUiMove();
        this.switchTab(next);
      }
    };
    this.input.keyboard?.on('keydown', onKeyDown);

    this.events.on('resume', () => {
      if (this.activeTab === 'controls') this.switchTab('controls');
      if (this.nav) this.nav.enabled = true;
    });

    const refreshRows = () => this.rows.forEach(r => r.refresh());
    this.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, refreshRows);
    this.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, refreshRows);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown', onKeyDown);
      this.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, refreshRows);
      this.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, refreshRows);
    });

    this.switchTab('display');
    bindResize(this, (w, h) => this.layout(w, h));
  }

  redrawTabs() {
    const tabY = -PANEL_H / 2 + 100;
    const tabW = 162;
    const tabH = 42;
    const tabGap = 10;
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
      drawTabIcon(btn.bg, btn.id, tx - tabW / 2 + 24, tabY, isHi);
      btn.txt.setColor(isActive ? MENU_TONES.STR.AMBER : btn.hovered ? MENU_TONES.STR.IVORY : MENU_TONES.STR.MUTED);
    });
  }

  switchTab(tab: SettingsTab) {
    this.activeTab = tab;
    if (tab !== 'game') this.wipeState = 'idle';
    this.redrawTabs();
    this.tabContent.removeAll(true);
    this.rows = [];

    const volumeRow = (label: string, key: VolumeKey): RowDefinition => ({
      label,
      getText: () => pct(settings.get(key)),
      onChange: (dir) =>
        settings.set(key, Phaser.Math.Clamp(Math.round((settings.get(key) + dir * 0.05) * 20) / 20, 0, 1))
    });
    const toggleRow = (label: string, key: ToggleKey): RowDefinition => ({
      label,
      getText: () => yesNo(settings.get(key)),
      onChange: () => settings.set(key, !settings.get(key))
    });

    const defs: RowDefinition[] = [];
    if (tab === 'display') {
      defs.push(
        {
          label: 'Calidad gráfica',
          getText: () => QUALITY_LABELS[settings.get('quality')],
          onChange: (dir) => settings.set('quality', cycle(QUALITY_ORDER, settings.get('quality'), dir))
        },
        {
          label: 'Brillo',
          getText: () => pct(settings.get('brightness')),
          onChange: (dir) =>
            settings.set('brightness', Phaser.Math.Clamp(Math.round((settings.get('brightness') + dir * 0.05) * 20) / 20, 0.7, 1.3))
        },
        toggleRow('Mostrar FPS', 'showFps'),
        ...(this.scale.fullscreen.available ? [{
          label: 'Pantalla completa',
          getText: () => yesNo(this.scale.isFullscreen),
          onChange: () => this.scale.toggleFullscreen()
        }] : [])
      );
    } else if (tab === 'audio') {
      defs.push(
        volumeRow('Volumen general', 'masterVolume'),
        volumeRow('Música', 'musicVolume'),
        volumeRow('Efectos de sonido', 'sfxVolume'),
        toggleRow('Silenciar en segundo plano', 'muteOnBlur')
      );
    } else if (tab === 'game') {
      defs.push(
        toggleRow('Temblor de cámara', 'screenShake'),
        toggleRow('Destellos y luces', 'flashes'),
        toggleRow('Reproductor en menú', 'showNowPlayingMenu'),
        toggleRow('Reproductor en partida', 'showNowPlayingGame'),
        toggleRow('Pausar al cambiar ventana', 'pauseOnBlur')
      );
    }

    const items: MenuItem[] = [];
    let y = -PANEL_H / 2 + 166;
    for (const def of defs) {
      const row = createOptionRow(this, 0, y, { ...def, width: PANEL_W - 88 });
      items.push(row);
      this.rows.push(row);
      this.tabContent.add(row);
      y += ROW_GAP;
    }

    if (tab === 'game') {
      y += 14;
      const wipeLabel = this.wipeState === 'confirm'
        ? '¿SEGURO? PULSA OTRA VEZ PARA BORRAR'
        : this.wipeState === 'done'
          ? 'PROGRESO BORRADO'
          : 'BORRAR PROGRESO';
      const wipeBtn = createComicButton(this, 0, y, `     ${wipeLabel}`, null, () => {
        if (this.wipeState === 'done') return;
        this.audio.playUiMove();
        if (this.wipeState === 'idle') {
          this.wipeState = 'confirm';
          this.switchTab('game');
          this.nav.focus(items.indexOf(wipeBtn), true);
        } else {
          SaveService.clearProgress();
          Achievements.load();
          Almanac.load();
          PlayerProfile.load();
          publishCommunityProfile(0);
          this.wipeState = 'done';
          this.switchTab('game');
        }
      }, { width: PANEL_W - 88, height: 46, fontSize: 15 });
      const trashGfx = this.add.graphics();
      drawTrashIcon(trashGfx, -PANEL_W / 2 + 78, y, this.wipeState === 'confirm');
      items.push(wipeBtn);
      this.tabContent.add([wipeBtn, trashGfx]);
    }

    if (tab === 'controls') {
      // Compact 2-column live summary of current keybindings
      const leftColX = -PANEL_W / 2 + 54;
      const rightColX = 24;
      const colW = 308;
      const startY = -PANEL_H / 2 + 150;
      const lineGap = 36;
      const summaryBg = this.add.graphics();
      summaryBg.fillStyle(0x141210, 0.85).fillRect(-PANEL_W / 2 + 44, startY - 16, PANEL_W - 88, lineGap * 6 + 14);
      summaryBg.lineStyle(1, 0x383229, 0.9).strokeRect(-PANEL_W / 2 + 44, startY - 16, PANEL_W - 88, lineGap * 6 + 14);
      this.tabContent.add(summaryBg);

      ACTIONS.forEach((action, idx) => {
        const col = idx < 6 ? 0 : 1;
        const rowIdx = idx % 6;
        const bx = col === 0 ? leftColX : rightColX;
        const by = startY + rowIdx * lineGap;
        const keys = settings.getBindings(action).filter(Boolean).map(k => keyLabel(k)).join(' / ') || '—';
        const lbl = this.add.text(bx, by, ACTION_LABELS[action], {
          fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: MENU_TONES.STR.MUTED
        }).setOrigin(0, 0.5);
        const val = this.add.text(bx + colW, by, keys, {
          fontFamily: FONT, fontSize: '13px', fontStyle: '900', color: MENU_TONES.STR.IVORY
        }).setOrigin(1, 0.5);
        this.tabContent.add([lbl, val]);
      });

      const btnY = startY + lineGap * 6 + 34;
      const editControls = createComicButton(this, -162, btnY, 'REASIGNAR TECLAS', null, () => {
        this.nav.enabled = false;
        this.scene.pause();
        this.scene.launch(SCENES.CONTROLS, { returnTo: SCENES.SETTINGS });
      }, { width: 280, height: 46, fontSize: 15 });
      const resetKeys = createComicButton(this, 162, btnY, 'RESTAURAR TECLAS', null, () => {
        this.audio.playUiMove();
        settings.resetBindings();
        this.switchTab('controls');
      }, { width: 280, height: 46, fontSize: 15 });
      items.push(editControls, resetKeys);
      this.tabContent.add([editControls, resetKeys]);
    }

    items.push(this.resetBtn, this.backBtn);

    if (this.nav) this.nav.destroy();
    this.nav = new MenuNavigator(this, items, {
      onBack: () => this.close(),
      onMove: () => this.audio.playUiMove()
    });
  }

  layout(w: number, h: number) {
    this.backdrop.setSize(w, h);
    const scale = Math.min(1, (h - 28) / PANEL_H, (w - 28) / PANEL_W);
    this.root.setScale(scale);
    this.root.setPosition(w / 2, h / 2);
  }

  resetAll() {
    this.audio.playUiMove();
    settings.resetAll();
    this.rows.forEach(r => r.refresh());
  }

  close() {
    this.audio.playUiMove();
    this.scene.stop();
    this.scene.resume(this.returnTo);
  }
}
