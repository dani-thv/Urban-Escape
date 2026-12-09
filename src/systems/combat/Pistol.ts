import { GAME_CONSTANTS as WORLD } from '@config/GameConfig';
import { ECONOMY, LEVEL_CONFIG, WEAPONS } from '@config/GameplayBalance';

import type { InputActions } from '@input/InputManager';

type WeaponId = keyof typeof WEAPONS;
type WeaponPose = 'hidden' | 'draw' | 'reload' | 'holster' | 'ready' | 'recoil';
type WeaponSound = 'seat' | 'reload' | 'empty';
type WeaponInput = Pick<InputActions, 'fire' | 'fireHeld' | 'reload'>;

type WeaponProfile = typeof WEAPONS.pistol & {
  farDamage?: number;
  fullRange?: number;
  range?: number;
  aimRange?: number;
  automatic?: boolean;
};

const AMMO = ECONOMY.ammo;
const DRAW = AMMO.drawSeconds;
const HOLSTER = 0.24;

export function barricadeAimSeconds(shots: number, interval = WEAPONS.pistol.interval, reload = WEAPONS.pistol.reload) {
  // The lead before the gate allows a reload while lining up with the ammo box.
  return DRAW + reload + firingSeconds(shots, interval) +
    LEVEL_CONFIG.reactionSeconds + LEVEL_CONFIG.frameMargin + AMMO.reloadAlignment;
}

const firingSeconds = (shots: number, interval: number) => Math.max(0, shots - 1) * (interval + AMMO.shotInputSeconds) + AMMO.firingMargin;

export class Pistol {
  declare id: WeaponId;
  declare golden: boolean;
  declare pose: WeaponPose;
  declare pending: 'fire' | 'reload' | null;
  declare rounds: number;
  declare capacityBonus: number;
  declare reserveBonus: number;
  declare reserve: number;
  declare cadenceMultiplier: number;
  declare damageMultiplier: number;
  declare tempDamageMultiplier: number;
  declare dragMultiplier: number;
  declare reloadMultiplier: number;
  declare slowTime: number;
  declare activeDrag: number;
  declare idle: number;
  declare remaining: number;
  declare duration: number;

  constructor() {
    this.id = 'pistol';
    this.capacityBonus = 0;
    this.rounds = this.capacity;
    this.reserveBonus = 0;
    this.reserve = this.reserveCapacity;
    this.cadenceMultiplier = 1;
    this.damageMultiplier = 1;
    this.tempDamageMultiplier = 1;
    this.dragMultiplier = 1;
    this.reloadMultiplier = 1;
    this.golden = Math.random() < 0.05;
    this.hide();
  }

  hide() {
    this.stow();
    this.slowTime = 0;
    this.activeDrag = 0;
  }

  stow() {
    this.setPose('hidden');
    this.idle = 0;
    this.pending = null;
  }

  get speedMultiplier() {
    return 1 - this.activeDrag * this.slowTime / AMMO.shotDragTime;
  }

  get profile(): WeaponProfile { return WEAPONS[this.id]; }
  get capacity() { return this.profile.capacity + this.capacityBonus; }
  get reserveCapacity() { return AMMO.carry + this.reserveBonus - this.capacity; }
  get shotInterval() { return this.profile.interval * this.cadenceMultiplier; }
  get reloadSeconds() { return this.profile.reload * this.reloadMultiplier; }
  get shotDrag() { return this.profile.drag * this.dragMultiplier; }

  equip(id: WeaponId) {
    if (id === this.id || !WEAPONS[id]) return;
    const stock = this.rounds + this.reserve;
    this.id = id;
    this.rounds = Math.min(this.capacity, stock);
    this.reserve = stock - this.rounds;
    this.stow();
  }

  damageAt(z: number) {
    const { damage, fullRange, range, farDamage } = this.profile;
    if (range && z > range) return 0;
    const falloff = range ? Math.max(0, (z - fullRange!) / (range - fullRange!)) : 0;
    return Math.round((damage + (farDamage === undefined ? 0 : (farDamage - damage) * falloff)) * this.damageMultiplier * this.tempDamageMultiplier);
  }

  shotsAt(health: number, z: number) {
    if (health <= 0) return 0;
    const damage = this.damageAt(z);
    return damage > 0 ? Math.ceil(health / damage) : Infinity;
  }

  shotsFor(health: number) {
    return this.shotsAt(health, this.profile.aimRange ?? WORLD.SCRAP_SPAWN_Z);
  }

  combatSeconds(shots: number, loaded = this.rounds) {
    const reloads = Math.ceil(Math.max(0, shots - loaded) / this.capacity);
    return DRAW + firingSeconds(shots, this.shotInterval) + reloads * this.reloadSeconds +
      LEVEL_CONFIG.reactionSeconds + LEVEL_CONFIG.frameMargin;
  }

  barricadePlan(health: number, speed: number) {
    const shots = this.shotsFor(health);
    const range = this.profile.aimRange ?? WORLD.SCRAP_SPAWN_Z - speed * 0.5;
    const reloadsInRange = Math.ceil(shots / this.capacity) - 1;
    const reloadTime = reloadsInRange * this.reloadSeconds;
    return {
      health, shots, range,
      firingLead: Math.ceil((firingSeconds(shots, this.shotInterval) + reloadTime) * speed),
      shootingLead: Math.ceil((barricadeAimSeconds(shots, this.shotInterval, this.reloadSeconds) + reloadTime) * speed)
    };
  }

  collect(amount = AMMO.box) {
    if (this.reserve >= this.reserveCapacity) return false;
    this.reserve = Math.min(this.reserveCapacity, this.reserve + amount);
    return true;
  }

  increaseReserve(amount = AMMO.box) {
    this.reserveBonus = Math.min(AMMO.reserveBonusCap, this.reserveBonus + amount);
    this.reserve = Math.min(this.reserveCapacity, this.reserve + amount);
  }

  setPose(pose: WeaponPose, duration = 0) {
    this.pose = pose;
    this.remaining = this.duration = duration;
  }

  update(delta: number, actions: WeaponInput, onFire: () => void, onSound: (cue: WeaponSound) => void,
    handsBusy: boolean, canFire?: () => boolean) {
    this.slowTime = Math.max(0, this.slowTime - delta);
    if (handsBusy) {
      this.stow();
      return;
    }
    if (actions.fire) this.pending = 'fire';
    else if (actions.reload && this.rounds < this.capacity && this.reserve > 0 &&
      this.pose !== 'reload') this.pending = 'reload';

    this.remaining = Math.max(0, this.remaining - delta);
    if (this.remaining > 0) return;
    if (this.pose === 'reload') {
      const amount = Math.min(this.capacity - this.rounds, this.reserve);
      this.rounds += amount;
      this.reserve -= amount;
      onSound('seat');
    }
    if (this.pose === 'holster') this.setPose('hidden');
    else if (this.pose !== 'hidden') this.setPose('ready');

    const autoReload = this.rounds === 0 && this.reserve > 0;
    const automaticFire = this.profile.automatic && actions.fireHeld && this.rounds > 0 && canFire?.() !== false;
    if (this.pending || autoReload || automaticFire) {
      if (this.pose === 'hidden') {
        this.setPose('draw', DRAW);
        return;
      }
      const action = autoReload ? 'reload' : this.pending ?? 'fire';
      if (!autoReload || this.pending === 'reload') this.pending = null;
      this.idle = 0;
      if (action === 'reload') {
        this.setPose('reload', this.reloadSeconds);
        onSound('reload');
      } else if (this.rounds === 0 || canFire?.() === false) {
        onSound('empty');
      } else {
        this.rounds--;
        this.activeDrag = this.shotDrag;
        this.slowTime = AMMO.shotDragTime;
        this.setPose('recoil', this.shotInterval);
        onFire();
      }
    } else if (this.pose === 'ready') {
      this.idle += delta;
      if (this.idle >= 2.5) this.setPose('holster', HOLSTER);
    }
  }
}
