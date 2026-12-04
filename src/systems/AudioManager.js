import Phaser from 'phaser';
import { ASSET_KEYS, GAME_CONSTANTS } from '../config/GameConfig.js';
import { settings } from '../config/Settings.js';

/**
 * One AudioContext for the whole game. Browsers limit how many contexts can
 * exist, and creating one per scene leaked a context on every menu visit.
 * Routing: sources -> musicBus / sfxBus -> master -> destination.
 */
const SFX_TRIM = 0.52;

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
  shared.sfxBus.gain.setTargetAtTime(settings.get('sfxVolume') * SFX_TRIM, t, 0.02);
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
    return base * settings.get('masterVolume') * settings.get('sfxVolume') * SFX_TRIM;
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

  startMusic(theme) {
    const ctx = shared.ctx;
    if (!ctx || this.musicTimer) return;
    this.ensureAudioContext();

    const running = theme === 'run';
    const underground = theme === 'underground';
    const boss = theme === 'boss';
    const seconds = boss ? 0.31 : underground ? 0.27 : running ? 0.135 : 0.23;
    const score = ctx.createGain();
    const quiet = ctx.createGain();
    const pursuit = ctx.createGain();
    this.scoreLevel = running ? 0.63 : underground ? 0.60 : 0.49;
    score.gain.value = this.scoreLevel;
    pursuit.gain.value = 0;
    quiet.connect(score);
    pursuit.connect(score);
    score.connect(shared.musicBus);
    this.scoreBus = score;
    this.quietBus = quiet;
    this.pursuitBus = pursuit;
    this.pursuitMix = 0;
    let step = 0;
    let next = ctx.currentTime + 0.04;

    const note = (output, pitch, shape, time, length, volume, cents = 0, attack = 0.009) => {
      const oscillator = ctx.createOscillator();
      const envelope = ctx.createGain();
      oscillator.type = shape;
      oscillator.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
      oscillator.detune.value = cents;
      envelope.gain.setValueAtTime(0.001, time);
      envelope.gain.linearRampToValueAtTime(volume, time + attack);
      envelope.gain.exponentialRampToValueAtTime(0.001, time + length);
      oscillator.connect(envelope).connect(output);
      oscillator.start(time);
      oscillator.stop(time + length);
    };

    const roots = [33, 33, 36, 32, 33, 39, 35, 32];
    const menuNotes = [69, null, 72, null, 75, 71, null, 64, null, 68, 62, null, 63, null, 70, 58];
    const streetRoots = [33, 33, 29, 29, 36, 35, 32, 32, 33, 33, 38, 38, 34, 34, 32, 32];
    const streetMotifs = [
      [[3, 64], [10, 63]], [[5, 57]], [[2, 60], [13, 61]], [[8, 56]],
      [[0, 63], [11, 67]], [[4, 61], [13, 54]], [[3, 56], [9, 59]], [[12, 51]],
      [[2, 64], [9, 63], [14, 57]], [[6, 65]], [[1, 62], [12, 61]], [[7, 55]],
      [[2, 58], [10, 60]], [[4, 66], [11, 65]], [[1, 56], [13, 51]], [[8, 52]]
    ];

    const schedule = () => {
      if (ctx.state !== 'running' || this.musicPaused) return;
      next = Math.max(next, ctx.currentTime + 0.015);
      while (next < ctx.currentTime + 0.12) {
        const beat = step % 8;
        const root = roots[Math.floor(step / 8) % roots.length];
        const pitch = menuNotes[step % menuNotes.length];
        if (boss) {
          const bar = Math.floor(step / 8) % 8;
          const bass = [33, 33, 29, 36, 31, 29, 34, 28][bar];
          const melody = [[12, 19, 17], [15, 14, 12], [19, 21, 17], [14, 19, 15],
            [15, 22, 19], [19, 24, 22], [17, 15, 14], [20, 19, 13]][bar];
          if (beat === 0) {
            note(quiet, bass, 'triangle', next, 2.4, 0.19, -12, 0.35);
            note(quiet, bass + 19, 'sine', next, 2.2, 0.15, 11, 0.48);
            note(quiet, bass + 24, 'triangle', next, 2.2, 0.052, -16, 0.52);
          }
          const index = [1, 4, 6].indexOf(beat);
          if (index >= 0) note(quiet, bass + melody[index] + 12, 'triangle', next, 0.87, 0.14, 5, 0.085);
          if ((this.bossPhase >= 2 && beat === 4) || (this.bossPhase >= 3 && beat === 7)) {
            note(quiet, bass - 12, 'triangle', next, 0.24, 0.23, -38);
          }
        } else if (underground) {
          const bass = [28, 29, 24, 30][Math.floor(step / 8) % 4];
          if (beat === 0) {
            note(quiet, bass, 'triangle', next, 1.83, 0.23, -17, 0.29);
            note(quiet, bass + 13, 'triangle', next, 1.61, 0.075, 22, 0.43);
          }
          if (beat === 3 || beat === 6) note(quiet, bass + 30 - beat, 'square', next, 0.48, 0.048, -31, 0.045);
        } else if (!running) {
          if (beat === 0) note(quiet, root, 'triangle', next, seconds * 3, 0.24);
          if (pitch !== null && beat !== 5) note(quiet, pitch - 12, 'square', next, seconds * 1.3, 0.075, 6);
        } else {
          const bar = Math.floor(step / 16) % streetRoots.length;
          const position = step % 16;
          if (this.pursuitMix < 0.99) {
            if (position === 0) {
              note(quiet, streetRoots[bar], 'triangle', next, 1.7, 0.21, -8, 0.17);
              note(quiet, streetRoots[bar] + (bar % 4 === 3 ? 13 : 19), 'triangle', next, 1.42, 0.064, 14, 0.28);
            }
            for (const [onset, tone] of streetMotifs[bar]) {
              if (position === onset) note(quiet, tone, 'square', next, 0.35, 0.046, bar % 2 ? -22 : 11, 0.025);
              if (position === onset + 2) note(quiet, tone, 'triangle', next, 0.21, 0.035, -19);
            }
          }
          if (this.pursuitMix > 0) {
            const streetRoot = streetRoots[bar];
            if (beat % 2 === 0) {
              note(pursuit, streetRoot, 'triangle', next, seconds * 1.45, 0.24, -8);
            }
            if (beat === 0) {
              const interval = bar % 4 === 3 ? 13 : 19;
              note(pursuit, streetRoot + interval, 'triangle', next, seconds * 5, 0.064, 14, 0.09);
            }
            for (const [onset, tone] of streetMotifs[bar]) {
              if (beat === Math.floor(onset / 2)) {
                const offset = onset % 2 * seconds * 0.5;
                note(pursuit, tone, 'square', next + offset, 0.17, 0.061, bar % 2 ? -22 : 11);
              }
              if (beat === Math.floor(onset / 2) + 1) {
                note(pursuit, tone, 'triangle', next, 0.12, 0.038, -19);
              }
            }
            if (beat === 3 || beat === 7) {
              note(pursuit, streetRoot + 12, 'sawtooth', next, 0.085, 0.067, -45);
            }
          }
        }
        step++;
        next += seconds;
      }
    };
    this.musicTimer = window.setInterval(schedule, 35);
  }

  stopMusic() {
    if (!this.musicTimer) return;
    window.clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.scoreBus.disconnect();
    this.quietBus.disconnect();
    this.pursuitBus.disconnect();
    this.scoreBus = null;
    this.quietBus = null;
    this.pursuitBus = null;
  }

  startAmbient(pursuit = true) {
    this.startMusic('run');
    this.ensureAudioContext();
    if (!pursuit) return;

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
    this.stopMusic();
    if (this.growlSound) {
      this.growlSound.stop();
      this.growlSound.destroy();
      this.growlSound = null;
    }
    this.stopSynthesizedGrowl();
  }

  /** Silences the growl without tearing it down (used by the pause menu). */
  setAmbientPaused(paused) {
    this.musicPaused = paused;
    if (paused) this.stopMaskedBreath();
    if (this.scoreBus) {
      shared.ctx && this.scoreBus.gain.cancelScheduledValues(shared.ctx.currentTime);
      this.scoreBus.gain.setTargetAtTime(paused ? 0 : this.scoreLevel, shared.ctx.currentTime, 0.025);
    }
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

  update(deltaSeconds, playerSpeed, monsterDistance, fissureTime = 0) {
    if (fissureTime > 0) {
      this.breathTimer = (this.breathTimer ?? 0) - deltaSeconds;
      if (this.breathTimer <= 0) {
        this.playPanicBreath(fissureTime > 0.45);
        this.breathTimer = fissureTime > 0.45 ? 0.33 : 0.51;
      }
    } else {
      this.breathTimer = 0;
    }
    const ctx = shared.ctx;

    if (this.pursuitBus && ctx) {
      const mix = Phaser.Math.Linear(0, 1, Phaser.Math.Clamp((52 - monsterDistance) / 22, 0, 1));
      const rounded = Math.round(mix * 20) / 20;
      if (rounded !== this.pursuitMix) {
        this.pursuitMix = rounded;
        this.quietBus.gain.setTargetAtTime(1 - rounded, ctx.currentTime, 0.2);
        this.pursuitBus.gain.setTargetAtTime(rounded, ctx.currentTime, 0.2);
      }
    }

    // 1. Reactive Monster Volume & Pitch based on proximity (monsterDistance: 100 max -> 0 caught)
    const dangerRatio = Phaser.Math.Clamp(1 - (monsterDistance / GAME_CONSTANTS.MAX_MONSTER_DISTANCE), 0, 1);

    if (this.growlSound) {
      this.growlSound.setVolume(this.musicVolume(Phaser.Math.Linear(0.05, 0.95, dangerRatio)));
      this.growlSound.setRate(Phaser.Math.Linear(0.85, 1.35, dangerRatio));
    } else if (this.growlGain && ctx) {
      const targetGain = Phaser.Math.Linear(0.008, 0.21, Math.pow(dangerRatio, 1.5));
      this.growlGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.1);

      if (this.growlFilter) {
        const filterFreq = Phaser.Math.Linear(120, 480, dangerRatio);
        this.growlFilter.frequency.setTargetAtTime(filterFreq, ctx.currentTime, 0.1);
      }
    }

    // 2. Reactive Footsteps rhythmic playback
    if (playerSpeed <= 0) return;
    const speedRatio = Math.max(0.1, playerSpeed / GAME_CONSTANTS.BASE_SPEED);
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
      this.scene.sound.play(ASSET_KEYS.AUDIO.HEAL, { volume: this.sfxVolume(0.28) });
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

        gain.gain.setValueAtTime(0.080, t + idx * 0.05);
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
      this.scene.sound.play(ASSET_KEYS.AUDIO.SHORTCUT, { volume: this.sfxVolume(0.30) });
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

      gain.gain.setValueAtTime(0.085, t);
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
      gain.gain.setValueAtTime(0.028, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain);
      gain.connect(shared.sfxBus);
      osc.start(t);
      osc.stop(t + 0.06);
    } catch (e) {
      // Ignored
    }
  }

  playPanicBreath(hard) {
    const ctx = shared.ctx;
    if (!ctx || !shared.noiseBuffer) return;
    const t = ctx.currentTime;
    const length = hard ? 0.25 : 0.36;
    const noise = ctx.createBufferSource();
    const breath = ctx.createBiquadFilter();
    const envelope = ctx.createGain();
    noise.buffer = shared.noiseBuffer;
    noise.loop = true;
    breath.type = 'bandpass';
    breath.frequency.setValueAtTime(hard ? 680 : 490, t);
    breath.frequency.exponentialRampToValueAtTime(230, t + length);
    envelope.gain.setValueAtTime(0.001, t);
    envelope.gain.linearRampToValueAtTime(hard ? 0.22 : 0.16, t + 0.07);
    envelope.gain.exponentialRampToValueAtTime(0.001, t + length);
    noise.connect(breath).connect(envelope).connect(shared.sfxBus);
    noise.start(t);
    noise.stop(t + length);

    this.playHeartbeat(0.18);
  }

  playCaptureBreath(panic) {
    const ctx = shared.ctx;
    if (!ctx || !shared.noiseBuffer) return;
    const t = ctx.currentTime;
    const length = 0.72 - panic * 0.34;
    const turn = t + length * 0.44;
    const noise = ctx.createBufferSource();
    const mouth = ctx.createBiquadFilter();
    const chest = ctx.createBiquadFilter();
    const envelope = ctx.createGain();
    noise.buffer = shared.noiseBuffer;
    noise.loop = true;
    mouth.type = 'bandpass';
    mouth.Q.value = 0.62;
    mouth.frequency.setValueAtTime(570, t);
    mouth.frequency.exponentialRampToValueAtTime(1520 + panic * 520, turn);
    mouth.frequency.exponentialRampToValueAtTime(460, t + length);
    chest.type = 'bandpass';
    chest.frequency.value = 280;
    chest.Q.value = 0.9;
    envelope.gain.setValueAtTime(0.001, t);
    envelope.gain.linearRampToValueAtTime(0.38 + panic * 0.13, turn - 0.03);
    envelope.gain.exponentialRampToValueAtTime(0.035, turn);
    envelope.gain.linearRampToValueAtTime(0.43 + panic * 0.12, turn + 0.06);
    envelope.gain.exponentialRampToValueAtTime(0.001, t + length);
    noise.connect(mouth).connect(envelope);
    noise.connect(chest).connect(envelope);
    envelope.connect(shared.sfxBus);
    noise.start(t, Math.random() * 0.2);
    noise.stop(t + length);
  }

  playRoadCrack(pan) {
    const ctx = shared.ctx;
    if (!ctx || !shared.noiseBuffer) return;
    const t = ctx.currentTime;
    const output = ctx.createGain();
    const stereo = ctx.createStereoPanner?.();
    if (stereo) {
      stereo.pan.value = Phaser.Math.Clamp(pan, -1, 1);
      output.connect(stereo).connect(shared.sfxBus);
    } else {
      output.connect(shared.sfxBus);
    }

    // An initial fracture, followed by a lower burst and small fragments.
    for (const [offset, frequency, length, level] of [
      [0, 1350, 0.11, 0.52], [0.04, 185, 0.36, 0.65], [0.12, 850, 0.17, 0.38],
      [0.21, 1150, 0.10, 0.23], [0.29, 720, 0.13, 0.17]
    ]) {
      const start = t + offset;
      const noise = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const envelope = ctx.createGain();
      noise.buffer = shared.noiseBuffer;
      noise.loop = true;
      filter.type = 'bandpass';
      filter.Q.value = 0.55;
      filter.frequency.setValueAtTime(frequency, start);
      filter.frequency.exponentialRampToValueAtTime(frequency * 0.48, start + length);
      envelope.gain.setValueAtTime(0.001, start);
      envelope.gain.linearRampToValueAtTime(level, start + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.001, start + length);
      noise.connect(filter).connect(envelope).connect(output);
      noise.start(start, Math.random() * 0.2);
      noise.stop(start + length);
    }
  }

  playTentacleStrain(strain) {
    const ctx = shared.ctx;
    if (!ctx || !shared.noiseBuffer) return;
    const t = ctx.currentTime;
    const length = 0.58 + strain * 0.40;
    const friction = ctx.createBufferSource();
    const resonance = ctx.createBiquadFilter();
    const envelope = ctx.createGain();
    friction.buffer = shared.noiseBuffer;
    friction.loop = true;
    friction.playbackRate.setValueAtTime(0.44 + strain * 0.38, t);
    friction.playbackRate.exponentialRampToValueAtTime(0.3, t + length);
    resonance.type = 'bandpass';
    resonance.Q.value = 2.8;
    resonance.frequency.setValueAtTime(170, t);
    resonance.frequency.exponentialRampToValueAtTime(440 + strain * 340, t + 0.3);
    resonance.frequency.exponentialRampToValueAtTime(125, t + length);
    envelope.gain.setValueAtTime(0.002, t);
    envelope.gain.linearRampToValueAtTime(0.22 + strain * 0.29, t + 0.23);
    envelope.gain.exponentialRampToValueAtTime(0.001, t + length);
    friction.connect(resonance).connect(envelope).connect(shared.sfxBus);
    friction.start(t);
    friction.stop(t + length);
  }

  playHeartbeat(level) {
    const ctx = shared.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const offset of [0, 0.115]) {
      const beatTime = t + offset;
      const beat = ctx.createOscillator();
      const gain = ctx.createGain();
      beat.frequency.setValueAtTime(82, beatTime);
      beat.frequency.exponentialRampToValueAtTime(44, beatTime + 0.11);
      gain.gain.setValueAtTime(offset ? level * 0.56 : level, beatTime);
      gain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.11);
      beat.connect(gain).connect(shared.sfxBus);
      beat.start(beatTime);
      beat.stop(beatTime + 0.12);
    }
  }

  playHoleOpening(pan) {
    const ctx = shared.ctx;
    if (!ctx || !shared.noiseBuffer) return;
    const t = ctx.currentTime;
    const stereo = ctx.createStereoPanner?.();
    if (stereo) {
      stereo.pan.value = Phaser.Math.Clamp(pan, -1, 1);
      stereo.connect(shared.sfxBus);
    }
    const output = stereo ?? shared.sfxBus;
    // A hollow slab gives way, then the rubble falls down the shaft.
    this.playImpactTone(output, t, 135, 39, 0.36, 0.31);
    for (const [offset, length, frequency, rate, level] of [
      [0, 0.16, 490, 0.57, 0.48],
      [0.075, 0.26, 225, 0.42, 0.53],
      [0.23, 0.11, 1260, 1.07, 0.24],
      [0.32, 0.08, 860, 0.75, 0.16]
    ]) {
      const chip = ctx.createBufferSource();
      chip.buffer = shared.noiseBuffer;
      chip.loop = true;
      chip.playbackRate.value = rate;
      this.playImpactTone(output, t + offset, frequency, frequency * 0.56, length, level, chip, 1.6);
      if (stereo && offset === 0.32) chip.onended = () => stereo.disconnect();
    }
  }

  playAlienImpact(id, weapon, killed) {
    const ctx = shared.ctx;
    if (!ctx) return;
    // Leave room for the weapon report before the separate impact.
    const time = ctx.currentTime + (weapon === 'shotgun' ? 0.06 : 0.026);
    const pitch = { mauler: 420, cocoon: 810, ember: 1220, wing: 660 }[id];
    const level = weapon === 'smg' ? 0.19 : 0.27;
    this.playToolNoise(time, pitch, pitch * 0.36, 0.11, level);
    this.playImpactTone(shared.sfxBus, time, pitch * 0.28, 54, 0.085, level * 0.62);
    if (killed) {
      this.playToolNoise(time + 0.065, pitch * 0.83, 115, 0.29, 0.28);
      this.playImpactTone(shared.sfxBus, time + 0.09, 98, 31, 0.26, 0.19);
    }
  }

  playAlienPain(id, sustained) {
    const ctx = shared.ctx;
    if (!ctx) return;
    const time = ctx.currentTime;
    const heat = id === 'ember';
    const voice = ctx.createOscillator();
    voice.type = 'sawtooth';
    const length = sustained ? 0.19 : 0.28;
    voice.frequency.setValueAtTime(heat ? 224 : 165, time);
    voice.frequency.exponentialRampToValueAtTime(heat ? 117 : 75, time + length);
    this.playImpactTone(shared.sfxBus, time, heat ? 960 : 640, 360, length, sustained ? 0.15 : 0.29, voice, 1.2);
    this.playToolNoise(time + 0.02, heat ? 1420 : 720, heat ? 630 : 240, length, sustained ? 0.13 : 0.19);
  }

  playBossCue(id, warning = false) {
    this.ensureAudioContext();
    const ctx = shared.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const tone = (from, to, time, level, delay = 0) =>
      this.playImpactTone(shared.sfxBus, now + delay, from, to, time, level);
    const noise = (from, to, time, level, delay = 0) =>
      this.playToolNoise(now + delay, from, to, time, level);
    if (warning) {
      const pitch = { low: 210, whip: 330, acid: 125, slam: 83 }[id];
      tone(pitch, pitch * 0.78, 0.19, 0.16);
      tone(pitch * 1.2, pitch * 0.6, 0.22, 0.12, 0.18);
    } else if (id === 'face-roar') {
      this.playHomunculusRoar(now);
    } else if (id === 'roar' || id === 'collapse' || id === 'fracture') {
      this.playRoadCrack(0);
      this.playRoadCrack(0.65);
      tone(id === 'roar' ? 170 : 65, 33, 1.25, 0.20);
      tone(420, 92, 0.76, 0.10, 0.15);
      noise(890, 105, 0.98, 0.18, 0.16);
    } else if (id === 'spit') {
      tone(210, 58, 0.24, 0.17);
      noise(310, 1690, 0.37, 0.20, 0.045);
    } else if (id === 'acid-burn') {
      noise(720, 2780, 1.36, 0.25);
      noise(1260, 390, 1.18, 0.19, 0.6);
      tone(315, 169, 0.78, 0.18, 0.18);
      tone(412, 102, 0.64, 0.11, 0.91);
    } else if (id === 'acid') {
      noise(470, 2200, 0.6, 0.18);
      tone(144, 48, 0.35, 0.12);
    } else if (id === 'low') {
      noise(610, 1750, 0.43, 0.23);
      noise(1280, 155, 0.47, 0.19, 0.25);
    } else if (id === 'grab-warning') {
      noise(920, 220, 0.68, 0.19);
      tone(54, 97, 0.61, 0.14);
    } else if (id === 'grab') {
      noise(370, 92, 0.46, 0.23);
      tone(117, 41, 0.33, 0.15);
    } else {
      noise(id === 'whip' ? 2400 : 680, 95, 0.4, 0.22);
      tone(id === 'slam' ? 88 : 150, 37, 0.33, 0.23);
    }
    if (this.scoreBus) {
      const gain = this.scoreBus.gain;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(this.scoreLevel * 0.59, now, 0.024);
      gain.setTargetAtTime(this.scoreLevel, now + 0.36, 0.15);
    }
  }

  playHomunculusRoar(now) {
    const ctx = shared.ctx;
    const end = now + 1.48;
    const amp = ctx.createGain();
    amp.connect(shared.sfxBus);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(0.22, now + 0.12);
    amp.gain.linearRampToValueAtTime(0.32, now + 0.26);
    amp.gain.linearRampToValueAtTime(0.19, now + 0.79);
    amp.gain.exponentialRampToValueAtTime(0.001, end);

    const tremor = ctx.createOscillator();
    const tremorDepth = ctx.createGain();
    tremor.frequency.setValueAtTime(23, now);
    tremor.frequency.exponentialRampToValueAtTime(13, end);
    tremorDepth.gain.setValueAtTime(18, now);
    tremorDepth.gain.linearRampToValueAtTime(6, end);
    tremor.connect(tremorDepth);
    for (const [pitch, peak, formant, formantPeak, volume] of [
      [79, 121, 188, 280, 0.8],
      [120, 234, 590, 1040, 0.62],
      [172, 289, 1240, 1960, 0.46]
    ]) {
      const throat = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const voice = ctx.createGain();
      throat.type = 'sawtooth';
      throat.frequency.setValueAtTime(pitch, now);
      throat.frequency.exponentialRampToValueAtTime(peak, now + 0.24);
      throat.frequency.exponentialRampToValueAtTime(pitch * 0.67, end);
      filter.type = 'bandpass';
      filter.Q.value = 2.35;
      filter.frequency.setValueAtTime(formant, now);
      filter.frequency.exponentialRampToValueAtTime(formantPeak, now + 0.31);
      filter.frequency.exponentialRampToValueAtTime(formant * 0.7, end);
      voice.gain.value = volume;
      tremorDepth.connect(throat.detune);
      throat.connect(filter).connect(voice).connect(amp);
      throat.start(now);
      throat.stop(end);
    }
    tremor.start(now);
    tremor.stop(end);
    tremor.onended = () => amp.disconnect();
    this.playToolNoise(now, 460, 1900, 0.29, 0.13);
    this.playToolNoise(now + 0.18, 3200, 860, 0.51, 0.15);
    this.playToolNoise(now + 0.79, 940, 155, 0.58, 0.13);
  }

  playAlienCue(id) {
    this.ensureAudioContext();
    const ctx = shared.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const tone = (from, to, length, level, offset = 0) =>
      this.playImpactTone(shared.sfxBus, t + offset, from, to, length, level);
    const noise = (from, to, length, level, offset = 0) =>
      this.playToolNoise(t + offset, from, to, length, level);
    switch (id) {
      case 'mauler':
        tone(87, 40, 0.42, 0.28);
        noise(410, 110, 0.43, 0.26, 0.04);
        break;
      case 'cocoon':
        tone(126, 54, 0.33, 0.22);
        noise(340, 100, 0.39, 0.30);
        noise(1320, 355, 0.18, 0.22, 0.06);
        break;
      case 'ember':
        tone(152, 280, 0.24, 0.13);
        noise(520, 1750, 0.12, 0.17);
        noise(1720, 425, 0.32, 0.29, 0.08);
        break;
      case 'wing':
        for (const offset of [0, 0.16, 0.36]) {
          noise(475, 120, 0.18, 0.26, offset);
          tone(138, 54, 0.17, 0.13, offset + 0.024);
        }
        break;
      case 'snatch': noise(1080, 138, 0.29, 0.28); tone(128, 48, 0.21, 0.17, 0.04); break;
      case 'punch': noise(490, 1050, 0.24, 0.25); tone(71, 37, 0.20, 0.13); break;
      case 'release': tone(205, 67, 0.21, 0.17); noise(890, 184, 0.3, 0.3); break;
      case 'ignite': noise(620, 275, 0.48, 0.32); noise(1680, 700, 0.2, 0.21, 0.17); break;
      case 'slam': tone(108, 30, 0.31, 0.46); noise(460, 143, 0.28, 0.31); break;
      case 'crack':
        tone(132, 27, 0.31, 0.48);
        for (const [offset, pitch] of [[0, 1220], [0.038, 1980], [0.09, 960]]) noise(pitch, 340, 0.085, 0.48, offset);
        break;
      case 'weaponDrop': noise(2800, 900, 0.14, 0.33); tone(1060, 430, 0.08, 0.22, 0.07); break;
      case 'bite': tone(172, 43, 0.38, 0.31); noise(1240, 260, 0.37, 0.48); break;
      case 'drop': tone(85, 24, 0.46, 0.48); noise(580, 147, 0.42, 0.43); break;
      case 'strain': this.playTentacleStrain(0.83); break;
      case 'fall': this.playFallCry(); noise(720, 250, 0.72, 0.4); break;
      case 'scream': {
        const voice = ctx.createOscillator();
        const tremble = ctx.createOscillator();
        const vibrato = ctx.createGain();
        voice.type = 'sawtooth';
        voice.frequency.setValueAtTime(249, t);
        voice.frequency.exponentialRampToValueAtTime(495, t + 0.19);
        voice.frequency.exponentialRampToValueAtTime(180, t + 0.96);
        tremble.frequency.value = 17;
        vibrato.gain.value = 39;
        tremble.connect(vibrato).connect(voice.frequency);
        tremble.start(t);
        tremble.stop(t + 0.97);
        this.playImpactTone(shared.sfxBus, t, 1160, 620, 0.97, 0.52, voice, 1.25);
        noise(610, 193, 0.68, 0.2);
        break;
      }
    }
  }

  playToolActivation(id) {
    const ctx = shared.ctx;
    if (!ctx) return;
    const time = ctx.currentTime;
    if (id === 'sande') {
      this.playImpactTone(shared.sfxBus, time, 430, 116, 0.27, 0.12);
      this.playImpactTone(shared.sfxBus, time + 0.08, 310, 59, 0.34, 0.10);
    } else if (id === 'mask') {
      this.playImpactTone(shared.sfxBus, time, 510, 190, 0.12, 0.09);
    } else if (id === 'injection') {
      this.playImpactTone(shared.sfxBus, time + 0.11, 980, 310, 0.08, 0.11);
      this.playToolNoise(time + 0.17, 690, 82, 0.29, 0.22);
      this.playImpactTone(shared.sfxBus, time + 0.23, 140, 52, 0.38, 0.16);
    } else if (id === 'anchor') {
      this.playImpactTone(shared.sfxBus, time + 0.14, 1120, 245, 0.21, 0.19);
      this.playToolNoise(time + 0.17, 620, 110, 0.22, 0.16);
    } else if (id === 'lung') {
      this.playToolNoise(time + 0.22, 440, 104, 0.34, 0.20);
      this.playImpactTone(shared.sfxBus, time + 0.64, 100, 45, 0.30, 0.15);
      this.playToolNoise(time + 1.05, 240, 780, 0.45, 0.18);
    } else if (id === 'jumpPad') {
      this.playToolNoise(time, 680, 180, 0.2, 0.13);
    } else if (id === 'grenade') {
      this.playImpactTone(shared.sfxBus, time, 1700, 720, 0.085, 0.13);
      this.playToolNoise(time + 0.045, 720, 183, 0.22, 0.13);
    } else if (id === 'nail') {
      for (const [offset, pitch] of [[0.16, 980], [0.31, 820], [0.46, 1020]]) {
        this.playToolNoise(time + offset, pitch, 178, 0.10, 0.20);
      }
      this.playImpactTone(shared.sfxBus, time + 0.60, 165, 80, 0.14, 0.10);
    }
  }

  playToolNoise(time, from, to, length, volume) {
    if (!shared.noiseBuffer) return;
    const noise = shared.ctx.createBufferSource();
    noise.buffer = shared.noiseBuffer;
    this.playImpactTone(shared.sfxBus, time, from, to, length, volume, noise);
  }

  playGrenadeExplosion() {
    if (!shared.ctx) return;
    const time = shared.ctx.currentTime;
    this.playImpactTone(shared.sfxBus, time, 107, 33, 0.36, 0.25);
    this.playToolNoise(time, 1710, 94, 0.44, 0.29);
    this.playToolNoise(time + 0.12, 610, 138, 0.33, 0.14);
  }

  playRoadToolCue(cue) {
    if (!shared.ctx) return;
    const time = shared.ctx.currentTime;
    if (cue === 'demolition') {
      this.playImpactTone(shared.sfxBus, time, 180, 38, 0.26, 0.24);
      this.playToolNoise(time, 1540, 130, 0.36, 0.26);
    } else if (cue === 'swing') {
      this.playToolNoise(time, 460, 86, 0.17, 0.16);
    } else if (cue === 'bounce') {
      this.playImpactTone(shared.sfxBus, time, 88, 250, 0.31, 0.20);
      this.playToolNoise(time, 400, 820, 0.2, 0.11);
    } else if (cue === 'landing') {
      this.playImpactTone(shared.sfxBus, time, 114, 37, 0.23, 0.19);
      this.playToolNoise(time, 710, 80, 0.22, 0.16);
    }
  }

  playNailRecovery() {
    const ctx = shared.ctx;
    if (!ctx) return;
    const time = ctx.currentTime;
    this.playImpactTone(shared.sfxBus, time, 151, 57, 0.44, 0.15);
    this.playToolNoise(time + 0.09, 580, 120, 0.38, 0.19);
    this.playToolNoise(time + 0.38, 390, 93, 0.31, 0.12);
  }

  playMaskedBreath() {
    const ctx = shared.ctx;
    if (!ctx || !shared.noiseBuffer) return;
    this.stopMaskedBreath();
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const envelope = ctx.createGain();
    noise.buffer = shared.noiseBuffer;
    noise.loop = true;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(390, t);
    filter.frequency.linearRampToValueAtTime(690, t + 0.48);
    filter.frequency.linearRampToValueAtTime(320, t + 1.94);
    envelope.gain.setValueAtTime(0.001, t);
    envelope.gain.linearRampToValueAtTime(0.15, t + 0.33);
    envelope.gain.exponentialRampToValueAtTime(0.012, t + 0.83);
    envelope.gain.linearRampToValueAtTime(0.20, t + 1.23);
    envelope.gain.exponentialRampToValueAtTime(0.001, t + 1.94);
    noise.connect(filter).connect(envelope).connect(shared.sfxBus);
    this.maskedBreath = noise;
    noise.onended = () => {
      if (this.maskedBreath === noise) this.maskedBreath = null;
    };
    noise.start(t);
    noise.stop(t + 1.95);
  }

  stopMaskedBreath() {
    if (!this.maskedBreath) return;
    this.maskedBreath.stop();
    this.maskedBreath = null;
  }

  playCrashStun() {
    const ctx = shared.ctx;
    if (!ctx) return;
    const ring = ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1140, ctx.currentTime);
    ring.frequency.exponentialRampToValueAtTime(870, ctx.currentTime + 0.85);
    this.playImpactTone(shared.sfxBus, ctx.currentTime, 1150, 900, 0.85, 0.12, ring, 1.3);
  }

  playPistolCue(cue, weapon = 'pistol') {
    const ctx = shared.ctx;
    if (!ctx) return;
    const time = ctx.currentTime;
    const output = shared.sfxBus;
    const noise = (start, from, to, duration, volume) => {
      if (!shared.noiseBuffer) return;
      const burst = ctx.createBufferSource();
      burst.buffer = shared.noiseBuffer;
      this.playImpactTone(output, start, from, to, duration, volume, burst);
    };
    switch (cue) {
      case 'fire':
        if (weapon === 'smg') {
          noise(time, 2180, 620, 0.065, 0.10);
          this.playImpactTone(output, time, 145, 63, 0.05, 0.075);
        } else if (weapon === 'shotgun') {
          noise(time, 1150, 235, 0.19, 0.22);
          this.playImpactTone(output, time, 82, 31, 0.14, 0.18);
        } else {
          noise(time, 1650, 360, 0.13, 0.18);
          this.playImpactTone(output, time, 106, 48, 0.09, 0.13);
        }
        break;
      case 'reload':
        noise(time, 1100, 530, 0.09, 0.10);
        break;
      case 'seat':
        this.playImpactTone(output, time, 640, 180, 0.07, 0.13);
        break;
      case 'empty':
        this.playImpactTone(output, time, 230, 145, 0.05, 0.09);
        break;
      case 'pickup':
        this.playImpactTone(output, time, 320, 390, 0.10, 0.09);
        break;
      case 'hit':
        noise(time, 720, 410, 0.08, 0.12);
        break;
      case 'metal':
        this.playImpactTone(output, time, 1350, 790, 0.09, 0.10);
        break;
      case 'arrival':
        noise(time, 690, 220, 0.14, 0.12);
        this.playImpactTone(output, time + 0.035, 520, 155, 0.12, 0.08);
        break;
      case 'collapse':
        noise(time, 470, 110, 0.28, 0.24);
        this.playImpactTone(output, time, 96, 31, 0.23, 0.18);
        break;
    }
  }

  playFallLanding() {
    const ctx = shared.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const output = shared.sfxBus;
    this.playImpactTone(output, t, 104, 32, 0.27, 0.49);
    const grunt = ctx.createOscillator();
    grunt.type = 'sawtooth';
    grunt.frequency.setValueAtTime(157, t + 0.075);
    grunt.frequency.exponentialRampToValueAtTime(81, t + 0.43);
    this.playImpactTone(output, t + 0.075, 710, 390, 0.36, 0.45, grunt, 1.15);
  }

  playImpactTone(output, start, from, to, duration, level, source, resonance = 0.8) {
    const ctx = shared.ctx;
    const gain = ctx.createGain();
    if (source) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = resonance;
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(to, start + duration);
      source.connect(filter).connect(gain);
    } else {
      source = ctx.createOscillator();
      source.type = 'triangle';
      source.frequency.setValueAtTime(from, start);
      source.frequency.exponentialRampToValueAtTime(to, start + duration);
      source.connect(gain);
    }
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    gain.connect(output);
    source.start(start);
    source.stop(start + duration);
  }

  playFallCry() {
    this.ensureAudioContext();
    const ctx = shared.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const source = ctx.createOscillator();
    const flutter = ctx.createOscillator();
    const bend = ctx.createGain();
    const throat = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.type = 'sawtooth';
    source.frequency.setValueAtTime(320, t);
    source.frequency.exponentialRampToValueAtTime(470, t + 0.12);
    source.frequency.exponentialRampToValueAtTime(128, t + 0.58);
    flutter.frequency.value = 19;
    bend.gain.value = 31;
    flutter.connect(bend).connect(source.frequency);
    throat.type = 'bandpass';
    throat.frequency.value = 1010;
    throat.Q.value = 0.85;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.43, t + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.59);
    source.connect(throat).connect(gain).connect(shared.sfxBus);
    flutter.start(t);
    source.start(t);
    flutter.stop(t + 0.60);
    source.stop(t + 0.60);
    this.playCaptureBreath(0.35);
  }

  playSlimeImpact() {
    this.playTentacleStrain(0.78);
    this.playHeartbeat(0.24);
  }

  playLadderStep(side) {
    const ctx = shared.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const rung = ctx.createOscillator();
    const gain = ctx.createGain();
    rung.type = 'triangle';
    rung.frequency.setValueAtTime(side ? 405 : 465, t);
    rung.frequency.exponentialRampToValueAtTime(150, t + 0.12);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    rung.connect(gain).connect(shared.sfxBus);
    rung.start(t);
    rung.stop(t + 0.14);
  }

  playClawCatch() {
    this.ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.CLAW_CATCH)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.CLAW_CATCH, { volume: this.sfxVolume(1.0) });
      return;
    }

    const ctx = shared.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const duration = 0.82;
    const noise = ctx.createBufferSource();
    noise.buffer = shared.noiseBuffer;
    noise.loop = true;

    const voice = ctx.createOscillator();
    const throat = ctx.createOscillator();
    const flutter = ctx.createOscillator();
    for (const [source, tuning] of [[voice, 1], [throat, 0.47]]) {
      source.type = 'sawtooth';
      source.frequency.setValueAtTime(112 * tuning, t);
      source.frequency.exponentialRampToValueAtTime(194 * tuning, t + 0.16);
      source.frequency.exponentialRampToValueAtTime(63 * tuning, t + duration);
      source.start(t);
      source.stop(t + duration);
    }

    flutter.frequency.value = 33;
    const rasp = ctx.createGain();
    rasp.gain.value = 44;
    flutter.connect(rasp).connect(voice.frequency);
    flutter.start(t);
    flutter.stop(t + duration);

    const output = ctx.createGain();
    output.gain.setValueAtTime(0.001, t);
    output.gain.linearRampToValueAtTime(0.53, t + 0.04);
    output.gain.setValueAtTime(0.46, t + 0.19);
    output.gain.exponentialRampToValueAtTime(0.001, t + duration);
    output.connect(shared.sfxBus);

    // Moving vocal resonances give the noise and oscillators a shared throat.
    for (const [start, peak, end, q] of [[350, 710, 230, 1.15], [940, 1840, 570, 2.4]]) {
      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.Q.value = q;
      formant.frequency.setValueAtTime(start, t);
      formant.frequency.exponentialRampToValueAtTime(peak, t + 0.18);
      formant.frequency.exponentialRampToValueAtTime(end, t + duration);
      noise.connect(formant);
      voice.connect(formant);
      throat.connect(formant);
      formant.connect(output);
    }
    noise.start(t);
    noise.stop(t + duration);
    this.captureVoice = output;
    noise.onended = () => this.stopCaptureVoice();
  }

  stopCaptureVoice() {
    if (!this.captureVoice) return;
    this.captureVoice.disconnect();
    this.captureVoice = null;
  }

  /** Stops this scene's sounds. The shared AudioContext stays alive for the next scene. */
  destroy() {
    this.stopMaskedBreath();
    this.stopCaptureVoice();
    this.stopAmbient();
  }
}

/**
 * Short, bright ascending chiptune "turu~" jingle (4 notes) for achievement unlocks.
 * Uses the shared WebAudio context and respects the player's SFX / Master volume.
 */
export function playAchievementJingle() {
  const { ctx, sfxBus } = getSharedAudio();
  if (!ctx || !sfxBus) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime + 0.01;
  // Bright 4-note ascending major arpeggio: C5 -> E5 -> G5 -> C6 ("tu-ru-ru-rú~")
  const notes = [
    { freq: 523.25, start: 0.00, dur: 0.09, gain: 0.22 },
    { freq: 659.25, start: 0.08, dur: 0.09, gain: 0.24 },
    { freq: 783.99, start: 0.16, dur: 0.10, gain: 0.26 },
    { freq: 1046.50, start: 0.25, dur: 0.30, gain: 0.28 }
  ];
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    harm.type = 'triangle';
    osc.frequency.setValueAtTime(n.freq, now + n.start);
    harm.frequency.setValueAtTime(n.freq * 2, now + n.start);
    g.gain.setValueAtTime(0.0001, now + n.start);
    g.gain.linearRampToValueAtTime(n.gain, now + n.start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
    const hGain = ctx.createGain();
    hGain.gain.value = 0.22;
    osc.connect(g);
    harm.connect(hGain).connect(g);
    g.connect(sfxBus);
    osc.start(now + n.start);
    harm.start(now + n.start);
    osc.stop(now + n.start + n.dur + 0.02);
    harm.stop(now + n.start + n.dur + 0.02);
  }
}

/**
 * Short chiptune success chime ("ding-ding!") for completing a tutorial step.
 */
export function playTutorialSuccess() {
  const { ctx, sfxBus } = getSharedAudio();
  if (!ctx || !sfxBus) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime + 0.01;
  const notes = [
    { freq: 587.33, start: 0.00, dur: 0.08, gain: 0.22 }, // D5
    { freq: 880.00, start: 0.08, dur: 0.18, gain: 0.24 }  // A5
  ];
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(n.freq, now + n.start);
    g.gain.setValueAtTime(0.0001, now + n.start);
    g.gain.linearRampToValueAtTime(n.gain, now + n.start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
    osc.connect(g).connect(sfxBus);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.dur + 0.02);
  }
}

/**
 * Soft low chiptune buzz when a tutorial step is retried or wrong key is pressed.
 */
export function playTutorialRetry() {
  const { ctx, sfxBus } = getSharedAudio();
  if (!ctx || !sfxBus) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime + 0.01;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(196, now);
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.22, now + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  osc.connect(g).connect(sfxBus);
  osc.start(now);
  osc.stop(now + 0.18);
}

/**
 * Triumphant chiptune fanfare when finishing the tutorial ("¡Listo. Ahora sobrevive!").
 */
export function playTutorialReady() {
  const { ctx, sfxBus } = getSharedAudio();
  if (!ctx || !sfxBus) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime + 0.01;
  const notes = [
    { freq: 440.00, start: 0.00, dur: 0.09, gain: 0.22 }, // A4
    { freq: 554.37, start: 0.09, dur: 0.09, gain: 0.23 }, // C#5
    { freq: 659.25, start: 0.18, dur: 0.09, gain: 0.25 }, // E5
    { freq: 880.00, start: 0.27, dur: 0.34, gain: 0.28 }  // A5
  ];
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(n.freq, now + n.start);
    g.gain.setValueAtTime(0.0001, now + n.start);
    g.gain.linearRampToValueAtTime(n.gain, now + n.start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
    osc.connect(g).connect(sfxBus);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.dur + 0.02);
  }
}
