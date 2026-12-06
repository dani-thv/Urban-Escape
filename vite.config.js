import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    port: 3000,
    open: true
  },
  build: {
    target: 'esnext'
  },
  worker: {
    // The hand-tracking worker is an ES module (it loads MediaPipe's ESM WASM loader)
    format: 'es'
  }
});
