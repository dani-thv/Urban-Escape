import Phaser from 'phaser';
import type { AlienCombat } from '@systems/combat/AlienCombat';
import type { ChaseSystem } from '@systems/world/ChaseSystem';
import type { Homunculus } from '@systems/combat/Homunculus';
import type { Pistol } from '@systems/combat/Pistol';
import type { RunUpgrades } from '@systems/progression/RunUpgrades';
import type { UndergroundRun } from '@systems/world/UndergroundRun';
import type { PlayerState } from '@entities/PlayerState';
import type { TrackMeta } from '@systems/audio/SoundtrackEngine';

export interface HudState {
  chaseSystem: ChaseSystem;
  getUnderground: () => UndergroundRun | null;
  boss: Homunculus;
  alienCombat: AlienCombat;
  pistol: Pistol;
  upgrades: RunUpgrades;
  player: PlayerState;
  nightmare?: boolean;
  getCurrentTrack?: () => TrackMeta | null;
  showAirEmote: () => boolean;
  showPistolTip: () => boolean;
}

type AchievementEvents = {
  run_start: { golden: boolean; nightmare?: boolean };
  distance: { meters: number };
  tool_used: { id: string };
  anchor_escape: object;
  scrap_phased: object;
  jump_over_car: object;
  shot_fired: object;
  damage_taken: { health: number };
  drink_collected: object;
  underground_escaped: object;
  death: { cause: string; time: number };
};

type AchievementArgs = {
  [K in keyof AchievementEvents]: [K, AchievementEvents[K] & { tutorial: boolean }];
}[keyof AchievementEvents];

interface GameEvents {
  'hud:requestState': [receive: (state: HudState) => void];
  'hud:activateTool': [slot: number];
  'hud:cycleAlert': [cycle: number];
  'music:track': [meta: TrackMeta | null];
  'achievement:notify': AchievementArgs;
  'almanac:discover': [id: string, options: { tutorial: boolean }];
  'almanac:death': [id: string, options: { tutorial: boolean }];
}

const emitter = new Phaser.Events.EventEmitter();

export const EventBus = {
  emit<K extends keyof GameEvents>(event: K, ...args: GameEvents[K]): void {
    emitter.emit(event, ...args);
  },

  on<K extends keyof GameEvents>(
    scene: Phaser.Scene,
    event: K,
    listener: (...args: GameEvents[K]) => void
  ): void {
    emitter.on(event, listener);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => emitter.off(event, listener));
  }
};
