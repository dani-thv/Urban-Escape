import { GAME_CONSTANTS, ASSET_KEYS } from '../config/GameConfig.js';
import { WorldObject, OBJECT_TYPES } from '../entities/WorldObject.js';

export class SpawnerSystem {
  constructor(scene, chaseSystem) {
    this.scene = scene;
    this.chaseSystem = chaseSystem;
    this.activeObjects = [];
    this.spawnTimer = 0;
    this.minSpawnInterval = 0.85; // Seconds between spawns at max speed
    this.maxSpawnInterval = 2.1;  // Seconds at initial speed
  }

  reset() {
    this.clearAll();
    this.spawnTimer = 1.0; // Initial delay before first obstacle
  }

  clearAll() {
    for (const obj of this.activeObjects) {
      obj.destroy();
    }
    this.activeObjects = [];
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

    // Update all active objects and remove despawned ones
    for (let i = this.activeObjects.length - 1; i >= 0; i--) {
      const obj = this.activeObjects[i];
      obj.update(deltaSeconds, playerSpeed);

      if (obj.isDespawned()) {
        obj.destroy();
        this.activeObjects.splice(i, 1);
      }
    }
  }

  spawnPattern() {
    const lanes = [-1, 0, 1];
    const healthRatio = this.chaseSystem.getHealthRatio();

    // Healing item spawn chance: 15% normally, rises up to 50% if health is low
    const healChance = Phaser.Math.Linear(0.50, 0.15, healthRatio);

    // Roll spawn type
    const roll = Math.random();

    if (roll < healChance) {
      // Spawn healing item in an empty lane
      const lane = Phaser.Math.RND.pick(lanes);
      this.spawnObject(OBJECT_TYPES.HEAL_ITEM, lane);
      return;
    }

    // Neon shortcut chance: ~18%
    if (Math.random() < 0.18) {
      const lane = Phaser.Math.RND.pick(lanes);
      this.spawnObject(OBJECT_TYPES.SHORTCUT, lane);

      // Optionally place an obstacle in one of the other lanes to create a choice
      const otherLanes = lanes.filter(l => l !== lane);
      const obsLane = Phaser.Math.RND.pick(otherLanes);
      const obsType = Math.random() > 0.5 ? OBJECT_TYPES.BARRIER_JUMP : OBJECT_TYPES.FOOD_STAND_DUCK;
      this.spawnObject(obsType, obsLane);
      return;
    }

    // Standard Obstacle Patterns
    const patternType = Phaser.Math.Between(0, 3);

    switch (patternType) {
      case 0: {
        // Single barrier (jump or switch lane)
        const lane = Phaser.Math.RND.pick(lanes);
        this.spawnObject(OBJECT_TYPES.BARRIER_JUMP, lane);
        break;
      }
      case 1: {
        // Single food stand awning (duck or switch lane)
        const lane = Phaser.Math.RND.pick(lanes);
        this.spawnObject(OBJECT_TYPES.FOOD_STAND_DUCK, lane);
        break;
      }
      case 2: {
        // Double obstacles leaving 1 safe lane
        Phaser.Utils.Array.Shuffle(lanes);
        const lane1 = lanes[0];
        const lane2 = lanes[1];
        const type1 = Math.random() > 0.5 ? OBJECT_TYPES.BARRIER_JUMP : OBJECT_TYPES.FOOD_STAND_DUCK;
        const type2 = Math.random() > 0.5 ? OBJECT_TYPES.BARRIER_JUMP : OBJECT_TYPES.FOOD_STAND_DUCK;
        this.spawnObject(type1, lane1);
        this.spawnObject(type2, lane2);
        break;
      }
      case 3: {
        // Mixed sequence with obstacle + pickup behind or alongside
        const lane = Phaser.Math.RND.pick(lanes);
        const freeLanes = lanes.filter(l => l !== lane);
        this.spawnObject(OBJECT_TYPES.BARRIER_JUMP, lane);
        if (Math.random() < 0.4) {
          const itemLane = Phaser.Math.RND.pick(freeLanes);
          this.spawnObject(OBJECT_TYPES.HEAL_ITEM, itemLane);
        }
        break;
      }
    }
  }

  spawnObject(type, laneIndex) {
    const obj = new WorldObject(this.scene, type, laneIndex, GAME_CONSTANTS.SPAWN_Z);
    this.activeObjects.push(obj);
    return obj;
  }

  getActiveObjects() {
    return this.activeObjects;
  }
}
