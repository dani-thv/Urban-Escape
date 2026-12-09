import Phaser from 'phaser';
import { GAME_CONSTANTS } from '../config/GameConfig';
import { MOVEMENT_CONFIG } from '../config/GameplayBalance';

const { crouch, jump } = MOVEMENT_CONFIG;

interface MovementActions {
  moveLeft?: boolean;
  moveRight?: boolean;
  targetLane?: number | null;
  jump?: boolean;
  duck?: boolean;
}

export class PlayerState {
  declare lane: number;
  declare playerX: number;
  declare targetPlayerX: number;
  declare cameraY: number;
  declare jumpHeight: number;
  declare jumpVelocity: number;
  declare duckFactor: number;
  declare crouchTime: number;
  declare groundedTime: number;
  declare jumpDrag: number;
  declare bobPhase: number;
  declare bobOffsetY: number;
  declare invulnerableTimer: number;
  declare isJumping: boolean;
  declare isDucking: boolean | undefined;

  constructor() {
    this.reset();
  }

  reset() {
    this.lane = GAME_CONSTANTS.LANE_CENTER; // -1, 0, 1
    this.playerX = 0;                       // Continuous world X position
    this.targetPlayerX = 0;

    // Vertical / Camera state
    this.cameraY = 0;                       // Final camera Y offset used in PerspectiveEngine
    this.jumpHeight = 0;                    // World units above ground
    this.jumpVelocity = 0;
    this.isJumping = false;
    this.isDucking = false;
    this.duckFactor = 0;                    // Smooth transition [0, 1] for ducking
    this.crouchTime = 0;
    this.groundedTime = Infinity;
    this.jumpDrag = 0;

    // Bobbing effect for first-person realism
    this.bobPhase = 0;
    this.bobOffsetY = 0;

    // Damage recovery
    this.invulnerableTimer = 0;
  }

  changeLane(direction: number) {
    // direction: -1 (left), +1 (right)
    const newLane = Phaser.Math.Clamp(this.lane + direction, GAME_CONSTANTS.LANE_LEFT, GAME_CONSTANTS.LANE_RIGHT);
    if (newLane !== this.lane) {
      this.lane = newLane;
      this.targetPlayerX = this.lane * GAME_CONSTANTS.LANE_WIDTH;
      return true;
    }
    return false;
  }

  setLane(lane: number) {
    this.lane = Phaser.Math.Clamp(lane, GAME_CONSTANTS.LANE_LEFT, GAME_CONSTANTS.LANE_RIGHT);
    this.targetPlayerX = this.lane * GAME_CONSTANTS.LANE_WIDTH;
  }

  get movementMultiplier() {
    const fatigue = this.crouchTime / crouch.buildupSeconds;
    const crouchDrag = this.isDucking ? Phaser.Math.Linear(crouch.initialDrag, crouch.maxDrag, fatigue) : 0;
    const jumpDrag = this.isJumping || this.groundedTime < jump.landingDragSeconds ? this.jumpDrag : 0;
    return 1 - Math.max(crouchDrag, jumpDrag);
  }

  jump() {
    if (!this.isJumping && !this.isDucking) {
      this.jumpDrag = this.groundedTime < jump.chainWindow
        ? Math.min(jump.maxDrag, this.jumpDrag + jump.dragPerRepeat)
        : 0;
      this.isJumping = true;
      this.jumpVelocity = GAME_CONSTANTS.JUMP_VELOCITY;
      return true;
    }
    return false;
  }

  setDucking(ducking: boolean | undefined) {
    if (this.isJumping) {
      this.isDucking = false;
      return;
    }
    this.isDucking = ducking;
  }

  update(deltaSeconds: number, playerSpeed: number, actions: MovementActions) {
    // 1. Process Actions
    if (!this.isJumping) this.groundedTime += deltaSeconds;
    if (actions.moveLeft) {
      this.changeLane(-1);
    } else if (actions.moveRight) {
      this.changeLane(1);
    } else if (actions.targetLane !== null && actions.targetLane !== undefined) {
      this.setLane(actions.targetLane);
    }

    if (actions.jump) {
      this.jump();
    }

    this.setDucking(actions.duck);
    const crouchDelta = this.isDucking ? deltaSeconds : -deltaSeconds;
    this.crouchTime = Phaser.Math.Clamp(this.crouchTime + crouchDelta, 0, crouch.buildupSeconds);

    // 2. Lateral Smooth Interpolation (Quick snappy lane change)
    this.playerX = Phaser.Math.Linear(this.playerX, this.targetPlayerX, 1 - Math.pow(GAME_CONSTANTS.LANE_SMOOTHING, deltaSeconds));

    // 3. Jump Physics Simulation
    if (this.isJumping) {
      this.jumpHeight += this.jumpVelocity * deltaSeconds;
      this.jumpVelocity -= GAME_CONSTANTS.GRAVITY * deltaSeconds;

      if (this.jumpHeight <= 0) {
        this.jumpHeight = 0;
        this.jumpVelocity = 0;
        this.isJumping = false;
        this.groundedTime = 0;
      }
    }

    // 4. Ducking Smooth Transition (45% drop)
    const targetDuck = this.isDucking ? 1 : 0;
    this.duckFactor = Phaser.Math.Linear(this.duckFactor, targetDuck, 1 - Math.pow(GAME_CONSTANTS.DUCK_SMOOTHING, deltaSeconds));
    const duckOffset = - (GAME_CONSTANTS.BASE_WORLD_Y * GAME_CONSTANTS.DUCK_CAMERA_REDUCTION * this.duckFactor);

    // 5. Head Bobbing (Reacts to running speed, muted while jumping)
    if (!this.isJumping) {
      const bobFreq = (playerSpeed / GAME_CONSTANTS.BASE_SPEED) * 12; // rad/s
      this.bobPhase += bobFreq * deltaSeconds;
      this.bobOffsetY = Math.sin(this.bobPhase) * 6.0;
    } else {
      this.bobOffsetY = 0;
    }

    // 6. Total Camera Y displacement (Jumping moves camera UP, ducking drops camera DOWN)
    // In PerspectiveEngine screen-space, worldY grows downward (ground = +BASE_WORLD_Y),
    // so raising the camera requires a NEGATIVE cameraY and lowering it a POSITIVE one.
    this.cameraY = -this.jumpHeight - duckOffset + this.bobOffsetY;

    // 7. Invulnerability timer
    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - deltaSeconds);
    }
  }

  setInvulnerable(seconds = 1.0) {
    this.invulnerableTimer = seconds;
  }

  isInvulnerable() {
    return this.invulnerableTimer > 0;
  }
}
