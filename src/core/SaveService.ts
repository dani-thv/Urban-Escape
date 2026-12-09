type SaveData = Record<string, unknown>;

const BROWSER_KEY = 'urbanEscape.saveData';
const legacyKeys = [
  'urbanEscape.settings',
  'urbanEscape.achievements.v1',
  'urbanEscape.almanac.v1',
  'urbanEscape.profile.v1',
  'urbanEscape.tutorialCompleted.v1',
  'urbanEscape.bestDistance',
  'urbanEscape.bestCycle',
  'urbanEscape.bestBosses',
  'urbanEscape.nightmareUnlocked.v1',
  'urbanEscape.nightmareBestDistance',
  'urbanEscape.nightmareBestCycle',
  'urbanEscape.nightmareBestBosses'
];

function copy<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return value === undefined ? value : JSON.parse(JSON.stringify(value)) as T;
}

function readLegacy(): SaveData {
  const data: SaveData = {};
  for (const key of legacyKeys) {
    const value = localStorage.getItem(key);
    if (value !== null) data[key] = value;
  }
  return data;
}

class SaveStore {
  private cache = new Map<string, unknown>();
  private initPromise?: Promise<void>;
  private initialized = false;
  private changed = new Set<string>();

  init(): Promise<void> {
    return this.initPromise ??= this.load();
  }

  private async load(): Promise<void> {
    let data: SaveData | null = null;
    try {
      const raw = localStorage.getItem(BROWSER_KEY);
      const saved = raw === null ? null : JSON.parse(raw);
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) data = saved;
    } catch (error) {
      console.warn('Could not read save data', error);
    }
    const needsMigration = data === null;
    if (needsMigration) {
      try {
        data = readLegacy();
      } catch (error) {
        console.warn('Could not read legacy save data', error);
      }
    }
    for (const [key, value] of Object.entries(data ?? {})) {
      if (!this.changed.has(key)) this.cache.set(key, value);
    }
    if (this.changed.size || (needsMigration && this.cache.size)) this.persist();
    this.changed.clear();
    this.initialized = true;
  }

  get<T>(key: string, fallback: T): T {
    return this.cache.has(key) ? copy(this.cache.get(key)) as T : fallback;
  }

  set<T>(key: string, value: T): void {
    this.cache.set(key, copy(value));
    this.saveChange(key);
  }

  remove(key: string): void {
    this.cache.delete(key);
    this.saveChange(key);
  }

  /** Wipes all run progress (records, almanac, achievements, tutorial) while keeping settings intact. */
  clearProgress(): void {
    for (const key of legacyKeys) {
      if (key === 'urbanEscape.settings') continue;
      this.cache.delete(key);
      this.changed.add(key);
    }
    this.persist();
  }

  private saveChange(key: string): void {
    if (this.initialized) {
      this.persist();
    } else {
      this.changed.add(key);
      void this.init();
    }
  }

  private persist(): void {
    const snapshot = Object.fromEntries(this.cache);
    try {
      localStorage.setItem(BROWSER_KEY, JSON.stringify(snapshot));
    } catch (error) {
      console.warn('Could not write save data', error);
    }
  }
}

export const SaveService = new SaveStore();
