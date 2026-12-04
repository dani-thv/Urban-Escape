/**
 * Escape LNX - Declarative Almanac (Bestiary & Field Dossier) with
 * versioned localStorage persistence and encounter/death counters.
 */
import { Achievements } from './Achievements.js';

const STORAGE_KEY = 'urbanEscape.almanac.v1';
const STORAGE_VERSION = 1;

export const ALMANAC_SECTIONS = [
  { id: 'entities', label: 'ENTIDADES' },
  { id: 'obstacles', label: 'OBSTÁCULOS' },
  { id: 'items', label: 'ÍTEMS Y ARMAS' },
  { id: 'tools', label: 'HERRAMIENTAS' }
];

/**
 * Declarative table of almanac entries.
 * Every entry starts locked until discovered in a real run.
 * LNX is permanently redacted (`mysterious: true`).
 */
export const ALMANAC_ENTRIES = [
  // --- ENTIDADES (Aliens, LNX, Jefe) ---
  {
    id: 'mauler',
    section: 'entities',
    name: 'El Boxeador Sin Rostro',
    code: 'ESP-01',
    icon: 'mauler',
    lore: 'Bípedo desproporcionado de extremidades elásticas y nudillos calcificados. No tiene ojos, pero escucha el ritmo de tus pasos en el asfalto.',
    tip: 'Agáchate para esquivar sus puñetazos alternos o derríbalo a tiros antes de llegar a su carril.',
    trackDeaths: true
  },
  {
    id: 'cocoon',
    section: 'entities',
    name: 'Madre Crisálida',
    code: 'ESP-02',
    icon: 'cocoon',
    lore: 'Saco orgánico pulsante que brota en mitad de la avenida. Cuando detecta calor corporal, se abre en una corona de filamentos húmedos.',
    tip: 'Cambia de carril antes de tocarla. Si te atrapa, dispara sin parar hasta romper su agarre.',
    trackDeaths: true
  },
  {
    id: 'ember',
    section: 'entities',
    name: 'Cenizo',
    code: 'ESP-03',
    icon: 'ember',
    lore: 'Organismo incandescente cuyo tórax arde como un horno químico. Escupe esferas de plasma vivo que corrigen su trayectoria en el aire.',
    tip: 'Espera a que su bola de fuego fije rumbo y cambia de carril o salta. El Pulmón de repuesto apaga su quemadura.',
    trackDeaths: true
  },
  {
    id: 'wing',
    section: 'entities',
    name: 'Cuervo de Sutura',
    code: 'ESP-04',
    icon: 'wing',
    lore: 'Depredador alado de piel tensada sobre huesos huecos. Se lanza en picado para arrastrar a sus presas contra el tráfico antes de soltarlas.',
    tip: 'Abátelo en vuelo, esquiva su carril o usa la Clavija para anclarte y cortar el agarre.',
    trackDeaths: true
  },
  {
    id: 'lnx',
    section: 'entities',
    name: 'LNX',
    code: '???',
    icon: 'lnx',
    mysterious: true,
    lore: 'Designación: LNX.\nOrigen: ???\nSignificado de las siglas: ???\n\nNunca deja de acercarse.',
    tip: '???',
    trackDeaths: true
  },
  {
    id: 'homunculus',
    section: 'entities',
    name: 'Sujeto Cero: El Homúnculo',
    code: 'EXP-00',
    icon: 'homunculus',
    lore: 'Masa colosal formada por decenas de humanos usados en experimentos fallidos. Emerge del asfalto a los 10.000 m, fusionado en una sola voluntad hambrienta.',
    tip: 'Sobrevive a sus barridos, ácido y parkour de carne. Cuando exponga su punto débil, vacía el cargador.',
    trackDeaths: true
  },

  // --- OBSTÁCULOS ---
  {
    id: 'car',
    section: 'obstacles',
    name: 'Chatarra Rodante',
    code: 'OBS-01',
    icon: 'car',
    lore: 'Vehículos abandonados durante la evacuación. Sus chasis oxidados bloquean carriles enteros como lápidas metálicas.',
    tip: 'Cambia de carril, destrózalo con el Martillo de demolición o sobrevuélalo con el Trampolín verde.',
    trackDeaths: true
  },
  {
    id: 'barrier',
    section: 'obstacles',
    name: 'Valla de Cuarentena',
    code: 'OBS-02',
    icon: 'barrier',
    lore: 'Barreras bajas desplegadas para contener el brote. No detuvieron a las criaturas, pero siguen rompiendo espinillas.',
    tip: 'Salta por encima en el momento justo o cambia de carril.',
    trackDeaths: true
  },
  {
    id: 'stand',
    section: 'obstacles',
    name: 'Puesto Fantasma',
    code: 'OBS-03',
    icon: 'stand',
    lore: 'Toldos callejeros que aún conservan lonas rasgadas a la altura del cuello. Un descuido a alta velocidad es brutal.',
    tip: 'Agáchate para pasar por debajo o cambia de carril.',
    trackDeaths: true
  },
  {
    id: 'scrap',
    section: 'obstacles',
    name: 'Muro de Escombros',
    code: 'OBS-04',
    icon: 'scrap',
    lore: 'Barricadas improvisadas de tablones y metal que cierran toda la calle. Solo una sección frágil cede al plomo.',
    tip: 'Dispara a los tablones de madera para abrir paso, o atraviesa el muro con Martillo o Inyección al máximo.',
    trackDeaths: true
  },
  {
    id: 'fissure',
    section: 'obstacles',
    name: 'Boca del Asfalto',
    code: 'OBS-05',
    icon: 'fissure',
    lore: 'Grietas supurantes en la calzada de las que brotan tentáculos negros que ralentizan y devoran a quien pisa demasiado tiempo.',
    tip: 'Sal del carril de inmediato. La Uña arrancada del barro evita el agarre mortal.',
    trackDeaths: true
  },
  {
    id: 'hole',
    section: 'obstacles',
    name: 'El Pozo',
    code: 'OBS-06',
    icon: 'hole',
    lore: 'Hundimientos que conectan la avenida con los túneles subterráneos. Abajo no hay salida fácil, solo una escalera y algo arrastrándose.',
    tip: 'Sáltalo o esquívalo. Si caes, aguanta el túnel, busca el carril de la escalera y sube.',
    trackDeaths: true
  },

  // --- ÍTEMS Y ARMAS ---
  {
    id: 'heal',
    section: 'items',
    name: 'Suero Callejero',
    code: 'ITM-01',
    icon: 'heal',
    lore: 'Bebida isotónica y adrenalina sintética caída de los convoyes médicos. Sabe a cobre, pero cierra heridas al instante.',
    tip: 'Recógela en tu carril para recuperar salud y mantener tu velocidad punta.',
    trackDeaths: false
  },
  {
    id: 'ammo',
    section: 'items',
    name: 'Caja de Munición',
    code: 'ITM-02',
    icon: 'ammo',
    lore: 'Munición estándar sellada contra humedad. El único idioma que entienden las barricadas y los depredadores.',
    tip: 'Pasa sobre ella para recargar tu reserva. En los bordes rinde menos balas.',
    trackDeaths: false
  },
  {
    id: 'shortcut',
    section: 'items',
    name: 'Atajo de Neón',
    code: 'ITM-03',
    icon: 'shortcut',
    lore: 'Corriente anómala de aire y luz fría que comprime unos segundos de carrera.',
    tip: 'Atraviesa la estela para ganar +30% de velocidad temporal y alejarte de LNX.',
    trackDeaths: false
  },
  {
    id: 'pistol',
    section: 'items',
    name: 'Pistola de Servicio',
    code: 'ARM-01',
    icon: 'pistol',
    lore: 'Tu arma reglamentaria de 6 balas. Fiable, precisa y a veces —con mucha suerte— bañada en oro.',
    tip: 'Equilibrada a cualquier distancia. Recarga manualmente en tramos tranquilos.',
    trackDeaths: false
  },
  {
    id: 'smg',
    section: 'items',
    name: 'SMG Aguamarina',
    code: 'ARM-02',
    icon: 'smg',
    lore: 'Subfusil automático de cadencia vertiginosa pintado con esmalte industrial aguamarina.',
    tip: 'Mantén el gatillo pulsado para barrer amenazas cercanas; pierde daño a larga distancia.',
    trackDeaths: false
  },
  {
    id: 'shotgun',
    section: 'items',
    name: 'Escopeta Recortada',
    code: 'ARM-03',
    icon: 'shotgun',
    lore: 'Dos cartuchos de pura contundencia. Frena un poco tu carrera al disparar, pero parte barricadas en dos.',
    tip: 'Devastadora de cerca. Calcula bien la recarga entre encuentros.',
    trackDeaths: false
  },

  // --- HERRAMIENTAS ---
  {
    id: 'sande',
    section: 'tools',
    name: 'Sandevistan',
    code: 'HRR-01',
    icon: 'sande',
    lore: 'Implante neural clandestino que acelera tu percepción hasta congelar el caos de la calle.',
    tip: 'Actívalo para ralentizar el mundo al 55% y atravesar tramos imposibles.',
    trackDeaths: false
  },
  {
    id: 'mask',
    section: 'tools',
    name: 'Máscara del pozo',
    code: 'HRR-02',
    icon: 'mask',
    lore: 'Respirador hermético recuperado de los equipos de alcantarillado. Huele a óxido y miedo viejo.',
    tip: 'Reduce el daño al caer al pozo, acelera tu paso por el túnel y a nivel máximo aguanta un golpe extra.',
    trackDeaths: false
  },
  {
    id: 'injection',
    section: 'tools',
    name: 'Inyección alienígena',
    code: 'HRR-03',
    icon: 'injection',
    lore: 'Jeringa con fluido bioluminiscente extraído de un espécimen caído. Quema las venas, pero vuelve tu cuerpo intocable.',
    tip: 'Otorga parry breve a cambio de HP. Al nivel máximo permite atravesar barricadas de chatarra.',
    trackDeaths: false
  },
  {
    id: 'nail',
    section: 'tools',
    name: 'Uña arrancada del barro',
    code: 'HRR-04',
    icon: 'nail',
    lore: 'Talismán orgánico que aún vibra cuando detecta fisuras abiertas bajo el pavimento.',
    tip: 'Evita que los tentáculos de las fisuras te atrapen y reduce su frenado.',
    trackDeaths: false
  },
  {
    id: 'anchor',
    section: 'tools',
    name: 'Clavija',
    code: 'HRR-05',
    icon: 'anchor',
    lore: 'Perno metálico pesado que se clava en el asfalto para impedir que nada te levante del suelo.',
    tip: 'Evita o corta el agarre de Cuervo de Sutura. A nivel 4 te da ventaja extra al soltarte.',
    trackDeaths: false
  },
  {
    id: 'lung',
    section: 'tools',
    name: 'Pulmón de repuesto',
    code: 'HRR-06',
    icon: 'lung',
    lore: 'Órgano biomecánico de emergencia que filtra humo y llamas a cambio de un espasmo seco.',
    tip: 'Apaga quemaduras activas, otorga inmunidad al fuego y te da un impulso de velocidad.',
    trackDeaths: false
  },
  {
    id: 'hammer',
    section: 'tools',
    name: 'Martillo de demolición',
    code: 'HRR-07',
    icon: 'hammer',
    lore: 'Maza industrial de acero templado. Donde otros ven un coche abandonado, tú ves confeti.',
    tip: 'Destruye chatarra, coches, vallas y puestos en tu carril.',
    trackDeaths: false
  },
  {
    id: 'jumpPad',
    section: 'tools',
    name: 'Trampolín verde',
    code: 'HRR-08',
    icon: 'jumpPad',
    lore: 'Plataforma neumática plegable con muelles sobrepresurizados. Cuidado con las rodillas al bajar.',
    tip: 'Sobrevuela tráfico y coches, pero ten en cuenta el daño de aterrizaje.',
    trackDeaths: false
  },
  {
    id: 'grenade',
    section: 'tools',
    name: 'Granada de demolición',
    code: 'HRR-09',
    icon: 'grenade',
    lore: 'Carga explosiva compacta de fragmentación controlada. Ideal para negociar con aliens y tablones.',
    tip: 'Lánzala al carril para dañar enemigos y barricadas. A nivel 4 interrumpe ataques.',
    trackDeaths: false
  }
];

const BY_ID = Object.fromEntries(ALMANAC_ENTRIES.map(e => [e.id, e]));

function defaultData() {
  return {
    version: STORAGE_VERSION,
    entries: {}
  };
}

class AlmanacStore {
  constructor() {
    this.data = defaultData();
    this.load();
  }

  load() {
    this.data = defaultData();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object' || !saved.entries) return;
      for (const [id, rec] of Object.entries(saved.entries)) {
        if (!BY_ID[id] || !rec || typeof rec !== 'object') continue;
        this.data.entries[id] = {
          unlocked: Boolean(rec.unlocked),
          seen: Math.max(0, Number(rec.seen) || 0),
          deaths: Math.max(0, Number(rec.deaths) || 0)
        };
      }
    } catch (e) {
      console.warn('[Almanac] Could not read saved data, resetting safely:', e);
      this.data = defaultData();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('[Almanac] Could not save data:', e);
    }
  }

  ensureRecord(id) {
    if (!this.data.entries[id]) {
      this.data.entries[id] = { unlocked: false, seen: 0, deaths: 0 };
    }
    return this.data.entries[id];
  }

  isUnlocked(id) {
    return Boolean(this.data.entries[id]?.unlocked);
  }

  getUnlockedCount() {
    return ALMANAC_ENTRIES.filter(e => this.isUnlocked(e.id)).length;
  }

  getTotalCount() {
    return ALMANAC_ENTRIES.length;
  }

  getBySection(sectionId) {
    return ALMANAC_ENTRIES.filter(e => e.section === sectionId).map(entry => {
      const rec = this.data.entries[entry.id] || { unlocked: false, seen: 0, deaths: 0 };
      return { ...entry, ...rec };
    });
  }

  /**
   * Unlocks an entry and increments its "seen/used" counter.
   * Ignores tutorial runs when `tutorial` is truthy.
   */
  discover(id, { tutorial = false, count = true } = {}) {
    if (tutorial || !BY_ID[id]) return false;
    const rec = this.ensureRecord(id);
    const wasNew = !rec.unlocked;
    rec.unlocked = true;
    if (count) rec.seen++;
    this.save();
    if (wasNew) {
      Achievements.notify('almanac_progress', {
        unlocked: this.getUnlockedCount(),
        total: this.getTotalCount()
      });
    }
    return wasNew;
  }

  /**
   * Records a death caused by an entry (also unlocks it if not yet unlocked).
   */
  recordDeath(id, { tutorial = false } = {}) {
    if (tutorial || !BY_ID[id]) return;
    const rec = this.ensureRecord(id);
    const wasNew = !rec.unlocked;
    rec.unlocked = true;
    rec.deaths++;
    if (rec.seen === 0) rec.seen = 1;
    this.save();
    if (wasNew) {
      Achievements.notify('almanac_progress', {
        unlocked: this.getUnlockedCount(),
        total: this.getTotalCount()
      });
    }
  }
}

export const Almanac = new AlmanacStore();
