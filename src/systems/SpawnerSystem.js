import { GAME_CONSTANTS as WORLD } from '../config/GameConfig.js';
import { ALIEN_CONFIG, CARD_CONFIG, ECONOMY, ENCOUNTER_CONFIG as COMBAT, LEVEL_CONFIG as LEVEL,
  MONSTER_CONFIG as MONSTER, POWER_CONFIG, alienStats, wingCarrySeconds, wingFirstSide } from '../config/GameplayBalance.js';
import { WorldObject, OBJECT_TYPES } from '../entities/WorldObject.js';
import { RoadFissure, FISSURE } from '../entities/RoadFissure.js';
import { RoadHole, ROAD_HOLE } from '../entities/RoadHole.js';
import { AMMO, SCRAP, StreetSupply } from '../entities/StreetSupply.js';
import { ALIEN, RoadAlien } from '../entities/RoadAlien.js';
import { EncounterPlanner } from './EncounterPlanner.js';
import { routesFor } from './SegmentRules.js';
import { createRunRandom, currentPhase, debugRun, SegmentPlanner, weightedPick } from './SegmentPlanner.js';

const STREET_LEAD = LEVEL.streetSpawnDepth - WORLD.COLLISION_Z_THRESHOLD;
const SCRAP_LEAD = WORLD.SCRAP_SPAWN_Z - WORLD.COLLISION_Z_THRESHOLD;
const SPEED_CAP = CARD_CONFIG.streetSpeedCap;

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
    this.isTrial = false;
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
    this.fragile = null;
    this.encounterEnd = 0;
  }

  resumeFromTunnel() {
    this.resetRoad();
    const bound = LEVEL.surfaceGraceSeconds * MONSTER.maxBaseSpeed * SPEED_CAP;
    this.safeUntil = this.progress + LEVEL.surfaceGraceSeconds * this.peakSpeed(this.progress + bound);
    this.surfaceSafeTime = this.chaseSystem.elapsedTime + COMBAT.exitSignalGrace;
    this.encounters.delayUntil(this.surfaceSafeTime);
  }

  startAlienTrial(id, tier = 0) {
    const profile = ALIEN_CONFIG.types[id];
    this.isTrial = true;
    // Start in the centre lane with enough distance to see the wind-up.
    this.spawnRow({
      at: this.progress + Math.max(760, profile.cue + 180) - WORLD.COLLISION_Z_THRESHOLD,
      cells: ['clear', ALIEN, 'clear'],
      enemy: { ...alienStats(id, tier), trial: true }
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
    const base = this.chaseSystem.baseSpeedAt(at * MONSTER.metersPerUnit);
    const stride = 1 + CARD_CONFIG.passives.stride.max * CARD_CONFIG.passives.stride.step;
    const tools = this.upgrades.tools;
    const toolSpeed = (tools.find(tool => tool?.id === 'lung') ? Math.max(...CARD_CONFIG.tools.lung.speed) : 1) *
      (tools.find(tool => tool?.id === 'jumpPad') ? Math.max(...CARD_CONFIG.tools.jumpPad.speed) : 1);
    return base * Math.min(SPEED_CAP, stride * toolSpeed) * (boost ? MONSTER.shortcut.multiplier : 1);
  }

  scrapToolPlan(health, shots, speed) {
    const { tools, timeToolLockout, demolitionLockout } = this.upgrades;
    const { hammer, injection, grenade, jumpPad } = CARD_CONFIG.tools;
    for (const id of ECONOMY.scrap.toolRoutes) {
      const tool = tools.find(slot => slot?.id === id);
      if (!tool || tool.active > 0 || tool.cooldown > 0) continue;
      const level = tool.level - 1;
      if (this.chaseSystem.health <= (CARD_CONFIG.tools[id].healthCost?.[level] ?? 0)) continue;
      if (id === 'injection') {
        if (tool.level < injection.scrapPhaseLevel || timeToolLockout > 0 || this.upgrades.activeTool('sande')) continue;
      } else if (demolitionLockout > 0) continue;
      if (id === 'grenade' && grenade.damage[level] < health) continue;

      let activationDepth = (LEVEL.reactionSeconds + LEVEL.frameMargin) * speed;
      if (id === 'hammer') activationDepth += hammer.reach[level];
      if (id === 'grenade') activationDepth += grenade.range;
      if (id === 'jumpPad') {
        const velocity = jumpPad.velocity[level];
        const discriminant = velocity ** 2 - 2 * WORLD.GRAVITY * jumpPad.clearance;
        if (discriminant <= 0) continue;
        const rise = (velocity - Math.sqrt(discriminant)) / WORLD.GRAVITY + ECONOMY.scrap.landingMargin;
        activationDepth += jumpPad.depth + rise * speed;
      }
      const shootingLead = Math.ceil(activationDepth);
      if (shootingLead > SCRAP_LEAD) continue;
      return { health, shots, shootingLead, toolRoute: id };
    }
    return null;
  }

  get ammo() {
    return this.pistol.rounds + this.pistol.reserve;
  }

  get alien() {
    return this.activeObjects.find(object => object.type === ALIEN) ?? null;
  }

  reserveFor(object, health = object?.health) {
    if (!object || health <= 0) return 0;
    if (object.type === ALIEN && object.id === 'cocoon' && (!object.resolved || this.scene.alienCombat.captive === object)) {
      return this.pistol.shotsAt(health, WORLD.COLLISION_Z_THRESHOLD);
    }
    if (object === this.fragile && object.intact && !object.scrapRow.bypassed && object.z >= WORLD.DESPAWN_Z) {
      return this.pistol.shotsFor(health);
    }
    return 0;
  }

  get reservedShots() {
    if (this.isTrial) return 0;
    const pending = this.pending.reduce((sum, row) => sum + (row.shots || row.enemy?.reserved || 0), 0);
    return this.activeObjects.reduce((sum, object) => sum + this.reserveFor(object), pending);
  }

  canFire(target) {
    const reserved = this.reservedShots;
    if (this.ammo > reserved) return true;
    const before = this.reserveFor(target);
    if (!before) return false;
    const afterHit = Math.max(0, target.health - this.pistol.damageAt(target.z));
    return this.ammo - 1 >= reserved - before + this.reserveFor(target, afterHit);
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
    const tuning = this.upgrades.difficultyAt(elapsedTime);
    this.chaseSystem.adaptive = tuning.adaptive / POWER_CONFIG.maxAdaptive;
    const difficulty = phase.difficulty;
    const budget = phase.budget + Math.floor(phase.budget * ((tuning.threat - 1) * LEVEL.powerBudget + tuning.adaptive));
    const density = LEVEL.rowDensity[difficulty - 1] * (1 + tuning.adaptive * LEVEL.powerDensity);
    const lead = this.previous || this.progress > 0
      ? Math.min(STREET_LEAD, Math.max(LEVEL.minApproachDepth,
        this.peakSpeed(this.progress + STREET_LEAD) * LEVEL.normalApproachSeconds)) :
      LEVEL.openingSpawnDepth - WORLD.COLLISION_Z_THRESHOLD;
    const start = Math.ceil(Math.max(this.progress + lead, this.safeUntil, this.encounterEnd));
    const peak = this.peakSpeed(start);
    const offerDue = secondsUntilOffer <= 0;
    const lowAmmoRespite = this.ammo < ECONOMY.ammo.box && start - this.lastSupply.ammo >= peak * ECONOMY.ammoSpacing;
    const rest = this.progress < this.safeUntil || lowAmmoRespite || this.planner.needsRest;
    const gapSinceScrap = (start - this.lastSupply.scrap) / peak;
    const health = Math.min(ECONOMY.scrap.maxHealth,
      ECONOMY.scrap.firstHealth + this.barricades * ECONOMY.scrap.healthStep);
    const gateSpeed = this.peakSpeed(start + SCRAP_LEAD, false);
    const shotPlan = this.pistol.barricadePlan(health, gateSpeed);
    const canShoot = this.ammo >= shotPlan.shots && shotPlan.firingLead <= shotPlan.range - WORLD.COLLISION_Z_THRESHOLD;
    const barricade = canShoot ? shotPlan : this.scrapToolPlan(health, shotPlan.shots, gateSpeed);
    const scrap = !rest && !offerDue && difficulty >= 2 && !this.reservedShots && !this.alien &&
      Boolean(barricade) && this.progress >= this.encounterEnd && elapsedTime >= this.surfaceSafeTime &&
      elapsedTime >= ECONOMY.scrap.firstSecond && gapSinceScrap >= ECONOMY.scrap.minSecondsBetween &&
      start - this.lastSupply.shortcut >= peak * MONSTER.shortcut.duration;
    const forceScrap = scrap && gapSinceScrap >= LEVEL.scrapTarget;
    const holes = !rest && !offerDue && difficulty >= 2 && start - this.lastSupply.hole >= peak * LEVEL.holeSpacing;
    const groundTarget = LEVEL.groundHazardTarget[difficulty - 1] * peak;
    const groundDue = elapsedTime >= ALIEN_CONFIG.firstSecond &&
      start - Math.max(0, Math.min(this.lastSupply.hole, this.lastSupply.fissure)) >= groundTarget;
    if (!rest && !offerDue && !forceScrap && !(holes && groundDue) && !this.alien && !this.reservedShots &&
        start >= this.encounterEnd &&
        elapsedTime >= this.surfaceSafeTime &&
        start - this.lastSupply.scrap >= peak * COMBAT.scrapSeparationSeconds) {
      const encounter = this.encounters.next({
        now: elapsedTime, difficulty, budget, density, tuning, start, previous: this.previous,
        speed: at => this.peakSpeed(at, this.chaseSystem.shortcutTimer > 0 ||
          at - this.lastSupply.shortcut <= peak * MONSTER.shortcut.duration),
        effectiveSpeed, progress: this.progress, untilOffer: secondsUntilOffer,
        ammo: this.ammo
      });
      if (encounter) {
        this.encounterEnd = encounter.encounter.end;
        this.installSegment(encounter, tuning);
        return;
      }
    }

    const segment = this.planner.next({
      difficulty, budget, density, previous: this.previous, maxRows: LEVEL.surfaceRows, start, rest,
      speed: at => this.peakSpeed(at),
      holes, forceGround: holes && groundDue && !forceScrap, forceScrap,
      ammo: this.ammo, scrap, barricade,
      scrapWeight: Math.min(14, 4 + Math.max(0, gapSinceScrap - ECONOMY.scrap.minSecondsBetween)),
      weakLane: this.barricades === 0 ? 0 : Math.floor(this.random() * 3) - 1
    });

    this.installSegment(segment, tuning);
  }

  installSegment(segment, tuning) {
    const includesScrap = segment.rows.some(row => row.shots);
    for (const row of segment.rows) {
      this.placeSupplies(row, segment.rest, includesScrap, Boolean(segment.encounter));
      if (row.cells.includes('hole')) this.lastSupply.hole = row.at;
      if (row.cells.includes('fissure')) this.lastSupply.fissure = row.at;
      if (row.shots) this.lastSupply.scrap = row.at;
      const routes = routesFor(row);
      if (row.shots || row.cells.includes('fissure') || row.cells.includes('hole') ||
          routes.length < 2 || routes.every(route => route.action !== 'clear') ||
          (segment.hard && row.cells.filter(cell => LEVEL.obstacleCost[cell]).length > 1)) {
        this.demanding.push({ at: row.at, shootingLead: row.shootingLead,
          end: row.at + (row.cells.includes('fissure') ? WORLD.FISSURE_LENGTH + 45 : 190) });
      }
    }
    if (segment.encounter) {
      const first = segment.rows[0];
      this.demanding.push({ at: first.at,
        shootingLead: Math.max(STREET_LEAD, first.shootingLead), end: this.encounterEnd });
    }
    this.pending = segment.rows;
    this.previous = segment.rows.at(-1) ?? this.previous;
    const enemies = segment.rows.filter(row => row.enemy);
    debugRun('segmento calle', {
      mode: segment.mode, template: segment.template, difficulty: segment.difficulty,
      spent: segment.spent, budget: segment.budget, kind: segment.encounter?.kind,
      rows: segment.rows.map(row => ({ cells: row.cells, distance: row.at - this.progress,
        enemy: row.enemy?.id, tier: row.enemy?.tier, cue: row.enemy?.cue, aimLead: row.aimLead, toolRoute: row.toolRoute,
        lane: row.enemy ? row.cells.indexOf('alien') - 1 : undefined, carry: row.carry })),
      stagger: enemies.length === 2 ? enemies[1].at - enemies[0].at : null,
      minimumStaggerSeconds: segment.encounter?.pairSeconds, route: segment.route,
      tuning, adaptive: tuning.adaptive > 0,
      lead: this.chaseSystem.monsterDistance, health: this.chaseSystem.health, ammo: this.ammo
    });
  }

  placeSupplies(row, rest, scrapSegment, combat) {
    const peak = this.peakSpeed(row.at);
    const since = kind => (row.at - this.lastSupply[kind]) / peak;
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
    const weights = { none: noPickupWeight[pace] };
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
    const supply = recovery ? 'ammo' : weightedPick(Object.keys(weights), type => weights[type], this.random);
    if (supply === 'none') return;
    row.cells[clear[Math.floor(this.random() * clear.length)]] = supply;
    row.recovery = recovery;
    this.lastSupply[supply] = row.at;
    for (const placed of supplies) {
      if (row.cells.includes(placed)) this.lastSupply[placed] = row.at;
    }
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
      if (type === ALIEN && object.id === 'wing' && row.enemy.trial) this.spawnWingObstacles(object, row.at);
    });
  }

  spawnWingObstacles(alien, at) {
    const { slow, hazardsAt } = alien.profile;
    const healthFactor = MONSTER.injuredSpeedFloor +
      (1 - MONSTER.injuredSpeedFloor) * this.chaseSystem.getHealthRatio();
    const carryDistance = this.chaseSystem.baseSpeedAt(at * MONSTER.metersPerUnit) *
      healthFactor * this.upgrades.streetSpeed * slow * wingCarrySeconds(alien.tier);
    const firstSide = wingFirstSide(alien.laneIndex);
    hazardsAt.forEach((progress, i) => {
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
