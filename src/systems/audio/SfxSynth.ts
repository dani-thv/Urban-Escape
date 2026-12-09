import Phaser from 'phaser';
import { ASSET_KEYS } from '@config/GameConfig';
import { ensureAudioContext, getSharedAudio, shared } from './AudioEngine';

export abstract class SfxSynth {
  protected hasPhaserAudio = false;
  private maskedBreath: AudioBufferSourceNode | null = null;
  private captureVoice: GainNode | null = null;

  constructor(protected readonly scene: Phaser.Scene) {}

  abstract sfxVolume(base: number): number;
  protected abstract duckScore(now: number): void;

  playStep(speedRatio = 1.0) {
    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.STEPS)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.STEPS, {
        volume: this.sfxVolume(0.28),
        rate: Phaser.Math.Clamp(speedRatio, 0.8, 1.8)
      });
      return;
    }

    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus || ctx.state !== 'running') return;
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
      gain.connect(sfxBus);

      osc.start(t);
      osc.stop(t + 0.09);
    } catch {
      // Ignored
    }
  }

  playHit() {
    ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.HIT)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.HIT, { volume: this.sfxVolume(0.8) });
      return;
    }

    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus || !shared.noiseBuffer) return;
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
      gain.connect(sfxBus);

      noise.start(t);
    } catch (e) {
      console.warn(e);
    }
  }

  playHeal() {
    ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.HEAL)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.HEAL, { volume: this.sfxVolume(0.28) });
      return;
    }

    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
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
        gain.connect(sfxBus);

        osc.start(t + idx * 0.05);
        osc.stop(t + idx * 0.05 + 0.23);
      });
    } catch (e) {
      console.warn(e);
    }
  }

  playShortcut() {
    ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.SHORTCUT)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.SHORTCUT, { volume: this.sfxVolume(0.30) });
      return;
    }

    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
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
      gain.connect(sfxBus);

      osc.start(t);
      osc.stop(t + 0.42);
    } catch (e) {
      console.warn(e);
    }
  }

  /** Short soft tick for menu navigation. */
  playUiMove() {
    ensureAudioContext();
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(660, t);
      gain.gain.setValueAtTime(0.028, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain);
      gain.connect(sfxBus);
      osc.start(t);
      osc.stop(t + 0.06);
    } catch {
      // Ignored
    }
  }

  playPanicBreath(hard: boolean) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus || !shared.noiseBuffer) return;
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
    noise.connect(breath).connect(envelope).connect(sfxBus);
    noise.start(t);
    noise.stop(t + length);

    this.playHeartbeat(0.18);
  }

  playCaptureBreath(panic: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus || !shared.noiseBuffer) return;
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
    envelope.connect(sfxBus);
    noise.start(t, Math.random() * 0.2);
    noise.stop(t + length);
  }

  playRoadCrack(pan: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus || !shared.noiseBuffer) return;
    const t = ctx.currentTime;
    const output = ctx.createGain();
    const stereo = ctx.createStereoPanner?.();
    if (stereo) {
      stereo.pan.value = Phaser.Math.Clamp(pan, -1, 1);
      output.connect(stereo).connect(sfxBus);
    } else {
      output.connect(sfxBus);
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

  playTentacleStrain(strain: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus || !shared.noiseBuffer) return;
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
    friction.connect(resonance).connect(envelope).connect(sfxBus);
    friction.start(t);
    friction.stop(t + length);
  }

  playHeartbeat(level: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const t = ctx.currentTime;
    for (const offset of [0, 0.115]) {
      const beatTime = t + offset;
      const beat = ctx.createOscillator();
      const gain = ctx.createGain();
      beat.frequency.setValueAtTime(82, beatTime);
      beat.frequency.exponentialRampToValueAtTime(44, beatTime + 0.11);
      gain.gain.setValueAtTime(offset ? level * 0.56 : level, beatTime);
      gain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.11);
      beat.connect(gain).connect(sfxBus);
      beat.start(beatTime);
      beat.stop(beatTime + 0.12);
    }
  }

  playHoleOpening(pan: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus || !shared.noiseBuffer) return;
    const t = ctx.currentTime;
    const stereo = ctx.createStereoPanner?.();
    if (stereo) {
      stereo.pan.value = Phaser.Math.Clamp(pan, -1, 1);
      stereo.connect(sfxBus);
    }
    const output = stereo ?? sfxBus;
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

  playAlienImpact(id: 'mauler' | 'cocoon' | 'ember' | 'wing', weapon: string, killed: boolean) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    // Leave room for the weapon report before the separate impact.
    const time = ctx.currentTime + (weapon === 'shotgun' ? 0.06 : 0.026);
    const pitch = { mauler: 420, cocoon: 810, ember: 1220, wing: 660 }[id];
    const level = weapon === 'smg' ? 0.19 : 0.27;
    this.playToolNoise(time, pitch, pitch * 0.36, 0.11, level);
    this.playImpactTone(sfxBus, time, pitch * 0.28, 54, 0.085, level * 0.62);
    if (id === 'mauler' && !killed) {
      this.playMaulerGroan(time + 0.015, weapon === 'smg' ? 0.16 : 0.24);
    } else if (id === 'ember' && !killed) {
      this.playEmberGroan(time + 0.015, weapon === 'smg' ? 0.15 : 0.23);
    } else if (id === 'wing' && !killed) {
      this.playWingGroan(time + 0.015, weapon === 'smg' ? 0.15 : 0.22);
    } else if (id === 'cocoon' && !killed) {
      this.playCocoonGroan(time + 0.015, weapon === 'smg' ? 0.16 : 0.24);
    }
    if (killed) {
      if (id === 'mauler') {
        this.playMaulerBurst(time + 0.03);
      } else if (id === 'ember') {
        this.playEmberAshDeath(time + 0.03);
      } else if (id === 'wing') {
        this.playWingDissolve(time + 0.02);
      } else {
        this.playCocoonDeath(time + 0.02);
      }
    }
  }

  private playMaulerGroan(now: number, level: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const jitter = 0.88 + Math.random() * 0.24;
    const dur = 0.24;
    const end = now + dur;
    const amp = ctx.createGain();
    amp.connect(sfxBus);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(level, now + 0.035);
    amp.gain.exponentialRampToValueAtTime(0.001, end);

    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.value = 22 * jitter;
    vibGain.gain.value = 14;
    vib.connect(vibGain);

    for (const [f0, f1, form0, form1, vol] of [
      [136 * jitter, 82 * jitter, 320, 175, 0.85],
      [215 * jitter, 128 * jitter, 760, 410, 0.5]
    ]) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, end);
      filter.type = 'bandpass';
      filter.Q.value = 3.2;
      filter.frequency.setValueAtTime(form0, now);
      filter.frequency.exponentialRampToValueAtTime(form1, end);
      g.gain.value = vol;
      vibGain.connect(osc.detune);
      osc.connect(filter).connect(g).connect(amp);
      osc.start(now);
      osc.stop(end);
    }
    vib.start(now);
    vib.stop(end);
    vib.onended = () => amp.disconnect();
    // Wet raspy breath behind the groan
    this.playToolNoise(now + 0.01, 560 * jitter, 220, dur * 0.85, level * 0.45);
  }

  private playMaulerBurst(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    // Heavy wet meat rupture + sub thud + cut-off death rattle
    this.playImpactTone(sfxBus, now, 118, 28, 0.28, 0.38);
    this.playToolNoise(now, 1480, 190, 0.24, 0.36);
    this.playToolNoise(now + 0.055, 2200, 420, 0.19, 0.29);
    this.playToolNoise(now + 0.13, 980, 260, 0.26, 0.22);
    this.playMaulerGroan(now, 0.22);
  }

  private playMaulerScream(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const end = now + 0.78;
    const amp = ctx.createGain();
    amp.connect(sfxBus);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(0.34, now + 0.045);
    amp.gain.linearRampToValueAtTime(0.28, now + 0.34);
    amp.gain.exponentialRampToValueAtTime(0.001, end);

    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.setValueAtTime(34, now);
    vib.frequency.exponentialRampToValueAtTime(16, end);
    vibGain.gain.setValueAtTime(38, now);
    vibGain.gain.linearRampToValueAtTime(14, end);
    vib.connect(vibGain);

    for (const [f0, fPeak, fEnd, form0, form1, vol] of [
      [190, 340, 118, 480, 240, 0.75],
      [285, 540, 185, 1320, 620, 0.62],
      [410, 740, 260, 2200, 980, 0.4]
    ]) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(fPeak, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(fEnd, end);
      filter.type = 'bandpass';
      filter.Q.value = 2.4;
      filter.frequency.setValueAtTime(form0, now);
      filter.frequency.exponentialRampToValueAtTime(form1, end);
      g.gain.value = vol;
      vibGain.connect(osc.detune);
      osc.connect(filter).connect(g).connect(amp);
      osc.start(now);
      osc.stop(end);
    }
    vib.start(now);
    vib.stop(end);
    vib.onended = () => amp.disconnect();
    this.playToolNoise(now, 900, 2900, 0.18, 0.24);
    this.playToolNoise(now + 0.12, 2600, 420, 0.52, 0.22);
  }

  private playEmberGroan(now: number, level: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const jitter = 0.9 + Math.random() * 0.22;
    const dur = 0.27;
    const end = now + dur;
    const amp = ctx.createGain();
    amp.connect(sfxBus);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(level, now + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.001, end);

    const crackle = ctx.createOscillator();
    const crackleGain = ctx.createGain();
    crackle.frequency.value = 38 * jitter;
    crackleGain.gain.value = 28;
    crackle.connect(crackleGain);

    for (const [f0, f1, form0, form1, vol] of [
      [245 * jitter, 142 * jitter, 680, 340, 0.72],
      [410 * jitter, 235 * jitter, 1580, 740, 0.52]
    ]) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, end);
      filter.type = 'bandpass';
      filter.Q.value = 2.8;
      filter.frequency.setValueAtTime(form0, now);
      filter.frequency.exponentialRampToValueAtTime(form1, end);
      g.gain.value = vol;
      crackleGain.connect(osc.detune);
      osc.connect(filter).connect(g).connect(amp);
      osc.start(now);
      osc.stop(end);
    }
    crackle.start(now);
    crackle.stop(end);
    crackle.onended = () => amp.disconnect();
    // Searing fire hiss & ember crackle layered over the moan
    this.playToolNoise(now, 2400 * jitter, 900, dur * 0.8, level * 0.55);
    this.playToolNoise(now + 0.06, 3600, 1400, 0.11, level * 0.35);
  }

  private playEmberAshDeath(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    // Dying furnace sigh + long crumbling ash hiss + soft ember pops
    this.playEmberGroan(now, 0.21);
    this.playToolNoise(now + 0.04, 2900, 420, 0.58, 0.26);
    this.playToolNoise(now + 0.18, 1600, 260, 0.46, 0.19);
    this.playImpactTone(sfxBus, now + 0.06, 130, 38, 0.34, 0.18);
  }

  private playEmberExplode(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    // Violent ignition blast + searing fire roar + scorched shriek
    this.playImpactTone(sfxBus, now, 165, 32, 0.42, 0.44);
    this.playToolNoise(now, 680, 3200, 0.18, 0.36);
    this.playToolNoise(now + 0.08, 2800, 280, 0.58, 0.34);
    this.playEmberGroan(now, 0.28);
  }

  private playWingGroan(now: number, level: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const jitter = 0.94 + Math.random() * 0.12;
    const dur = 0.36;
    const end = now + dur;
    const amp = ctx.createGain();
    amp.connect(sfxBus);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(level, now + 0.045);
    amp.gain.exponentialRampToValueAtTime(0.001, end);

    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.value = 6.5;
    vibGain.gain.value = 18;
    vib.connect(vibGain);

    // Dissonant weeping angelic choir (minor second + tritone cluster falling in pitch)
    for (const [f0, f1, vol] of [
      [523 * jitter, 415 * jitter, 0.52],
      [554 * jitter, 440 * jitter, 0.44],
      [740 * jitter, 587 * jitter, 0.32]
    ]) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, end);
      filter.type = 'bandpass';
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(f0 * 1.4, now);
      g.gain.value = vol;
      vibGain.connect(osc.detune);
      osc.connect(filter).connect(g).connect(amp);
      osc.start(now);
      osc.stop(end);
    }
    vib.start(now);
    vib.stop(end);
    vib.onended = () => amp.disconnect();
  }

  private playWingDissolve(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const end = now + 0.72;
    const amp = ctx.createGain();
    amp.connect(sfxBus);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(0.28, now + 0.04);
    amp.gain.exponentialRampToValueAtTime(0.001, end);

    // Radiant ascending celestial chord dissolving into bright shimmer
    for (const [f0, f1, vol] of [
      [440, 880, 0.42],
      [659, 1318, 0.36],
      [987, 1975, 0.28]
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, end);
      g.gain.value = vol;
      osc.connect(g).connect(amp);
      osc.start(now);
      osc.stop(end);
    }
    amp.gain.setValueAtTime(0.001, end);
    setTimeout(() => amp.disconnect(), 800);
    this.playToolNoise(now, 1400, 4800, 0.42, 0.24);
  }

  private playWingStrain(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const end = now + 1.18;
    const amp = ctx.createGain();
    amp.connect(sfxBus);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(0.32, now + 0.95);
    amp.gain.exponentialRampToValueAtTime(0.001, end);

    // Rising psychic pressure whine + trembling dissonant choir right before head explodes
    const voices: [number, number, OscillatorType, number][] = [
      [180, 740, 'sawtooth', 0.42],
      [520, 1420, 'triangle', 0.38],
      [548, 1510, 'sine', 0.34]
    ];
    for (const [f0, f1, type, vol] of voices) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, end);
      filter.type = 'bandpass';
      filter.Q.value = 3.0;
      filter.frequency.setValueAtTime(f0 * 1.5, now);
      filter.frequency.exponentialRampToValueAtTime(f1 * 1.5, end);
      g.gain.value = vol;
      osc.connect(filter).connect(g).connect(amp);
      osc.start(now);
      osc.stop(end);
    }
    setTimeout(() => amp.disconnect(), 1300);
    this.playToolNoise(now + 0.2, 600, 3200, 0.9, 0.2);
  }

  private playCocoonGroan(now: number, level: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const jitter = 0.88 + Math.random() * 0.24;
    const dur = 0.26;
    const end = now + dur;
    const amp = ctx.createGain();
    amp.connect(sfxBus);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(level, now + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.001, end);

    // Wet bubbling gurgle (fast LFO on lowpass-filtered sawtooth + slimy squelch noise)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 31 * jitter;
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain);

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(78 * jitter, end);
    filter.type = 'bandpass';
    filter.Q.value = 4.2;
    filter.frequency.setValueAtTime(520 * jitter, now);
    filter.frequency.exponentialRampToValueAtTime(210, end);
    lfoGain.connect(filter.frequency);
    osc.connect(filter).connect(amp);
    osc.start(now);
    osc.stop(end);
    lfo.start(now);
    lfo.stop(end);
    lfo.onended = () => amp.disconnect();
    this.playToolNoise(now, 1180 * jitter, 290, dur * 0.85, level * 0.6);
  }

  private playCocoonDeath(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    // Deflating wet membrane + slumping tentacles hitting the road
    this.playCocoonGroan(now, 0.25);
    this.playToolNoise(now + 0.04, 1340, 180, 0.52, 0.28);
    this.playImpactTone(sfxBus, now + 0.14, 112, 34, 0.34, 0.22);
    this.playToolNoise(now + 0.26, 780, 210, 0.34, 0.18);
  }

  playAlienPain(id: string, sustained: boolean) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const time = ctx.currentTime;
    const heat = id === 'ember';
    const voice = ctx.createOscillator();
    voice.type = 'sawtooth';
    const length = sustained ? 0.19 : 0.28;
    voice.frequency.setValueAtTime(heat ? 224 : 165, time);
    voice.frequency.exponentialRampToValueAtTime(heat ? 117 : 75, time + length);
    this.playImpactTone(sfxBus, time, heat ? 960 : 640, 360, length, sustained ? 0.15 : 0.29, voice, 1.2);
    this.playToolNoise(time + 0.02, heat ? 1420 : 720, heat ? 630 : 240, length, sustained ? 0.13 : 0.19);
  }

  playBossCue(id: 'low' | 'whip' | 'acid' | 'slam', warning: true): void;
  playBossCue(id: string, warning?: false): void;
  playBossCue(id: string, warning = false) {
    ensureAudioContext();
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const now = ctx.currentTime;
    const tone = (from: number, to: number, time: number, level: number, delay = 0) =>
      this.playImpactTone(sfxBus, now + delay, from, to, time, level);
    const noise = (from: number, to: number, time: number, level: number, delay = 0) =>
      this.playToolNoise(now + delay, from, to, time, level);
    if (warning) {
      const pitches = { low: 210, whip: 330, acid: 125, slam: 83 };
      const pitch = pitches[id as keyof typeof pitches];
      tone(pitch, pitch * 0.78, 0.19, 0.16);
      tone(pitch * 1.2, pitch * 0.6, 0.22, 0.12, 0.18);
    } else if (id === 'lnx-retreat') {
      // Distant LNX growl receding and muffling into shadow
      tone(74, 42, 0.85, 0.13);
      noise(360, 110, 0.78, 0.09, 0.08);
    } else if (id === 'organ-hit') {
      this.playHomunculusOrganHit(now);
    } else if (id === 'organ-rupture') {
      this.playHomunculusOrganRupture(now);
    } else if (id === 'face-roar') {
      this.playHomunculusRoar(now);
    } else if (id === 'fracture') {
      // Deep seismic earthquake + asphalt splitting + wet blood eruption
      this.playRoadCrack(0);
      this.playRoadCrack(-0.55);
      this.playRoadCrack(0.65);
      tone(58, 24, 1.85, 0.28);
      tone(94, 38, 1.45, 0.18, 0.12);
      noise(740, 95, 1.55, 0.24, 0.06);
      noise(1120, 260, 0.65, 0.19, 0.55); // blood surge hiss
    } else if (id === 'collapse') {
      this.playHomunculusCollapse(now);
    } else if (id === 'roar') {
      this.playRoadCrack(0);
      this.playRoadCrack(0.65);
      tone(170, 33, 1.25, 0.20);
      tone(420, 92, 0.76, 0.10, 0.15);
      noise(890, 105, 0.98, 0.18, 0.16);
    } else if (id === 'spit') {
      tone(210, 58, 0.24, 0.19);
      noise(310, 1690, 0.37, 0.23, 0.045);
    } else if (id === 'acid-burn') {
      noise(720, 2780, 1.36, 0.25);
      noise(1260, 390, 1.18, 0.19, 0.6);
      tone(315, 169, 0.78, 0.18, 0.18);
      tone(412, 102, 0.64, 0.11, 0.91);
    } else if (id === 'acid') {
      noise(470, 2200, 0.6, 0.19);
      tone(144, 48, 0.35, 0.14);
    } else if (id === 'low') {
      noise(610, 1750, 0.43, 0.25);
      noise(1280, 155, 0.47, 0.21, 0.25);
    } else if (id === 'grab-warning') {
      noise(920, 220, 0.68, 0.21);
      tone(54, 97, 0.61, 0.16);
    } else if (id === 'grab') {
      noise(370, 92, 0.46, 0.25);
      tone(117, 41, 0.33, 0.18);
    } else {
      noise(id === 'whip' ? 2400 : 680, 95, 0.42, 0.25);
      tone(id === 'slam' ? 88 : 150, 37, 0.36, 0.26);
    }
    this.duckScore(now);
  }

  private playHomunculusOrganHit(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const jitter = 0.88 + Math.random() * 0.24;
    // Wet fleshy squelch + arterial blood splatter
    this.playImpactTone(sfxBus, now, 190 * jitter, 58, 0.14, 0.24);
    this.playToolNoise(now, 1480 * jitter, 340, 0.16, 0.28);
    this.playToolNoise(now + 0.03, 2600, 620, 0.11, 0.17);

    // Multi-voice amalgamated agony moan (3 dissonant human throats groaning together)
    const dur = 0.36;
    const end = now + dur;
    const amp = ctx.createGain();
    amp.connect(sfxBus);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(0.24, now + 0.035);
    amp.gain.exponentialRampToValueAtTime(0.001, end);

    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.value = 19 * jitter;
    vibGain.gain.value = 26;
    vib.connect(vibGain);

    for (const [f0, f1, form0, form1, vol] of [
      [112 * jitter, 76 * jitter, 380, 210, 0.72],
      [168 * jitter, 118 * jitter, 790, 420, 0.56],
      [252 * jitter, 174 * jitter, 1420, 760, 0.38]
    ]) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, end);
      filter.type = 'bandpass';
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(form0, now);
      filter.frequency.exponentialRampToValueAtTime(form1, end);
      g.gain.value = vol;
      vibGain.connect(osc.detune);
      osc.connect(filter).connect(g).connect(amp);
      osc.start(now);
      osc.stop(end);
    }
    vib.start(now);
    vib.stop(end);
    vib.onended = () => amp.disconnect();
  }

  private playHomunculusOrganRupture(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    // Wet organ burst + bone cracking + agonizing multi-throat roar
    this.playImpactTone(sfxBus, now, 160, 34, 0.38, 0.38);
    this.playToolNoise(now, 1950, 240, 0.42, 0.34);
    this.playToolNoise(now + 0.08, 2900, 540, 0.24, 0.24);
    this.playRoadCrack(0);
    this.playHomunculusRoar(now + 0.06);
  }

  private playHomunculusCollapse(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    // Phase 1 (0 -> 1.76s): rising pressurized inflation & stretching flesh groan
    const swellEnd = now + 1.76;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.exponentialRampToValueAtTime(215, swellEnd);
    filter.type = 'bandpass';
    filter.Q.value = 2.8;
    filter.frequency.setValueAtTime(190, now);
    filter.frequency.exponentialRampToValueAtTime(980, swellEnd);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(0.28, swellEnd - 0.08);
    amp.gain.exponentialRampToValueAtTime(0.001, swellEnd + 0.04);
    osc.connect(filter).connect(amp).connect(sfxBus);
    osc.start(now);
    osc.stop(swellEnd + 0.05);
    osc.onended = () => amp.disconnect();

    for (const delay of [0.35, 0.85, 1.32]) {
      this.playToolNoise(now + delay, 1650, 380, 0.22, 0.22);
    }

    // Phase 2 (1.76s): massive wet gore detonation + organs raining onto asphalt
    this.playImpactTone(sfxBus, swellEnd, 140, 22, 0.72, 0.48);
    this.playToolNoise(swellEnd, 2400, 140, 0.85, 0.42);
    this.playToolNoise(swellEnd + 0.06, 3600, 420, 0.45, 0.32);
    this.playRoadCrack(0);
    for (const [delay, pitch] of [[2.28, 120], [2.46, 98], [2.68, 134], [2.92, 88]]) {
      this.playImpactTone(sfxBus, now + delay, pitch, 36, 0.14, 0.18);
      this.playToolNoise(now + delay, 1350, 280, 0.14, 0.17);
    }
  }

  playHomunculusRoar(now: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const end = now + 1.48;
    const amp = ctx.createGain();
    amp.connect(sfxBus);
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

  playAlienCue(id: string) {
    ensureAudioContext();
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const t = ctx.currentTime;
    const tone = (from: number, to: number, length: number, level: number, offset = 0) =>
      this.playImpactTone(sfxBus, t + offset, from, to, length, level);
    const noise = (from: number, to: number, length: number, level: number, offset = 0) =>
      this.playToolNoise(t + offset, from, to, length, level);
    switch (id) {
      case 'mauler':
        tone(87, 40, 0.42, 0.28);
        noise(410, 110, 0.43, 0.26, 0.04);
        break;
      case 'mauler-scream':
        this.playMaulerScream(t);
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
      case 'ember-explode':
        this.playEmberExplode(t);
        break;
      case 'wing':
        for (const offset of [0, 0.16, 0.36]) {
          noise(475, 120, 0.18, 0.26, offset);
          tone(138, 54, 0.17, 0.13, offset + 0.024);
        }
        break;
      case 'snatch':
        this.playWingDissolve(t);
        noise(1080, 138, 0.29, 0.22);
        tone(128, 48, 0.21, 0.14, 0.04);
        break;
      case 'wing-strain':
        this.playWingStrain(t);
        break;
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
        this.playImpactTone(sfxBus, t, 1160, 620, 0.97, 0.52, voice, 1.25);
        noise(610, 193, 0.68, 0.2);
        break;
      }
    }
  }

  playToolActivation(id: string) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const time = ctx.currentTime;
    if (id === 'sande') {
      this.playImpactTone(sfxBus, time, 430, 116, 0.27, 0.12);
      this.playImpactTone(sfxBus, time + 0.08, 310, 59, 0.34, 0.10);
    } else if (id === 'mask') {
      this.playImpactTone(sfxBus, time, 510, 190, 0.12, 0.09);
    } else if (id === 'injection') {
      this.playImpactTone(sfxBus, time + 0.11, 980, 310, 0.08, 0.11);
      this.playToolNoise(time + 0.17, 690, 82, 0.29, 0.22);
      this.playImpactTone(sfxBus, time + 0.23, 140, 52, 0.38, 0.16);
    } else if (id === 'anchor') {
      this.playImpactTone(sfxBus, time + 0.14, 1120, 245, 0.21, 0.19);
      this.playToolNoise(time + 0.17, 620, 110, 0.22, 0.16);
    } else if (id === 'lung') {
      this.playToolNoise(time + 0.22, 440, 104, 0.34, 0.20);
      this.playImpactTone(sfxBus, time + 0.64, 100, 45, 0.30, 0.15);
      this.playToolNoise(time + 1.05, 240, 780, 0.45, 0.18);
    } else if (id === 'jumpPad') {
      this.playToolNoise(time, 680, 180, 0.2, 0.13);
    } else if (id === 'grenade') {
      this.playImpactTone(sfxBus, time, 1700, 720, 0.085, 0.13);
      this.playToolNoise(time + 0.045, 720, 183, 0.22, 0.13);
    } else if (id === 'strength') {
      // Dry tension creak followed by crisp bone snap + dusty marrow puff synced to ConsumableView (t=0.36s)
      this.playImpactTone(sfxBus, time + 0.18, 420, 260, 0.11, 0.08);
      this.playImpactTone(sfxBus, time + 0.35, 1480, 320, 0.075, 0.19);
      this.playImpactTone(sfxBus, time + 0.39, 960, 180, 0.095, 0.17);
      this.playToolNoise(time + 0.37, 1800, 420, 0.30, 0.15);
    } else if (id === 'nail') {
      for (const [offset, pitch] of [[0.16, 980], [0.31, 820], [0.46, 1020]]) {
        this.playToolNoise(time + offset, pitch, 178, 0.10, 0.20);
      }
      this.playImpactTone(sfxBus, time + 0.60, 165, 80, 0.14, 0.10);
    }
  }

  playToolNoise(time: number, from: number, to: number, length: number, volume: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus || !shared.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = shared.noiseBuffer;
    this.playImpactTone(sfxBus, time, from, to, length, volume, noise);
  }

  playGrenadeExplosion() {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const time = ctx.currentTime;
    this.playImpactTone(sfxBus, time, 107, 33, 0.36, 0.25);
    this.playToolNoise(time, 1710, 94, 0.44, 0.29);
    this.playToolNoise(time + 0.12, 610, 138, 0.33, 0.14);
  }

  playRoadToolCue(cue: string) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const time = ctx.currentTime;
    if (cue === 'demolition') {
      this.playImpactTone(sfxBus, time, 180, 38, 0.26, 0.24);
      this.playToolNoise(time, 1540, 130, 0.36, 0.26);
    } else if (cue === 'swing') {
      this.playToolNoise(time, 460, 86, 0.17, 0.16);
    } else if (cue === 'bounce') {
      this.playImpactTone(sfxBus, time, 88, 250, 0.31, 0.20);
      this.playToolNoise(time, 400, 820, 0.2, 0.11);
    } else if (cue === 'landing') {
      this.playImpactTone(sfxBus, time, 114, 37, 0.23, 0.19);
      this.playToolNoise(time, 710, 80, 0.22, 0.16);
    }
  }

  playNailRecovery() {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const time = ctx.currentTime;
    this.playImpactTone(sfxBus, time, 151, 57, 0.44, 0.15);
    this.playToolNoise(time + 0.09, 580, 120, 0.38, 0.19);
    this.playToolNoise(time + 0.38, 390, 93, 0.31, 0.12);
  }

  playMaskedBreath() {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus || !shared.noiseBuffer) return;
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
    noise.connect(filter).connect(envelope).connect(sfxBus);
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
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const ring = ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1140, ctx.currentTime);
    ring.frequency.exponentialRampToValueAtTime(870, ctx.currentTime + 0.85);
    this.playImpactTone(sfxBus, ctx.currentTime, 1150, 900, 0.85, 0.12, ring, 1.3);
  }

  playPistolCue(cue: string, weapon = 'pistol') {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const time = ctx.currentTime;
    const output = sfxBus;
    const noise = (start: number, from: number, to: number, duration: number, volume: number) => {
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
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const t = ctx.currentTime;
    const output = sfxBus;
    this.playImpactTone(output, t, 104, 32, 0.27, 0.49);
    const grunt = ctx.createOscillator();
    grunt.type = 'sawtooth';
    grunt.frequency.setValueAtTime(157, t + 0.075);
    grunt.frequency.exponentialRampToValueAtTime(81, t + 0.43);
    this.playImpactTone(output, t + 0.075, 710, 390, 0.36, 0.45, grunt, 1.15);
  }

  playImpactTone(output: AudioNode, start: number, from: number, to: number, duration: number, level: number, source?: AudioScheduledSourceNode, resonance = 0.8) {
    const { ctx } = shared;
    if (!ctx) return;
    const gain = ctx.createGain();
    if (source) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = resonance;
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(to, start + duration);
      source.connect(filter).connect(gain);
    } else {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
      oscillator.connect(gain);
      source = oscillator;
    }
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    gain.connect(output);
    source.start(start);
    source.stop(start + duration);
  }

  playFallCry() {
    ensureAudioContext();
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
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
    source.connect(throat).connect(gain).connect(sfxBus);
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

  playLadderStep(side: number) {
    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const t = ctx.currentTime;
    const rung = ctx.createOscillator();
    const gain = ctx.createGain();
    rung.type = 'triangle';
    rung.frequency.setValueAtTime(side ? 405 : 465, t);
    rung.frequency.exponentialRampToValueAtTime(150, t + 0.12);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    rung.connect(gain).connect(sfxBus);
    rung.start(t);
    rung.stop(t + 0.14);
  }

  playClawCatch() {
    ensureAudioContext();

    if (this.hasPhaserAudio && this.scene.cache.audio.has(ASSET_KEYS.AUDIO.CLAW_CATCH)) {
      this.scene.sound.play(ASSET_KEYS.AUDIO.CLAW_CATCH, { volume: this.sfxVolume(1.0) });
      return;
    }

    const { ctx, sfxBus } = shared;
    if (!ctx || !sfxBus) return;
    const t = ctx.currentTime;
    const duration = 0.82;
    const noise = ctx.createBufferSource();
    noise.buffer = shared.noiseBuffer;
    noise.loop = true;

    const voice = ctx.createOscillator();
    const throat = ctx.createOscillator();
    const flutter = ctx.createOscillator();
    for (const [source, tuning] of [[voice, 1], [throat, 0.47]] as const) {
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
    output.connect(sfxBus);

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

/**
 * Macabre retro-horror laughing skull cackle for Nightmare Mode unlock & start taunt.
 * - 'unlock': eerie choral hollow bone cackle (multiple skulls laughing in unison)
 * - 'taunt': deep fiery skull cackle + crackling pixel-fire roar + hellish impact boom ("ESTÚPIDO")
 */
export function playSkullLaugh(variant: 'unlock' | 'taunt' = 'taunt') {
  const { ctx, sfxBus, noiseBuffer } = getSharedAudio();
  if (!ctx || !sfxBus) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime + 0.02;

  // Low ominous sub-impact when the overlay slams in
  const boomOsc = ctx.createOscillator();
  const boomGain = ctx.createGain();
  boomOsc.type = 'triangle';
  boomOsc.frequency.setValueAtTime(variant === 'taunt' ? 112 : 88, now);
  boomOsc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
  boomGain.gain.setValueAtTime(0.0001, now);
  boomGain.gain.linearRampToValueAtTime(variant === 'taunt' ? 0.42 : 0.28, now + 0.02);
  boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
  boomOsc.connect(boomGain).connect(sfxBus);
  boomOsc.start(now);
  boomOsc.stop(now + 0.65);

  // Crackling pixel-fire bed for the flaming skull taunt
  if (variant === 'taunt' && noiseBuffer) {
    const fire = ctx.createBufferSource();
    fire.buffer = noiseBuffer;
    fire.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.linearRampToValueAtTime(760, now + 0.5);
    bp.frequency.linearRampToValueAtTime(280, now + 2.2);
    bp.Q.value = 1.1;
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(0.0001, now);
    fg.gain.linearRampToValueAtTime(0.24, now + 0.14);
    fg.gain.setValueAtTime(0.22, now + 1.65);
    fg.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
    fire.connect(bp).connect(fg).connect(sfxBus);
    fire.start(now);
    fire.stop(now + 2.4);
  }

  // Descending staccato laughing syllables ("JA - JA - JA - JA - JA - JAAA")
  const syllables = variant === 'taunt'
    ? [
        { t: 0.12, f: 390, dur: 0.14, g: 0.26 },
        { t: 0.30, f: 355, dur: 0.14, g: 0.28 },
        { t: 0.49, f: 320, dur: 0.15, g: 0.30 },
        { t: 0.69, f: 285, dur: 0.15, g: 0.30 },
        { t: 0.90, f: 252, dur: 0.17, g: 0.29 },
        { t: 1.13, f: 218, dur: 0.34, g: 0.27 }
      ]
    : [
        { t: 0.16, f: 460, dur: 0.13, g: 0.20 },
        { t: 0.33, f: 415, dur: 0.13, g: 0.22 },
        { t: 0.51, f: 375, dur: 0.14, g: 0.24 },
        { t: 0.70, f: 340, dur: 0.14, g: 0.23 },
        { t: 0.90, f: 300, dur: 0.16, g: 0.22 },
        { t: 1.12, f: 265, dur: 0.30, g: 0.20 }
      ];

  for (const s of syllables) {
    const start = now + s.t;
    const end = start + s.dur;

    // Raspy vocal sawtooth + hollow bone-cavity bandpass formant
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const formant = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(s.f * 1.08, start);
    osc.frequency.exponentialRampToValueAtTime(s.f * 0.78, end);

    osc2.type = 'square';
    osc2.frequency.setValueAtTime(s.f * (variant === 'taunt' ? 0.5 : 1.498), start);
    osc2.frequency.exponentialRampToValueAtTime(s.f * (variant === 'taunt' ? 0.39 : 1.18), end);

    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(variant === 'taunt' ? 980 : 1240, start);
    formant.frequency.exponentialRampToValueAtTime(620, end);
    formant.Q.value = 3.2;

    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(s.g, start + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);

    const g2 = ctx.createGain();
    g2.gain.value = 0.45;

    osc.connect(formant);
    osc2.connect(g2).connect(formant);
    formant.connect(amp).connect(sfxBus);

    osc.start(start);
    osc2.start(start);
    osc.stop(end + 0.02);
    osc2.stop(end + 0.02);

    // Subtle dry teeth-clack click on each syllable
    if (noiseBuffer) {
      const clack = ctx.createBufferSource();
      clack.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2100;
      hp.Q.value = 2.4;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, start);
      cg.gain.linearRampToValueAtTime(0.11, start + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
      clack.connect(hp).connect(cg).connect(sfxBus);
      clack.start(start);
      clack.stop(start + 0.055);
    }
  }
}
