/**
 * Escape LNX - Declarative Achievements system with versioned localStorage
 * persistence, automatic death-collector meta-achievement, per-run tracking,
 * and Steam-style toast notifications.
 *
 * Definición de "SUERTUDO":
 * El juego ya cuenta con la pasiva `luck` (RunUpgrades.levels.luck, máx. nivel 3 = +54% suerte)
 * y con la pistola dorada (25% de probabilidad al iniciar partida en Pistol.js).
 * "SUERTUDO" se desbloquea al alcanzar el nivel máximo de Suerte (nivel 3) en una partida,
 * o bien combinando Suerte nivel 2+ mientras llevas la pistola dorada.
 */
import { achievementToast } from '../ui/AchievementToast.js';

const STORAGE_KEY = 'urbanEscape.achievements.v1';
const STORAGE_VERSION = 1;

export const ALL_TOOL_IDS = [
  'sande', 'mask', 'injection', 'nail', 'anchor', 'lung', 'hammer', 'jumpPad', 'grenade'
];

/**
 * Every distinct death cause detected in the game code.
 * The secret meta-achievement "Coleccionista de funerales" computes its target
 * automatically from this list.
 */
export const DEATH_CAUSES = [
  'scrap',
  'car',
  'barrier',
  'stand',
  'underground-fall',
  'underground',
  'tentacles',
  'mauler',
  'cocoon',
  'ember-hit',
  'ember-burn',
  'wing',
  'caught',
  'homunculus-acid',
  'homunculus-slam',
  'jumpPad'
];

/**
 * Declarative table of all achievements.
 * Adding a new achievement only requires adding an entry here and firing
 * Achievements.notify(event, data) where appropriate.
 */
export const ACHIEVEMENTS_LIST = [
  // --- MUERTES (una por cada causa real en el código) ---
  {
    id: 'death_scrap',
    name: 'Ni que fueras el Coyote',
    desc: 'Choca de lleno contra una barricada de chatarra.',
    icon: 'scrap',
    secret: false,
    deathCause: 'scrap'
  },
  {
    id: 'death_car',
    name: 'El seguro no cubre esto',
    desc: 'Muere tras estrellarte contra un coche abandonado.',
    icon: 'car',
    secret: false,
    deathCause: 'car'
  },
  {
    id: 'death_barrier',
    name: 'Salto con fe (sin salto)',
    desc: 'Muere tras llevarte puesta una valla baja.',
    icon: 'barrier',
    secret: false,
    deathCause: 'barrier'
  },
  {
    id: 'death_stand',
    name: 'Menú del día: tu frente',
    desc: 'Muere tras chocar contra un puesto callejero.',
    icon: 'stand',
    secret: false,
    deathCause: 'stand'
  },
  {
    id: 'death_underground_fall',
    name: 'Mira por dónde caminas',
    desc: 'Cae a un agujero de la calle y muere por el impacto.',
    icon: 'hole',
    secret: false,
    deathCause: 'underground-fall'
  },
  {
    id: 'death_underground',
    name: 'Pasajero sin retorno',
    desc: 'Deja que LNX te arrastre por el pie en el túnel del subsuelo.',
    icon: 'hole',
    secret: false,
    deathCause: 'underground'
  },
  {
    id: 'death_tentacles',
    name: 'Abrazo del asfalto',
    desc: 'Muere atrapado por los tentáculos de una fisura.',
    icon: 'fissure',
    secret: false,
    deathCause: 'tentacles'
  },
  {
    id: 'death_mauler',
    name: 'K.O. en el primer asalto',
    desc: 'Muere a puñetazos de El Boxeador Sin Rostro.',
    icon: 'mauler',
    secret: false,
    deathCause: 'mauler'
  },
  {
    id: 'death_cocoon',
    name: 'Desayuno continental',
    desc: 'Muere devorado por Madre Crisálida.',
    icon: 'cocoon',
    secret: false,
    deathCause: 'cocoon'
  },
  {
    id: 'death_ember_hit',
    name: 'Bola de fuego a quemarropa',
    desc: 'Muere por un impacto directo de Cenizo.',
    icon: 'ember',
    secret: false,
    deathCause: 'ember-hit'
  },
  {
    id: 'death_ember_burn',
    name: 'Bien cocido',
    desc: 'Muere por las quemaduras persistentes del fuego.',
    icon: 'fire',
    secret: false,
    deathCause: 'ember-burn'
  },
  {
    id: 'death_wing',
    name: 'Vuelo económico sin paracaídas',
    desc: 'Muere tras el agarre o la caída de Cuervo de Sutura.',
    icon: 'wing',
    secret: false,
    deathCause: 'wing'
  },
  {
    id: 'death_caught',
    name: 'LNX te dio la mano',
    desc: 'Deja que LNX te alcance en plena calle.',
    icon: 'lnx',
    secret: false,
    deathCause: 'caught'
  },
  {
    id: 'death_homunculus_acid',
    name: 'Baño termal extremo',
    desc: 'Muere disuelto por el ácido del Homúnculo.',
    icon: 'acid',
    secret: true,
    deathCause: 'homunculus-acid'
  },
  {
    id: 'death_homunculus_slam',
    name: 'Aplanadora de laboratorio',
    desc: 'Muere aplastado por los brazos del Homúnculo.',
    icon: 'homunculus',
    secret: true,
    deathCause: 'homunculus-slam'
  },
  {
    id: 'death_jump_pad',
    name: 'Aterrizaje forzoso',
    desc: 'Muere por el daño de aterrizaje de tu propio Trampolín verde.',
    icon: 'jumpPad',
    secret: true,
    deathCause: 'jumpPad'
  },
  {
    id: 'death_collector',
    name: 'Coleccionista de funerales',
    desc: 'Muere de absolutamente todas las maneras posibles en el juego.',
    icon: 'skullGold',
    secret: true,
    progress: (stats) => ({ current: stats.deathCauses.length, target: DEATH_CAUSES.length })
  },

  // --- JEFE Y PROGRESO ---
  {
    id: 'boss_slayer',
    name: 'Cierre de laboratorio',
    desc: 'Derrota al Homúnculo a los 10.000 m.',
    icon: 'homunculus',
    secret: true
  },
  {
    id: 'underground_survivor',
    name: 'Topógrafo novato',
    desc: 'Cae al subsuelo y escapa de vuelta a la calle por la escalera.',
    icon: 'ladder',
    secret: false
  },
  {
    id: 'dist_1000',
    name: 'Calentamiento urbano',
    desc: 'Alcanza los 1.000 m en una sola carrera.',
    icon: 'distance',
    secret: false
  },
  {
    id: 'dist_5000',
    name: 'Maratonista del pánico',
    desc: 'Alcanza los 5.000 m en una sola carrera.',
    icon: 'distance',
    secret: false
  },
  {
    id: 'dist_10000',
    name: 'Diez mil razones para correr',
    desc: 'Alcanza los 10.000 m en una sola carrera.',
    icon: 'distance',
    secret: false
  },
  {
    id: 'dist_12000',
    name: 'Más allá de la carne',
    desc: 'Supera los 12.000 m después de sobrevivir al Homúnculo.',
    icon: 'crown',
    secret: true
  },
  {
    id: 'total_dist_50k',
    name: 'Zapatillas gastadas',
    desc: 'Acumula 50.000 m recorridos entre todas tus partidas.',
    icon: 'run',
    secret: false,
    progress: (stats) => ({ current: Math.floor(stats.totalDistance), target: 50000 })
  },
  {
    id: 'runs_10',
    name: 'Cliente frecuente',
    desc: 'Juega 10 partidas reales.',
    icon: 'run',
    secret: false,
    progress: (stats) => ({ current: stats.runsPlayed, target: 10 })
  },
  {
    id: 'runs_50',
    name: 'Adictivo o masoquista',
    desc: 'Juega 50 partidas reales.',
    icon: 'skull',
    secret: false,
    progress: (stats) => ({ current: stats.runsPlayed, target: 50 })
  },
  {
    id: 'runs_100',
    name: 'Residente permanente',
    desc: 'Juega 100 partidas reales.',
    icon: 'crown',
    secret: false,
    progress: (stats) => ({ current: stats.runsPlayed, target: 100 })
  },
  {
    id: 'first_record',
    name: 'Mejor que ayer',
    desc: 'Supera tu récord personal por primera vez.',
    icon: 'star',
    secret: false
  },

  // --- SUERTE, RAREZAS Y HERRAMIENTAS ---
  {
    id: 'suertudo',
    name: 'SUERTUDO',
    desc: 'Alcanza Suerte nivel 3, o combina Suerte nivel 2 con la pistola dorada.',
    icon: 'clover',
    secret: false
  },
  {
    id: 'golden_pistol',
    name: 'Dedos de oro',
    desc: 'Empieza una partida con la rara pistola dorada.',
    icon: 'goldenPistol',
    secret: true
  },
  {
    id: 'close_call_1hp',
    name: 'A un suspiro del obituario',
    desc: 'Sobrevive con 1 HP exacto tras recibir daño.',
    icon: 'heart1',
    secret: true
  },
  {
    id: 'full_belt',
    name: 'Ferretería ambulante',
    desc: 'Lleva las 5 ranuras de herramientas ocupadas a la vez.',
    icon: 'toolbox',
    secret: false
  },
  {
    id: 'max_tool',
    name: 'Ingeniería cuestionable',
    desc: 'Mejora cualquier herramienta hasta su nivel máximo.',
    icon: 'star',
    secret: false
  },
  {
    id: 'all_tools_used',
    name: 'Manitas del apocalipsis',
    desc: 'Activa las 9 herramientas distintas al menos una vez.',
    icon: 'toolbox',
    secret: false,
    progress: (stats) => ({ current: stats.toolsUsed.length, target: ALL_TOOL_IDS.length })
  },
  {
    id: 'phase_scrap',
    name: 'Fantasma de hojalata',
    desc: 'Atraviesa una barricada de chatarra con la Inyección alienígena al máximo.',
    icon: 'injection',
    secret: false
  },
  {
    id: 'jump_over_car',
    name: 'Sin tocar la carrocería',
    desc: 'Sobrevuela un coche abandonado con el Trampolín verde.',
    icon: 'jumpPad',
    secret: false
  },
  {
    id: 'anchor_escape',
    name: 'Hoy no se vuela',
    desc: 'Suéltate del agarre de Cuervo de Sutura usando la Clavija.',
    icon: 'anchor',
    secret: false
  },
  {
    id: 'hammer_time',
    name: 'Reforma sin permiso',
    desc: 'Demuele 10 obstáculos o barricadas con el Martillo de demolición.',
    icon: 'hammer',
    secret: false,
    progress: (stats) => ({ current: stats.hammerDemolitions, target: 10 })
  },

  // --- RETOS, CARTAS, ALMANAQUE Y HUMOR NEGRO ---
  {
    id: 'pacifist_1000',
    name: 'Objetor de conciencia',
    desc: 'Llega a 1.000 m en una partida sin disparar ni una sola bala.',
    icon: 'pacifist',
    secret: false
  },
  {
    id: 'no_drinks_2500',
    name: 'Ni una gota de agua',
    desc: 'Llega a 2.500 m en una partida sin recoger bebidas curativas.',
    icon: 'heal',
    secret: false
  },
  {
    id: 'no_rerolls_left',
    name: 'Ludópata de bolsillo',
    desc: 'Agota todos tus rerolls de cartas en una misma partida.',
    icon: 'reroll',
    secret: false
  },
  {
    id: 'indecisive',
    name: 'Parálisis por análisis',
    desc: 'Deja que el reloj de oferta de cartas llegue a cero sin elegir.',
    icon: 'clock',
    secret: true
  },
  {
    id: 'speed_death',
    name: 'Velocidad terminal',
    desc: 'Muere en menos de 10 segundos desde que empieza la partida.',
    icon: 'skull',
    secret: true
  },
  {
    id: 'arsenal_swap',
    name: 'Cambio de calibre',
    desc: 'Equipa la SMG Aguamarina y la Escopeta recortada en tus partidas.',
    icon: 'smg',
    secret: false,
    progress: (stats) => ({ current: stats.weaponsEquipped.length, target: 2 })
  },
  {
    id: 'almanac_complete',
    name: 'Archivista de la pesadilla',
    desc: 'Completa todas las entradas del Almanaque.',
    icon: 'book',
    secret: false,
    progress: (stats) => ({ current: stats.almanacUnlocked, target: Math.max(1, stats.almanacTotal) })
  }
];

const BY_ID = Object.fromEntries(ACHIEVEMENTS_LIST.map(a => [a.id, a]));
const BY_DEATH_CAUSE = Object.fromEntries(
  ACHIEVEMENTS_LIST.filter(a => a.deathCause).map(a => [a.deathCause, a.id])
);

function defaultData() {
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
      hammerDemolitions: 0,
      almanacUnlocked: 0,
      almanacTotal: 27
    }
  };
}

class AchievementsStore {
  constructor() {
    this.data = defaultData();
    this.run = null;
    this.load();
  }

  load() {
    this.data = defaultData();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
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
        this.data.stats.almanacUnlocked = Math.max(0, Number(s.almanacUnlocked) || 0);
        this.data.stats.almanacTotal = Math.max(1, Number(s.almanacTotal) || 27);
        if (Array.isArray(s.deathCauses)) {
          this.data.stats.deathCauses = [...new Set(s.deathCauses.filter(c => DEATH_CAUSES.includes(c)))];
        }
        if (Array.isArray(s.toolsUsed)) {
          this.data.stats.toolsUsed = [...new Set(s.toolsUsed.filter(t => ALL_TOOL_IDS.includes(t)))];
        }
        if (Array.isArray(s.weaponsEquipped)) {
          this.data.stats.weaponsEquipped = [...new Set(s.weaponsEquipped.filter(w => w === 'smg' || w === 'shotgun'))];
        }
      }
    } catch (e) {
      console.warn('[Achievements] Could not read saved progress, resetting safely:', e);
      this.data = defaultData();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('[Achievements] Could not save progress:', e);
    }
  }

  isUnlocked(id) {
    return Boolean(this.data.unlocked[id]);
  }

  getUnlockedCount() {
    return Object.keys(this.data.unlocked).length;
  }

  getTotalCount() {
    return ACHIEVEMENTS_LIST.length;
  }

  getAll() {
    return ACHIEVEMENTS_LIST.map(item => ({
      ...item,
      unlocked: this.isUnlocked(item.id),
      unlockedAt: this.data.unlocked[item.id] || null,
      progressInfo: item.progress ? item.progress(this.data.stats) : null
    }));
  }

  unlock(id) {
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
  notify(event, data = {}) {
    if (data?.tutorial) return;

    switch (event) {
      case 'run_start': {
        this.run = {
          shotsFired: 0,
          drinksCollected: 0,
          golden: Boolean(data.golden),
          bossDefeated: false,
          maxMetersReported: 0
        };
        if (data.golden) this.unlock('golden_pistol');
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
          }
        }
        if (meters >= 1000) {
          this.unlock('dist_1000');
          if (this.run && this.run.shotsFired === 0) this.unlock('pacifist_1000');
        }
        if (meters >= 2500 && this.run && this.run.drinksCollected === 0) {
          this.unlock('no_drinks_2500');
        }
        if (meters >= 5000) this.unlock('dist_5000');
        if (meters >= 10000) this.unlock('dist_10000');
        if (meters >= 12000 && this.run?.bossDefeated) this.unlock('dist_12000');
        break;
      }

      case 'shot_fired': {
        if (this.run) this.run.shotsFired++;
        break;
      }

      case 'drink_collected': {
        if (this.run) this.run.drinksCollected++;
        break;
      }

      case 'damage_taken': {
        const hp = Math.round(data.health ?? 0);
        if (hp === 1) this.unlock('close_call_1hp');
        break;
      }

      case 'underground_escaped': {
        this.unlock('underground_survivor');
        break;
      }

      case 'boss_defeated': {
        if (this.run) this.run.bossDefeated = true;
        this.unlock('boss_slayer');
        break;
      }

      case 'tool_used': {
        const id = data.id;
        if (ALL_TOOL_IDS.includes(id) && !this.data.stats.toolsUsed.includes(id)) {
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
        if (upgrades) {
          if (upgrades.tools.every(Boolean)) this.unlock('full_belt');
          const luckLevel = upgrades.levels?.luck ?? 0;
          if (luckLevel >= 3 || (luckLevel >= 2 && this.run?.golden)) {
            this.unlock('suertudo');
          }
        }
        if (card?.isMaxToolLevel) this.unlock('max_tool');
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
        if (data.isRecord && data.previousBest > 0) {
          this.unlock('first_record');
        }
        this.run = null;
        break;
      }

      case 'almanac_progress': {
        this.data.stats.almanacUnlocked = data.unlocked ?? 0;
        this.data.stats.almanacTotal = data.total ?? 27;
        this.save();
        if (data.total > 0 && data.unlocked >= data.total) {
          this.unlock('almanac_complete');
        }
        break;
      }
    }
  }
}

export const Achievements = new AchievementsStore();
