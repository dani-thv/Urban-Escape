import { ASSET_KEYS, GAME_CONSTANTS } from '../config/GameConfig.js';

export class AudioManager {
  constructor(scene) {
    this.scene = scene;
    this.audioContext = null;
    this.hasPhaserAudio = false;

    // Footsteps interval tracking
    this.stepTimer = 0;
    this.baseStepInterval = 0.45; // Seconds at base speed

    // Web Audio synthesizer nodes for procedural growl loop
    this.growlOsc = null;
    this.growlGain = null;
    this.growlMod = null;
    this.isSynthesizingGrowl = false;

    this.initAudio();
  }

  initAudio() {
    // Check if real sound assets are available in Phaser cache
    const testKey = ASSET_KEYS.AUDIO.HIT;
    this.hasPhaserAudio = this.scene.cache.audio.has(testKey);

    // Initialize Web Audio context as fallback/synthesizer
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.audioContext = new AudioCtx();
      }
    } catch (e) {
      console.warn('[AudioManager] Web Audio API not supported:', e);
    }
  }

  ensureAudioContext() {
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume().catch(() => {});
    }
  }

  startAmbient() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.GROWL)) {
      if (!this.growlSound) {
        this.growlSound = this.scene.sound.add(ASSET_KEYS.AUDIO.GROWL, {
          loop: true,
          volume: 0.1
        });
        this.growlSound.play();
      }
    } else {
      this.startSynthesizedGrowl();
    }
  }

  stopAmbient() {
    if (this.growlSound) {
      this.growlSound.stop();
      this.growlSound.destroy();
      this.growlSound = null;
    }
    this.stopSynthesizedGrowl();
  }

  startSynthesizedGrowl() {
    if (!this.audioContext || this.isSynthesizingGrowl) return;

    try {
      this.isSynthesizingGrowl = true;
      const t = this.audioContext.currentTime;

      // Sub-bass oscillator
      this.growlOsc = this.audioContext.createOscillator();
      this.growlOsc.type = 'sawtooth';
      this.growlOsc.frequency.setValueAtTime(55, t); // Low rumble A1

      // Frequency modulator for guttural menacing pulsation
      this.growlMod = this.audioContext.createOscillator();
      this.growlMod.type = 'sine';
      this.growlMod.frequency.setValueAtTime(4.5, t); // 4.5 Hz throbbing

      const modGain = this.audioContext.createGain();
      modGain.gain.setValueAtTime(18, t);

      this.growlMod.connect(modGain);
      modGain.connect(this.growlOsc.frequency);

      // Low pass filter to make it dark and muffled in distance
      this.growlFilter = this.audioContext.createBiquadFilter();
      this.growlFilter.type = 'lowpass';
      this.growlFilter.frequency.setValueAtTime(140, t);

      // Volume gain node
      this.growlGain = this.audioContext.createGain();
      this.growlGain.gain.setValueAtTime(0.01, t);

      this.growlOsc.connect(this.growlFilter);
      this.growlFilter.connect(this.growlGain);
      this.growlGain.connect(this.audioContext.destination);

      this.growlOsc.start();
      this.growlMod.start();
    } catch (e) {
      console.warn('[AudioManager] Synthesized growl start error:', e);
    }
  }

  stopSynthesizedGrowl() {
    this.isSynthesizingGrowl = false;
    try {
      if (this.growlOsc) {
        this.growlOsc.stop();
        this.growlOsc.disconnect();
        this.growlOsc = null;
      }
      if (this.growlMod) {
        this.growlMod.stop();
        this.growlMod.disconnect();
        this.growlMod = null;
      }
    } catch (e) {
      // Ignored
    }
  }

  update(deltaSeconds, playerSpeed, monsterDistance) {
    this.ensureAudioContext();

    // 1. Reactive Monster Volume & Pitch based on proximity (monsterDistance: 100 max -> 0 caught)
    const dangerRatio = Phaser.Math.Clamp(1 - (monsterDistance / GAME_CONSTANTS.MAX_MONSTER_DISTANCE), 0, 1);

    if (this.growlSound) {
      // Scale volume from 0.05 to 0.95
      this.growlSound.setVolume(Phaser.Math.Linear(0.05, 0.95, dangerRatio));
      this.growlSound.setRate(Phaser.Math.Linear(0.85, 1.35, dangerRatio));
    } else if (this.growlGain && this.audioContext) {
      const targetGain = Phaser.Math.Linear(0.02, 0.40, Math.pow(dangerRatio, 1.5));
      this.growlGain.gain.setTargetAtTime(targetGain, this.audioContext.currentTime, 0.1);

      if (this.growlFilter) {
        const filterFreq = Phaser.Math.Linear(120, 480, dangerRatio);
        this.growlFilter.frequency.setTargetAtTime(filterFreq, this.audioContext.currentTime, 0.1);
      }
    }

    // 2. Reactive Footsteps rhythmic playback
    const speedRatio = playerSpeed / GAME_CONSTANTS.BASE_SPEED;
    const stepInterval = this.baseStepInterval / speedRatio;

    this.stepTimer -= deltaSeconds;
    if (this.stepTimer <= 0) {
      this.playStep(speedRatio);
      this.stepTimer = stepInterval;
    }
  }

  playStep(speedRatio = 1.0) {
    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.STEPS)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.STEPS, {
        volume: 0.28,
        rate: Phaser.Math.Clamp(speedRatio, 0.8, 1.8)
      });
      return;
    }

    if (!this.audioContext) return;
    try {
      const t = this.audioContext.currentTime;
      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110 * speedRatio, t);
      osc.frequency.exponentialRampToValueAtTime(35, t + 0.08);

      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

      osc.connect(gain);
      gain.connect(this.audioContext.destination);

      osc.start(t);
      osc.stop(t + 0.09);
    } catch (e) {
      // Ignored
    }
  }

  playHit() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.HIT)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.HIT, { volume: 0.8 });
      return;
    }

    if (!this.audioContext) return;
    try {
      const t = this.audioContext.currentTime;
      // White noise punch + square drop
      const bufferSize = this.audioContext.sampleRate * 0.25;
      const buffer = this.audioContext.createBuffer(1, bufferSize, this.audioContext.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = this.audioContext.createBufferSource();
      noise.buffer = buffer;

      const filter = this.audioContext.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, t);
      filter.frequency.exponentialRampToValueAtTime(80, t + 0.22);

      const gain = this.audioContext.createGain();
      gain.gain.setValueAtTime(0.45, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.24);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.audioContext.destination);

      noise.start(t);
    } catch (e) {
      console.warn(e);
    }
  }

  playHeal() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.HEAL)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.HEAL, { volume: 0.7 });
      return;
    }

    if (!this.audioContext) return;
    try {
      const t = this.audioContext.currentTime;
      // Upward arpeggio notes (F#4, A#4, C#5, F#5)
      const freqs = [370, 466, 554, 740];
      freqs.forEach((freq, idx) => {
        const osc = this.audioContext.createOscillator();
        const gain = this.audioContext.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t + idx * 0.05);

        gain.gain.setValueAtTime(0.2, t + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.05 + 0.22);

        osc.connect(gain);
        gain.connect(this.audioContext.destination);

        osc.start(t + idx * 0.05);
        osc.stop(t + idx * 0.05 + 0.23);
      });
    } catch (e) {
      console.warn(e);
    }
  }

  playShortcut() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.SHORTCUT)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.SHORTCUT, { volume: 0.75 });
      return;
    }

    if (!this.audioContext) return;
    try {
      const t = this.audioContext.currentTime;
      // High-tech sci-fi sweep
      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(300, t);
      osc.frequency.exponentialRampToValueAtTime(1400, t + 0.35);

      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.4);

      osc.connect(gain);
      gain.connect(this.audioContext.destination);

      osc.start(t);
      osc.stop(t + 0.42);
    } catch (e) {
      console.warn(e);
    }
  }

  playClawCatch() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.CLAW_CATCH)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.CLAW_CATCH, { volume: 1.0 });
      return;
    }

    if (!this.audioContext) return;
    try {
      const t = this.audioContext.currentTime;
      // Low sinister boom + screech
      const boom = this.audioContext.createOscillator();
      const boomGain = this.audioContext.createGain();

      boom.type = 'triangle';
      boom.frequency.setValueAtTime(160, t);
      boom.frequency.exponentialRampToValueAtTime(25, t + 0.6);

      boomGain.gain.setValueAtTime(0.7, t);
      boomGain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);

      boom.connect(boomGain);
      boomGain.connect(this.audioContext.destination);

      boom.start(t);
      boom.stop(t + 0.7);

      // Harsh dissonance
      const scream = this.audioContext.createOscillator();
      const screamGain = this.audioContext.createGain();
      scream.type = 'sawtooth';
      scream.frequency.setValueAtTime(450, t);
      scream.frequency.linearRampToValueAtTime(200, t + 0.5);

      screamGain.gain.setValueAtTime(0.4, t);
      screamGain.gain.exponentialRampToValueAtTime(0.01, t + 0.5);

      scream.connect(screamGain);
      screamGain.connect(this.audioContext.destination);

      scream.start(t);
      scream.stop(t + 0.55);
    } catch (e) {
      console.warn(e);
    }
  }

  destroy() {
    this.stopAmbient();
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
  }
}
