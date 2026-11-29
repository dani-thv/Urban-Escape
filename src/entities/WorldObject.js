import Phaser from 'phaser';
import { GAME_CONSTANTS, ASSET_KEYS, COLORS, OBJECT_SIZES } from '../config/GameConfig.js';
import { PerspectiveEngine } from '../systems/PerspectiveEngine.js';

export const OBJECT_TYPES = {
  BARRIER_JUMP: 'BARRIER_JUMP',
  FOOD_STAND_DUCK: 'FOOD_STAND_DUCK',
  SHORTCUT: 'SHORTCUT',
  HEAL_ITEM: 'HEAL_ITEM'
};

export class WorldObject {
  /**
   * @param {Phaser.Scene} scene 
   * @param {string} type - from OBJECT_TYPES
   * @param {number} laneIndex - -1, 0, 1
   * @param {number} initialZ - depth (e.g. 1000)
   */
  constructor(scene, type, laneIndex, initialZ = GAME_CONSTANTS.SPAWN_Z) {
    this.scene = scene;
    this.type = type;
    this.laneIndex = laneIndex;
    this.z = initialZ;
    this.despawned = false;
    this.collected = false;

    // World Y baseline
    this.worldY = GAME_CONSTANTS.BASE_WORLD_Y;
    this.hoverPhase = Math.random() * Math.PI * 2;

    // Sprite setup
    const textureKey = this.getTextureKey(type);
    this.sprite = scene.add.image(GAME_CONSTANTS.WIDTH / 2, GAME_CONSTANTS.HORIZON_Y, textureKey);
    this.sprite.setOrigin(0.5, 1.0); // Origin at bottom-center of the object
    this.sprite.setVisible(false);

    // Fit the texture inside its world-space box (keeps every object within one lane)
    const size = this.getSize(type);
    this.size = size;
    this.fitScale = Math.min(size.width / this.sprite.width, size.height / this.sprite.height);

    // Note: in this projection a smaller worldY is higher on screen
    this.baseY = GAME_CONSTANTS.BASE_WORLD_Y;
    if (type === OBJECT_TYPES.HEAL_ITEM) {
      this.baseY -= 36; // Floating above the ground
    }
    this.worldY = this.baseY;

    // Rising particles for the neon shortcut
    this.particles = null;
    if (type === OBJECT_TYPES.SHORTCUT) {
      this.particles = scene.add.graphics();
    }
  }

  getSize(type) {
    switch (type) {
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

    // Advance towards camera
    this.z -= playerSpeed * deltaSeconds;

    this.hoverPhase += deltaSeconds * 4;

    // Bounce animation for the healing item
    if (this.type === OBJECT_TYPES.HEAL_ITEM) {
      this.worldY = this.baseY + Math.sin(this.hoverPhase) * 10;
    }

    if (this.z < GAME_CONSTANTS.DESPAWN_Z) {
      this.despawned = true;
    }
  }

  render(playerX, cameraY) {
    if (this.despawned || this.collected || !this.sprite.active) {
      this.sprite.setVisible(false);
      if (this.particles) this.particles.clear();
      return;
    }

    const proj = PerspectiveEngine.project(this.laneIndex, this.worldY, this.z, playerX, cameraY);

    if (proj.visible) {
      this.sprite.setVisible(true);
      this.sprite.setPosition(proj.x, proj.y);
      const scale = proj.scale * this.fitScale;
      this.sprite.setScale(scale);
      // Fake spin + wobble for the healing item
      if (this.type === OBJECT_TYPES.HEAL_ITEM) {
        this.sprite.scaleX = scale * (0.7 + 0.3 * Math.abs(Math.cos(this.hoverPhase * 0.7)));
        this.sprite.setAngle(Math.sin(this.hoverPhase * 0.5) * 8);
      }
      // Closer objects appear in front (offset keeps them above road and scenery)
      const depth = 10 + Math.round(GAME_CONSTANTS.Z_MAX - this.z);
      this.sprite.setDepth(depth);

      // Optional comic fade-in near horizon
      if (this.z > 800) {
        this.sprite.setAlpha(Phaser.Math.Clamp((1000 - this.z) / 200, 0, 1));
      } else {
        this.sprite.setAlpha(1);
      }

      if (this.particles) {
        this.renderParticles(proj, depth + 0.5);
      }
    } else {
      this.sprite.setVisible(false);
      if (this.particles) this.particles.clear();
    }
  }

  renderParticles(proj, depth) {
    const { width, height } = this.size;
    const g = this.particles;
    g.clear();
    g.setDepth(depth);
    g.fillStyle(COLORS.NEON_CYAN, 1);

    const count = 14;
    for (let i = 0; i < count; i++) {
      const rise = (this.hoverPhase * 0.18 + i / count) % 1;
      const offsetX = (((i * 37) % count) / (count - 1) - 0.5) * width * 0.8;
      g.setAlpha(this.sprite.alpha);
      g.fillCircle(
        proj.x + offsetX * proj.scale,
        proj.y - rise * height * proj.scale,
        Math.max(1, 4 * proj.scale * (1 - rise * 0.6))
      );
    }
  }

  /**
   * Evaluates collision with the player when the object is within collision threshold.
   * @param {PlayerState} player 
   * @returns {{ collided: boolean, type: string, action: string }}
   */
  checkCollision(player) {
    if (this.despawned || this.collected) {
      return { collided: false };
    }

    // Must be in close Z range to the player's camera
    const isCloseZ = this.z <= GAME_CONSTANTS.COLLISION_Z_THRESHOLD && this.z >= (GAME_CONSTANTS.Z_MIN - 5);
    if (!isCloseZ) {
      return { collided: false };
    }

    // Must be in the same lane
    // Check continuous distance between player's current X and object's lane X
    const objectWorldX = this.laneIndex * GAME_CONSTANTS.LANE_WIDTH;
    const lateralDist = Math.abs(player.playerX - objectWorldX);
    const inSameLane = lateralDist < (GAME_CONSTANTS.LANE_WIDTH * 0.42);

    if (!inSameLane) {
      return { collided: false };
    }

    // Lane match! Now check vertical dodging mechanics per object type
    switch (this.type) {
      case OBJECT_TYPES.BARRIER_JUMP: {
        // Low barrier: Dodged if player jumped high enough (e.g. jumpHeight > 80)
        if (player.isJumping && player.jumpHeight > 75) {
          // Successfully jumped over!
          return { collided: false, action: 'dodged_jump' };
        }
        // Hit!
        this.collected = true;
        return { collided: true, type: this.type, action: 'damage' };
      }

      case OBJECT_TYPES.FOOD_STAND_DUCK: {
        // High awning: Dodged if player is ducking (duckFactor > 0.45)
        if (player.isDucking && player.duckFactor > 0.45) {
          // Successfully ducked under!
          return { collided: false, action: 'dodged_duck' };
        }
        // Hit!
        this.collected = true;
        return { collided: true, type: this.type, action: 'damage' };
      }

      case OBJECT_TYPES.SHORTCUT: {
        // Collectible boost
        this.collected = true;
        this.despawned = true;
        return { collided: true, type: this.type, action: 'shortcut' };
      }

      case OBJECT_TYPES.HEAL_ITEM: {
        // Collectible heal
        this.collected = true;
        this.despawned = true;
        return { collided: true, type: this.type, action: 'heal' };
      }

      default:
        return { collided: false };
    }
  }

  isDespawned() {
    return this.despawned;
  }

  destroy() {
    this.despawned = true;
    if (this.sprite) {
      this.sprite.destroy();
    }
    if (this.particles) {
      this.particles.destroy();
      this.particles = null;
    }
  }
}
