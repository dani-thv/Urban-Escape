import { LEVEL_CONFIG as RULES } from '../config/GameplayBalance.js';
import { STREET_PATTERNS, TUNNEL_PATTERNS } from '../config/SegmentPatterns.js';
import { requiredRowGap, validateSegment } from './SegmentRules.js';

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

const allClear = () => ['clear', 'clear', 'clear'];
const pick = (values, random) => values[Math.floor(random() * values.length)];
const costOf = rows => rows.flat().reduce((sum, cell) => sum + (RULES.obstacleCost[cell] ?? 0), 0);

export class SegmentPlanner {
  constructor(random, tunnel = false) {
    this.random = random;
    this.tunnel = tunnel;
    this.library = tunnel ? TUNNEL_PATTERNS : STREET_PATTERNS;
    this.mode = null;
    this.modeStreak = 0;
    this.history = [];
    this.hardStreak = 0;
    this.hardLimit = this.nextHardLimit();
  }

  nextHardLimit() { return this.random() < 0.5 ? 2 : 3; }

  next(context) {
    const rest = context.rest || this.hardStreak >= this.hardLimit;
    const difficulty = rest ? 1 : context.difficulty;
    const budget = rest ? RULES.phases[0].budget : context.budget;
    const mode = this.modeStreak >= RULES.maxModeStreak
      ? (this.mode === 'template' ? 'random' : 'template')
      : (this.random() < RULES.templateChance ? 'template' : 'random');
    const options = {
      ...context, rest, difficulty, budget, maxRows: rest ? 1 : context.maxRows,
      holes: !rest && context.holes, scrap: !rest && context.scrap
    };
    let template = null;
    let cells;

    if (mode === 'template') {
      const pool = this.library.filter(item => item.difficulty <= difficulty &&
        (item.rows.length <= options.maxRows || !item.tags.includes('scrap')) &&
        costOf(item.rows.slice(0, options.maxRows)) <= budget &&
        !(this.history.length >= RULES.maxTemplateStreak &&
          this.history.slice(0, RULES.maxTemplateStreak).every(id => id === item.id)) &&
        (options.scrap || !item.tags.includes('scrap')) &&
        (options.holes || !item.tags.includes('hole')) &&
        (!rest || item.difficulty === 1));
      template = weightedPick(pool, item => item.weight *
        (this.history.includes(item.id) ? RULES.recentTemplateWeight : 1) *
        (item.tags.includes('scrap') ? options.scrapWeight : 1) *
        (rest && item.tags.includes('rest') ? 4 : 1) *
        (item.difficulty === difficulty ? 1.6 : 1), this.random);
      if (template) {
        const mirror = this.random() < 0.5;
        cells = template.rows.map(row => mirror ? [...row].reverse() : [...row]);
        if (template.tags.includes('scrap')) {
          cells[0] = allClear();
          cells[0][options.weakLane + 1] = 'ammo';
          cells.at(-1).fill('metal');
          cells.at(-1)[options.weakLane + 1] = 'fragile';
        }
        cells = cells.slice(0, options.maxRows);
      }
    } else {
      cells = this.randomRows(options);
    }

    const result = this.prepare(cells ?? [allClear()], options);
    const usedTemplate = result.repaired ? null : (template?.id ?? null);
    this.history.unshift(usedTemplate);
    this.history.length = Math.min(this.history.length, Math.max(3, RULES.maxTemplateStreak));
    this.modeStreak = this.mode === mode ? this.modeStreak + 1 : 1;
    this.mode = mode;
    const hard = result.rows.some(row => row.shots > 0) ||
      costOf(result.rows.map(row => row.cells)) >= 9;
    this.hardStreak = hard ? this.hardStreak + 1 : 0;
    if (rest) this.hardLimit = this.nextHardLimit();
    return { rows: result.rows, mode, difficulty, template: usedTemplate, rest, hard };
  }

  randomRows({ difficulty, budget, maxRows, holes, rest, scrap, scrapWeight, weakLane }) {
    if (!this.tunnel && scrap && this.random() < Math.min(0.65, scrapWeight * 0.045)) {
      const entry = allClear();
      entry[weakLane + 1] = 'ammo';
      const gate = ['metal', 'metal', 'metal'];
      gate[weakLane + 1] = 'fragile';
      return [entry, gate];
    }
    const count = Math.min(maxRows, rest ? 1 : 1 + Math.floor(this.random() * Math.min(3, difficulty + 1)));
    const types = this.tunnel ? ['jump', 'duck', 'wall'] :
      ['jump', 'duck', 'car', ...(difficulty >= 2 ? ['fissure'] : []), ...(holes ? ['hole'] : [])];
    let holePlaced = false;
    return Array.from({ length: count }, () => {
      const row = allClear();
      const density = rest ? 1 : Math.min(3, 1 + Math.floor(this.random() * difficulty));
      const lanes = [0, 1, 2];
      for (let index = 0; index < density && budget >= 2; index++) {
        const lane = lanes.splice(Math.floor(this.random() * lanes.length), 1)[0];
        const choices = types.filter(type => RULES.obstacleCost[type] <= budget &&
          (lane !== 1 || type !== 'wall') && (type !== 'hole' || !holePlaced));
        if (!choices.length) continue;
        const type = pick(choices, this.random);
        row[lane] = type;
        holePlaced ||= type === 'hole';
        budget -= RULES.obstacleCost[type];
      }
      return row;
    });
  }

  prepare(cells, options) {
    const { speed, previous, barricade, ammo = 0 } = options;
    const rows = [];
    let repaired = false;
    for (const layout of cells) {
      const fragile = layout.includes('fragile');
      const row = {
        cells: layout,
        at: options.start,
        shots: 0,
        shootingLead: 0,
        ...(options.enemy ? { enemy: options.enemy, shootingLead: options.enemyLead } : null),
        ...(fragile ? barricade : null)
      };
      const prior = rows.at(-1) ?? previous;
      const validation = { speed, previous: prior, tunnel: this.tunnel, ammo, shootingLead: barricade?.shootingLead };
      if (!validateSegment([row], { ...validation, previous: null }).valid) {
        // Open one lane at a time; a malformed scrap row is discarded as a unit.
        const blocked = layout.flatMap((cell, lane) => cell === 'clear' ? [] : [lane]);
        do {
          if (fragile || layout.includes('metal')) row.cells = allClear();
          else layout[blocked.splice(Math.floor(this.random() * blocked.length), 1)[0]] = 'clear';
          repaired = true;
        } while (!validateSegment([row], { ...validation, previous: null }).valid);
        if (!row.cells.includes('fragile')) row.shots = row.shootingLead = 0;
      }
      if (prior) {
        // The speed envelope grows over distance, so evaluate it at the final row.
        let nextAt = prior.at + requiredRowGap(prior, row, speed(row.at));
        while (nextAt > row.at) {
          row.at = nextAt;
          nextAt = prior.at + requiredRowGap(prior, row, speed(row.at));
        }
      }
      if (!validateSegment([row], validation).valid) break;
      if (options.exit && (row.at >= options.exit.at ||
          !validateSegment([options.exit], { ...validation, previous: row }).valid)) break;
      rows.push(row);
    }
    const check = validateSegment(rows, { speed, previous, tunnel: this.tunnel, ammo, shootingLead: barricade?.shootingLead });
    return { rows: check.valid ? rows : rows.slice(0, check.index), repaired: repaired || !check.valid };
  }
}
