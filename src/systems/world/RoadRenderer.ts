import type Phaser from 'phaser';
import { GAME_CONSTANTS } from '@config/GameConfig';
import { PerspectiveEngine } from './PerspectiveEngine';

const ROAD_HALF_WIDTH = 1.75; // In lanes
const SIDEWALK_EDGE = GAME_CONSTANTS.SIDEWALK_EDGE_LANE;
const DIVIDERS = [-0.5, 0.5];

// Scratch projection results for the road (no per-frame allocations)
const projections = Array.from({ length: 8 }, () => ({ x: 0, y: 0, scale: 0, visible: false }));

export class RoadRenderer {
  private roadZOffset = 0;
  private readonly segmentLength = 60; // World Z units per dashed line segment

  constructor(private readonly graphics: Phaser.GameObjects.Graphics) {}

  render(playerX: number, cameraY: number, playerSpeed: number, deltaSeconds: number): void {
    const { Z_MIN, BASE_WORLD_Y, STREET_DEPTH } = GAME_CONSTANTS;
    this.roadZOffset = (this.roadZOffset - playerSpeed * deltaSeconds) % this.segmentLength;
    if (this.roadZOffset < 0) this.roadZOffset += this.segmentLength;

    const g = this.graphics;
    g.clear();

    // Both road edges and lane markings share the same depth.
    const project = PerspectiveEngine.project;
    const leftNear = project(-ROAD_HALF_WIDTH, BASE_WORLD_Y, Z_MIN, playerX, cameraY, projections[0]);
    const rightNear = project(ROAD_HALF_WIDTH, BASE_WORLD_Y, Z_MIN, playerX, cameraY, projections[1]);
    const leftFar = project(-ROAD_HALF_WIDTH, BASE_WORLD_Y, STREET_DEPTH, playerX, cameraY, projections[2]);
    const rightFar = project(ROAD_HALF_WIDTH, BASE_WORLD_Y, STREET_DEPTH, playerX, cameraY, projections[3]);
    const curbLeftFar = project(-SIDEWALK_EDGE, BASE_WORLD_Y, STREET_DEPTH, playerX, cameraY, projections[4]);
    const curbLeftNear = project(-SIDEWALK_EDGE, BASE_WORLD_Y, Z_MIN, playerX, cameraY, projections[5]);
    const curbRightFar = project(SIDEWALK_EDGE, BASE_WORLD_Y, STREET_DEPTH, playerX, cameraY, projections[6]);
    const curbRightNear = project(SIDEWALK_EDGE, BASE_WORLD_Y, Z_MIN, playerX, cameraY, projections[7]);

    // Main asphalt surface
    g.fillStyle(0x141512, 1);
    g.beginPath();
    g.moveTo(leftFar.x, leftFar.y);
    g.lineTo(rightFar.x, rightFar.y);
    g.lineTo(rightNear.x, rightNear.y);
    g.lineTo(leftNear.x, leftNear.y);
    g.closePath();
    g.fillPath();

    // Road outer curbs / sidewalks
    g.fillStyle(0x333029, 1);
    g.beginPath();
    g.moveTo(curbLeftFar.x, curbLeftFar.y);
    g.lineTo(leftFar.x, leftFar.y);
    g.lineTo(leftNear.x, leftNear.y);
    g.lineTo(curbLeftNear.x, curbLeftNear.y);
    g.closePath();
    g.moveTo(rightFar.x, rightFar.y);
    g.lineTo(curbRightFar.x, curbRightFar.y);
    g.lineTo(curbRightNear.x, curbRightNear.y);
    g.lineTo(rightNear.x, rightNear.y);
    g.closePath();
    g.fillPath();

    // Road border solid lines
    g.lineStyle(4, 0x8e8677, 0.9);
    g.lineBetween(leftFar.x, leftFar.y, leftNear.x, leftNear.y);
    g.lineBetween(rightFar.x, rightFar.y, rightNear.x, rightNear.y);

    // Fade the dashes as they shrink into the distance, keeping the same spacing.
    const p1 = projections[0];
    const p2 = projections[1];
    let currentWidth = -1;
    let currentAlpha = -1;
    for (let z = STREET_DEPTH + this.roadZOffset; z > Z_MIN; z -= this.segmentLength) {
      const segZ = Math.min(STREET_DEPTH, z);
      const nextZ = Math.max(Z_MIN, z - this.segmentLength * 0.45);
      if (nextZ >= segZ) continue;
      const visibility = 1 - (segZ - Z_MIN) / (STREET_DEPTH - Z_MIN);
      const alpha = Math.round(0.85 * Math.min(1, visibility * 1.45) * 32) / 32;
      if (alpha === 0) continue;

      for (const laneDiv of DIVIDERS) {
        project(laneDiv, BASE_WORLD_Y, segZ, playerX, cameraY, p1);
        project(laneDiv, BASE_WORLD_Y, nextZ, playerX, cameraY, p2);

        const strokeW = Math.max(1, Math.round(6 * p2.scale * 2) / 2);
        if (strokeW !== currentWidth || alpha !== currentAlpha) {
          g.lineStyle(strokeW, 0x8e8677, alpha);
          currentWidth = strokeW;
          currentAlpha = alpha;
        }
        g.lineBetween(p1.x, p1.y, p2.x, p2.y);
      }
    }
  }
}
