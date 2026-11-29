import Phaser from 'phaser';
import { GAME_CONSTANTS, COLORS, ASSET_KEYS } from '../config/GameConfig.js';
import { PerspectiveEngine } from '../systems/PerspectiveEngine.js';
import { ChaseSystem } from '../systems/ChaseSystem.js';
import { SpawnerSystem } from '../systems/SpawnerSystem.js';
import { AudioManager } from '../systems/AudioManager.js';
import { PlayerState } from '../entities/PlayerState.js';
import { InputManager } from '../input/InputManager.js';

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  init(data) {
    this.initialCameraActive = !!data.cameraActive;
  }

  create() {
    const { WIDTH, HEIGHT } = GAME_CONSTANTS;

    // 1. Instantiate Core Systems & Entities
    this.playerState = new PlayerState();
    this.chaseSystem = new ChaseSystem();
    this.spawnerSystem = new SpawnerSystem(this, this.chaseSystem);
    this.inputManager = new InputManager(this);
    this.audioManager = new AudioManager(this);

    // Road animation offset
    this.roadZOffset = 0;
    this.segmentLength = 60; // World Z units per dashed line segment

    // Activate camera gestures if requested from menu
    if (this.initialCameraActive) {
      this.inputManager.toggleWebcamGesture();
    }

    // 2. Background Layers (Parallax setup)
    this.bgFar = this.add.image(WIDTH / 2, HEIGHT / 2, ASSET_KEYS.IMAGES.BG_FAR).setDepth(1);
    this.bgMid = this.add.image(WIDTH / 2, HEIGHT / 2, ASSET_KEYS.IMAGES.BG_MID).setDepth(2);

    // 3. Pseudo-3D Road Graphics Canvas
    this.roadGraphics = this.add.graphics().setDepth(3);

    // 4. Start Ambient Audio
    this.audioManager.startAmbient();

    // 5. Launch HUD overlay scene in parallel
    this.scene.launch('HUDScene', { chaseSystem: this.chaseSystem });

    // Handle scene shutdown / cleanup
    this.events.on('shutdown', this.cleanup, this);
    this.events.on('destroy', this.cleanup, this);
  }

  update(time, delta) {
    const deltaSeconds = Math.min(delta / 1000, 0.1); // Clamp spike deltas

    // 1. Process Unified Player Actions
    const actions = this.inputManager.getActions();

    if (actions.toggleCamera) {
      this.inputManager.toggleWebcamGesture();
    }

    // 2. Update Player Entity & Movement
    this.playerState.update(deltaSeconds, this.chaseSystem.playerSpeed, actions);

    // 3. Update Chase & Hazard Mechanics
    this.chaseSystem.update(deltaSeconds);

    // 4. Update Spawner & Move World Objects
    this.spawnerSystem.update(deltaSeconds, this.chaseSystem.playerSpeed);

    // 5. Render Pseudo-3D Road & Parallax
    this.renderRoadAndParallax(deltaSeconds);

    // 6. Render & Check Collisions for all Active World Objects
    this.processObjectsAndCollisions();

    // 7. Reactive Audio Feedback
    this.audioManager.update(
      deltaSeconds,
      this.chaseSystem.playerSpeed,
      this.chaseSystem.monsterDistance
    );

    // 8. Game Over Trigger
    if (this.chaseSystem.isCaught()) {
      this.triggerGameOver();
    }
  }

  renderRoadAndParallax(deltaSeconds) {
    const { WIDTH, HEIGHT, HORIZON_Y, LANE_WIDTH, Z_MIN, Z_MAX } = GAME_CONSTANTS;
    const playerX = this.playerState.playerX;
    const cameraY = this.playerState.cameraY;

    // Lateral Parallax on background layers
    const normPlayerX = playerX / LANE_WIDTH;
    this.bgFar.setX((WIDTH / 2) - normPlayerX * 18);
    this.bgMid.setX((WIDTH / 2) - normPlayerX * 42);

    // Vertical camera offset on horizon line
    const horizonOffset = cameraY * 0.15;
    const effectiveHorizonY = HORIZON_Y - horizonOffset;

    // Advance road segment dash offset towards camera
    this.roadZOffset = (this.roadZOffset - this.chaseSystem.playerSpeed * deltaSeconds) % this.segmentLength;
    if (this.roadZOffset < 0) this.roadZOffset += this.segmentLength;

    // Render Road Surface Polygon
    this.roadGraphics.clear();

    // Projected road corners at horizon (Z_MAX) and near camera (Z_MIN)
    const roadHalfWidthLanes = 1.75;
    const leftNear = PerspectiveEngine.project(-roadHalfWidthLanes, GAME_CONSTANTS.BASE_WORLD_Y, Z_MIN, playerX, cameraY);
    const rightNear = PerspectiveEngine.project(roadHalfWidthLanes, GAME_CONSTANTS.BASE_WORLD_Y, Z_MIN, playerX, cameraY);
    const leftFar = PerspectiveEngine.project(-roadHalfWidthLanes, GAME_CONSTANTS.BASE_WORLD_Y, Z_MAX, playerX, cameraY);
    const rightFar = PerspectiveEngine.project(roadHalfWidthLanes, GAME_CONSTANTS.BASE_WORLD_Y, Z_MAX, playerX, cameraY);

    // Main asphalt surface
    this.roadGraphics.fillStyle(COLORS.ASPHALT_BLACK, 1);
    this.roadGraphics.beginPath();
    this.roadGraphics.moveTo(leftFar.x, leftFar.y);
    this.roadGraphics.lineTo(rightFar.x, rightFar.y);
    this.roadGraphics.lineTo(rightNear.x, rightNear.y + 100);
    this.roadGraphics.lineTo(leftNear.x, leftNear.y + 100);
    this.roadGraphics.closePath();
    this.roadGraphics.fill();

    // Road outer curbs / sidewalks (Metallic Gray + Ink outline)
    const curbWidthLanes = 0.22;
    const curbLeftFar = PerspectiveEngine.project(-roadHalfWidthLanes - curbWidthLanes, GAME_CONSTANTS.BASE_WORLD_Y, Z_MAX, playerX, cameraY);
    const curbLeftNear = PerspectiveEngine.project(-roadHalfWidthLanes - curbWidthLanes, GAME_CONSTANTS.BASE_WORLD_Y, Z_MIN, playerX, cameraY);
    const curbRightFar = PerspectiveEngine.project(roadHalfWidthLanes + curbWidthLanes, GAME_CONSTANTS.BASE_WORLD_Y, Z_MAX, playerX, cameraY);
    const curbRightNear = PerspectiveEngine.project(roadHalfWidthLanes + curbWidthLanes, GAME_CONSTANTS.BASE_WORLD_Y, Z_MIN, playerX, cameraY);

    // Left curb
    this.roadGraphics.fillStyle(COLORS.CONCRETE_GRAY, 1);
    this.roadGraphics.beginPath();
    this.roadGraphics.moveTo(curbLeftFar.x, curbLeftFar.y);
    this.roadGraphics.lineTo(leftFar.x, leftFar.y);
    this.roadGraphics.lineTo(leftNear.x, leftNear.y + 100);
    this.roadGraphics.lineTo(curbLeftNear.x, curbLeftNear.y + 100);
    this.roadGraphics.closePath();
    this.roadGraphics.fill();

    // Right curb
    this.roadGraphics.beginPath();
    this.roadGraphics.moveTo(rightFar.x, rightFar.y);
    this.roadGraphics.lineTo(curbRightFar.x, curbRightFar.y);
    this.roadGraphics.lineTo(curbRightNear.x, curbRightNear.y + 100);
    this.roadGraphics.lineTo(rightNear.x, rightNear.y + 100);
    this.roadGraphics.closePath();
    this.roadGraphics.fill();

    // Road border solid lines (White/Metallic Gray)
    this.roadGraphics.lineStyle(4, COLORS.METALLIC_GRAY, 0.9);
    this.roadGraphics.lineBetween(leftFar.x, leftFar.y, leftNear.x, leftNear.y + 100);
    this.roadGraphics.lineBetween(rightFar.x, rightFar.y, rightNear.x, rightNear.y + 100);

    // Comic black outer outlines
    this.roadGraphics.lineStyle(2, COLORS.ASPHALT_BLACK, 1);
    this.roadGraphics.lineBetween(curbLeftFar.x, curbLeftFar.y, curbLeftNear.x, curbLeftNear.y + 100);
    this.roadGraphics.lineBetween(curbRightFar.x, curbRightFar.y, curbRightNear.x, curbRightNear.y + 100);

    // Lane Dividers (Between Lane -1 and 0, and between 0 and 1)
    const dividerLanes = [-0.5, 0.5];

    dividerLanes.forEach(laneDiv => {
      // Draw pseudo-3D dashed lines
      for (let z = Z_MAX; z >= Z_MIN; z -= this.segmentLength) {
        const segZ = z + this.roadZOffset;
        if (segZ > Z_MAX || segZ < Z_MIN) continue;

        const nextZ = Math.max(Z_MIN, segZ - (this.segmentLength * 0.45));
        const p1 = PerspectiveEngine.project(laneDiv, GAME_CONSTANTS.BASE_WORLD_Y, segZ, playerX, cameraY);
        const p2 = PerspectiveEngine.project(laneDiv, GAME_CONSTANTS.BASE_WORLD_Y, nextZ, playerX, cameraY);

        const strokeW = Math.max(1, 6 * p2.scale);
        this.roadGraphics.lineStyle(strokeW, COLORS.METALLIC_GRAY, 0.85);
        this.roadGraphics.lineBetween(p1.x, p1.y, p2.x, p2.y);
      }
    });
  }

  processObjectsAndCollisions() {
    const activeObjects = this.spawnerSystem.getActiveObjects();
    const playerX = this.playerState.playerX;
    const cameraY = this.playerState.cameraY;

    for (const obj of activeObjects) {
      // Render projected sprite
      obj.render(playerX, cameraY);

      // Check collision
      const hitResult = obj.checkCollision(this.playerState);
      if (hitResult.collided) {
        this.handleCollision(hitResult);
      }
    }
  }

  handleCollision(hitResult) {
    switch (hitResult.action) {
      case 'damage': {
        if (!this.playerState.isInvulnerable()) {
          this.playerState.setInvulnerable(1.2);
          this.chaseSystem.takeDamage(GAME_CONSTANTS.OBSTACLE_DAMAGE);
          this.audioManager.playHit();
          this.cameras.main.shake(320, 0.022);
          this.cameras.main.flash(220, 230, 57, 70); // #E63946 Alarm Red flash
        }
        break;
      }
      case 'shortcut': {
        this.chaseSystem.activateShortcut(2.5);
        this.audioManager.playShortcut();
        this.cameras.main.flash(250, 46, 196, 182); // #2EC4B6 Neon Cyan flash
        break;
      }
      case 'heal': {
        this.chaseSystem.heal(GAME_CONSTANTS.HEAL_AMOUNT);
        this.audioManager.playHeal();
        this.cameras.main.flash(200, 82, 183, 136); // #52B788 Energy Green flash
        break;
      }
    }
  }

  triggerGameOver() {
    this.scene.stop('HUDScene');
    this.audioManager.stopAmbient();

    this.scene.start('GameOverScene', {
      distance: this.chaseSystem.totalDistanceMeters,
      time: this.chaseSystem.elapsedTime,
      reason: this.chaseSystem.health <= 0 ? 'energy_depleted' : 'monster_caught'
    });
  }

  cleanup() {
    if (this.audioManager) {
      this.audioManager.destroy();
    }
    if (this.inputManager) {
      this.inputManager.destroy();
    }
    if (this.spawnerSystem) {
      this.spawnerSystem.clearAll();
    }
  }
}
