import { SCENES, type SceneKey } from '@core/SceneKeys';
import Phaser from 'phaser';
import { Almanac, ALMANAC_SECTIONS } from '@systems/progression/Almanac';
import { AudioManager } from '@systems/audio/AudioManager';
import { drawPixelIcon } from '@ui/common/PixelIcons';
import {
  FONT, MENU_TONES, bindResize, createBackdrop, createComicButton, type ComicButton, drawPanel, titleText
} from '@ui/common/UiKit';

type DisplayEntry = ReturnType<typeof Almanac.getBySection>[number];

const PANEL_W = 980;
const PANEL_H = 620;
const GRID_COLS = 3;
const CELL_W = 148;
const CELL_H = 114;
const CELL_GAP_X = 12;
const CELL_GAP_Y = 12;

export class AlmanacScene extends Phaser.Scene {
  declare returnTo: SceneKey;
  declare audio: AudioManager;
  declare root: Phaser.GameObjects.Container;
  declare backdrop: Phaser.GameObjects.Rectangle;
  declare onKey: (event: KeyboardEvent) => void;
  declare backBtn: ComicButton;
  declare sectionIndex: number;
  declare selectedIndex: number;
  declare tabButtons: ComicButton[];
  declare gridLayer: Phaser.GameObjects.Container;
  declare detailLayer: Phaser.GameObjects.Container;

  constructor() {
    super(SCENES.ALMANAC);
  }

  create(data?: { returnTo?: SceneKey }) {
    this.returnTo = (data && data.returnTo) || SCENES.MENU;
    this.scene.bringToTop();
    this.audio = new AudioManager(this);

    this.sectionIndex = 0;
    this.selectedIndex = 0;

    this.backdrop = createBackdrop(this, 0.78);
    this.root = this.add.container(0, 0);

    const panel = this.add.graphics();
    drawPanel(panel, 0, 0, PANEL_W, PANEL_H);

    const headerG = this.add.graphics();
    drawPixelIcon(headerG, 'book', -PANEL_W / 2 + 54, -PANEL_H / 2 + 44, 4);

    const title = titleText(this, -PANEL_W / 2 + 94, -PANEL_H / 2 + 44, 'ALMANAQUE', 36).setOrigin(0, 0.5);

    const unlocked = Almanac.getUnlockedCount();
    const total = Almanac.getTotalCount();
    const counter = this.add.text(PANEL_W / 2 - 34, -PANEL_H / 2 + 44, `REGISTROS  ${unlocked} / ${total}`, {
      fontFamily: FONT, fontSize: '19px', fontStyle: '900', color: MENU_TONES.STR.AMBER
    }).setOrigin(1, 0.5);

    headerG.lineStyle(2, 0x514634, 0.9);
    headerG.lineBetween(-PANEL_W / 2 + 26, -PANEL_H / 2 + 78, PANEL_W / 2 - 26, -PANEL_H / 2 + 78);

    // Section tabs
    this.tabButtons = ALMANAC_SECTIONS.map((sec, idx) => {
      const tabW = 216;
      const x = -PANEL_W / 2 + 34 + tabW / 2 + idx * (tabW + 14);
      const y = -PANEL_H / 2 + 106;
      return createComicButton(this, x, y, sec.label, null, () => this.selectSection(idx), {
        width: tabW, height: 34, fontSize: 13
      });
    });

    this.gridLayer = this.add.container(0, 0);
    this.detailLayer = this.add.container(0, 0);

    const footerY = PANEL_H / 2 - 38;
    const hint = this.add.text(-PANEL_W / 2 + 34, footerY, 'WASD seleccionar  ·  Q/E cambiar pestaña  ·  ESC volver', {
      fontFamily: FONT, fontSize: '13px', color: MENU_TONES.STR.MUTED
    }).setOrigin(0, 0.5);

    this.backBtn = createComicButton(this, PANEL_W / 2 - 134, footerY, 'VOLVER [ESC]', null, () => this.close(), {
      width: 204, height: 38, fontSize: 15
    });

    this.root.add([panel, headerG, title, counter, ...this.tabButtons, this.gridLayer, this.detailLayer, hint, this.backBtn]);

    this.refreshView();

    this.onKey = (event: KeyboardEvent) => {
      const entries = this.currentEntries();
      switch (event.code) {
        case 'Escape':
        case 'Backspace':
          this.close();
          break;
        case 'KeyQ':
          this.selectSection((this.sectionIndex + ALMANAC_SECTIONS.length - 1) % ALMANAC_SECTIONS.length);
          break;
        case 'KeyE':
        case 'Tab':
          this.selectSection((this.sectionIndex + 1) % ALMANAC_SECTIONS.length);
          break;
        case 'ArrowRight':
        case 'KeyD':
          this.selectEntry((this.selectedIndex + 1) % entries.length);
          break;
        case 'ArrowLeft':
        case 'KeyA':
          this.selectEntry((this.selectedIndex + entries.length - 1) % entries.length);
          break;
        case 'ArrowDown':
        case 'KeyS':
          this.selectEntry(Math.min(entries.length - 1, this.selectedIndex + GRID_COLS));
          break;
        case 'ArrowUp':
        case 'KeyW':
          this.selectEntry(Math.max(0, this.selectedIndex - GRID_COLS));
          break;
        default:
          return;
      }
      event.preventDefault?.();
    };
    this.input.keyboard!.on('keydown', this.onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown', this.onKey);
      this.audio.destroy();
    });

    bindResize(this, (w, h) => this.layout(w, h));
  }

  currentEntries() {
    return Almanac.getBySection(ALMANAC_SECTIONS[this.sectionIndex].id);
  }

  selectSection(idx: number) {
    if (idx === this.sectionIndex) return;
    this.sectionIndex = idx;
    this.selectedIndex = 0;
    this.audio.playUiMove();
    this.refreshView();
  }

  selectEntry(idx: number) {
    const entries = this.currentEntries();
    if (!entries.length) return;
    const clamped = Phaser.Math.Clamp(idx, 0, entries.length - 1);
    if (clamped === this.selectedIndex) return;
    this.selectedIndex = clamped;
    this.audio.playUiMove();
    this.refreshView();
  }

  refreshView() {
    this.tabButtons.forEach((btn, idx) => btn.setFocused(idx === this.sectionIndex));
    const entries = this.currentEntries();
    this.renderGrid(entries);
    this.renderDetail(entries[this.selectedIndex]);
  }

  renderGrid(entries: DisplayEntry[]) {
    this.gridLayer.removeAll(true);
    const rows = Math.max(1, Math.ceil(entries.length / GRID_COLS));
    const compact = rows > 3;
    const cellH = compact ? 94 : CELL_H;
    const gapY = compact ? 10 : CELL_GAP_Y;
    const iconScale = compact ? 3 : 4;
    const iconY = compact ? -13 : -16;
    const labelY = compact ? 27 : 32;
    const originX = -PANEL_W / 2 + 108;
    const originY = -PANEL_H / 2 + 143 + cellH / 2;

    entries.forEach((entry, i) => {
      const col = i % GRID_COLS;
      const row = Math.floor(i / GRID_COLS);
      const x = originX + col * (CELL_W + CELL_GAP_X);
      const y = originY + row * (cellH + gapY);
      const selected = i === this.selectedIndex;
      const unlocked = entry.unlocked;

      const cell = this.add.container(x, y);
      const g = this.add.graphics();
      g.fillStyle(selected ? MENU_TONES.FOCUS : (unlocked ? 0x1b1814 : 0x12100e), 1);
      g.fillRect(-CELL_W / 2, -cellH / 2, CELL_W, cellH);
      g.lineStyle(selected ? 2 : 1, selected ? MENU_TONES.AMBER : (unlocked ? 0x514634 : 0x332e27), 1);
      g.strokeRect(-CELL_W / 2, -cellH / 2, CELL_W, cellH);

      if (unlocked) {
        if (entry.mysterious) {
          // LNX dark photo frame
          g.fillStyle(0x050404, 1);
          g.fillRect(-28, -42, 56, 52);
          g.lineStyle(1, 0x362f28, 1);
          g.strokeRect(-28, -42, 56, 52);
          drawPixelIcon(g, 'lnx', 0, iconY, iconScale);
        } else {
          drawPixelIcon(g, entry.icon, 0, iconY, iconScale);
        }
      } else {
        drawPixelIcon(g, entry.icon, 0, iconY, iconScale, { silhouette: true, silhouetteColor: 0x2d2924 });
      }

      const label = this.add.text(0, labelY, unlocked ? entry.name : '???', {
        fontFamily: FONT,
        fontSize: '11px',
        fontStyle: '800',
        color: unlocked ? (selected ? MENU_TONES.STR.IVORY : '#d2c8b8') : '#665f55',
        align: 'center',
        wordWrap: { width: CELL_W - 14 }
      }).setOrigin(0.5);

      const hit = this.add.zone(0, 0, CELL_W, cellH).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => this.selectEntry(i));
      hit.on('pointerover', () => {
        if (this.selectedIndex !== i) this.selectEntry(i);
      });

      cell.add([g, label, hit]);
      this.gridLayer.add(cell);
    });
  }

  renderDetail(entry?: DisplayEntry) {
    this.detailLayer.removeAll(true);
    if (!entry) return;

    const boxX = 248;
    const boxTop = -PANEL_H / 2 + 143; // Aligned with top of grid cells (20px below section tabs)
    const boxW = 420;
    const boxH = 408;
    const boxBottom = boxTop + boxH;

    const g = this.add.graphics();
    g.fillStyle(0x13110e, 1);
    g.fillRect(boxX - boxW / 2, boxTop, boxW, boxH);
    g.lineStyle(2, entry.unlocked ? MENU_TONES.AMBER : 0x453e34, 1);
    g.strokeRect(boxX - boxW / 2, boxTop, boxW, boxH);

    // Portrait frame
    const portY = boxTop + 72;
    const portW = 148;
    const portH = 108;
    g.fillStyle(entry.mysterious && entry.unlocked ? 0x040303 : 0x1b1813, 1);
    g.fillRect(boxX - portW / 2, portY - portH / 2, portW, portH);
    g.lineStyle(2, entry.mysterious && entry.unlocked ? 0x3b3129 : 0x514634, 1);
    g.strokeRect(boxX - portW / 2, portY - portH / 2, portW, portH);

    if (entry.unlocked) {
      drawPixelIcon(g, entry.icon, boxX, portY, 8);
    } else {
      drawPixelIcon(g, entry.icon, boxX, portY, 8, { silhouette: true, silhouetteColor: 0x2a2622 });
    }

    const codeStr = entry.unlocked ? `EXPEDIENTE // ${entry.code}` : 'EXPEDIENTE // ???';
    const nameStr = entry.unlocked ? entry.name : '???';
    const loreStr = entry.unlocked
      ? entry.lore
      : 'Datos bloqueados. Encuentra o utiliza este elemento en una partida real para registrar su expediente.';
    const tipTitle = entry.mysterious ? 'SIGNIFICADO / DEBILIDAD' : 'DATOS DE CAMPO';
    const tipStr = entry.unlocked ? entry.tip : '???';

    const codeText = this.add.text(boxX, portY + 68, codeStr, {
      fontFamily: FONT, fontSize: '11px', fontStyle: '800', color: MENU_TONES.STR.AMBER
    }).setOrigin(0.5);

    const nameText = this.add.text(boxX, portY + 90, nameStr, {
      fontFamily: FONT, fontSize: '19px', fontStyle: '900', color: MENU_TONES.STR.IVORY,
      align: 'center', wordWrap: { width: boxW - 36 }
    }).setOrigin(0.5);

    const loreY = nameText.y + nameText.height / 2 + 10;
    const loreText = this.add.text(boxX - boxW / 2 + 22, loreY, loreStr, {
      fontFamily: FONT, fontSize: '13px', color: '#cfc6b6', lineSpacing: 4,
      wordWrap: { width: boxW - 44 }
    }).setOrigin(0, 0);

    const dividerY = Math.max(boxBottom - 116, loreText.y + loreText.height + 12);
    const tipHeaderY = dividerY + 10;
    g.lineStyle(1, 0x3b352c, 1);
    g.lineBetween(boxX - boxW / 2 + 22, dividerY, boxX + boxW / 2 - 22, dividerY);

    const tipHeader = this.add.text(boxX - boxW / 2 + 22, tipHeaderY, tipTitle, {
      fontFamily: FONT, fontSize: '11px', fontStyle: '900', color: MENU_TONES.STR.AMBER
    }).setOrigin(0, 0);

    const tipBody = this.add.text(boxX - boxW / 2 + 22, tipHeaderY + 18, tipStr, {
      fontFamily: FONT, fontSize: '12px', color: MENU_TONES.STR.MUTED, lineSpacing: 3,
      wordWrap: { width: boxW - 44 }
    }).setOrigin(0, 0);

    // Encounter / Death counters (always ??? for LNX)
    const statsY = boxBottom - 22;
    let statsStr = 'REGISTROS: ???';
    if (entry.unlocked) {
      if (entry.mysterious) {
        statsStr = 'AVISTAMIENTOS: ???   ·   BAJAS: ???';
      } else if (entry.trackDeaths) {
        statsStr = `ENCONTRADO: ${entry.seen}   ·   TE MATÓ: ${entry.deaths}`;
      } else {
        statsStr = `VECES USADO / RECOGIDO: ${entry.seen}`;
      }
    }
    const statsText = this.add.text(boxX, statsY, statsStr, {
      fontFamily: FONT, fontSize: '12px', fontStyle: '800', color: '#8f8677'
    }).setOrigin(0.5);

    this.detailLayer.add([g, codeText, nameText, loreText, tipHeader, tipBody, statsText]);
  }

  layout(w: number, h: number) {
    this.backdrop.setSize(w, h);
    const scale = Math.min(1.1, (w - 28) / PANEL_W, (h - 28) / PANEL_H);
    this.root.setPosition(w / 2, h / 2).setScale(scale);
  }

  close() {
    this.audio.playUiMove();
    this.scene.stop();
    this.scene.resume(this.returnTo);
  }
}
