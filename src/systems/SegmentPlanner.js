import { LEVEL_CONFIG as RULES } from '../config/GameplayBalance.js';
import { mirrored, STREET_PATTERNS, TUNNEL_PATTERNS } from '../config/SegmentPatterns.js';
import { obstacleCost, obstacleCount, requiredRowGap, routesFor, rowSignature, validateSegment } from './SegmentRules.js';

export const runOptions = globalThis.escapeLNX ??= { debug: false, seed: null };

export function debugRun(event, state) {
  if (runOptions.debug) console.debug('[Escape LNX]', event, state);
}

export function createRunRandom(stream) {
  if (runOptions.seed === null || runOptions.seed === undefined) return Math.random;
  let state = 2166136261;
  for (const char of `${runOptions.seed}:${stream}`) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function weightedPick(items, weight, random) {
  let ticket = random() * items.reduce((total, item) => total + weight(item), 0);
  return items.find(item => (ticket -= weight(item)) < 0) ?? items.at(-1);
}

export function currentPhase(seconds, meters) {
  return RULES.phases.findLast(phase => seconds >= phase.seconds && meters >= phase.meters);
}

const LANES = [0, 1, 2];
const OPEN = ['clear', 'ammo', 'heal', 'shortcut'];
const MOVES = ['jump', 'duck', 'lane'];
const CLEAR = () => ['clear', 'clear', 'clear'];
const pick = (values, random) => values[Math.floor(random() * values.length)];
const templateId = item => item.baseId ?? item.id;

export class SegmentPlanner {
  constructor(random, tunnel = false) {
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

  allowsMode(mode) { return this.mode !== mode || this.modeStreak < RULES.maxModeStreak; }

  templateWeight(item, context) {
    const repetitions = this.history.filter(id => id === templateId(item)).length;
    const scarcity = item.tags.reduce((boost, tag) => MOVES.includes(tag)
      ? boost * this.actionWeight(tag, this.rowMemory) : boost, 1);
    const recent = this.rowMemory.slice(0, 2);
    const duplicates = item.rows.filter(cells => recent.some(row => rowSignature(row.cells) === rowSignature(cells))).length;
    return item.weight * scarcity * RULES.recentTemplateWeight ** repetitions * RULES.repeatWeight ** duplicates *
      (context.rest && item.tags.includes('rest') ? RULES.restTemplateWeight : 1) *
      (item.tags.includes('scrap') ? context.scrapWeight : 1);
  }

  track(mode, templates, rows, { rest, hard }) {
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

  next(context) {
    const rest = context.rest || this.needsRest;
    const difficulty = rest ? 1 : context.difficulty;
    const budget = rest ? RULES.streetRestBudget : context.budget;
    const hardCost = this.tunnel ? RULES.hardCost : RULES.streetHardCosts[context.difficulty - 1];
    const mode = this.modeStreak >= RULES.maxModeStreak
      ? (this.mode === 'template' ? 'random' : 'template')
      : (this.random() < RULES.templateChance ? 'template' : 'random');
    const options = {
      ...context, rest, difficulty, budget,
      maxRows: rest ? Math.min(context.maxRows, this.tunnel ? RULES.restRows : RULES.streetRestRows) : context.maxRows,
      holes: !rest && context.holes, scrap: !rest && context.scrap, uniqueRows: mode === 'random'
    };

    let templates = [];
    let result;
    if (options.scrap && options.forceScrap) {
      const gate = ['metal', 'metal', 'metal'];
      const entry = CLEAR();
      gate[options.weakLane + 1] = 'fragile';
      entry[options.weakLane + 1] = 'ammo';
      result = this.prepare([entry, gate], options);
    } else if (options.holes && options.forceGround) {
      const side = this.random() < RULES.templateChance ? 0 : 2;
      const fissure = CLEAR();
      const hole = CLEAR();
      fissure[side] = 'fissure';
      fissure[2 - side] = 'duck';
      hole[2 - side] = 'hole';
      hole[side] = 'car';
      const layouts = this.random() < RULES.templateChance ? [fissure, hole] : [hole, fissure];
      result = this.prepare(layouts, options);
    } else if (mode === 'template') {
      ({ templates, result } = this.chooseTemplates(options));
    } else {
      for (let attempt = 0; attempt < RULES.templateAttempts && !result; attempt++) {
        const rows = this.randomRows(options);
        const check = this.prepare(rows, options);
        if (check.valid) result = check;
        // A malformed random sequence is regenerated around a new route.
      }
    }
    if (!this.tunnel && (!result?.valid || (rest && obstacleCost(result.rows) < RULES.obstacleCost.jump) ||
        (!rest && difficulty >= 2 && result.rows.filter(row => obstacleCount(row.cells)).length < 2 &&
          !result.rows.some(row => row.shots)))) {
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
      result = this.prepare([entry, follow].slice(0, options.maxRows), { ...options, uniqueRows: false });
      templates = [];
    }
    if (!result?.valid) result = this.prepare([CLEAR()], options);
    const rows = result.valid ? result.rows : [];
    const spent = obstacleCost(rows);
    const hard = rows.some(row => row.shots) || spent >= hardCost;
    this.track(mode, templates, rows, { rest, hard });
    return { rows, mode, difficulty, template: templates.map(item => item.id), rest, hard, spent, budget, route: result.route };
  }

  chooseTemplates(options) {
    const pool = this.library.filter(item => item.difficulty <= options.difficulty &&
      (!options.rest || item.tags.includes('rest')) &&
      (item.rows.length <= options.maxRows || (options.rest && item.tags.includes('rest'))) &&
      (options.scrap || !item.tags.includes('scrap')) && (options.holes || !item.tags.includes('hole')) &&
      this.mayUse(item));
    const chance = RULES.macroChance[options.difficulty - 1];
    const count = this.random() < chance ? (this.random() < RULES.thirdTemplateChance ? 3 : 2) : 1;
    let templates = [];
    let layouts = [];
    let result;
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
          candidate.reduce((holes, cells) => holes + cells.filter(cell => cell === 'hole').length, 0) > 1) continue;
      const check = this.prepare(candidate, options);
      if (!check.valid) continue;
      layouts = candidate;
      templates.push(item);
      result = check;
    }
    return { templates, result };
  }

  mayUse(template) {
    const id = templateId(template);
    return this.history.slice(0, RULES.maxTemplateStreak).filter(recent => recent === id).length < RULES.maxTemplateStreak;
  }

  templateVariant(item, options) {
    const rows = item.rows.slice(0, options.maxRows).map(row => [...row]);
    if (item.tags.includes('scrap')) {
      rows.at(-2).fill('clear');
      rows.at(-2)[options.weakLane + 1] = 'ammo';
      rows.at(-1).fill('metal');
      rows.at(-1)[options.weakLane + 1] = 'fragile';
      return rows;
    }
    if (options.rest) return rows;
    const row = pick(rows, this.random);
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

  actionWeight(action, memory) {
    const recent = memory.findIndex(row => row.intent === action);
    if (recent < 0 || recent >= RULES.overdueRows) return RULES.overdueWeight;
    const repeats = memory.slice(0, RULES.overdueRows).filter(row => row.intent === action).length;
    return RULES.repeatWeight ** repeats;
  }

  randomRows({ difficulty, budget, maxRows, holes, rest, scrap, scrapWeight, weakLane, previous, density }) {
    if (!this.tunnel && scrap && this.random() < Math.min(RULES.randomScrapCap, scrapWeight * RULES.randomScrapFactor)) {
      const entry = CLEAR();
      entry[weakLane + 1] = 'ammo';
      const gate = ['metal', 'metal', 'metal'];
      gate[weakLane + 1] = 'fragile';
      return [entry, gate];
    }
    if (rest) {
      const cells = CLEAR();
      if (this.random() < RULES.restObstacleChance) cells[pick(LANES, this.random)] = pick(['jump', 'duck'], this.random);
      return [cells];
    }
    const count = Math.min(maxRows, this.tunnel ? 1 + Math.floor(this.random() * Math.min(difficulty, RULES.randomMaxRows)) :
      RULES.streetRowTargets[difficulty - 1]);
    const types = this.tunnel ? ['jump', 'duck', 'wall'] :
      ['jump', 'duck', 'car', ...(difficulty >= 2 ? ['fissure'] : []), ...(holes ? ['hole'] : [])];
    const memory = this.rowMemory.slice();
    let safe = previous?.safeLane ?? pick(LANES, this.random);
    let holePlaced = false;
    const rows = [];
    for (let index = 0; index < count && budget >= RULES.obstacleCost.jump; index++) {
      const prior = safe;
      const intent = weightedPick(MOVES, action => this.actionWeight(action, memory), this.random);
      // Longer crossings are eligible when the row has the budget for a proper funnel.
      const lanes = LANES.filter(lane => !(intent === 'lane' && prior === lane) &&
        (Math.abs(prior - lane) < 2 || difficulty >= 3));
      safe = weightedPick(lanes, lane => {
        const distance = Math.abs(prior - lane);
        const repeats = memory.filter(row => row.safeLane === lane).length;
        return (distance === 1 ? RULES.adjacentWeight : distance === 2 ? RULES.crossWeight : 1) *
          RULES.repeatWeight ** repeats;
      }, this.random);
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
          if (type === 'wall' && lane === 1 || type === 'hole' && holePlaced) return false;
          if (obstacleCost([cells]) + RULES.obstacleCost[type] > budget) return false;
          const candidate = [...cells];
          candidate[lane] = type;
          if (candidate.every(cell => cell === 'jump') || candidate.every(cell => cell === 'duck')) return false;
          return !candidate.some((cell, at) => (cell === 'hole' || cell === 'fissure') &&
            !OPEN.includes(candidate[at - 1]) && !OPEN.includes(candidate[at + 1])) &&
            (!candidate.includes('fissure') || candidate.filter(cell => cell === 'car').length <= 1);
        });
        const type = weightedPick(legal, option => RULES.repeatWeight ** memory.slice(0, RULES.overdueRows)
          .filter(row => row.cells.includes(option)).length *
          (intent === 'lane' && option !== 'jump' && option !== 'duck' ? RULES.adjacentWeight : 1), this.random);
        if (!type) continue;
        cells[lane] = type;
        holePlaced ||= type === 'hole';
      }
      if (!obstacleCount(cells)) break;
      const row = { cells, safeLane: safe, intent: cells[safe] === 'clear' ? 'lane' : cells[safe] };
      budget -= obstacleCost([cells]);
      rows.push(row);
      memory.unshift(row);
    }
    return rows.length ? rows : [CLEAR()];
  }

  prepare(layouts, options) {
    const { speed, previous, barricade, ammo = 0, encounter = null } = options;
    const validation = { speed, previous, tunnel: this.tunnel, ammo, budget: options.budget, encounter,
      shootingLead: barricade?.shootingLead, uniqueRows: options.uniqueRows,
      recentRows: options.uniqueRows ? this.rowMemory.slice(0, 2).map(row => rowSignature(row.cells)) : [] };
    const rows = [];
    for (const layout of layouts) {
      const row = Array.isArray(layout) ? { cells: [...layout] } : { ...layout, cells: [...layout.cells] };
      row.at = options.start;
      row.shots ??= 0;
      row.shootingLead ??= 0;
      if (row.cells.includes('fragile')) Object.assign(row, barricade);
      const prior = rows.at(-1) ?? previous;
      if (!routesFor(row).length) return { valid: false, rows: [] };
      if (row.afterWing) {
        const wing = rows.findLast(candidate => candidate.enemy?.id === 'wing');
        if (wing) row.at = wing.at + Math.ceil(row.afterWing * speed(wing.at));
      }
      if (prior) {
        // Evaluate the envelope again after stretching for lane or posture transitions.
        let minAt;
        do {
          minAt = prior.at + requiredRowGap(prior, row, speed(row.at), encounter);
          if (minAt <= row.at) break;
          row.at = minAt;
        } while (Number.isFinite(minAt));
      }
      if (row.afterWing) {
        const wing = rows.findLast(candidate => candidate.enemy?.id === 'wing');
        while (wing && row.at < wing.at + Math.ceil(row.afterWing * speed(row.at))) {
          row.at = wing.at + Math.ceil(row.afterWing * speed(row.at));
        }
      }
      if (options.exit && row.at >= options.exit.at) return { valid: false, rows: [] };
      rows.push(row);
    }
    for (const [index, row] of rows.entries()) {
      const route = routesFor(row);
      const lane = rows[index - 1]?.safeLane ?? previous?.safeLane;
      const moves = route.filter(choice => choice.lane !== lane);
      const preferred = moves.length && row.cells[lane] && !OPEN.includes(row.cells[lane]) ? moves : route;
      const chosen = preferred.find(choice => choice.lane === row.safeLane) ??
        weightedPick(preferred, choice => this.actionWeight(choice.action === 'clear' ? 'lane' : choice.action, this.rowMemory) *
          RULES.repeatWeight ** this.rowMemory.filter(old => old.safeLane === choice.lane).length, this.random);
      row.safeLane = chosen.lane;
      row.intent = chosen.action === 'clear' ? 'lane' : chosen.action;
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
