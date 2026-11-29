import Phaser from 'phaser';
import { GAME_CONSTANTS, ASSET_KEYS, COLORS } from '../config/GameConfig.js';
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

    // Initial scale and adjustments
    if (this.type === OBJECT_TYPES.FOOD_STAND_DUCK) {
      // Stand awning is positioned slightly higher to leave duck clearance below
      this.worldY = GAME_CONSTANTS.BASE_WORLD_Y + 15;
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

    // Hover animation for collectibles
    if (this.type === OBJECT_TYPES.HEAL_ITEM || this.type === OBJECT_TYPES.SHORTCUT) {
      this.hoverPhase += deltaSeconds * 4;
      this.worldY = GAME_CONSTANTS.BASE_WORLD_Y + Math.sin(this.hoverPhase) * 12;
    }

    if (this.z < GAME_CONSTANTS.DESPAWN_Z) {
      this.despawned = true;
    }
  }

  render(playerX, cameraY) {
    if (this.despawned || this.collected || !this.sprite.active) {
      this.sprite.setVisible(false);
      return;
    }

    const proj = PerspectiveEngine.project(this.laneIndex, this.worldY, this.z, playerX, cameraY);

    if (proj.visible) {
      this.sprite.setVisible(true);
      this.sprite.setPosition(proj.x, proj.y);
      this.sprite.setScale(proj.scale);
      // Closer objects appear in front
      this.sprite.setDepth(Math.round(GAME_CONSTANTS.Z_MAX - this.z));

      // Optional comic fade-in near horizon
      if (this.z > 800) {
        this.sprite.setAlpha(Phaser.Math.Clamp((1000 - this.z) / 200, 0, 1));
      } else {
        this.sprite.setAlpha(1);
      }
    } else {
      this.sprite.setVisible(false);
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
  }
}
