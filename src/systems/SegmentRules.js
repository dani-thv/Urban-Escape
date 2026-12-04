import { GAME_CONSTANTS as WORLD } from '../config/GameConfig.js';
import { ALIEN_CONFIG, ECONOMY, ENCOUNTER_CONFIG as COMBAT, LEVEL_CONFIG as RULES, wingCarrySeconds } from '../config/GameplayBalance.js';
import { barricadeAimSeconds } from './Pistol.js';

const { COLLISION_Z_THRESHOLD, DESPAWN_Z, Z_MIN, GRAVITY, JUMP_VELOCITY } = WORLD;
const CLEAR = new Set(['clear', 'ammo', 'heal', 'shortcut']);
const SURFACE = new Set([...CLEAR, 'car', 'jump', 'duck', 'fissure', 'hole', 'metal', 'fragile', 'alien']);
const TUNNEL = new Set(['clear', 'jump', 'duck', 'wall', 'exit']);
const JUMP_TIME = 2 * JUMP_VELOCITY / GRAVITY;
const DUCK_TIME = Math.log(1 - 0.45) / Math.log(WORLD.DUCK_SMOOTHING);
const COLLISION_TAIL = COLLISION_Z_THRESHOLD - Math.min(Z_MIN - 5, DESPAWN_Z);

export function obstacleCount(cells) {
  return cells.filter(cell => RULES.obstacleCost[cell]).length;
}

export function obstacleCost(rows) {
  return rows.reduce((total, row) => total + (row.cells ?? row).reduce((sum, cell) =>
    sum + (RULES.obstacleCost[cell] ?? 0), 0), 0);
}

export function routesFor(row) {
  return row.cells.flatMap((cell, lane) => {
    // Reserve a ground route around every hole, even when it can be jumped.
    if (CLEAR.has(cell) || cell === 'exit') return [{ lane, action: 'clear' }];
    if (['jump', 'duck', 'fragile'].includes(cell)) return [{ lane, action: cell }];
    return [];
  });
}

export function rowSignature(cells) {
  return cells.map(cell => CLEAR.has(cell) ? 'clear' : cell).join('/');
}

function trailingDepth(row) {
  if (row.cells.includes('fissure')) return WORLD.FISSURE_LENGTH + COLLISION_Z_THRESHOLD;
  if (row.cells.includes('hole')) return 190;
  return COLLISION_TAIL;
}

export function motionTime(from, to, handlingSeconds = 0) {
  const lanes = Math.abs(from.lane - to.lane);
  const lateral = lanes ? Math.log(RULES.laneTolerance / lanes) / Math.log(WORLD.LANE_SMOOTHING) +
    (lanes - 1) * RULES.laneTapSeconds : 0;
  const posture = (from.action === 'jump' ? JUMP_TIME : from.action === 'duck' ? DUCK_TIME : 0) +
    (to.action === 'duck' ? DUCK_TIME : to.action === 'jump' ? RULES.jumpSettleSeconds : 0);
  return Math.max(RULES.minGapSeconds,
    Math.max(lateral, posture) + RULES.reactionSeconds + RULES.frameMargin + handlingSeconds);
}

function routeHandling(previous, next, combat) {
  return combat && (next.enemy || previous.enemy || next.crossfire) ? combat.handlingSeconds : 0;
}

function transitionDepth(previous, next, speed) {
  const carry = next.carry && (previous.enemy?.id === 'wing' || previous.carry);
  return trailingDepth(previous) + (carry ? 0 : (previous.enemy?.recovery ?? 0)) * speed;
}

export function requiredRowGap(previous, next, speed, combat = null) {
  const destinations = routesFor(next);
  const handling = routeHandling(previous, next, combat);
  const seconds = Math.max(...routesFor(previous).map(from =>
    Math.min(...destinations.map(to => motionTime(from, to, handling)))));
  const approach = next.enemy
    ? Math.max(next.shootingLead, next.enemy.cue + speed * RULES.reactionSeconds)
    : next.shootingLead ?? 0;
  return Math.ceil(transitionDepth(previous, next, speed) +
    Math.max(seconds * speed, approach, (next.crossfire ? COMBAT.crossfireSeconds : next.minSeconds ?? 0) * speed));
}

function rowProblem(row, tunnel, ammo) {
  const { cells } = row;
  const legal = tunnel ? TUNNEL : SURFACE;
  if (!cells || cells.length !== 3 || cells.some(cell => !legal.has(cell))) return 'carriles inválidos';
  if (cells.includes('exit') && cells.filter(cell => cell === 'wall').length !== 2) return 'salida sin paredes';
  if (tunnel && cells[1] === 'wall' && !cells.includes('exit')) return 'tentáculo central';
  const routes = routesFor(row);
  if (!routes.length) return 'sin ruta';
  if (row.enemy || cells.includes('alien')) {
    if (cells.filter(cell => cell === 'alien').length !== 1 || !ALIEN_CONFIG.types[row.enemy?.id] ||
        routes.filter(route => route.action === 'clear').length !== 2) return 'encuentro sin desvío';
  }
  if (row.carry && (obstacleCount(cells) !== 1 || routes.filter(route => route.action === 'clear').length < 2)) {
    return 'arrastre sin carriles abiertos';
  }
  if (cells.filter(cell => cell === 'car').length > 2) return 'tres coches';
  if (routes.length === 3 && routes[0].action !== 'clear' &&
      routes.every(route => route.action === routes[0].action)) return 'misma maniobra en los tres carriles';
  if (cells.includes('fragile') || cells.includes('metal')) {
    if (cells.filter(cell => cell === 'metal').length !== 2 || !cells.includes('fragile')) return 'chatarra sin vía frágil';
    if (!Number.isInteger(row.shots) || row.shots < 1) return 'chatarra sin resistencia válida';
    if (row.toolRoute) {
      if (!ECONOMY.scrap.toolRoutes.includes(row.toolRoute) || !Number.isFinite(row.shootingLead) ||
          row.shootingLead <= 0 || row.shootingLead > WORLD.SCRAP_SPAWN_Z - COLLISION_Z_THRESHOLD) {
        return 'ventana de herramienta insuficiente';
      }
    } else if (row.shots > ammo) return 'munición insuficiente';
  }
  if (cells.includes('fissure') && (!cells.some(cell => CLEAR.has(cell)) ||
      cells.filter(cell => cell === 'car').length > 1)) return 'fisura sin salida clara';
  if (cells.some((cell, lane) => (cell === 'hole' || cell === 'fissure') &&
      !CLEAR.has(cells[lane - 1]) && !CLEAR.has(cells[lane + 1]))) return 'sin desvío lateral inmediato';
  return null;
}

function encounterProblem(rows, encounter, speed, ammo) {
  const aliens = rows.filter(row => row.enemy);
  const fail = (reason, row = aliens[0]) => ({ valid: false, index: Math.max(0, rows.indexOf(row)), reason });
  if (!encounter) return null;
  const { kind, budget, density } = encounter;
  if (!(kind in COMBAT.bonus) || aliens.length !== (kind === 'double' ? 2 : 1)) return fail('cantidad de aliens');
  if (rows.some(row => row.cells.some(cell => ['fragile', 'metal', 'hole', 'fissure', 'shortcut'].includes(cell)))) {
    return fail('peligros incompatibles con combate');
  }

  let cost = obstacleCost(rows) + COMBAT.bonus[kind];
  const shots = aliens.reduce((sum, row) => sum + (kind === 'light' ? row.enemy.reserved : row.enemy.shots), 0);
  if (!Number.isFinite(shots) || shots > ammo) return fail('reserva de combate insuficiente');
  for (const row of aliens) {
    const { id, tier } = row.enemy;
    cost += ALIEN_CONFIG.types[id].cost;
    if (!Number.isFinite(row.aimLead) || row.aimLead <= 0 || !Number.isFinite(row.enemy.handling) ||
        row.enemy.handling <= 0 || row.shootingLead < row.enemy.cue) return fail('sin ventana de aviso', row);
    if (id === 'cocoon') {
      const neighbours = [rows[rows.indexOf(row) - 1], rows[rows.indexOf(row) + 1]];
      if (neighbours.some(other => other?.carry)) return fail('obstáculo dentro de la captura', row);
    }
    if (id === 'wing') {
      const index = rows.indexOf(row);
      const after = rows.slice(index + 1);
      const exit = after.find(other => !other.carry);
      const carry = after.slice(0, exit ? after.indexOf(exit) : after.length);
      // After contact, reserve room even at the fast end of the carry.
      const settleAt = exit?.at ?? encounter.end;
      if (!Number.isFinite(settleAt) || settleAt - row.at < (wingCarrySeconds(tier) + ALIEN_CONFIG.types.wing.recovery) * speed(settleAt) ||
          carry.some(other => other.at - row.at > wingCarrySeconds(tier) * speed(other.at))) {
        return fail('sin margen de aterrizaje', row);
      }
    }
  }

  if (kind === 'double') {
    const [first, second] = aliens;
    if (!Number.isFinite(encounter.pairSeconds) || encounter.pairSeconds <= 0) return fail('desfase inválido');
    const pair = COMBAT.pairs[first.enemy.id][second.enemy.id];
    if (pair === null || second.at - first.at < encounter.pairSeconds * speed(second.at) ||
        first.cells.indexOf('alien') === second.cells.indexOf('alien')) return fail('par de aliens incompatible');
    cost += pair;
  }
  if (kind === 'combined' || (kind === 'double' && encounter.combined)) {
    const terrain = rows.filter(row => !row.enemy);
    const count = terrain.reduce((sum, row) => sum + obstacleCount(row.cells), 0);
    const [min, max] = COMBAT.combinedDensity.map(fraction => Math.round(terrain.length * density * fraction));
    if (!count || count < min || count > max) return fail('densidad de combate');
  }
  if (cost > budget) return fail('presupuesto excedido');
  return null;
}

// Absolute contact distances; speed is an upper envelope that includes possible boosts.
// A recommended route is returned for debug, while each incoming route must be viable.
export function validateSegment(rows, { speed, previous = null, tunnel = false, ammo = 0, shootingLead,
  budget = Infinity, encounter = null, uniqueRows = false, recentRows = [] }) {
  const atSpeed = typeof speed === 'function' ? speed : () => speed;
  const route = [];
  let prior = previous;
  let lastChoice = previous && (routesFor(previous).find(choice => choice.lane === previous.safeLane) ??
    routesFor(previous)[0]);
  let remainingAmmo = ammo;
  const seen = new Set(recentRows);
  for (const [index, row] of rows.entries()) {
    const problem = rowProblem(row, tunnel, remainingAmmo);
    if (problem) return { valid: false, index, reason: problem };
    const velocity = atSpeed(row.at);
    if (!Number.isFinite(row.at) || !Number.isFinite(velocity) || velocity <= 0 ||
        (prior && row.at - prior.at < requiredRowGap(prior, row, velocity, encounter))) {
      return { valid: false, index, reason: 'distancia insuficiente' };
    }
    const signature = rowSignature(row.cells);
    if (uniqueRows && obstacleCount(row.cells) && seen.has(signature)) {
      return { valid: false, index, reason: 'fila aleatoria repetida' };
    }
    seen.add(signature);
    if (row.cells.includes('fragile') && !row.toolRoute) {
      const planLead = shootingLead ?? Math.ceil(barricadeAimSeconds(row.shots) * velocity);
      const firingLead = row.firingLead ?? row.shootingLead;
      const range = row.range ?? WORLD.SCRAP_SPAWN_Z;
      if (!Number.isFinite(row.shootingLead) || row.shootingLead < planLead ||
          !Number.isFinite(firingLead) || !Number.isFinite(range) || firingLead <= 0 ||
          firingLead > Math.min(range, WORLD.SCRAP_SPAWN_Z) - COLLISION_Z_THRESHOLD) {
        return { valid: false, index, reason: 'ventana de disparo insuficiente' };
      }
      remainingAmmo -= row.shots;
    }
    const from = lastChoice ?? { lane: 1, action: 'clear' };
    const handling = prior ? routeHandling(prior, row, encounter) : 0;
    const routes = routesFor(row).filter(next => !prior || row.at - prior.at >=
      Math.ceil(transitionDepth(prior, row, velocity) + motionTime(from, next, handling) * velocity));
    if (!routes.length) return { valid: false, index, reason: 'ruta continua insuficiente' };
    const choice = routes.find(next => next.lane === row.safeLane) ?? routes.reduce((best, next) =>
      motionTime(from, next, handling) < motionTime(from, best, handling) ? next : best);
    route.push(choice);
    lastChoice = choice;
    prior = row;
  }
  if (obstacleCost(rows) > budget) return { valid: false, index: rows.length - 1, reason: 'presupuesto excedido' };
  const combatProblem = encounterProblem(rows, encounter, atSpeed, remainingAmmo);
  return combatProblem ?? { valid: true, route };
}
