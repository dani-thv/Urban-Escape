import { GAME_CONSTANTS } from '../config/GameConfig.js';

export class PerspectiveEngine {
  /**
   * Projects 3D world coordinates (laneIndex, worldY, z) to 2D screen coordinates (x, y, scale).
   * 
   * @param {number} laneIndex - Discrete lane position (-1 = Left, 0 = Center, 1 = Right) or continuous world X
   * @param {number} worldY - Vertical height above ground (positive is higher)
   * @param {number} z - Depth from horizon (Z_MAX = 1000) to camera (Z_MIN = 20)
   * @param {number} playerX - Lateral offset of the player's camera / position
   * @param {number} cameraY - Current vertical offset of the camera (jump or duck)
   * @returns {{ x: number, y: number, scale: number, visible: boolean }}
   */
  static project(laneIndex, worldY, z, playerX = 0, cameraY = 0) {
    const clampedZ = Math.max(GAME_CONSTANTS.Z_MIN, z);
    const scale = GAME_CONSTANTS.FOCAL_LENGTH / clampedZ;
    const worldX = laneIndex * GAME_CONSTANTS.LANE_WIDTH;

    const screenX = (GAME_CONSTANTS.WIDTH / 2) + (worldX - playerX) * scale;
    // Note: higher worldY means higher in the air, so screenY decreases (- worldY)
    const screenY = GAME_CONSTANTS.HORIZON_Y + (worldY - cameraY) * scale;

    const visible = z >= GAME_CONSTANTS.Z_MIN && z <= GAME_CONSTANTS.Z_MAX;

    return {
      x: screenX,
      y: screenY,
      scale,
      visible
    };
  }

  /**
   * Projects a point on the road surface at depth z.
   */
  static projectGroundPoint(laneOffset, z, playerX = 0, cameraY = 0) {
    const clampedZ = Math.max(GAME_CONSTANTS.Z_MIN, z);
    const scale = GAME_CONSTANTS.FOCAL_LENGTH / clampedZ;
    const worldX = laneOffset * GAME_CONSTANTS.LANE_WIDTH;

    const screenX = (GAME_CONSTANTS.WIDTH / 2) + (worldX - playerX) * scale;
    const screenY = GAME_CONSTANTS.HORIZON_Y + (GAME_CONSTANTS.BASE_WORLD_Y - cameraY) * scale;

    return { x: screenX, y: screenY, scale };
  }
}
