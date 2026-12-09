import { GAME_CONSTANTS as WORLD } from '@config/GameConfig';
import { ALIEN_CONFIG as ALIENS, ENCOUNTER_CONFIG as COMBAT, LEVEL_CONFIG as ROAD,
  alienStats, wingCarrySeconds, wingFirstSide, type AlienId } from '@config/GameplayBalance';
import { COMBAT_PATTERNS, mirrored } from '@config/SegmentPatterns';
import { weightedPick, type SegmentPlanner, type PrepareOptions, type PlannedRow } from '@systems/world/SegmentPlanner';
import { obstacleCost, obstacleCount, type Encounter } from '@systems/world/SegmentRules';

import type { Pistol } from '@systems/combat/Pistol';

type Mode = Encounter['kind'];
type Random = () => number;
type PlannedEnemy = ReturnType<typeof alienStats> & { handling: number; recovery: number };
type EncounterRow = Omit<PlannedRow, 'at'>;
type ArmedRow = EncounterRow & { enemy: PlannedEnemy };

interface EncounterContext extends PrepareOptions {
  now: number;
  density: number;
  progress: number;
  scrapWeight?: number;
  tuning: { adaptive: number };
}

const costs: Partial<Record<string, number>> = ROAD.obstacleCost;
const MODES: Mode[] = ['light', 'combined', 'double'];
const PATTERNS = mirrored(COMBAT_PATTERNS);
const CLEAR = () => ['clear', 'clear', 'clear'];
const randomBetween = ([min, max]: number[], random: Random) => min + random() * (max - min);
const pick = <T>(items: T[], random: Random): T => items[Math.floor(random() * items.length)];

export class EncounterPlanner {
  declare random: Random;
  declare planner: SegmentPlanner;
  declare pistol: Pistol;
  declare nextTime: number;
  declare combinedStreak: number;
  declare lastCombinedDifficulty: number;
  declare lastAlien: AlienId | null;

  constructor(random: Random, planner: SegmentPlanner, pistol: Pistol) {
    this.random = random;
    this.planner = planner;
    this.pistol = pistol;
    this.nextTime = ALIENS.firstSecond;
    this.combinedStreak = 0;
    this.lastCombinedDifficulty = 0;
    this.lastAlien = null;
  }

  delayUntil(seconds: number) { this.nextTime = Math.max(this.nextTime, seconds); }

  next(context: EncounterContext) {
    const { random } = this;
    const { now, difficulty, tuning } = context;
    if (now < this.nextTime || this.planner.needsRest) return null;
    if (random() >= ALIENS.chance[difficulty - 1] * (1 + tuning.adaptive)) {
      this.nextTime = now + COMBAT.retrySeconds;
      return null;
    }

    const tier = Math.min(ALIENS.maxTier, Math.floor((difficulty - 1) * ALIENS.phaseTierWeight + now / ALIENS.tierSeconds));
    const available = (Object.keys(ALIENS.types) as AlienId[]).map(id => this.enemy(id, tier, tuning.adaptive))
      .filter(enemy => ALIENS.types[enemy.id].unlock <= difficulty);
    if (!available.length) return null;
    const allowCombined = this.combinedStreak < COMBAT.maxCombinedStreak && this.lastCombinedDifficulty < COMBAT.hardCombined;
    const weight = (kind: Mode) => COMBAT.weights[difficulty - 1][MODES.indexOf(kind)];
    const modes = MODES.filter(kind => weight(kind) > 0 && (kind !== 'combined' || allowCombined));
    const kind = weightedPick(modes, weight, random);
    const ranked: Mode[] = [kind!, ...(kind === 'light' ? [] : ['light' as const])];
    for (const mode of ranked) {
      for (let attempt = 0; attempt < ROAD.templateAttempts; attempt++) {
        const result = this.build(mode, context, available, allowCombined);
        if (!result) continue;
        const hasCombined = mode === 'combined' || result.encounter.combined;
        this.combinedStreak = hasCombined ? this.combinedStreak + 1 : 0;
        this.lastCombinedDifficulty = hasCombined ? result.difficulty : 0;
        this.lastAlien = result.rows.filter(row => row.enemy).at(-1)!.enemy!.id;
        this.nextTime = now + randomBetween(ALIENS.interval, random);
        this.planner.track(result.mode, result.templates, result.rows, { hard: result.hard, rest: false });
        return result;
      }
    }
    this.nextTime = now + COMBAT.retrySeconds;
    return null;
  }

  enemy(id: AlienId, tier: number, adaptive: number): PlannedEnemy {
    const enemy = alienStats(id, tier, adaptive);
    const aim = id === 'cocoon' ? WORLD.COLLISION_Z_THRESHOLD :
      Math.min(enemy.cue, this.pistol.profile.aimRange ?? enemy.cue);
    const shots = this.pistol.shotsAt(enemy.health, aim);
    const handling = this.pistol.combatSeconds(shots, this.pistol.capacity);
    return {
      ...enemy, handling,
      recovery: id === 'wing' ? wingCarrySeconds(tier) * ALIENS.types.wing.slow + ALIENS.types.wing.recovery :
        id === 'cocoon' ? COMBAT.capturePadding : COMBAT.standardRecovery
    };
  }

  pickEnemy(available: PlannedEnemy[]) {
    return weightedPick(available, enemy => enemy.id === this.lastAlien ? ROAD.recentTemplateWeight : 1, this.random);
  }

  choosePattern(available: PlannedEnemy[], context: EncounterContext) {
    const pool = PATTERNS.filter(template => template.difficulty <= context.difficulty &&
      available.some(enemy => enemy.id === template.enemy && enemy.tier + 1 >= template.minLevel) &&
      this.planner.mayUse(template));
    return weightedPick(pool, template => this.planner.templateWeight(template, context) *
      (template.enemy === this.lastAlien ? ROAD.recentTemplateWeight : 1), this.random);
  }

  enemyRow(enemy: PlannedEnemy, lane: number, speed: number): ArmedRow {
    const cells = CLEAR();
    cells[lane] = 'alien';
    const slowSpeed = speed * (1 - this.pistol.shotDrag);
    const aimLead = Math.ceil(enemy.handling * slowSpeed);
    return { cells, enemy, shootingLead: enemy.cue, aimLead };
  }

  build(kind: Mode, context: EncounterContext, available: PlannedEnemy[], allowCombined: boolean) {
    const { random } = this;
    const combined = kind === 'combined' || (kind === 'double' && allowCombined && random() < COMBAT.doubleCombinedChance);
    const template = combined || !this.planner.allowsMode('random') ? this.choosePattern(available, context) : null;
    const mode = template ? 'template' : 'random';
    if ((combined && !template) || !this.planner.allowsMode(mode)) return null;
    const first = (template ? available.find(enemy => enemy.id === template.enemy) : this.pickEnemy(available))!;
    const firstLane = template ? template.rows.find(row => row.includes('alien'))!.indexOf('alien') : pick([0, 1, 2], random);
    const firstRow = this.enemyRow(first, firstLane, context.speed(context.start));
    firstRow.overheadJump = first.id === 'wing' && combined;
    const rows: EncounterRow[] = template ? template.rows.map(cells => {
      if (cells.includes('alien')) return { ...firstRow, cells: [...cells] };
      return { cells: [...cells] };
    }) : [firstRow];
    if (template?.tags.includes('posture-variants')) {
      this.planner.varyPosture(rows.map(row => row.cells));
    }
    let secondRow: ArmedRow | undefined;
    if (!template && first.id !== 'cocoon' && random() < COMBAT.sameRowTerrain[context.difficulty - 1]) {
      const [jumpLane, carLane] = [0, 1, 2].filter(lane => lane !== firstLane);
      const swap = random() < ROAD.templateChance;
      firstRow.cells[swap ? carLane : jumpLane] = pick(['jump', 'duck'], random);
      firstRow.cells[swap ? jumpLane : carLane] = 'car';
    }
    if (kind === 'light' && !template && (first.id === 'wing' || random() < COMBAT.lightDensity)) {
      const lane = pick([0, 1, 2].filter(lane => lane !== firstLane), random);
      const cells = CLEAR();
      cells[lane] = first.id === 'wing' ? 'car' : pick(['jump', 'duck'], random);
      if (context.difficulty >= 3 && first.id !== 'wing') {
        cells[(lane + pick([1, 2], random)) % 3] = cells[lane] === 'jump' ? 'duck' : 'jump';
      }
      if (first.id === 'wing' || random() < 0.5) rows.push({ cells });
      else rows.unshift({ cells });
    }
    if (kind === 'double') {
      const second = this.pickEnemy(available.filter(enemy => COMBAT.pairs[first.id][enemy.id] !== null));
      if (!second) return null;
      secondRow = this.enemyRow(second, pick([0, 1, 2].filter(lane => lane !== firstLane), random), context.speed(context.start));
      if (combined && rows.at(-1)!.enemy) {
        const cells = CLEAR();
        cells[pick([0, 1, 2], random)] = pick(['jump', 'duck'], random);
        rows.push({ cells });
      }
      rows.push(secondRow);
    }

    if (template?.tags.includes('crossfire')) rows[rows.findIndex(row => row.enemy) + 1].crossfire = true;
    for (const [index, row] of rows.entries()) {
      if (row.enemy?.id !== 'wing') continue;
      if (!rows[index + 1] || rows[index + 1].enemy) {
        const cells = CLEAR();
        cells[wingFirstSide(row.cells.indexOf('alien') - 1) + 1] = pick(['car', 'jump'], random);
        rows.splice(index + 1, 0, { cells });
      }
      const next = rows[index + 1];
      if (next && !next.enemy && obstacleCount(next.cells) === 1) {
        const { wing } = ALIENS.types;
        const duration = wingCarrySeconds(row.enemy.tier);
        const lane = row.cells.indexOf('alien') - 1;
        const firstSide = wingFirstSide(lane);
        const target = next.cells.find(cell => costs[cell])!;
        next.cells = CLEAR();
        next.cells[firstSide + 1] = target;
        next.cells[1 - firstSide] = target === 'jump' ? 'duck' : 'jump';
        next.carry = true;
        next.minSeconds = duration * wing.slow * wing.hazardsAt[0];
        if (template?.tags.includes('carry') && row.enemy.tier >= wing.secondHazardTier) {
          const cells = CLEAR();
          cells[1 - firstSide] = 'jump';
          cells[firstSide + 1] = 'duck';
          rows.splice(index + 2, 0, { cells, carry: true,
            minSeconds: duration * wing.slow * (wing.hazardsAt[1] - wing.hazardsAt[0]) });
        }
      }
      const after = rows.slice(index + 1).find(other => !other.carry);
      if (after) after.afterWing = row.enemy.recovery;
    }

    const pairSeconds = secondRow ? first.recovery + randomBetween(COMBAT.pairedSpacing, random) +
      ROAD.reactionSeconds : 0;
    if (secondRow) secondRow.minSeconds = Math.max(secondRow.minSeconds ?? 0, pairSeconds - first.recovery);
    const encounter: Encounter & { finish: (rows: PlannedRow[]) => number } = {
      kind, combined, pairSeconds, budget: context.budget, density: context.density,
      handlingSeconds: COMBAT.aimSettleSeconds + this.pistol.shotDrag * ROAD.reactionSeconds,
      finish: rows => {
        const exitSpeed = context.speed(rows.at(-1)!.at + WORLD.STREET_DEPTH);
        return Math.ceil(Math.max(rows.at(-1)!.at, ...rows.filter(row => row.enemy?.id === 'wing')
          .map(row => row.at + row.enemy!.recovery! * exitSpeed)));
      }
    };

    // Additional jitter is measured from the preceding layout, never its spawn frame.
    const earliestEnemyAt = context.progress + first.cue + context.speed(context.start) * ROAD.reactionSeconds;
    const check = this.planner.prepare(rows, { ...context, earliestEnemyAt, uniqueRows: false, encounter });
    if (!check.valid) return null;
    for (const [index, row] of check.rows.entries()) {
      const prior = check.rows[index - 1] ?? context.previous;
      if (prior && row.enemy && ['mauler', 'ember'].includes(row.enemy.id) && obstacleCount(prior.cells)) {
        row.enemy = { ...row.enemy, attackAfter: prior.at };
      }
    }
    const spent = obstacleCost(check.rows) + COMBAT.bonus[kind] +
      check.rows.reduce((sum, row) => sum + (row.enemy ? ALIENS.types[row.enemy.id].cost : 0) +
        (row.overheadJump ? ROAD.obstacleCost.jump : 0), 0) +
      (secondRow ? COMBAT.pairs[first.id][secondRow.enemy.id]! : 0);
    const difficulty = template?.difficulty ?? context.difficulty;
    return { ...check, encounter, mode: mode as 'template' | 'random', difficulty, spent,
      budget: context.budget, hard: kind === 'double' || spent >= ROAD.hardCost,
      template: template ? [template.id] : [], templates: template ? [template] : [] };
  }

}
