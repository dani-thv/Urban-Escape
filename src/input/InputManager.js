import Phaser from 'phaser';
import { handTracker } from './HandTracker.js';
import { settings, ACTIONS } from '../config/Settings.js';

const { JustDown } = Phaser.Input.Keyboard;

export class InputManager {
  constructor(scene) {
    this.scene = scene;
    this.keys = {};
    this.shiftKey = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT, false);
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

    // Shared Hand Tracker instance (camera may already be running from the menu)
    this.handTracker = handTracker;
    if (this.handTracker.isRunning) {
      this.handTracker.resetCalibration();
    }

    if (scene.input.gamepad) {
      scene.input.gamepad.once('connected', (pad) => {
        this.pad = pad;
      });
    }
  }

  /** Creates one Phaser Key per bound key name, grouped by action. */
  buildKeys() {
    const keyboard = this.scene.input.keyboard;
    for (const action of ACTIONS) {
      this.keys[action] = settings.getBindings(action)
        .filter(name => name && Phaser.Input.Keyboard.KeyCodes[name] !== undefined)
        .map(name => keyboard.addKey(Phaser.Input.Keyboard.KeyCodes[name], true, false));
    }
  }

  justDown(action) {
    // Evaluate every key so each one's JustDown flag is consumed this frame
    let hit = false;
    for (const key of this.keys[action]) {
      if (JustDown(key)) hit = true;
    }
    return hit;
  }

  isDown(action) {
    for (const key of this.keys[action]) {
      if (key.isDown) return true;
    }
    return false;
  }

  handleCameraKey(turnOff) {
    if (!this.handTracker.isRunning) {
      this.handTracker.startCamera();
    } else if (turnOff) {
      this.handTracker.stopCamera();
    } else {
      this.handTracker.resetCalibration();
    }
  }

  isWebcamActive() {
    return this.handTracker.isRunning;
  }

  /** Clears pending one-shot presses (used after resuming from pause). */
  flush() {
    for (const action of ACTIONS) {
      for (const key of this.keys[action]) {
        key.reset();
      }
    }
  }

  getActions() {
    const cameraKey = this.justDown('camera');
    const actions = {
      moveLeft: this.justDown('left'),
      moveRight: this.justDown('right'),
      jump: this.justDown('jump'),
      duck: this.isDown('duck'),
      pause: this.justDown('pause'),
      targetLane: null, // Absolute lane requested by the hand
      cameraKey,
      cameraOff: cameraKey && this.shiftKey.isDown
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

    // MediaPipe Hand Gestures
    if (this.handTracker.isRunning) {
      const handActions = this.handTracker.update();
      actions.targetLane = handActions.targetLane;
      if (handActions.jump) actions.jump = true;
      if (handActions.duck) actions.duck = true;
    }

    return actions;
  }

  destroy() {
    this.unsubscribe();
  }
}
