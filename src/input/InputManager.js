import Phaser from 'phaser';
import { handTracker } from './HandTracker.js';

export class InputManager {
  constructor(scene) {
    this.scene = scene;
    this.cursors = scene.input.keyboard.createCursorKeys();
    this.keys = scene.input.keyboard.addKeys({
      W: Phaser.Input.Keyboard.KeyCodes.W,
      A: Phaser.Input.Keyboard.KeyCodes.A,
      S: Phaser.Input.Keyboard.KeyCodes.S,
      D: Phaser.Input.Keyboard.KeyCodes.D,
      SPACE: Phaser.Input.Keyboard.KeyCodes.SPACE,
      C: Phaser.Input.Keyboard.KeyCodes.C // Camera on / recalibrate (Shift+C turns it off)
    });

    this.pad = null;
    this.axisLockX = false;
    this.axisLockY = false;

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

  getActions() {
    const cameraKey = Phaser.Input.Keyboard.JustDown(this.keys.C);
    const actions = {
      moveLeft: Phaser.Input.Keyboard.JustDown(this.cursors.left) || Phaser.Input.Keyboard.JustDown(this.keys.A),
      moveRight: Phaser.Input.Keyboard.JustDown(this.cursors.right) || Phaser.Input.Keyboard.JustDown(this.keys.D),
      jump: Phaser.Input.Keyboard.JustDown(this.cursors.up) || Phaser.Input.Keyboard.JustDown(this.keys.W) || Phaser.Input.Keyboard.JustDown(this.keys.SPACE),
      duck: this.cursors.down.isDown || this.keys.S.isDown,
      targetLane: null, // Absolute lane requested by the hand
      cameraKey,
      cameraOff: cameraKey && this.keys.C.shiftKey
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
}
