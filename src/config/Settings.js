/**
 * Urban Escape - Persistent player settings and key bindings (localStorage).
 */
const STORAGE_KEY = 'urbanEscape.settings';

export const TOOL_ACTIONS = ['tool1', 'tool2', 'tool3', 'tool4', 'tool5'];
export const ACTIONS = ['left', 'right', 'jump', 'duck', 'fire', 'reload', 'pause', ...TOOL_ACTIONS];

export const ACTION_LABELS = {
  left: 'Mover izquierda',
  right: 'Mover derecha',
  jump: 'Saltar',
  duck: 'Agacharse',
  fire: 'Disparar',
  reload: 'Recargar',
  pause: 'Pausa',
  tool1: 'Herramienta 1',
  tool2: 'Herramienta 2',
  tool3: 'Herramienta 3',
  tool4: 'Herramienta 4',
  tool5: 'Herramienta 5',
  camera: 'Cámara de mano'
};

export const BINDING_SLOTS = 3;

/** Three slots per action. Values are Phaser KeyCodes names (e.g. 'A', 'LEFT', 'SPACE'). */
const DEFAULT_BINDINGS = {
  left: ['A', 'LEFT', null],
  right: ['D', 'RIGHT', null],
  jump: ['W', 'UP', 'SPACE'],
  duck: ['S', 'DOWN', null],
  fire: ['J', null, null],
  reload: ['R', null, null],
  pause: ['ESC', 'P', null],
  tool1: ['E', null, null],
  tool2: ['Q', null, null],
  tool3: ['C', null, null],
  tool4: ['X', null, null],
  tool5: ['F', null, null],
  camera: ['C', null, null]
};

/** Per-quality visual budgets used by the effects systems. */
export const QUALITY_PRESETS = {
  high:   { ashes: 45, speedLines: 28, ufos: true,  windows: true,  aliens: true,  shortcutParticles: 14 },
  medium: { ashes: 25, speedLines: 16, ufos: true,  windows: true,  aliens: false, shortcutParticles: 8 },
  low:    { ashes: 0,  speedLines: 8,  ufos: false, windows: false, aliens: false, shortcutParticles: 0 }
};

export const QUALITY_LABELS = { high: 'ALTA', medium: 'MEDIA', low: 'BAJA' };

const SETTINGS_VERSION = 3;

const DEFAULTS = {
  version: SETTINGS_VERSION,
  masterVolume: 0.8,
  musicVolume: 0.7,
  sfxVolume: 0.8,
  quality: 'high',
  screenShake: true,
  flashes: true,
  showFps: false,
  handRateHz: 20,
  handDelegate: 'CPU',   // 'CPU' (default, does not compete with the game for the GPU) or 'GPU'
  handSensitivity: 0.14, // Vertical offset (normalized) that triggers duck / jump
  keyBindings: DEFAULT_BINDINGS
};

const clone = (obj) => JSON.parse(JSON.stringify(obj));

class SettingsStore {
  constructor() {
    this.listeners = new Set();
    this.load();
  }

  load() {
    this.data = clone(DEFAULTS);
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        // v1 saved 30 Hz as the default camera rate; the lighter 20 Hz is the new default
        if (!saved.version || saved.version < 2) {
          delete saved.handRateHz;
        }
        // Swap the previous default keys while keeping custom bindings.
        const bindings = saved.keyBindings;
        if ((!saved.version || saved.version < 3) &&
          bindings?.tool3?.[0] === 'X' && bindings.tool4?.[0] === 'C') {
          bindings.tool3[0] = 'C';
          bindings.tool4[0] = 'X';
        }
        Object.assign(this.data, saved);
        this.data.version = SETTINGS_VERSION;
        // Merge bindings so new actions keep their defaults
        this.data.keyBindings = { ...clone(DEFAULT_BINDINGS), ...(saved.keyBindings || {}) };
        const used = new Set(ACTIONS.filter(action => saved.keyBindings?.[action])
          .flatMap(action => saved.keyBindings[action]));
        const newActions = ['fire', 'reload', ...TOOL_ACTIONS];
        for (const action of newActions) {
          if (saved.keyBindings?.[action]) continue;
          const candidates = [DEFAULT_BINDINGS[action][0], ...'KLTYUIOGHBNMVZ'];
          const key = candidates.find(name => !used.has(name)) ?? null;
          this.data.keyBindings[action] = [key, null, null];
          used.add(key);
        }
      }
    } catch (e) {
      console.warn('[Settings] Could not read saved settings:', e);
    }
    if (!QUALITY_PRESETS[this.data.quality]) this.data.quality = 'high';
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('[Settings] Could not save settings:', e);
    }
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.data[key] = value;
    this.save();
    this.listeners.forEach(fn => fn(key, value));
  }

  /** Subscribe to changes; returns an unsubscribe function. */
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get quality() {
    return QUALITY_PRESETS[this.data.quality];
  }

  getBindings(action) {
    const list = this.data.keyBindings[action] || [];
    return Array.from({ length: BINDING_SLOTS }, (_, i) => list[i] ?? null);
  }

  /**
   * Assigns a key to an action slot. If another action already uses it,
   * that slot receives the key previously held here (swap).
   * @returns {string|null} Label of the action that lost / swapped the key, if any.
   */
  bindKey(action, slot, keyName) {
    const bindings = { ...this.data.keyBindings };
    for (const a of ACTIONS) bindings[a] = this.getBindings(a);
    const previous = bindings[action][slot];
    let conflict = null;

    for (const other of ACTIONS) {
      bindings[other].forEach((k, i) => {
        if (k === keyName && !(other === action && i === slot)) {
          bindings[other][i] = previous;
          conflict = other;
        }
      });
    }

    bindings[action][slot] = keyName;
    this.set('keyBindings', bindings);
    return conflict;
  }

  resetBindings() {
    this.set('keyBindings', clone(DEFAULT_BINDINGS));
  }

  /** Restores audio / graphics / camera defaults. Key bindings are kept (they have their own reset). */
  resetAll() {
    const bindings = this.data.keyBindings;
    this.data = clone(DEFAULTS);
    this.data.keyBindings = bindings;
    this.save();
    Object.keys(this.data).forEach(k => this.listeners.forEach(fn => fn(k, this.data[k])));
  }
}

export const settings = new SettingsStore();

/** Human-readable key name for UI. */
export function keyLabel(keyName) {
  if (!keyName) return '—';
  const map = {
    LEFT: '←', RIGHT: '→', UP: '↑', DOWN: '↓',
    SPACE: 'ESPACIO', ESC: 'ESC', ENTER: 'ENTER', SHIFT: 'SHIFT',
    CTRL: 'CTRL', ALT: 'ALT', TAB: 'TAB', BACKSPACE: 'BORRAR'
  };
  return map[keyName] || keyName.replace(/_/g, ' ');
}
