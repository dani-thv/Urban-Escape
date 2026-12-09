import { LEVEL_CONFIG as RULES } from '@config/GameplayBalance';
import { GAME_CONSTANTS as WORLD } from '@config/GameConfig';
import { mirrored, STREET_PATTERNS, TUNNEL_PATTERNS } from '@config/SegmentPatterns';
import { obstacleCost, obstacleCount, requiredRowGap, routesFor, rowSignature, validateSegment, type SegmentRow, type Encounter } from '@systems/world/SegmentRules';

interface DebugOptions {
  debug: boolean;
  seed: string | number | null;
}

declare global {
  var escapeLNX: DebugOptions | undefined;
}

type Random = () => number;
type Mode = 'template' | 'random';
type Template = typeof STREET_PATTERNS[number] & { baseId?: string };
type WeightContext = { rest?: boolean; scrapWeight?: number };
type Barricade = { health: number; shots: number; shootingLead: number; gateClearLead: number };

export interface PlannedRow extends SegmentRow {
  afterWing?: number;
  intent?: string;
}

export type Layout = string[] | Omit<PlannedRow, 'at'>;

export interface PrepareOptions {
  start: number;
  difficulty: number;
  speed: (at: number) => number;
  budget: number;
  previous?: PlannedRow | null;
  rest?: boolean;
  barricade?: Barricade;
  encounter?: (Encounter & { finish?: (rows: PlannedRow[]) => number }) | null;
  uniqueRows?: boolean;
  exit?: PlannedRow;
  earliestEnemyAt?: number;
  holeJumpSpeed?: number;
}

interface PlannerContext extends PrepareOptions {
  maxRows: number;
  holes?: boolean;
  scrap?: boolean;
  scrapWeight?: number;
  forceScrap?: boolean;
  forceGround?: boolean;
  weakLane?: number;
  density?: number;
}

type PlannerOptions = PlannerContext & { streetPhase: number };
type CheckedSegment = ReturnType<typeof validateSegment>;
type PreparedSegment = (CheckedSegment | { valid: false }) & { rows: PlannedRow[] };

export const runOptions = globalThis.escapeLNX ??= { debug: false, seed: null };

export function debugRun(event: string, state: unknown) {
  if (runOptions.debug) console.debug('[Escape LNX]', event, state);
}

export function createRunRandom(stream: string): Random {
  if (runOptions.seed === null || runOptions.seed === undefined) return Math.random;
  let state = 2166136261;
  for (const char of `${runOptions.seed}:${stream}`) state = Math.imul(state ^ char.codePointAt(0)!, 16777619);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function weightedPick<T>(items: readonly T[], weight: (item: T) => number, random: Random): T | undefined {
  let ticket = random() * items.reduce((total, item) => total + weight(item), 0);
  return items.find(item => (ticket -= weight(item)) < 0) ?? items.at(-1);
}

export function currentPhase(seconds: number, meters: number) {
  for (let index = RULES.phases.length - 1; index > 0; index--) {
    const phase = RULES.phases[index];
    if (seconds >= phase.seconds && meters >= phase.meters) return phase;
  }
  return RULES.phases[0];
}

const LANES = [0, 1, 2];
const OPEN = ['clear', 'ammo', 'heal', 'shortcut'];
const MOVES = ['jump', 'duck', 'lane'] as const;
const CLEAR = () => ['clear', 'clear', 'clear'];
const pick = <T>(values: T[], random: Random): T => values[Math.floor(random() * values.length)];
const templateId = (item: Template) => item.baseId ?? item.id;

function hasStraightLane(rows: PlannedRow[]) {
  return LANES.some(lane => rows.every(row => OPEN.includes(row.cells[lane])));
}

export class SegmentPlanner {
  declare random: Random;
  declare tunnel: boolean;
  declare library: Template[];
  declare mode: Mode | null;
  declare modeStreak: number;
  declare history: string[];
  declare rowMemory: Pick<PlannedRow, 'cells' | 'intent' | 'safeLane'>[];
  declare hardStreak: number;
  declare hardLimit: number;

  constructor(random: Random, tunnel = false) {
    this.random = random;
    this.tunnel = tunnel;
    this.library = mirrored(tunnel ? TUNNEL_PATTERNS : STREET_PATTERNS);
    this.mode = null;
    this.modeStreak = 0;
    this.history = [];
    this.rowMemory = [];
    this.hardStreak = 0;
    this.hardLimit = this.nextHardLimit();
  }

  nextHardLimit() { return pick(RULES.restDifficultStreak, this.random); }

  get needsRest() { return this.hardStreak >= this.hardLimit; }

  allowsMode(mode: Mode) { return this.mode !== mode || this.modeStreak < RULES.maxModeStreak; }

  templateWeight(item: Template, context: WeightContext) {
    const repetitions = this.history.filter(id => id === templateId(item)).length;
    const scarcity = item.tags.reduce((boost, tag) => (MOVES as readonly string[]).includes(tag)
      ? boost * this.actionWeight(tag, this.rowMemory) : boost, 1);
    const recent = this.rowMemory.slice(0, 2);
    const duplicates = item.rows.filter(cells => recent.some(row => rowSignature(row.cells) === rowSignature(cells))).length;
    return item.weight * scarcity * RULES.recentTemplateWeight ** repetitions * RULES.repeatWeight ** duplicates *
      (context.rest && item.tags.includes('rest') ? RULES.restTemplateWeight : 1) *
      (item.tags.includes('scrap') ? context.scrapWeight! : 1);
  }

  track(mode: Mode | null, templates: Template[], rows: PlannedRow[], { rest, hard }: { rest?: boolean; hard: boolean }) {
    if (mode) {
      this.modeStreak = this.mode === mode ? this.modeStreak + 1 : 1;
      this.mode = mode;
    }
    if (templates.length) this.history.unshift(...templates.map(templateId).reverse());
    this.history.length = Math.min(this.history.length, RULES.memoryTemplates);
    for (const row of rows) {
      if (obstacleCount(row.cells)) this.rowMemory.unshift(row);
    }
    this.rowMemory.length = Math.min(this.rowMemory.length, RULES.memoryRows);
    this.hardStreak = hard ? this.hardStreak + 1 : 0;
    if (rest) this.hardLimit = this.nextHardLimit();
  }

  next(context: PlannerContext) {
    const rest = context.rest || this.needsRest;
    const difficulty = rest ? 1 : context.difficulty;
    const budget = rest ? RULES.streetRestBudget : context.budget;
    const hardCost = this.tunnel ? RULES.hardCost : RULES.streetHardCosts[context.difficulty - 1];
    const mode = this.modeStreak >= RULES.maxModeStreak
      ? (this.mode === 'template' ? 'random' : 'template')
      : (this.random() < RULES.templateChance ? 'template' : 'random');
    const options = {
      ...context, rest, difficulty, budget, streetPhase: context.difficulty,
      maxRows: rest ? Math.min(context.maxRows, this.tunnel ? RULES.restRows : RULES.streetRestRows)
        : !this.tunnel && difficulty === 1 ? 1 : context.maxRows,
      holes: !rest && context.holes, scrap: !rest && context.scrap, uniqueRows: mode === 'random'
    };

    let templates: Template[] = [];
    let result: PreparedSegment | undefined;
    if (options.scrap && options.forceScrap) {
      result = this.prepare(this.scrapRows(options), { ...options, uniqueRows: false });
    } else if (options.holes && options.forceGround) {
      const side = this.random() < RULES.templateChance ? 0 : 2;
      const fissure = CLEAR();
      const hole = CLEAR();
      fissure[side] = 'fissure';
      if (options.difficulty >= 3 && this.random() < RULES.templateChance) {
        fissure[this.random() < RULES.templateChance ? 1 : 2 - side] = 'fissure';
      } else {
        fissure[2 - side] = 'duck';
      }
      hole[2 - side] = 'hole';
      hole[side] = pick(['jump', 'duck'], this.random);
      hole[1] = 'car';
      if (this.random() < RULES.multiHoleChance[difficulty - 1]) {
        hole[side] = 'hole';
        hole[1] = difficulty >= 4 && this.random() < RULES.fullWidthHoleChance[difficulty - 1]
          ? 'hole' : 'clear';
      }
      const layouts = this.random() < RULES.templateChance ? [fissure, hole] : [hole, fissure];
      if (difficulty >= 4) layouts.push(side === 0 ? ['car', 'duck', 'clear'] : ['clear', 'duck', 'car']);
      if (difficulty >= 4) layouts.push(side === 0 ? ['clear', 'jump', 'car'] : ['car', 'jump', 'clear']);
      result = this.prepare(layouts, options);
    } else if (mode === 'template') {
      ({ templates, result } = this.chooseTemplates(options));
    } else {
      for (let attempt = 0; attempt < RULES.templateAttempts && !result; attempt++) {
        const rows = this.randomRows(options);
        const check = this.prepare(rows, options);
        if (check.valid && (this.tunnel || rest || difficulty < 2 || !hasStraightLane(check.rows))) result = check;
        // A malformed random sequence is regenerated around a new route.
      }
    }
    const minimumRows = difficulty >= 4 ? 4 : 2;
    if (!this.tunnel && (!result?.valid || (rest && (context.difficulty >= 2
      ? !result.rows.some(row => obstacleCount(row.cells) >= 2)
      : obstacleCost(result.rows) < RULES.obstacleCost.jump)) ||
        (!rest && difficulty >= 2 && !result.rows.some(row => row.shots) &&
          (hasStraightLane(result.rows) || result.rows.filter(row => obstacleCount(row.cells)).length <
            (options.forceGround ? 2 : minimumRows))))) {
      // A respite keeps a clear route through a pair of light obstacles.
      const side = (context.previous?.safeLane ?? 1) === 0 ? 2 : 0;
      const entry = CLEAR();
      const follow = CLEAR();
      entry[side] = 'jump';
      follow[2 - side] = 'duck';
      if (!rest && difficulty >= 2) {
        entry[side] = 'car';
        entry[1] = 'duck';
        follow[2 - side] = 'car';
        follow[1] = 'jump';
      }
      let layouts = [entry, follow];
      if (rest && context.difficulty >= 2) {
        entry[2 - side] = 'duck';
        layouts = [entry];
      }
      if (!rest && difficulty >= 4) {
        const third = [...entry];
        const fourth = [...follow];
        third[1] = 'jump';
        fourth[1] = 'duck';
        layouts.push(third, fourth);
      }
      result = this.prepare(layouts.slice(0, options.maxRows), { ...options, uniqueRows: false });
      templates = [];
    }
    if (!result?.valid && !this.tunnel) {
      const cells = CLEAR();
      const lane = pick(LANES, this.random);
      cells[lane] = pick(['jump', 'duck', 'car'], this.random);
      if (context.difficulty >= 2) {
        cells[(lane + pick([1, 2], this.random)) % 3] = cells[lane] === 'jump' ? 'duck' : 'jump';
      }
      result = this.prepare([cells], { ...options, uniqueRows: false });
      templates = [];
    }
    if (!result?.valid && this.tunnel) result = this.prepare([CLEAR()], options);
    const prepared = result!;
    const rows = prepared.valid ? prepared.rows : [];
    const spent = obstacleCost(rows);
    const hard = rows.some(row => row.shots) || spent >= hardCost;
    this.track(mode, templates, rows, { rest, hard });
    return { rows, mode, difficulty, template: templates.map(item => item.id), rest, hard, spent, budget, route: prepared.valid ? prepared.route : undefined };
  }

  chooseTemplates(options: PlannerOptions) {
    const pool = this.library.filter(item => item.difficulty <= options.difficulty &&
      (!options.rest || item.tags.includes('rest')) &&
      (this.tunnel || options.rest || options.difficulty > 1 || obstacleCount(item.rows[0]) > 0) &&
      (item.rows.length <= options.maxRows || (options.rest && item.tags.includes('rest')) || options.difficulty === 1) &&
      (options.scrap || !item.tags.includes('scrap')) && (options.holes || !item.tags.includes('hole')) &&
      this.mayUse(item));
    const chance = RULES.macroChance[options.difficulty - 1];
    let count = this.random() < chance ? (this.random() < RULES.thirdTemplateChance ? 3 : 2) : 1;
    const templates: Template[] = [];
    let layouts: string[][] = [];
    let result: PreparedSegment | undefined;
    for (let attempt = 0; attempt < RULES.templateAttempts && templates.length < count && pool.length; attempt++) {
      const candidates = pool.filter(item => !templates.some(selected => templateId(selected) === templateId(item)) &&
        (!templates.length || (!item.tags.includes('scrap') && !templates.some(selected => selected.tags.includes('scrap')))));
      const item = weightedPick(candidates, candidate => this.templateWeight(candidate, options), this.random);
      if (!item) break;
      pool.splice(pool.indexOf(item), 1);
      if (options.rest && result) break;
      const variant = this.templateVariant(item, options);
      const candidate = [...layouts, ...variant];
      if (candidate.length > options.maxRows || obstacleCost(candidate) > options.budget ||
          candidate.filter(cells => cells.includes('hole')).length > 2) continue;
      const check = this.prepare(candidate, options);
      if (!check.valid) continue;
      layouts = candidate;
      templates.push(item);
      result = check;
      if (!this.tunnel && !options.rest && options.difficulty >= 2 && !item.tags.includes('scrap') &&
          (hasStraightLane(check.rows) || check.rows.length < (options.difficulty >= 4 ? 4 : 2))) {
        count = Math.max(count, Math.min(3, templates.length + 1));
      }
    }
    return { templates, result };
  }

  mayUse(template: Template) {
    const id = templateId(template);
    return this.history.slice(0, RULES.maxTemplateStreak).filter(recent => recent === id).length < RULES.maxTemplateStreak;
  }

  templateVariant(item: Template, options: PlannerOptions) {
    const rows: string[][] = item.rows.slice(0, options.maxRows).map(row => [...row]);
    if (item.tags.includes('scrap')) {
      const [approach, entry, gate] = this.scrapRows(options);
      return [...rows.slice(0, -2), approach, entry, gate].slice(-options.maxRows);
    }
    if (options.rest) return rows;
    const row = pick(rows, this.random);
    if (!this.tunnel && item.tags.includes('posture-variants')) {
      this.varyPosture(rows);
    }
    if (!this.tunnel && row && this.random() < RULES.shiftChance) {
      const side = pick([-1, 1], this.random);
      // Shift only when an empty shoulder can absorb the entire row.
      if (row[side < 0 ? 0 : 2] === 'clear') {
        if (side < 0) { row.shift(); row.push('clear'); }
        else { row.pop(); row.unshift('clear'); }
      }
    }
    if (!this.tunnel && row && options.holes && !rows.some(cells => cells.includes('hole')) &&
        this.random() < RULES.equivalentChance) {
      const lane = row.findIndex(cell => cell === 'jump');
      if (lane >= 0 && (OPEN.includes(row[lane - 1]) || OPEN.includes(row[lane + 1]))) row[lane] = 'hole';
    }
    if (!this.tunnel && row && this.random() < RULES.optionalPickupChance) {
      const lane = row.indexOf('clear');
      if (lane >= 0) row[lane] = pick(['ammo', 'heal'], this.random);
    }
    return rows;
  }

  actionWeight(action: string, memory: Pick<PlannedRow, 'intent'>[]) {
    const recent = memory.findIndex(row => row.intent === action);
    if (recent < 0 || recent >= RULES.overdueRows) return RULES.overdueWeight;
    const repeats = memory.slice(0, RULES.overdueRows).filter(row => row.intent === action).length;
    return RULES.repeatWeight ** repeats;
  }

  scrapRows({ difficulty, weakLane, holes }: Pick<PlannerContext, 'difficulty' | 'weakLane' | 'holes'>) {
    const lane = weakLane! + 1;
    const side = (lane + pick([1, 2], this.random)) % 3;
    const other = 3 - lane - side;
    const gate = ['metal', 'metal', 'metal'];
    const approach = CLEAR();
    const entry = CLEAR();
    gate[lane] = 'fragile';
    approach[lane] = pick(['car', 'jump', 'duck'], this.random);
    approach[side] = pick(['jump', 'duck'], this.random);
    entry[lane] = 'ammo';
    entry[side] = pick(['car', 'jump', 'duck', ...(holes ? ['hole'] : []), ...(difficulty >= 3 ? ['fissure'] : [])], this.random);
    if (difficulty >= 3) entry[other] = pick(['car', 'jump', 'duck'], this.random);
    return [approach, entry, gate];
  }

  varyPosture(rows: string[][]) {
    const choices = rows.flatMap(cells => cells.flatMap((cell, lane) =>
      cell === 'jump' || cell === 'duck' ? [{ cells, lane }] : []));
    if (choices.length && this.random() < RULES.templateChance) {
      const { cells, lane } = pick(choices, this.random);
      cells[lane] = cells[lane] === 'jump' ? 'duck' : 'jump';
    }
  }

  randomStreetRows({ difficulty, holes, budget, maxRows, previous }: Pick<PlannerContext, 'difficulty' | 'holes' | 'budget' | 'maxRows' | 'previous'>) {
    const width = RULES.randomStreetCells[difficulty - 1];
    const count = Math.min(maxRows, RULES.streetRowTargets[difficulty - 1]);
    const types: (keyof typeof RULES.obstacleCost)[] = ['car', 'jump', 'duck', ...(difficulty >= 2 ? ['fissure'] as const : []), ...(holes ? ['hole'] as const : [])];
    const rows = [];
    let lastOpen = previous?.safeLane;
    for (let index = 0; index < count && budget >= width * RULES.obstacleCost.jump; index++) {
      const cells = CLEAR();
      const open = pick(LANES.filter(lane => lane !== lastOpen), this.random);
      const occupied = width === 3 ? LANES : width === 2 ? LANES.filter(lane => lane !== open) : [pick(LANES, this.random)];
      const variety = [...this.rowMemory.slice(0, 3), ...rows.slice(-2)];
      for (const [slot, lane] of occupied.entries()) {
        const available = types.filter(type => RULES.obstacleCost[type] <=
          budget - (occupied.length - slot - 1) * RULES.obstacleCost.jump);
        const type = weightedPick(available, cell => RULES.repeatWeight ** variety
          .filter(row => row.cells.includes(cell)).length, this.random);
        cells[lane] = type!;
        budget -= RULES.obstacleCost[type!];
      }
      rows.push({ cells, allowRisk: width === 3 });
      lastOpen = open;
    }
    return rows;
  }

  randomRows({ difficulty, budget, maxRows, holes, rest, scrap, scrapWeight, weakLane, previous, density, streetPhase }: PlannerOptions) {
    if (!this.tunnel && scrap && this.random() < Math.min(RULES.randomScrapCap, scrapWeight! * RULES.randomScrapFactor)) {
      return this.scrapRows({ difficulty, weakLane, holes });
    }
    if (rest) {
      const cells = CLEAR();
      if (!this.tunnel && streetPhase >= 2) {
        const lane = pick(LANES, this.random);
        cells[lane] = 'jump';
        cells[(lane + pick([1, 2], this.random)) % 3] = 'duck';
      } else if (this.random() < RULES.restObstacleChance) {
        cells[pick(LANES, this.random)] = pick(['jump', 'duck'], this.random);
      }
      return [cells];
    }
    if (!this.tunnel) return this.randomStreetRows({ difficulty, holes, budget, maxRows, previous });
    const count = Math.min(maxRows, 1 + Math.floor(this.random() * Math.min(difficulty, RULES.randomMaxRows)));
    const types = ['jump', 'duck', 'wall'] as const;
    const memory = this.rowMemory.slice();
    let safe = previous?.safeLane ?? pick(LANES, this.random);
    const rows = [];
    for (let index = 0; index < count && budget >= RULES.obstacleCost.jump; index++) {
      const prior = safe;
      const intent = weightedPick(MOVES, action => this.actionWeight(action, memory), this.random)!;
      // Longer crossings are eligible when the row has the budget for a proper funnel.
      const lanes = LANES.filter(lane => !(intent === 'lane' && prior === lane) &&
        (Math.abs(prior - lane) < 2 || difficulty >= 3));
      safe = weightedPick(lanes, lane => {
        const distance = Math.abs(prior - lane);
        const repeats = memory.filter(row => row.safeLane === lane).length;
        return (distance === 1 ? RULES.adjacentWeight : distance === 2 ? RULES.crossWeight : 1) *
          RULES.repeatWeight ** repeats;
      }, this.random)!;
      const cells = CLEAR();
      const routeOpenChance = RULES.routeOpenChance - (difficulty - 1) * RULES.routeOpenStep;
      if (intent !== 'lane' && this.random() >= routeOpenChance && budget >= RULES.obstacleCost[intent]) {
        cells[safe] = intent;
      }
      const targetDensity = Math.min(3, Math.max(1, Math.round((density ?? RULES.rowDensity[difficulty - 1]) +
        this.random() - 0.5)));
      const neighbours = LANES.filter(lane => lane !== safe)
        .sort((a, b) => Number(b === prior) - Number(a === prior));
      for (const lane of neighbours) {
        if (obstacleCount(cells) >= targetDensity) break;
        const legal = types.filter(type => {
          if (type === 'wall' && lane === 1) return false;
          if (obstacleCost([cells]) + RULES.obstacleCost[type] > budget) return false;
          const candidate = [...cells];
          candidate[lane] = type;
          return !candidate.every(cell => cell === 'jump') && !candidate.every(cell => cell === 'duck');
        });
        const type = weightedPick(legal, option => RULES.repeatWeight ** memory.slice(0, RULES.overdueRows)
          .filter(row => row.cells.includes(option)).length *
          (intent === 'lane' && option !== 'jump' && option !== 'duck' ? RULES.adjacentWeight : 1), this.random);
        if (!type) continue;
        cells[lane] = type;
      }
      if (!obstacleCount(cells)) break;
      const row = { cells, safeLane: safe, intent: cells[safe] === 'clear' ? 'lane' : cells[safe] };
      budget -= obstacleCost([cells]);
      rows.push(row);
      memory.unshift(row);
    }
    return rows.length ? rows : [CLEAR()];
  }

  compactStreetLayouts(layouts: Layout[]) {
    const cellsOf = (layout: Layout) => Array.isArray(layout) ? layout : layout.cells;
    const hasHazard = (layout: Layout) => obstacleCount(cellsOf(layout)) > 0;
    if (!layouts.some(hasHazard)) return layouts;
    const copies = layouts.map(layout => Array.isArray(layout) ? [...layout] : { ...layout, cells: [...layout.cells] });
    for (const [index, layout] of copies.entries()) {
      if (hasHazard(layout)) continue;
      const next = copies.slice(index + 1).find(hasHazard);
      const previous = copies.slice(0, index).reverse().find(hasHazard);
      for (const supply of cellsOf(layout)) {
        if (supply === 'clear') continue;
        for (const neighbour of [next, previous]) {
          if (!neighbour) continue;
          const cells = cellsOf(neighbour);
          const lane = cells.indexOf('clear');
          if (lane < 0) continue;
          cells[lane] = supply;
          break;
        }
      }
    }
    return copies.filter(hasHazard);
  }

  prepare(layouts: Layout[], options: PrepareOptions): PreparedSegment {
    const { speed, previous, barricade, encounter = null } = options;
    const validation = { speed, previous, tunnel: this.tunnel, budget: options.budget, encounter,
      shootingLead: barricade?.shootingLead, uniqueRows: options.uniqueRows,
      recentRows: options.uniqueRows ? this.rowMemory.slice(0, 2).map(row => rowSignature(row.cells)) : [] };
    const rows: PlannedRow[] = [];
    let wing: PlannedRow | null = null;
    const sequence = this.tunnel || encounter ? layouts : this.compactStreetLayouts(layouts);
    for (const layout of sequence) {
      const row: PlannedRow = Array.isArray(layout) ? { cells: [...layout], at: options.start }
        : { ...layout, cells: [...layout.cells], at: options.start };
      row.at = row.enemy ? Math.max(options.start, options.earliestEnemyAt ?? options.start) : options.start;
      if (!this.tunnel && !options.rest && !row.carry) {
        row.minSeconds = Math.max(row.minSeconds ?? 0, RULES.streetMinRowGap[options.difficulty - 1]);
      }
      row.shots ??= 0;
      row.shootingLead ??= 0;
      if (row.cells.includes('fragile')) Object.assign(row, barricade);
      const holesInRow = row.cells.filter(cell => cell === 'hole').length;
      const carHoleFissure = holesInRow === 1 && row.cells.includes('car') && row.cells.includes('fissure');
      if (holesInRow === 3 || carHoleFissure) {
        const { length, rimRadius, clearance } = RULES.roadHole;
        const airWindow = 2 * Math.sqrt(WORLD.JUMP_VELOCITY ** 2 - 2 * WORLD.GRAVITY * clearance) /
          WORLD.GRAVITY - RULES.frameMargin;
        if ((options.holeJumpSpeed ?? 0) * airWindow >= length * rimRadius) {
          row.holeJump = true;
        } else if (!row.allowRisk) {
          const lane = carHoleFissure ? row.cells.indexOf('car') : pick(LANES, this.random);
          row.cells[lane] = 'clear';
        }
      }
      const prior = rows.at(-1) ?? previous;
      if (!routesFor(row).length) return { valid: false, rows: [] };
      // A candidate that fails to settle must not stall the frame.
      let settled = false;
      for (let attempt = 0; attempt < RULES.maxSpacingPasses; attempt++) {
        const velocity = speed(row.at);
        const rowGap = prior ? prior.at + requiredRowGap(prior, row, velocity, encounter) : row.at;
        const landingGap = row.afterWing && wing ? wing.at + Math.ceil(row.afterWing * velocity) : row.at;
        const nextAt = Math.max(row.at, rowGap, landingGap);
        if (!Number.isFinite(nextAt)) break;
        if (nextAt === row.at) {
          settled = true;
          break;
        }
        row.at = nextAt;
      }
      if (!settled) return { valid: false, rows: [] };
      if (options.exit && row.at >= options.exit.at) return { valid: false, rows: [] };
      rows.push(row);
      if (row.enemy?.id === 'wing') wing = row;
    }
    for (const [index, row] of rows.entries()) {
      const route = routesFor(row);
      const lane = rows[index - 1]?.safeLane ?? previous?.safeLane;
      const moves = route.filter(choice => choice.lane !== lane);
      const preferred = moves.length && lane !== undefined && row.cells[lane] && !OPEN.includes(row.cells[lane]) ? moves : route;
      const chosen = preferred.find(choice => choice.lane === row.safeLane) ??
        weightedPick(preferred, choice => this.actionWeight(choice.action === 'clear' ? 'lane' : choice.action, this.rowMemory) *
          RULES.repeatWeight ** this.rowMemory.filter(old => old.safeLane === choice.lane).length, this.random);
      row.safeLane = chosen!.lane;
      row.intent = chosen!.action === 'clear' ? 'lane' : chosen!.action;
    }
    if (encounter?.finish) encounter.end = encounter.finish(rows);
    const check = validateSegment(rows, validation);
    if (!check.valid) return { ...check, rows: [] };
    for (const [index, choice] of check.route.entries()) {
      rows[index].safeLane = choice.lane;
      rows[index].intent = choice.action === 'clear' ? 'lane' : choice.action;
    }
    if (options.exit && rows.length && !validateSegment([options.exit], {
      ...validation, previous: rows.at(-1), uniqueRows: false, encounter: null
    }).valid) return { valid: false, rows: [] };
    return { ...check, rows };
  }
}
