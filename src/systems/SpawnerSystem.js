import { GAME_CONSTANTS as WORLD } from '../config/GameConfig.js';
import { ALIEN_CONFIG, CARD_CONFIG, ECONOMY, LEVEL_CONFIG as LEVEL, MONSTER_CONFIG as MONSTER,
  wingCarrySeconds, wingFirstSide } from '../config/GameplayBalance.js';
import { WorldObject, OBJECT_TYPES } from '../entities/WorldObject.js';
import { RoadFissure, FISSURE } from '../entities/RoadFissure.js';
import { RoadHole, ROAD_HOLE } from '../entities/RoadHole.js';
import { AMMO, SCRAP, StreetSupply } from '../entities/StreetSupply.js';
import { ALIEN, RoadAlien } from '../entities/RoadAlien.js';
import { routesFor } from './SegmentRules.js';
import { createRunRandom, currentPhase, debugRun, SegmentPlanner, weightedPick } from './SegmentPlanner.js';

const STREET_LEAD = LEVEL.streetSpawnDepth - WORLD.COLLISION_Z_THRESHOLD;
const SCRAP_LEAD = WORLD.SCRAP_SPAWN_Z - WORLD.COLLISION_Z_THRESHOLD;
const STRIDE_CAP = 1 + CARD_CONFIG.passives.stride.max * CARD_CONFIG.passives.stride.step;
const OBJECT_FOR_CELL = {
  car: OBJECT_TYPES.CAR, jump: OBJECT_TYPES.BARRIER_JUMP, duck: OBJECT_TYPES.FOOD_STAND_DUCK,
  hole: ROAD_HOLE, fissure: FISSURE, metal: SCRAP, fragile: SCRAP,
  ammo: AMMO, heal: OBJECT_TYPES.HEAL_ITEM, shortcut: OBJECT_TYPES.SHORTCUT, alien: ALIEN
};

export class SpawnerSystem {
  constructor(scene, chaseSystem, pistol, upgrades) {
    this.scene = scene;
    this.chaseSystem = chaseSystem;
    this.pistol = pistol;
    this.upgrades = upgrades;
    this.activeObjects = [];
    this.pools = {};
    for (const type of Object.values(OBJECT_FOR_CELL)) this.pools[type] = [];
    this.reset();
    this.prewarm();
  }

  prewarm() {
    const counts = {
      [OBJECT_TYPES.CAR]: 3, [FISSURE]: 2, [ROAD_HOLE]: 1, [SCRAP]: 3, [AMMO]: 2,
      [OBJECT_TYPES.BARRIER_JUMP]: 4, [OBJECT_TYPES.FOOD_STAND_DUCK]: 4,
      [OBJECT_TYPES.SHORTCUT]: 2, [OBJECT_TYPES.HEAL_ITEM]: 2
    };
    for (const [type, count] of Object.entries(counts)) {
      for (let i = 0; i < count; i++) this.pools[type].push(this.createObject(type));
    }
  }

  reset() {
    this.progress = 0;
    this.barricades = 0;
    this.random = createRunRandom('street');
    this.tunnelRandom = createRunRandom('tunnel');
    this.alienRandom = createRunRandom('aliens');
    this.nextAlien = ALIEN_CONFIG.firstSecond;
    this.isTrial = false;
    this.lastAlien = null;
    this.planner = new SegmentPlanner(this.random);
    this.tunnelPlanner = new SegmentPlanner(this.tunnelRandom, true);
    this.lastSupply = { heal: -Infinity, ammo: -Infinity, shortcut: -Infinity, hole: -Infinity, scrap: -Infinity };
    this.safeUntil = 0;
    this.resetRoad();
  }

  resetRoad() {
    this.releaseAll();
    this.pending = [];
    this.demanding = [];
    this.previous = null;
    this.fragile = null;
    this.alien = null;
  }

  resumeFromTunnel() {
    this.resetRoad();
    const bound = LEVEL.surfaceGraceSeconds * MONSTER.maxBaseSpeed * STRIDE_CAP;
    this.safeUntil = this.progress + LEVEL.surfaceGraceSeconds * this.peakSpeed(this.progress + bound, false);
  }

  startAlienTrial(id, tier = 0) {
    const profile = ALIEN_CONFIG.types[id];
    this.isTrial = true;
    // Start in the centre lane with enough distance to see the wind-up.
    this.spawnRow({
      at: this.progress + Math.max(760, profile.cue + 180) - WORLD.COLLISION_Z_THRESHOLD,
      cells: ['clear', ALIEN, 'clear'],
      enemy: { id, tier, health: profile.health + tier * profile.healthStep }
    });
  }

  startToolTrial(scenario, tier) {
    if (scenario.enemy) {
      this.startAlienTrial(scenario.enemy, tier);
      return;
    }
    this.isTrial = true;
    const spawn = (cell, z) => this.spawnRow({
      at: this.progress + z - WORLD.COLLISION_Z_THRESHOLD,
      cells: ['clear', cell, 'clear'],
      health: ECONOMY.scrap.maxHealth
    });
    if (scenario.obstacle === 'pad-course') {
      spawn('car', 690);
      spawn('duck', 1040);
    } else {
      spawn(scenario.obstacle, scenario.obstacle === 'fragile' || scenario.obstacle === 'metal' ? 1280 : 920);
    }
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

  peakSpeed(at, boost = true) {
    return this.chaseSystem.baseSpeedAt(at * MONSTER.metersPerUnit) *
      STRIDE_CAP * (boost ? MONSTER.shortcut.multiplier : 1);
  }

  get ammo() {
    return this.pistol.rounds + this.pistol.reserve;
  }

  get reservedShots() {
    const approaching = this.fragile?.intact && !this.fragile.scrapRow.bypassed && this.fragile.z >= WORLD.DESPAWN_Z
      ? this.pistol.shotsFor(this.fragile.health) : 0;
    return approaching + this.pending.reduce((sum, row) => sum + (row.shots ? this.pistol.shotsFor(row.health) : 0), 0);
  }

  canFire(target) {
    const reserved = this.reservedShots;
    if (this.ammo > reserved) return true;
    if (target !== this.fragile || !target?.intact) return false;
    const afterHit = Math.max(0, target.health - this.pistol.damageAt(target.z));
    const saved = this.pistol.shotsFor(target.health) - this.pistol.shotsFor(afterHit);
    return this.ammo - 1 >= reserved - saved;
  }

  travelBeforeScrap(lane) {
    const gate = this.activeObjects.find(object => object.type === SCRAP && object.intact && !object.scrapRow.bypassed &&
      object.laneIndex === lane && object.z >= WORLD.DESPAWN_Z);
    return gate ? Math.max(0, gate.z - WORLD.COLLISION_Z_THRESHOLD - 1) : Infinity;
  }

  offerSafe(speed, timeScale) {
    const realSpeed = speed * timeScale;
    return this.chaseSystem.fissureTime === 0 && this.demanding.every(row =>
      this.progress > row.end || row.at - this.progress > row.shootingLead + realSpeed * LEVEL.offerGuardSeconds);
  }

  update(delta, playerSpeed, secondsUntilOffer, timeScale) {
    if (!this.isTrial && !this.pending.length && (!this.previous || this.previous.at - this.progress <= STREET_LEAD)) {
      this.planSegment(playerSpeed * timeScale, secondsUntilOffer);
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
        if (obj === this.fragile) this.fragile = null;
        if (obj === this.alien) this.alien = null;
        obj.deactivate();
        this.pools[obj.type].push(obj);
        list[i] = list[list.length - 1];
        list.pop();
      }
    }
  }

  planSegment(effectiveSpeed, secondsUntilOffer) {
    const { elapsedTime, totalDistanceMeters } = this.chaseSystem;
    const phase = currentPhase(elapsedTime, totalDistanceMeters);
    const start = Math.ceil(Math.max(this.progress + STREET_LEAD, this.safeUntil));
    const peak = this.peakSpeed(start);
    const earliest = (start - this.progress) / peak;
    // Effective speed includes wound, weapon and current time dilation.
    const expected = (start - this.progress) / Math.max(1, effectiveSpeed);
    const nearOffer = secondsUntilOffer <= 0 || (
      secondsUntilOffer >= earliest - LEVEL.offerGuardSeconds &&
      secondsUntilOffer <= expected + 3 * (LEVEL.minGapSeconds + LEVEL.offerGuardSeconds)
    );
    const lowAmmoRespite = this.ammo < ECONOMY.ammo.box && start - this.lastSupply.ammo >= peak * ECONOMY.ammoSpacing;
    const rest = this.progress < this.safeUntil || nearOffer || lowAmmoRespite;
    if (!rest && this.planAlien(start, phase, secondsUntilOffer, effectiveSpeed)) return;
    const health = Math.min(ECONOMY.scrap.maxHealth,
      ECONOMY.scrap.firstHealth + this.barricades * ECONOMY.scrap.healthStep);
    // The previous shortcut must expire before the ammo box and firing approach.
    const barricade = this.pistol.barricadePlan(health, MONSTER.maxBaseSpeed * STRIDE_CAP);
    const scrap = !rest && phase.difficulty >= 3 && !this.reservedShots && !this.alien && this.ammo >= barricade.shots &&
      elapsedTime >= ECONOMY.scrap.firstSecond && start - this.lastSupply.scrap >= peak * ECONOMY.scrap.minSecondsBetween &&
      start - this.lastSupply.shortcut >= peak * MONSTER.shortcut.duration &&
      barricade.firingLead <= barricade.range - WORLD.COLLISION_Z_THRESHOLD;
    const gapSinceScrap = (start - this.lastSupply.scrap) / peak;
    const segment = this.planner.next({
      ...phase, previous: this.previous, maxRows: rest ? 1 : 3, start, rest,
      speed: at => this.peakSpeed(at),
      holes: !rest && phase.difficulty >= 2 && start - this.lastSupply.hole >= peak * LEVEL.holeSpacing,
      ammo: this.ammo, scrap, barricade,
      scrapWeight: Math.min(14, 4 + Math.max(0, gapSinceScrap - ECONOMY.scrap.minSecondsBetween)),
      weakLane: this.barricades === 0 ? 0 : Math.floor(this.random() * 3) - 1
    });

    const includesScrap = segment.rows.some(row => row.shots);
    for (const row of segment.rows) {
      this.placeSupplies(row, segment.rest, includesScrap);
      if (row.cells.includes('hole')) this.lastSupply.hole = row.at;
      if (row.shots) this.lastSupply.scrap = row.at;
      const routes = routesFor(row);
      if (row.shots || row.cells.includes('fissure') || row.cells.includes('hole') ||
          routes.length < 2 || routes.every(route => route.action !== 'clear') ||
          (segment.hard && row.cells.filter(cell => LEVEL.obstacleCost[cell]).length > 1)) {
        this.demanding.push({ at: row.at, shootingLead: row.shootingLead,
          end: row.at + (row.cells.includes('fissure') ? WORLD.FISSURE_LENGTH + 45 : 190) });
      }
    }
    this.pending = segment.rows;
    this.previous = segment.rows.at(-1) ?? this.previous;
    debugRun('segmento calle', {
      mode: segment.mode, template: segment.template, difficulty: segment.difficulty,
      lead: this.chaseSystem.monsterDistance, health: this.chaseSystem.health, ammo: this.ammo
    });
  }

  planAlien(start, phase, untilOffer, speed) {
    const now = this.chaseSystem.elapsedTime;
    if (now < this.nextAlien || this.alien || this.reservedShots || this.planner.hardStreak >= this.planner.hardLimit ||
        this.ammo < ECONOMY.ammo.box || this.alienRandom() >= ALIEN_CONFIG.chance) return false;
    const tier = Math.min(ALIEN_CONFIG.maxTier, phase.difficulty - 1 + Math.floor(Math.max(0, now - 65) / 35));
    const types = Object.entries(ALIEN_CONFIG.types).filter(([id, profile]) =>
      id !== this.lastAlien && profile.unlock <= phase.difficulty &&
      (id !== 'cocoon' || this.ammo >= Math.ceil((profile.health + tier * profile.healthStep) / this.pistol.damageAt(45)) + 1));
    if (!types.length) return false;
    const [id, profile] = types[Math.floor(this.alienRandom() * types.length)];
    const cells = ['clear', 'clear', 'clear'];
    cells[Math.floor(this.alienRandom() * cells.length)] = ALIEN;
    const enemy = { id, tier, health: profile.health + tier * profile.healthStep,
      recovery: id === 'wing' ? wingCarrySeconds(tier) + 0.65 : 0.7 };
    const [row] = this.planner.prepare([cells], {
      start, previous: this.previous, speed: at => this.peakSpeed(at),
      enemy, enemyLead: profile.cue
    }).rows;
    if (!row || row.enemy !== enemy || !row.cells.includes(ALIEN) ||
        (row.at - this.progress) / Math.max(1, speed) + enemy.recovery + LEVEL.offerGuardSeconds >= untilOffer) return false;

    this.lastAlien = id;
    this.nextAlien = now + ALIEN_CONFIG.interval;
    this.planner.hardStreak++;
    this.pending = [row];
    this.previous = row;
    this.demanding.push({ at: row.at, shootingLead: profile.cue, end: row.at + 190 });
    debugRun('encuentro calle', { enemy: id, difficulty: phase.difficulty, health: enemy.health, ammo: this.ammo });
    return true;
  }

  placeSupplies(row, rest, scrapSegment) {
    const peak = this.peakSpeed(row.at);
    const since = kind => (row.at - this.lastSupply[kind]) / peak;
    const roomForAmmo = this.pistol.reserveCapacity - this.pistol.reserve;
    const health = this.chaseSystem.health;
    const { criticalHealth, lowHealth, lowAmmo, healthChance, ammoChance, shortcutChance,
      noPickupWeight } = ECONOMY.supply;
    const canHeal = health < ECONOMY.health.max && since('heal') >= ECONOMY.drinkSpacing;
    const canAmmo = roomForAmmo >= ECONOMY.ammo.box && since('ammo') >= ECONOMY.ammoSpacing;
    const recovery = canAmmo && this.ammo < ECONOMY.ammo.box;
    for (const [lane, cell] of row.cells.entries()) {
      if (cell === 'heal' && !canHeal) row.cells[lane] = 'clear';
      if (cell === 'ammo' && !canAmmo && !scrapSegment) row.cells[lane] = 'clear';
    }
    const preset = row.cells.find(cell => cell === 'heal' || cell === 'ammo');
    if (preset && (!recovery || preset === 'ammo')) {
      row.recovery = recovery;
      this.lastSupply[preset] = row.at;
      return;
    }
    if (row.shots) return;
    const clear = [0, 1, 2].filter(lane => row.cells[lane] === 'clear' || (recovery && row.cells[lane] === 'heal'));
    if (!clear.length) return;
    const pace = rest ? 'rest' : 'street';
    const luck = this.upgrades.luck;
    const weights = { none: noPickupWeight[pace] };
    if (canHeal) {
      const need = Math.min(1, Math.max(0, (lowHealth - health) / (lowHealth - criticalHealth)));
      weights.heal = healthChance[pace] + (healthChance.critical - healthChance[pace]) * need * luck;
    }
    if (canAmmo) {
      weights.ammo = ammoChance[pace] + (this.ammo <= lowAmmo ? (ammoChance.low - ammoChance[pace]) * luck : 0);
    }
    if (!scrapSegment && since('shortcut') >= MONSTER.shortcut.cooldown) {
      const danger = Math.max(0, 2 * this.chaseSystem.getMonsterDangerRatio() - 1);
      weights.shortcut = shortcutChance[pace] + shortcutChance.dangerBonus * danger * luck;
    }
    const supply = recovery ? 'ammo' : weightedPick(Object.keys(weights), type => weights[type], this.random);
    if (supply === 'none') return;
    row.cells[clear[Math.floor(this.random() * clear.length)]] = supply;
    row.recovery = recovery;
    this.lastSupply[supply] = row.at;
    if (row.cells.includes('heal')) this.lastSupply.heal = row.at;
  }

  spawnRow(row) {
    const z = WORLD.COLLISION_Z_THRESHOLD + row.at - this.progress;
    if (row.shots) this.barricades++;
    row.cells.forEach((cell, index) => {
      const type = OBJECT_FOR_CELL[cell];
      if (!type) return;
      const fragile = cell === 'fragile';
      const object = this.spawnObject(type, index - 1, z, type === ALIEN ? row.enemy : row.health,
        Boolean(row.recovery && type === AMMO), fragile);
      if (type === SCRAP) object.scrapRow = row;
      if (fragile) this.fragile = object;
      if (type === ALIEN) {
        this.alien = object;
        if (object.id === 'wing') this.spawnWingObstacles(object, row.at);
      }
    });
  }

  spawnWingObstacles(alien, at) {
    const { slow, obstacles } = alien.profile;
    const healthFactor = MONSTER.injuredSpeedFloor +
      (1 - MONSTER.injuredSpeedFloor) * this.chaseSystem.getHealthRatio();
    const carryDistance = this.chaseSystem.baseSpeedAt(at * MONSTER.metersPerUnit) *
      healthFactor * this.upgrades.streetSpeed * slow * wingCarrySeconds(alien.tier);
    const firstSide = wingFirstSide(alien.laneIndex);
    obstacles.forEach((progress, i) => {
      const car = this.spawnObject(OBJECT_TYPES.CAR, firstSide * (i ? -1 : 1),
        alien.z + carryDistance * progress);
      car.wingObstacle = true;
    });
  }

  createObject(type) {
    if (type === ALIEN) return new RoadAlien(this.scene);
    if (type === FISSURE) return new RoadFissure(this.scene);
    if (type === ROAD_HOLE) return new RoadHole(this.scene);
    if (type === SCRAP || type === AMMO) return new StreetSupply(this.scene, type);
    return new WorldObject(this.scene, type);
  }

  spawnObject(type, lane, z, health, recovery, fragile) {
    const obj = this.pools[type].pop() ?? this.createObject(type);
    obj.spawn(lane, z, health, recovery, fragile);
    this.activeObjects.push(obj);
    return obj;
  }

  getActiveObjects() {
    return this.activeObjects;
  }
}
