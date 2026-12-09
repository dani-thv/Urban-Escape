import { settings } from '@config/Settings';

/**
 * One AudioContext for the whole game. Browsers limit how many contexts can
 * exist, and creating one per scene leaked a context on every menu visit.
 *
 * Mastering chain (Steam/PC target: ~-18 to -20 LUFS, -1.0 dBTP ceiling):
 *   sources -> musicBus -> musicDuck ─┐
 *                                     ├─► subFilter (HPF 28Hz) -> masterGlue -> masterLimiter -> ceiling (-1 dBFS) -> master -> destination
 *   sources -> sfxBus ────────────────┘
 */
/**
 * Calibrated to PC/Steam loudness standards at 100% in-game volume:
 *   - Calm Music bed:    ~-21.5 LUFS (MUSIC_TRIM = 0.78)
 *   - Pursuit / Boss:    ~-19.5 LUFS (compensated tape overdrive)
 *   - Combat SFX / LNX:  ~-16 to -18 LUFS (SFX_TRIM = 0.88, +3.5 to +5.5 dB over music)
 *   - Hard Peak Ceiling: -1.0 dBFS (MASTER_CEILING_GAIN = 0.891 post-limiter)
 */
const MUSIC_TRIM = 0.78;
const SFX_TRIM = 0.88;
/** Linear gain for -1.0 dBFS output ceiling (prevents inter-sample clipping). */
const MASTER_CEILING_GAIN = 0.891;

/**
 * Standard game-audio fader taper (0..100%):
 * 100% -> 0 dB, 80% -> -2.7 dB, 70% -> -4.3 dB, 50% -> -8.4 dB, 0% -> -inf.
 */
function sliderToGain(value: number): number {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped <= 0 ? 0 : Math.pow(clamped, 1.4);
}

export const shared: {
  ctx: AudioContext | null;
  master: GainNode | null;
  musicBus: GainNode | null;
  musicDuck: GainNode | null;
  sfxBus: GainNode | null;
  masterGlue: DynamicsCompressorNode | null;
  masterLimiter: DynamicsCompressorNode | null;
  noiseBuffer: AudioBuffer | null;
} = {
  ctx: null,
  master: null,
  musicBus: null,
  musicDuck: null,
  sfxBus: null,
  masterGlue: null,
  masterLimiter: null,
  noiseBuffer: null
};

let windowFocused = true;

function applyVolumes() {
  if (!shared.ctx || !shared.master || !shared.musicBus || !shared.sfxBus) return;
  const t = shared.ctx.currentTime;
  const muted = !windowFocused && settings.get('muteOnBlur');
  shared.master.gain.setTargetAtTime(muted ? 0 : sliderToGain(settings.get('masterVolume')), t, 0.02);
  shared.musicBus.gain.setTargetAtTime(sliderToGain(settings.get('musicVolume')) * MUSIC_TRIM, t, 0.02);
  shared.sfxBus.gain.setTargetAtTime(sliderToGain(settings.get('sfxVolume')) * SFX_TRIM, t, 0.02);
}

export function setAudioWindowFocused(focused: boolean) {
  windowFocused = focused;
  applyVolumes();
}

/** Smoothly ducks the music bus for heavy impacts / boss cues without touching user volume. */
export function duckMusic(level = 0.58, holdSeconds = 0.32, releaseSeconds = 0.18) {
  const { ctx, musicDuck } = shared;
  if (!ctx || !musicDuck) return;
  const now = ctx.currentTime;
  const gain = musicDuck.gain;
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(Math.max(0.15, Math.min(1, level)), now, 0.02);
  gain.setTargetAtTime(1, now + holdSeconds, releaseSeconds);
}

export function getSharedAudio() {
  if (shared.ctx) return shared;
  try {
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return shared;
    const ctx = new AudioCtx();
    shared.ctx = ctx;

    // Entry buses
    shared.musicBus = ctx.createGain();
    shared.musicDuck = ctx.createGain();
    shared.musicDuck.gain.value = 1;
    shared.sfxBus = ctx.createGain();

    // DC / sub-28Hz rumble cleanup so stacked oscillators don't waste headroom
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'highpass';
    subFilter.frequency.value = 28;
    subFilter.Q.value = 0.707;

    // Gentle bus glue compressor (preserves horror dynamics, tames crowded peaks)
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -14;
    glue.knee.value = 12;
    glue.ratio.value = 2.5;
    glue.attack.value = 0.015;
    glue.release.value = 0.16;
    shared.masterGlue = glue;

    // Brickwall safety limiter (-1.5 dB threshold, 20:1 ratio)
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.knee.value = 2;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.08;
    shared.masterLimiter = limiter;

    // Output ceiling trim (-1.0 dBFS) before user master volume
    const ceiling = ctx.createGain();
    ceiling.gain.value = MASTER_CEILING_GAIN;

    // Final user-controlled master fader (placed post-limiter so dynamics stay consistent at any volume)
    shared.master = ctx.createGain();

    shared.musicBus.connect(shared.musicDuck);
    shared.musicDuck.connect(subFilter);
    shared.sfxBus.connect(subFilter);
    subFilter.connect(glue);
    glue.connect(limiter);
    limiter.connect(ceiling);
    ceiling.connect(shared.master);
    shared.master.connect(ctx.destination);

    // White noise used by the hit sound, generated once
    const size = Math.floor(ctx.sampleRate * 0.25);
    shared.noiseBuffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = shared.noiseBuffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;

    applyVolumes();
    settings.onChange((key: string) => {
      if (key === 'masterVolume' || key === 'musicVolume' || key === 'sfxVolume' || key === 'muteOnBlur') applyVolumes();
    });
  } catch (e) {
    console.warn('[AudioManager] Web Audio API not supported:', e);
  }
  return shared;
}

export function ensureAudioContext(): void {
  const ctx = shared.ctx;
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

// Phaser sounds use their own mixer and need the settings applied separately.
export function sfxVolume(base: number): number {
  const muted = !windowFocused && settings.get('muteOnBlur');
  if (muted) return 0;
  return base * sliderToGain(settings.get('masterVolume')) * sliderToGain(settings.get('sfxVolume')) * SFX_TRIM * MASTER_CEILING_GAIN;
}

export function musicVolume(base: number): number {
  const muted = !windowFocused && settings.get('muteOnBlur');
  if (muted) return 0;
  return base * sliderToGain(settings.get('masterVolume')) * sliderToGain(settings.get('musicVolume')) * MUSIC_TRIM * MASTER_CEILING_GAIN;
}
