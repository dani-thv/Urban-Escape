import { ECONOMY, MONSTER_CONFIG as MONSTER } from '../config/GameplayBalance.js';

const clampLead = lead => Math.min(MONSTER.maxLead, Math.max(0, lead));

export class ChaseSystem {
  constructor(pursuit = true) {
    this.pursuit = pursuit;
    this.reset();
  }

  reset() {
    this.elapsedTime = 0;
    this.totalDistanceMeters = 0;
    this.maxHealth = ECONOMY.health.max;
    this.health = this.maxHealth;
    this.damageMultiplier = 1;
    this.healingMultiplier = 1;
    this.adaptive = 0;
    this.lastDamage = 0;
    this.monsterDistance = this.pursuit ? MONSTER.startLead : MONSTER.maxLead;
    this.lastMistake = -Infinity;
    this.nextShortcut = 0;
    this.shortcutTimer = 0;
    this.fissureTime = 0;
    this.fissureExposure = 0;
    this.tentacleCaught = false;
    this.playerSpeed = MONSTER.baseSpeed;
    this.monsterSpeed = MONSTER.baseSpeed * MONSTER.farPace;
    this.baseSpeed = MONSTER.baseSpeed;
  }

  baseSpeedAt(meters) {
    const progress = meters / (MONSTER.baseSpeed * MONSTER.metersPerUnit);
    return Math.min(MONSTER.maxBaseSpeed, MONSTER.baseSpeed + MONSTER.acceleration * progress);
  }

  update(deltaSeconds, movementMultiplier = 1, playSeconds = deltaSeconds, protectedFromFissures = false,
    maxTravel = Infinity) {
    this.elapsedTime += playSeconds;
    this.baseSpeed = this.baseSpeedAt(this.totalDistanceMeters);

    const shortcutMultiplier = this.shortcutTimer > 0 ? MONSTER.shortcut.multiplier : 1;
    const drag = this.fissureTime <= 0 ? 1 :
      protectedFromFissures ? MONSTER.fissure.protectedDrag : MONSTER.fissure.drag;
    const healthRatio = this.getHealthRatio();
    const sustainableSpeed = this.baseSpeed *
      (MONSTER.injuredSpeedFloor + (1 - MONSTER.injuredSpeedFloor) * healthRatio);
    this.playerSpeed = sustainableSpeed * shortcutMultiplier * drag * movementMultiplier;
    const advance = Math.min(deltaSeconds, maxTravel / this.playerSpeed);
    this.shortcutTimer = Math.max(0, this.shortcutTimer - deltaSeconds);
    this.totalDistanceMeters += this.playerSpeed * advance * MONSTER.metersPerUnit;
    if (!this.pursuit) return advance;
    const leadRatio = this.monsterDistance / MONSTER.maxLead;
    const scale = MONSTER.scaling;
    const aging = Math.min(1, this.elapsedTime / scale.secondsToCap);
    const clean = Math.max(0, Math.min(1, (this.elapsedTime - this.lastDamage - scale.minCleanSeconds) /
      (scale.fullCleanSeconds - scale.minCleanSeconds)));
    const pace = MONSTER.nearPace + (MONSTER.farPace - MONSTER.nearPace) * leadRatio;
    const pressure = Math.min(scale.paceCap, pace + aging * scale.paceStep + this.adaptive * scale.powerPace +
      clean * scale.cleanPace - (1 - healthRatio) * (1 - clean) * scale.hurtRelief);
    this.monsterSpeed = Math.min(this.baseSpeed * scale.paceCap, sustainableSpeed * pressure +
      this.baseSpeed * (MONSTER.injuryPressure + aging * scale.injuryStep + this.adaptive * scale.powerInjury) *
      (1 - healthRatio) * leadRatio);

    const safe = this.elapsedTime - this.lastMistake > MONSTER.mistakeWindow && this.fissureTime === 0;
    const recovery = safe ? MONSTER.recoveryRate * (1 - leadRatio) *
      (1 - aging * scale.recoveryStep - this.adaptive * scale.powerRecovery) : 0;
    const change = (this.playerSpeed - this.monsterSpeed) * MONSTER.metersPerUnit * MONSTER.chaseTempo + recovery;
    const protectedLead = this.fissureTime > 0 && protectedFromFissures && this.monsterDistance > 0
      ? MONSTER.fissure.protectedLeadFloor : 0;
    this.monsterDistance = Math.max(protectedLead, clampLead(this.monsterDistance + change * advance));
    return advance;
  }

  updateFissure(touching, delta, parrying = false, protectedFromFissures = false) {
    if (!touching) {
      this.fissureTime = 0;
      this.fissureExposure = 0;
      return;
    }
    this.fissureTime += delta;
    if (!parrying && !protectedFromFissures) this.fissureExposure += delta;
    if (!parrying && this.health > 0) {
      const minimum = protectedFromFissures ? Math.min(1, this.health) : 0;
      this.lastDamage = this.elapsedTime;
      this.health = Math.max(minimum, this.health - MONSTER.fissure.damage * delta * this.damageMultiplier);
    }
    this.tentacleCaught = this.health <= 0 || this.fissureExposure >= MONSTER.fissure.grabTime;
  }

  takeDamage(amount = ECONOMY.health.obstacle, distancePenalty = MONSTER.hitPenalty, resistance = 1) {
    if (amount <= 0) return;
    this.lastDamage = this.elapsedTime;
    const multiplier = Math.max(ECONOMY.health.minDamageMultiplier, this.damageMultiplier * resistance);
    this.health = Math.max(0, this.health - amount * multiplier);
    if (!distancePenalty || !this.pursuit) return;
    const chained = this.elapsedTime - this.lastMistake <= MONSTER.mistakeWindow;
    this.lastMistake = this.elapsedTime;
    this.monsterDistance = chained ? 0 : Math.min(this.monsterDistance,
      Math.max(MONSTER.firstHitLeadFloor, this.monsterDistance - distancePenalty));
  }

  heal(amount = ECONOMY.health.drink) {
    this.health = Math.min(this.maxHealth, this.health + amount * this.healingMultiplier);
  }

  activateShortcut() {
    if (this.elapsedTime < this.nextShortcut) return;
    this.nextShortcut = this.elapsedTime + MONSTER.shortcut.cooldown;
    this.shortcutTimer = MONSTER.shortcut.duration;
    this.increaseLead(MONSTER.shortcut.lead);
  }

  increaseLead(amount) {
    this.monsterDistance = clampLead(this.monsterDistance + amount);
  }

  isCaught() {
    return this.tentacleCaught || this.health <= 0 || (this.pursuit && this.monsterDistance <= 0);
  }

  getHealthRatio() {
    return this.health / this.maxHealth;
  }

  getMonsterDangerRatio() {
    // 0 = Far away, 1 = Caught
    return 1 - (this.monsterDistance / MONSTER.maxLead);
  }
}
