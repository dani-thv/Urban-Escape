import { SaveService } from '@core/SaveService';

export const NIGHTMARE_UNLOCKED_KEY = 'urbanEscape.nightmareUnlocked.v1';
export const NIGHTMARE_BEST_DISTANCE_KEY = 'urbanEscape.nightmareBestDistance';
export const NIGHTMARE_BEST_CYCLE_KEY = 'urbanEscape.nightmareBestCycle';
export const NIGHTMARE_BEST_BOSSES_KEY = 'urbanEscape.nightmareBestBosses';

/**
 * Parámetros de dificultad máxima para el Modo Pesadilla.
 * Todo corre más rápido, los obstáculos y enemigos son más frecuentes y agresivos,
 * LNX perdona menos errores y el Homúnculo arranca a letalidad de ciclos avanzados.
 */
export const NIGHTMARE_TUNING = {
  // Velocidad base y tope de carretera
  baseSpeedScale: 1.30,
  maxSpeedScale: 1.26,
  accelerationScale: 1.45,

  // Presión de LNX y daño recibido
  paceBonus: 0.065,
  injuryPressureBonus: 0.12,
  recoveryScale: 0.55,
  hitPenaltyScale: 1.25,
  tunnelCloseScale: 1.38,
  damageTakenScale: 1.25,

  // Densidad de obstáculos y encuentros
  minDifficulty: 3,
  densityScale: 1.22,
  budgetScale: 1.28,
  holeSpacingScale: 0.78,
  scrapSpacingScale: 0.78,

  // Enemigos de carretera (más rápidos y resistentes)
  alienHpScale: 1.28,
  alienSpeedScale: 1.24,

  // Jefe Homúnculo (arranca escalado como si fuera un ciclo avanzado)
  bossCycleOffset: 2,
  bossWarningScale: 0.86,
  bossExposureScale: 0.88,
  bossHpScale: 1.22
} as const;

export function isNightmareUnlocked(): boolean {
  try {
    return SaveService.get<string>(NIGHTMARE_UNLOCKED_KEY, '') === '1';
  } catch {
    return false;
  }
}

/**
 * Desbloquea el Modo Pesadilla y devuelve `true` únicamente la primera vez
 * que cambia de bloqueado a desbloqueado (para disparar la cinemática de aviso).
 */
export function unlockNightmare(): boolean {
  if (isNightmareUnlocked()) return false;
  try {
    SaveService.set(NIGHTMARE_UNLOCKED_KEY, '1');
  } catch {
    // ignore storage errors
  }
  return true;
}

export function getNightmareBestDistance(): number {
  try {
    return Math.max(0, Number(SaveService.get(NIGHTMARE_BEST_DISTANCE_KEY, '') || 0));
  } catch {
    return 0;
  }
}

export function saveNightmareBestDistance(distanceMeters: number): { isRecord: boolean; best: number; previousBest: number } {
  const prev = getNightmareBestDistance();
  const safe = Math.max(0, Math.floor(distanceMeters || 0));
  const isRecord = safe > prev;
  if (isRecord) {
    try {
      SaveService.set(NIGHTMARE_BEST_DISTANCE_KEY, String(safe));
    } catch {
      // ignore
    }
  }
  return { isRecord, best: isRecord ? safe : prev, previousBest: prev };
}

export function loadNightmareEndlessStats(): { bestCycle: number; bestBosses: number } {
  try {
    const bestCycle = Math.max(1, parseInt(SaveService.get(NIGHTMARE_BEST_CYCLE_KEY, ''), 10) || 1);
    const bestBosses = Math.max(0, parseInt(SaveService.get(NIGHTMARE_BEST_BOSSES_KEY, ''), 10) || 0);
    return { bestCycle, bestBosses };
  } catch {
    return { bestCycle: 1, bestBosses: 0 };
  }
}

export function saveNightmareEndlessStats(cycle: number, bossesDefeated: number): void {
  const prev = loadNightmareEndlessStats();
  const safeCycle = Math.max(1, Math.floor(Number(cycle) || 1));
  const safeBosses = Math.max(0, Math.floor(Number(bossesDefeated) || 0));
  try {
    if (safeCycle > prev.bestCycle) {
      SaveService.set(NIGHTMARE_BEST_CYCLE_KEY, String(safeCycle));
    }
    if (safeBosses > prev.bestBosses) {
      SaveService.set(NIGHTMARE_BEST_BOSSES_KEY, String(safeBosses));
    }
  } catch {
    // ignore
  }
}
