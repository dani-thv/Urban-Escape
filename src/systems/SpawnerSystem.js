import Phaser from 'phaser';
import { GAME_CONSTANTS } from '../config/GameConfig.js';
import { WorldObject, OBJECT_TYPES } from '../entities/WorldObject.js';
import { RoadFissure, FISSURE } from '../entities/RoadFissure.js';
import { RoadHole, ROAD_HOLE } from '../entities/RoadHole.js';

const LANES = [-1, 0, 1];

export class SpawnerSystem {
  constructor(scene, chaseSystem) {
    this.scene = scene;
    this.chaseSystem = chaseSystem;
    this.activeObjects = [];
    this.distanceToWave = 0;
    this.wave = 0;
    this.safeLane = 0;
    this.nextHoleWave = 3;

    this.pools = {};
    for (const type of [...Object.values(OBJECT_TYPES), FISSURE, ROAD_HOLE]) this.pools[type] = [];
    this.prewarm();
  }

  /** Creates a few instances up front so the first spawns do not allocate. */
  prewarm() {
    const counts = {
      [OBJECT_TYPES.CAR]: 3,
      [FISSURE]: 2,
      [ROAD_HOLE]: 1,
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

    const previousLane = this.safeLane;
    const safeChoices = LANES.filter(lane => Math.abs(lane - previousLane) <= 1);
    this.safeLane = Phaser.Math.RND.pick(safeChoices);
    const blocked = LANES.filter(lane => lane !== this.safeLane);
    const hazardLane = blocked.includes(previousLane) ? previousLane : Phaser.Math.RND.pick(blocked);
    const otherLane = blocked.find(lane => lane !== hazardLane);
    const hole = wave === this.nextHoleWave;
    const fissured = !hole && (wave === 1 || (wave > 2 && Math.random() < 0.32));

    if (hole) {
      this.nextHoleWave += Phaser.Math.Between(4, 7);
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
    } else if (Math.random() < 0.20) {
      this.spawnObject(OBJECT_TYPES.SHORTCUT, this.safeLane);
    }
    return fissured ? GAME_CONSTANTS.FISSURE_LENGTH : hole ? 170 : 0;
  }

  createObject(type) {
    if (type === FISSURE) return new RoadFissure(this.scene);
    if (type === ROAD_HOLE) return new RoadHole(this.scene);
    return new WorldObject(this.scene, type);
  }

  spawnObject(type, laneIndex) {
    const pool = this.pools[type];
    const obj = pool.length > 0 ? pool.pop() : this.createObject(type);
    obj.spawn(laneIndex, GAME_CONSTANTS.SPAWN_Z);
    this.activeObjects.push(obj);
    return obj;
  }

  getActiveObjects() {
    return this.activeObjects;
  }
}
