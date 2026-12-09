import type Phaser from 'phaser';
import type { ChaseSystem } from './ChaseSystem';
import type { RunUpgrades } from '@systems/progression/RunUpgrades';
import { GAME_CONSTANTS as WORLD } from '@config/GameConfig';
import { NIGHTMARE_TUNING } from '@config/NightmareConfig';
import { ALIEN_CONFIG, CARD_CONFIG, ECONOMY, ENCOUNTER_CONFIG as COMBAT, LEVEL_CONFIG as LEVEL, MOVEMENT_CONFIG,
  WEAPONS, MONSTER_CONFIG as MONSTER, POWER_CONFIG } from '@config/GameplayBalance';
import { WorldObject, OBJECT_TYPES, type RoadEntity } from '@entities/WorldObject';
import { RoadFissure, FISSURE } from '@entities/RoadFissure';
import { RoadHole, ROAD_HOLE } from '@entities/RoadHole';
import { AMMO, SCRAP, StreetSupply } from '@entities/StreetSupply';
import { ALIEN, RoadAlien } from '@entities/RoadAlien';
import { barricadeAimSeconds, type Pistol } from '@systems/combat/Pistol';
import { EncounterPlanner } from '@systems/world/EncounterPlanner';
import { routesFor, type Enemy } from '@systems/world/SegmentRules';
import { createRunRandom, currentPhase, debugRun, SegmentPlanner, weightedPick, type PlannedRow } from '@systems/world/SegmentPlanner';

const STREET_LEAD = LEVEL.streetSpawnDepth - WORLD.COLLISION_Z_THRESHOLD;
const SCRAP_LEAD = WORLD.SCRAP_SPAWN_Z - WORLD.COLLISION_Z_THRESHOLD;
const SPEED_CAP = CARD_CONFIG.streetSpeedCap;

type ObjectType = RoadEntity['type'];
type Supply = 'heal' | 'ammo' | 'shortcut';
type SupplyHistory = Record<Supply | 'hole' | 'fissure' | 'scrap', number>;
type SpawnRow = PlannedRow & { health?: number; recovery?: boolean; bypassed?: boolean };
type Tuning = ReturnType<RunUpgrades['difficultyAt']>;
type EncounterSegment = NonNullable<ReturnType<EncounterPlanner['next']>>;
type StreetSegment = (ReturnType<SegmentPlanner['next']> & { encounter?: undefined }) |
  (EncounterSegment & { rest?: undefined });
type DemandingRow = { at: number; end: number; shootingLead?: number };

const obstacleCosts: Partial<Record<string, number>> = LEVEL.obstacleCost;
const OBJECT_FOR_CELL: Partial<Record<string, ObjectType>> = {
  car: OBJECT_TYPES.CAR, jump: OBJECT_TYPES.BARRIER_JUMP, duck: OBJECT_TYPES.FOOD_STAND_DUCK,
  hole: ROAD_HOLE, fissure: FISSURE, metal: SCRAP, fragile: SCRAP,
  ammo: AMMO, heal: OBJECT_TYPES.HEAL_ITEM, shortcut: OBJECT_TYPES.SHORTCUT, alien: ALIEN
};

export class SpawnerSystem {
  declare scene: Phaser.Scene;
  declare pistol: Pistol;
  declare chaseSystem: ChaseSystem;
  declare upgrades: RunUpgrades;
  declare activeObjects: RoadEntity[];
  declare pools: Record<ObjectType, RoadEntity[]>;
  declare manualMode: boolean;
  declare random: () => number;
  declare tunnelRandom: () => number;
  declare planner: SegmentPlanner;
  declare encounters: EncounterPlanner;
  declare tunnelPlanner: SegmentPlanner;
  declare lastSupply: SupplyHistory;
  declare pending: SpawnRow[];
  declare demanding: DemandingRow[];
  declare previous: SpawnRow | null;
  declare progress: number;
  declare barricades: number;
  declare safeUntil: number;
  declare surfaceSafeTime: number;
  declare encounterEnd: number;

  constructor(scene: Phaser.Scene, chaseSystem: ChaseSystem, pistol: Pistol, upgrades: RunUpgrades) {
    this.scene = scene;
    this.chaseSystem = chaseSystem;
    this.pistol = pistol;
    this.upgrades = upgrades;
    this.activeObjects = [];
    this.pools = {} as Record<ObjectType, RoadEntity[]>;
    for (const type of Object.values(OBJECT_FOR_CELL)) if (type) this.pools[type] = [];
    this.reset();
    this.prewarm();
  }

  prewarm() {
    const counts = {
      [OBJECT_TYPES.CAR]: 3, [FISSURE]: 2, [ROAD_HOLE]: 1, [SCRAP]: 3, [AMMO]: 2,
      [OBJECT_TYPES.BARRIER_JUMP]: 4, [OBJECT_TYPES.FOOD_STAND_DUCK]: 4,
      [OBJECT_TYPES.SHORTCUT]: 2, [OBJECT_TYPES.HEAL_ITEM]: 2
    };
    for (const [type, count] of (Object.entries(counts) as [ObjectType, number][])) {
      for (let i = 0; i < count; i++) this.pools[type].push(this.createObject(type));
    }
  }

  reset() {
    this.progress = 0;
    this.barricades = 0;
    this.random = createRunRandom('street');
    this.tunnelRandom = createRunRandom('tunnel');
    this.manualMode = false;
    this.planner = new SegmentPlanner(this.random);
    this.encounters = new EncounterPlanner(createRunRandom('aliens'), this.planner, this.pistol);
    this.tunnelPlanner = new SegmentPlanner(this.tunnelRandom, true);
    this.lastSupply = { heal: -Infinity, ammo: -Infinity, shortcut: -Infinity, hole: -Infinity, fissure: -Infinity, scrap: -Infinity };
    this.safeUntil = 0;
    this.surfaceSafeTime = 0;
    this.resetRoad();
  }

  resetRoad() {
    this.releaseAll();
    this.pending = [];
    this.demanding = [];
    this.previous = null;
    this.encounterEnd = 0;
  }

  resumeFromTunnel() {
    this.resetRoad();
    const bound = LEVEL.surfaceGraceSeconds * MONSTER.maxBaseSpeed * SPEED_CAP;
    this.safeUntil = this.progress + LEVEL.surfaceGraceSeconds * this.peakSpeed(this.progress + bound);
    this.surfaceSafeTime = this.chaseSystem.elapsedTime + COMBAT.exitSignalGrace;
    this.encounters.delayUntil(this.surfaceSafeTime);
  }

  releaseAll() {
    for (const obj of this.activeObjects) {
      obj.deactivate();
      this.pools[obj.type].push(obj);
    }
    this.activeObjects.length = 0;
  }

  clearAll() {
    this.releaseAll();
    for (const pool of Object.values(this.pools)) {
      pool.forEach(obj => obj.destroy());
      pool.length = 0;
    }
  }

  peakSpeed(at: number, boost = true) {
    const base = this.chaseSystem.baseSpeedAt(at * MONSTER.metersPerUnit);
    const stride = 1 + CARD_CONFIG.passives.stride.max * CARD_CONFIG.passives.stride.step;
    const tools = this.upgrades.tools;
    const toolSpeed = (tools.find(tool => tool?.id === 'lung') ? Math.max(...CARD_CONFIG.tools.lung.speed) : 1) *
      (tools.find(tool => tool?.id === 'jumpPad') ? Math.max(...CARD_CONFIG.tools.jumpPad.speed) : 1);
    return base * Math.min(SPEED_CAP, stride * toolSpeed) * (boost ? MONSTER.shortcut.multiplier : 1);
  }

  get ammo() {
    return this.pistol.rounds + this.pistol.reserve;
  }

  get alien() {
    return this.activeObjects.find(object => object.type === ALIEN) ?? null;
  }

  travelBeforeScrap(lane: number) {
    const gate = this.activeObjects.find(object => object.type === SCRAP && object.intact && !object.scrapRow.bypassed &&
      object.laneIndex === lane && object.z >= WORLD.DESPAWN_Z);
    return gate ? Math.max(0, gate.z - WORLD.COLLISION_Z_THRESHOLD - 1) : Infinity;
  }

  offerSafe(speed: number, timeScale: number) {
    const realSpeed = speed * timeScale;
    return this.chaseSystem.fissureTime === 0 && this.demanding.every(row =>
      this.progress > row.end || row.at - this.progress > row.shootingLead! + realSpeed * LEVEL.offerGuardSeconds);
  }

  update(delta: number, playerSpeed: number, secondsUntilOffer: number) {
    if (!this.manualMode && this.chaseSystem.elapsedTime >= LEVEL.openingSeconds && !this.pending.length && (!this.previous || this.previous.at - this.progress <= STREET_LEAD)) {
      this.planSegment(secondsUntilOffer);
    }

    while (this.pending.length) {
      const row = this.pending[0];
      const lead = row.shots ? SCRAP_LEAD : STREET_LEAD;
      if (row.at - this.progress > lead) break;
      this.pending.shift();
      this.spawnRow(row);
    }

    this.progress += delta * playerSpeed;
    this.demanding = this.demanding.filter(row => row.end >= this.progress);
    const list = this.activeObjects;
    for (let i = list.length - 1; i >= 0; i--) {
      const obj = list[i];
      obj.update(delta, playerSpeed);
      if (obj.isDespawned()) {
        obj.deactivate();
        this.pools[obj.type].push(obj);
        list[i] = list[list.length - 1];
        list.pop();
      }
    }
  }

  planSegment(secondsUntilOffer: number) {
    const { elapsedTime, totalDistanceMeters } = this.chaseSystem;
    const phase = currentPhase(elapsedTime, totalDistanceMeters);
    const tuning = this.upgrades.difficultyAt(elapsedTime);
    this.chaseSystem.adaptive = tuning.adaptive / POWER_CONFIG.maxAdaptive;
    const isNm = this.chaseSystem.nightmare;
    const difficulty = isNm ? Math.max(NIGHTMARE_TUNING.minDifficulty, phase.difficulty) : phase.difficulty;
    const rawBudget = phase.budget + Math.floor(phase.budget * ((tuning.threat - 1) * LEVEL.powerBudget + tuning.adaptive));
    const budget = isNm ? Math.round(rawBudget * NIGHTMARE_TUNING.budgetScale) : rawBudget;
    const density = LEVEL.rowDensity[difficulty - 1] * (1 + tuning.adaptive * LEVEL.powerDensity) * (isNm ? NIGHTMARE_TUNING.densityScale : 1);
    const lead = this.previous || this.safeUntil > 0
      ? Math.min(STREET_LEAD, Math.max(LEVEL.minApproachDepth,
        this.peakSpeed(this.progress + STREET_LEAD) * LEVEL.normalApproachSeconds)) :
      LEVEL.openingSpawnDepth - WORLD.COLLISION_Z_THRESHOLD;
    const start = Math.ceil(Math.max(this.progress + lead, this.safeUntil, this.encounterEnd));
    const peak = this.peakSpeed(start);
    const offerDue = secondsUntilOffer <= 0;
    const rest = this.progress < this.safeUntil || this.planner.needsRest;
    const gapSinceScrap = (start - this.lastSupply.scrap) / peak;
    const health = Math.min(ECONOMY.scrap.maxHealth,
      ECONOMY.scrap.firstHealth + this.barricades * ECONOMY.scrap.healthStep);
    const gateSpeed = this.peakSpeed(start + SCRAP_LEAD, false);
    // Time the approach for the base pistol, independent of the current inventory.
    const shots = Math.ceil(health / WEAPONS.pistol.damage);
    const cleanShotTime = ECONOMY.ammo.drawSeconds + ECONOMY.ammo.firingMargin +
      Math.max(0, shots - 1) * (WEAPONS.pistol.interval + ECONOMY.ammo.shotInputSeconds);
    const barricade = { health, shots, shootingLead: Math.ceil(barricadeAimSeconds(shots) * gateSpeed),
      gateClearLead: Math.ceil(Math.max(ECONOMY.scrap.minFiringGap,
        cleanShotTime - ECONOMY.scrap.shotTimeDuringApproach) * gateSpeed) };
    const scrapMinGap = ECONOMY.scrap.minSecondsBetween * (isNm ? NIGHTMARE_TUNING.scrapSpacingScale : 1);
    const scrap = !rest && !offerDue && difficulty >= 2 && !this.alien &&
      elapsedTime >= this.surfaceSafeTime && elapsedTime >= (isNm ? ECONOMY.scrap.firstSecond * 0.65 : ECONOMY.scrap.firstSecond) &&
      gapSinceScrap >= scrapMinGap;
    const forceScrap = scrap && gapSinceScrap >= LEVEL.scrapTarget * (isNm ? NIGHTMARE_TUNING.scrapSpacingScale : 1);
    const holes = !rest && !offerDue && difficulty >= 2 && start - this.lastSupply.hole >= peak * LEVEL.holeSpacing * (isNm ? NIGHTMARE_TUNING.holeSpacingScale : 1);
    const groundTarget = LEVEL.groundHazardTarget[difficulty - 1] * peak;
    const groundDue = elapsedTime >= ALIEN_CONFIG.firstSecond &&
      start - Math.max(0, Math.min(this.lastSupply.hole, this.lastSupply.fissure)) >= groundTarget;
    const healthPace = MONSTER.injuredSpeedFloor + (1 - MONSTER.injuredSpeedFloor) * this.chaseSystem.getHealthRatio();
    const holeJumpSpeed = this.chaseSystem.baseSpeedAt(totalDistanceMeters) * healthPace * this.upgrades.timeScale *
      (1 - MOVEMENT_CONFIG.jump.maxDrag) * (1 - Math.max(...Object.values(WEAPONS).map(weapon => weapon.drag)));
    if (!rest && !offerDue && !forceScrap && !(holes && groundDue && this.previous?.enemy) && !this.alien &&
        start >= this.encounterEnd &&
        elapsedTime >= this.surfaceSafeTime &&
        start - this.lastSupply.scrap >= peak * COMBAT.scrapSeparationSeconds) {
      const encounter = this.encounters.next({
        now: elapsedTime, difficulty, budget, density, tuning, start, previous: this.previous,
        speed: at => this.peakSpeed(at, this.chaseSystem.shortcutTimer > 0 ||
          at - this.lastSupply.shortcut <= peak * MONSTER.shortcut.duration),
        progress: this.progress, holeJumpSpeed
      });
      if (encounter) {
        this.encounterEnd = encounter.encounter.end!;
        this.installSegment(encounter, tuning);
        return;
      }
    }

    const segment = this.planner.next({
      difficulty, budget, density, previous: this.previous, maxRows: LEVEL.surfaceRows, start, rest,
      speed: at => this.peakSpeed(at),
      holes, holeJumpSpeed, forceGround: holes && groundDue && !forceScrap, forceScrap,
      scrap, barricade,
      scrapWeight: Math.min(14, 4 + Math.max(0, gapSinceScrap - ECONOMY.scrap.minSecondsBetween)),
      weakLane: this.barricades === 0 ? 0 : Math.floor(this.random() * 3) - 1
    });

    this.installSegment(segment, tuning);
  }

  installSegment(segment: StreetSegment, tuning: Tuning) {
    const includesScrap = segment.rows.some(row => row.shots);
    for (const row of segment.rows) {
      this.placeSupplies(row, segment.rest, includesScrap, Boolean(segment.encounter));
      if (row.cells.includes('hole')) this.lastSupply.hole = row.at;
      if (row.cells.includes('fissure')) this.lastSupply.fissure = row.at;
      if (row.shots) this.lastSupply.scrap = row.at;
      const routes = routesFor(row);
      if (row.shots || row.cells.includes('fissure') || row.cells.includes('hole') ||
          routes.length < 2 || routes.every(route => route.action !== 'clear') ||
          (segment.hard && row.cells.filter(cell => obstacleCosts[cell]).length > 1)) {
        this.demanding.push({ at: row.at, shootingLead: row.shootingLead,
          end: row.at + (row.cells.includes('fissure') ? WORLD.FISSURE_LENGTH + 45 : 190) });
      }
    }
    if (segment.encounter) {
      const first = segment.rows[0];
      this.demanding.push({ at: first.at,
        shootingLead: Math.max(STREET_LEAD, first.shootingLead!), end: this.encounterEnd });
    }
    this.pending = segment.rows;
    this.previous = segment.rows.at(-1) ?? this.previous;
    const enemies = segment.rows.filter(row => row.enemy);
    debugRun('segmento calle', {
      mode: segment.mode, template: segment.template, difficulty: segment.difficulty,
      spent: segment.spent, budget: segment.budget, kind: segment.encounter?.kind,
      rows: segment.rows.map(row => ({ cells: row.cells, distance: row.at - this.progress,
        enemy: row.enemy?.id, tier: row.enemy?.tier, cue: row.enemy?.cue, aimLead: row.aimLead, overheadJump: row.overheadJump,
        lane: row.enemy ? row.cells.indexOf('alien') - 1 : undefined, carry: row.carry })),
      stagger: enemies.length === 2 ? enemies[1].at - enemies[0].at : null,
      minimumStaggerSeconds: segment.encounter?.pairSeconds, route: segment.route,
      tuning, adaptive: tuning.adaptive > 0,
      lead: this.chaseSystem.monsterDistance, health: this.chaseSystem.health, ammo: this.ammo
    });
  }

  placeSupplies(row: SpawnRow, rest: boolean | undefined, scrapSegment: boolean, combat: boolean) {
    const peak = this.peakSpeed(row.at);
    const since = (kind: Supply) => (row.at - this.lastSupply[kind]) / peak;
    const roomForAmmo = this.pistol.reserveCapacity - this.pistol.reserve;
    const health = this.chaseSystem.health;
    const { criticalHealth, lowHealth, lowAmmo, healthChance, ammoChance, shortcutChance,
      noPickupWeight } = ECONOMY.supply;
    const canHeal = health < this.chaseSystem.maxHealth && since('heal') >= ECONOMY.drinkSpacing;
    const canAmmo = roomForAmmo >= ECONOMY.ammo.box && since('ammo') >= ECONOMY.ammoSpacing;
    const recovery = canAmmo && this.ammo < ECONOMY.ammo.box;
    const canShortcut = !combat && !scrapSegment && since('shortcut') >= MONSTER.shortcut.cooldown;
    for (const [lane, cell] of row.cells.entries()) {
      if (cell === 'shortcut' && !canShortcut) row.cells[lane] = 'clear';
      if (cell === 'heal' && !canHeal) row.cells[lane] = 'clear';
      if (cell === 'ammo' && !canAmmo && !scrapSegment) row.cells[lane] = 'clear';
    }
    const supplies = row.cells.filter(cell => cell === 'heal' || cell === 'ammo' || cell === 'shortcut');
    const preset = supplies.find(cell => !recovery || cell === 'ammo');
    if (preset) {
      row.recovery = recovery;
      for (const supply of supplies) this.lastSupply[supply] = row.at;
      return;
    }
    if (row.shots || row.enemy || row.carry) return;
    const clear = [0, 1, 2].filter(lane => row.cells[lane] === 'clear' || (recovery && row.cells[lane] === 'heal'));
    if (!clear.length) return;
    const pace = rest ? 'rest' : 'street';
    const luck = this.upgrades.luck;
    const weights: Partial<Record<Supply | 'none', number>> = { none: noPickupWeight[pace] };
    if (canHeal) {
      const need = Math.min(1, Math.max(0, (lowHealth - health) / (lowHealth - criticalHealth)));
      weights.heal = healthChance[pace] + (healthChance.critical - healthChance[pace]) * need * luck;
    }
    if (canAmmo) {
      weights.ammo = ammoChance[pace] + (this.ammo <= lowAmmo ? (ammoChance.low - ammoChance[pace]) * luck : 0);
    }
    if (canShortcut) {
      const danger = Math.max(0, 2 * this.chaseSystem.getMonsterDangerRatio() - 1);
      weights.shortcut = shortcutChance[pace] + shortcutChance.dangerBonus * danger * luck;
    }
    const supply = recovery ? 'ammo' : weightedPick(Object.keys(weights) as (Supply | 'none')[], type => weights[type]!, this.random)!;
    if (supply === 'none') return;
    row.cells[clear[Math.floor(this.random() * clear.length)]] = supply;
    row.recovery = recovery;
    this.lastSupply[supply] = row.at;
    for (const placed of supplies) {
      if (row.cells.includes(placed)) this.lastSupply[placed] = row.at;
    }
  }

  spawnRow(row: SpawnRow) {
    const z = WORLD.COLLISION_Z_THRESHOLD + row.at - this.progress;
    if (row.overheadJump) this.spawnObject(OBJECT_TYPES.BARRIER_JUMP, row.cells.indexOf(ALIEN) - 1, z);
    if (row.shots) this.barricades++;
    row.cells.forEach((cell, index) => {
      const type = OBJECT_FOR_CELL[cell];
      if (!type) return;
      const fragile = cell === 'fragile';
      const object = this.spawnObject(type, index - 1, z, type === ALIEN ? row.enemy : row.health,
        Boolean(row.recovery && type === AMMO), fragile);
      if (object.type === SCRAP) object.scrapRow = row;
    });
  }

  createObject(type: ObjectType): RoadEntity {
    if (type === ALIEN) return new RoadAlien(this.scene);
    if (type === FISSURE) return new RoadFissure(this.scene);
    if (type === ROAD_HOLE) return new RoadHole(this.scene);
    if (type === SCRAP || type === AMMO) return new StreetSupply(this.scene, type);
    return new WorldObject(this.scene, type);
  }

  spawnObject(type: WorldObject['type'], lane: number, z: number): WorldObject;
  spawnObject(type: StreetSupply['type'], lane: number, z: number, health?: number, recovery?: boolean, fragile?: boolean): StreetSupply;
  spawnObject(type: ObjectType, lane: number, z: number, health?: number | Enemy, recovery?: boolean, fragile?: boolean): RoadEntity;
  spawnObject(type: ObjectType, lane: number, z: number, health?: number | Enemy, recovery?: boolean, fragile?: boolean): RoadEntity {
    const obj = this.pools[type].pop() ?? this.createObject(type);
    if (obj.type === ALIEN) {
      const enemySpec = health as Enemy | undefined;
      if (enemySpec && this.chaseSystem.nightmare) {
        obj.spawn(lane, z, {
          ...enemySpec,
          health: Math.ceil(enemySpec.health * NIGHTMARE_TUNING.alienHpScale),
          cue: Math.max(0.28, enemySpec.cue / NIGHTMARE_TUNING.alienSpeedScale),
          attackAfter: enemySpec.attackAfter ? enemySpec.attackAfter / NIGHTMARE_TUNING.alienSpeedScale : undefined
        });
      } else {
        obj.spawn(lane, z, enemySpec as Enemy);
      }
    }
    else if (obj.type === SCRAP || obj.type === AMMO) obj.spawn(lane, z, health as number | undefined, recovery, fragile);
    else obj.spawn(lane, z);
    this.activeObjects.push(obj);
    return obj;
  }

  getActiveObjects() {
    return this.activeObjects;
  }
}
