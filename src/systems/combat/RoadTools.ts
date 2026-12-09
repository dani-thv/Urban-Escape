import type Phaser from 'phaser';
import type { PlayerState } from '@entities/PlayerState';
import type { AudioManager } from '@systems/audio/AudioManager';
import type { ChaseSystem } from '@systems/world/ChaseSystem';
import { GAME_CONSTANTS as WORLD } from '@config/GameConfig';
import { CARD_CONFIG } from '@config/GameplayBalance';
import { settings } from '@config/Settings';
import { SCRAP, type StreetSupply } from '@entities/StreetSupply';
import { OBJECT_TYPES, type WorldObject, type RoadEntity } from '@entities/WorldObject';
import { PerspectiveEngine } from '@systems/world/PerspectiveEngine';
import { Achievements } from '@systems/progression/Achievements';

interface RoadToolsScene extends Phaser.Scene {
  playerState: PlayerState;
  upgrades: { parrying: boolean };
  chaseSystem: ChaseSystem;
  audioManager: AudioManager;
  alienCombat: { carry: unknown; captive: unknown; busy: boolean };
  spawnerSystem: { getActiveObjects(): RoadEntity[] };
  tutorialMode: boolean;
  triggerGameOver(reason: string | undefined, detailedCause: string): void;
}

type Effect = { lane: number; age: number };

const { hammer, jumpPad } = CARD_CONFIG.tools;
const BREAKABLE = new Set<string>([OBJECT_TYPES.CAR, OBJECT_TYPES.BARRIER_JUMP, OBJECT_TYPES.FOOD_STAND_DUCK]);
const HIT = WORLD.COLLISION_Z_THRESHOLD;
const DEBRIS_SECONDS = 0.56;

export class RoadTools {
  declare scene: RoadToolsScene;
  declare ink: Phaser.GameObjects.Graphics;
  declare debrisInk: Phaser.GameObjects.Graphics;
  declare swing: (Effect & { level: number; follow: boolean }) | null;
  declare pad: (Effect & { z: number; level: number }) | null;
  declare debris: (Effect & { z: number; metal: boolean }) | null;
  declare airborne: boolean;
  declare airDodgeAvailable: boolean;
  declare padLevel: number;

  constructor(scene: RoadToolsScene) {
    this.scene = scene;
    this.ink = scene.add.graphics();
    this.debrisInk = scene.add.graphics();
    this.clear();
  }

  clear() {
    this.swing = null;
    this.pad = null;
    this.debris = null;
    this.airborne = false;
    this.airDodgeAvailable = false;
    this.padLevel = 1;
    this.ink.clear();
    this.debrisInk.clear();
  }

  get speed() { return this.airborne ? jumpPad.speed[this.padLevel - 1] : 1; }
  get aboveTraffic() { return this.airborne && this.scene.playerState.jumpHeight >= jumpPad.clearance; }

  evadeWing() {
    if (!this.aboveTraffic || !this.airDodgeAvailable) return false;
    this.airDodgeAvailable = false;
    return true;
  }

  activate(id: 'hammer' | 'jumpPad', level: number) {
    const lane = Math.round(this.scene.playerState.playerX / WORLD.LANE_WIDTH);
    if (id === 'hammer') this.swing = { lane, age: 0, level, follow: false };
    if (id === 'jumpPad') this.pad = { lane, z: jumpPad.depth, age: 0, level };
  }

  checkLanding() {
    const { playerState, upgrades, chaseSystem, audioManager, alienCombat } = this.scene;
    if (!this.airborne) return;
    if (alienCombat.carry || alienCombat.captive) {
      this.airborne = false;
      return;
    }
    if (playerState.isJumping) return;
    this.airborne = false;
    if (!upgrades.parrying) chaseSystem.takeDamage(jumpPad.landingDamage[this.padLevel - 1], 0);
    audioManager.playRoadToolCue('landing');
    if (settings.get('screenShake')) this.scene.cameras.main.shake(190, 0.012);
    if (chaseSystem.health <= 0) this.scene.triggerGameOver(undefined, 'jumpPad');
    else if (!this.scene.tutorialMode) Achievements.notify('damage_taken', { health: chaseSystem.health, tutorial: false });
  }

  update(delta: number, travel: number) {
    const { playerState, alienCombat, audioManager, spawnerSystem } = this.scene;
    if (this.debris) {
      this.debris.age += delta;
      this.debris.z -= travel;
      if (this.debris.age >= DEBRIS_SECONDS) this.debris = null;
    }
    if (this.swing) {
      const swing = this.swing;
      swing.age += delta;
      let target: WorldObject | StreetSupply | null = null;
      for (const object of spawnerSystem.getActiveObjects()) {
        if (!('previousZ' in object) || ('homunculus' in object && object.homunculus) || object.laneIndex !== swing.lane || object.z > hammer.reach[swing.level - 1] ||
            object.previousZ < WORLD.DESPAWN_Z) continue;
        if (swing.follow && (object.type === SCRAP || object.type === OBJECT_TYPES.CAR)) continue;
        const breakable = object.type === SCRAP ? object.intact && !object.scrapRow.bypassed : BREAKABLE.has(object.type) && !object.collected;
        if (breakable && (!target || object.z < target.z)) target = object;
      }
      const impact = swing.follow ? hammer.followThrough : hammer.impactTime;
      if (swing.age >= impact || (target && target.z <= HIT) || (target && swing.follow)) {
        this.swing = null;
        if (target) {
          if (target.type === SCRAP) target.demolish();
          else target.collected = true;
          if (!this.scene.tutorialMode) Achievements.notify('hammer_demolish', { tutorial: false });
          if (swing.level >= hammer.followThroughLevel && !swing.follow) {
            this.swing = { ...swing, follow: true, age: 0 };
          }
          this.debris = { lane: swing.lane, z: Math.max(HIT, target.z), age: 0,
            metal: target.type === OBJECT_TYPES.CAR || (target.type === SCRAP && !target.fragile) };
          audioManager.playRoadToolCue('demolition');
        } else if (!swing.follow) {
          audioManager.playRoadToolCue('swing');
        }
      }
    }
    if (this.pad) {
      const pad = this.pad;
      const previousZ = pad.z;
      pad.z -= travel;
      pad.age += delta;
      const sameLane = Math.abs(playerState.playerX / WORLD.LANE_WIDTH - pad.lane) < 0.42;
      if (pad.z <= HIT && previousZ >= WORLD.DESPAWN_Z && sameLane && !playerState.isJumping && !alienCombat.busy) {
        playerState.isJumping = true;
        playerState.isDucking = false;
        playerState.jumpVelocity = jumpPad.velocity[pad.level - 1];
        playerState.jumpDrag = 0;
        this.padLevel = pad.level;
        this.airDodgeAvailable = pad.level >= jumpPad.airDodgeLevel;
        this.airborne = true;
        this.pad = null;
        audioManager.playRoadToolCue('bounce');
      } else if (pad.z < WORLD.DESPAWN_Z) {
        this.pad = null;
      }
    }
  }

  render() {
    const { playerX, cameraY } = this.scene.playerState;
    const g = this.ink;
    const debris = this.debrisInk;
    g.clear();
    debris.clear();
    if (this.pad) {
      const { lane, z, age } = this.pad;
      const { x, y, scale } = PerspectiveEngine.projectGroundPoint(lane, z, playerX, cameraY);
      const p = Math.max(2, Math.round(scale * 10));
      const lift = Math.max(0, 1 - age / 0.26) * p * 5;
      g.setDepth(10 + Math.max(0, Math.round(WORLD.Z_MAX - z)));
      g.fillStyle(0x14231b, 1).fillRect(x - 7 * p, y - lift - 2 * p, 14 * p, 3 * p);
      g.fillStyle(0x30654a, 1).fillRect(x - 6 * p, y - lift - 3 * p, 12 * p, 2 * p);
      g.fillStyle(0x82bc70, 0.78 + Math.sin(age * 17) * 0.22);
      for (const offset of [-4, 0, 4]) g.fillRect(x + offset * p - p, y - lift - 3 * p, 2 * p, p);
    }
    if (this.debris) {
      const { lane, z, age, metal } = this.debris;
      const { x, y, scale } = PerspectiveEngine.projectGroundPoint(lane, z, playerX, cameraY);
      const p = Math.min(16, Math.max(2, Math.round(scale * 8)));
      const t = age / DEBRIS_SECONDS;
      debris.setDepth(12 + Math.max(0, Math.round(WORLD.Z_MAX - z)));
      for (let i = 0; i < 18; i++) {
        const spread = (i % 9 - 4) * (1 + t * 3);
        const hop = 4 + i % 8 + t * 12 * (1 - t);
        const tint = metal ? [0x434744, 0x626b60, 0x8f9582] : [0x4e382c, 0x775342, 0xab8562];
        debris.fillStyle(tint[i % 3], 1 - t).fillRect(Math.round(x + spread * p),
          Math.round(y - hop * (1 - t) * p), p * (i % 3 + 1), p);
      }
    }
  }
}
