/**
 * Urban Escape - HandTracker (Modular MediaPipe Vision Integration)
 * Integrates @mediapipe/tasks-vision for optional webcam gesture control.
 *
 * What the camera reads: MediaPipe Hand Landmarker finds 21 points of one hand.
 * Only the hand center is used (midpoint between the wrist and the base of the
 * middle finger):
 *   - Horizontal position -> lane (left / center / right zones, mirrored image)
 *   - Vertical position relative to a calibrated baseline -> jump (up) / duck (down)
 *
 * Performance: inference runs in a Web Worker (CPU delegate by default, so it
 * does not compete with Phaser for the GPU) on downscaled frames.
 */
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HAND_CONTROL } from '../config/GameConfig.js';
import { settings } from '../config/Settings.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Pinned to the installed @mediapipe/tasks-vision version (a mismatched
// "@latest" WASM can break or slow down the JS bindings)
const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const MODEL_PATH = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Frames are shrunk before inference: the model works at ~192-224 px internally
const FRAME_W = 256;
const FRAME_H = 192;

// The main-thread fallback blocks the game while it runs, so keep it slow
const MAIN_THREAD_MAX_HZ = 15;

export class HandTracker {
  constructor() {
    this.handLandmarker = null; // Main-thread fallback
    this.worker = null;         // Preferred: inference in a Web Worker
    this.workerBusy = false;
    this.videoElement = null;
    this.containerElement = null;
    this.overlayCanvas = null;
    this.overlayCtx = null;
    this.indicatorElement = null;
    this.isRunning = false;
    this.isReady = false;
    this.isLoading = false;
    this.initPromise = null;
    this.startPromise = null;
    this.lastVideoTime = -1;
    this.lastInferenceMs = 0;

    // Diagnostics (shown in the HUD when "Mostrar FPS" is on)
    this.mode = 'off';          // 'worker-cpu' | 'worker-gpu' | 'main-gpu' | 'off'
    this.avgInferenceMs = 0;

    this.resetCalibration();

    // Restart the worker with the new delegate when the player changes it
    settings.onChange((key, value) => {
      if (key !== 'handDelegate' || !this.isReady || !this.worker) return;
      const current = this.mode === 'worker-gpu' ? 'GPU' : 'CPU';
      if (value !== current) this.reloadModel();
    });
  }

  get inferenceIntervalMs() {
    let hz = settings.get('handRateHz');
    if (!this.worker) hz = Math.min(hz, MAIN_THREAD_MAX_HZ);
    // Small tolerance so a 30 Hz camera is not skipped because of frame jitter
    return 1000 / hz - 1.5;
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

  /**
   * Loads the model once (worker first, main thread as fallback). Concurrent calls
   * share the attempt. Safe to call early (the menu preloads it in the background).
   */
  initialize() {
    if (this.isReady) return Promise.resolve(true);
    if (!this.initPromise) {
      this.isLoading = true;
      this.initPromise = (async () => {
        this.isReady = (await this.initWorker()) || (await this.initMainThread());
        return this.isReady;
      })().finally(() => {
        this.initPromise = null;
        this.isLoading = false;
      });
    }
    return this.initPromise;
  }

  /** Loads the model again (after changing the CPU / GPU setting). */
  async reloadModel() {
    if (this.initPromise) await this.initPromise;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.handLandmarker = null;
    this.workerBusy = false;
    this.isReady = false;
    this.mode = 'off';
    await this.initialize();
  }

  async initWorker() {
    if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return false;
    try {
      const worker = new Worker(new URL('./handWorker.js', import.meta.url), { type: 'module' });
      const delegate = await new Promise((resolve) => {
        const timeout = setTimeout(() => resolve(null), 30000);
        worker.onmessage = (e) => {
          if (e.data.type === 'ready' || e.data.type === 'error') {
            clearTimeout(timeout);
            if (e.data.type === 'error') console.warn('[HandTracker] Worker init error:', e.data.message);
            resolve(e.data.type === 'ready' ? e.data.delegate : null);
          }
        };
        worker.onerror = (e) => {
          clearTimeout(timeout);
          console.warn('[HandTracker] Worker failed to load:', e.message || e);
          resolve(null);
        };
        worker.postMessage({
          type: 'init',
          wasmBase: WASM_BASE,
          modelPath: MODEL_PATH,
          delegate: settings.get('handDelegate')
        });
      });

      if (!delegate) {
        worker.terminate();
        return false;
      }

      worker.onmessage = (e) => {
        if (e.data.type !== 'result') return;
        this.workerBusy = false;
        this.recordInference(e.data.ms);
        if (this.isRunning) this.processLandmarks(e.data.hand, performance.now());
      };
      worker.onerror = null;
      this.worker = worker;
      this.mode = delegate === 'GPU' ? 'worker-gpu' : 'worker-cpu';
      console.info(`[HandTracker] Inference in Web Worker (${delegate})`);
      return true;
    } catch (err) {
      console.warn('[HandTracker] Web Worker unavailable, using main thread:', err);
      return false;
    }
  }

  async initMainThread() {
    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_BASE);

      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_PATH,
          delegate: 'GPU'
        },
        runningMode: 'VIDEO',
        numHands: 1
      });
      this.mode = 'main-gpu';
      console.warn(`[HandTracker] Fallback: inference on the main thread (max ${MAIN_THREAD_MAX_HZ} Hz). The game may stutter.`);
      return true;
    } catch (err) {
      console.warn('[HandTracker] MediaPipe initialization error (camera disabled or offline):', err);
      return false;
    }
  }

  recordInference(ms) {
    this.avgInferenceMs = this.avgInferenceMs === 0 ? ms : this.avgInferenceMs * 0.9 + ms * 0.1;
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
    this.overlayCanvas = document.getElementById('webcam-overlay');
    this.overlayCtx = this.overlayCanvas ? this.overlayCanvas.getContext('2d') : null;
    this.indicatorElement = document.getElementById('webcam-indicator');

    if (!(await this.initialize())) return false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320 },
          height: { ideal: 240 },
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
      this.drawOverlay();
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
   * Call once per game frame. Inference is throttled (settings.handRateHz);
   * between inferences the cached state is returned.
   * @returns {{ targetLane: (number|null), jump: boolean, duck: boolean }}
   */
  update() {
    const video = this.videoElement;
    if (this.isRunning && video && video.readyState >= 2) {
      const now = performance.now();

      if (now - this.lastInferenceMs >= this.inferenceIntervalMs &&
          video.currentTime !== this.lastVideoTime) {
        if (this.worker) {
          // Back-pressure: never queue frames while the worker is still busy
          if (!this.workerBusy) {
            this.lastInferenceMs = now;
            this.lastVideoTime = video.currentTime;
            this.sendFrameToWorker(video, now);
          }
        } else if (this.handLandmarker) {
          this.lastInferenceMs = now;
          this.lastVideoTime = video.currentTime;
          const t0 = performance.now();
          const results = this.handLandmarker.detectForVideo(video, now);
          this.recordInference(performance.now() - t0);
          const lm = results.landmarks && results.landmarks[0];
          this.processLandmarks(lm ? [lm[0].x, lm[0].y, lm[9].x, lm[9].y] : null, now);
        }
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

  sendFrameToWorker(video, timestamp) {
    this.workerBusy = true;
    // Downscaled copy: far less data to copy and transfer than the full frame
    createImageBitmap(video, { resizeWidth: FRAME_W, resizeHeight: FRAME_H, resizeQuality: 'low' })
      .then((bitmap) => {
        if (!this.worker) {
          bitmap.close();
          this.workerBusy = false;
          return;
        }
        this.worker.postMessage({ type: 'frame', bitmap, timestamp }, [bitmap]);
      })
      .catch(() => {
        this.workerBusy = false;
      });
  }

  /**
   * Turns one inference result into lane / jump / duck state.
   * @param {number[]|null} hand - [wristX, wristY, middleBaseX, middleBaseY] (normalized), or null
   */
  processLandmarks(hand, now) {
    if (!hand) {
      this.resetTracking();
      this.drawOverlay();
      return;
    }

    // Hand center: midpoint between wrist (0) and middle finger base (9)
    const rawX = 1 - (hand[0] + hand[2]) / 2; // Mirrored
    const rawY = (hand[1] + hand[3]) / 2;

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

    const zone = this.computeZone(this.normX);

    // Only report zone changes, so the keyboard / gamepad stay usable
    if (zone !== this.zone) {
      this.zone = zone;
      this.pendingLane = zone;
    }

    // Vertical: needs the baseline first
    if (this.baselineY === null) {
      this.calibrate(rawY, now);
      this.drawOverlay();
      return;
    }

    const threshold = settings.get('handSensitivity');
    const offset = this.smoothY - this.baselineY;
    this.isDuckGesture = offset > threshold;

    // The flick only counts above the baseline, so that returning quickly
    // from a duck does not fire a jump
    const isFlickUp = velocityY < HAND_CONTROL.JUMP_VELOCITY &&
      rawY < this.baselineY - HAND_CONTROL.FLICK_MIN_RISE;
    const isRaised = offset < -threshold;

    if (isRaised || isFlickUp) {
      if (this.jumpArmed && now - this.lastJumpMs > HAND_CONTROL.JUMP_COOLDOWN_MS) {
        this.pendingJump = true;
        this.jumpArmed = false;
        this.lastJumpMs = now;
      }
    } else if (offset > -HAND_CONTROL.FLICK_MIN_RISE) {
      this.jumpArmed = true;
    }

    this.drawOverlay();
  }

  /**
   * Lane zone with hysteresis: the hand has to cross a boundary by a margin
   * before the lane changes, so the lane does not flicker at the edges.
   */
  computeZone(x) {
    const { LEFT_LIMIT, RIGHT_LIMIT, ZONE_HYSTERESIS: h } = HAND_CONTROL;
    const current = this.zone;

    if (current === -1) {
      if (x < LEFT_LIMIT + h) return -1;
    } else if (current === 1) {
      if (x > RIGHT_LIMIT - h) return 1;
    } else if (current === 0) {
      if (x >= LEFT_LIMIT - h && x <= RIGHT_LIMIT + h) return 0;
    }

    if (x < LEFT_LIMIT) return -1;
    if (x > RIGHT_LIMIT) return 1;
    return 0;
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

  /**
   * Guide drawn over the webcam preview: lane zones, calibration baseline,
   * jump / duck bands and the detected hand. Only redrawn when a result arrives.
   * The canvas is not mirrored: hand coordinates are already mirrored.
   */
  drawOverlay() {
    const ctx = this.overlayCtx;
    if (!ctx) return;
    const canvas = this.overlayCanvas;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Lane zone boundaries (normalized X -> preview X)
    const { ACTIVE_MIN, ACTIVE_MAX, LEFT_LIMIT, RIGHT_LIMIT } = HAND_CONTROL;
    const toX = (n) => (ACTIVE_MIN + n * (ACTIVE_MAX - ACTIVE_MIN)) * w;

    // Zone highlight
    if (this.handVisible && this.zone !== null) {
      const edges = [toX(0), toX(LEFT_LIMIT), toX(RIGHT_LIMIT), toX(1)];
      const i = this.zone + 1;
      ctx.fillStyle = 'rgba(46, 196, 182, 0.18)';
      ctx.fillRect(edges[i], 0, edges[i + 1] - edges[i], h);
    }

    ctx.strokeStyle = 'rgba(46, 196, 182, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    for (const n of [LEFT_LIMIT, RIGHT_LIMIT]) {
      ctx.beginPath();
      ctx.moveTo(toX(n), 0);
      ctx.lineTo(toX(n), h);
      ctx.stroke();
    }

    // Baseline and jump / duck thresholds
    if (this.baselineY !== null) {
      const t = settings.get('handSensitivity');
      const lines = [
        { y: this.baselineY - t, color: 'rgba(82, 183, 136, 0.95)' },  // Above: jump
        { y: this.baselineY, color: 'rgba(244, 162, 97, 0.95)' },      // Baseline
        { y: this.baselineY + t, color: 'rgba(230, 57, 70, 0.95)' }    // Below: duck
      ];
      for (const line of lines) {
        ctx.strokeStyle = line.color;
        ctx.beginPath();
        ctx.moveTo(0, line.y * h);
        ctx.lineTo(w, line.y * h);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.font = 'bold 10px sans-serif';
      ctx.fillStyle = 'rgba(82, 183, 136, 1)';
      ctx.fillText('SALTAR', 4, Math.max(10, (this.baselineY - t) * h - 3));
      ctx.fillStyle = 'rgba(230, 57, 70, 1)';
      ctx.fillText('AGACHAR', 4, Math.min(h - 18, (this.baselineY + t) * h + 11));
    }
    ctx.setLineDash([]);

    // Hand position
    if (this.handVisible && this.smoothX !== null) {
      ctx.fillStyle = this.isDuckGesture ? '#E63946' : '#2EC4B6';
      ctx.strokeStyle = '#0D1117';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.smoothX * w, this.smoothY * h, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Status text
    if (this.indicatorElement) {
      let text = 'Muestra tu mano';
      if (this.handVisible) {
        text = this.baselineY === null ? 'Calibrando... mano quieta' : 'Mano detectada';
      }
      if (this.indicatorElement.textContent !== text) this.indicatorElement.textContent = text;
    }
  }
}

// Single shared instance: the model is loaded once and the camera survives scene changes
export const handTracker = new HandTracker();
