/**
 * Urban Escape - Shared comic-style UI helpers: buttons, option rows,
 * keyboard / gamepad menu navigation and viewport resize binding.
 */
import Phaser from 'phaser';
import { updateView } from '@config/GameConfig';

const PALETTE = {
  INK: 0x0b0b0b,
  ROW: 0x1a1814,
  FOCUS: 0x2d251a,
  MUTED: 0xaaa294,
  AMBER: 0xd6ab68,
  IVORY: 0xfff0d7,
  ERROR: 0xcf8973
};
type Scene = Phaser.Scene;
type Graphics = Phaser.GameObjects.Graphics;
type Container = Phaser.GameObjects.Container;
type Color = number | null;
type Handler = () => void;
type DirectionHandler = (direction: number) => void;

export interface MenuItem {
  on(event: string, listener: Handler): unknown;
  off(event: string): unknown;
  setFocused(focused: boolean): unknown;
  activate(): void;
  adjust?: DirectionHandler;
}

export type ComicButton = Container & MenuItem & {
  baseScale?: number;
  setLabel(text: string): ComicButton;
  setColor(color: Color): ComicButton;
  setFocused(focused: boolean): ComicButton;
};

export type OptionRow = Container & MenuItem & {
  refresh(): Phaser.GameObjects.Text;
  setFocused(focused: boolean): OptionRow;
  adjust: DirectionHandler;
};

type ButtonOptions = { width?: number; height?: number; fontSize?: number; textColor?: string };
type RowOptions = { label: string; width?: number; getText: () => string; onChange: DirectionHandler };
type NavigationOptions = { onBack?: Handler | null; onMove?: Handler | null; columns?: number };
type PadHandler = (pad: Phaser.Input.Gamepad.Gamepad, button: Phaser.Input.Gamepad.Button) => void;

export const MENU_TONES = {
  ...PALETTE,
  STR: Object.fromEntries(Object.entries(PALETTE).map(([name, value]) => [
    name, '#' + value.toString(16).padStart(6, '0')
  ]))
};

export const FONT = 'Consolas, monospace';

/**
 * Calls `layout(width, height)` now and on every resize until the scene shuts down.
 */
export function bindResize(scene: Scene, layout: (width: number, height: number) => void) {
  updateView(scene.scale.width, scene.scale.height, scene.scale.scaleMode === Phaser.Scale.EXPAND);
  const handler = (gameSize: Phaser.Structs.Size) => layout(gameSize.width, gameSize.height);
  scene.scale.on(Phaser.Scale.Events.RESIZE, handler);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, handler);
  });
  layout(scene.scale.width, scene.scale.height);
}

function drawButtonBg(g: Graphics, w: number, h: number, color: Color, focused: boolean) {
  g.clear();
  g.fillStyle(focused ? MENU_TONES.FOCUS : MENU_TONES.ROW, 1);
  g.fillRect(-w / 2, -h / 2, w, h);
  g.lineStyle(1, focused ? MENU_TONES.AMBER : 0x514634, 1);
  g.strokeRect(-w / 2, -h / 2, w, h);
  if (color != null) {
    g.fillStyle(color, focused ? 1 : 0.55);
    g.fillRect(-w / 2 + 10, -2, 4, 4);
  }
}

/**
 * Comic button. Pass null as the color to omit the accent square. Returns a Container with helpers:
 * setLabel(text), setColor(color), setFocused(bool), activate().
 */
export function createComicButton(scene: Scene, x: number, y: number, text: string, color: Color, callback?: Handler | null, opts: ButtonOptions = {}): ComicButton {
  const w = opts.width || 380;
  const h = opts.height || 56;
  const container = scene.add.container(x, y) as ComicButton;

  const bg = scene.add.graphics();
  const label = scene.add.text(0, 0, text, {
    fontFamily: FONT,
    fontSize: `${opts.fontSize || 18}px`,
    fontStyle: '800',
    color: opts.textColor || MENU_TONES.STR.IVORY
  }).setOrigin(0.5);

  container.add([bg, label]);
  container.setSize(w, h);
  container.setInteractive({ useHandCursor: true });

  let currentColor = color;
  let focused = false;
  let hoverManaged = false;
  drawButtonBg(bg, w, h, currentColor, focused);

  container.setLabel = (t) => { label.setText(t); return container; };
  container.setColor = (c) => { currentColor = c; drawButtonBg(bg, w, h, currentColor, focused); return container; };
  container.setFocused = (f) => {
    if (f === focused) return container;
    focused = f;
    drawButtonBg(bg, w, h, currentColor, focused);
    // baseScale lets responsive layouts scale buttons without losing the hover pop
    const base = container.baseScale || 1;
    scene.tweens.killTweensOf(container);
    scene.tweens.add({ targets: container, scaleX: base * (f ? 1.05 : 1), scaleY: base * (f ? 1.05 : 1), duration: 100 });
    return container;
  };
  container.activate = () => {
    hoverManaged = false;
    if (callback) callback();
  };

  container.on('pointerover', () => {
    if (container.listenerCount('focusrequest') > 0) {
      container.emit('focusrequest');
    } else if (!focused && container.alpha >= 0.9) {
      hoverManaged = true;
      container.setFocused(true);
    }
  });
  container.on('pointerout', () => {
    if (hoverManaged) {
      hoverManaged = false;
      container.setFocused(false);
    }
  });
  container.on('pointerdown', () => container.activate());

  return container;
}

/**
 * Settings row: "LABEL ........ < VALUE >". Left/right (or clicking the arrows)
 * changes the value; clicking the value or pressing Enter cycles forward.
 *
 * @param {object} opts { label, getText: () => string, onChange: (dir) => void, width }
 */
export function createOptionRow(scene: Scene, x: number, y: number, opts: RowOptions): OptionRow {
  const w = opts.width || 620;
  const h = 50;
  const container = scene.add.container(x, y) as OptionRow;

  const bg = scene.add.graphics();
  const label = scene.add.text(-w / 2 + 22, 0, opts.label, {
    fontFamily: FONT, fontSize: '18px', fontStyle: '800', color: MENU_TONES.STR.MUTED
  }).setOrigin(0, 0.5);

  const value = scene.add.text(w / 2 - 137, 0, '', {
    fontFamily: FONT, fontSize: '17px', fontStyle: '900', color: MENU_TONES.STR.IVORY
  }).setOrigin(0.5);

  const arrowStyle = { fontFamily: FONT, fontSize: '22px', fontStyle: '900', color: MENU_TONES.STR.AMBER };
  const leftArrow = scene.add.text(w / 2 - 252, 0, '◀', arrowStyle).setOrigin(0.5).setInteractive({ useHandCursor: true });
  const rightArrow = scene.add.text(w / 2 - 22, 0, '▶', arrowStyle).setOrigin(0.5).setInteractive({ useHandCursor: true });

  container.add([bg, label, value, leftArrow, rightArrow]);
  container.setSize(w, h);
  container.setInteractive({ useHandCursor: true });

  let focused = false;
  const redraw = () => {
    bg.clear();
    bg.fillStyle(focused ? MENU_TONES.FOCUS : MENU_TONES.ROW, focused ? 0.95 : 0.8);
    bg.fillRect(-w / 2, -h / 2, w, h);
    bg.lineStyle(2, focused ? MENU_TONES.AMBER : MENU_TONES.INK, 1);
    bg.strokeRect(-w / 2, -h / 2, w, h);
    label.setColor(focused ? '#FFFFFF' : MENU_TONES.STR.MUTED);
  };

  container.refresh = () => {
    value.setScale(1).setText(opts.getText());
    const maxValW = 194;
    if (value.width > maxValW) value.setScale(maxValW / value.width);
    return value;
  };
  container.setFocused = (f) => { focused = f; redraw(); return container; };
  container.adjust = (dir) => { opts.onChange(dir); container.refresh(); };
  container.activate = () => container.adjust(1);

  container.on('pointerover', () => container.emit('focusrequest'));
  container.on('pointerdown', () => container.activate());
  leftArrow.on('pointerdown', (_pointer: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); container.adjust(-1); });
  rightArrow.on('pointerdown', (_pointer: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); container.adjust(1); });

  redraw();
  container.refresh();
  return container;
}

/**
 * Vertical menu navigation with keyboard (arrows / WASD / Enter / Space / Esc)
 * and gamepad (D-pad / stick, A = accept, B = back). Mouse hover moves the focus.
 *
 * Items must expose setFocused(bool) and activate(); optionally adjust(dir).
 */
export class MenuNavigator {
  declare scene: Scene;
  declare items: MenuItem[];
  declare index: number;
  declare onBack: Handler | null;
  declare onMove: Handler | null;
  declare columns: number;
  declare enabled: boolean;
  declare stickLock: boolean;
  declare onKey: (event: KeyboardEvent) => void;
  declare onPad: PadHandler | undefined;

  constructor(scene: Scene, items: MenuItem[], { onBack = null, onMove = null, columns = 1 }: NavigationOptions = {}) {
    this.scene = scene;
    this.items = [];
    this.index = 0;
    this.onBack = onBack;
    this.onMove = onMove;
    this.columns = columns;
    this.enabled = true;
    this.stickLock = false;

    this.setItems(items);

    this.onKey = (event) => this.handleKey(event);
    scene.input.keyboard!.on('keydown', this.onKey);

    if (scene.input.gamepad) {
      this.onPad = (_pad, button) => this.handlePadButton(button.index);
      scene.input.gamepad.on('down', this.onPad);
    }

    scene.events.on(Phaser.Scenes.Events.UPDATE, this.pollStick, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  setItems(items: MenuItem[], keepIndex = false) {
    this.items.forEach(it => it.off('focusrequest'));
    this.items = items;
    items.forEach((it, i) => it.on('focusrequest', () => this.focus(i)));
    this.focus(keepIndex ? Math.min(this.index, items.length - 1) : 0, true);
  }

  focus(i: number, silent = false) {
    if (!this.items.length) return;
    const n = this.items.length;
    i = ((i % n) + n) % n;
    if (i !== this.index && !silent && this.onMove) this.onMove();
    this.index = i;
    this.items.forEach((it, j) => it.setFocused(j === i));
  }

  current(): MenuItem | undefined {
    return this.items[this.index];
  }

  move(dir: number) {
    this.focus(this.index + dir);
  }

  horizontal(dir: number) {
    const item = this.current();
    if (item && item.adjust) {
      item.adjust(dir);
      if (this.onMove) this.onMove();
    } else {
      this.move(dir);
    }
  }

  accept() {
    const item = this.current();
    if (item) item.activate();
  }

  back() {
    if (this.onBack) this.onBack();
  }

  handleKey(event: KeyboardEvent) {
    if (!this.enabled || event.repeat || event.isComposing) return;
    if (event.target instanceof HTMLElement && event.target.closest("input, button, dialog")) return;
    switch (event.code) {
      case 'ArrowUp': case 'KeyW':
        this.move(-this.columns); break;
      case 'ArrowDown': case 'KeyS':
        this.move(this.columns); break;
      case 'ArrowLeft': case 'KeyA':
        this.horizontal(-1); break;
      case 'ArrowRight': case 'KeyD':
        this.horizontal(1); break;
      case 'Enter': case 'KeyJ': case 'NumpadEnter':
        this.accept(); break;
      case 'Escape': case 'Backspace':
        this.back(); break;
      default:
        return;
    }
    event.preventDefault?.();
  }

  handlePadButton(index: number) {
    if (!this.enabled) return;
    switch (index) {
      case 12: this.move(-this.columns); break;
      case 13: this.move(this.columns); break;
      case 14: this.horizontal(-1); break;
      case 15: this.horizontal(1); break;
      case 0: this.accept(); break;
      case 1: case 9: this.back(); break;
    }
  }

  /** Analog stick, with a dead zone and one step per push. */
  pollStick() {
    if (!this.enabled) return;
    const pad = this.scene.input.gamepad && this.scene.input.gamepad.pad1;
    if (!pad || pad.axes.length < 2) return;
    const x = pad.axes[0].getValue();
    const y = pad.axes[1].getValue();
    if (this.stickLock) {
      if (Math.abs(x) < 0.25 && Math.abs(y) < 0.25) this.stickLock = false;
      return;
    }
    if (y < -0.6) { this.move(-this.columns); this.stickLock = true; }
    else if (y > 0.6) { this.move(this.columns); this.stickLock = true; }
    else if (x < -0.6) { this.horizontal(-1); this.stickLock = true; }
    else if (x > 0.6) { this.horizontal(1); this.stickLock = true; }
  }

  destroy() {
    this.scene.input.keyboard?.off('keydown', this.onKey);
    if (this.onPad) this.scene.input.gamepad?.off('down', this.onPad);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.pollStick, this);
  }
}

/** Dark translucent full-screen backdrop that follows the viewport. */
export function createBackdrop(scene: Scene, alpha = 0.75) {
  return scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, MENU_TONES.INK, alpha)
    .setOrigin(0)
    .setInteractive(); // Swallows clicks meant for scenes below
}

/** Rounded comic panel drawn into a Graphics, centered at (cx, cy). */
export function drawPanel(g: Graphics, cx: number, cy: number, w: number, h: number, borderColor = 0x514634) {
  g.clear();
  g.fillStyle(MENU_TONES.INK, 0.94);
  g.fillRect(cx - w / 2, cy - h / 2, w, h);
  g.lineStyle(3, borderColor, 1);
  g.strokeRect(cx - w / 2, cy - h / 2, w, h);
}

export function titleText(scene: Scene, x: number, y: number, text: string, size = 44, color = MENU_TONES.STR.IVORY) {
  return scene.add.text(x, y, text, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    fontStyle: '900',
    color,
    stroke: MENU_TONES.STR.INK,
    strokeThickness: Math.max(4, size / 7),
    letterSpacing: 2
  }).setOrigin(0.5);
}
