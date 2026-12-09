import { GAME_CONSTANTS, VIEW } from '@config/GameConfig';

export interface Projection {
  x: number;
  y: number;
  scale: number;
  visible: boolean;
}

// Reused result object for hot paths that only read the values immediately
const SCRATCH = { x: 0, y: 0, scale: 0, visible: false };

export class PerspectiveEngine {
  /**
   * Projects 3D world coordinates (laneIndex, worldY, z) to 2D screen coordinates (x, y, scale).
   * Uses the live viewport (VIEW) so the scene fills any window size.
   *
   * @param {number} laneIndex - Discrete lane position (-1 = Left, 0 = Center, 1 = Right) or continuous world X
   * @param {number} worldY - Vertical world position (in this projection larger = lower on screen)
   * @param {number} z - Depth from horizon (Z_MAX = 1000) to camera (Z_MIN = 20)
   * @param {number} playerX - Lateral offset of the player's camera / position
   * @param {number} cameraY - Current vertical offset of the camera (jump or duck)
   * @param {object} [out] - Optional object to write into (avoids allocations)
   * @returns {{ x: number, y: number, scale: number, visible: boolean }}
   */
  static project(laneIndex: number, worldY: number, z: number, playerX = 0, cameraY = 0,
    out: Partial<Projection> | null = null): Projection {
    const clampedZ = Math.max(GAME_CONSTANTS.Z_MIN, z);
    const scale = (GAME_CONSTANTS.FOCAL_LENGTH * VIEW.zoom) / clampedZ;
    const worldX = laneIndex * GAME_CONSTANTS.LANE_WIDTH;

    const result = out || {};
    result.x = VIEW.cx + (worldX - playerX) * scale;
    result.y = VIEW.horizonY + (worldY - cameraY) * scale;
    result.scale = scale;
    result.visible = z >= GAME_CONSTANTS.Z_MIN && z <= GAME_CONSTANTS.Z_MAX;
    return result as Projection;
  }

  /** Same as project() but writes into a shared scratch object. Read values before calling again. */
  static projectTemp(laneIndex: number, worldY: number, z: number, playerX = 0, cameraY = 0) {
    return PerspectiveEngine.project(laneIndex, worldY, z, playerX, cameraY, SCRATCH);
  }

  /**
   * Projects a point on the road surface at depth z.
   */
  static projectGroundPoint(laneOffset: number, z: number, playerX = 0, cameraY = 0) {
    return PerspectiveEngine.project(laneOffset, GAME_CONSTANTS.BASE_WORLD_Y, z, playerX, cameraY);
  }
}
