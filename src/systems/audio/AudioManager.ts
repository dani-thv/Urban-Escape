import Phaser from 'phaser';
import { ASSET_KEYS, GAME_CONSTANTS } from '@config/GameConfig';
import { ensureAudioContext, getSharedAudio, musicVolume, sfxVolume, shared } from './AudioEngine';
import { SfxSynth } from './SfxSynth';
import { SoundtrackEngine, type MusicTheme, type TrackMeta } from './SoundtrackEngine';
import { Achievements } from '@systems/progression/Achievements';
import { EventBus } from '@core/EventBus';

export { playAchievementJingle, playTutorialSuccess, playTutorialRetry, playTutorialReady } from './SfxSynth';
export type { MusicTheme, TrackMeta };

export class AudioManager extends SfxSynth {
  declare stepTimer: number;
  declare baseStepInterval: number;
  declare pursuitMix: number;
  private _bossPhase = 1;
  declare breathTimer: number | undefined;
  declare growlOsc: OscillatorNode | null;
  declare growlMod: OscillatorNode | null;
  declare growlGain: GainNode | null;
  declare growlFilter: BiquadFilterNode | null;
  declare growlSound: Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound | null;
  declare isSynthesizingGrowl: boolean;
  declare musicPaused: boolean;
  private soundtrack = new SoundtrackEngine();

  constructor(scene: Phaser.Scene) {
    super(scene);
    this.soundtrack.onTrackChange(meta => {
      if (meta?.id) Achievements.notify('track_heard', { id: meta.id });
      EventBus.emit('music:track', meta);
    });

    // Footsteps interval tracking
    this.stepTimer = 0;
    this.baseStepInterval = 0.45; // Seconds at base speed
    this.pursuitMix = 0;

    // Web Audio synthesizer nodes for procedural growl loop
    this.growlOsc = null;
    this.growlGain = null;
    this.growlMod = null;
    this.isSynthesizingGrowl = false;
    this.musicPaused = false;

    this.initAudio();
  }

  get bossPhase(): number {
    return this._bossPhase;
  }

  set bossPhase(phase: number) {
    this._bossPhase = phase;
    this.soundtrack.setBossPhase(phase);
  }

  get audioContext() {
    return shared.ctx;
  }

  initAudio() {
    // Check if real sound assets are available in Phaser cache
    this.hasPhaserAudio = this.scene.cache.audio.has(ASSET_KEYS.AUDIO.HIT);
    getSharedAudio();
  }

  sfxVolume(base: number) {
    return sfxVolume(base);
  }

  musicVolume(base: number) {
    return musicVolume(base);
  }

  ensureAudioContext() {
    ensureAudioContext();
  }

  getCurrentTrack(): TrackMeta | null {
    return this.soundtrack.getCurrentTrack();
  }

  onTrackChange(cb: (meta: TrackMeta | null) => void): () => void {
    return this.soundtrack.onTrackChange(cb);
  }

  duckScore(now: number) {
    this.soundtrack.duck(now, 0.56, 0.34, 0.16);
  }

  startMusic(theme: MusicTheme) {
    if (!shared.ctx) getSharedAudio();
    if (!shared.ctx) return;
    this.ensureAudioContext();
    this.soundtrack.start(theme);
    this.soundtrack.setBossPhase(this._bossPhase);
    this.soundtrack.setPursuitMix(this.pursuitMix);
  }

  stopMusic() {
    this.soundtrack.stop();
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
  setAmbientPaused(paused: boolean) {
    this.musicPaused = paused;
    if (paused) this.stopMaskedBreath();
    this.soundtrack.setPaused(paused);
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
      // Route LNX proximity growl through sfxBus so it cuts clearly over calm music
      this.growlGain.connect(shared.sfxBus!);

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
    } catch {
      // Ignored
    }
  }

  update(deltaSeconds: number, playerSpeed: number, monsterDistance: number, fissureTime = 0) {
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

    if (this.soundtrack.isPlaying() && ctx) {
      // Earlier & more responsive danger ramp (starts at 68m, peaks at 12m)
      const raw = Phaser.Math.Clamp((68 - monsterDistance) / 56, 0, 1);
      const mix = Math.pow(raw, 0.82);
      const rounded = Math.round(mix * 40) / 40;
      if (rounded !== this.pursuitMix) {
        this.pursuitMix = rounded;
        this.soundtrack.setPursuitMix(rounded);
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

  /** Stops this scene's sounds. The shared AudioContext stays alive for the next scene. */
  destroy() {
    this.stopMaskedBreath();
    this.stopCaptureVoice();
    this.stopAmbient();
  }
}
