import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS, VIEW } from '@config/GameConfig';
import { PerspectiveEngine } from '@systems/world/PerspectiveEngine';

describe('PerspectiveEngine', () => {
  it('projects the three lanes symmetrically around the viewport center', () => {
    const depth = 400;
    const scale = GAME_CONSTANTS.FOCAL_LENGTH * VIEW.zoom / depth;

    expect(PerspectiveEngine.project(-1, 0, depth).x)
      .toBeCloseTo(VIEW.cx - GAME_CONSTANTS.LANE_WIDTH * scale);
    expect(PerspectiveEngine.project(0, 0, depth).x).toBe(VIEW.cx);
    expect(PerspectiveEngine.project(1, 0, depth).x)
      .toBeCloseTo(VIEW.cx + GAME_CONSTANTS.LANE_WIDTH * scale);
  });

  it('projects points at camera height onto the horizon', () => {
    expect(PerspectiveEngine.project(0, 30, GAME_CONSTANTS.Z_MAX, 0, 30).y)
      .toBe(VIEW.horizonY);
    const near = PerspectiveEngine.projectGroundPoint(0, GAME_CONSTANTS.Z_MIN);
    const far = PerspectiveEngine.projectGroundPoint(0, GAME_CONSTANTS.Z_MAX);
    expect(near.y).toBeGreaterThan(far.y);
    expect(far.y).toBeGreaterThan(VIEW.horizonY);
  });

  it('scales inversely with depth and clamps points behind the near plane', () => {
    const first = PerspectiveEngine.project(0, 0, GAME_CONSTANTS.Z_MIN);
    const farther = PerspectiveEngine.project(0, 0, 2 * GAME_CONSTANTS.Z_MIN);
    const clipped = PerspectiveEngine.project(0, 0, GAME_CONSTANTS.Z_MIN - 1);

    expect(farther.scale).toBeCloseTo(first.scale / 2);
    expect(first.visible).toBe(true);
    expect(clipped.scale).toBe(first.scale);
    expect(clipped.visible).toBe(false);
    expect(PerspectiveEngine.project(0, 0, GAME_CONSTANTS.Z_MAX + 1).visible).toBe(false);
  });
});
