import Phaser from 'phaser';
import { GAME_CONSTANTS, ASSET_KEYS, OBJECT_SIZES } from '../config/GameConfig.js';
import { settings } from '../config/Settings.js';
import { PerspectiveEngine } from '../systems/PerspectiveEngine.js';

export const OBJECT_TYPES = {
  CAR: 'CAR',
  BARRIER_JUMP: 'BARRIER_JUMP',
  FOOD_STAND_DUCK: 'FOOD_STAND_DUCK',
  SHORTCUT: 'SHORTCUT',
  HEAL_ITEM: 'HEAL_ITEM'
};

const NO_COLLISION = Object.freeze({ collided: false });

// Reused projection result (render reads it immediately)
const PROJ = { x: 0, y: 0, scale: 0, visible: false };

/**
 * Obstacle / pickup on the road. Instances are pooled by SpawnerSystem:
 * spawn() activates one, deactivate() hides it for reuse (no destroy / GC).
 */
export class WorldObject {
  /**
   * @param {Phaser.Scene} scene
   * @param {string} type - from OBJECT_TYPES (fixed for the life of the instance)
   */
  constructor(scene, type) {
    this.scene = scene;
    this.type = type;

    this.sprite = scene.add.image(0, 0, this.getTextureKey(type));
    this.sprite.setOrigin(0.5, 1.0); // Origin at bottom-center of the object
    this.sprite.setVisible(false);
    this.sprite.setActive(false);

    // Fit the texture inside its world-space box (keeps every object within one lane)
    this.size = this.getSize(type);
    this.fitScale = Math.min(this.size.width / this.sprite.width, this.size.height / this.sprite.height);

    // Note: in this projection a smaller worldY is higher on screen
    this.baseY = GAME_CONSTANTS.BASE_WORLD_Y;
    if (type === OBJECT_TYPES.HEAL_ITEM) {
      this.baseY -= 36; // Floating above the ground
    }

    // Rising particles for the neon shortcut
    this.particles = type === OBJECT_TYPES.SHORTCUT ? scene.add.graphics() : null;

    this.inUse = false;
    this.despawned = true;
    this.collected = false;
  }

  /** Activates this (pooled) instance at the far end of a lane. */
  spawn(laneIndex, z = GAME_CONSTANTS.SPAWN_Z) {
    this.laneIndex = laneIndex;
    this.homunculus = null;
    this.passedOver = false;
    this.z = z;
    this.drawDistance = Math.max(z, GAME_CONSTANTS.Z_MAX);
    this.previousZ = z;
    this.worldY = this.baseY;
    this.hoverPhase = Math.random() * Math.PI * 2;
    this.despawned = false;
    this.collected = false;
    this.inUse = true;
    this.lastDepth = -1;
    this.lastAlpha = -1;

    this.sprite.setActive(true);
    this.sprite.setAngle(0);
    this.sprite.setAlpha(0);
    return this;
  }

  /** Hides the instance and returns it to the pool. */
  deactivate() {
    this.inUse = false;
    this.despawned = true;
    this.sprite.setVisible(false);
    this.sprite.setActive(false);
    if (this.particles) this.particles.clear();
  }

  getSize(type) {
    switch (type) {
      case OBJECT_TYPES.CAR:
        return OBJECT_SIZES.CAR;
      case OBJECT_TYPES.FOOD_STAND_DUCK:
        return OBJECT_SIZES.STAND;
      case OBJECT_TYPES.SHORTCUT:
        return OBJECT_SIZES.SHORTCUT;
      case OBJECT_TYPES.HEAL_ITEM:
        return OBJECT_SIZES.ITEM;
      default:
        return OBJECT_SIZES.BARRIER;
    }
  }

  getTextureKey(type) {
    switch (type) {
      case OBJECT_TYPES.CAR:
        return 'wrecked_car';
      case OBJECT_TYPES.BARRIER_JUMP:
        return ASSET_KEYS.IMAGES.OBS_JUMP;
      case OBJECT_TYPES.FOOD_STAND_DUCK:
        return ASSET_KEYS.IMAGES.OBS_DUCK;
      case OBJECT_TYPES.SHORTCUT:
        return ASSET_KEYS.IMAGES.SHORTCUT;
      case OBJECT_TYPES.HEAL_ITEM:
        return ASSET_KEYS.IMAGES.ITEM_HEAL;
      default:
        return ASSET_KEYS.IMAGES.OBS_JUMP;
    }
  }

  update(deltaSeconds, playerSpeed) {
    if (this.despawned) return;

    if (this.z < GAME_CONSTANTS.DESPAWN_Z) {
      this.despawned = true;
      return;
    }
    this.previousZ = this.z;
    this.z -= playerSpeed * deltaSeconds;

    this.hoverPhase += deltaSeconds * 4;

    // Bounce animation for the healing item
    if (this.type === OBJECT_TYPES.HEAL_ITEM) {
      this.worldY = this.baseY + Math.sin(this.hoverPhase) * 10;
    }

  }

  render(playerX, cameraY) {
    if (this.despawned || this.collected || this.homunculus) {
      this.sprite.setVisible(false);
      if (this.particles) this.particles.clear();
      return;
    }

    const proj = PerspectiveEngine.project(this.laneIndex, this.worldY, this.z, playerX, cameraY, PROJ);

    if (this.z < GAME_CONSTANTS.Z_MIN || this.z > this.drawDistance) {
      this.sprite.setVisible(false);
      if (this.particles) this.particles.clear();
      return;
    }

    const sprite = this.sprite;
    sprite.setVisible(true);
    sprite.setPosition(proj.x, proj.y);
    const scale = proj.scale * this.fitScale;
    sprite.setScale(scale);

    // Fake spin + wobble for the healing item
    if (this.type === OBJECT_TYPES.HEAL_ITEM) {
      sprite.scaleX = scale * (0.7 + 0.3 * Math.abs(Math.cos(this.hoverPhase * 0.7)));
      sprite.angle = Math.sin(this.hoverPhase * 0.5) * 8;
    }

    // Closer objects appear in front (offset keeps them above road and scenery).
    // Only touch depth when it changes: setDepth forces a display-list re-sort.
    const depth = 10 + Math.max(0, Math.round(GAME_CONSTANTS.Z_MAX - this.z));
    if (depth !== this.lastDepth) {
      sprite.setDepth(depth);
      this.lastDepth = depth;
    }

    // Comic fade-in near horizon
    const alpha = Phaser.Math.Clamp((this.drawDistance - this.z) / 200, 0, 1);
    if (alpha !== this.lastAlpha) {
      sprite.setAlpha(alpha);
      this.lastAlpha = alpha;
    }

    if (this.particles) {
      this.renderParticles(proj, depth + 0.5, alpha);
    }
  }

  renderParticles(proj, depth, alpha) {
    const g = this.particles;
    g.clear();

    const count = settings.quality.shortcutParticles;
    if (count === 0) return;

    const { width, height } = this.size;
    if (g.depth !== depth) g.setDepth(depth);
    g.fillStyle(0x8e9b95, alpha * 0.62);

    for (let i = 0; i < count; i++) {
      const rise = (this.hoverPhase * 0.18 + i / count) % 1;
      const offsetX = (((i * 37) % count) / (count - 1) - 0.5) * width * 0.8;
      const size = Math.max(1, Math.round(4 * proj.scale * (1 - rise * 0.6)));
      g.fillRect(proj.x + offsetX * proj.scale, proj.y - rise * height * proj.scale, size, size);
    }
  }

  /**
   * Evaluates collision with the player when the object is within collision threshold.
   * @param {PlayerState} player
   * @returns {{ collided: boolean, type: string, action: string }}
   */
  checkCollision(player, aboveTraffic = false, padAirborne = false, pickupTolerance = 0.42) {
    if (this.despawned || this.collected) {
      return NO_COLLISION;
    }

    // Must be in close Z range to the player's camera
    const isCloseZ = this.z <= GAME_CONSTANTS.COLLISION_Z_THRESHOLD && this.previousZ >= GAME_CONSTANTS.Z_MIN - 5;
    if (!isCloseZ) {
      return NO_COLLISION;
    }

    // Must be in the same lane (continuous distance between player X and object lane X)
    const objectWorldX = this.laneIndex * GAME_CONSTANTS.LANE_WIDTH;
    const lateralDist = Math.abs(player.playerX - objectWorldX);
    const tolerance = this.homunculus ? 0.505 : this.type === OBJECT_TYPES.HEAL_ITEM ? pickupTolerance : 0.42;
    if (lateralDist >= GAME_CONSTANTS.LANE_WIDTH * tolerance) {
      return NO_COLLISION;
    }

    // Lane match! Now check vertical dodging mechanics per object type
    switch (this.type) {
      case OBJECT_TYPES.CAR:
        if (padAirborne && !this.homunculus) this.passedOver = true;
        if (this.passedOver) return NO_COLLISION;
        this.collected = true;
        return { collided: true, type: this.type, action: 'damage', damage: GAME_CONSTANTS.CAR_DAMAGE };

      case OBJECT_TYPES.BARRIER_JUMP: {
        // Low barrier: dodged if the player jumped high enough
        if (player.isJumping && player.jumpHeight > 75) {
          return NO_COLLISION;
        }
        this.collected = true;
        return { collided: true, type: this.type, action: 'damage' };
      }

      case OBJECT_TYPES.FOOD_STAND_DUCK: {
        if (aboveTraffic && !this.homunculus) return NO_COLLISION;
        // High awning: dodged if the player is ducking
        if (player.isDucking && player.duckFactor > 0.45) {
          return NO_COLLISION;
        }
        this.collected = true;
        return { collided: true, type: this.type, action: 'damage' };
      }

      case OBJECT_TYPES.SHORTCUT: {
        this.collected = true;
        this.despawned = true;
        return { collided: true, type: this.type, action: 'shortcut' };
      }

      case OBJECT_TYPES.HEAL_ITEM: {
        this.collected = true;
        this.despawned = true;
        return { collided: true, type: this.type, action: 'heal' };
      }

      default:
        return NO_COLLISION;
    }
  }

  isDespawned() {
    return this.despawned;
  }

  destroy() {
    this.deactivate();
    if (this.sprite) {
      this.sprite.destroy();
      this.sprite = null;
    }
    if (this.particles) {
      this.particles.destroy();
      this.particles = null;
    }
  }
}
