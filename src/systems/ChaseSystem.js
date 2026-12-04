import Phaser from 'phaser';
import { GAME_CONSTANTS } from '../config/GameConfig.js';

export class ChaseSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.elapsedTime = 0;
    this.totalDistanceMeters = 0;
    this.health = GAME_CONSTANTS.PLAYER_MAX_HEALTH;
    this.damageMultiplier = 1;
    this.monsterDistance = GAME_CONSTANTS.MAX_MONSTER_DISTANCE;
    this.shortcutTimer = 0;
    this.fissureTime = 0;
    this.fissureExposure = 0;
    this.tentacleCaught = false;
    this.playerSpeed = GAME_CONSTANTS.BASE_SPEED;
    this.monsterSpeed = GAME_CONSTANTS.BASE_SPEED * 0.93;
    this.baseSpeed = GAME_CONSTANTS.BASE_SPEED;
  }

  update(deltaSeconds, movementMultiplier = 1, playSeconds = deltaSeconds, protectedFromFissures = false) {
    this.elapsedTime += playSeconds;

    if (this.shortcutTimer > 0) {
      this.shortcutTimer = Math.max(0, this.shortcutTimer - deltaSeconds);
    }

    // 1. Progressive acceleration
    this.baseSpeed = Math.min(
      GAME_CONSTANTS.MAX_SPEED,
      GAME_CONSTANTS.BASE_SPEED + GAME_CONSTANTS.ACCELERATION * this.elapsedTime
    );

    const healthRatio = this.health / GAME_CONSTANTS.PLAYER_MAX_HEALTH;
    const shortcutMultiplier = this.shortcutTimer > 0 ? 1.30 : 1.0;

    // 2. Player effective speed
    const drag = this.fissureTime > 0 ? (protectedFromFissures ? 0.76 : GAME_CONSTANTS.FISSURE_SPEED_MULTIPLIER) : 1;
    this.playerSpeed = this.baseSpeed * (0.55 + 0.45 * healthRatio) * shortcutMultiplier * drag * movementMultiplier;

    // 3. Monster speed
    this.monsterSpeed = this.baseSpeed * (1.18 - 0.25 * healthRatio);

    // 4. Distance gap delta
    const relativeDelta = (this.playerSpeed - this.monsterSpeed) * 0.05 * deltaSeconds;
    this.monsterDistance = Phaser.Math.Clamp(
      this.monsterDistance + relativeDelta,
      0,
      GAME_CONSTANTS.MAX_MONSTER_DISTANCE
    );

    // Distance accumulated in meters for score tracking
    this.totalDistanceMeters += (this.playerSpeed * deltaSeconds * 0.05);
  }

  updateFissure(touching, delta, parrying = false, protectedFromFissures = false) {
    if (!touching) {
      this.fissureTime = 0;
      this.fissureExposure = 0;
      return;
    }
    this.fissureTime += delta;
    this.fissureExposure = (parrying || protectedFromFissures) ? 0 : this.fissureExposure + delta;
    if (!parrying && this.health > 0) {
      const minimum = protectedFromFissures ? Math.min(1, this.health) : 0;
      this.health = Math.max(minimum, this.health - GAME_CONSTANTS.FISSURE_DAMAGE_PER_SECOND * delta * this.damageMultiplier);
    }
    this.tentacleCaught = this.health <= 0 || this.fissureExposure >= GAME_CONSTANTS.FISSURE_GRAB_TIME;
  }

  takeDamage(amount = GAME_CONSTANTS.OBSTACLE_DAMAGE, distancePenalty = 15) {
    this.health = Math.max(0, this.health - amount * this.damageMultiplier);
    this.monsterDistance = Math.max(0, this.monsterDistance - distancePenalty);
  }

  heal(amount = GAME_CONSTANTS.HEAL_AMOUNT) {
    this.health = Math.min(GAME_CONSTANTS.PLAYER_MAX_HEALTH, this.health + amount);
  }

  activateShortcut(duration = 2.5) {
    this.shortcutTimer = duration;
    this.increaseLead(20);
  }

  increaseLead(amount) {
    this.monsterDistance = Math.min(GAME_CONSTANTS.MAX_MONSTER_DISTANCE, this.monsterDistance + amount);
  }

  isCaught() {
    return this.tentacleCaught || this.health <= 0 || this.monsterDistance <= 0;
  }

  getHealthRatio() {
    return this.health / GAME_CONSTANTS.PLAYER_MAX_HEALTH;
  }

  getMonsterDangerRatio() {
    // 0 = Far away, 1 = Caught
    return 1 - (this.monsterDistance / GAME_CONSTANTS.MAX_MONSTER_DISTANCE);
  }
}
