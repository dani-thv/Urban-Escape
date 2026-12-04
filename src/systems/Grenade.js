import { GAME_CONSTANTS as WORLD, VIEW } from '../config/GameConfig.js';
import { CARD_CONFIG } from '../config/GameplayBalance.js';
import { settings } from '../config/Settings.js';
import { ALIEN } from '../entities/RoadAlien.js';
import { SCRAP } from '../entities/StreetSupply.js';
import { drawUpgradeIcon } from '../ui/UpgradeArt.js';
import { PerspectiveEngine } from './PerspectiveEngine.js';

const CONFIG = CARD_CONFIG.tools.grenade;
const FLIGHT = CONFIG.duration[0];
const isFragile = object => object.type === SCRAP && object.fragile && object.intact && !object.scrapRow.bypassed;

export class Grenade {
  constructor(scene) {
    this.scene = scene;
    this.ink = scene.add.graphics().setDepth(10);
  }

  clear() {
    this.flight = null;
    this.blast = null;
    this.ink.clear();
  }

  launch(level) {
    const { playerState, spawnerSystem } = this.scene;
    const startLane = playerState.playerX / WORLD.LANE_WIDTH;
    const lane = Math.round(startLane);
    let targetZ = Infinity;
    for (const object of spawnerSystem.getActiveObjects()) {
      if (object.laneIndex !== lane || object.z <= WORLD.COLLISION_Z_THRESHOLD || object.z > CONFIG.range) continue;
      if (isFragile(object) || (object.type === ALIEN && object.targetable)) targetZ = Math.min(targetZ, object.z);
    }
    this.flight = { startLane, lane, z: Number.isFinite(targetZ) ? targetZ : CONFIG.emptyRange, age: 0, level };
  }

  update(delta, travel) {
    const { playerState, audioManager } = this.scene;
    const { playerX, cameraY } = playerState;
    const g = this.ink;
    g.clear();
    if (this.blast) {
      this.blast.age += delta;
      this.blast.z -= travel;
      if (this.blast.age >= CONFIG.blastDuration) this.blast = null;
    }
    if (this.flight) {
      const shot = this.flight;
      shot.age += delta;
      shot.z -= travel;
      if (shot.z <= WORLD.COLLISION_Z_THRESHOLD || shot.age >= FLIGHT - 1e-6) {
        this.blast = { lane: shot.lane, z: Math.max(WORLD.COLLISION_Z_THRESHOLD, shot.z), age: 0, level: shot.level };
        this.flight = null;
        audioManager.playGrenadeExplosion();
        this.damageAt(this.blast);
        if (settings.get('screenShake')) this.scene.cameras.main.shake(180, 0.009);
      } else {
        const t = shot.age / FLIGHT;
        const lane = shot.startLane + (shot.lane - shot.startLane) * t;
        const z = 65 + (shot.z - 65) * t;
        const height = WORLD.BASE_WORLD_Y - (1 - t) * 55 - Math.sin(Math.PI * t) * 145;
        const point = PerspectiveEngine.project(lane, height, z, playerX, cameraY);
        const launch = Math.max(0, 1 - 4 * t) ** 2;
        const x = point.x + (VIEW.cx + VIEW.width * 0.13 - point.x) * launch;
        const y = point.y + (VIEW.height * 0.94 - point.y) * launch;
        drawUpgradeIcon(g, 'grenade', x, y, Math.round(Math.max(1, Math.min(6, point.scale * 8))));
      }
    }
    if (this.blast) this.drawBlast(this.blast, playerX, cameraY);
  }

  damageAt({ lane, z, level }) {
    const { spawnerSystem, alienCombat, audioManager } = this.scene;
    for (const object of spawnerSystem.getActiveObjects()) {
      if (object.z < WORLD.DESPAWN_Z || Math.abs(object.z - z) > CONFIG.depthRadius[level - 1]) continue;
      const baseDamage = CONFIG.damage[level - 1];
      const laneDistance = Math.abs(object.laneIndex - lane);
      if (laneDistance === 0 && isFragile(object)) {
        const broken = object.shoot(baseDamage);
        audioManager.playPistolCue(broken ? 'collapse' : 'hit');
      } else if (laneDistance <= 1 && object.type === ALIEN && object.targetable) {
        const damage = baseDamage * (laneDistance === 0 ? 1 : CONFIG.sideDamage[level - 1]);
        if (level >= CONFIG.brakeLevel && object.id !== 'cocoon') {
          object.interruptUntil = Math.max(object.interruptUntil, object.age + CONFIG.brakeSeconds);
          object.punches.length = 0;
          object.bolt = null;
        }
        alienCombat.hitAlien(object, damage, 'grenade');
      }
    }
  }

  drawBlast({ lane, z, age, level }, playerX, cameraY) {
    const { x, y, scale } = PerspectiveEngine.projectGroundPoint(lane, z, playerX, cameraY);
    const t = age / CONFIG.blastDuration;
    const px = Math.max(2, Math.min(14, Math.round(scale * 8)));
    const spread = CONFIG.depthRadius[level - 1] / CONFIG.depthRadius[0];
    const snap = n => Math.round(n / px) * px;
    for (let i = 0; i < 22; i++) {
      const direction = i * 2.4;
      const distance = px * (2 + (i % 5 + 3) * t * 3.6) * spread;
      const dx = Math.cos(direction) * distance;
      const dy = Math.sin(direction) * distance * 0.64 - t * px * 6;
      const hot = t < 0.24 + (i % 3) * 0.08;
      const color = hot ? (i % 3 === 0 ? 0xf0c892 : 0xa66039) : (i % 2 ? 0x54473c : 0x352e29);
      const size = px * (i % 3 + (hot ? 1 : 2));
      this.ink.fillStyle(color, (1 - t) * (hot ? 1 : 0.78)).fillRect(snap(x + dx), snap(y - 3 * px + dy), size, size);
    }
  }
}
