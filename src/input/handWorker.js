/**
 * Urban Escape - Hand landmark inference off the main thread.
 *
 * Protocol:
 *   main -> { type: 'init', wasmBase, modelPath, delegate: 'CPU' | 'GPU' }
 *   worker -> { type: 'ready', delegate } | { type: 'error', message }
 *   main -> { type: 'frame', bitmap: ImageBitmap, timestamp }   (bitmap is transferred)
 *   worker -> { type: 'result', hand: [x0, y0, x9, y9] | null, timestamp, ms }
 *
 * CPU is the default delegate: the GPU delegate opens its own WebGL context and
 * competes with Phaser's renderer for the GPU, which drops the game's FPS on
 * integrated graphics. The SIMD WASM build on CPU easily keeps up at 15-30 Hz.
 */
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

let landmarker = null;

async function createLandmarker(wasmBase, modelPath, delegate) {
  // `true` = ESM build of the WASM loader, which works inside module workers
  const vision = await FilesetResolver.forVisionTasks(wasmBase, true);
  return HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: modelPath, delegate },
    runningMode: 'VIDEO',
    numHands: 1
  });
}

self.onmessage = async (event) => {
  const msg = event.data;

  if (msg.type === 'init') {
    const preferred = msg.delegate === 'GPU' ? 'GPU' : 'CPU';
    const fallback = preferred === 'GPU' ? 'CPU' : 'GPU';
    try {
      let delegate = preferred;
      try {
        landmarker = await createLandmarker(msg.wasmBase, msg.modelPath, preferred);
      } catch (firstError) {
        delegate = fallback;
        landmarker = await createLandmarker(msg.wasmBase, msg.modelPath, fallback);
      }
      self.postMessage({ type: 'ready', delegate });
    } catch (err) {
      self.postMessage({ type: 'error', message: String((err && err.message) || err) });
    }
    return;
  }

  if (msg.type === 'frame') {
    const bitmap = msg.bitmap;
    let hand = null;
    const t0 = performance.now();
    try {
      if (landmarker) {
        const results = landmarker.detectForVideo(bitmap, msg.timestamp);
        const lm = results.landmarks && results.landmarks[0];
        if (lm) hand = [lm[0].x, lm[0].y, lm[9].x, lm[9].y];
      }
    } catch (err) {
      // A bad frame should not kill the worker
    } finally {
      bitmap.close();
    }
    self.postMessage({ type: 'result', hand, timestamp: msg.timestamp, ms: performance.now() - t0 });
  }
};
