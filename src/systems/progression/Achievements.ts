import type Phaser from 'phaser';
import { ACHIEVEMENTS_LIST, ALL_TOOL_IDS, ALL_TRACK_IDS, DEATH_CAUSES, type AchievementStats } from './achievementsCatalog';

import { EventBus } from '@core/EventBus';
import { SaveService } from '@core/SaveService';
/**
 * Escape LNX - Declarative Achievements system with versioned save data
 * persistence, automatic death-collector meta-achievement, per-run tracking,
 * and Steam-style toast notifications.
 *
 * Definición de "SUERTUDO":
 * El juego ya cuenta con la pasiva `luck` (RunUpgrades.levels.luck, máx. nivel 3 = +54% suerte)
 * y con la pistola dorada (25% de probabilidad al iniciar partida en Pistol.js).
 * "SUERTUDO" se desbloquea al alcanzar el nivel máximo de Suerte (nivel 3) en una partida,
 * o bien combinando Suerte nivel 2+ mientras llevas la pistola dorada.
 */
import { achievementToast } from '@ui/common/AchievementToast';

export { ACHIEVEMENTS_LIST, ALL_TOOL_IDS, DEATH_CAUSES };

const STORAGE_KEY = 'urbanEscape.achievements.v1';
const STORAGE_VERSION = 1;

const BY_ID = Object.fromEntries(ACHIEVEMENTS_LIST.map(a => [a.id, a]));
const BY_DEATH_CAUSE = Object.fromEntries(
  ACHIEVEMENTS_LIST.filter(a => a.deathCause).map(a => [a.deathCause, a.id])
);

interface AchievementsData {
  version: number;
  unlocked: Partial<Record<string, number>>;
  stats: AchievementStats & { bestDistanceSeen: number };
}

interface RunProgress {
  shotsFired: number;
  drinksCollected: number;
  damageTaken: number;
  toolsActivated: number;
  tunnelsEscaped: number;
  cardsChosen: number;
  kills: number;
  cocoonKills: number;
  golden: boolean;
  nightmare: boolean;
  bossDefeated: boolean;
  maxMetersReported: number;
}

type AchievementEvent = 'run_start' | 'distance' | 'shot_fired' | 'drink_collected' |
  'damage_taken' | 'underground_escaped' | 'boss_defeated' | 'tool_used' | 'scrap_phased' |
  'jump_over_car' | 'anchor_escape' | 'hammer_demolish' | 'card_chosen' | 'reroll_used' |
  'offer_timeout' | 'death' | 'run_end' | 'almanac_progress' | 'track_heard' | 'profile_customized' | 'enemy_killed';

interface AchievementPayload {
  tutorial?: boolean;
  golden?: boolean;
  nightmare?: boolean;
  meters?: number;
  health?: number;
  id?: string;
  upgrades?: { tools: unknown[]; levels?: { luck?: number } };
  card?: { id: string; isMaxToolLevel?: boolean };
  allToolsMaxed?: boolean;
  remaining?: number;
  cause?: string;
  time?: number;
  distance?: number;
  previousBest?: number;
  isRecord?: boolean;
  unlocked?: number;
  total?: number;
  cycle?: number;
  count?: number;
}

interface SavedAchievements {
  unlocked?: Record<string, unknown>;
  stats?: Partial<Record<keyof AchievementsData['stats'], unknown>>;
}

function defaultData(): AchievementsData {
  return {
    version: STORAGE_VERSION,
    unlocked: {},
    stats: {
      runsPlayed: 0,
      totalDistance: 0,
      bestDistanceSeen: 0,
      deathCauses: [],
      toolsUsed: [],
      weaponsEquipped: [],
      tracksHeard: [],
      totalKills: 0,
      hammerDemolitions: 0,
      almanacUnlocked: 0,
      almanacTotal: 28
    }
  };
}

class AchievementsStore {
  private data: AchievementsData;
  private run: RunProgress | null;

  constructor() {
    this.data = defaultData();
    this.run = null;
    this.load();
  }

  load() {
    this.data = defaultData();
    try {
      const raw = SaveService.get(STORAGE_KEY, '');
      if (!raw) return;
      const saved: SavedAchievements | null = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;
      if (saved.unlocked && typeof saved.unlocked === 'object') {
        for (const [id, ts] of Object.entries(saved.unlocked)) {
          if (BY_ID[id]) this.data.unlocked[id] = Number(ts) || Date.now();
        }
      }
      if (saved.stats && typeof saved.stats === 'object') {
        const s = saved.stats;
        this.data.stats.runsPlayed = Math.max(0, Number(s.runsPlayed) || 0);
        this.data.stats.totalDistance = Math.max(0, Number(s.totalDistance) || 0);
        this.data.stats.bestDistanceSeen = Math.max(0, Number(s.bestDistanceSeen) || 0);
        this.data.stats.hammerDemolitions = Math.max(0, Number(s.hammerDemolitions) || 0);
        this.data.stats.totalKills = Math.max(0, Number(s.totalKills) || 0);
        this.data.stats.almanacUnlocked = Math.max(0, Number(s.almanacUnlocked) || 0);
        this.data.stats.almanacTotal = Math.max(1, Number(s.almanacTotal) || 27);
        if (Array.isArray(s.deathCauses)) {
          this.data.stats.deathCauses = [...new Set(s.deathCauses.filter((c): c is string => typeof c === 'string' && DEATH_CAUSES.includes(c)))];
        }
        if (Array.isArray(s.toolsUsed)) {
          this.data.stats.toolsUsed = [...new Set(s.toolsUsed.filter((t): t is string => typeof t === 'string' && ALL_TOOL_IDS.includes(t)))];
        }
        if (Array.isArray(s.weaponsEquipped)) {
          this.data.stats.weaponsEquipped = [...new Set(s.weaponsEquipped.filter(w => w === 'smg' || w === 'shotgun'))];
        }
        if (Array.isArray(s.tracksHeard)) {
          this.data.stats.tracksHeard = [...new Set(s.tracksHeard.filter((t): t is string => typeof t === 'string' && ALL_TRACK_IDS.includes(t)))];
        }
      }
    } catch (e) {
      console.warn('[Achievements] Could not read saved progress, resetting safely:', e);
      this.data = defaultData();
    }
  }

  save() {
    try {
      SaveService.set(STORAGE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('[Achievements] Could not save progress:', e);
    }
  }

  isUnlocked(id: string) {
    return Boolean(this.data.unlocked[id]);
  }

  getUnlockedCount() {
    return Object.keys(this.data.unlocked).length;
  }

  getTotalCount() {
    return ACHIEVEMENTS_LIST.length;
  }

  getLifetimeStats() {
    return {
      runsPlayed: this.data.stats.runsPlayed,
      totalDistance: this.data.stats.totalDistance
    };
  }

  getAll() {
    return ACHIEVEMENTS_LIST.map(item => ({
      ...item,
      unlocked: this.isUnlocked(item.id),
      unlockedAt: this.data.unlocked[item.id] || null,
      progressInfo: item.progress ? item.progress(this.data.stats) : null
    }));
  }

  unlock(id: string) {
    const item = BY_ID[id];
    if (!item || this.data.unlocked[id]) return false;
    this.data.unlocked[id] = Date.now();
    this.save();
    achievementToast.enqueue(item);
    return true;
  }

  /**
   * Central event hook called from minimal points across the game.
   * Ignores tutorial runs when `data.tutorial` is truthy.
   */
  notify(event: AchievementEvent, data: AchievementPayload = {}) {
    if (data?.tutorial) return;

    switch (event) {
      case 'run_start': {
        this.run = {
          shotsFired: 0,
          drinksCollected: 0,
          damageTaken: 0,
          toolsActivated: 0,
          tunnelsEscaped: 0,
          cardsChosen: 0,
          kills: 0,
          cocoonKills: 0,
          golden: Boolean(data.golden),
          nightmare: Boolean(data.nightmare),
          bossDefeated: false,
          maxMetersReported: 0
        };
        if (data.golden) this.unlock('golden_pistol');
        if (data.nightmare) this.unlock('nightmare_enter');
        break;
      }

      case 'distance': {
        const meters = Math.floor(data.meters || 0);
        if (this.run) {
          const delta = Math.max(0, meters - this.run.maxMetersReported);
          if (delta > 0) {
            this.run.maxMetersReported = meters;
            this.data.stats.totalDistance += delta;
            if (this.data.stats.totalDistance >= 50000) this.unlock('total_dist_50k');
            if (this.data.stats.totalDistance >= 150000) this.unlock('total_dist_150k');
          }
        }
        if (meters >= 1000) {
          this.unlock('dist_1000');
          if (this.run && this.run.shotsFired === 0) this.unlock('pacifist_1000');
        }
        if (meters >= 2500) {
          if (this.run && this.run.drinksCollected === 0) this.unlock('no_drinks_2500');
          if (this.run?.nightmare) this.unlock('nightmare_2500');
        }
        if (meters >= 3000 && this.run && this.run.shotsFired === 0) {
          this.unlock('pacifist_3000');
        }
        if (meters >= 5000) {
          this.unlock('dist_5000');
          if (this.run && this.run.damageTaken === 0) this.unlock('no_hit_5000');
          if (this.run && this.run.toolsActivated === 0) this.unlock('no_tools_5000');
          if (this.run?.nightmare) this.unlock('nightmare_5000');
        }
        if (meters >= 10000) this.unlock('dist_10000');
        if (meters >= 12000 && this.run?.bossDefeated) this.unlock('dist_12000');
        if (meters >= 100000 && this.run?.nightmare) this.unlock('touch_grass');
        break;
      }

      case 'shot_fired': {
        if (this.run) {
          this.run.shotsFired++;
          if (this.run.shotsFired >= 150) this.unlock('trigger_happy');
        }
        break;
      }

      case 'drink_collected': {
        if (this.run) this.run.drinksCollected++;
        break;
      }

      case 'damage_taken': {
        if (this.run) {
          this.run.damageTaken++;
          if (this.run.damageTaken >= 10) this.unlock('tank_survivor');
        }
        const hp = Math.round(data.health ?? 0);
        if (hp === 1) this.unlock('close_call_1hp');
        break;
      }

      case 'underground_escaped': {
        this.unlock('underground_survivor');
        if (this.run) {
          this.run.tunnelsEscaped++;
          if (this.run.tunnelsEscaped >= 3) this.unlock('survivor_3_tunnels');
        }
        break;
      }

      case 'boss_defeated': {
        if (this.run) this.run.bossDefeated = true;
        this.unlock('boss_slayer');
        if ((data.count ?? 0) >= 2) this.unlock('boss_cycle_2');
        if (this.run) {
          if (this.run.nightmare) {
            this.unlock('nightmare_boss');
            if (this.run.damageTaken === 0) this.unlock('nightmare_no_hit_boss');
          } else if (this.run.damageTaken === 0) {
            this.unlock('no_hit_boss_normal');
          }
        }
        break;
      }

      case 'tool_used': {
        const id = data.id;
        if (this.run) this.run.toolsActivated++;
        if (id === 'strength') this.unlock('humero_enjoyer');
        if (id !== undefined && ALL_TOOL_IDS.includes(id) && !this.data.stats.toolsUsed.includes(id)) {
          this.data.stats.toolsUsed.push(id);
          this.save();
          if (this.data.stats.toolsUsed.length >= ALL_TOOL_IDS.length) {
            this.unlock('all_tools_used');
          }
        }
        break;
      }

      case 'scrap_phased': {
        this.unlock('phase_scrap');
        break;
      }

      case 'jump_over_car': {
        this.unlock('jump_over_car');
        break;
      }

      case 'anchor_escape': {
        this.unlock('anchor_escape');
        break;
      }

      case 'hammer_demolish': {
        this.data.stats.hammerDemolitions++;
        this.save();
        if (this.data.stats.hammerDemolitions >= 10) this.unlock('hammer_time');
        break;
      }

      case 'card_chosen': {
        const { upgrades, card } = data;
        if (this.run) {
          this.run.cardsChosen++;
          if (this.run.cardsChosen >= 12) this.unlock('full_pockets');
        }
        if (upgrades) {
          if (upgrades.tools.every(Boolean)) this.unlock('full_belt');
          const luckLevel = upgrades.levels?.luck ?? 0;
          if (luckLevel >= 3 || (luckLevel >= 2 && this.run?.golden)) {
            this.unlock('suertudo');
          }
        }
        if (card?.isMaxToolLevel) this.unlock('max_tool');
        if (data.allToolsMaxed) this.unlock('all_tools_maxed');
        if (card?.id === 'smg' || card?.id === 'shotgun') {
          if (!this.data.stats.weaponsEquipped.includes(card.id)) {
            this.data.stats.weaponsEquipped.push(card.id);
            this.save();
            if (this.data.stats.weaponsEquipped.length >= 2) this.unlock('arsenal_swap');
          }
        }
        break;
      }

      case 'reroll_used': {
        if (data.remaining === 0) this.unlock('no_rerolls_left');
        break;
      }

      case 'offer_timeout': {
        this.unlock('indecisive');
        break;
      }

      case 'death': {
        const cause = data.cause;
        if (cause && DEATH_CAUSES.includes(cause)) {
          const achId = BY_DEATH_CAUSE[cause];
          if (achId) this.unlock(achId);
          if (!this.data.stats.deathCauses.includes(cause)) {
            this.data.stats.deathCauses.push(cause);
            this.save();
          }
          if (this.data.stats.deathCauses.length >= DEATH_CAUSES.length) {
            this.unlock('death_collector');
          }
        }
        if ((data.time ?? Infinity) < 10) {
          this.unlock('speed_death');
        }
        if (this.run?.nightmare && (data.time ?? Infinity) < 15) {
          this.unlock('speed_death_nightmare');
        }
        break;
      }

      case 'run_end': {
        this.data.stats.runsPlayed++;
        if (data.distance) {
          const delta = Math.max(0, Math.floor(data.distance) - (this.run?.maxMetersReported || 0));
          this.data.stats.totalDistance += delta;
        }
        this.save();
        if (this.data.stats.runsPlayed >= 10) this.unlock('runs_10');
        if (this.data.stats.runsPlayed >= 50) this.unlock('runs_50');
        if (this.data.stats.runsPlayed >= 100) this.unlock('runs_100');
        if (this.data.stats.totalDistance >= 50000) this.unlock('total_dist_50k');
        if (this.data.stats.totalDistance >= 150000) this.unlock('total_dist_150k');
        if (data.isRecord && (data.previousBest ?? 0) > 0) {
          this.unlock('first_record');
        }
        this.run = null;
        break;
      }

      case 'almanac_progress': {
        this.data.stats.almanacUnlocked = data.unlocked ?? 0;
        this.data.stats.almanacTotal = data.total ?? 27;
        this.save();
        if ((data.total ?? 0) > 0 && data.unlocked! >= data.total!) {
          this.unlock('almanac_complete');
        }
        break;
      }

      case 'track_heard': {
        const id = data.id;
        if (id && ALL_TRACK_IDS.includes(id) && !this.data.stats.tracksHeard.includes(id)) {
          this.data.stats.tracksHeard.push(id);
          this.save();
          if (this.data.stats.tracksHeard.length >= ALL_TRACK_IDS.length) {
            this.unlock('music_connoisseur');
          }
        }
        break;
      }

      case 'profile_customized': {
        this.unlock('custom_skin');
        break;
      }

      case 'enemy_killed': {
        this.data.stats.totalKills = Math.max(this.data.stats.totalKills + 1, Number(data.count) || 0);
        this.save();
        if (this.run) {
          this.run.kills++;
          if (this.run.kills >= 30) this.unlock('kills_run_30');
          if (data.id === 'cocoon') {
            this.run.cocoonKills++;
            if (this.run.cocoonKills >= 10) this.unlock('kills_cocoon_run_10');
          }
        }
        if (this.data.stats.totalKills >= 100) this.unlock('kills_100');
        if (this.data.stats.totalKills >= 500) this.unlock('kills_500');
        break;
      }
    }
  }
}

export const Achievements = new AchievementsStore();

export function bindAchievementEvents(scene: Phaser.Scene) {
  EventBus.on(scene, 'achievement:notify', (event, data) => Achievements.notify(event, data));
}
