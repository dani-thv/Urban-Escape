import Phaser from 'phaser';
import { ASSET_KEYS, GAME_CONSTANTS } from '../config/GameConfig.js';
import { settings } from '../config/Settings.js';

/**
 * One AudioContext for the whole game. Browsers limit how many contexts can
 * exist, and creating one per scene leaked a context on every menu visit.
 * Routing: sources -> musicBus / sfxBus -> master -> destination.
 */
const shared = {
  ctx: null,
  master: null,
  musicBus: null,
  sfxBus: null,
  noiseBuffer: null
};

function applyVolumes() {
  if (!shared.ctx) return;
  const t = shared.ctx.currentTime;
  shared.master.gain.setTargetAtTime(settings.get('masterVolume'), t, 0.02);
  shared.musicBus.gain.setTargetAtTime(settings.get('musicVolume'), t, 0.02);
  shared.sfxBus.gain.setTargetAtTime(settings.get('sfxVolume'), t, 0.02);
}

function getSharedAudio() {
  if (shared.ctx) return shared;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return shared;
    const ctx = new AudioCtx();
    shared.ctx = ctx;
    shared.master = ctx.createGain();
    shared.musicBus = ctx.createGain();
    shared.sfxBus = ctx.createGain();
    shared.musicBus.connect(shared.master);
    shared.sfxBus.connect(shared.master);
    shared.master.connect(ctx.destination);

    // White noise used by the hit sound, generated once
    const size = Math.floor(ctx.sampleRate * 0.25);
    shared.noiseBuffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = shared.noiseBuffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;

    applyVolumes();
    settings.onChange((key) => {
      if (key === 'masterVolume' || key === 'musicVolume' || key === 'sfxVolume') applyVolumes();
    });
  } catch (e) {
    console.warn('[AudioManager] Web Audio API not supported:', e);
  }
  return shared;
}

export class AudioManager {
  constructor(scene) {
    this.scene = scene;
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

  get audioContext() {
    return shared.ctx;
  }

  initAudio() {
    // Check if real sound assets are available in Phaser cache
    this.hasPhaserAudio = this.scene.cache.audio.has(ASSET_KEYS.AUDIO.HIT);
    getSharedAudio();
  }

  /** Phaser sounds go through Phaser's own mixer, so scale them by hand. */
  sfxVolume(base) {
    return base * settings.get('masterVolume') * settings.get('sfxVolume');
  }

  musicVolume(base) {
    return base * settings.get('masterVolume') * settings.get('musicVolume');
  }

  ensureAudioContext() {
    const ctx = shared.ctx;
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  startAmbient() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.GROWL)) {
      if (!this.growlSound) {
        this.growlSound = this.scene.sound.add(ASSET_KEYS.AUDIO.GROWL, {
          loop: true,
          volume: this.musicVolume(0.1)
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

  /** Silences the growl without tearing it down (used by the pause menu). */
  setAmbientPaused(paused) {
    if (this.growlSound) {
      if (paused) this.growlSound.pause();
      else this.growlSound.resume();
    }
    if (this.growlGain && shared.ctx) {
      this.growlGain.gain.setTargetAtTime(paused ? 0 : 0.02, shared.ctx.currentTime, 0.05);
    }
  }

  startSynthesizedGrowl() {
    const ctx = shared.ctx;
    if (!ctx || this.isSynthesizingGrowl) return;

    try {
      this.isSynthesizingGrowl = true;
      const t = ctx.currentTime;

      // Sub-bass oscillator
      this.growlOsc = ctx.createOscillator();
      this.growlOsc.type = 'sawtooth';
      this.growlOsc.frequency.setValueAtTime(55, t); // Low rumble A1

      // Frequency modulator for guttural menacing pulsation
      this.growlMod = ctx.createOscillator();
      this.growlMod.type = 'sine';
      this.growlMod.frequency.setValueAtTime(4.5, t); // 4.5 Hz throbbing

      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(18, t);

      this.growlMod.connect(modGain);
      modGain.connect(this.growlOsc.frequency);

      // Low pass filter to make it dark and muffled in distance
      this.growlFilter = ctx.createBiquadFilter();
      this.growlFilter.type = 'lowpass';
      this.growlFilter.frequency.setValueAtTime(140, t);

      // Volume gain node
      this.growlGain = ctx.createGain();
      this.growlGain.gain.setValueAtTime(0.01, t);

      this.growlOsc.connect(this.growlFilter);
      this.growlFilter.connect(this.growlGain);
      this.growlGain.connect(shared.musicBus);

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
      if (this.growlGain) {
        this.growlGain.disconnect();
        this.growlGain = null;
      }
      this.growlFilter = null;
    } catch (e) {
      // Ignored
    }
  }

  update(deltaSeconds, playerSpeed, monsterDistance) {
    const ctx = shared.ctx;

    // 1. Reactive Monster Volume & Pitch based on proximity (monsterDistance: 100 max -> 0 caught)
    const dangerRatio = Phaser.Math.Clamp(1 - (monsterDistance / GAME_CONSTANTS.MAX_MONSTER_DISTANCE), 0, 1);

    if (this.growlSound) {
      this.growlSound.setVolume(this.musicVolume(Phaser.Math.Linear(0.05, 0.95, dangerRatio)));
      this.growlSound.setRate(Phaser.Math.Linear(0.85, 1.35, dangerRatio));
    } else if (this.growlGain && ctx) {
      const targetGain = Phaser.Math.Linear(0.02, 0.40, Math.pow(dangerRatio, 1.5));
      this.growlGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.1);

      if (this.growlFilter) {
        const filterFreq = Phaser.Math.Linear(120, 480, dangerRatio);
        this.growlFilter.frequency.setTargetAtTime(filterFreq, ctx.currentTime, 0.1);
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
        volume: this.sfxVolume(0.28),
        rate: Phaser.Math.Clamp(speedRatio, 0.8, 1.8)
      });
      return;
    }

    const ctx = shared.ctx;
    if (!ctx || ctx.state !== 'running') return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110 * speedRatio, t);
      osc.frequency.exponentialRampToValueAtTime(35, t + 0.08);

      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

      osc.connect(gain);
      gain.connect(shared.sfxBus);

      osc.start(t);
      osc.stop(t + 0.09);
    } catch (e) {
      // Ignored
    }
  }

  playHit() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.HIT)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.HIT, { volume: this.sfxVolume(0.8) });
      return;
    }

    const ctx = shared.ctx;
    if (!ctx || !shared.noiseBuffer) return;
    try {
      const t = ctx.currentTime;
      const noise = ctx.createBufferSource();
      noise.buffer = shared.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, t);
      filter.frequency.exponentialRampToValueAtTime(80, t + 0.22);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.45, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.24);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(shared.sfxBus);

      noise.start(t);
    } catch (e) {
      console.warn(e);
    }
  }

  playHeal() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.HEAL)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.HEAL, { volume: this.sfxVolume(0.7) });
      return;
    }

    const ctx = shared.ctx;
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      // Upward arpeggio notes (F#4, A#4, C#5, F#5)
      const freqs = [370, 466, 554, 740];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t + idx * 0.05);

        gain.gain.setValueAtTime(0.2, t + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.05 + 0.22);

        osc.connect(gain);
        gain.connect(shared.sfxBus);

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
      this.scene.sound.play(ASSET_KEYS.AUDIO.SHORTCUT, { volume: this.sfxVolume(0.75) });
      return;
    }

    const ctx = shared.ctx;
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      // High-tech sci-fi sweep
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(300, t);
      osc.frequency.exponentialRampToValueAtTime(1400, t + 0.35);

      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.4);

      osc.connect(gain);
      gain.connect(shared.sfxBus);

      osc.start(t);
      osc.stop(t + 0.42);
    } catch (e) {
      console.warn(e);
    }
  }

  /** Short soft tick for menu navigation. */
  playUiMove() {
    this.ensureAudioContext();
    const ctx = shared.ctx;
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(660, t);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain);
      gain.connect(shared.sfxBus);
      osc.start(t);
      osc.stop(t + 0.06);
    } catch (e) {
      // Ignored
    }
  }

  playClawCatch() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.CLAW_CATCH)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.CLAW_CATCH, { volume: this.sfxVolume(1.0) });
      return;
    }

    const ctx = shared.ctx;
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      // Low sinister boom + screech
      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();

      boom.type = 'triangle';
      boom.frequency.setValueAtTime(160, t);
      boom.frequency.exponentialRampToValueAtTime(25, t + 0.6);

      boomGain.gain.setValueAtTime(0.7, t);
      boomGain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);

      boom.connect(boomGain);
      boomGain.connect(shared.sfxBus);

      boom.start(t);
      boom.stop(t + 0.7);

      // Harsh dissonance
      const scream = ctx.createOscillator();
      const screamGain = ctx.createGain();
      scream.type = 'sawtooth';
      scream.frequency.setValueAtTime(450, t);
      scream.frequency.linearRampToValueAtTime(200, t + 0.5);

      screamGain.gain.setValueAtTime(0.4, t);
      screamGain.gain.exponentialRampToValueAtTime(0.01, t + 0.5);

      scream.connect(screamGain);
      screamGain.connect(shared.sfxBus);

      scream.start(t);
      scream.stop(t + 0.55);
    } catch (e) {
      console.warn(e);
    }
  }

  /** Stops this scene's sounds. The shared AudioContext stays alive for the next scene. */
  destroy() {
    this.stopAmbient();
  }
}
