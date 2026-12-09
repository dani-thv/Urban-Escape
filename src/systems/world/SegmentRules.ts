import { GAME_CONSTANTS as WORLD } from '@config/GameConfig';
import { ALIEN_CONFIG, ENCOUNTER_CONFIG as COMBAT, LEVEL_CONFIG as RULES, wingCarrySeconds, type alienStats } from '@config/GameplayBalance';
import { barricadeAimSeconds } from '@systems/combat/Pistol';

export interface Enemy extends ReturnType<typeof alienStats> {
  handling: number;
  recovery?: number;
  attackAfter?: number;
}

interface RouteRow {
  cells: string[];
  holeJump?: boolean;
  allowRisk?: boolean;
}

export interface SegmentRow extends RouteRow {
  at: number;
  enemy?: Enemy;
  carry?: boolean;
  crossfire?: boolean;
  gateClearLead?: number;
  minSeconds?: number;
  shots?: number;
  shootingLead?: number;
  aimLead?: number;
  overheadJump?: boolean;
  safeLane?: number;
}

export interface Encounter {
  kind: keyof typeof COMBAT.bonus;
  budget: number;
  density: number;
  handlingSeconds: number;
  combined?: boolean;
  pairSeconds?: number;
  end?: number;
}

interface ValidationOptions {
  speed: number | ((at: number) => number);
  previous?: SegmentRow | null;
  tunnel?: boolean;
  shootingLead?: number;
  budget?: number;
  encounter?: Encounter | null;
  uniqueRows?: boolean;
  recentRows?: string[];
}

type Route = { lane: number; action: 'clear' | 'jump' | 'duck' | 'fragile' | 'risk' };
type InvalidSegment = { valid: false; index: number; reason: string };
type SegmentResult = InvalidSegment | { valid: true; route: Route[] };

const costs: Partial<Record<string, number>> = RULES.obstacleCost;

const { COLLISION_Z_THRESHOLD, DESPAWN_Z, Z_MIN, GRAVITY, JUMP_VELOCITY } = WORLD;
const CLEAR = new Set(['clear', 'ammo', 'heal', 'shortcut']);
const SURFACE = new Set([...CLEAR, 'car', 'jump', 'duck', 'fissure', 'hole', 'metal', 'fragile', 'alien']);
const TUNNEL = new Set(['clear', 'jump', 'duck', 'wall', 'exit']);
const JUMP_TIME = 2 * JUMP_VELOCITY / GRAVITY;
const DUCK_TIME = Math.log(1 - 0.45) / Math.log(WORLD.DUCK_SMOOTHING);
const COLLISION_TAIL = COLLISION_Z_THRESHOLD - Math.min(Z_MIN - 5, DESPAWN_Z);

export function obstacleCount(cells: string[]) {
  return cells.filter(cell => costs[cell]).length;
}

export function obstacleCost(rows: (RouteRow | string[])[]) {
  return rows.reduce((total, row) => total + (Array.isArray(row) ? row : row.cells).reduce((sum, cell) =>
    sum + (costs[cell] ?? 0), 0), 0);
}

export function routesFor(row: RouteRow): Route[] {
  const routes = row.cells.flatMap<Route>((cell, lane) => {
    if (CLEAR.has(cell) || cell === 'exit') return [{ lane, action: 'clear' }];
    if (cell === 'hole' && row.holeJump) return [{ lane, action: 'jump' }];
    if (cell === 'jump' || cell === 'duck' || cell === 'fragile') return [{ lane, action: cell }];
    return [];
  });
  if (routes.length || !row.allowRisk) return routes;
  return row.cells.map((cell, lane) => ({ lane, action: 'risk' }));
}

export function rowSignature(cells: string[]) {
  return cells.map(cell => CLEAR.has(cell) ? 'clear' : cell).join('/');
}

function trailingDepth(row: RouteRow) {
  if (row.cells.includes('fissure')) return WORLD.FISSURE_LENGTH + COLLISION_Z_THRESHOLD;
  if (row.cells.includes('hole')) return 190;
  return COLLISION_TAIL;
}

export function motionTime(from: Route, to: Route, handlingSeconds = 0) {
  const lanes = Math.abs(from.lane - to.lane);
  const lateral = lanes ? Math.log(RULES.laneTolerance / lanes) / Math.log(WORLD.LANE_SMOOTHING) +
    (lanes - 1) * RULES.laneTapSeconds : 0;
  const posture = (from.action === 'jump' ? JUMP_TIME : from.action === 'duck' ? DUCK_TIME : 0) +
    (to.action === 'duck' ? DUCK_TIME : to.action === 'jump' ? RULES.jumpSettleSeconds : 0);
  return Math.max(RULES.minGapSeconds,
    Math.max(lateral, posture) + RULES.reactionSeconds + RULES.frameMargin + handlingSeconds);
}

function routeHandling(previous: SegmentRow, next: SegmentRow, combat: Encounter | null) {
  return combat && (next.enemy || previous.enemy || next.crossfire) ? combat.handlingSeconds : 0;
}

function transitionDepth(previous: SegmentRow, next: SegmentRow, speed: number) {
  const carry = next.carry && (previous.enemy?.id === 'wing' || previous.carry);
  return trailingDepth(previous) + (carry ? 0 : (previous.enemy?.recovery ?? 0)) * speed;
}

export function requiredRowGap(previous: SegmentRow, next: SegmentRow, speed: number, combat: Encounter | null = null) {
  const destinations = routesFor(next);
  const handling = routeHandling(previous, next, combat);
  const seconds = Math.max(...routesFor(previous).map(from =>
    Math.min(...destinations.map(to => motionTime(from, to, handling)))));
  const approach = next.gateClearLead ?? 0;
  return Math.ceil(transitionDepth(previous, next, speed) +
    Math.max(seconds * speed, approach, (next.minSeconds ?? 0) * speed,
      next.crossfire ? COMBAT.crossfireSeconds * speed : 0));
}

function rowProblem(row: SegmentRow, tunnel: boolean) {
  const { cells } = row;
  const legal = tunnel ? TUNNEL : SURFACE;
  if (!cells || cells.length !== 3 || cells.some(cell => !legal.has(cell))) return 'carriles inválidos';
  if (cells.includes('exit') && cells.filter(cell => cell === 'wall').length !== 2) return 'salida sin paredes';
  if (tunnel && cells[1] === 'wall' && !cells.includes('exit')) return 'tentáculo central';
  const routes = routesFor(row);
  if (!routes.length) return 'sin ruta';
  if (row.enemy || cells.includes('alien')) {
    if (cells.filter(cell => cell === 'alien').length !== 1 || (!row.enemy || !ALIEN_CONFIG.types[row.enemy.id]) ||
        !routes.some(route => ['clear', 'duck', 'jump'].includes(route.action))) return 'encuentro sin desvío';
  }
  if (row.carry && (obstacleCount(cells) < 1 || !routes.some(route => route.action === 'clear'))) {
    return 'arrastre sin carriles abiertos';
  }
  if (!row.allowRisk && cells.filter(cell => cell === 'car').length > 2) return 'tres coches';
  if (!row.allowRisk && !row.holeJump && routes.length === 3 && routes[0].action !== 'clear' &&
      routes.every(route => route.action === routes[0].action)) return 'misma maniobra en los tres carriles';
  if (cells.includes('fragile') || cells.includes('metal')) {
    if (cells.filter(cell => cell === 'metal').length !== 2 || !cells.includes('fragile')) return 'chatarra sin vía frágil';
    if (!Number.isInteger(row.shots) || row.shots! < 1) return 'chatarra sin resistencia válida';
    if (!Number.isFinite(row.shootingLead) || row.shootingLead! <= 0) return 'ventana de chatarra inválida';
  }
  if (!row.allowRisk && !row.holeJump && cells.includes('fissure') && (!cells.some(cell => CLEAR.has(cell)) ||
      cells.filter(cell => cell === 'car').length > 1)) return 'fisura sin salida clara';
  if (!row.allowRisk && cells.filter(cell => cell === 'hole').length === 2 && !cells.some(cell => CLEAR.has(cell))) {
    return 'dos pozos sin carril de salida';
  }
  return null;
}

function encounterProblem(rows: SegmentRow[], encounter: Encounter | null, speed: (at: number) => number): InvalidSegment | null {
  const aliens = rows.filter((row): row is SegmentRow & { enemy: Enemy } => Boolean(row.enemy));
  const fail = (reason: string, row: SegmentRow = aliens[0]): InvalidSegment => ({ valid: false, index: Math.max(0, rows.indexOf(row)), reason });
  if (!encounter) return null;
  const { kind, budget, density } = encounter;
  if (!(kind in COMBAT.bonus) || aliens.length !== (kind === 'double' ? 2 : 1)) return fail('cantidad de aliens');
  if (rows.some(row => row.cells.some(cell => ['fragile', 'metal', 'shortcut'].includes(cell)))) {
    return fail('peligros incompatibles con combate');
  }

  let cost = obstacleCost(rows) + COMBAT.bonus[kind];
  for (const row of aliens) {
    const { id, tier } = row.enemy;
    cost += ALIEN_CONFIG.types[id].cost + (row.overheadJump ? RULES.obstacleCost.jump : 0);
    if (!Number.isFinite(row.aimLead) || row.aimLead! <= 0 || !Number.isFinite(row.enemy.handling) ||
        row.enemy.handling <= 0 || row.shootingLead! < row.enemy.cue) return fail('sin ventana de aviso', row);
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
      const { slow, recovery } = ALIEN_CONFIG.types.wing;
      if (settleAt === undefined || !Number.isFinite(settleAt) || settleAt - row.at < (wingCarrySeconds(tier) * slow + recovery) * speed(settleAt) ||
          carry.some(other => other.at - row.at > wingCarrySeconds(tier) * slow * speed(other.at))) {
        return fail('sin margen de aterrizaje', row);
      }
    }
  }

  if (kind === 'double') {
    const [first, second] = aliens;
    if (!Number.isFinite(encounter.pairSeconds) || encounter.pairSeconds! <= 0) return fail('desfase inválido');
    const pair = COMBAT.pairs[first.enemy.id][second.enemy.id];
    if (pair === null || second.at - first.at < encounter.pairSeconds! * speed(second.at) ||
        first.cells.indexOf('alien') === second.cells.indexOf('alien')) return fail('par de aliens incompatible');
    cost += pair;
  }
  if (kind === 'combined' || (kind === 'double' && encounter.combined)) {
    const terrain = rows.filter(row => obstacleCount(row.cells));
    const count = terrain.reduce((sum, row) => sum + obstacleCount(row.cells), 0);
    const [min, max] = COMBAT.combinedDensity.map(fraction => Math.round(terrain.length * density * fraction));
    if (!count || count < min || count > max) return fail('densidad de combate');
  }
  if (cost > budget) return fail('presupuesto excedido');
  return null;
}

// Absolute contact distances; speed is an upper envelope that includes possible boosts.
// A recommended route is returned for debug, while each incoming route must be viable.
export function validateSegment(rows: SegmentRow[], { speed, previous = null, tunnel = false, shootingLead,
  budget = Infinity, encounter = null, uniqueRows = false, recentRows = [] }: ValidationOptions): SegmentResult {
  const atSpeed = typeof speed === 'function' ? speed : () => speed;
  const route: Route[] = [];
  let prior = previous;
  let lastChoice = previous && (routesFor(previous).find(choice => choice.lane === previous.safeLane) ??
    routesFor(previous)[0]);
  const seen = new Set(recentRows);
  for (const [index, row] of rows.entries()) {
    const problem = rowProblem(row, tunnel);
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
    if (row.cells.includes('fragile')) {
      const planLead = shootingLead ?? Math.ceil(barricadeAimSeconds(row.shots!) * velocity);
      if (row.shootingLead! < planLead) return { valid: false, index, reason: 'ventana de disparo insuficiente' };
    }
    const from: Route = lastChoice ?? { lane: 1, action: 'clear' };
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
  const combatProblem = encounterProblem(rows, encounter, atSpeed);
  return combatProblem ?? { valid: true, route };
}
