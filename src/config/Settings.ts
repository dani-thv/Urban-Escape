import { SaveService } from '@core/SaveService';
/**
 * Urban Escape - Persistent player settings and key bindings (SaveService).
 */
const STORAGE_KEY = 'urbanEscape.settings';

export const TOOL_ACTIONS = ['tool1', 'tool2', 'tool3', 'tool4', 'tool5'] as const;
export const ACTIONS = ['left', 'right', 'jump', 'duck', 'fire', 'reload', 'pause', ...TOOL_ACTIONS] as const;

type Action = typeof ACTIONS[number];
type KeyName = string | null;
type KeyBindings = Record<Action, KeyName[]>;

export const ACTION_LABELS: Record<Action, string> = {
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
};

export const BINDING_SLOTS = 3;

/** Three slots per action. Values are Phaser KeyCodes names (e.g. 'A', 'LEFT', 'SPACE'). */
const DEFAULT_BINDINGS: KeyBindings = {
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
};

/** Per-quality visual budgets used by the effects systems. */
export const QUALITY_PRESETS = {
  high:   { ashes: 45, speedLines: 28, ufos: true,  windows: true,  aliens: true,  shortcutParticles: 14 },
  medium: { ashes: 25, speedLines: 16, ufos: true,  windows: true,  aliens: false, shortcutParticles: 8 },
  low:    { ashes: 0,  speedLines: 8,  ufos: false, windows: false, aliens: false, shortcutParticles: 0 }
};

export const QUALITY_LABELS = { high: 'ALTA', medium: 'MEDIA', low: 'BAJA' };

const SETTINGS_VERSION = 4;

interface SettingsData {
  version: number;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muteOnBlur: boolean;
  brightness: number;
  quality: keyof typeof QUALITY_PRESETS;
  screenShake: boolean;
  flashes: boolean;
  showFps: boolean;
  showNowPlayingMenu: boolean;
  showNowPlayingGame: boolean;
  pauseOnBlur: boolean;
  keyBindings: KeyBindings;
}

type SavedSettings = Partial<Omit<SettingsData, 'keyBindings'>> & {
  keyBindings?: Partial<KeyBindings>;
};
type SettingsListener = (key: keyof SettingsData, value: SettingsData[keyof SettingsData]) => void;

const DEFAULTS: SettingsData = {
  version: SETTINGS_VERSION,
  masterVolume: 0.8,
  musicVolume: 0.7,
  sfxVolume: 0.8,
  muteOnBlur: true,
  brightness: 1.0,
  quality: 'high',
  screenShake: true,
  flashes: true,
  showFps: false,
  showNowPlayingMenu: true,
  showNowPlayingGame: true,
  pauseOnBlur: true,
  keyBindings: DEFAULT_BINDINGS
};

const clone = <T>(obj: T): T => JSON.parse(JSON.stringify(obj));

class SettingsStore {
  private readonly listeners = new Set<SettingsListener>();
  private data!: SettingsData;

  constructor() {
    this.load();
  }

  load() {
    this.data = clone(DEFAULTS);
    try {
      const raw = SaveService.get(STORAGE_KEY, '');
      if (raw) {
        const saved: SavedSettings = JSON.parse(raw);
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
        const used = new Set(ACTIONS.flatMap(action => bindings?.[action] || []));
        const newActions = ['fire', 'reload', ...TOOL_ACTIONS] as const;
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
    if (typeof this.data.brightness !== 'number' || !Number.isFinite(this.data.brightness)) {
      this.data.brightness = 1.0;
    } else {
      this.data.brightness = Math.max(0.7, Math.min(1.3, Math.round(this.data.brightness * 20) / 20));
    }
  }

  save() {
    try {
      SaveService.set(STORAGE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('[Settings] Could not save settings:', e);
    }
  }

  get<K extends keyof SettingsData>(key: K): SettingsData[K] {
    return this.data[key];
  }

  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void {
    this.data[key] = value;
    this.save();
    this.listeners.forEach(fn => fn(key, value));
  }

  /** Subscribe to changes; returns an unsubscribe function. */
  onChange(fn: SettingsListener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get quality() {
    return QUALITY_PRESETS[this.data.quality];
  }

  getBindings(action: Action) {
    const list = this.data.keyBindings[action] || [];
    return Array.from({ length: BINDING_SLOTS }, (_, i) => list[i] ?? null);
  }

  /**
   * Assigns a key to an action slot. If another action already uses it,
   * that slot receives the key previously held here (swap).
   * @returns {string|null} Label of the action that lost / swapped the key, if any.
   */
  bindKey(action: Action, slot: number, keyName: KeyName): Action | null {
    const bindings = { ...this.data.keyBindings };
    for (const a of ACTIONS) bindings[a] = this.getBindings(a);
    const previous = bindings[action][slot];
    let conflict: Action | null = null;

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

  /** Restores audio / graphics defaults. Key bindings are kept (they have their own reset). */
  resetAll() {
    const bindings = this.data.keyBindings;
    this.data = clone(DEFAULTS);
    this.data.keyBindings = bindings;
    this.save();
    (Object.keys(this.data) as (keyof SettingsData)[])
      .forEach(key => this.listeners.forEach(fn => fn(key, this.data[key])));
  }
}

export const settings = new SettingsStore();

/** Human-readable key name for UI. */
export function keyLabel(keyName: KeyName | undefined) {
  if (!keyName) return '—';
  const map: Record<string, string> = {
    LEFT: '←', RIGHT: '→', UP: '↑', DOWN: '↓',
    SPACE: 'ESPACIO', ESC: 'ESC', ENTER: 'ENTER', SHIFT: 'SHIFT',
    CTRL: 'CTRL', ALT: 'ALT', TAB: 'TAB', BACKSPACE: 'BORRAR'
  };
  return map[keyName] || keyName.replace(/_/g, ' ');
}
