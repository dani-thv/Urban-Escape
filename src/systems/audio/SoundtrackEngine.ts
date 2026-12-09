import { shared } from './AudioEngine';

export type MusicTheme = 'menu' | 'run' | 'underground' | 'boss';

export interface TrackMeta {
  id: string;
  title: string;
  theme: MusicTheme;
}

type VoiceKind = 'feltPiano' | 'tapePad' | 'musicBox' | 'stauberKeys' | 'warmBass' | 'chipLead';

interface MelodyNote {
  /** 16th-note offset within the bar (0..15). */
  step: number;
  /** MIDI note number. */
  midi: number;
  /** Duration in 16th notes. */
  dur: number;
  /** Relative velocity 0..1. */
  vel?: number;
  /** Optional voice override. */
  voice?: VoiceKind;
}

interface BarChord {
  /** Bass root MIDI note. */
  bass: number;
  /** Chord voicing MIDI notes (3-4 notes). */
  notes: number[];
}

interface SectionSpec {
  chords: BarChord[];
  /** Melody per bar (indexed by bar % chords.length). */
  melody: MelodyNote[][];
  /** Optional counter-melody / music-box sparkles per bar. */
  sparkle?: MelodyNote[][];
  /** Pad intensity 0..1. */
  padLevel: number;
  /** Lead intensity 0..1. */
  leadLevel: number;
  /** Bass intensity 0..1. */
  bassLevel: number;
  /** If true, adds a subtle uncanny detune drift (Jack Stauber / horror turn). */
  uncanny?: boolean;
  /** If true, sparse C418 breathing moment (drops bass/rhythm). */
  sparse?: boolean;
}

interface TrackSpec {
  id: string;
  title: string;
  theme: MusicTheme;
  bpm: number;
  /** Primary keyboard/lead voice. */
  leadVoice: VoiceKind;
  /** Secondary voice for counter-melodies / B sections. */
  altVoice: VoiceKind;
  /** Reverb wet send 0..0.65. */
  reverbWet: number;
  /** Low-pass warmth cutoff Hz (calm state). */
  warmthHz: number;
  /** Tape wow/flutter depth in cents (Jack Stauber wobble). */
  wobbleCents: number;
  /** Subtle cassette hiss level (0..0.012). */
  tapeHiss: number;
  /** Ordered musical sections forming a full ~80-115s piece. */
  form: string[];
  sections: Record<string, SectionSpec>;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Creates a warm, dusty stereo impulse response (old hall / cassette reverb). */
function createLoFiReverbBuffer(ctx: AudioContext, seconds = 2.4): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    const alpha = 0.16; // Warm high-frequency rolloff
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 2.6) * (i < rate * 0.025 ? i / (rate * 0.025) : 1);
      const white = Math.random() * 2 - 1;
      lp += alpha * (white - lp);
      data[i] = lp * env * 0.55;
    }
  }
  return buf;
}

/** Gentle analog tape saturation curve. */
function createTapeCurve(): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * 1.45) / Math.tanh(1.45);
  }
  return curve;
}

let cachedReverb: AudioBuffer | null = null;
let cachedTapeCurve: Float32Array<ArrayBuffer> | null = null;

// ============================================================================
//  SOUNDTRACK COMPOSITIONS
//  Shared Escape LNX Leitmotif ("Motivo del Asfalto"):
//    Minor 6-note motif: 1 -> b3 -> 2 -> b7 -> b6 -> 5 (e.g. A - C - B - G - F - E)
//  Blends:
//    - C418: felt piano, warm add9/maj7 pads, breathing space, gentle dynamics
//    - Jack Stauber: cassette wow & flutter, chromatic mediants, uncanny sweet-to-eerie turns
//    - Undertale: memorable music-box & chip leitmotifs, borrowed minor iv nostalgia
// ============================================================================

const TRACKS: TrackSpec[] = [
  // --------------------------------------------------------------------------
  // MENU 1: "Luz de Sodio" (~96s, 70 BPM, A minor / C major / F minor iv)
  // Nostalgic felt-piano + distant tape pad + rusty music box.
  // --------------------------------------------------------------------------
  {
    id: 'menu-sodium',
    title: 'LUZ DE SODIO',
    theme: 'menu',
    bpm: 70,
    leadVoice: 'feltPiano',
    altVoice: 'musicBox',
    reverbWet: 0.44,
    warmthHz: 3100,
    wobbleCents: 6,
    tapeHiss: 0.006,
    form: ['intro', 'A', 'A', 'B', 'bridge', 'A2', 'outro'],
    sections: {
      intro: {
        padLevel: 0.85, leadLevel: 0.55, bassLevel: 0.4, sparse: true,
        chords: [
          { bass: 45, notes: [57, 60, 64, 67] }, // Am7
          { bass: 41, notes: [57, 60, 64, 65] }, // Fmaj7
          { bass: 48, notes: [60, 64, 67, 71] }, // Cmaj7
          { bass: 41, notes: [56, 60, 65, 68] }  // Fm (Undertale minor iv ache)
        ],
        melody: [
          [{ step: 0, midi: 69, dur: 6, vel: 0.65 }, { step: 8, midi: 72, dur: 6, vel: 0.58 }],
          [{ step: 0, midi: 71, dur: 8, vel: 0.55 }, { step: 10, midi: 67, dur: 6, vel: 0.5 }],
          [{ step: 0, midi: 64, dur: 10, vel: 0.52 }],
          [{ step: 4, midi: 68, dur: 6, vel: 0.6 }, { step: 10, midi: 67, dur: 6, vel: 0.5 }]
        ]
      },
      A: {
        padLevel: 0.9, leadLevel: 0.85, bassLevel: 0.72,
        chords: [
          { bass: 45, notes: [57, 60, 64, 67] }, // Am7
          { bass: 43, notes: [55, 59, 62, 67] }, // G6
          { bass: 41, notes: [53, 57, 60, 64] }, // Fmaj7
          { bass: 40, notes: [52, 56, 59, 64] }  // E7sus/E
        ],
        melody: [
          // Leitmotif: A - C - B - G - F - E
          [{ step: 0, midi: 69, dur: 4, vel: 0.8 }, { step: 4, midi: 72, dur: 4, vel: 0.78 }, { step: 8, midi: 71, dur: 6, vel: 0.74 }],
          [{ step: 0, midi: 67, dur: 6, vel: 0.72 }, { step: 8, midi: 69, dur: 4, vel: 0.65 }, { step: 12, midi: 67, dur: 4, vel: 0.6 }],
          [{ step: 0, midi: 65, dur: 6, vel: 0.76 }, { step: 6, midi: 64, dur: 6, vel: 0.72 }, { step: 12, midi: 60, dur: 4, vel: 0.62 }],
          [{ step: 0, midi: 64, dur: 8, vel: 0.7 }, { step: 10, midi: 68, dur: 5, vel: 0.64 }]
        ],
        sparkle: [
          [{ step: 12, midi: 81, dur: 4, vel: 0.32 }],
          [{ step: 6, midi: 79, dur: 4, vel: 0.28 }],
          [{ step: 10, midi: 76, dur: 4, vel: 0.3 }],
          [{ step: 8, midi: 76, dur: 4, vel: 0.26 }, { step: 14, midi: 79, dur: 3, vel: 0.24 }]
        ]
      },
      B: {
        padLevel: 0.95, leadLevel: 0.9, bassLevel: 0.78,
        chords: [
          { bass: 48, notes: [60, 64, 67, 71] }, // Cmaj7
          { bass: 45, notes: [57, 60, 64, 69] }, // Am9
          { bass: 41, notes: [53, 57, 60, 65] }, // Fmaj7
          { bass: 41, notes: [53, 56, 60, 65] }  // Fm (bittersweet shift)
        ],
        melody: [
          [{ step: 0, midi: 76, dur: 4, vel: 0.82 }, { step: 4, midi: 74, dur: 4, vel: 0.75 }, { step: 8, midi: 72, dur: 6, vel: 0.78 }],
          [{ step: 0, midi: 71, dur: 4, vel: 0.74 }, { step: 4, midi: 69, dur: 6, vel: 0.76 }, { step: 12, midi: 72, dur: 4, vel: 0.68 }],
          [{ step: 0, midi: 74, dur: 6, vel: 0.78 }, { step: 6, midi: 72, dur: 4, vel: 0.72 }, { step: 10, midi: 69, dur: 6, vel: 0.7 }],
          [{ step: 0, midi: 68, dur: 6, vel: 0.8 }, { step: 6, midi: 67, dur: 4, vel: 0.7 }, { step: 10, midi: 65, dur: 6, vel: 0.64 }]
        ],
        sparkle: [
          [{ step: 2, midi: 84, dur: 4, vel: 0.3 }, { step: 10, midi: 79, dur: 4, vel: 0.26 }],
          [{ step: 8, midi: 81, dur: 5, vel: 0.3 }],
          [{ step: 4, midi: 77, dur: 4, vel: 0.28 }, { step: 12, midi: 76, dur: 4, vel: 0.25 }],
          [{ step: 4, midi: 80, dur: 6, vel: 0.32 }]
        ]
      },
      bridge: {
        // Chromatic mediant eerie turn (Jack Stauber / uncanny memory)
        padLevel: 0.8, leadLevel: 0.72, bassLevel: 0.65, uncanny: true,
        chords: [
          { bass: 44, notes: [56, 60, 63, 67] }, // Abmaj7
          { bass: 40, notes: [52, 55, 59, 63] }, // Em(maj7) - unsettling!
          { bass: 42, notes: [54, 57, 60, 64] }, // F#m7b5
          { bass: 40, notes: [52, 56, 59, 62] }  // E7
        ],
        melody: [
          [{ step: 0, midi: 75, dur: 6, vel: 0.7, voice: 'musicBox' }, { step: 8, midi: 72, dur: 6, vel: 0.66, voice: 'musicBox' }],
          [{ step: 2, midi: 71, dur: 6, vel: 0.72, voice: 'musicBox' }, { step: 10, midi: 75, dur: 5, vel: 0.64, voice: 'musicBox' }],
          [{ step: 0, midi: 72, dur: 5, vel: 0.68, voice: 'musicBox' }, { step: 6, midi: 69, dur: 5, vel: 0.62, voice: 'musicBox' }, { step: 12, midi: 66, dur: 4, vel: 0.58, voice: 'musicBox' }],
          [{ step: 0, midi: 68, dur: 10, vel: 0.65, voice: 'feltPiano' }]
        ]
      },
      A2: {
        padLevel: 0.82, leadLevel: 0.78, bassLevel: 0.6,
        chords: [
          { bass: 45, notes: [57, 60, 64, 71] }, // Am(add9)
          { bass: 43, notes: [55, 59, 62, 69] }, // G(add9)
          { bass: 41, notes: [53, 57, 60, 67] }, // Fmaj9
          { bass: 45, notes: [57, 60, 64, 69] }  // Am
        ],
        melody: [
          [{ step: 0, midi: 81, dur: 4, vel: 0.65, voice: 'musicBox' }, { step: 4, midi: 84, dur: 4, vel: 0.62, voice: 'musicBox' }, { step: 8, midi: 83, dur: 6, vel: 0.6, voice: 'musicBox' }],
          [{ step: 0, midi: 79, dur: 6, vel: 0.58, voice: 'musicBox' }, { step: 8, midi: 76, dur: 6, vel: 0.55, voice: 'feltPiano' }],
          [{ step: 0, midi: 77, dur: 6, vel: 0.6, voice: 'feltPiano' }, { step: 6, midi: 76, dur: 6, vel: 0.56, voice: 'feltPiano' }],
          [{ step: 0, midi: 72, dur: 8, vel: 0.55, voice: 'feltPiano' }, { step: 8, midi: 69, dur: 8, vel: 0.5, voice: 'feltPiano' }]
        ]
      },
      outro: {
        padLevel: 0.65, leadLevel: 0.45, bassLevel: 0.3, sparse: true,
        chords: [
          { bass: 41, notes: [57, 60, 64] },
          { bass: 45, notes: [57, 60, 64, 69] }
        ],
        melody: [
          [{ step: 2, midi: 72, dur: 6, vel: 0.48, voice: 'musicBox' }, { step: 10, midi: 71, dur: 6, vel: 0.42, voice: 'musicBox' }],
          [{ step: 0, midi: 69, dur: 14, vel: 0.45, voice: 'feltPiano' }]
        ]
      }
    }
  },

  // --------------------------------------------------------------------------
  // MENU 2: "Cinta #04 (Estática)" (~90s, 68 BPM, D minor / Bb maj7 / Jack Stauber)
  // Warm wobbly cassette keys, sweet-but-off-kilter nostalgia, hypnotic bass.
  // --------------------------------------------------------------------------
  {
    id: 'menu-tape04',
    title: 'CINTA #04 (ESTÁTICA)',
    theme: 'menu',
    bpm: 68,
    leadVoice: 'stauberKeys',
    altVoice: 'musicBox',
    reverbWet: 0.36,
    warmthHz: 2550,
    wobbleCents: 12,
    tapeHiss: 0.009,
    form: ['intro', 'A', 'B', 'A', 'uncanny', 'B', 'outro'],
    sections: {
      intro: {
        padLevel: 0.7, leadLevel: 0.68, bassLevel: 0.55,
        chords: [
          { bass: 38, notes: [53, 57, 60, 64] }, // Dm9
          { bass: 46, notes: [53, 57, 62, 65] }, // Bbmaj7
          { bass: 43, notes: [53, 58, 62, 65] }, // Gm7
          { bass: 45, notes: [55, 57, 61, 64] }  // A7
        ],
        melody: [
          [{ step: 0, midi: 69, dur: 5, vel: 0.62 }, { step: 6, midi: 65, dur: 5, vel: 0.58 }, { step: 12, midi: 64, dur: 4, vel: 0.54 }],
          [{ step: 0, midi: 62, dur: 8, vel: 0.6 }, { step: 10, midi: 65, dur: 6, vel: 0.56 }],
          [{ step: 0, midi: 67, dur: 6, vel: 0.6 }, { step: 8, midi: 65, dur: 6, vel: 0.55 }],
          [{ step: 0, midi: 64, dur: 10, vel: 0.58 }]
        ]
      },
      A: {
        padLevel: 0.75, leadLevel: 0.84, bassLevel: 0.76,
        chords: [
          { bass: 38, notes: [53, 57, 60, 64] }, // Dm9
          { bass: 41, notes: [53, 57, 60, 64] }, // Fmaj7
          { bass: 46, notes: [53, 58, 62, 65] }, // Bbmaj7
          { bass: 44, notes: [53, 56, 61, 65] }  // Bbm/Ab (uncanny Stauber twist)
        ],
        melody: [
          [{ step: 0, midi: 74, dur: 3, vel: 0.78 }, { step: 4, midi: 77, dur: 3, vel: 0.76 }, { step: 8, midi: 76, dur: 5, vel: 0.72 }, { step: 14, midi: 74, dur: 2, vel: 0.6 }],
          [{ step: 0, midi: 72, dur: 6, vel: 0.74 }, { step: 8, midi: 69, dur: 4, vel: 0.68 }, { step: 12, midi: 72, dur: 4, vel: 0.66 }],
          [{ step: 0, midi: 74, dur: 4, vel: 0.76 }, { step: 4, midi: 72, dur: 4, vel: 0.7 }, { step: 8, midi: 69, dur: 6, vel: 0.72 }],
          [{ step: 0, midi: 68, dur: 6, vel: 0.76 }, { step: 6, midi: 67, dur: 4, vel: 0.68 }, { step: 10, midi: 65, dur: 6, vel: 0.64 }]
        ],
        sparkle: [
          [{ step: 10, midi: 81, dur: 4, vel: 0.28 }],
          [{ step: 6, midi: 79, dur: 4, vel: 0.25 }],
          [{ step: 12, midi: 77, dur: 4, vel: 0.28 }],
          [{ step: 8, midi: 73, dur: 5, vel: 0.3 }]
        ]
      },
      B: {
        padLevel: 0.85, leadLevel: 0.82, bassLevel: 0.74,
        chords: [
          { bass: 43, notes: [55, 58, 62, 65] }, // Gm7
          { bass: 48, notes: [55, 60, 64, 67] }, // C9
          { bass: 41, notes: [53, 57, 60, 64] }, // Fmaj7
          { bass: 46, notes: [53, 58, 62, 65] }  // Bbmaj7
        ],
        melody: [
          [{ step: 0, midi: 70, dur: 4, vel: 0.74 }, { step: 4, midi: 74, dur: 4, vel: 0.76 }, { step: 8, midi: 72, dur: 6, vel: 0.72 }],
          [{ step: 0, midi: 76, dur: 4, vel: 0.78 }, { step: 4, midi: 74, dur: 4, vel: 0.72 }, { step: 8, midi: 72, dur: 6, vel: 0.7 }],
          [{ step: 0, midi: 69, dur: 6, vel: 0.74 }, { step: 8, midi: 72, dur: 4, vel: 0.68 }, { step: 12, midi: 69, dur: 4, vel: 0.64 }],
          [{ step: 0, midi: 65, dur: 8, vel: 0.7 }, { step: 10, midi: 64, dur: 6, vel: 0.64 }]
        ]
      },
      uncanny: {
        padLevel: 0.78, leadLevel: 0.72, bassLevel: 0.62, uncanny: true,
        chords: [
          { bass: 42, notes: [54, 57, 61, 64] }, // F#m7 (chromatic mediant)
          { bass: 38, notes: [53, 57, 60, 64] }, // Dm9
          { bass: 39, notes: [51, 55, 58, 62] }, // Ebmaj7 (Neapolitan float)
          { bass: 45, notes: [55, 57, 61, 64] }  // A7
        ],
        melody: [
          [{ step: 0, midi: 73, dur: 6, vel: 0.68, voice: 'musicBox' }, { step: 8, midi: 76, dur: 6, vel: 0.62, voice: 'musicBox' }],
          [{ step: 0, midi: 74, dur: 6, vel: 0.66, voice: 'musicBox' }, { step: 8, midi: 72, dur: 6, vel: 0.6, voice: 'musicBox' }],
          [{ step: 0, midi: 70, dur: 6, vel: 0.7, voice: 'stauberKeys' }, { step: 8, midi: 67, dur: 6, vel: 0.62, voice: 'stauberKeys' }],
          [{ step: 0, midi: 69, dur: 8, vel: 0.65, voice: 'stauberKeys' }, { step: 10, midi: 67, dur: 5, vel: 0.58, voice: 'musicBox' }]
        ]
      },
      outro: {
        padLevel: 0.6, leadLevel: 0.45, bassLevel: 0.35, sparse: true,
        chords: [
          { bass: 46, notes: [53, 58, 62] },
          { bass: 38, notes: [53, 57, 62, 64] }
        ],
        melody: [
          [{ step: 4, midi: 74, dur: 6, vel: 0.46, voice: 'musicBox' }],
          [{ step: 0, midi: 69, dur: 12, vel: 0.44, voice: 'stauberKeys' }]
        ]
      }
    }
  },

  // --------------------------------------------------------------------------
  // MENU 3: "Recuerdo del Asfalto" (~106s, 62 BPM, E minor / C Lydian — C418)
  // Ultra-spacious, floating piano & bells, deeply serene yet ghostly.
  // --------------------------------------------------------------------------
  {
    id: 'menu-asphalt-memory',
    title: 'RECUERDO DEL ASFALTO',
    theme: 'menu',
    bpm: 62,
    leadVoice: 'feltPiano',
    altVoice: 'musicBox',
    reverbWet: 0.56,
    warmthHz: 3400,
    wobbleCents: 5,
    tapeHiss: 0.005,
    form: ['intro', 'A', 'B', 'breath', 'A', 'bridge', 'outro'],
    sections: {
      intro: {
        padLevel: 0.9, leadLevel: 0.5, bassLevel: 0.3, sparse: true,
        chords: [
          { bass: 40, notes: [55, 59, 64, 66] }, // Em9
          { bass: 48, notes: [55, 60, 64, 66] }, // Cmaj7#11 (Lydian C418)
          { bass: 43, notes: [55, 59, 62, 66] }, // Gmaj7
          { bass: 47, notes: [54, 59, 62, 66] }  // Bm7
        ],
        melody: [
          [{ step: 4, midi: 71, dur: 8, vel: 0.55 }],
          [{ step: 2, midi: 76, dur: 6, vel: 0.52 }, { step: 10, midi: 78, dur: 6, vel: 0.48 }],
          [{ step: 0, midi: 74, dur: 10, vel: 0.5 }],
          [{ step: 6, midi: 71, dur: 8, vel: 0.46 }]
        ]
      },
      A: {
        padLevel: 0.92, leadLevel: 0.82, bassLevel: 0.68,
        chords: [
          { bass: 40, notes: [55, 59, 64, 66] }, // Em9
          { bass: 48, notes: [55, 60, 64, 71] }, // Cmaj7
          { bass: 45, notes: [57, 60, 64, 67] }, // Am7
          { bass: 47, notes: [54, 59, 62, 66] }  // Bm7
        ],
        melody: [
          [{ step: 0, midi: 76, dur: 4, vel: 0.76 }, { step: 4, midi: 79, dur: 4, vel: 0.74 }, { step: 8, midi: 78, dur: 6, vel: 0.7 }],
          [{ step: 0, midi: 74, dur: 6, vel: 0.72 }, { step: 8, midi: 72, dur: 6, vel: 0.68 }],
          [{ step: 0, midi: 71, dur: 6, vel: 0.72 }, { step: 6, midi: 69, dur: 6, vel: 0.66 }, { step: 12, midi: 72, dur: 4, vel: 0.62 }],
          [{ step: 0, midi: 71, dur: 10, vel: 0.68 }]
        ],
        sparkle: [
          [{ step: 10, midi: 83, dur: 4, vel: 0.28 }],
          [{ step: 6, midi: 84, dur: 4, vel: 0.26 }],
          [{ step: 10, midi: 81, dur: 4, vel: 0.24 }],
          [{ step: 8, midi: 78, dur: 6, vel: 0.28 }]
        ]
      },
      B: {
        padLevel: 0.95, leadLevel: 0.84, bassLevel: 0.72,
        chords: [
          { bass: 48, notes: [55, 60, 64, 66] }, // Cmaj7#11
          { bass: 50, notes: [57, 62, 66, 69] }, // D6/9
          { bass: 40, notes: [55, 59, 64, 66] }, // Em9
          { bass: 48, notes: [55, 60, 63, 67] }  // Cm (bittersweet minor iv of G)
        ],
        melody: [
          [{ step: 0, midi: 78, dur: 4, vel: 0.76 }, { step: 4, midi: 79, dur: 4, vel: 0.74 }, { step: 8, midi: 83, dur: 6, vel: 0.78 }],
          [{ step: 0, midi: 81, dur: 6, vel: 0.74 }, { step: 8, midi: 78, dur: 6, vel: 0.7 }],
          [{ step: 0, midi: 76, dur: 6, vel: 0.72 }, { step: 8, midi: 74, dur: 6, vel: 0.68 }],
          [{ step: 0, midi: 75, dur: 6, vel: 0.76 }, { step: 6, midi: 74, dur: 4, vel: 0.68 }, { step: 10, midi: 72, dur: 6, vel: 0.64 }]
        ]
      },
      breath: {
        padLevel: 0.75, leadLevel: 0.42, bassLevel: 0.15, sparse: true,
        chords: [
          { bass: 40, notes: [59, 64, 66] },
          { bass: 43, notes: [59, 62, 66] }
        ],
        melody: [
          [{ step: 6, midi: 83, dur: 6, vel: 0.42, voice: 'musicBox' }],
          [{ step: 4, midi: 78, dur: 8, vel: 0.38, voice: 'musicBox' }]
        ]
      },
      bridge: {
        padLevel: 0.82, leadLevel: 0.7, bassLevel: 0.6, uncanny: true,
        chords: [
          { bass: 44, notes: [56, 60, 63, 67] }, // Abmaj7
          { bass: 42, notes: [54, 57, 61, 64] }, // F#m7
          { bass: 45, notes: [57, 60, 64, 67] }, // Am7
          { bass: 47, notes: [54, 59, 63, 66] }  // B7
        ],
        melody: [
          [{ step: 0, midi: 79, dur: 6, vel: 0.65, voice: 'musicBox' }, { step: 8, midi: 75, dur: 6, vel: 0.6, voice: 'musicBox' }],
          [{ step: 0, midi: 76, dur: 6, vel: 0.64, voice: 'musicBox' }, { step: 8, midi: 73, dur: 6, vel: 0.58, voice: 'musicBox' }],
          [{ step: 0, midi: 72, dur: 6, vel: 0.62, voice: 'feltPiano' }, { step: 8, midi: 71, dur: 6, vel: 0.58, voice: 'feltPiano' }],
          [{ step: 0, midi: 75, dur: 10, vel: 0.6, voice: 'feltPiano' }]
        ]
      },
      outro: {
        padLevel: 0.65, leadLevel: 0.45, bassLevel: 0.25, sparse: true,
        chords: [
          { bass: 48, notes: [55, 60, 64] },
          { bass: 40, notes: [55, 59, 64, 66] }
        ],
        melody: [
          [{ step: 4, midi: 76, dur: 6, vel: 0.45, voice: 'musicBox' }],
          [{ step: 0, midi: 71, dur: 14, vel: 0.44, voice: 'feltPiano' }]
        ]
      }
    }
  },

  // --------------------------------------------------------------------------
  // RUN 1: "Kilómetro Vacío" (~98s, 84 BPM, A minor / F maj7 -> F minor)
  // Hypnotic highway calm + synced LNX pursuit layer.
  // --------------------------------------------------------------------------
  {
    id: 'run-empty-km',
    title: 'KILÓMETRO VACÍO',
    theme: 'run',
    bpm: 84,
    leadVoice: 'feltPiano',
    altVoice: 'musicBox',
    reverbWet: 0.36,
    warmthHz: 3300,
    wobbleCents: 6,
    tapeHiss: 0.004,
    form: ['A', 'A', 'B', 'bridge', 'A', 'B', 'coda'],
    sections: {
      A: {
        padLevel: 0.8, leadLevel: 0.82, bassLevel: 0.78,
        chords: [
          { bass: 45, notes: [57, 60, 64, 67] }, // Am7
          { bass: 41, notes: [53, 57, 60, 64] }, // Fmaj7
          { bass: 48, notes: [60, 64, 67, 71] }, // Cmaj7
          { bass: 43, notes: [55, 59, 62, 67] }  // G
        ],
        melody: [
          [{ step: 0, midi: 69, dur: 4, vel: 0.76 }, { step: 4, midi: 72, dur: 4, vel: 0.74 }, { step: 8, midi: 71, dur: 4, vel: 0.7 }, { step: 12, midi: 67, dur: 4, vel: 0.65 }],
          [{ step: 0, midi: 65, dur: 6, vel: 0.74 }, { step: 8, midi: 64, dur: 6, vel: 0.68 }],
          [{ step: 0, midi: 72, dur: 4, vel: 0.76 }, { step: 6, midi: 71, dur: 4, vel: 0.7 }, { step: 12, midi: 69, dur: 4, vel: 0.66 }],
          [{ step: 0, midi: 67, dur: 8, vel: 0.7 }, { step: 10, midi: 64, dur: 5, vel: 0.62 }]
        ],
        sparkle: [
          [{ step: 6, midi: 81, dur: 4, vel: 0.25 }],
          [{ step: 10, midi: 76, dur: 4, vel: 0.24 }],
          [{ step: 8, midi: 79, dur: 4, vel: 0.25 }],
          [{ step: 12, midi: 74, dur: 4, vel: 0.24 }]
        ]
      },
      B: {
        padLevel: 0.88, leadLevel: 0.86, bassLevel: 0.82,
        chords: [
          { bass: 38, notes: [53, 57, 60, 64] }, // Dm9
          { bass: 45, notes: [57, 60, 64, 67] }, // Am7
          { bass: 41, notes: [53, 57, 60, 64] }, // Fmaj7
          { bass: 41, notes: [53, 56, 60, 65] }  // Fm
        ],
        melody: [
          [{ step: 0, midi: 74, dur: 4, vel: 0.78 }, { step: 4, midi: 76, dur: 4, vel: 0.76 }, { step: 8, midi: 77, dur: 6, vel: 0.78 }],
          [{ step: 0, midi: 76, dur: 4, vel: 0.74 }, { step: 4, midi: 72, dur: 6, vel: 0.72 }, { step: 12, midi: 71, dur: 4, vel: 0.66 }],
          [{ step: 0, midi: 69, dur: 6, vel: 0.74 }, { step: 8, midi: 72, dur: 6, vel: 0.7 }],
          [{ step: 0, midi: 68, dur: 6, vel: 0.78 }, { step: 8, midi: 67, dur: 6, vel: 0.68 }]
        ]
      },
      bridge: {
        padLevel: 0.74, leadLevel: 0.72, bassLevel: 0.64, uncanny: true,
        chords: [
          { bass: 44, notes: [56, 60, 63, 67] }, // Abmaj7
          { bass: 43, notes: [55, 58, 62, 65] }, // Gm7
          { bass: 42, notes: [54, 57, 60, 64] }, // F#m7b5
          { bass: 40, notes: [52, 56, 59, 64] }  // E
        ],
        melody: [
          [{ step: 0, midi: 75, dur: 4, vel: 0.7, voice: 'musicBox' }, { step: 6, midi: 72, dur: 4, vel: 0.66, voice: 'musicBox' }, { step: 12, midi: 75, dur: 4, vel: 0.62, voice: 'musicBox' }],
          [{ step: 0, midi: 74, dur: 6, vel: 0.68, voice: 'musicBox' }, { step: 8, midi: 70, dur: 6, vel: 0.64, voice: 'musicBox' }],
          [{ step: 0, midi: 72, dur: 6, vel: 0.66, voice: 'musicBox' }, { step: 8, midi: 69, dur: 6, vel: 0.62, voice: 'musicBox' }],
          [{ step: 0, midi: 68, dur: 10, vel: 0.68, voice: 'feltPiano' }]
        ]
      },
      coda: {
        padLevel: 0.7, leadLevel: 0.55, bassLevel: 0.45, sparse: true,
        chords: [
          { bass: 41, notes: [53, 57, 60, 64] },
          { bass: 45, notes: [57, 60, 64, 69] }
        ],
        melody: [
          [{ step: 2, midi: 72, dur: 6, vel: 0.55, voice: 'musicBox' }],
          [{ step: 0, midi: 69, dur: 12, vel: 0.52, voice: 'feltPiano' }]
        ]
      }
    }
  },

  // --------------------------------------------------------------------------
  // RUN 2: "Niebla en el Parabrisas" (~94s, 78 BPM, G minor / Eb maj7 — Stauber + C418)
  // Warm midnight tape keys, surreal lonely highway atmosphere.
  // --------------------------------------------------------------------------
  {
    id: 'run-windshield-fog',
    title: 'NIEBLA EN EL PARABRISAS',
    theme: 'run',
    bpm: 78,
    leadVoice: 'stauberKeys',
    altVoice: 'musicBox',
    reverbWet: 0.34,
    warmthHz: 2700,
    wobbleCents: 10,
    tapeHiss: 0.006,
    form: ['A', 'B', 'A', 'uncanny', 'B', 'coda'],
    sections: {
      A: {
        padLevel: 0.78, leadLevel: 0.84, bassLevel: 0.78,
        chords: [
          { bass: 43, notes: [55, 58, 62, 65] }, // Gm7
          { bass: 39, notes: [55, 58, 62, 63] }, // Ebmaj7
          { bass: 48, notes: [55, 60, 63, 67] }, // Cm7
          { bass: 45, notes: [54, 57, 60, 62] }  // D7/A
        ],
        melody: [
          [{ step: 0, midi: 74, dur: 4, vel: 0.78 }, { step: 4, midi: 70, dur: 4, vel: 0.72 }, { step: 8, midi: 72, dur: 4, vel: 0.74 }, { step: 12, midi: 74, dur: 4, vel: 0.7 }],
          [{ step: 0, midi: 75, dur: 6, vel: 0.78 }, { step: 8, midi: 74, dur: 4, vel: 0.7 }, { step: 12, midi: 70, dur: 4, vel: 0.66 }],
          [{ step: 0, midi: 72, dur: 6, vel: 0.74 }, { step: 8, midi: 67, dur: 6, vel: 0.68 }],
          [{ step: 0, midi: 69, dur: 6, vel: 0.72 }, { step: 8, midi: 66, dur: 6, vel: 0.66 }]
        ]
      },
      B: {
        padLevel: 0.84, leadLevel: 0.84, bassLevel: 0.8,
        chords: [
          { bass: 46, notes: [53, 58, 62, 65] }, // Bbmaj7
          { bass: 41, notes: [53, 57, 60, 65] }, // F
          { bass: 39, notes: [55, 58, 62, 63] }, // Ebmaj7
          { bass: 39, notes: [54, 58, 61, 63] }  // Ebm (dark twist)
        ],
        melody: [
          [{ step: 0, midi: 77, dur: 4, vel: 0.78 }, { step: 4, midi: 74, dur: 4, vel: 0.74 }, { step: 8, midi: 72, dur: 6, vel: 0.72 }],
          [{ step: 0, midi: 74, dur: 4, vel: 0.74 }, { step: 4, midi: 72, dur: 4, vel: 0.7 }, { step: 8, midi: 69, dur: 6, vel: 0.7 }],
          [{ step: 0, midi: 70, dur: 6, vel: 0.74 }, { step: 8, midi: 74, dur: 6, vel: 0.72 }],
          [{ step: 0, midi: 73, dur: 6, vel: 0.78 }, { step: 8, midi: 70, dur: 6, vel: 0.68 }]
        ]
      },
      uncanny: {
        padLevel: 0.72, leadLevel: 0.74, bassLevel: 0.66, uncanny: true,
        chords: [
          { bass: 47, notes: [54, 59, 63, 66] }, // Bmaj7 (surreal mediant)
          { bass: 43, notes: [55, 58, 62, 65] }, // Gm7
          { bass: 40, notes: [52, 55, 59, 62] }, // Em7
          { bass: 42, notes: [54, 57, 60, 62] }  // D7/F#
        ],
        melody: [
          [{ step: 0, midi: 78, dur: 5, vel: 0.68, voice: 'musicBox' }, { step: 8, midi: 75, dur: 5, vel: 0.62, voice: 'musicBox' }],
          [{ step: 0, midi: 74, dur: 6, vel: 0.66, voice: 'musicBox' }, { step: 8, midi: 70, dur: 6, vel: 0.62, voice: 'musicBox' }],
          [{ step: 0, midi: 71, dur: 6, vel: 0.68, voice: 'stauberKeys' }, { step: 8, midi: 67, dur: 6, vel: 0.62, voice: 'stauberKeys' }],
          [{ step: 0, midi: 69, dur: 10, vel: 0.66, voice: 'stauberKeys' }]
        ]
      },
      coda: {
        padLevel: 0.65, leadLevel: 0.5, bassLevel: 0.4, sparse: true,
        chords: [
          { bass: 39, notes: [55, 58, 62] },
          { bass: 43, notes: [55, 58, 62, 67] }
        ],
        melody: [
          [{ step: 4, midi: 74, dur: 6, vel: 0.5, voice: 'musicBox' }],
          [{ step: 0, midi: 70, dur: 12, vel: 0.48, voice: 'stauberKeys' }]
        ]
      }
    }
  },

  // --------------------------------------------------------------------------
  // RUN 3: "Eco de la Ruta" (~106s, 88 BPM, D minor / Bb maj7 — Undertale + C418)
  // Driving yet poignant music-box + felt-piano leitmotif journey.
  // --------------------------------------------------------------------------
  {
    id: 'run-route-echo',
    title: 'ECO DE LA RUTA',
    theme: 'run',
    bpm: 88,
    leadVoice: 'musicBox',
    altVoice: 'feltPiano',
    reverbWet: 0.4,
    warmthHz: 3500,
    wobbleCents: 6,
    tapeHiss: 0.004,
    form: ['A', 'A', 'B', 'bridge', 'A', 'B', 'coda'],
    sections: {
      A: {
        padLevel: 0.82, leadLevel: 0.82, bassLevel: 0.8,
        chords: [
          { bass: 38, notes: [53, 57, 62, 64] }, // Dm(add9)
          { bass: 48, notes: [55, 60, 64, 67] }, // C
          { bass: 46, notes: [53, 58, 62, 65] }, // Bbmaj7
          { bass: 45, notes: [55, 57, 61, 64] }  // A7
        ],
        melody: [
          // Leitmotif transposed to D minor: D - F - E - C - Bb - A
          [{ step: 0, midi: 74, dur: 4, vel: 0.78 }, { step: 4, midi: 77, dur: 4, vel: 0.76 }, { step: 8, midi: 76, dur: 4, vel: 0.72 }, { step: 12, midi: 72, dur: 4, vel: 0.68 }],
          [{ step: 0, midi: 70, dur: 6, vel: 0.74 }, { step: 8, midi: 69, dur: 6, vel: 0.7 }],
          [{ step: 0, midi: 74, dur: 4, vel: 0.76 }, { step: 6, midi: 72, dur: 4, vel: 0.7 }, { step: 12, midi: 70, dur: 4, vel: 0.66 }],
          [{ step: 0, midi: 69, dur: 8, vel: 0.72 }, { step: 10, midi: 73, dur: 5, vel: 0.64 }]
        ]
      },
      B: {
        padLevel: 0.9, leadLevel: 0.85, bassLevel: 0.82,
        chords: [
          { bass: 41, notes: [53, 57, 60, 64] }, // Fmaj7
          { bass: 48, notes: [55, 60, 64, 67] }, // C
          { bass: 43, notes: [55, 58, 62, 65] }, // Gm7
          { bass: 46, notes: [53, 56, 61, 65] }  // Bbm
        ],
        melody: [
          [{ step: 0, midi: 77, dur: 4, vel: 0.8, voice: 'feltPiano' }, { step: 4, midi: 79, dur: 4, vel: 0.76, voice: 'feltPiano' }, { step: 8, midi: 81, dur: 6, vel: 0.78, voice: 'feltPiano' }],
          [{ step: 0, midi: 79, dur: 4, vel: 0.74, voice: 'feltPiano' }, { step: 4, midi: 76, dur: 6, vel: 0.72, voice: 'feltPiano' }, { step: 12, midi: 74, dur: 4, vel: 0.68, voice: 'feltPiano' }],
          [{ step: 0, midi: 74, dur: 6, vel: 0.74, voice: 'feltPiano' }, { step: 8, midi: 70, dur: 6, vel: 0.7, voice: 'feltPiano' }],
          [{ step: 0, midi: 73, dur: 6, vel: 0.78, voice: 'feltPiano' }, { step: 8, midi: 72, dur: 6, vel: 0.68, voice: 'feltPiano' }]
        ]
      },
      bridge: {
        padLevel: 0.75, leadLevel: 0.72, bassLevel: 0.65, uncanny: true,
        chords: [
          { bass: 39, notes: [51, 55, 58, 62] }, // Ebmaj7
          { bass: 38, notes: [53, 57, 62, 64] }, // Dm9
          { bass: 44, notes: [56, 60, 63, 67] }, // Abmaj7
          { bass: 45, notes: [55, 57, 61, 64] }  // A7
        ],
        melody: [
          [{ step: 0, midi: 79, dur: 6, vel: 0.68 }, { step: 8, midi: 75, dur: 6, vel: 0.62 }],
          [{ step: 0, midi: 74, dur: 6, vel: 0.66 }, { step: 8, midi: 72, dur: 6, vel: 0.62 }],
          [{ step: 0, midi: 75, dur: 6, vel: 0.68 }, { step: 8, midi: 72, dur: 6, vel: 0.64 }],
          [{ step: 0, midi: 73, dur: 10, vel: 0.66 }]
        ]
      },
      coda: {
        padLevel: 0.68, leadLevel: 0.52, bassLevel: 0.4, sparse: true,
        chords: [
          { bass: 46, notes: [53, 58, 62] },
          { bass: 38, notes: [53, 57, 62] }
        ],
        melody: [
          [{ step: 4, midi: 77, dur: 6, vel: 0.5 }],
          [{ step: 0, midi: 74, dur: 12, vel: 0.48 }]
        ]
      }
    }
  },

  // --------------------------------------------------------------------------
  // UNDERGROUND 1: "Goteo en la Cisterna" (~88s, 60 BPM, F# minor Dorian)
  // Deep cavernous echoes, muffled piano drops, lonely subterranean calm.
  // --------------------------------------------------------------------------
  {
    id: 'ug-cistern',
    title: 'GOTEO EN LA CISTERNA',
    theme: 'underground',
    bpm: 60,
    leadVoice: 'musicBox',
    altVoice: 'feltPiano',
    reverbWet: 0.62,
    warmthHz: 2200,
    wobbleCents: 9,
    tapeHiss: 0.007,
    form: ['A', 'B', 'A', 'uncanny', 'outro'],
    sections: {
      A: {
        padLevel: 0.9, leadLevel: 0.72, bassLevel: 0.78, sparse: true,
        chords: [
          { bass: 42, notes: [54, 57, 61, 64] }, // F#m7
          { bass: 40, notes: [52, 56, 59, 64] }, // E
          { bass: 38, notes: [54, 57, 61, 62] }, // Dmaj7
          { bass: 37, notes: [52, 56, 59, 61] }  // C#m7
        ],
        melody: [
          [{ step: 0, midi: 73, dur: 6, vel: 0.68 }, { step: 10, midi: 76, dur: 5, vel: 0.6 }],
          [{ step: 2, midi: 74, dur: 6, vel: 0.64 }, { step: 12, midi: 71, dur: 4, vel: 0.56 }],
          [{ step: 0, midi: 73, dur: 8, vel: 0.66 }, { step: 10, midi: 69, dur: 6, vel: 0.58 }],
          [{ step: 4, midi: 68, dur: 10, vel: 0.6 }]
        ]
      },
      B: {
        padLevel: 0.92, leadLevel: 0.75, bassLevel: 0.82,
        chords: [
          { bass: 47, notes: [54, 59, 62, 66] }, // Bm7
          { bass: 42, notes: [54, 57, 61, 64] }, // F#m7
          { bass: 44, notes: [56, 59, 62, 66] }, // G#m7b5
          { bass: 37, notes: [53, 56, 59, 61] }  // C#7
        ],
        melody: [
          [{ step: 0, midi: 78, dur: 6, vel: 0.7, voice: 'feltPiano' }, { step: 8, midi: 76, dur: 6, vel: 0.64, voice: 'feltPiano' }],
          [{ step: 0, midi: 73, dur: 6, vel: 0.68, voice: 'feltPiano' }, { step: 8, midi: 71, dur: 6, vel: 0.62, voice: 'feltPiano' }],
          [{ step: 0, midi: 74, dur: 6, vel: 0.68, voice: 'musicBox' }, { step: 8, midi: 71, dur: 6, vel: 0.62, voice: 'musicBox' }],
          [{ step: 0, midi: 73, dur: 10, vel: 0.65, voice: 'feltPiano' }]
        ]
      },
      uncanny: {
        padLevel: 0.85, leadLevel: 0.65, bassLevel: 0.75, uncanny: true, sparse: true,
        chords: [
          { bass: 43, notes: [55, 58, 62, 65] }, // Gm7 (semitone clash!)
          { bass: 42, notes: [54, 57, 61, 64] }, // F#m7
          { bass: 41, notes: [53, 56, 60, 64] }, // Fm(maj7)
          { bass: 42, notes: [54, 57, 61, 64] }  // F#m7
        ],
        melody: [
          [{ step: 4, midi: 77, dur: 6, vel: 0.6 }],
          [{ step: 2, midi: 76, dur: 6, vel: 0.58 }],
          [{ step: 6, midi: 75, dur: 6, vel: 0.62 }],
          [{ step: 0, midi: 73, dur: 12, vel: 0.56 }]
        ]
      },
      outro: {
        padLevel: 0.7, leadLevel: 0.45, bassLevel: 0.45, sparse: true,
        chords: [
          { bass: 38, notes: [54, 57, 61] },
          { bass: 42, notes: [54, 57, 61] }
        ],
        melody: [
          [{ step: 6, midi: 73, dur: 6, vel: 0.46 }],
          [{ step: 2, midi: 69, dur: 12, vel: 0.44 }]
        ]
      }
    }
  },

  // --------------------------------------------------------------------------
  // UNDERGROUND 2: "Bajo el Hormigón" (~92s, 58 BPM, C minor Phrygian)
  // Warm subterranean tape drone, fragile toy-piano phrases.
  // --------------------------------------------------------------------------
  {
    id: 'ug-concrete',
    title: 'BAJO EL HORMIGÓN',
    theme: 'underground',
    bpm: 58,
    leadVoice: 'stauberKeys',
    altVoice: 'musicBox',
    reverbWet: 0.58,
    warmthHz: 2050,
    wobbleCents: 11,
    tapeHiss: 0.008,
    form: ['A', 'B', 'uncanny', 'A', 'outro'],
    sections: {
      A: {
        padLevel: 0.92, leadLevel: 0.7, bassLevel: 0.8, sparse: true,
        chords: [
          { bass: 36, notes: [51, 55, 60, 62] }, // Cm9
          { bass: 37, notes: [53, 56, 60, 63] }, // Dbmaj7 (Phrygian!)
          { bass: 44, notes: [51, 56, 60, 63] }, // Abmaj7
          { bass: 43, notes: [51, 55, 58, 62] }  // Gm7
        ],
        melody: [
          [{ step: 0, midi: 72, dur: 6, vel: 0.66 }, { step: 8, midi: 75, dur: 6, vel: 0.6 }],
          [{ step: 0, midi: 73, dur: 8, vel: 0.68 }, { step: 10, midi: 72, dur: 6, vel: 0.58 }],
          [{ step: 2, midi: 70, dur: 6, vel: 0.62 }, { step: 10, midi: 68, dur: 6, vel: 0.56 }],
          [{ step: 0, midi: 67, dur: 10, vel: 0.6 }]
        ]
      },
      B: {
        padLevel: 0.9, leadLevel: 0.74, bassLevel: 0.8,
        chords: [
          { bass: 41, notes: [53, 56, 60, 63] }, // Fm7
          { bass: 36, notes: [51, 55, 60, 62] }, // Cm9
          { bass: 37, notes: [53, 56, 60, 63] }, // Dbmaj7
          { bass: 43, notes: [50, 55, 59, 62] }  // G7
        ],
        melody: [
          [{ step: 0, midi: 75, dur: 6, vel: 0.68, voice: 'musicBox' }, { step: 8, midi: 73, dur: 6, vel: 0.64, voice: 'musicBox' }],
          [{ step: 0, midi: 72, dur: 6, vel: 0.66, voice: 'musicBox' }, { step: 8, midi: 70, dur: 6, vel: 0.6, voice: 'musicBox' }],
          [{ step: 0, midi: 68, dur: 6, vel: 0.66, voice: 'stauberKeys' }, { step: 8, midi: 72, dur: 6, vel: 0.62, voice: 'stauberKeys' }],
          [{ step: 0, midi: 71, dur: 10, vel: 0.64, voice: 'stauberKeys' }]
        ]
      },
      uncanny: {
        padLevel: 0.86, leadLevel: 0.68, bassLevel: 0.76, uncanny: true,
        chords: [
          { bass: 40, notes: [52, 55, 59, 63] }, // Em(maj7)
          { bass: 36, notes: [51, 55, 60, 62] }, // Cm9
          { bass: 37, notes: [53, 56, 60, 63] }, // Dbmaj7
          { bass: 36, notes: [51, 55, 60, 62] }  // Cm9
        ],
        melody: [
          [{ step: 2, midi: 76, dur: 6, vel: 0.62, voice: 'musicBox' }],
          [{ step: 4, midi: 75, dur: 6, vel: 0.6, voice: 'musicBox' }],
          [{ step: 2, midi: 73, dur: 6, vel: 0.64, voice: 'musicBox' }],
          [{ step: 0, midi: 72, dur: 12, vel: 0.58, voice: 'stauberKeys' }]
        ]
      },
      outro: {
        padLevel: 0.68, leadLevel: 0.44, bassLevel: 0.4, sparse: true,
        chords: [
          { bass: 37, notes: [53, 56, 60] },
          { bass: 36, notes: [51, 55, 60] }
        ],
        melody: [
          [{ step: 6, midi: 73, dur: 6, vel: 0.44, voice: 'musicBox' }],
          [{ step: 2, midi: 72, dur: 12, vel: 0.42, voice: 'stauberKeys' }]
        ]
      }
    }
  },

  // --------------------------------------------------------------------------
  // BOSS 1: "Carne y Memoria" (~96s, 96 BPM, A harmonic minor — Undertale Boss + Analog Horror)
  // Twists the Escape LNX leitmotif into a tragic, terrifying, driving boss theme.
  // Scales dynamically with bossPhase (1 / 2 / 3).
  // --------------------------------------------------------------------------
  {
    id: 'boss-flesh-memory',
    title: 'CARNE Y MEMORIA',
    theme: 'boss',
    bpm: 96,
    leadVoice: 'chipLead',
    altVoice: 'musicBox',
    reverbWet: 0.34,
    warmthHz: 4200,
    wobbleCents: 8,
    tapeHiss: 0.004,
    form: ['A', 'B', 'A', 'uncanny', 'B', 'A'],
    sections: {
      A: {
        padLevel: 0.85, leadLevel: 0.88, bassLevel: 0.92,
        chords: [
          { bass: 45, notes: [57, 60, 64, 68] }, // Am(maj7)
          { bass: 41, notes: [53, 57, 60, 64] }, // Fmaj7
          { bass: 38, notes: [53, 57, 62, 65] }, // Dm
          { bass: 40, notes: [52, 56, 59, 64] }  // E7
        ],
        melody: [
          // Twisted leitmotif: A - C - B - G# - F - E
          [{ step: 0, midi: 69, dur: 3, vel: 0.86 }, { step: 4, midi: 72, dur: 3, vel: 0.84 }, { step: 8, midi: 71, dur: 4, vel: 0.82 }, { step: 12, midi: 68, dur: 4, vel: 0.8 }],
          [{ step: 0, midi: 65, dur: 4, vel: 0.84 }, { step: 4, midi: 64, dur: 4, vel: 0.8 }, { step: 8, midi: 69, dur: 4, vel: 0.78 }, { step: 12, midi: 72, dur: 4, vel: 0.76 }],
          [{ step: 0, midi: 74, dur: 4, vel: 0.86 }, { step: 4, midi: 72, dur: 4, vel: 0.82 }, { step: 8, midi: 71, dur: 4, vel: 0.8 }, { step: 12, midi: 69, dur: 4, vel: 0.76 }],
          [{ step: 0, midi: 68, dur: 6, vel: 0.86 }, { step: 8, midi: 71, dur: 4, vel: 0.8 }, { step: 12, midi: 76, dur: 4, vel: 0.82 }]
        ],
        sparkle: [
          [{ step: 2, midi: 81, dur: 3, vel: 0.36 }, { step: 10, midi: 80, dur: 3, vel: 0.34 }],
          [{ step: 6, midi: 77, dur: 3, vel: 0.34 }],
          [{ step: 2, midi: 86, dur: 3, vel: 0.36 }, { step: 10, midi: 81, dur: 3, vel: 0.32 }],
          [{ step: 6, midi: 80, dur: 4, vel: 0.36 }]
        ]
      },
      B: {
        padLevel: 0.9, leadLevel: 0.9, bassLevel: 0.94,
        chords: [
          { bass: 46, notes: [53, 58, 62, 65] }, // Bb (Neapolitan!)
          { bass: 45, notes: [57, 60, 64, 69] }, // Am
          { bass: 44, notes: [56, 60, 63, 67] }, // Abmaj7
          { bass: 40, notes: [52, 56, 59, 62] }  // E7
        ],
        melody: [
          [{ step: 0, midi: 77, dur: 4, vel: 0.86 }, { step: 4, midi: 74, dur: 4, vel: 0.82 }, { step: 8, midi: 70, dur: 4, vel: 0.8 }, { step: 12, midi: 74, dur: 4, vel: 0.78 }],
          [{ step: 0, midi: 76, dur: 4, vel: 0.84 }, { step: 4, midi: 72, dur: 4, vel: 0.8 }, { step: 8, midi: 69, dur: 6, vel: 0.78 }],
          [{ step: 0, midi: 75, dur: 4, vel: 0.86 }, { step: 4, midi: 72, dur: 4, vel: 0.82 }, { step: 8, midi: 75, dur: 4, vel: 0.8 }, { step: 12, midi: 79, dur: 4, vel: 0.82 }],
          [{ step: 0, midi: 76, dur: 6, vel: 0.86 }, { step: 8, midi: 74, dur: 4, vel: 0.8 }, { step: 12, midi: 71, dur: 4, vel: 0.78 }]
        ]
      },
      uncanny: {
        // Broken music-box lullaby inside the boss fight (chilling contrast)
        padLevel: 0.8, leadLevel: 0.8, bassLevel: 0.75, uncanny: true,
        chords: [
          { bass: 45, notes: [57, 60, 64, 68] },
          { bass: 39, notes: [51, 55, 58, 63] }, // Eb (tritone from A!)
          { bass: 41, notes: [53, 56, 60, 64] },
          { bass: 40, notes: [52, 56, 59, 64] }
        ],
        melody: [
          [{ step: 0, midi: 81, dur: 4, vel: 0.76, voice: 'musicBox' }, { step: 4, midi: 84, dur: 4, vel: 0.74, voice: 'musicBox' }, { step: 8, midi: 83, dur: 6, vel: 0.72, voice: 'musicBox' }],
          [{ step: 0, midi: 79, dur: 4, vel: 0.74, voice: 'musicBox' }, { step: 6, midi: 75, dur: 6, vel: 0.72, voice: 'musicBox' }],
          [{ step: 0, midi: 77, dur: 4, vel: 0.74, voice: 'musicBox' }, { step: 6, midi: 76, dur: 6, vel: 0.72, voice: 'musicBox' }],
          [{ step: 0, midi: 80, dur: 8, vel: 0.76, voice: 'musicBox' }, { step: 10, midi: 76, dur: 6, vel: 0.7, voice: 'chipLead' }]
        ]
      }
    }
  },

  // --------------------------------------------------------------------------
  // BOSS 2: "El Segundo Latido" (~94s, 98 BPM, E minor / Tritone)
  // Hypnotic, visceral, tragic boss theme with broken lullaby & heavy pulse.
  // --------------------------------------------------------------------------
  {
    id: 'boss-second-beat',
    title: 'EL SEGUNDO LATIDO',
    theme: 'boss',
    bpm: 98,
    leadVoice: 'stauberKeys',
    altVoice: 'chipLead',
    reverbWet: 0.32,
    warmthHz: 4000,
    wobbleCents: 10,
    tapeHiss: 0.004,
    form: ['A', 'B', 'uncanny', 'A', 'B', 'A'],
    sections: {
      A: {
        padLevel: 0.84, leadLevel: 0.88, bassLevel: 0.92,
        chords: [
          { bass: 40, notes: [52, 55, 59, 63] }, // Em(maj7)
          { bass: 48, notes: [55, 60, 64, 67] }, // C
          { bass: 46, notes: [52, 58, 61, 64] }, // Bb dim/tritone
          { bass: 47, notes: [54, 59, 63, 66] }  // B7
        ],
        melody: [
          [{ step: 0, midi: 76, dur: 3, vel: 0.86 }, { step: 4, midi: 79, dur: 3, vel: 0.84 }, { step: 8, midi: 78, dur: 4, vel: 0.82 }, { step: 12, midi: 75, dur: 4, vel: 0.8 }],
          [{ step: 0, midi: 72, dur: 4, vel: 0.84 }, { step: 4, midi: 71, dur: 4, vel: 0.8 }, { step: 8, midi: 76, dur: 6, vel: 0.8 }],
          [{ step: 0, midi: 73, dur: 4, vel: 0.86 }, { step: 4, midi: 70, dur: 4, vel: 0.82 }, { step: 8, midi: 76, dur: 6, vel: 0.8 }],
          [{ step: 0, midi: 75, dur: 6, vel: 0.86 }, { step: 8, midi: 78, dur: 4, vel: 0.82 }, { step: 12, midi: 79, dur: 4, vel: 0.8 }]
        ]
      },
      B: {
        padLevel: 0.9, leadLevel: 0.9, bassLevel: 0.94,
        chords: [
          { bass: 45, notes: [57, 60, 64, 67] }, // Am7
          { bass: 40, notes: [55, 59, 64, 66] }, // Em9
          { bass: 41, notes: [53, 57, 60, 64] }, // Fmaj7 (Phrygian tension)
          { bass: 47, notes: [54, 59, 63, 66] }  // B7
        ],
        melody: [
          [{ step: 0, midi: 81, dur: 4, vel: 0.86, voice: 'chipLead' }, { step: 4, midi: 79, dur: 4, vel: 0.82, voice: 'chipLead' }, { step: 8, midi: 76, dur: 6, vel: 0.8, voice: 'chipLead' }],
          [{ step: 0, midi: 78, dur: 4, vel: 0.84, voice: 'chipLead' }, { step: 4, midi: 76, dur: 4, vel: 0.8, voice: 'chipLead' }, { step: 8, midi: 71, dur: 6, vel: 0.78, voice: 'chipLead' }],
          [{ step: 0, midi: 77, dur: 4, vel: 0.86, voice: 'chipLead' }, { step: 4, midi: 76, dur: 4, vel: 0.82, voice: 'chipLead' }, { step: 8, midi: 72, dur: 6, vel: 0.8, voice: 'chipLead' }],
          [{ step: 0, midi: 75, dur: 8, vel: 0.86, voice: 'chipLead' }, { step: 10, midi: 71, dur: 6, vel: 0.78, voice: 'chipLead' }]
        ]
      },
      uncanny: {
        padLevel: 0.78, leadLevel: 0.78, bassLevel: 0.74, uncanny: true,
        chords: [
          { bass: 44, notes: [56, 60, 63, 67] },
          { bass: 40, notes: [52, 55, 59, 63] },
          { bass: 41, notes: [53, 56, 60, 63] },
          { bass: 47, notes: [54, 59, 63, 66] }
        ],
        melody: [
          [{ step: 0, midi: 79, dur: 5, vel: 0.74, voice: 'musicBox' }, { step: 8, midi: 75, dur: 5, vel: 0.7, voice: 'musicBox' }],
          [{ step: 0, midi: 76, dur: 5, vel: 0.74, voice: 'musicBox' }, { step: 8, midi: 71, dur: 5, vel: 0.68, voice: 'musicBox' }],
          [{ step: 0, midi: 72, dur: 5, vel: 0.74, voice: 'musicBox' }, { step: 8, midi: 75, dur: 5, vel: 0.7, voice: 'musicBox' }],
          [{ step: 0, midi: 78, dur: 10, vel: 0.76, voice: 'musicBox' }]
        ]
      }
    }
  }
];

const lastTrackByTheme: Partial<Record<MusicTheme, string>> = {};

export class SoundtrackEngine {
  private theme: MusicTheme | null = null;
  private track: TrackSpec | null = null;
  private timer: number | null = null;
  private paused = false;
  private pursuitMix = 0;
  private bossPhase = 1;

  // Bus nodes (all torn down cleanly on stop)
  private outBus: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private warmthFilter: BiquadFilterNode | null = null;
  private tapeDrive: GainNode | null = null;
  private tapeShaper: WaveShaperNode | null = null;
  private tapeTrim: GainNode | null = null;
  private hissSource: AudioBufferSourceNode | null = null;
  private hissGain: GainNode | null = null;

  // Playback cursor
  private formIdx = 0;
  private barIdx = 0;
  private stepIdx = 0;
  private nextTime = 0;
  private restUntil = 0;
  private barVariationSeed = 0;

  private listeners = new Set<(meta: TrackMeta | null) => void>();

  onTrackChange(cb: (meta: TrackMeta | null) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  getCurrentTrack(): TrackMeta | null {
    if (!this.track) return null;
    return { id: this.track.id, title: this.track.title, theme: this.track.theme };
  }

  isPlaying(): boolean {
    return this.timer !== null;
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    const ctx = shared.ctx;
    if (this.outBus && ctx) {
      this.outBus.gain.cancelScheduledValues(ctx.currentTime);
      this.outBus.gain.setTargetAtTime(paused ? 0 : 1, ctx.currentTime, 0.04);
    }
  }

  setPursuitMix(mix: number) {
    this.pursuitMix = Math.max(0, Math.min(1, mix));
    const ctx = shared.ctx;
    if (!ctx || !this.track) return;
    const now = ctx.currentTime;
    const p = this.pursuitMix;
    if (this.warmthFilter) {
      // Opens filter aggressively so distortion, bass pulse & horror tension cut through
      const targetHz = this.track.warmthHz + p * 3400;
      this.warmthFilter.frequency.setTargetAtTime(targetHz, now, 0.16);
    }
    if (this.tapeDrive && this.tapeTrim) {
      // Progressive analog cassette overdrive with calibrated RMS compensation
      // (+1.5..2 dB excitement lift max -> ~-19.5 LUFS at 100%, never clipping)
      const drive = 1 + Math.pow(p, 1.35) * 2.6;
      const trim = 1 / (1 + Math.pow(p, 1.1) * 1.15);
      this.tapeDrive.gain.setTargetAtTime(drive, now, 0.14);
      this.tapeTrim.gain.setTargetAtTime(trim, now, 0.14);
    }
    if (this.hissGain) {
      // Static/tape grit rises subtly with LNX proximity
      this.hissGain.gain.setTargetAtTime(this.track.tapeHiss + p * 0.016, now, 0.18);
    }
  }

  setBossPhase(phase: number) {
    this.bossPhase = Math.max(1, Math.min(3, Math.floor(phase)));
  }

  duck(now: number, level = 0.56, holdSec = 0.34, releaseSec = 0.16) {
    if (!this.outBus) return;
    const gain = this.outBus.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(this.paused ? 0 : level, now, 0.024);
    gain.setTargetAtTime(this.paused ? 0 : 1, now + holdSec, releaseSec);
  }

  start(theme: MusicTheme) {
    const ctx = shared.ctx;
    if (!ctx || !shared.musicBus) return;
    if (this.timer !== null && this.theme === theme) return;
    this.stop();

    this.theme = theme;
    this.paused = false;
    this.pursuitMix = 0;

    // Build warm lo-fi mastering sub-chain for soundtrack
    this.outBus = ctx.createGain();
    this.outBus.gain.setValueAtTime(0.001, ctx.currentTime);
    this.outBus.gain.setTargetAtTime(1, ctx.currentTime, 0.25);

    this.warmthFilter = ctx.createBiquadFilter();
    this.warmthFilter.type = 'lowpass';
    this.warmthFilter.frequency.value = 3200;
    this.warmthFilter.Q.value = 0.6;

    this.tapeDrive = ctx.createGain();
    this.tapeDrive.gain.value = 1;

    this.tapeShaper = ctx.createWaveShaper();
    if (!cachedTapeCurve) cachedTapeCurve = createTapeCurve();
    this.tapeShaper.curve = cachedTapeCurve;
    this.tapeShaper.oversample = 'none';

    this.tapeTrim = ctx.createGain();
    this.tapeTrim.gain.value = 1;

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 0.88;

    this.wetBus = ctx.createGain();
    this.wetBus.gain.value = 0.4;

    this.convolver = ctx.createConvolver();
    if (!cachedReverb) cachedReverb = createLoFiReverbBuffer(ctx, 2.4);
    this.convolver.buffer = cachedReverb;

    this.dryBus.connect(this.tapeDrive);
    this.wetBus.connect(this.convolver);
    this.convolver.connect(this.tapeDrive);
    this.tapeDrive.connect(this.tapeShaper);
    this.tapeShaper.connect(this.tapeTrim);
    this.tapeTrim.connect(this.warmthFilter);
    this.warmthFilter.connect(this.outBus);
    this.outBus.connect(shared.musicBus);

    // Subtle analog cassette hiss (filtered noise loop)
    if (shared.noiseBuffer) {
      const hiss = ctx.createBufferSource();
      hiss.buffer = shared.noiseBuffer;
      hiss.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2600;
      bp.Q.value = 0.7;
      const hGain = ctx.createGain();
      hGain.gain.value = 0;
      hiss.connect(bp);
      bp.connect(hGain);
      hGain.connect(this.outBus);
      hiss.start();
      this.hissSource = hiss;
      this.hissGain = hGain;
    }

    this.pickNextTrack(theme);
    this.nextTime = ctx.currentTime + 0.08;
    this.restUntil = 0;

    this.timer = window.setInterval(() => this.tick(), 35);
  }

  stop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    try {
      this.hissSource?.stop();
      this.hissSource?.disconnect();
    } catch {
      // Ignored
    }
    this.hissSource = null;
    this.hissGain?.disconnect();
    this.hissGain = null;
    this.dryBus?.disconnect();
    this.wetBus?.disconnect();
    this.convolver?.disconnect();
    this.tapeDrive?.disconnect();
    this.tapeShaper?.disconnect();
    this.tapeTrim?.disconnect();
    this.warmthFilter?.disconnect();
    this.outBus?.disconnect();
    this.dryBus = null;
    this.wetBus = null;
    this.convolver = null;
    this.tapeDrive = null;
    this.tapeShaper = null;
    this.tapeTrim = null;
    this.warmthFilter = null;
    this.outBus = null;
    this.theme = null;
    this.track = null;
    this.emitTrackChange(null);
  }

  private emitTrackChange(meta: TrackMeta | null) {
    this.listeners.forEach((cb) => cb(meta));
  }

  private pickNextTrack(theme: MusicTheme) {
    const pool = TRACKS.filter((t) => t.theme === theme);
    if (pool.length === 0) return;
    const prevId = lastTrackByTheme[theme];
    const candidates = pool.length > 1 ? pool.filter((t) => t.id !== prevId) : pool;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    lastTrackByTheme[theme] = chosen.id;
    this.track = chosen;
    this.formIdx = 0;
    this.barIdx = 0;
    this.stepIdx = 0;
    this.barVariationSeed = Math.random();

    const ctx = shared.ctx;
    if (ctx) {
      if (this.warmthFilter) {
        this.warmthFilter.frequency.setTargetAtTime(chosen.warmthHz + this.pursuitMix * 1900, ctx.currentTime, 0.25);
      }
      if (this.wetBus) {
        this.wetBus.gain.setTargetAtTime(chosen.reverbWet, ctx.currentTime, 0.25);
      }
      if (this.hissGain) {
        this.hissGain.gain.setTargetAtTime(chosen.tapeHiss, ctx.currentTime, 0.4);
      }
    }
    this.emitTrackChange({ id: chosen.id, title: chosen.title, theme: chosen.theme });
  }

  private tick() {
    const ctx = shared.ctx;
    if (!ctx || ctx.state !== 'running' || this.paused || !this.track || !this.dryBus || !this.wetBus) return;

    if (this.restUntil > 0) {
      if (ctx.currentTime < this.restUntil) return;
      this.restUntil = 0;
      if (this.theme) this.pickNextTrack(this.theme);
      this.nextTime = ctx.currentTime + 0.08;
    }

    // Accelerate tempo dramatically & smoothly as LNX gets close (up to +52% BPM in 'run')
    const tempoBoost = this.track.theme === 'run' ? 1 + this.pursuitMix * 0.52 : 1;
    const stepSec = 60 / (this.track.bpm * tempoBoost) / 4; // 16th note duration
    this.nextTime = Math.max(this.nextTime, ctx.currentTime + 0.02);

    while (this.nextTime < ctx.currentTime + 0.14) {
      this.scheduleStep(this.nextTime, stepSec);
      this.advanceCursor(ctx);
      if (this.restUntil > 0) break;
      this.nextTime += stepSec;
    }
  }

  private advanceCursor(ctx: AudioContext) {
    if (!this.track) return;
    this.stepIdx++;
    if (this.stepIdx < 16) return;

    this.stepIdx = 0;
    this.barIdx++;
    this.barVariationSeed = Math.random();

    const secName = this.track.form[this.formIdx];
    const sec = this.track.sections[secName];
    if (this.barIdx < sec.chords.length) return;

    this.barIdx = 0;
    this.formIdx++;
    if (this.formIdx >= this.track.form.length) {
      // Finished full track! C418-style natural breathing gap (3..5s) before next random track
      const gap = this.theme === 'boss' ? 0.6 : 3.2 + Math.random() * 2.2;
      this.restUntil = ctx.currentTime + gap;
    }
  }

  private scheduleStep(time: number, stepSec: number) {
    const track = this.track;
    if (!track) return;
    const secName = track.form[this.formIdx];
    const sec = track.sections[secName];
    if (!sec) return;

    const chord = sec.chords[this.barIdx % sec.chords.length];
    const step = this.stepIdx;
    const barDur = stepSec * 16;

    // Subtle organic tape drift (Jack Stauber / cassette wow & flutter),
    // warping into eerie detuned horror as LNX gets close
    const wowPhase = time * 1.15;
    const pursuitWarp = track.theme === 'run' && this.pursuitMix > 0.05
      ? Math.sin(time * 6.8) * this.pursuitMix * 34 + Math.sin(time * 15.3) * this.pursuitMix * this.pursuitMix * 24
      : 0;
    const baseWobble = Math.sin(wowPhase) * track.wobbleCents + (sec.uncanny ? Math.sin(time * 2.9) * 8 : 0) + pursuitWarp;

    // 1. Warm harmonic pad on beat 1 of each bar
    if (step === 0 && sec.padLevel > 0) {
      chord.notes.forEach((midi, idx) => {
        // Gentle strum spread so chords bloom organically like C418
        const strum = idx * 0.028;
        this.playVoice('tapePad', midi, time + strum, barDur * 0.96, 0.068 * sec.padLevel, baseWobble + (idx - 1.5) * 4);
      });
    }

    // 2. Warm bass foundation
    if (sec.bassLevel > 0 && !sec.sparse) {
      const isBoss = track.theme === 'boss';
      if (step === 0) {
        this.playVoice('warmBass', chord.bass, time, stepSec * (isBoss ? 5.5 : 10), 0.17 * sec.bassLevel, baseWobble * 0.5);
      } else if (step === 8 && (isBoss || this.barVariationSeed > 0.32)) {
        const fifth = this.barVariationSeed > 0.72 ? chord.bass + 7 : chord.bass;
        this.playVoice('warmBass', fifth, time, stepSec * 6, 0.13 * sec.bassLevel, baseWobble * 0.5);
      }
      // Subtle off-beat syncopation in Jack Stauber / boss moments
      if ((isBoss && (step === 6 || step === 14)) || (!isBoss && track.leadVoice === 'stauberKeys' && step === 14 && this.barVariationSeed > 0.5)) {
        this.playVoice('warmBass', chord.bass + 12, time, stepSec * 2.5, 0.08 * sec.bassLevel, baseWobble * 0.5);
      }
    }

    // 3. Main melody with subtle humanization & algorithmic variation
    const barMelody = sec.melody[this.barIdx % sec.melody.length];
    if (barMelody && sec.leadLevel > 0) {
      for (const n of barMelody) {
        if (n.step !== step) continue;
        // Occasional gentle octave lift or ghostly skip on repeated sections (C418 feel)
        if (this.formIdx >= 3 && n.vel && n.vel < 0.62 && this.barVariationSeed < 0.12) continue;
        const humanOffset = (Math.random() - 0.5) * 0.011;
        const velJitter = 0.92 + Math.random() * 0.16;
        const voice = n.voice ?? track.leadVoice;
        const octaveLift = this.formIdx >= 4 && this.barVariationSeed > 0.86 && n.midi < 75 ? 12 : 0;
        const uncannyShift = sec.uncanny ? (Math.random() - 0.5) * 9 : 0;
        this.playVoice(
          voice,
          n.midi + octaveLift,
          Math.max(time, time + humanOffset),
          n.dur * stepSec * 1.05,
          0.145 * (n.vel ?? 0.75) * sec.leadLevel * velJitter,
          baseWobble + uncannyShift
        );
      }
    }

    // 4. Delicate music-box sparkles / arpeggio ghosts
    const barSparkle = sec.sparkle?.[this.barIdx % sec.sparkle.length];
    if (barSparkle) {
      for (const s of barSparkle) {
        if (s.step !== step) continue;
        if (this.barVariationSeed < 0.22) continue; // Random generative shimmer
        this.playVoice(
          track.altVoice,
          s.midi,
          time + (Math.random() - 0.5) * 0.008,
          s.dur * stepSec * 1.4,
          0.11 * (s.vel ?? 0.3),
          baseWobble + 4
        );
      }
    }

    // 5. Dynamic LNX Pursuit Layer (in 'run' theme: agitated heartbeat + relentless pulsing bass
    //    on the SAME chord root + nervous ticking + horror dissonance — zero competing melody!)
    if (track.theme === 'run' && this.pursuitMix > 0.08) {
      const p = this.pursuitMix;
      // Visceral "LUB-DUB" heartbeat kick (accelerates with tempoBoost!)
      if (step === 0 || step === 8) {
        this.playDrum('kick', time, 0.20 * p);
      } else if ((p > 0.3 && (step === 3 || step === 11)) || (p > 0.72 && (step === 6 || step === 14))) {
        this.playDrum('kick', time, 0.14 * p);
      }
      // Relentless agitated bass pulse locked to the current chord root (8th notes -> 16th notes in critical danger)
      if (p > 0.22 && (step % 2 === 0 || (p > 0.68 && step % 2 === 1))) {
        const oct = step % 4 === 2 && p > 0.5 ? 12 : 0;
        this.playVoice('warmBass', chord.bass + oct, time, stepSec * 1.35, 0.12 * p, baseWobble * 0.6 - 10);
      }
      // Sharp agitated ticking / hi-hat rush (pure rhythmic urgency, no melody)
      if (p > 0.32 && step % 2 === 1) {
        this.playDrum('hat', time, 0.055 * p);
      }
      if (p > 0.58 && (step === 4 || step === 12)) {
        this.playDrum('snare', time, 0.10 * p);
      }
      // Eerie horror tritone/minor-2nd tension swell when LNX is dangerously close (p > 0.48)
      if (p > 0.48 && (step === 0 || step === 8)) {
        const dread = (p - 0.48) / 0.52;
        const tensionNote = chord.bass + (step === 0 ? 30 : 25); // High eerie tritone / minor 2nd
        this.playVoice('tapePad', tensionNote, time, stepSec * 7.5, 0.05 * dread, baseWobble + 24);
      }
    }

    // 6. Boss Phase Escalation (Homunculus Phase 1 -> 2 -> 3)
    if (track.theme === 'boss') {
      const phase = this.bossPhase;
      // Driving industrial-lofi percussion
      if (step === 0 || step === 8 || (phase >= 2 && step === 10) || (phase >= 3 && step === 14)) {
        this.playDrum('kick', time, phase >= 3 ? 0.26 : 0.2);
      }
      if (step === 4 || step === 12) {
        this.playDrum('snare', time, phase >= 2 ? 0.14 : 0.09);
      }
      if (phase >= 2 && step % 2 === 0) {
        this.playDrum('hat', time, step % 4 === 2 ? 0.06 : 0.03);
      }
      // Phase 2+: deep sub-growl pulse
      if (phase >= 2 && (step === 0 || step === 6 || step === 12)) {
        this.playVoice('warmBass', chord.bass - 12, time, stepSec * 3.2, 0.16, -18);
      }
      // Phase 3: frantic Undertale-like chiptune ostinato
      if (phase >= 3 && step % 2 === 1) {
        const arp = chord.notes[step % chord.notes.length] + 12;
        this.playVoice('chipLead', arp, time, stepSec * 1.2, 0.068, baseWobble + 10);
      }
    }
  }

  private playVoice(kind: VoiceKind, midi: number, time: number, dur: number, volume: number, detuneCents = 0) {
    const ctx = shared.ctx;
    if (!ctx || !this.dryBus || !this.wetBus || volume <= 0.001) return;

    const freq = midiToHz(midi);
    const out = ctx.createGain();
    out.connect(this.dryBus);
    out.connect(this.wetBus);

    if (kind === 'feltPiano') {
      // C418-style soft felted piano: triangle + subtle 2nd harmonic + decaying lowpass
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g2 = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc1.detune.setValueAtTime(detuneCents, time);

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, time);
      osc2.detune.setValueAtTime(detuneCents + 3, time);
      g2.gain.value = 0.22;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(2600, freq * 5), time);
      filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.6), time + Math.min(dur, 1.1));

      out.gain.setValueAtTime(0.0008, time);
      out.gain.linearRampToValueAtTime(volume, time + 0.018);
      out.gain.exponentialRampToValueAtTime(0.0008, time + dur + 0.28);

      osc1.connect(filter);
      osc2.connect(g2).connect(filter);
      filter.connect(out);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.32);
      osc2.stop(time + dur + 0.32);
      return;
    }

    if (kind === 'tapePad') {
      // Billowing warm analog pad (two gently detuned sines/triangles, slow swell)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq, time);
      osc1.detune.setValueAtTime(detuneCents - 7, time);
      osc2.detune.setValueAtTime(detuneCents + 7, time);

      const g2 = ctx.createGain();
      g2.gain.value = 0.32;

      const attack = Math.min(0.55, dur * 0.38);
      out.gain.setValueAtTime(0.0008, time);
      out.gain.linearRampToValueAtTime(volume, time + attack);
      out.gain.exponentialRampToValueAtTime(0.0008, time + dur + 0.35);

      osc1.connect(out);
      osc2.connect(g2).connect(out);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.4);
      osc2.stop(time + dur + 0.4);
      return;
    }

    if (kind === 'musicBox') {
      // Undertale / eerie nostalgia bell: crystalline sine + brief metallic chime partial
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc1.detune.setValueAtTime(detuneCents, time);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 3, time);
      osc2.detune.setValueAtTime(detuneCents + 6, time);
      g2.gain.setValueAtTime(0.18, time);
      g2.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

      out.gain.setValueAtTime(0.0008, time);
      out.gain.linearRampToValueAtTime(volume, time + 0.006);
      out.gain.exponentialRampToValueAtTime(0.0008, time + dur + 0.45);

      osc1.connect(out);
      osc2.connect(g2).connect(out);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + dur + 0.5);
      osc2.stop(time + 0.18);
      return;
    }

    if (kind === 'stauberKeys') {
      // Jack Stauber lo-fi cassette organ/electric piano with gentle pitch vibrato
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const g2 = ctx.createGain();

      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq, time);
      osc1.detune.setValueAtTime(detuneCents, time);
      osc2.detune.setValueAtTime(detuneCents - 5, time);
      g2.gain.value = 0.24;

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(4.6, time);
      lfoGain.gain.setValueAtTime(9, time); // ~9 cents warm tape vibrato
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.detune);
      lfoGain.connect(osc2.detune);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1450, time);
      filter.Q.value = 1.2;

      out.gain.setValueAtTime(0.0008, time);
      out.gain.linearRampToValueAtTime(volume, time + 0.025);
      out.gain.exponentialRampToValueAtTime(0.0008, time + dur + 0.22);

      osc1.connect(filter);
      osc2.connect(g2).connect(filter);
      filter.connect(out);

      osc1.start(time);
      osc2.start(time);
      lfo.start(time);
      osc1.stop(time + dur + 0.26);
      osc2.stop(time + dur + 0.26);
      lfo.stop(time + dur + 0.26);
      return;
    }

    if (kind === 'warmBass') {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.setValueAtTime(detuneCents, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, time);

      out.gain.setValueAtTime(0.0008, time);
      out.gain.linearRampToValueAtTime(volume, time + 0.03);
      out.gain.exponentialRampToValueAtTime(0.0008, time + dur + 0.15);

      osc.connect(filter).connect(out);
      osc.start(time);
      osc.stop(time + dur + 0.18);
      return;
    }

    // chipLead (filtered warm Undertale square wave)
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime(detuneCents, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1750, time);

    out.gain.setValueAtTime(0.0008, time);
    out.gain.linearRampToValueAtTime(volume * 0.65, time + 0.01);
    out.gain.exponentialRampToValueAtTime(0.0008, time + dur + 0.1);

    osc.connect(filter).connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.14);
  }

  private playDrum(kind: 'kick' | 'snare' | 'hat', time: number, volume: number) {
    const ctx = shared.ctx;
    if (!ctx || !this.dryBus || volume <= 0.001) return;

    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
      osc.connect(gain).connect(this.dryBus);
      osc.start(time);
      osc.stop(time + 0.2);
      return;
    }

    if (!shared.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = shared.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (kind === 'snare') {
      filter.type = 'bandpass';
      filter.frequency.value = 1350;
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
      src.connect(filter).connect(gain).connect(this.dryBus);
      src.start(time);
      src.stop(time + 0.15);
      return;
    }

    // hat
    filter.type = 'highpass';
    filter.frequency.value = 5200;
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(filter).connect(gain).connect(this.dryBus);
    src.start(time);
    src.stop(time + 0.055);
  }
}
