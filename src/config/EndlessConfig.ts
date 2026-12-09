import { SaveService } from '@core/SaveService';
/**
 * Configuración declarativa para el modo infinito (ciclos recurrentes del Homúnculo)
 * y escalado progresivo de dificultad.
 *
 * Todos los valores están centralizados aquí para facilitar el balanceo sin tocar
 * la lógica principal del juego.
 */
export const ENDLESS_CONFIG = {
  // Distancia del primer jefe (m) y distancia adicional tras cada derrota para el siguiente ciclo.
  // Se cuenta desde el metro en que se derrotó al jefe anterior para garantizar un respiro justo.
  firstBossMeters: 10000,
  bossIntervalMeters: 10000,

  // Duración de la cinemática de entrada corta en ciclos >= 2 (solo agarre + rugido)
  shortIntroDuration: 3.4,

  // Variación sutil de tinte por ciclo para diferenciar visualmente cada regreso
  cycleTints: [0xffffff, 0xffd2c2, 0xffb3a7, 0xe8b8ff, 0xff9e80],

  // Mensajes de aviso al aparecer un nuevo ciclo (>= 2)
  cycleAlerts: [
    'CICLO {cycle}: ESTÁ MÁS ENFURECIDO',
    'CICLO {cycle}: LA GRIETA SE ABRE OTRA VEZ',
    'CICLO {cycle}: MÁS RÁPIDO Y LETAL',
    'CICLO {cycle}: NO SE DETENDRÁ'
  ],

  // Recompensa al derrotar al jefe (escalable con tope)
  reward: {
    healthRestore: (cycle: number) => Math.min(45, 25 + Math.max(0, cycle - 1) * 3),
    ammoRestore: (cycle: number) => Math.min(12, 6 + Math.max(0, cycle - 1)),
    triggerBonusOffer: true
  },

  // Claves de guardado local (retrocompatibles y tolerantes a datos corruptos)
  storage: {
    BEST_CYCLE_KEY: 'urbanEscape.bestCycle',
    BEST_BOSSES_KEY: 'urbanEscape.bestBosses'
  }
};

/**
 * Calcula los parámetros escalados del jefe para un ciclo dado (ciclo >= 1).
 * Usa curvas suaves (logarítmicas/lineales acotadas) con topes jugables.
 */
export function getBossCycleScaling(cycle = 1) {
  const c = Math.max(1, Math.floor(cycle));
  return {
    cycle: c,
    // Vida sublineal/logarítmica: crece rápido al inicio y se aplana (tope 3.0x)
    hpMultiplier: Math.min(3.0, 1 + 0.35 * Math.log2(c)),
    // Ventanas de aviso más cortas hasta un mínimo legible (68% del tiempo base)
    warningScale: Math.max(0.68, 1 - 0.04 * (c - 1)),
    // Tiempo de exposición del punto débil (mínimo 72% del base)
    exposureScale: Math.max(0.72, 1 - 0.03 * (c - 1)),
    // Daño del jefe (tope 1.65x)
    damageMultiplier: Math.min(1.65, 1 + 0.08 * (c - 1)),
    // Filas extra de parkour (tope +3)
    parkourExtraRows: Math.min(3, Math.floor((c - 1) / 2)),
    // Pasos de ataque extra encadenados en patrones (tope +2)
    extraAttackSteps: Math.min(2, Math.floor((c - 1) / 3)),
    // Agarres extra posibles en Fase 3 (tope +2)
    extraGrabs: Math.min(2, Math.floor((c - 1) / 2)),
    // Disparos extra para soltarse del agarre (tope +2, siempre se dan balas suficientes)
    captureRoundsExtra: Math.min(2, Math.floor((c - 1) / 3)),
    // A partir del ciclo 2 se desbloquean variantes de ácido en dos carriles
    unlockDoubleAcid: c >= 2
  };
}

/**
 * Formatea metros con separador de miles legible (ej. "25.430 m").
 */
export function formatMeters(meters: number | string | null | undefined) {
  const value = Math.max(0, Math.floor(Number(meters) || 0));
  return `${value.toLocaleString('es-ES')} m`;
}

/**
 * Carga estadísticas del modo infinito de forma segura.
 */
export function loadEndlessStats() {
  try {
    const bestCycle = Math.max(1, parseInt(SaveService.get(ENDLESS_CONFIG.storage.BEST_CYCLE_KEY, ''), 10) || 1);
    const bestBosses = Math.max(0, parseInt(SaveService.get(ENDLESS_CONFIG.storage.BEST_BOSSES_KEY, ''), 10) || 0);
    return { bestCycle, bestBosses };
  } catch {
    return { bestCycle: 1, bestBosses: 0 };
  }
}

/**
 * Guarda el ciclo máximo y jefes derrotados si superan el récord actual.
 */
export function saveEndlessStats(cycle: number | string, bossesDefeated: number | string) {
  const prev = loadEndlessStats();
  const safeCycle = Math.max(1, Math.floor(Number(cycle) || 1));
  const safeBosses = Math.max(0, Math.floor(Number(bossesDefeated) || 0));
  try {
    if (safeCycle > prev.bestCycle) {
      SaveService.set(ENDLESS_CONFIG.storage.BEST_CYCLE_KEY, String(safeCycle));
    }
    if (safeBosses > prev.bestBosses) {
      SaveService.set(ENDLESS_CONFIG.storage.BEST_BOSSES_KEY, String(safeBosses));
    }
  } catch {
    /* ignorar errores de almacenamiento */
  }
}
