/**
 * Urban Escape - HandTracker (Modular MediaPipe Vision Integration)
 * Integrates @mediapipe/tasks-vision for optional webcam gesture control.
 */
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export class HandTracker {
  constructor() {
    this.handLandmarker = null;
    this.videoElement = null;
    this.containerElement = null;
    this.isRunning = false;
    this.isReady = false;
    this.lastVideoTime = -1;

    // Detected actions state
    this.actions = {
      moveLeft: false,
      moveRight: false,
      jump: false,
      duck: false
    };

    // Tracking history for swipe / delta detection
    this.prevY = null;
    this.prevX = null;
    this.jumpTriggered = false;
    this.leftTriggered = false;
    this.rightTriggered = false;
  }

  async initialize() {
    if (this.isReady) return true;

    try {
      this.videoElement = document.getElementById('webcam-preview');
      this.containerElement = document.getElementById('webcam-container');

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

  async startCamera() {
    if (!this.isReady) {
      const ok = await this.initialize();
      if (!ok) return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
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
    if (this.videoElement && this.videoElement.srcObject) {
      const tracks = this.videoElement.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      this.videoElement.srcObject = null;
    }
    if (this.containerElement) {
      this.containerElement.style.display = 'none';
    }
  }

  toggle() {
    if (this.isRunning) {
      this.stopCamera();
      return false;
    } else {
      return this.startCamera();
    }
  }

  update() {
    // Reset momentary actions
    this.actions.moveLeft = false;
    this.actions.moveRight = false;
    this.actions.jump = false;
    this.actions.duck = false;

    if (!this.isRunning || !this.handLandmarker || !this.videoElement) {
      return this.actions;
    }

    if (this.videoElement.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.videoElement.currentTime;
      const startTimeMs = performance.now();
      const results = this.handLandmarker.detectForVideo(this.videoElement, startTimeMs);

      if (results.landmarks && results.landmarks.length > 0) {
        const landmarks = results.landmarks[0];
        // Landmark 9: Middle finger MCP (palm center anchor)
        // Landmark 8: Index fingertip
        // Landmark 0: Wrist
        const wrist = landmarks[0];
        const indexTip = landmarks[8];
        const palmX = 1.0 - landmarks[9].x; // Inverted for mirror view
        const palmY = landmarks[9].y;

        // Lane steering based on horizontal palm position (Left < 0.38, Right > 0.62)
        if (palmX < 0.38) {
          if (!this.leftTriggered) {
            this.actions.moveLeft = true;
            this.leftTriggered = true;
          }
        } else if (palmX > 0.62) {
          if (!this.rightTriggered) {
            this.actions.moveRight = true;
            this.rightTriggered = true;
          }
        } else {
          this.leftTriggered = false;
          this.rightTriggered = false;
        }

        // Jump gesture: High hand position or index pointing up
        if (palmY < 0.35 || (indexTip.y < wrist.y - 0.28)) {
          if (!this.jumpTriggered) {
            this.actions.jump = true;
            this.jumpTriggered = true;
          }
        } else {
          this.jumpTriggered = false;
        }

        // Duck gesture: Low hand position
        if (palmY > 0.70) {
          this.actions.duck = true;
        }
      } else {
        this.leftTriggered = false;
        this.rightTriggered = false;
        this.jumpTriggered = false;
      }
    }

    return this.actions;
  }

  getActions() {
    return this.actions;
  }
}
