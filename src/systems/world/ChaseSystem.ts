import { ECONOMY, MONSTER_CONFIG as MONSTER } from '@config/GameplayBalance';
import { NIGHTMARE_TUNING } from '@config/NightmareConfig';

const clampLead = (lead: number) => Math.min(MONSTER.maxLead, Math.max(0, lead));

export class ChaseSystem {
  declare pursuit: boolean;
  declare nightmare: boolean;
  declare tentacleCaught: boolean;
  declare elapsedTime: number;
  declare totalDistanceMeters: number;
  declare maxHealth: number;
  declare health: number;
  declare damageMultiplier: number;
  declare healingMultiplier: number;
  declare adaptive: number;
  declare lastDamage: number;
  declare monsterDistance: number;
  declare lastMistake: number;
  declare nextShortcut: number;
  declare shortcutTimer: number;
  declare fissureTime: number;
  declare fissureExposure: number;
  declare playerSpeed: number;
  declare monsterSpeed: number;
  declare baseSpeed: number;

  constructor(pursuit = true, nightmare = false) {
    this.pursuit = pursuit;
    this.nightmare = nightmare;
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
    this.playerSpeed = this.baseSpeedAt(0);
    this.monsterSpeed = this.playerSpeed * MONSTER.farPace;
    this.baseSpeed = this.playerSpeed;
  }

  baseSpeedAt(meters: number) {
    const progress = meters / (MONSTER.baseSpeed * MONSTER.metersPerUnit);
    const start = this.nightmare ? MONSTER.baseSpeed * NIGHTMARE_TUNING.baseSpeedScale : MONSTER.baseSpeed;
    const accel = this.nightmare ? MONSTER.acceleration * NIGHTMARE_TUNING.accelerationScale : MONSTER.acceleration;
    const cap = this.nightmare ? MONSTER.maxBaseSpeed * NIGHTMARE_TUNING.maxSpeedScale : MONSTER.maxBaseSpeed;
    return Math.min(cap, start + accel * progress);
  }

  update(deltaSeconds: number, movementMultiplier = 1, playSeconds = deltaSeconds, protectedFromFissures = false,
    maxTravel = Infinity, protectedDrag = MONSTER.fissure.protectedDrag) {
    this.elapsedTime += playSeconds;
    this.baseSpeed = this.baseSpeedAt(this.totalDistanceMeters);

    const shortcutMultiplier = this.shortcutTimer > 0 ? MONSTER.shortcut.multiplier : 1;
    const drag = this.fissureTime <= 0 ? 1 :
      protectedFromFissures ? protectedDrag : MONSTER.fissure.drag;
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
    const nmPace = this.nightmare ? NIGHTMARE_TUNING.paceBonus : 0;
    const nmInjury = this.nightmare ? NIGHTMARE_TUNING.injuryPressureBonus : 0;
    const paceCap = this.nightmare ? scale.paceCap + 0.08 : scale.paceCap;
    const pressure = Math.min(paceCap, pace + nmPace + aging * scale.paceStep + this.adaptive * scale.powerPace +
      clean * scale.cleanPace - (1 - healthRatio) * (1 - clean) * scale.hurtRelief);
    this.monsterSpeed = Math.min(this.baseSpeed * paceCap, sustainableSpeed * pressure +
      this.baseSpeed * (MONSTER.injuryPressure + nmInjury + aging * scale.injuryStep + this.adaptive * scale.powerInjury) *
      (1 - healthRatio) * leadRatio);

    const pinned = maxTravel <= 0;
    const safe = !pinned && this.elapsedTime - this.lastMistake > MONSTER.mistakeWindow && this.fissureTime === 0;
    const recovery = safe ? MONSTER.recoveryRate * (this.nightmare ? NIGHTMARE_TUNING.recoveryScale : 1) * (1 - leadRatio) *
      (1 - aging * scale.recoveryStep - this.adaptive * scale.powerRecovery) : 0;
    const change = pinned
      ? -this.monsterSpeed * MONSTER.metersPerUnit * MONSTER.chaseTempo * MONSTER.pinnedCloseFactor
      : (this.playerSpeed - this.monsterSpeed) * MONSTER.metersPerUnit * MONSTER.chaseTempo + recovery;
    const protectedLead = this.fissureTime > 0 && protectedFromFissures && this.monsterDistance > 0
      ? MONSTER.fissure.protectedLeadFloor : 0;
    const chaseDt = pinned ? deltaSeconds : advance;
    this.monsterDistance = Math.max(protectedLead, clampLead(this.monsterDistance + change * chaseDt));
    return advance;
  }

  advanceUndergroundPursuit(deltaSeconds: number) {
    this.elapsedTime += deltaSeconds;
    if (!this.pursuit) return;
    const aging = Math.min(1, this.elapsedTime / MONSTER.scaling.secondsToCap);
    const closeRate = MONSTER.tunnelCloseRate * (1 + aging * 0.28) * (this.nightmare ? NIGHTMARE_TUNING.tunnelCloseScale : 1);
    const floor = Math.min(this.monsterDistance, MONSTER.tunnelLeadFloor);
    this.monsterDistance = Math.max(floor, this.monsterDistance - closeRate * deltaSeconds);
  }

  updateFissure(touching: boolean, delta: number, parrying = false, protectedFromFissures = false) {
    if (!touching) {
      this.fissureTime = 0;
      this.fissureExposure = 0;
      return;
    }
    this.fissureTime += delta;
    if (!parrying && !protectedFromFissures) this.fissureExposure += delta;
    if (!parrying && !protectedFromFissures && this.health > 0) {
      this.lastDamage = this.elapsedTime;
      this.health = Math.max(0, this.health - MONSTER.fissure.damage * delta * this.damageMultiplier);
    }
    this.tentacleCaught = this.health <= 0 || this.fissureExposure >= MONSTER.fissure.grabTime;
  }

  takeDamage(amount = ECONOMY.health.obstacle, distancePenalty = MONSTER.hitPenalty, resistance = 1) {
    if (amount <= 0) return;
    this.lastDamage = this.elapsedTime;
    const nmDmg = this.nightmare ? NIGHTMARE_TUNING.damageTakenScale : 1;
    const multiplier = Math.max(ECONOMY.health.minDamageMultiplier, this.damageMultiplier * resistance) * nmDmg;
    this.health = Math.max(0, this.health - amount * multiplier);
    if (!distancePenalty || !this.pursuit) return;
    const penalty = this.nightmare ? distancePenalty * NIGHTMARE_TUNING.hitPenaltyScale : distancePenalty;
    const chained = this.elapsedTime - this.lastMistake <= MONSTER.mistakeWindow;
    this.lastMistake = this.elapsedTime;
    this.monsterDistance = chained ? 0 : Math.min(this.monsterDistance,
      Math.max(MONSTER.firstHitLeadFloor, this.monsterDistance - penalty));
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

  increaseLead(amount: number) {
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
