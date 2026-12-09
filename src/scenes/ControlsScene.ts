import { SCENES, type SceneKey } from '@core/SceneKeys';
import Phaser from 'phaser';
import { settings, ACTIONS, TOOL_ACTIONS, ACTION_LABELS, BINDING_SLOTS, keyLabel } from '../config/Settings';
import { AudioManager } from '@systems/audio/AudioManager';
import {
  FONT, MENU_TONES, bindResize, createBackdrop, createComicButton, drawPanel, titleText, MenuNavigator, type MenuItem
} from '@ui/common/UiKit';

type BindingCell = Phaser.GameObjects.Container & { bg: Phaser.GameObjects.Graphics; text: Phaser.GameObjects.Text };
type BindingRow = Phaser.GameObjects.Container & MenuItem & {
  action: typeof ACTIONS[number];
  selectedSlot: number;
  cells: BindingCell[];
  redraw(): void;
  adjust(direction: number): void;
};

const PANEL_W = 820;
const ROW_W = 740;
const ROW_H = 42;
const ROW_GAP = 46;
const SLOT_W = 130;
const SLOT_X0 = -20; // X of the first slot (relative to row center)

// Keys reserved for the capture UI itself
const CANCEL_CODE = 'Escape';
const CLEAR_CODES = ['Backspace', 'Delete'];

// keyCode -> Phaser KeyCodes name (first match wins, e.g. 'ENTER')
const KEY_NAMES = (() => {
  const map: Partial<Record<number, string>> = {};
  for (const [name, code] of Object.entries(Phaser.Input.Keyboard.KeyCodes)) {
    if (map[code] === undefined) map[code] = name;
  }
  return map;
})();

export class ControlsScene extends Phaser.Scene {
  declare audio: AudioManager;
  declare nav: MenuNavigator;
  declare returnTo: SceneKey;
  declare backdrop: Phaser.GameObjects.Rectangle;
  declare root: Phaser.GameObjects.Container;
  declare contentTop: number;
  declare contentHeight: number;
  declare rows: BindingRow[];
  declare status: Phaser.GameObjects.Text;
  declare capturing: { row: BindingRow; slot: number } | null;

  constructor() {
    super(SCENES.CONTROLS);
  }

  create(data?: { returnTo?: SceneKey }) {
    this.returnTo = (data && data.returnTo) || SCENES.MENU;
    this.scene.bringToTop();
    this.audio = new AudioManager(this);
    this.capturing = null;

    this.backdrop = createBackdrop(this, 0.7);
    this.root = this.add.container(0, 0);

    const panel = this.add.graphics();
    const title = titleText(this, 0, 0, 'CONTROLES', 46);
    const content: Phaser.GameObjects.GameObject[] = [panel, title];

    // Column headers
    let y = -20;
    content.push(this.add.text(-ROW_W / 2 + 22, y, 'ACCIÓN', this.headerStyle()).setOrigin(0, 0.5));
    for (let s = 0; s < BINDING_SLOTS; s++) {
      content.push(this.add.text(SLOT_X0 + s * (SLOT_W + 12), y, s === 0 ? 'PRINCIPAL' : `ALTERNATIVA ${s}`, this.headerStyle()).setOrigin(0.5));
    }
    y += 44;

    const items: MenuItem[] = [];
    this.rows = [];
    for (const action of ACTIONS) {
      if (action === TOOL_ACTIONS[0]) {
        content.push(this.add.text(-ROW_W / 2 + 22, y - 7, 'HERRAMIENTAS', this.headerStyle()));
        y += 24;
      }
      const row = this.createBindingRow(action, y);
      this.rows.push(row);
      items.push(row);
      content.push(row);
      y += ROW_GAP;
    }

    // Status line (capture prompt / conflicts)
    this.status = this.add.text(0, y, '', {
      fontFamily: FONT, fontSize: '16px', fontStyle: '800', color: MENU_TONES.STR.AMBER, align: 'center'
    }).setOrigin(0.5);
    content.push(this.status);
    y += 44;

    const resetBtn = createComicButton(this, -150, y, 'RESTAURAR TECLAS', null, () => this.resetBindings(), { width: 270, height: 48, fontSize: 16 });
    const backBtn = createComicButton(this, 150, y, 'VOLVER [ESC]', null, () => this.close(), { width: 270, height: 48, fontSize: 16 });
    items.push(resetBtn, backBtn);
    content.push(resetBtn, backBtn);
    y += 58;

    const info = [
      '[TAB] Estadísticas'
    ].join('\n');
    content.push(this.add.text(0, y, info, {
      fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: MENU_TONES.STR.MUTED, align: 'center', lineSpacing: 6
    }).setOrigin(0.5, 0));
    y += 30;

    this.contentTop = -100;
    this.contentHeight = y + 20 - this.contentTop;
    title.setY(this.contentTop + 42);
    drawPanel(panel, 0, this.contentTop + this.contentHeight / 2, PANEL_W, this.contentHeight);
    this.root.add(content);

    this.nav = new MenuNavigator(this, items, {
      onBack: () => this.close(),
      onMove: () => this.audio.playUiMove()
    });

    // Delete clears the focused slot (Backspace is "back" in every menu)
    this.input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (this.capturing || !this.nav.enabled) return;
      if (event.code === 'Delete') {
        const row = this.nav.current() as BindingRow | undefined;
        if (row?.action) this.clearSlot(row, row.selectedSlot);
      }
    });

    this.showStatus('');
    bindResize(this, (w, h) => this.layout(w, h));
  }

  headerStyle() {
    return { fontFamily: FONT, fontSize: '13px', fontStyle: '900', color: MENU_TONES.STR.AMBER };
  }

  /** One row per action: label + one cell per binding slot. */
  createBindingRow(action: typeof ACTIONS[number], y: number): BindingRow {
    const row = this.add.container(0, y) as BindingRow;
    row.action = action;
    row.selectedSlot = 0;

    const bg = this.add.graphics();
    const label = this.add.text(-ROW_W / 2 + 22, 0, ACTION_LABELS[action], {
      fontFamily: FONT, fontSize: '18px', fontStyle: '800', color: MENU_TONES.STR.MUTED
    }).setOrigin(0, 0.5);
    row.add([bg, label]);

    row.cells = [];
    for (let s = 0; s < BINDING_SLOTS; s++) {
      const cellBg = this.add.graphics();
      const cellText = this.add.text(0, 0, '', {
        fontFamily: FONT, fontSize: '17px', fontStyle: '900', color: MENU_TONES.STR.IVORY
      }).setOrigin(0.5);
      const cell = this.add.container(SLOT_X0 + s * (SLOT_W + 12), 0, [cellBg, cellText]) as BindingCell;
      cell.setSize(SLOT_W, ROW_H - 12);
      cell.setInteractive({ useHandCursor: true });
      cell.on('pointerover', () => {
        row.emit('focusrequest');
        row.selectedSlot = s;
        row.redraw();
      });
      cell.on('pointerdown', () => {
        row.selectedSlot = s;
        row.activate();
      });
      cell.bg = cellBg;
      cell.text = cellText;
      row.cells.push(cell);
      row.add(cell);
    }

    row.setSize(ROW_W, ROW_H);
    row.setInteractive();
    row.on('pointerover', () => row.emit('focusrequest'));

    let focused = false;
    row.redraw = () => {
      bg.clear();
      bg.fillStyle(focused ? MENU_TONES.FOCUS : MENU_TONES.ROW, focused ? 0.95 : 0.8);
      bg.fillRect(-ROW_W / 2, -ROW_H / 2, ROW_W, ROW_H);
      bg.lineStyle(2, focused ? MENU_TONES.AMBER : MENU_TONES.INK, 1);
      bg.strokeRect(-ROW_W / 2, -ROW_H / 2, ROW_W, ROW_H);
      label.setColor(focused ? MENU_TONES.STR.IVORY : MENU_TONES.STR.MUTED);

      const bindings = settings.getBindings(action);
      row.cells.forEach((cell, s) => {
        const selected = focused && s === row.selectedSlot;
        const waiting = this.capturing && this.capturing.row === row && this.capturing.slot === s;
        const w = SLOT_W;
        const h = ROW_H - 12;
        cell.bg.clear();
        cell.bg.fillStyle(waiting ? MENU_TONES.AMBER : (bindings[s] ? MENU_TONES.INK : MENU_TONES.ROW), 1);
        cell.bg.fillRect(-w / 2, -h / 2, w, h);
        cell.bg.lineStyle(selected ? 3 : 1.5, selected ? MENU_TONES.IVORY : MENU_TONES.MUTED, 1);
        cell.bg.strokeRect(-w / 2, -h / 2, w, h);
        cell.text.setText(waiting ? '...' : keyLabel(bindings[s]));
        cell.text.setColor(waiting ? MENU_TONES.STR.INK : (bindings[s] ? MENU_TONES.STR.IVORY : MENU_TONES.STR.MUTED));
      });
    };

    row.setFocused = (f) => { focused = f; row.redraw(); return row; };
    row.adjust = (dir) => {
      row.selectedSlot = Phaser.Math.Wrap(row.selectedSlot + dir, 0, BINDING_SLOTS);
      row.redraw();
    };
    row.activate = () => this.startCapture(row, row.selectedSlot);

    row.redraw();
    return row;
  }

  showStatus(text: string, color = MENU_TONES.STR.AMBER) {
    this.status.setColor(color);
    this.status.setText(text || 'Navega con WASD y pulsa J (o haz clic) para asignar una tecla');
  }

  startCapture(row: BindingRow, slot: number) {
    if (this.capturing) return;
    this.audio.playUiMove();
    this.capturing = { row, slot };
    this.nav.enabled = false;
    row.redraw();
    this.showStatus(`Pulsa la nueva tecla para «${ACTION_LABELS[row.action]}»  (ESC cancela · SUPR borra)`, MENU_TONES.STR.IVORY);

    // Wait one tick so the Enter / click that opened the capture is not captured itself
    this.time.delayedCall(0, () => {
      this.input.keyboard!.once('keydown', (event: KeyboardEvent) => this.finishCapture(event));
    });
  }

  finishCapture(event: KeyboardEvent) {
    const { row, slot } = this.capturing!;
    this.capturing = null;

    if (event.code === CANCEL_CODE) {
      this.showStatus('Cambio cancelado');
    } else if (CLEAR_CODES.includes(event.code)) {
      this.clearSlot(row, slot, true);
    } else {
      const name = KEY_NAMES[event.keyCode];
      if (!name || name === 'TAB') {
        this.showStatus('Esa tecla no se puede asignar', MENU_TONES.STR.ERROR);
      } else {
        const conflict = settings.bindKey(row.action, slot, name);
        this.audio.playHeal();
        if (conflict && conflict !== row.action) {
          this.showStatus(`«${keyLabel(name)}» estaba en «${ACTION_LABELS[conflict]}»: se intercambiaron las teclas`, MENU_TONES.STR.AMBER);
        } else {
          this.showStatus(`«${ACTION_LABELS[row.action]}» ahora usa ${keyLabel(name)}`, MENU_TONES.STR.AMBER);
        }
      }
    }

    this.rows.forEach(r => r.redraw());
    // Re-enable navigation on the next tick so this key press does not also navigate
    this.time.delayedCall(0, () => { this.nav.enabled = true; });
  }

  clearSlot(row: BindingRow, slot: number, fromCapture = false) {
    const bindings = settings.getBindings(row.action);
    const remaining = bindings.filter((k, i) => k && i !== slot);
    if (!bindings[slot]) {
      if (fromCapture) this.showStatus('La casilla ya estaba vacía');
      return;
    }
    if (remaining.length === 0) {
      this.showStatus('Cada acción necesita al menos una tecla', MENU_TONES.STR.ERROR);
      return;
    }
    const next = { ...settings.get('keyBindings'), [row.action]: bindings.map((k, i) => (i === slot ? null : k)) };
    settings.set('keyBindings', next);
    this.showStatus(`Tecla borrada de «${ACTION_LABELS[row.action]}»`);
    this.rows.forEach(r => r.redraw());
  }

  resetBindings() {
    this.audio.playUiMove();
    settings.resetBindings();
    this.rows.forEach(r => r.redraw());
    this.showStatus('Teclas restauradas a los valores por defecto', MENU_TONES.STR.AMBER);
  }

  layout(w: number, h: number) {
    this.backdrop.setSize(w, h);
    const scale = Math.min(1, (h - 30) / this.contentHeight, (w - 30) / PANEL_W);
    this.root.setScale(scale);
    this.root.setPosition(w / 2, h / 2 - (this.contentTop + this.contentHeight / 2) * scale);
  }

  close() {
    if (this.capturing) return;
    this.audio.playUiMove();
    this.scene.stop();
    this.scene.resume(this.returnTo);
  }
}
