import { ECONOMY, LEVEL_CONFIG } from '../config/GameplayBalance.js';

const AMMO = ECONOMY.ammo;
export const PISTOL_CAPACITY = AMMO.cylinder;
export const RESERVE_CAPACITY = AMMO.reserve;
export const PISTOL_DAMAGE = AMMO.damage;

const DRAW = 0.12;
const RECOIL = 0.15;
const RELOAD = 0.68;
const HOLSTER = 0.24;

export function barricadeAimSeconds(shots) {
  // Include the reveal, lateral aim, a partial magazine and one reload.
  return DRAW + RELOAD + (shots - 1) * RECOIL + shots * 0.03 +
    LEVEL_CONFIG.reactionSeconds + LEVEL_CONFIG.frameMargin + 0.51;
}

export class Pistol {
  constructor() {
    this.rounds = PISTOL_CAPACITY;
    this.reserve = RESERVE_CAPACITY;
    this.reserveCapacity = RESERVE_CAPACITY;
    this.cadenceMultiplier = 1;
    this.golden = Math.random() < 0.25;
    this.hide();
  }

  hide() {
    this.stow();
    this.slowTime = 0;
  }

  stow() {
    this.setPose('hidden');
    this.idle = 0;
    this.pending = null;
  }

  get speedMultiplier() {
    return 1 - AMMO.shotDrag * this.slowTime / AMMO.shotDragTime;
  }

  collect() {
    if (this.reserve >= this.reserveCapacity) return false;
    this.reserve = Math.min(this.reserveCapacity, this.reserve + AMMO.box);
    return true;
  }

  increaseReserve(amount = AMMO.box) {
    this.reserveCapacity += amount;
    this.reserve = Math.min(this.reserveCapacity, this.reserve + amount);
  }

  setPose(pose, duration = 0) {
    this.pose = pose;
    this.remaining = this.duration = duration;
  }

  update(delta, actions, onFire, onSound, handsBusy, canFire) {
    this.slowTime = Math.max(0, this.slowTime - delta);
    if (handsBusy) {
      this.stow();
      return;
    }
    if (actions.fire) this.pending = 'fire';
    else if (actions.reload && this.rounds < PISTOL_CAPACITY && this.reserve > 0 &&
      this.pose !== 'reload') this.pending = 'reload';

    this.remaining = Math.max(0, this.remaining - delta);
    if (this.remaining > 0) return;
    if (this.pose === 'reload') {
      const amount = Math.min(PISTOL_CAPACITY - this.rounds, this.reserve);
      this.rounds += amount;
      this.reserve -= amount;
      onSound('seat');
    }
    if (this.pose === 'holster') this.setPose('hidden');
    else if (this.pose !== 'hidden') this.setPose('ready');

    const autoReload = this.rounds === 0 && this.reserve > 0;
    if (this.pending || autoReload) {
      if (this.pose === 'hidden') {
        this.setPose('draw', DRAW);
        return;
      }
      const action = autoReload ? 'reload' : this.pending;
      if (!autoReload || this.pending === 'reload') this.pending = null;
      this.idle = 0;
      if (action === 'reload') {
        this.setPose('reload', RELOAD);
        onSound('reload');
      } else if (this.rounds === 0 || canFire?.() === false) {
        onSound('empty');
      } else {
        this.rounds--;
        this.slowTime = AMMO.shotDragTime;
        this.setPose('recoil', RECOIL * this.cadenceMultiplier);
        onFire();
      }
    } else if (this.pose === 'ready') {
      this.idle += delta;
      if (this.idle >= 2.5) this.setPose('holster', HOLSTER);
    }
  }
}
