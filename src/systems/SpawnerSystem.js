import Phaser from 'phaser';
import { GAME_CONSTANTS } from '../config/GameConfig.js';
import { WorldObject, OBJECT_TYPES } from '../entities/WorldObject.js';
import { RoadFissure, FISSURE } from '../entities/RoadFissure.js';
import { RoadHole, ROAD_HOLE } from '../entities/RoadHole.js';
import { AMMO, SCRAP, StreetSupply } from '../entities/StreetSupply.js';
import { PISTOL_DAMAGE } from './Pistol.js';

const LANES = [-1, 0, 1];

export class SpawnerSystem {
  constructor(scene, chaseSystem, pistol) {
    this.scene = scene;
    this.chaseSystem = chaseSystem;
    this.pistol = pistol;
    this.activeObjects = [];
    this.distanceToWave = 0;
    this.wave = 0;
    this.safeLane = 0;
    this.nextHoleWave = 3;
    this.nextScrapWave = 4;
    this.barricades = 0;

    this.pools = {};
    for (const type of [...Object.values(OBJECT_TYPES), FISSURE, ROAD_HOLE, SCRAP, AMMO]) this.pools[type] = [];
    this.prewarm();
  }

  /** Creates a few instances up front so the first spawns do not allocate. */
  prewarm() {
    const counts = {
      [OBJECT_TYPES.CAR]: 3,
      [FISSURE]: 2,
      [ROAD_HOLE]: 1,
      [SCRAP]: 3,
      [AMMO]: 2,
      [OBJECT_TYPES.BARRIER_JUMP]: 4,
      [OBJECT_TYPES.FOOD_STAND_DUCK]: 4,
      [OBJECT_TYPES.SHORTCUT]: 2,
      [OBJECT_TYPES.HEAL_ITEM]: 2
    };
    for (const [type, n] of Object.entries(counts)) {
      for (let i = 0; i < n; i++) {
        this.pools[type].push(this.createObject(type));
      }
    }
  }

  reset() {
    this.releaseAll();
    this.distanceToWave = 0;
    this.safeLane = 0;
    this.nextHoleWave = 3;
    this.nextScrapWave = 4;
    this.barricades = 0;
    this.wave = 0;
  }

  releaseAll() {
    for (const obj of this.activeObjects) {
      obj.deactivate();
      this.pools[obj.type].push(obj);
    }
    this.activeObjects.length = 0;
  }

  /** Destroys everything (scene shutdown). */
  clearAll() {
    this.releaseAll();
    for (const pool of Object.values(this.pools)) {
      pool.forEach(obj => obj.destroy());
      pool.length = 0;
    }
  }

  update(deltaSeconds, playerSpeed) {
    this.distanceToWave -= deltaSeconds * playerSpeed;
    if (this.distanceToWave <= 0) {
      const extraSpacing = this.spawnPattern();
      this.distanceToWave += Phaser.Math.Between(820, 970) + extraSpacing;
    }

    // Update all active objects and recycle despawned ones (swap-remove, no splice)
    const list = this.activeObjects;
    for (let i = list.length - 1; i >= 0; i--) {
      const obj = list[i];
      obj.update(deltaSeconds, playerSpeed);

      if (obj.isDespawned()) {
        obj.deactivate();
        this.pools[obj.type].push(obj);
        list[i] = list[list.length - 1];
        list.pop();
      }
    }
  }

  randomObstacleType() {
    return Math.random() > 0.5 ? OBJECT_TYPES.BARRIER_JUMP : OBJECT_TYPES.FOOD_STAND_DUCK;
  }

  spawnPattern() {
    const wave = this.wave++;
    if (wave === 0) {
      this.safeLane = Phaser.Math.RND.pick([-1, 1]);
      this.spawnObject(OBJECT_TYPES.CAR, 0);
      return 0;
    }

    const health = Math.min(150, 50 + 25 * this.barricades);
    const needsAmmo = this.pistol.rounds + this.pistol.reserve < health / PISTOL_DAMAGE;
    const hole = wave >= this.nextHoleWave && (wave === 3 || !needsAmmo);
    if (!hole && needsAmmo) {
      this.spawnObject(AMMO, 0, GAME_CONSTANTS.SPAWN_Z, 0, true);
      return 480;
    }
    if (!hole && wave >= this.nextScrapWave) {
      const weakLane = this.barricades === 0 ? 0 : Phaser.Math.RND.pick(LANES);
      this.nextScrapWave = wave + Phaser.Math.Between(5, 8);
      this.barricades++;
      for (const lane of LANES) this.spawnObject(SCRAP, lane, GAME_CONSTANTS.SCRAP_SPAWN_Z, health, false, lane === weakLane);
      if (this.barricades > 1) this.spawnObject(this.randomObstacleType(), weakLane, GAME_CONSTANTS.SCRAP_SPAWN_Z - 1100);
      return GAME_CONSTANTS.SCRAP_SPAWN_Z - GAME_CONSTANTS.SPAWN_Z + 320;
    }

    const previousLane = this.safeLane;
    const safeChoices = LANES.filter(lane => Math.abs(lane - previousLane) <= 1);
    this.safeLane = Phaser.Math.RND.pick(safeChoices);
    const blocked = LANES.filter(lane => lane !== this.safeLane);
    const hazardLane = blocked.includes(previousLane) ? previousLane : Phaser.Math.RND.pick(blocked);
    const otherLane = blocked.find(lane => lane !== hazardLane);
    const fissured = !hole && (wave === 1 || (wave > 2 && Math.random() < 0.32));

    if (hole) {
      this.nextHoleWave = wave + Phaser.Math.Between(4, 7);
      this.spawnObject(ROAD_HOLE, hazardLane);
    } else if (fissured) {
      this.spawnObject(FISSURE, hazardLane);
      if (wave > 2) this.spawnObject(this.randomObstacleType(), otherLane);
    } else if (wave === 2 || Math.random() < 0.46) {
      this.spawnObject(OBJECT_TYPES.CAR, hazardLane);
      if (Math.random() < 0.55) this.spawnObject(this.randomObstacleType(), otherLane);
    } else {
      this.spawnObject(this.randomObstacleType(), hazardLane);
      if (Math.random() < 0.5) this.spawnObject(this.randomObstacleType(), otherLane);
    }

    // Rewards highlight the clear route, never overlap an obstacle.
    const healChance = Phaser.Math.Linear(0.42, 0.10, this.chaseSystem.getHealthRatio());
    if (Math.random() < healChance) {
      this.spawnObject(OBJECT_TYPES.HEAL_ITEM, this.safeLane);
    } else if (this.pistol.reserve <= this.pistol.reserveCapacity - 6 && Math.random() < 0.35) {
      this.spawnObject(AMMO, this.safeLane);
    } else if (Math.random() < 0.20) {
      this.spawnObject(OBJECT_TYPES.SHORTCUT, this.safeLane);
    }
    return fissured ? GAME_CONSTANTS.FISSURE_LENGTH : hole ? 170 : 0;
  }

  createObject(type) {
    if (type === FISSURE) return new RoadFissure(this.scene);
    if (type === ROAD_HOLE) return new RoadHole(this.scene);
    if (type === SCRAP || type === AMMO) return new StreetSupply(this.scene, type);
    return new WorldObject(this.scene, type);
  }

  spawnObject(type, laneIndex, z = GAME_CONSTANTS.SPAWN_Z, health, recovery = false, fragile = false) {
    const pool = this.pools[type];
    const obj = pool.length > 0 ? pool.pop() : this.createObject(type);
    obj.spawn(laneIndex, z, health, recovery, fragile);
    this.activeObjects.push(obj);
    return obj;
  }

  getActiveObjects() {
    return this.activeObjects;
  }
}
