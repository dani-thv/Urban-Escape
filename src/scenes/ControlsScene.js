import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig.js';
import { settings, ACTIONS, ACTION_LABELS, BINDING_SLOTS, keyLabel } from '../config/Settings.js';
import { AudioManager } from '../systems/AudioManager.js';
import {
  FONT, bindResize, createBackdrop, createComicButton, drawPanel, titleText, MenuNavigator
} from '../ui/UiKit.js';

const PANEL_W = 820;
const ROW_W = 740;
const ROW_H = 52;
const ROW_GAP = 60;
const SLOT_W = 130;
const SLOT_X0 = -20; // X of the first slot (relative to row center)

// Keys reserved for the capture UI itself
const CANCEL_CODE = 'Escape';
const CLEAR_CODES = ['Backspace', 'Delete'];

// keyCode -> Phaser KeyCodes name (first match wins, e.g. 'ENTER')
const KEY_NAMES = (() => {
  const map = {};
  for (const [name, code] of Object.entries(Phaser.Input.Keyboard.KeyCodes)) {
    if (map[code] === undefined) map[code] = name;
  }
  return map;
})();

export class ControlsScene extends Phaser.Scene {
  constructor() {
    super('ControlsScene');
  }

  create(data) {
    this.returnTo = (data && data.returnTo) || 'MenuScene';
    this.scene.bringToTop();
    this.audio = new AudioManager(this);
    this.capturing = null;

    this.backdrop = createBackdrop(this, 0.7);
    this.root = this.add.container(0, 0);

    const panel = this.add.graphics();
    const title = titleText(this, 0, 0, 'CONTROLES', 46);
    const content = [panel, title];

    // Column headers
    let y = -20;
    content.push(this.add.text(-ROW_W / 2 + 22, y, 'ACCIÓN', this.headerStyle()).setOrigin(0, 0.5));
    for (let s = 0; s < BINDING_SLOTS; s++) {
      content.push(this.add.text(SLOT_X0 + s * (SLOT_W + 12), y, s === 0 ? 'PRINCIPAL' : `ALTERNATIVA ${s}`, this.headerStyle()).setOrigin(0.5));
    }
    y += 44;

    const items = [];
    this.rows = [];
    for (const action of ACTIONS) {
      const row = this.createBindingRow(action, y);
      this.rows.push(row);
      items.push(row);
      content.push(row);
      y += ROW_GAP;
    }

    // Status line (capture prompt / conflicts)
    this.status = this.add.text(0, y, '', {
      fontFamily: FONT, fontSize: '16px', fontStyle: '800', color: COLORS.STR.WARM_ORANGE, align: 'center'
    }).setOrigin(0.5);
    content.push(this.status);
    y += 44;

    const resetBtn = createComicButton(this, -150, y, 'RESTAURAR TECLAS', COLORS.WARM_ORANGE, () => this.resetBindings(), { width: 270, height: 48, fontSize: 16 });
    const backBtn = createComicButton(this, 150, y, 'VOLVER [ESC]', COLORS.NEON_CYAN, () => this.close(), { width: 270, height: 48, fontSize: 16 });
    items.push(resetBtn, backBtn);
    content.push(resetBtn, backBtn);
    y += 58;

    const info = [
      '🎮 GAMEPAD:  Stick / Cruceta = moverse  ·  A = saltar  ·  B = agacharse  ·  START = pausa',
      '✋ MANO (cámara):  1) Al activarla, deja la mano quieta 1,5 s a media altura (calibración)',
      '2) Mueve la mano a izquierda / centro / derecha para cambiar de carril',
      '3) Sube la mano (o un golpe rápido hacia arriba) = saltar  ·  bájala y mantenla = agacharse',
      'C recalibra  ·  Shift + C apaga  ·  Mejor con buena luz y la mano a 40-70 cm de la cámara',
      '↑↓ elegir acción  ·  ←→ elegir casilla  ·  ENTER cambiar tecla  ·  SUPR borrar  ·  ESC volver'
    ].join('\n');
    content.push(this.add.text(0, y, info, {
      fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: COLORS.STR.METALLIC_GRAY, align: 'center', lineSpacing: 6
    }).setOrigin(0.5, 0));
    y += 150;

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
    this.input.keyboard.on('keydown', (event) => {
      if (this.capturing || !this.nav.enabled) return;
      if (event.code === 'Delete') {
        const row = this.nav.current();
        if (row.action) this.clearSlot(row, row.selectedSlot);
      }
    });

    this.showStatus('');
    bindResize(this, (w, h) => this.layout(w, h));
  }

  headerStyle() {
    return { fontFamily: FONT, fontSize: '13px', fontStyle: '900', color: COLORS.STR.WARM_ORANGE };
  }

  /** One row per action: label + one cell per binding slot. */
  createBindingRow(action, y) {
    const row = this.add.container(0, y);
    row.action = action;
    row.selectedSlot = 0;

    const bg = this.add.graphics();
    const label = this.add.text(-ROW_W / 2 + 22, 0, ACTION_LABELS[action], {
      fontFamily: FONT, fontSize: '18px', fontStyle: '800', color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0, 0.5);
    row.add([bg, label]);

    row.cells = [];
    for (let s = 0; s < BINDING_SLOTS; s++) {
      const cellBg = this.add.graphics();
      const cellText = this.add.text(0, 0, '', {
        fontFamily: FONT, fontSize: '17px', fontStyle: '900', color: '#FFFFFF'
      }).setOrigin(0.5);
      const cell = this.add.container(SLOT_X0 + s * (SLOT_W + 12), 0, [cellBg, cellText]);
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
      bg.fillStyle(focused ? COLORS.CONCRETE_GRAY : COLORS.NIGHT_BLUE, focused ? 0.95 : 0.8);
      bg.fillRoundedRect(-ROW_W / 2, -ROW_H / 2, ROW_W, ROW_H, 8);
      bg.lineStyle(2, focused ? COLORS.WARM_ORANGE : COLORS.ASPHALT_BLACK, 1);
      bg.strokeRoundedRect(-ROW_W / 2, -ROW_H / 2, ROW_W, ROW_H, 8);
      label.setColor(focused ? '#FFFFFF' : COLORS.STR.METALLIC_GRAY);

      const bindings = settings.getBindings(action);
      row.cells.forEach((cell, s) => {
        const selected = focused && s === row.selectedSlot;
        const waiting = this.capturing && this.capturing.row === row && this.capturing.slot === s;
        const w = SLOT_W;
        const h = ROW_H - 12;
        cell.bg.clear();
        cell.bg.fillStyle(waiting ? COLORS.WARM_ORANGE : (bindings[s] ? COLORS.ASPHALT_BLACK : COLORS.NIGHT_BLUE), 1);
        cell.bg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
        cell.bg.lineStyle(selected ? 3 : 1.5, selected ? COLORS.NEON_CYAN : COLORS.METALLIC_GRAY, 1);
        cell.bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
        cell.text.setText(waiting ? '...' : keyLabel(bindings[s]));
        cell.text.setColor(waiting ? COLORS.STR.ASPHALT_BLACK : (bindings[s] ? COLORS.STR.NEON_CYAN : COLORS.STR.METALLIC_GRAY));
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

  showStatus(text, color = COLORS.STR.WARM_ORANGE) {
    this.status.setColor(color);
    this.status.setText(text || 'Selecciona una casilla y pulsa ENTER (o haz clic) para asignar una tecla');
  }

  startCapture(row, slot) {
    if (this.capturing) return;
    this.audio.playShortcut();
    this.capturing = { row, slot };
    this.nav.enabled = false;
    row.redraw();
    this.showStatus(`Pulsa la nueva tecla para «${ACTION_LABELS[row.action]}»  (ESC cancela · SUPR borra)`, COLORS.STR.NEON_CYAN);

    // Wait one tick so the Enter / click that opened the capture is not captured itself
    this.time.delayedCall(0, () => {
      this.input.keyboard.once('keydown', (event) => this.finishCapture(event));
    });
  }

  finishCapture(event) {
    const { row, slot } = this.capturing;
    this.capturing = null;

    if (event.code === CANCEL_CODE) {
      this.showStatus('Cambio cancelado');
    } else if (CLEAR_CODES.includes(event.code)) {
      this.clearSlot(row, slot, true);
    } else {
      const name = KEY_NAMES[event.keyCode];
      if (!name) {
        this.showStatus('Esa tecla no se puede asignar', COLORS.STR.ALARM_RED);
      } else {
        const conflict = settings.bindKey(row.action, slot, name);
        this.audio.playHeal();
        if (conflict && conflict !== row.action) {
          this.showStatus(`«${keyLabel(name)}» estaba en «${ACTION_LABELS[conflict]}»: se intercambiaron las teclas`, COLORS.STR.WARM_ORANGE);
        } else {
          this.showStatus(`«${ACTION_LABELS[row.action]}» ahora usa ${keyLabel(name)}`, COLORS.STR.ENERGY_GREEN);
        }
      }
    }

    this.rows.forEach(r => r.redraw());
    // Re-enable navigation on the next tick so this key press does not also navigate
    this.time.delayedCall(0, () => { this.nav.enabled = true; });
  }

  clearSlot(row, slot, fromCapture = false) {
    const bindings = settings.getBindings(row.action);
    const remaining = bindings.filter((k, i) => k && i !== slot);
    if (!bindings[slot]) {
      if (fromCapture) this.showStatus('La casilla ya estaba vacía');
      return;
    }
    if (remaining.length === 0) {
      this.showStatus('Cada acción necesita al menos una tecla', COLORS.STR.ALARM_RED);
      return;
    }
    const next = { ...settings.get('keyBindings'), [row.action]: bindings.map((k, i) => (i === slot ? null : k)) };
    settings.set('keyBindings', next);
    this.showStatus(`Tecla borrada de «${ACTION_LABELS[row.action]}»`);
    this.rows.forEach(r => r.redraw());
  }

  resetBindings() {
    this.audio.playShortcut();
    settings.resetBindings();
    this.rows.forEach(r => r.redraw());
    this.showStatus('Teclas restauradas a los valores por defecto', COLORS.STR.ENERGY_GREEN);
  }

  layout(w, h) {
    this.backdrop.setSize(w, h);
    const scale = Math.min(1, (h - 30) / this.contentHeight, (w - 30) / PANEL_W);
    this.root.setScale(scale);
    this.root.setPosition(w / 2, h / 2 - (this.contentTop + this.contentHeight / 2) * scale);
  }

  close() {
    if (this.capturing) return;
    this.audio.playShortcut();
    this.scene.stop();
    this.scene.resume(this.returnTo);
  }
}
