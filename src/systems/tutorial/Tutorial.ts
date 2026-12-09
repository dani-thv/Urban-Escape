import type Phaser from 'phaser';
import type { PlayerState } from '@entities/PlayerState';
import type { SpawnerSystem } from '@systems/world/SpawnerSystem';
import type { ChaseSystem } from '@systems/world/ChaseSystem';
import type { RunUpgrades } from '@systems/progression/RunUpgrades';
import type { AudioManager } from '@systems/audio/AudioManager';
import type { Pistol } from '@systems/combat/Pistol';
import type { InputActions } from '@input/InputManager';
import type { RoadEntity } from '@entities/WorldObject';
import { TutorialOverlay } from './TutorialOverlay';
import { TUTORIAL_STEPS } from './tutorialSteps';

import { SCENES } from '@core/SceneKeys';
import { SaveService } from '@core/SaveService';
/**
 * Escape LNX - Interactive Guided Tutorial (declarative state machine + pixel-art UI).
 * Runs on top of the real GameScene engine with scripted obstacles, interactive pauses,
 * animated pixel-art keycaps, HUD callouts, skip confirmation, and zero impact on
 * achievements, almanac, records, or saved run stats.
 */
import { GAME_CONSTANTS as WORLD } from '@config/GameConfig';
import { OBJECT_TYPES } from '@entities/WorldObject';
import { AMMO, SCRAP } from '@entities/StreetSupply';
import { TOOL_CARDS, toolCardAt } from '@systems/progression/RunUpgrades';
import { playTutorialReady, playTutorialRetry, playTutorialSuccess } from '@systems/audio/AudioManager';

export { TUTORIAL_STEPS };

const COMPLETED_KEY = 'urbanEscape.tutorialCompleted.v1';

export function isTutorialCompleted() {
  try {
    return SaveService.get<string>(COMPLETED_KEY, '') === '1';
  } catch {
    return false;
  }
}

export function markTutorialCompleted() {
  try {
    SaveService.set(COMPLETED_KEY, '1');
  } catch {
    /* ignore */
  }
}

interface TutorialScene extends Phaser.Scene {
  playerState: PlayerState;
  spawnerSystem: SpawnerSystem;
  chaseSystem: ChaseSystem;
  upgrades: RunUpgrades;
  audioManager: AudioManager;
  pistol: Pistol;
  overlayOpen: boolean;
  openRunOverlay(showStats: boolean, options: { tutorial: true; onChosen: () => void }): void;
}

type KeyAction = 'left' | 'right' | 'jump' | 'duck' | 'fire' | 'tool1';
type TutorialPhase = 'spawn' | 'approach' | 'paused' | 'live' | 'done_wait' |
  'card_offer' | 'tool_pause' | 'tool_live' | 'finish_wait';

const KEY_TO_ACTION: Partial<Record<string, KeyAction>> = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyW: 'jump', ArrowUp: 'jump', Space: 'jump',
  KeyS: 'duck', ArrowDown: 'duck',
  KeyJ: 'fire',
  KeyE: 'tool1'
};

export class TutorialController {
  declare scene: TutorialScene;
  declare subPhase: TutorialPhase;
  declare pendingAction: KeyAction | null;
  declare trackedObjects: RoadEntity[];
  declare itemsCollected: { heal: boolean; ammo: boolean };
  declare overlay: TutorialOverlay;
  declare onKeyDown: (event: KeyboardEvent) => void;
  declare stepIndex: number;
  declare duckHoldTime: number;
  declare waitTimer: number;
  declare paused: boolean;
  declare skipModalOpen: boolean;
  declare destroyed: boolean;

  constructor(scene: TutorialScene) {
    this.scene = scene;
    this.stepIndex = 0;
    this.subPhase = 'spawn';
    this.paused = false;
    this.skipModalOpen = false;
    this.pendingAction = null;
    this.duckHoldTime = 0;
    this.trackedObjects = [];
    this.itemsCollected = { heal: false, ammo: false };
    this.waitTimer = 0;
    this.destroyed = false;

    this.overlay = new TutorialOverlay({
      openSkipModal: () => this.openSkipModal(),
      closeSkipModal: () => this.closeSkipModal(),
      exitToNormalGame: () => this.exitToNormalGame(),
      exitToMenu: () => this.exitToMenu(),
      onHudClick: () => {
        if (this.currentStep?.id === 'hud' && this.paused && !this.skipModalOpen) {
          this.completeStep();
        }
      }
    });
    this.onKeyDown = (e) => this.handleKeyDown(e);
    window.addEventListener('keydown', this.onKeyDown, true);

    this.startStep(0);
  }

  get currentStep() {
    return TUTORIAL_STEPS[this.stepIndex];
  }

  get isWorldFrozen() {
    return this.paused || this.skipModalOpen;
  }

  openSkipModal() {
    if (this.destroyed || this.skipModalOpen) return;
    this.skipModalOpen = true;
    this.scene.audioManager.setAmbientPaused(true);
    this.overlay.setSkipModalVisible(true);
  }

  closeSkipModal() {
    this.skipModalOpen = false;
    this.overlay.setSkipModalVisible(false);
    if (!this.paused && !this.scene.overlayOpen) {
      this.scene.audioManager.setAmbientPaused(false);
    }
  }

  exitToNormalGame() {
    this.destroy();
    this.scene.scene.stop(SCENES.RUN_OVERLAY);
    this.scene.scene.stop(SCENES.HUD);
    this.scene.scene.start(SCENES.GAME, { tutorial: false });
  }

  exitToMenu() {
    this.destroy();
    this.scene.scene.stop(SCENES.RUN_OVERLAY);
    this.scene.scene.stop(SCENES.HUD);
    this.scene.scene.start(SCENES.MENU);
  }

  setPaused(flag: boolean) {
    this.paused = flag;
    this.scene.audioManager?.setAmbientPaused(flag);
  }

  startStep(index: number) {
    this.stepIndex = index;
    const step = this.currentStep;
    if (!step) return;

    this.overlay.setProgress(step.number, TUTORIAL_STEPS.length);
    this.trackedObjects = [];
    this.overlay.hidePrompt();
    this.overlay.setHudCalloutsVisible(false);
    this.setPaused(false);
    this.scene.spawnerSystem.resetRoad();
    this.scene.chaseSystem.health = this.scene.chaseSystem.maxHealth;
    this.scene.pistol.rounds = this.scene.pistol.capacity;
    this.scene.pistol.reserve = this.scene.pistol.reserveCapacity;

    const spawner = this.scene.spawnerSystem;
    const player = this.scene.playerState;

    switch (step.id) {
      case 'lane': {
        player.setLane(0);
        player.playerX = player.targetPlayerX;
        const car = spawner.spawnObject(OBJECT_TYPES.CAR, 0, 1080);
        this.trackedObjects = [car];
        this.subPhase = 'approach';
        break;
      }
      case 'jump': {
        this.trackedObjects = [-1, 0, 1].map(lane => spawner.spawnObject(OBJECT_TYPES.BARRIER_JUMP, lane, 1020));
        this.subPhase = 'approach';
        break;
      }
      case 'duck': {
        this.trackedObjects = [-1, 0, 1].map(lane => spawner.spawnObject(OBJECT_TYPES.FOOD_STAND_DUCK, lane, 1040));
        this.subPhase = 'approach';
        break;
      }
      case 'shoot': {
        const scrapRow = { bypassed: false };
        this.trackedObjects = [-1, 0, 1].map(lane => {
          const s = spawner.spawnObject(SCRAP, lane, 1180, 25, false, true);
          s.scrapRow = scrapRow;
          return s;
        });
        this.subPhase = 'approach';
        break;
      }
      case 'items': {
        player.setLane(0);
        player.playerX = player.targetPlayerX;
        this.scene.chaseSystem.health = 75;
        this.scene.pistol.reserve = Math.max(0, this.scene.pistol.reserveCapacity - 6);
        this.itemsCollected = { heal: false, ammo: false };
        const heal = spawner.spawnObject(OBJECT_TYPES.HEAL_ITEM, 0, 960);
        const ammo = spawner.spawnObject(AMMO, 0, 1280);
        this.trackedObjects = [heal, ammo];
        this.subPhase = 'approach';
        break;
      }
      case 'cards': {
        this.subPhase = 'card_offer';
        this.openTutorialCardOffer(false);
        break;
      }
      case 'stats': {
        this.subPhase = 'paused';
        this.setPaused(true);
        this.overlay.showPrompt(step.title, step.text, step.keys);
        break;
      }
      case 'hud': {
        this.subPhase = 'paused';
        this.setPaused(true);
        this.overlay.setHudCalloutsVisible(true);
        break;
      }
      case 'finish': {
        markTutorialCompleted();
        playTutorialReady();
        this.subPhase = 'finish_wait';
        this.waitTimer = 2.4;
        this.setPaused(true);
        this.overlay.showPrompt(step.title, step.text, ['J']);
        break;
      }
    }
  }

  openTutorialCardOffer(isToolOffer: boolean) {
    const upgrades = this.scene.upgrades;
    if (!isToolOffer) {
      upgrades.offer = {
        canSwapWeapon: false,
        cards: [
          { id: 'damage', name: 'Munición reforzada', details: '+15 % de daño por disparo', level: 1, kind: 'Mejora' },
          { id: 'stride', name: 'Zancada', details: '+3,5 % de velocidad en la calle', level: 1, kind: 'Mejora' },
          { id: 'heal', name: 'Primeros auxilios', details: 'Recupera 25 HP', kind: 'Suministro' }
        ]
      };
      this.overlay.showPrompt(
        'MENÚ DE MEJORAS (CARTAS)',
        'A/D elige carta · J confirma (se activa 1 s tras abrirse) · R cambia oferta (3 cambios/partida, 10 s límite).',
        ['A', 'D', 'J', 'R'],
        true
      );
      this.scene.openRunOverlay(false, {
        tutorial: true,
        onChosen: () => {
          this.overlay.hidePrompt();
          playTutorialSuccess();
          this.openTutorialCardOffer(true);
        }
      });
    } else {
      upgrades.offer = {
        canSwapWeapon: false,
        cards: [
          toolCardAt('sande', 1),
          toolCardAt('grenade', 1),
          toolCardAt('jumpPad', 1)
        ]
      };
      this.overlay.showPrompt(
        'ELIGE UNA HERRAMIENTA',
        'Las herramientas se equipan en ranuras activables (E, Q, C, X, F o clic) y tienen enfriamiento. Elige una.',
        ['A', 'D', 'J'],
        true
      );
      this.scene.openRunOverlay(false, {
        tutorial: true,
        onChosen: () => {
          this.overlay.hidePrompt();
          const tool = upgrades.tools[0];
          const toolName = tool ? TOOL_CARDS[tool.id].name : 'tu herramienta';
          this.subPhase = 'tool_pause';
          this.setPaused(true);
          this.overlay.showPrompt(
            `ACTIVA ${toolName.toUpperCase()}`,
            `Pulsa E (o haz clic en su icono arriba a la izquierda) para activar ${toolName}. Las demás ranuras usan Q, C, X y F y tienen tiempo de espera.`,
            ['E']
          );
        }
      });
    }
  }

  handleKeyDown(event: KeyboardEvent) {
    if (this.destroyed || this.scene.overlayOpen) return;
    if (this.skipModalOpen) {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.closeSkipModal();
      }
      return;
    }

    const step = this.currentStep;
    if (!step) return;

    // While paused by tutorial, only accept the expected action
    if (!this.paused) return;

    if (step.id === 'stats') {
      if (event.code === 'Tab') {
        event.preventDefault();
        event.stopPropagation();
        this.overlay.hidePrompt();
        this.scene.openRunOverlay(true, {
          tutorial: true,
          onChosen: () => this.completeStep()
        });
      } else if (!event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        this.overlay.shakePrompt();
        playTutorialRetry();
      }
      return;
    }

    if (step.id === 'hud') {
      event.preventDefault();
      event.stopPropagation();
      this.completeStep();
      return;
    }

    if (step.id === 'finish') {
      if (event.code === 'KeyJ' || event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        event.stopPropagation();
        this.exitToNormalGame();
      }
      return;
    }

    const action = KEY_TO_ACTION[event.code];
    if (this.subPhase === 'tool_pause') {
      if (action === 'tool1') {
        event.preventDefault();
        this.pendingAction = 'tool1';
        this.overlay.hidePrompt();
        this.setPaused(false);
        this.subPhase = 'tool_live';
        this.waitTimer = 1.1;
      } else if (!event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        this.overlay.shakePrompt();
        playTutorialRetry();
      }
      return;
    }

    const expected = step.expect || [];
    if (expected.includes('any')) {
      if (action === 'left' || action === 'right' || action === 'fire' || event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        this.overlay.hidePrompt();
        this.setPaused(false);
        this.subPhase = 'live';
      } else if (!event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        this.overlay.shakePrompt();
        playTutorialRetry();
      }
      return;
    }

    if (action && action !== 'tool1' && expected.includes(action)) {
      event.preventDefault();
      this.pendingAction = action;
      this.overlay.hidePrompt();
      this.setPaused(false);
      this.subPhase = 'live';
    } else if (!event.repeat) {
      event.preventDefault();
      event.stopPropagation();
      this.overlay.shakePrompt();
      playTutorialRetry();
    }
  }

  /** Called if the player clicks the tool slot in ToolHud during the tool_pause step. */
  onToolClicked(slot: number) {
    if (this.subPhase === 'tool_pause' && slot === 0) {
      this.overlay.hidePrompt();
      this.setPaused(false);
      this.subPhase = 'tool_live';
      this.waitTimer = 1.1;
      return true;
    }
    return false;
  }

  /** Injects the exact key action that unpaused the tutorial into GameScene's input frame. */
  consumePendingAction(actions: InputActions) {
    let merged = actions;
    if (this.pendingAction) {
      const act = this.pendingAction;
      this.pendingAction = null;
      merged = { ...actions, tools: [...actions.tools] };
      if (act === 'left') merged.moveLeft = true;
      if (act === 'right') merged.moveRight = true;
      if (act === 'jump') merged.jump = true;
      if (act === 'duck') {
        merged.duck = true;
        this.duckHoldTime = 0.55;
      }
      if (act === 'fire') merged.fire = true;
      if (act === 'tool1') merged.tools[0] = true;
    } else if (this.duckHoldTime > 0) {
      merged = { ...actions, duck: true };
    }
    return merged;
  }

  onFail() {
    if (this.destroyed) return;
    playTutorialRetry();
    this.overlay.flashFeedback('¡CASI! INTÉNTALO DE NUEVO', true);
    this.startStep(this.stepIndex);
  }

  onPickup(type: 'heal' | 'ammo') {
    if (this.currentStep?.id !== 'items') return;
    if (type === 'heal') this.itemsCollected.heal = true;
    if (type === 'ammo') this.itemsCollected.ammo = true;
  }

  completeStep() {
    if (this.destroyed) return;
    this.overlay.hidePrompt();
    this.overlay.setHudCalloutsVisible(false);
    this.setPaused(false);
    playTutorialSuccess();
    this.overlay.flashFeedback('¡BIEN!', false);
    this.subPhase = 'done_wait';
    this.waitTimer = 0.75;
  }

  update(deltaSeconds: number) {
    if (this.destroyed || this.skipModalOpen) return;
    if (this.duckHoldTime > 0 && !this.paused) {
      this.duckHoldTime = Math.max(0, this.duckHoldTime - deltaSeconds);
    }
    const step = this.currentStep;
    if (!step) return;

    // Keep health & ammo safe during tutorial
    if (this.scene.chaseSystem.health < 50) this.scene.chaseSystem.health = 75;
    if (this.scene.pistol.rounds + this.scene.pistol.reserve < 6) {
      this.scene.pistol.reserve = this.scene.pistol.reserveCapacity;
    }

    if (this.subPhase === 'finish_wait') {
      this.waitTimer -= deltaSeconds;
      if (this.waitTimer <= 0) this.exitToNormalGame();
      return;
    }

    if (this.subPhase === 'done_wait') {
      this.waitTimer -= deltaSeconds;
      if (this.waitTimer <= 0) {
        this.startStep(this.stepIndex + 1);
      }
      return;
    }

    if (this.subPhase === 'tool_live') {
      this.waitTimer -= deltaSeconds;
      if (this.waitTimer <= 0) this.completeStep();
      return;
    }

    if (this.paused) return;

    const lead = this.trackedObjects[0];
    if (this.subPhase === 'approach' && lead && step.pauseZ !== undefined && lead.z <= step.pauseZ) {
      this.setPaused(true);
      this.subPhase = 'paused';
      this.overlay.showPrompt(step.title, step.text, step.keys);
      return;
    }

    if (this.subPhase === 'live') {
      if (step.id === 'shoot') {
        const broken = this.trackedObjects.some(obj => 'intact' in obj && !obj.intact);
        if (broken) {
          for (const object of this.trackedObjects) {
            if ('demolish' in object) object.demolish();
          }
          this.completeStep();
        } else if (lead && lead.z <= WORLD.COLLISION_Z_THRESHOLD + 24) {
          this.onFail();
        }
        return;
      }

      if (step.id === 'items') {
        const last = this.trackedObjects.at(-1);
        if ((this.itemsCollected.heal && this.itemsCollected.ammo) || (last && last.z < WORLD.DESPAWN_Z + 40)) {
          this.completeStep();
        }
        return;
      }

      // lane, jump, duck: passed safely once obstacle clears player Z
      if (lead && lead.z < WORLD.DESPAWN_Z + 40) {
        this.completeStep();
      }
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.overlay.destroy();
  }
}
