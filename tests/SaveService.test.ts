import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const saveKey = 'urbanEscape.saveData';

let stored: Map<string, string>;
let getItem: ReturnType<typeof vi.fn<(key: string) => string | null>>;
let setItem: ReturnType<typeof vi.fn<(key: string, value: string) => void>>;

async function loadService() {
  const { SaveService } = await import('@core/SaveService');
  await SaveService.init();
  return SaveService;
}

beforeEach(() => {
  vi.resetModules();
  stored = new Map();
  getItem = vi.fn(key => stored.get(key) ?? null);
  setItem = vi.fn((key, value) => { stored.set(key, value); });
  vi.stubGlobal('localStorage', { getItem, setItem });
  vi.stubGlobal('window', {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('SaveService', () => {
  it('reads saved values and uses the fallback only for missing keys', async () => {
    stored.set(saveKey, JSON.stringify({ score: 0, active: false, selection: null }));
    const service = await loadService();

    expect(service.get('score', 10)).toBe(0);
    expect(service.get('active', true)).toBe(false);
    expect(service.get('selection', 'default')).toBeNull();
    expect(service.get('missing', 10)).toBe(10);
  });

  it('persists writes and removals across initialization', async () => {
    const service = await loadService();
    service.set('run', { cycle: 3 });
    service.set('obsolete', true);
    service.remove('obsolete');

    expect(JSON.parse(stored.get(saveKey) ?? '{}')).toEqual({ run: { cycle: 3 } });
    vi.resetModules();
    const reloaded = await loadService();
    expect(reloaded.get('run', { cycle: 1 })).toEqual({ cycle: 3 });
    expect(reloaded.get('obsolete', false)).toBe(false);
  });

  it('imports a legacy record when the consolidated save is absent', async () => {
    stored.set('urbanEscape.bestDistance', '2400');
    const service = await loadService();

    expect(service.get('urbanEscape.bestDistance', '')).toBe('2400');
    expect(JSON.parse(stored.get(saveKey) ?? '{}')).toEqual({
      'urbanEscape.bestDistance': '2400'
    });
  });

  it('uses fallbacks for corrupt data and keeps writes in memory when storage fails', async () => {
    stored.set(saveKey, '{corrupt');
    setItem.mockImplementation(() => { throw new Error('Storage unavailable'); });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const service = await loadService();

    expect(service.get('score', 5)).toBe(5);
    service.set('score', 12);
    expect(service.get('score', 5)).toBe(12);
    expect(warn).toHaveBeenCalledTimes(2);
  });

});
