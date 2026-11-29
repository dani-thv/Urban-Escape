/**
 * Urban Escape - HandTracker (Modular MediaPipe Vision Integration)
 * Integrates @mediapipe/tasks-vision for optional webcam gesture control.
 */
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HAND_CONTROL } from '../config/GameConfig.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export class HandTracker {
  constructor() {
    this.handLandmarker = null;
    this.videoElement = null;
    this.containerElement = null;
    this.isRunning = false;
    this.isReady = false;
    this.startPromise = null;
    this.lastVideoTime = -1;
    this.lastInferenceMs = 0;

    this.resetCalibration();
  }

  /** Discards the vertical baseline so it is measured again (1.5 s of visible hand). */
  resetCalibration() {
    this.baselineY = null;
    this.calibrationStartMs = null;
    this.calibrationSum = 0;
    this.calibrationCount = 0;
    this.resetTracking();
  }

  /** Clears the cached result (used when the hand is lost or the camera stops). */
  resetTracking() {
    this.handVisible = false;
    this.normX = 0.5;
    this.smoothX = null;
    this.smoothY = null;
    this.prevRawY = null;
    this.zone = null;
    this.pendingLane = null;
    this.pendingJump = false;
    this.jumpArmed = true;
    this.lastJumpMs = 0;
    this.isDuckGesture = false;
  }

  isCalibrating() {
    return this.isRunning && this.baselineY === null;
  }

  async initialize() {
    if (this.isReady) return true;

    try {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );

      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          delegate: 'GPU'
        },
        runningMode: 'VIDEO',
        numHands: 1
      });

      this.isReady = true;
      return true;
    } catch (err) {
      console.warn('[HandTracker] MediaPipe initialization error (camera disabled or offline):', err);
      this.isReady = false;
      return false;
    }
  }

  /** Safe to call repeatedly: concurrent calls share the same start attempt. */
  startCamera() {
    if (this.isRunning) return Promise.resolve(true);
    if (!this.startPromise) {
      this.startPromise = this.openCamera().finally(() => {
        this.startPromise = null;
      });
    }
    return this.startPromise;
  }

  async openCamera() {
    this.videoElement = document.getElementById('webcam-preview');
    this.containerElement = document.getElementById('webcam-container');

    if (!(await this.initialize())) return false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: 320,
          height: 240,
          frameRate: { ideal: 30, max: 30 },
          facingMode: 'user'
        },
        audio: false
      });

      if (this.videoElement) {
        this.videoElement.srcObject = stream;
        await new Promise((resolve) => {
          this.videoElement.onloadedmetadata = () => {
            this.videoElement.play();
            resolve();
          };
        });
      }

      if (this.containerElement) {
        this.containerElement.style.display = 'block';
      }

      this.resetCalibration();
      this.isRunning = true;
      return true;
    } catch (err) {
      console.warn('[HandTracker] Camera access denied or not available:', err);
      this.isRunning = false;
      return false;
    }
  }

  stopCamera() {
    this.isRunning = false;
    this.resetCalibration();
    if (this.videoElement && this.videoElement.srcObject) {
      const tracks = this.videoElement.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      this.videoElement.srcObject = null;
    }
    if (this.containerElement) {
      this.containerElement.style.display = 'none';
    }
  }

  /**
   * Call once per game frame. Inference is throttled to ~30 Hz; between
   * inferences the cached state is returned.
   * @returns {{ targetLane: (number|null), jump: boolean, duck: boolean }}
   */
  update() {
    if (this.isRunning && this.handLandmarker && this.videoElement) {
      const now = performance.now();

      if (now - this.lastInferenceMs >= HAND_CONTROL.INFERENCE_INTERVAL_MS &&
          this.videoElement.currentTime !== this.lastVideoTime) {
        this.lastInferenceMs = now;
        this.lastVideoTime = this.videoElement.currentTime;

        const results = this.handLandmarker.detectForVideo(this.videoElement, now);
        this.processLandmarks(results.landmarks ? results.landmarks[0] : null, now);
      }
    }

    // Lane changes and jumps are one-shot events; ducking is a held state
    const actions = {
      targetLane: this.pendingLane,
      jump: this.pendingJump,
      duck: this.isDuckGesture
    };
    this.pendingLane = null;
    this.pendingJump = false;
    return actions;
  }

  /** Turns one inference result into lane / jump / duck state. */
  processLandmarks(landmarks, now) {
    if (!landmarks) {
      this.resetTracking();
      return;
    }

    // Hand center: midpoint between wrist (0) and middle finger base (9)
    const rawX = 1 - (landmarks[0].x + landmarks[9].x) / 2; // Mirrored
    const rawY = (landmarks[0].y + landmarks[9].y) / 2;

    const a = HAND_CONTROL.EMA_ALPHA;
    this.smoothX = this.smoothX === null ? rawX : this.smoothX + a * (rawX - this.smoothX);
    this.smoothY = this.smoothY === null ? rawY : this.smoothY + a * (rawY - this.smoothY);

    // Velocity uses the unsmoothed position, otherwise the EMA hides fast flicks
    const velocityY = this.prevRawY === null ? 0 : rawY - this.prevRawY;
    this.prevRawY = rawY;
    this.handVisible = true;

    // Horizontal: map the useful camera area [0.18, 0.82] onto [0, 1]
    const { ACTIVE_MIN, ACTIVE_MAX } = HAND_CONTROL;
    this.normX = clamp01((this.smoothX - ACTIVE_MIN) / (ACTIVE_MAX - ACTIVE_MIN));

    let zone = 0;
    if (this.normX < HAND_CONTROL.LEFT_LIMIT) zone = -1;
    else if (this.normX > HAND_CONTROL.RIGHT_LIMIT) zone = 1;

    // Only report zone changes, so the keyboard / gamepad stay usable
    if (zone !== this.zone) {
      this.zone = zone;
      this.pendingLane = zone;
    }

    // Vertical: needs the baseline first
    if (this.baselineY === null) {
      this.calibrate(rawY, now);
      return;
    }

    const offset = this.smoothY - this.baselineY;
    this.isDuckGesture = offset > HAND_CONTROL.VERTICAL_THRESHOLD;

    // The flick only counts above the baseline, so that returning quickly
    // from a duck does not fire a jump
    const isFlickUp = velocityY < HAND_CONTROL.JUMP_VELOCITY &&
      rawY < this.baselineY - HAND_CONTROL.FLICK_MIN_RISE;
    const isRaised = offset < -HAND_CONTROL.VERTICAL_THRESHOLD;

    if (isRaised || isFlickUp) {
      if (this.jumpArmed && now - this.lastJumpMs > HAND_CONTROL.JUMP_COOLDOWN_MS) {
        this.pendingJump = true;
        this.jumpArmed = false;
        this.lastJumpMs = now;
      }
    } else if (offset > -HAND_CONTROL.FLICK_MIN_RISE) {
      this.jumpArmed = true;
    }
  }

  calibrate(rawY, now) {
    if (this.calibrationStartMs === null) {
      this.calibrationStartMs = now;
    }
    this.calibrationSum += rawY;
    this.calibrationCount++;

    if (now - this.calibrationStartMs >= HAND_CONTROL.CALIBRATION_MS) {
      this.baselineY = this.calibrationSum / this.calibrationCount;
    }
  }
}

// Single shared instance: the model is loaded once and the camera survives scene changes
export const handTracker = new HandTracker();
