import Phaser from 'phaser';
import { settings, ACTIONS, TOOL_ACTIONS } from '../config/Settings';
import { clearTouchPresses, consumeTouchPress, isTouchHeld } from './TouchControls';

const { JustDown } = Phaser.Input.Keyboard;

type Action = typeof ACTIONS[number];
type Key = Phaser.Input.Keyboard.Key;
type Gamepad = Phaser.Input.Gamepad.Gamepad;

export interface InputActions {
  moveLeft: boolean;
  moveRight: boolean;
  jump: boolean;
  duck: boolean;
  fire: boolean;
  fireHeld: boolean;
  reload: boolean;
  pause: boolean;
  stats: boolean;
  tools: boolean[];
  targetLane: number | null;
}

export class InputManager {
  private readonly scene: Phaser.Scene;
  private readonly keys: Record<Action, Key[]>;
  private readonly statsKey: Key;
  private readonly unsubscribe: () => void;
  private pad: Gamepad | null;
  private axisLockX: boolean;
  private axisLockY: boolean;
  private pauseLock: boolean;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.keys = {} as Record<Action, Key[]>;
    this.statsKey = scene.input.keyboard!.addKey('TAB', true, false);
    this.buildKeys();

    // Rebuild if the bindings change (e.g. edited from the pause menu)
    this.unsubscribe = settings.onChange((key) => {
      if (key === 'keyBindings') this.buildKeys();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());

    this.pad = null;
    this.axisLockX = false;
    this.axisLockY = false;
    this.pauseLock = false;

    if (scene.input.gamepad) {
      scene.input.gamepad.once('connected', (pad: Gamepad) => {
        this.pad = pad;
      });
    }
  }

  /** Creates one Phaser Key per bound key name, grouped by action. */
  buildKeys() {
    const keyboard = this.scene.input.keyboard!;
    const keyCodes: Partial<Record<string, number>> = Phaser.Input.Keyboard.KeyCodes;
    for (const action of ACTIONS) {
      this.keys[action] = settings.getBindings(action).flatMap(name => {
        const code = name ? keyCodes[name] : undefined;
        return code === undefined ? [] : [keyboard.addKey(code, true, false)];
      });
    }
  }

  justDown(action: Action) {
    // Evaluate every key so each one's JustDown flag is consumed this frame
    let hit = consumeTouchPress(action);
    for (const key of this.keys[action]) {
      if (JustDown(key)) hit = true;
    }
    return hit;
  }

  isDown(action: Action) {
    for (const key of this.keys[action]) {
      if (key.isDown) return true;
    }
    return isTouchHeld(action);
  }

  /** Clears pending one-shot presses (used after resuming from pause). */
  flush() {
    clearTouchPresses();
    this.statsKey.reset();
    for (const action of ACTIONS) {
      for (const key of this.keys[action]) {
        key.reset();
      }
    }
  }

  getActions(): InputActions {
    const touchStats = consumeTouchPress('stats');
    const stats = JustDown(this.statsKey) || touchStats;
    const actions: InputActions = {
      moveLeft: this.justDown('left'),
      moveRight: this.justDown('right'),
      jump: this.justDown('jump'),
      duck: this.isDown('duck'),
      fire: this.justDown('fire'),
      fireHeld: this.isDown('fire'),
      reload: this.justDown('reload'),
      pause: this.justDown('pause'),
      stats,
      tools: TOOL_ACTIONS.map(action => this.justDown(action)),
      targetLane: null
    };

    // Gamepad handling
    const gamepadPlugin = this.scene.input.gamepad;
    const activePad = this.pad || (gamepadPlugin && gamepadPlugin.pad1 ? gamepadPlugin.pad1 : null);

    if (activePad) {
      const axisX = activePad.axes.length > 0 ? activePad.axes[0].getValue() : 0;
      const axisY = activePad.axes.length > 1 ? activePad.axes[1].getValue() : 0;

      // Horizontal stick / D-pad
      if ((axisX < -0.5 || activePad.left) && !this.axisLockX) {
        actions.moveLeft = true;
        this.axisLockX = true;
      } else if ((axisX > 0.5 || activePad.right) && !this.axisLockX) {
        actions.moveRight = true;
        this.axisLockX = true;
      } else if (Math.abs(axisX) < 0.25 && !activePad.left && !activePad.right) {
        this.axisLockX = false;
      }

      // Jump (Button A, Up on D-pad, or Up on Stick)
      if ((activePad.A || activePad.up || axisY < -0.5) && !this.axisLockY) {
        actions.jump = true;
        this.axisLockY = true;
      } else if (Math.abs(axisY) < 0.25 && !activePad.A && !activePad.up) {
        this.axisLockY = false;
      }

      // Duck (Button B, Down on D-pad, or Down on Stick)
      if (activePad.B || activePad.down || axisY > 0.5) {
        actions.duck = true;
      }

      // Pause (Start button = index 9)
      const start = activePad.buttons[9] && activePad.buttons[9].pressed;
      if (start && !this.pauseLock) actions.pause = true;
      this.pauseLock = !!start;
    }

    return actions;
  }

  destroy() {
    this.unsubscribe();
  }
}
