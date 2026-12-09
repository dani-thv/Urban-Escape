import type Phaser from 'phaser';

export interface WingOpts {
  /** 0..1 blood weeping from eyes & feathers when shot */
  bleed?: number;
  /** 0..1 central eye turning blood-red & straining (death sequence) */
  eyeStrain?: number;
}

interface WingPalette {
  ink: number;
  featherDark: number;
  featherMid: number;
  featherLight: number;
  featherTip: number;
  rust: number;
  sclera: number;
  irisOuter: number;
  irisInner: number;
  pupil: number;
  blood: number;
  bloodFresh: number;
}

const NORMAL_PALETTE: WingPalette = {
  ink: 0x161215,
  featherDark: 0x453d3b,
  featherMid: 0x7b7169,
  featherLight: 0xb3a89b,
  featherTip: 0xd8d0c4,
  rust: 0x9b5a42,
  sclera: 0xe3ddd2,
  irisOuter: 0x4c7c8e,
  irisInner: 0x89bcc9,
  pupil: 0x120d10,
  blood: 0x8a1e26,
  bloodFresh: 0xc22d36
};

const HIT_PALETTE: WingPalette = {
  ink: 0x3b1218,
  featherDark: 0x7d292f,
  featherMid: 0xb54444,
  featherLight: 0xe87b6f,
  featherTip: 0xffb3a1,
  rust: 0xc94238,
  sclera: 0xffc8bc,
  irisOuter: 0x9c2832,
  irisInner: 0xe8645a,
  pupil: 0x26090e,
  blood: 0xb5242c,
  bloodFresh: 0xff5a5a
};

/**
 * High-detail biblically-accurate seraphim entity: "El Testigo del Coro" (wing).
 * - 6 asymmetrical feathered wings in 3 tiers (upper V, wide mid-wings, lower draped wings)
 *   in weathered ivory/ash feathers stained with dried rust/blood
 * - Enormous central human eye with pale blue iris that can turn blood-red under strain
 * - 8 smaller embedded wing-eyes blinking asynchronously
 * - Continuous floating-point scaling (no integer popping)
 * - Active bleeding from central & wing eyes when shot
 */
export function drawWing(
  g: Phaser.GameObjects.Graphics,
  x: number,
  bottom: number,
  px: number,
  age: number,
  alpha = 1,
  attack = 0,
  hit = false,
  opts: WingOpts = {}
) {
  const pal = hit ? HIT_PALETTE : NORMAL_PALETTE;
  const p = Math.max(0.5, px * 0.44);
  const bleed = Math.max(0, Math.min(1, opts.bleed ?? 0));
  const strain = Math.max(0, Math.min(1, opts.eyeStrain ?? 0));

  // Center of the seraph's core eye
  const hover = Math.sin(age * 4.2) * 1.4 * p;
  const strainShake = strain > 0.15 ? Math.sin(age * 68) * strain * 1.1 * p : 0;
  const cx = x + strainShake;
  const cy = bottom - 18.5 * p + hover;

  const rect = (rx: number, ry: number, rw: number, rh: number, color: number, a = alpha) => {
    if (rw <= 0 || rh <= 0) return;
    const x0 = Math.round(rx);
    const y0 = Math.round(ry);
    const x1 = Math.round(rx + rw);
    const y1 = Math.round(ry + rh);
    g.fillStyle(color, a).fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  };

  // Faint eerie celestial halo behind the 6 wings
  const haloR = (13.5 + Math.sin(age * 3.1) * 1.0 + strain * 4.5) * p;
  const haloColor = strain > 0.35 ? pal.bloodFresh : pal.featherTip;
  rect(cx - haloR, cy - haloR * 0.72, haloR * 2, haloR * 1.44, haloColor, alpha * (0.09 + strain * 0.14));

  // Helper to paint one feathered wing as layered tapering plumes
  const drawFeatheredWing = (
    side: -1 | 1,
    angleRad: number,
    length: number,
    baseWidth: number,
    plumes: number,
    rustAccent: boolean
  ) => {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const nx = -sin * side;
    const ny = cos * side;

    // Pass 1: dark outline silhouette
    for (let i = 0; i < plumes; i++) {
      const t = i / (plumes - 1);
      const dist = (3.5 + t * length) * p;
      const span = baseWidth * (1 - t * 0.62) * p;
      const px0 = cx + cos * dist * side;
      const py0 = cy + sin * dist;
      const fx = px0 + nx * span * 0.22;
      const fy = py0 + ny * span * 0.22;
      const bw = Math.max(p * 1.4, (2.4 - t * 0.9) * p);
      rect(fx - bw * 0.5 - p, fy - span * 0.5 - p, bw + p * 2, span + p * 2, pal.ink);
    }

    // Pass 2: layered ivory/ash feathers with rust stains & jagged tips
    for (let i = 0; i < plumes; i++) {
      const t = i / (plumes - 1);
      const dist = (3.5 + t * length) * p;
      const span = baseWidth * (1 - t * 0.62) * p;
      const px0 = cx + cos * dist * side;
      const py0 = cy + sin * dist;
      const fx = px0 + nx * span * 0.22;
      const fy = py0 + ny * span * 0.22;
      const bw = Math.max(p * 1.2, (2.2 - t * 0.85) * p);

      const baseCol = i % 3 === 0 ? pal.featherMid : pal.featherLight;
      rect(fx - bw * 0.5, fy - span * 0.5, bw, span, baseCol);
      // Bright ivory leading edge
      rect(fx - bw * 0.5, fy - span * 0.5, bw, Math.max(p, span * 0.34), pal.featherTip);
      // Shadowed feather underside
      rect(fx - bw * 0.5, fy + span * 0.2, bw, Math.max(p, span * 0.3), pal.featherDark);
      // Dried rust/blood marbling near wing roots
      if (rustAccent && t < 0.55 && i % 2 === 1) {
        rect(fx - bw * 0.3, fy - span * 0.15, Math.max(p, bw * 0.7), Math.max(p, span * 0.3), pal.rust, alpha * 0.85);
      }
      // Fresh blood splatters on feathers when shot
      if (bleed > 0.1 && i % 3 === 1 && t < 0.7) {
        rect(fx - p * 0.5, fy, p * 1.5, span * 0.45 * bleed, pal.bloodFresh, alpha * bleed);
      }
    }
  };

  // --- 1. SIX WINGS IN 3 PAIRS (upper V, wide mid-wings, lower draped wings) ---
  const flap = Math.sin(age * 7.2) * 0.16 + attack * 0.18;
  for (const side of [-1, 1] as const) {
    // Upper pair sweeping upward in an angelic V
    drawFeatheredWing(side, -1.06 + flap * 0.7, 17, 6.2, 10, true);
    // Lower pair draping downward framing the core
    drawFeatheredWing(side, 0.96 - flap * 0.5, 16, 6.4, 9, true);
    // Wide middle pair outstretched across the lane (holds the embedded eyes)
    drawFeatheredWing(side, -0.08 + flap, 21, 7.6, 12, true);
  }

  // --- 2. CENTRAL BODY MASS (feathered shroud + rust veins around the great eye) ---
  rect(cx - 7.8 * p, cy - 6.0 * p, 15.6 * p, 12.2 * p, pal.ink);
  rect(cx - 6.8 * p, cy - 5.0 * p, 13.6 * p, 10.2 * p, pal.featherLight);
  rect(cx - 5.8 * p, cy - 4.4 * p, 11.6 * p, 4.2 * p, pal.featherTip);
  rect(cx - 6.2 * p, cy + 2.2 * p, 12.4 * p, 2.8 * p, pal.featherDark);
  // Dried rust/blood veins radiating under the great eye
  rect(cx - 5.2 * p, cy + 3.0 * p, 2.4 * p, 1.8 * p, pal.rust);
  rect(cx + 2.8 * p, cy + 3.0 * p, 2.4 * p, 1.8 * p, pal.rust);
  rect(cx - 1.2 * p, cy + 3.8 * p, 2.4 * p, 2.0 * p, pal.rust);

  // --- 3. SMALLER EMBEDDED WING EYES (8 eyes blinking asynchronously) ---
  const drawSmallEye = (ex: number, ey: number, radius: number, seed: number) => {
    const blinkCycle = (age * (0.45 + (seed % 3) * 0.14) + seed * 0.37) % 1;
    const closed = strain < 0.3 && blinkCycle > 0.92;
    const rw = radius * 2.2 * p;
    const rh = (closed ? 0.55 : radius * 1.55) * p;
    rect(ex - rw * 0.5 - p * 0.6, ey - rh * 0.5 - p * 0.6, rw + p * 1.2, rh + p * 1.2, pal.ink);
    if (closed) {
      rect(ex - rw * 0.5, ey - rh * 0.5, rw, rh, pal.rust);
      return;
    }
    const scleraCol = strain > 0.45 ? 0xd99694 : pal.sclera;
    rect(ex - rw * 0.5, ey - rh * 0.5, rw, rh, scleraCol);
    const irisSize = Math.max(p, radius * 1.05 * p);
    const irisCol = strain > 0.35 ? pal.bloodFresh : pal.irisOuter;
    rect(ex - irisSize * 0.5, ey - irisSize * 0.5, irisSize, irisSize, irisCol);
    const pupSize = Math.max(p * 0.7, radius * 0.5 * p);
    rect(ex - pupSize * 0.5, ey - pupSize * 0.5, pupSize, pupSize, pal.pupil);
    // Tiny specular highlight
    rect(ex - irisSize * 0.35, ey - irisSize * 0.35, p * 0.65, p * 0.65, 0xffffff, alpha * 0.85);
    if (bleed > 0.15) {
      rect(ex - p * 0.4, ey + rh * 0.5, p * 0.9, (2.2 + bleed * 3.5) * p, pal.bloodFresh, alpha * bleed);
    }
  };

  for (const side of [-1, 1] as const) {
    // 3 eyes lining each outstretched middle wing
    drawSmallEye(cx + side * 9.5 * p, cy - 0.6 * p + flap * 3 * p, 1.65, side < 0 ? 1 : 4);
    drawSmallEye(cx + side * 14.2 * p, cy - 0.2 * p + flap * 5 * p, 1.35, side < 0 ? 2 : 5);
    drawSmallEye(cx + side * 18.0 * p, cy + 0.8 * p + flap * 7 * p, 1.05, side < 0 ? 3 : 6);
    // 1 eye perched on each upper wing root
    drawSmallEye(cx + side * 6.8 * p, cy - 6.8 * p + flap * 2 * p, 1.2, side < 0 ? 7 : 8);
  }

  // --- 4. ENORMOUS CENTRAL HUMAN EYE (pale blue iris -> turns blood-red under strain!) ---
  const eyeW = (11.2 + strain * 1.4) * p;
  const eyeH = (6.6 + strain * 1.2) * p;
  // Almond eyelid outline
  rect(cx - eyeW * 0.5 - p, cy - eyeH * 0.38 - p, eyeW + p * 2, eyeH * 0.76 + p * 2, pal.ink);
  rect(cx - eyeW * 0.34 - p, cy - eyeH * 0.5 - p, eyeW * 0.68 + p * 2, eyeH + p * 2, pal.ink);

  // Sclera (ivory normally; becomes bloodshot & crimson-veined as strain rises)
  const scleraMain = strain > 0.65 ? 0xd98a88 : strain > 0.25 ? 0xe0b5ae : pal.sclera;
  rect(cx - eyeW * 0.5, cy - eyeH * 0.36, eyeW, eyeH * 0.72, scleraMain);
  rect(cx - eyeW * 0.34, cy - eyeH * 0.5, eyeW * 0.68, eyeH, scleraMain);

  // Bloodshot veins crawling inward across the sclera when straining or bleeding
  const veinStrength = Math.max(strain, bleed * 0.8);
  if (veinStrength > 0.12) {
    for (const side of [-1, 1]) {
      rect(cx + side * eyeW * 0.28, cy - 0.8 * p, side * eyeW * 0.18, 0.8 * p, pal.bloodFresh, alpha * veinStrength);
      rect(cx + side * eyeW * 0.22, cy + 1.1 * p, side * eyeW * 0.22, 0.7 * p, pal.blood, alpha * veinStrength);
    }
  }

  // Iris (pale eerie blue normally; turns searing crimson-red as eyeStrain approaches 1!)
  const lookX = Math.sin(age * 2.2) * 0.9 * p * (1 - strain);
  const irisR = (2.6 + strain * 0.75) * p;
  const irisOutCol = strain > 0.5 ? pal.blood : strain > 0.2 ? 0x8f3a44 : pal.irisOuter;
  const irisInCol = strain > 0.5 ? pal.bloodFresh : strain > 0.2 ? 0xc95252 : pal.irisInner;
  rect(cx + lookX - irisR, cy - irisR, irisR * 2, irisR * 2, irisOutCol);
  rect(cx + lookX - irisR * 0.7, cy - irisR * 0.7, irisR * 1.4, irisR * 1.4, irisInCol);

  // Dilating/pinpoint pupil
  const pupilR = (1.15 - strain * 0.35 + Math.sin(age * 19) * strain * 0.2) * p;
  rect(cx + lookX - pupilR, cy - pupilR, pupilR * 2, pupilR * 2, pal.pupil);
  // Intense crimson core glow when straining to explode the player's head
  if (strain > 0.3) {
    rect(cx + lookX - irisR * 1.35, cy - irisR * 1.35, irisR * 2.7, irisR * 2.7, 0xff2e38, alpha * (strain - 0.3) * 0.45);
  }
  // Sharp glossy eye highlight
  rect(cx + lookX - irisR * 0.55, cy - irisR * 0.55, p * 1.1, p * 1.1, 0xffffff, alpha * 0.9);

  // --- 5. BLOOD WEEPING FROM THE CENTRAL EYE WHEN SHOT (or heavily strained) ---
  if (bleed > 0.05 || strain > 0.55) {
    const tearStrength = Math.max(bleed, (strain - 0.55) * 1.8);
    const drip = (age * 3.2) % 1;
    rect(cx - 1.4 * p, cy + eyeH * 0.48, 1.3 * p, (3.5 + tearStrength * 5.5) * p, pal.blood, alpha * tearStrength);
    rect(cx + 0.6 * p, cy + eyeH * 0.48, 1.1 * p, (2.5 + tearStrength * 4.5) * p, pal.bloodFresh, alpha * tearStrength);
    rect(cx - 0.8 * p, cy + eyeH * 0.5 + drip * 11 * p, 1.2 * p, 2.0 * p, pal.bloodFresh, alpha * tearStrength * (1 - drip * 0.6));
  }
}

/**
 * Death animation when El Testigo del Coro is killed by gunfire:
 * disintegrates in a blinding celestial flash of light, rings, and burning white feathers.
 */
export function drawWingFlashDeath(
  g: Phaser.GameObjects.Graphics,
  x: number,
  bottom: number,
  px: number,
  progress: number
) {
  const t = Math.max(0, Math.min(1, progress));
  const p = Math.max(0.7, px * 0.44);
  const cx = x;
  const cy = bottom - 18.5 * p;
  const fade = Math.max(0, 1 - t);

  // Blinding central cross-starburst flash expanding rapidly
  const beamW = (6 + t * 52) * p;
  const beamH = Math.max(2, (7 - t * 5.2) * p);
  const coreR = (5 + t * 24) * p;
  g.fillStyle(0xf5efe0, fade * 0.92).fillRect(Math.round(cx - beamW), Math.round(cy - beamH * 0.5), Math.round(beamW * 2), Math.round(beamH));
  g.fillStyle(0xf5efe0, fade * 0.92).fillRect(Math.round(cx - beamH * 0.5), Math.round(cy - beamW * 0.78), Math.round(beamH), Math.round(beamW * 1.56));
  if (t < 0.65) {
    const cf = 1 - t / 0.65;
    g.fillStyle(0xffffff, cf).fillRect(Math.round(cx - coreR * 0.7), Math.round(cy - coreR * 0.7), Math.round(coreR * 1.4), Math.round(coreR * 1.4));
    g.fillStyle(0xffe6b3, cf * 0.75).fillRect(Math.round(cx - coreR), Math.round(cy - coreR * 0.85), Math.round(coreR * 2), Math.round(coreR * 1.7));
  }

  // 24 radiant light motes & dissolving white feathers drifting outward
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2 + 0.13;
    const dist = (6 + t * (22 + (i % 4) * 9)) * p;
    const fx = cx + Math.cos(ang) * dist;
    const fy = cy + Math.sin(ang) * dist * 0.85 - t * 6 * p;
    const fw = Math.max(2, Math.round((2.6 - t * 1.4 + (i % 2)) * p));
    const fh = Math.max(2, Math.round((1.4 + (i % 3) * 0.6) * p));
    const col = i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xffe4b0 : 0x95c3cf;
    g.fillStyle(col, fade).fillRect(Math.round(fx - fw * 0.5), Math.round(fy - fh * 0.5), fw, fh);
  }
}

/**
 * Psychic/celestial control overlay while El Testigo del Coro has lifted and is steering the player.
 * Replaces the old black crow talons with eerie light edges, falling feathers, and watching eyes.
 */
export function drawWingControl(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
  age: number,
  grip: number
) {
  const px = Math.max(3, Math.round(h / 105));
  const pulse = 0.75 + 0.25 * Math.sin(age * 9);

  // Ethereal blinding ivory vignette framing the screen
  const border = Math.round(w * 0.065 * grip);
  g.fillStyle(0xe8e0cf, 0.16 * grip * pulse)
    .fillRect(0, 0, w, border)
    .fillRect(0, h - border, w, border)
    .fillRect(0, border, border, h - border * 2)
    .fillRect(w - border, border, border, h - border * 2);

  // Spectral eyes staring from both edges of the player's vision
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const ex = side < 0 ? w * (0.07 + (i % 2) * 0.03) : w * (0.93 - (i % 2) * 0.03);
      const ey = h * (0.24 + i * 0.24) + Math.sin(age * 5 + i * 2) * px * 2;
      const ew = px * 11;
      const eh = px * 6;
      g.fillStyle(0x161215, 0.72 * grip).fillRect(Math.round(ex - ew * 0.5) - px, Math.round(ey - eh * 0.5) - px, ew + px * 2, eh + px * 2);
      g.fillStyle(0xe3ddd2, 0.78 * grip).fillRect(Math.round(ex - ew * 0.5), Math.round(ey - eh * 0.5), ew, eh);
      g.fillStyle(0x5d94a8, 0.85 * grip).fillRect(Math.round(ex - px * 2.5), Math.round(ey - px * 2.5), px * 5, px * 5);
      g.fillStyle(0x120d10, 0.9 * grip).fillRect(Math.round(ex - px), Math.round(ey - px), px * 2, px * 2);
    }
  }

  // Drifting pale feathers crossing the vision
  for (let i = 0; i < 10; i++) {
    const fx = ((i * 0.381966 + age * 0.08 * (i % 2 ? 1 : -1)) % 1 + 1) % 1 * w;
    const fy = ((age * (0.35 + (i % 3) * 0.1) + i * 0.21) % 1) * h;
    g.fillStyle(0xd8d0c4, 0.55 * grip).fillRect(Math.round(fx), Math.round(fy), px * 3, px * 1.4);
  }
}
