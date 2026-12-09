import { SaveService } from '@core/SaveService';
import { Achievements } from '@systems/progression/Achievements';

export const PROFILE_STORAGE_KEY = 'urbanEscape.profile.v1';

export * from './SurvivorAppearance';
import {
  BODY_TYPES, SKIN_TONES, TOP_STYLES, COAT_STYLES, SHIRT_COLORS, BOTTOM_STYLES,
  BOTTOM_COLORS, HAIR_STYLES, HAIR_COLORS, HEADGEAR_OPTIONS, sanitizeProfileName,
  type SurvivorAppearance
} from './SurvivorAppearance';

export interface CareerStats {
  totalKills: number;
  killsByType: { mauler: number; ember: number; wing: number; cocoon: number };
  bossesDefeated: number;
  tunnelsEscaped: number;
  shotsFired: number;
  totalTimeSeconds: number;
}

interface ProfileData {
  version: number;
  appearance: SurvivorAppearance;
  stats: CareerStats;
}

export interface SurvivorRank {
  title: string;
  color: string;
  minMeters: number;
  nextMeters: number | null;
}

const RANKS: SurvivorRank[] = [
  { title: 'PERDIDO',              color: '#8f887a', minMeters: 0,     nextMeters: 1500 },
  { title: 'FUGITIVO',             color: '#c9bfa8', minMeters: 1500,  nextMeters: 4000 },
  { title: 'PERSEGUIDO',           color: '#d4a659', minMeters: 4000,  nextMeters: 8000 },
  { title: 'SOBREVIVIENTE',        color: '#e08b46', minMeters: 8000,  nextMeters: 15000 },
  { title: 'INQUEBRANTABLE',       color: '#d9573b', minMeters: 15000, nextMeters: 30000 },
  { title: 'LEYENDA DEL ASFALTO',  color: '#e3c278', minMeters: 30000, nextMeters: null }
];

export function getSurvivorRank(bestMeters: number): SurvivorRank {
  let current = RANKS[0];
  for (const r of RANKS) {
    if (bestMeters >= r.minMeters) current = r;
  }
  return current;
}

function defaultAppearance(): SurvivorAppearance {
  return {
    name: 'SUJETO-04',
    bodyType: 'masc',
    skinTone: 'light',
    topStyle: 'trench',
    coatStyle: 'ash',
    shirtColor: 'smoke',
    bottomStyle: 'pants',
    bottomColor: 'charcoal',
    hairStyle: 'short',
    hairColor: 'black',
    headgear: 'none'
  };
}

function defaultStats(): CareerStats {
  return {
    totalKills: 0,
    killsByType: { mauler: 0, ember: 0, wing: 0, cocoon: 0 },
    bossesDefeated: 0,
    tunnelsEscaped: 0,
    shotsFired: 0,
    totalTimeSeconds: 0
  };
}

class PlayerProfileStore {
  private data: ProfileData = { version: 1, appearance: defaultAppearance(), stats: defaultStats() };

  private appearanceListeners = new Set<() => void>();

  onAppearanceChanged(listener: () => void) {
    this.appearanceListeners.add(listener);
  }

  constructor() {
    this.load();
  }

  load() {
    this.data = { version: 1, appearance: defaultAppearance(), stats: defaultStats() };
    try {
      const raw = SaveService.get(PROFILE_STORAGE_KEY, '');
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<ProfileData>;
      if (saved.appearance) {
        const a = saved.appearance as Partial<SurvivorAppearance> & { callsign?: string };
        if (typeof a.name === 'string' && a.name.trim()) this.data.appearance.name = sanitizeProfileName(a.name);
        else if (typeof a.callsign === 'string' && a.callsign.trim()) this.data.appearance.name = sanitizeProfileName(a.callsign);
        if (a.bodyType && BODY_TYPES.some(b => b.id === a.bodyType)) this.data.appearance.bodyType = a.bodyType;
        if (a.skinTone && SKIN_TONES.some(t => t.id === a.skinTone)) this.data.appearance.skinTone = a.skinTone;
        if (a.topStyle && TOP_STYLES.some(t => t.id === a.topStyle)) this.data.appearance.topStyle = a.topStyle;
        if (a.coatStyle && COAT_STYLES.some(c => c.id === a.coatStyle)) this.data.appearance.coatStyle = a.coatStyle;
        if (a.shirtColor && SHIRT_COLORS.some(s => s.id === a.shirtColor)) this.data.appearance.shirtColor = a.shirtColor;
        if (a.bottomStyle && BOTTOM_STYLES.some(b => b.id === a.bottomStyle)) this.data.appearance.bottomStyle = a.bottomStyle;
        if (a.bottomColor && BOTTOM_COLORS.some(b => b.id === a.bottomColor)) this.data.appearance.bottomColor = a.bottomColor;
        if (a.hairStyle && HAIR_STYLES.some(h => h.id === a.hairStyle)) this.data.appearance.hairStyle = a.hairStyle;
        if (a.hairColor && HAIR_COLORS.some(h => h.id === a.hairColor)) this.data.appearance.hairColor = a.hairColor;
        if (a.headgear && HEADGEAR_OPTIONS.some(g => g.id === a.headgear)) this.data.appearance.headgear = a.headgear;
      }
      if (saved.stats) {
        const s = saved.stats;
        this.data.stats.totalKills = Math.max(0, Number(s.totalKills) || 0);
        this.data.stats.bossesDefeated = Math.max(0, Number(s.bossesDefeated) || 0);
        this.data.stats.tunnelsEscaped = Math.max(0, Number(s.tunnelsEscaped) || 0);
        this.data.stats.shotsFired = Math.max(0, Number(s.shotsFired) || 0);
        this.data.stats.totalTimeSeconds = Math.max(0, Number(s.totalTimeSeconds) || 0);
        if (s.killsByType) {
          this.data.stats.killsByType.mauler = Math.max(0, Number(s.killsByType.mauler) || 0);
          this.data.stats.killsByType.ember = Math.max(0, Number(s.killsByType.ember) || 0);
          this.data.stats.killsByType.wing = Math.max(0, Number(s.killsByType.wing) || 0);
          this.data.stats.killsByType.cocoon = Math.max(0, Number(s.killsByType.cocoon) || 0);
        }
      }
    } catch {
      // ignore corrupted profile
    }
  }

  private save() {
    try {
      SaveService.set(PROFILE_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore
    }
  }

  getAppearance(): SurvivorAppearance {
    return { ...this.data.appearance };
  }

  setAppearance<K extends keyof SurvivorAppearance>(key: K, value: SurvivorAppearance[K]) {
    this.data.appearance[key] = value;
    this.save();
    Achievements.notify('profile_customized', {});
    this.appearanceListeners.forEach(listener => listener());
  }

  resetAppearance() {
    this.data.appearance = defaultAppearance();
    this.save();
    this.appearanceListeners.forEach(listener => listener());
  }

  getStats(): CareerStats {
    return {
      ...this.data.stats,
      killsByType: { ...this.data.stats.killsByType }
    };
  }

  recordKill(id: 'mauler' | 'ember' | 'wing' | 'cocoon') {
    this.data.stats.totalKills += 1;
    this.data.stats.killsByType[id] += 1;
    this.save();
    Achievements.notify('enemy_killed', { id, count: this.data.stats.totalKills });
  }

  recordBossDefeat() {
    this.data.stats.bossesDefeated += 1;
    this.save();
  }

  recordTunnelEscape() {
    this.data.stats.tunnelsEscaped += 1;
    this.save();
  }

  recordShot() {
    this.data.stats.shotsFired += 1;
    this.save();
  }

  recordRunTime(seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    this.data.stats.totalTimeSeconds += seconds;
    this.save();
  }
}

export const PlayerProfile = new PlayerProfileStore();
