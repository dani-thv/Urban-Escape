import { GAME_CONSTANTS as WORLD } from '../config/GameConfig.js';
import { LEVEL_CONFIG as RULES } from '../config/GameplayBalance.js';
import { barricadeAimSeconds } from './Pistol.js';

const { COLLISION_Z_THRESHOLD, DESPAWN_Z, Z_MIN, GRAVITY, JUMP_VELOCITY } = WORLD;
const CLEAR = new Set(['clear', 'ammo', 'heal', 'shortcut']);
const SURFACE = new Set([...CLEAR, 'car', 'jump', 'duck', 'fissure', 'hole', 'metal', 'fragile', 'alien']);
const TUNNEL = new Set(['clear', 'jump', 'duck', 'wall', 'exit']);
const JUMP_TIME = 2 * JUMP_VELOCITY / GRAVITY;
const DUCK_TIME = Math.log(1 - 0.45) / Math.log(WORLD.DUCK_SMOOTHING);
const COLLISION_TAIL = COLLISION_Z_THRESHOLD - Math.min(Z_MIN - 5, DESPAWN_Z);

export function routesFor(row) {
  return row.cells.flatMap((cell, lane) => {
    // Each hole has an independent bypass; its full rim can still be jumped in play.
    if (CLEAR.has(cell) || cell === 'exit') return [{ lane, action: 'clear' }];
    if (['jump', 'duck', 'fragile'].includes(cell)) return [{ lane, action: cell }];
    return [];
  });
}

function trailingDepth(row) {
  if (row.cells.includes('fissure')) return WORLD.FISSURE_LENGTH + COLLISION_Z_THRESHOLD;
  if (row.cells.includes('hole')) return 190;
  return COLLISION_TAIL;
}

function motionTime(from, to) {
  const lanes = Math.abs(from.lane - to.lane);
  const lateral = lanes ? Math.log(RULES.laneTolerance / lanes) / Math.log(WORLD.LANE_SMOOTHING) +
    (lanes - 1) * RULES.laneTapSeconds : 0;
  const posture = (from.action === 'jump' ? JUMP_TIME : from.action === 'duck' ? DUCK_TIME : 0) +
    (to.action === 'duck' ? DUCK_TIME : to.action === 'jump' ? 0.23 : 0);
  return Math.max(RULES.minGapSeconds, Math.max(lateral, posture) + RULES.reactionSeconds + RULES.frameMargin);
}

export function requiredRowGap(previous, next, speed) {
  const destinations = routesFor(next);
  const seconds = Math.max(...routesFor(previous).map(from =>
    Math.min(...destinations.map(to => motionTime(from, to)))));
  const approach = next.enemy ? next.shootingLead + speed * RULES.reactionSeconds : next.shootingLead ?? 0;
  return Math.ceil(trailingDepth(previous) + (previous.enemy?.recovery ?? 0) * speed +
    Math.max(seconds * speed, approach));
}

function rowProblem(row, tunnel, ammo) {
  const { cells } = row;
  const legal = tunnel ? TUNNEL : SURFACE;
  if (!cells || cells.length !== 3 || cells.some(cell => !legal.has(cell))) return 'carriles inválidos';
  if (cells.includes('exit') && cells.filter(cell => cell === 'wall').length !== 2) return 'salida sin paredes';
  if (tunnel && cells[1] === 'wall' && !cells.includes('exit')) return 'tentáculo central';
  const routes = routesFor(row);
  if (!routes.length) return 'sin ruta';
  if (cells.includes('alien') && (cells.filter(cell => cell === 'alien').length !== 1 ||
      !row.enemy || routes.filter(route => route.action === 'clear').length !== 2)) return 'encuentro sin desvío';
  if (routes.length === 3 && routes[0].action !== 'clear' &&
      routes.every(route => route.action === routes[0].action)) return 'misma maniobra en los tres carriles';
  if (cells.includes('fragile') || cells.includes('metal')) {
    if (cells.filter(cell => cell === 'metal').length !== 2 || !cells.includes('fragile')) return 'chatarra sin vía frágil';
    if (!Number.isInteger(row.shots) || row.shots < 1 || row.shots > ammo) return 'munición insuficiente';
  }
  if (cells.includes('fissure') && (!cells.some(cell => CLEAR.has(cell)) ||
      cells.filter(cell => cell === 'car').length > 1)) return 'fisura sin salida clara';
  if (cells.some((cell, lane) => (cell === 'hole' || cell === 'fissure') &&
      !CLEAR.has(cells[lane - 1]) && !CLEAR.has(cells[lane + 1]))) return 'sin desvío lateral inmediato';
  return null;
}

// Rows use absolute encounter distance and cells are ordered left, center, right.
// Supply speed as a conservative upper bound for this segment (including buffs).
export function validateSegment(rows, { speed, previous = null, tunnel = false, ammo = 0, shootingLead }) {
  let prior = previous;
  let remainingAmmo = ammo;
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const problem = rowProblem(row, tunnel, remainingAmmo);
    if (problem) return { valid: false, index, reason: problem };
    const approachSpeed = typeof speed === 'function' ? speed(row.at) : speed;
    if (!Number.isFinite(row.at) || !Number.isFinite(approachSpeed) || approachSpeed <= 0 ||
        (prior && row.at - prior.at < requiredRowGap(prior, row, approachSpeed))) {
      return { valid: false, index, reason: 'distancia insuficiente' };
    }
    if (row.cells.includes('fragile')) {
      const minimum = shootingLead ?? Math.ceil(barricadeAimSeconds(row.shots) * approachSpeed);
      const firingLead = row.firingLead ?? row.shootingLead;
      const range = row.range ?? WORLD.SCRAP_SPAWN_Z;
      if (!Number.isFinite(row.shootingLead) || row.shootingLead < minimum ||
          !Number.isFinite(firingLead) || !Number.isFinite(range) || firingLead <= 0 ||
          firingLead > Math.min(range, WORLD.SCRAP_SPAWN_Z) - COLLISION_Z_THRESHOLD) {
        return { valid: false, index, reason: 'ventana de disparo insuficiente' };
      }
      remainingAmmo -= row.shots;
    }
    prior = row;
  }
  return { valid: true };
}
