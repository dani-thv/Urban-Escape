import Phaser from 'phaser';
import { GAME_CONSTANTS } from '../config/GameConfig.js';
import { WorldObject, OBJECT_TYPES } from '../entities/WorldObject.js';

const LANES = [-1, 0, 1];

export class SpawnerSystem {
  constructor(scene, chaseSystem) {
    this.scene = scene;
    this.chaseSystem = chaseSystem;
    this.activeObjects = [];
    this.spawnTimer = 0;
    this.minSpawnInterval = 0.85; // Seconds between spawns at max speed
    this.maxSpawnInterval = 2.1;  // Seconds at initial speed

    // Free instances per type: objects are recycled instead of destroyed
    this.pools = {};
    for (const type of Object.values(OBJECT_TYPES)) {
      this.pools[type] = [];
    }
    this.prewarm();
  }

  /** Creates a few instances up front so the first spawns do not allocate. */
  prewarm() {
    const counts = {
      [OBJECT_TYPES.BARRIER_JUMP]: 4,
      [OBJECT_TYPES.FOOD_STAND_DUCK]: 4,
      [OBJECT_TYPES.SHORTCUT]: 2,
      [OBJECT_TYPES.HEAL_ITEM]: 2
    };
    for (const [type, n] of Object.entries(counts)) {
      for (let i = 0; i < n; i++) {
        this.pools[type].push(new WorldObject(this.scene, type));
      }
    }
  }

  reset() {
    this.releaseAll();
    this.spawnTimer = 1.0; // Initial delay before first obstacle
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
    this.spawnTimer -= deltaSeconds;

    // Interval shrinks as speed increases
    const speedRatio = (playerSpeed - GAME_CONSTANTS.BASE_SPEED) / (GAME_CONSTANTS.MAX_SPEED - GAME_CONSTANTS.BASE_SPEED);
    const currentInterval = Phaser.Math.Linear(this.maxSpawnInterval, this.minSpawnInterval, Phaser.Math.Clamp(speedRatio, 0, 1));

    if (this.spawnTimer <= 0) {
      this.spawnPattern();
      this.spawnTimer = currentInterval;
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
    const healthRatio = this.chaseSystem.getHealthRatio();

    // Healing item spawn chance: 15% normally, rises up to 50% if health is low
    const healChance = Phaser.Math.Linear(0.50, 0.15, healthRatio);

    if (Math.random() < healChance) {
      this.spawnObject(OBJECT_TYPES.HEAL_ITEM, Phaser.Math.RND.pick(LANES));
      return;
    }

    // Neon shortcut chance: ~18%
    if (Math.random() < 0.18) {
      const lane = Phaser.Math.RND.pick(LANES);
      this.spawnObject(OBJECT_TYPES.SHORTCUT, lane);

      // Place an obstacle in one of the other lanes to create a choice
      const otherLanes = LANES.filter(l => l !== lane);
      this.spawnObject(this.randomObstacleType(), Phaser.Math.RND.pick(otherLanes));
      return;
    }

    // Standard Obstacle Patterns
    switch (Phaser.Math.Between(0, 3)) {
      case 0:
        // Single barrier (jump or switch lane)
        this.spawnObject(OBJECT_TYPES.BARRIER_JUMP, Phaser.Math.RND.pick(LANES));
        break;
      case 1:
        // Single food stand awning (duck or switch lane)
        this.spawnObject(OBJECT_TYPES.FOOD_STAND_DUCK, Phaser.Math.RND.pick(LANES));
        break;
      case 2: {
        // Double obstacles leaving 1 safe lane
        const lanes = Phaser.Utils.Array.Shuffle(LANES.slice());
        this.spawnObject(this.randomObstacleType(), lanes[0]);
        this.spawnObject(this.randomObstacleType(), lanes[1]);
        break;
      }
      case 3: {
        // Obstacle + optional pickup alongside
        const lane = Phaser.Math.RND.pick(LANES);
        this.spawnObject(OBJECT_TYPES.BARRIER_JUMP, lane);
        if (Math.random() < 0.4) {
          const freeLanes = LANES.filter(l => l !== lane);
          this.spawnObject(OBJECT_TYPES.HEAL_ITEM, Phaser.Math.RND.pick(freeLanes));
        }
        break;
      }
    }
  }

  spawnObject(type, laneIndex) {
    const pool = this.pools[type];
    const obj = pool.length > 0 ? pool.pop() : new WorldObject(this.scene, type);
    obj.spawn(laneIndex, GAME_CONSTANTS.SPAWN_Z);
    this.activeObjects.push(obj);
    return obj;
  }

  getActiveObjects() {
    return this.activeObjects;
  }
}
