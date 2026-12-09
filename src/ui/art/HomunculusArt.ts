import type Phaser from 'phaser';
import { BOSS_CONFIG as BOSS } from '@config/BossConfig';
import { GAME_CONSTANTS as WORLD, VIEW } from '@config/GameConfig';

export interface BloodSplatter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  color: number;
}

export type BossGibKind = 'brain' | 'heart' | 'lung' | 'eye' | 'rib' | 'hand' | 'meat';

export interface BossGib {
  kind: BossGibKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  groundY: number;
  size: number;
  bounced: boolean;
  age: number;
  life: number;
}

export type GroundPointFn = (lane: number, z: number) => { x: number; y: number; scale: number };

const ease = (value: number, start: number, end: number) => {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
};

// Edge-snapped rect helper: eliminates floating-point gaps and "small-big" scale popping
function rect(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  alpha = 1
) {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  const x1 = Math.round(x + w);
  const y1 = Math.round(y + h);
  const rw = Math.max(1, x1 - x0);
  const rh = Math.max(1, y1 - y0);
  g.fillStyle(color, alpha).fillRect(x0, y0, rw, rh);
}

// ---------------------------------------------------------------------------
// 1. INTRO PART 1: Turn around -> LNX retreats into the shadows
// ---------------------------------------------------------------------------
export function drawLnxRetreatIntro(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  age: number,
  fractureAt: number
) {
  const cx = width / 2;
  const px = Math.max(2, height / 180);

  // Dark base
  g.fillStyle(0x090808, 1).fillRect(0, 0, width, height);

  // Phase A: Whip-pan turning around (0 -> 0.44s) or turning back (2.22 -> fractureAt)
  const turnIn = age < 0.44;
  const turnOut = age > fractureAt - 0.44;
  if (turnIn || turnOut) {
    const u = turnIn ? age / 0.44 : (age - (fractureAt - 0.44)) / 0.44;
    const sweep = Math.sin(u * Math.PI);
    const dir = turnIn ? -1 : 1;
    // Horizontal motion-blur streaks simulating head snapping 180 degrees
    for (let i = 0; i < 18; i++) {
      const sy = (i / 18) * height;
      const sh = height / 16;
      const sx = ((i * 97 + u * 640 * dir) % width + width) % width - width * 0.25;
      const sw = width * (0.28 + (i % 4) * 0.14) * sweep;
      const col = i % 3 === 0 ? 0x25211d : i % 2 === 0 ? 0x171513 : 0x352b22;
      g.fillStyle(col, 0.45 * sweep).fillRect(sx, sy, sw, sh);
    }
    return;
  }

  // Phase B: Looking backward down the desolate avenue (0.44s -> 2.22s)
  const viewAge = age - 0.44;
  const viewDur = fractureAt - 0.88;
  const p = Math.max(0, Math.min(1, viewAge / viewDur));

  // Subtle distant rumble starts in the second half of the backward glance
  const tremorAmt = ease(p, 0.48, 1) * px * 1.4;
  const shakeX = tremorAmt > 0 ? Math.sin(age * 46) * tremorAmt : 0;
  const shakeY = tremorAmt > 0 ? Math.cos(age * 54) * tremorAmt * 0.7 : 0;

  const horizon = height * 0.48 + shakeY;
  const vanishX = cx + Math.sin(p * Math.PI) * width * 0.03 + shakeX;

  // Desaturated oppressive night sky & fog
  g.fillStyle(0x131210, 1).fillRect(0, 0, width, horizon);
  g.fillStyle(0x1d1a16, 0.55).fillRect(0, horizon - height * 0.14, width, height * 0.16);

  // Sidewalks & asphalt receding behind the player
  g.fillStyle(0x23201c, 1).fillTriangle(vanishX, horizon, -width * 0.2, height, width * 1.2, height);
  g.fillStyle(0x141311, 1).fillTriangle(vanishX, horizon, width * 0.06, height, width * 0.94, height);

  // Road edges & dashed lane dividers
  g.lineStyle(Math.max(2, px * 0.8), 0x5d5647, 0.65);
  g.lineBetween(vanishX, horizon, width * 0.06, height);
  g.lineBetween(vanishX, horizon, width * 0.94, height);
  for (const laneFrac of [-0.33, 0.33]) {
    for (let i = 1; i <= 8; i++) {
      const d = (i / 8) ** 2;
      const y = horizon + (height - horizon) * d;
      const halfW = width * 0.44 * d;
      const x = vanishX + laneFrac * halfW * 2;
      rect(g, x - px * (0.4 + d * 1.1), y, px * (0.8 + d * 2.2), px * (0.8 + d * 3.8), 0x6c6554, 0.55);
    }
  }

  // Row of dark ruined buildings flanking both sides (with a deep alley gap on the right for LNX)
  const leftBuildings = [
    { x: 0, w: width * 0.14, h: height * 0.38 },
    { x: width * 0.14, w: width * 0.13, h: height * 0.29 },
    { x: width * 0.27, w: width * 0.10, h: height * 0.20 },
    { x: width * 0.37, w: width * 0.07, h: height * 0.12 }
  ];
  const rightBuildings = [
    { x: width * 0.56, w: width * 0.07, h: height * 0.13 },
    // Alley shadow gap between 0.63 and 0.72 where LNX slips away
    { x: width * 0.72, w: width * 0.13, h: height * 0.28 },
    { x: width * 0.85, w: width * 0.16, h: height * 0.40 }
  ];
  for (const b of [...leftBuildings, ...rightBuildings]) {
    rect(g, b.x + shakeX * 0.6, horizon - b.h, b.w, b.h + height * 0.06, 0x11100e);
    rect(g, b.x + shakeX * 0.6, horizon - b.h, b.w, px, 0x2a2520, 0.7);
    // Occasional dim warm window
    if (b.w > width * 0.09) {
      rect(g, b.x + b.w * 0.3 + shakeX * 0.6, horizon - b.h * 0.62, px * 2.4, px * 3.2, 0x6b5336, 0.42);
      rect(g, b.x + b.w * 0.62 + shakeX * 0.6, horizon - b.h * 0.36, px * 2.2, px * 2.8, 0x4b3b27, 0.32);
    }
  }

  // Deep shadow alley pocket on the right side
  rect(g, width * 0.625 + shakeX * 0.6, horizon - height * 0.18, width * 0.10, height * 0.22, 0x050404, 0.96);

  // Flickering streetlamp on the right curb illuminating LNX before it retreats
  const lampX = width * 0.60 + shakeX * 0.7;
  const lampBaseY = horizon + height * 0.12;
  const lampTopY = horizon - height * 0.19;
  const lampOn = !(p > 0.38 && p < 0.44) && !(p > 0.76 && p < 0.81);
  rect(g, lampX, lampTopY, px * 1.4, lampBaseY - lampTopY, 0x26211b);
  rect(g, lampX - px * 4.5, lampTopY, px * 5.8, px * 1.2, 0x3a3228);
  if (lampOn) {
    const bulbX = lampX - px * 3.8;
    const coneH = lampBaseY - lampTopY;
    for (let i = 0; i < 12; i++) {
      const f = i / 12;
      const hw = px * (1.4 + f * 15);
      rect(g, bulbX - hw, lampTopY + px + f * coneH, hw * 2, coneH / 12 + 1, 0xb88e52, 0.12 - f * 0.08);
    }
    rect(g, bulbX - px, lampTopY + px, px * 2.2, px, 0xdec082, 0.9);
  }

  // LNX silhouette: stands in the avenue looking at you, then recoils and melts into the right alley shadow
  const pauseEnd = 0.28;
  const retreat = ease(p, pauseEnd, 0.86);
  const fadeOut = 1 - ease(p, 0.70, 0.94);
  const lnxX = vanishX + width * (0.02 + retreat * 0.155);
  const lnxY = horizon + height * (0.14 - retreat * 0.045);
  const sp = px * (1.25 - retreat * 0.34);
  const headTilt = p > 0.18 && p < 0.45 ? sp * 0.7 : 0;

  if (fadeOut > 0.01) {
    // Ground shadow
    rect(g, lnxX - sp * 5, lnxY - sp, sp * 10, sp * 1.8, 0x050404, 0.75 * fadeOut);
    // Slender legs & hunched dark body (canonical LNX silhouette matching StreetCrash.ts)
    const bodyAlpha = 0.96 * fadeOut;
    rect(g, lnxX - sp * 2.4, lnxY - sp * 9, sp * 1.7, sp * 9, 0x080707, bodyAlpha);
    rect(g, lnxX + sp * 0.7, lnxY - sp * 9, sp * 1.7, sp * 9, 0x080707, bodyAlpha);
    rect(g, lnxX - sp * 3.4, lnxY - sp * 16.5, sp * 6.8, sp * 8.5, 0x080707, bodyAlpha);
    rect(g, lnxX - sp * 4.4, lnxY - sp * 17.5, sp * 8.8, sp * 4.2, 0x080707, bodyAlpha);
    // Head
    rect(g, lnxX - sp * 2.6 + headTilt, lnxY - sp * 21.5, sp * 5.2, sp * 4.4, 0x080707, bodyAlpha);
    // Long gaunt arms tapering to claws
    const armDrag = retreat * sp * 1.4;
    rect(g, lnxX - sp * 6.1 - armDrag * 0.4, lnxY - sp * 15.8, sp * 1.8, sp * 10.5, 0x080707, bodyAlpha);
    rect(g, lnxX - sp * 6.8 - armDrag * 0.4, lnxY - sp * 6.4, sp * 1.6, sp * 3.4, 0x080707, bodyAlpha * 0.9);
    rect(g, lnxX + sp * 4.3, lnxY - sp * 15.8, sp * 1.8, sp * 10.5, 0x080707, bodyAlpha);
    rect(g, lnxX + sp * 5.0, lnxY - sp * 6.4, sp * 1.6, sp * 3.4, 0x080707, bodyAlpha * 0.9);

    // Subtle backlit rim from the streetlamp before it slips into total darkness
    if (lampOn && retreat < 0.7) {
      const rimAlpha = (1 - retreat / 0.7) * 0.25;
      rect(g, lnxX + sp * 2.2 + headTilt, lnxY - sp * 21, sp * 0.6, sp * 3.6, 0x99794c, rimAlpha);
      rect(g, lnxX + sp * 4.0, lnxY - sp * 17, sp * 0.7, sp * 9, 0x99794c, rimAlpha);
    }

    // Iconic glowing amber eyes lingering a fraction longer in the darkness, blinking out last
    const eyeBlink = (p > 0.74 && p < 0.78) ? 0.15 : 1;
    const eyeFade = (1 - ease(p, 0.80, 0.98)) * eyeBlink;
    if (eyeFade > 0.02) {
      const eyeY = lnxY - sp * 19.8;
      // Soft amber glow halo
      rect(g, lnxX - sp * 2.2 + headTilt, eyeY - sp * 0.3, sp * 2.0, sp * 1.5, 0xd9a862, 0.24 * eyeFade);
      rect(g, lnxX + sp * 0.2 + headTilt, eyeY - sp * 0.3, sp * 2.0, sp * 1.5, 0xd9a862, 0.24 * eyeFade);
      // Sharp glowing pupils
      rect(g, lnxX - sp * 1.8 + headTilt, eyeY, sp * 1.3, sp * 0.9, 0xebb86b, 0.96 * eyeFade);
      rect(g, lnxX + sp * 0.5 + headTilt, eyeY, sp * 1.3, sp * 0.9, 0xebb86b, 0.96 * eyeFade);
    }
  }

  // Dark vignette framing the backward glance
  const vig = Math.max(12, width * 0.06);
  g.fillStyle(0x050404, 0.52).fillRect(0, 0, width, vig * 0.75);
  g.fillStyle(0x050404, 0.52).fillRect(0, height - vig * 0.75, width, vig * 0.75);
  g.fillStyle(0x050404, 0.45).fillRect(0, 0, vig, height);
  g.fillStyle(0x050404, 0.45).fillRect(width - vig, 0, vig, height);
}

// ---------------------------------------------------------------------------
// 2. GROUNDED PIXEL-ART EARTHQUAKE CRATER (BACK + FRONT ANCHORING LAYERS)
// ---------------------------------------------------------------------------
export function drawEarthquakeCraterBack(
  g: Phaser.GameObjects.Graphics,
  ground: GroundPointFn,
  age: number,
  intro: boolean,
  sinking: number
) {
  const INTRO = BOSS.emergence;
  const fade = Math.max(0, 1 - sinking * 0.85);
  if (fade <= 0.01) return;

  const crackOpen = intro ? ease(age, INTRO.fracture, INTRO.hand + 0.55) : 1;
  const bloodSurge = intro ? ease(age, INTRO.fracture + 0.5, INTRO.rise + 0.45) : 1;
  if (crackOpen <= 0.02) return;

  const center = ground(0, BOSS.bodyDepth - 18);
  const pulse = 0.82 + Math.sin(age * 5.2) * 0.14;
  const px = Math.max(2, center.scale * 11.5);
  const pitW = center.scale * WORLD.LANE_WIDTH * 2.45 * crackOpen;
  const pitH = pitW * 0.28;

  // Stepped pixel-art dark chasm (zero smooth vector ellipses)
  const bands = 10;
  for (let i = 0; i < bands; i++) {
    const f = (i + 0.5) / bands; // 0 = back edge, 1 = front edge
    const y = center.y - pitH * 0.52 + f * pitH * 1.04;
    const h = (pitH * 1.04) / bands + 1;
    const arc = Math.sin(f * Math.PI);
    const jag = 0.92 + ((i * 29) % 5) * 0.035;
    const hw = pitW * 0.54 * arc * jag;
    if (hw < px) continue;
    // Outer jagged asphalt lip shadow
    rect(g, center.x - hw - px * 0.8, y, (hw + px * 0.8) * 2, h, 0x262320, 0.95 * fade);
    // Deep abyssal void
    rect(g, center.x - hw, y, hw * 2, h, 0x090405, 0.98 * fade);
    // Inner stepped blood pit
    if (bloodSurge > 0.02 && i >= 1 && i <= bands - 2) {
      const bhw = hw * 0.78;
      rect(g, center.x - bhw, y, bhw * 2, h, 0x4d0b11, 0.84 * bloodSurge * pulse * fade);
      if (i >= 2 && i <= bands - 3) {
        const ihw = hw * 0.48;
        rect(g, center.x - ihw, y, ihw * 2, h, 0x7d161d, 0.65 * bloodSurge * pulse * fade);
      }
    }
  }

  // Short stepped pixel-art fracture cracks tightly hugging the crater rim
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + 0.22;
    const innerR = 0.46;
    const outerR = 0.64 + (i % 3) * 0.09;
    const steps = 5;
    for (let s = 0; s < steps; s++) {
      const u = s / steps;
      const r = innerR + (outerR - innerR) * u;
      const jagAng = ang + (s % 2 === 0 ? 0.04 : -0.04);
      const cx = center.x + Math.cos(jagAng) * pitW * r;
      const cy = center.y + Math.sin(jagAng) * pitH * r;
      const cw = Math.max(2, px * (0.9 - u * 0.45));
      rect(g, cx - cw * 0.5, cy - cw * 0.35, cw, cw * 0.7, 0x0d0607, 0.92 * fade);
      if (s < 3 && bloodSurge > 0.05) {
        rect(g, cx - cw * 0.25, cy - cw * 0.2, cw * 0.5, cw * 0.4, 0x8f1d23, 0.75 * bloodSurge * fade);
      }
    }
  }

  // Rear buckled pixel-art asphalt slabs behind the Homunculus
  const rearAngles = [3.45, 4.05, 4.7, 5.35, 5.95];
  for (let i = 0; i < rearAngles.length; i++) {
    const ang = rearAngles[i];
    const lift = intro ? ease(age, INTRO.fracture + i * 0.07, INTRO.rise) : 1;
    const sx = center.x + Math.cos(ang) * pitW * 0.50;
    const sy = center.y + Math.sin(ang) * pitH * 0.48;
    const sw = Math.max(6, px * (2.6 + (i % 3) * 0.8));
    const sh = Math.max(4, px * (1.4 + (i % 2) * 0.7)) * lift;
    rect(g, sx - sw * 0.5, sy - sh, sw, sh + px * 0.4, 0x161412, 0.96 * fade);
    rect(g, sx - sw * 0.42, sy - sh + px * 0.2, sw * 0.84, sh * 0.75, i % 2 ? 0x2b2723 : 0x211e1b, 0.96 * fade);
    rect(g, sx - sw * 0.42, sy - sh, sw * 0.84, Math.max(2, px * 0.3), 0x4d453d, 0.85 * fade);
  }

  // Flying asphalt chunks during the earthquake intro
  if (intro && age < INTRO.stand + 0.3) {
    for (let i = 0; i < 14; i++) {
      const segStart = INTRO.fracture + (i % 6) * 0.14;
      const hop = Math.sin(Math.PI * ease(age, segStart, segStart + 1.25));
      if (hop <= 0.02) continue;
      const ang = (i / 14) * Math.PI * 2;
      const dx = center.x + Math.cos(ang) * pitW * (0.25 + hop * 0.42);
      const dy = center.y + Math.sin(ang) * pitH * 0.35 - hop * center.scale * (48 + (i % 4) * 22);
      const chunk = Math.max(2.5, center.scale * (7 + (i % 3) * 3));
      rect(g, dx, dy, chunk, chunk * 0.85, i % 2 ? 0x3b352f : 0x1d1a18, 0.92 * fade);
    }
  }

  // Blood geysers & arterial spray erupting out of the crater during emergence
  if (bloodSurge > 0.02 && (!intro || age < INTRO.roar + 0.8)) {
    const spoutCount = intro ? 16 : 6;
    for (let i = 0; i < spoutCount; i++) {
      const cycle = (age * (intro ? 1.85 : 0.9) + i * 0.23) % 1;
      const ang = ((i * 73) % 360) * (Math.PI / 180);
      const bx = center.x + Math.cos(ang) * pitW * 0.32;
      const by = center.y + Math.sin(ang) * pitH * 0.25;
      const sprayH = center.scale * (intro ? 105 + (i % 4) * 38 : 34 + (i % 3) * 16) * bloodSurge;
      const arcY = by - Math.sin(cycle * Math.PI) * sprayH;
      const arcX = bx + Math.cos(ang) * cycle * center.scale * 46;
      const drop = Math.max(2, center.scale * (5 + (i % 3) * 3) * (1 - cycle * 0.45));
      const col = i % 3 === 0 ? 0xc22b30 : i % 2 === 0 ? 0x87161c : 0x520b10;
      rect(g, arcX - drop * 0.5, arcY - drop * 0.5, drop, drop * 1.4, col, (1 - cycle * 0.65) * fade);
      if (intro && age > INTRO.fracture + 0.55 && age < INTRO.stand && i < 6) {
        const jetH = sprayH * (0.45 + Math.sin(age * 11 + i) * 0.2);
        rect(g, bx - drop * 0.4, by - jetH, drop * 0.8, jetH, 0x7d141a, 0.55 * fade);
        rect(g, bx - drop * 0.2, by - jetH * 0.85, drop * 0.4, jetH * 0.85, 0xb8292e, 0.45 * fade);
      }
    }
  }
}

export function drawEarthquakeCraterFront(
  g: Phaser.GameObjects.Graphics,
  ground: GroundPointFn,
  age: number,
  intro: boolean,
  sinking: number,
  exploded: boolean
) {
  const INTRO = BOSS.emergence;
  const fade = Math.max(0, 1 - sinking * 0.85);
  if (fade <= 0.01) return;

  const crackOpen = intro ? ease(age, INTRO.fracture, INTRO.hand + 0.55) : 1;
  if (crackOpen <= 0.02) return;

  const center = ground(0, BOSS.bodyDepth - 18);
  const px = Math.max(2, center.scale * 11.5);
  const pitW = center.scale * WORLD.LANE_WIDTH * 2.45 * crackOpen;
  const pitH = pitW * 0.28;

  // 1. Short grounded flesh & blood collar tightly gripping the crater rim (no spider-legs!)
  const rimReveal = intro ? ease(age, INTRO.rise + 0.25, INTRO.stand) : 1;
  if (!exploded && rimReveal > 0.05) {
    const collarW = pitW * 0.62;
    const collarY = center.y + pitH * 0.14;
    // Recessed bloody tissue fusing the lower torso straight into the dark chasm
    rect(g, center.x - collarW * 0.5, collarY - px * 1.4, collarW, px * 2.1, 0x260b0f, 0.94 * rimReveal * fade);
    rect(g, center.x - collarW * 0.42, collarY - px * 1.1, collarW * 0.84, px * 1.5, 0x4a181c, 0.92 * rimReveal * fade);
    rect(g, center.x - collarW * 0.28, collarY - px * 0.6, collarW * 0.56, px * 1.0, 0x7a171e, 0.88 * rimReveal * fade);
  }

  // 2. Foreground jagged pixel-art asphalt slabs & concrete rubble rising in front of the torso base
  const frontSlabs = [
    { fx: -0.47, fy: 0.20, w: 4.2, h: 2.5 },
    { fx: -0.32, fy: 0.34, w: 4.8, h: 3.0 },
    { fx: -0.15, fy: 0.42, w: 5.2, h: 2.7 },
    { fx: 0.03, fy: 0.44, w: 5.0, h: 2.9 },
    { fx: 0.21, fy: 0.39, w: 4.9, h: 2.8 },
    { fx: 0.37, fy: 0.30, w: 4.6, h: 2.6 },
    { fx: 0.49, fy: 0.18, w: 4.0, h: 2.3 }
  ];
  for (let i = 0; i < frontSlabs.length; i++) {
    const s = frontSlabs[i];
    const lift = intro ? ease(age, INTRO.fracture + 0.12 + i * 0.05, INTRO.rise + 0.35) : 1;
    const sx = center.x + s.fx * pitW;
    const sy = center.y + s.fy * pitH;
    const sw = Math.max(8, px * s.w);
    const sh = Math.max(5, px * s.h) * lift;
    // Outer dark rubble outline
    rect(g, sx - sw * 0.54, sy - sh * 0.72, sw * 1.08, sh * 1.05, 0x0d0b0a, 0.98 * fade);
    rect(g, sx - sw * 0.36, sy - sh * 1.05, sw * 0.72, sh * 0.55, 0x0d0b0a, 0.98 * fade);
    // Cracked asphalt slab body + weathered highlight edge
    rect(g, sx - sw * 0.46, sy - sh * 0.62, sw * 0.92, sh * 0.82, i % 2 ? 0x262320 : 0x1d1a18, 0.98 * fade);
    rect(g, sx - sw * 0.28, sy - sh * 0.92, sw * 0.56, sh * 0.46, i % 2 ? 0x332e29 : 0x292521, 0.98 * fade);
    rect(g, sx - sw * 0.28, sy - sh * 0.96, sw * 0.56, Math.max(2, px * 0.3), 0x544c43, 0.9 * fade);
    // Wet crimson blood seeping between the broken slabs onto the road
    rect(g, sx - sw * 0.32, sy + sh * 0.24, sw * 0.64, Math.max(2, px * 0.45), 0x6b1117, 0.78 * fade);
  }
}

// ---------------------------------------------------------------------------
// 3. BODY-HORROR HOMUNCULUS ANATOMY (36x32 hand-crafted amalgamated flesh)
// ---------------------------------------------------------------------------
// Legend:
// k = deep outline/void, d = dark bruised flesh, s = shadow flesh, m = mid pallid skin,
// h = pale stretched skin, f = raw crimson muscle, b = bone/rib/teeth, e = bloodshot eye,
// w = pale sclera, g = dark recessed face hollow, r = fresh arterial blood
const BODY_GRID = [
  '.............kkkkkk.................',
  '..........kkkddmmddkkk..............',
  '........kkddmmhhhhmmddkk............',
  '.......kddmhhmmddmmhhmddk...........',
  '......kdmhwekmhddmkewhmddk..........',
  '.....kdmhhkkmmhhhhmmkkhhmdk.........',
  '....kddmmhhmmddffddmmhhmmddk........',
  '..kkssdmddmmffbbbbffmmddmdsskk......',
  '.kssddmhhdfkggggggkfdhhmddssddk.....',
  'ksddmhggmdfkggbbggkfmdgghmddssdk....',
  'ksddmhgkkmdffbggggbffmdkkghmddsk....',
  'kdmhhmdggmddffbbbbffddmggdmhhmdk....',
  'kdmhhmmddmhhmmddddmmhhmddmmhhmdk....',
  '.kssdmhhmmhmmmmffffmmmmhmmhhmdsk....',
  '.kssddmmhhmmddffrrffddmmhhmmddsk....',
  '..ksddmhhmmddffrrrrffddmmhhmddsk....',
  '..kssdmhhmddffbrrrrbffddmhhmdssk....',
  '..ksddmmddffbbrmmrbbffddmmddsk......',
  '..kssdmddmffbrrmmrrbffmddmdssk......',
  '..ksddmggmffbbrmmrbbffmggmddsk......',
  '...kdmhggmddffrrrrffddmgghmdk.......',
  '...ksddmmhhmddffffddmhhmmddsk.......',
  '...kssdmhhmmddmffmddmmhhmdssk.......',
  '....ksddmhhmddmmmmddmhhmddsk........',
  '....kssddmmddmddddmddmmddssk........',
  '....kssddmmhhmddddmhhmmddssk........',
  '.....ksddmhhmddggddmhhmddsk.........',
  '.....kssddmmddggggddmmddssk.........',
  '......kssddmddggggddmddssk..........',
  '.......kssddddddddddddssk...........',
  '........kkksssssssssskkk............',
  '..........kkkkkkkkkkkk..............'
];

const BODY_PALETTE: Record<string, number> = {
  k: 0x12090b,
  d: 0x3b1f21,
  s: 0x522d2c,
  m: 0x734a43,
  h: 0x946b5f,
  f: 0x872328,
  r: 0xb02d30,
  b: 0xcab89d,
  e: 0xde6e59,
  w: 0xdfd5c5,
  g: 0x1a0b0e
};

export interface HomunculusBodyParams {
  x: number;
  y: number;
  groundY: number;
  px: number;
  age: number;
  tier: number;
  intro: boolean;
  transforming: boolean;
  transformProgress: number;
  collapsing: boolean;
  collapseProgress: number;
  close: number;
  spitting: boolean;
  hitFlash: boolean;
}

export function drawHomunculusBody(g: Phaser.GameObjects.Graphics, p: HomunculusBodyParams) {
  const { x, y, groundY, px: basePx, age, tier, intro, transforming, transformProgress, collapsing, collapseProgress, close, spitting, hitFlash } = p;
  // During collapse, boss inflates violently (0 -> 0.44) and then bursts completely at 0.44
  const BURST_AT = 0.44;
  if (collapsing && collapseProgress >= BURST_AT) return;

  const inflate = collapsing ? ease(collapseProgress, 0, BURST_AT) : 0;
  const px = basePx * (1 + inflate * 0.48);
  const rows = BODY_GRID.length;
  const cols = BODY_GRID[0].length;
  const centerCol = cols / 2;
  const cxOffset = (basePx - px) * centerCol;
  const cyOffset = (basePx - px) * (rows * 0.58);
  const inflateJitterX = inflate > 0 ? Math.sin(age * 78) * px * inflate * 0.9 : 0;
  const inflateJitterY = inflate > 0 ? Math.cos(age * 69) * px * inflate * 0.7 : 0;
  const bx = x + cxOffset + inflateJitterX;
  const by = y + cyOffset + inflateJitterY;

  const visibleRows = intro ? Math.max(0, Math.min(rows, Math.floor((groundY - by) / px) + 1)) : rows;
  const fracture = transforming ? 1 : tier / 2;
  const splitMax = transforming ? Math.sin(transformProgress * Math.PI) * px * 2.2 : 0;

  for (let row = 0; row < visibleRows; row++) {
    const line = BODY_GRID[row];
    for (let col = 0; col < cols; col++) {
      const ch = line[col];
      const base = BODY_PALETTE[ch];
      if (!base) continue;

      const distCenter = Math.abs(col - centerCol);
      const seamWidth = fracture * (2.4 + Math.sin((row - 11) * 0.38) * 1.9);
      const inChestSeam = row >= 12 && row <= 23 && distCenter <= seamWidth;

      const jawOpenFactor = Math.max(close, spitting ? 0.55 : 0);
      const inJaw = jawOpenFactor > 0.22 && row >= 6 && row <= 15 &&
        distCenter <= Math.sin(Math.PI * (row - 5) / 11) * (1.2 + jawOpenFactor * 6.8);

      let color = base;
      if (inJaw) {
        if ((row === 7 || (jawOpenFactor > 0.45 && row === 14)) && col % 2 === 0) {
          color = BODY_PALETTE.b;
        } else if (spitting && row >= 9 && row <= 13) {
          color = row === 11 ? 0x9ec954 : 0x4f6b29;
        } else {
          color = row > 11 && distCenter < 2.5 ? 0x5c1419 : 0x0f0508;
        }
      } else if (inChestSeam) {
        // Organic deep chest cavity with layered wet muscle, ribs and specular sheen (no checkerboard!)
        const isRib = (row === 14 || row === 17 || row === 20) && distCenter >= seamWidth - 1.35;
        if (isRib) {
          color = BODY_PALETTE.b;
        } else if (distCenter < 1.1) {
          color = 0x26080c; // deep visceral hollow
        } else if (distCenter < seamWidth - 0.9) {
          color = row % 4 === 1 ? 0x9e2128 : 0x6e1319; // wet striated muscle
        } else {
          color = 0xb83539; // torn flesh lip
        }
      } else if (inflate > 0.15 && ch !== 'k' && ch !== 'g') {
        // Swelling crimson pressure flush + bursting vein lines right before explosion
        const pressureLine = Math.abs(Math.sin((row * 0.65 + col * 0.42))) > 0.94 - inflate * 0.22;
        color = pressureLine ? 0xee5349 : inflate > 0.55 ? 0x9e2b2f : 0x7d3633;
      } else if (hitFlash && ch !== 'k' && ch !== 'g') {
        color = ch === 'f' || ch === 'r' ? 0xd94b45 : 0xaa443c;
      }

      const splitOffset = splitMax > 0 ? Math.sign(col - centerCol) * splitMax : 0;
      const breathe = Math.sin(age * 3.8 + row * 0.22) * px * (row >= 12 && row <= 22 ? 0.15 : 0.06);
      const strain = close * Math.sin(age * 38 + row * 0.6) * px * 0.16;
      const jawDrop = close * Math.max(0, row - 12) * px * 0.15;

      const rx = bx + col * px + splitOffset + strain + (col < centerCol ? -breathe : breathe);
      const ry = by + row * px + jawDrop;
      if (intro && ry > groundY) continue;
      rect(g, rx, ry, px, px, color);
    }
  }

  // Wet specular highlights on the torn ribcage & shoulder meat (Carrion/Blasphemous sheen)
  if (tier >= 1 && !intro) {
    rect(g, bx + 16.5 * px, by + 15.2 * px, px * 0.7, px * 0.7, 0xf2cdc2, 0.8);
    rect(g, bx + 19.2 * px, by + 18.6 * px, px * 0.7, px * 0.7, 0xf2cdc2, 0.75);
  }

  // Extra asynchronous twitching eyes embedded across the head & fused shoulder faces
  const extraEyes: [number, number, number][] = [
    [14.5, 4.5, 0.0],
    [20.5, 4.5, 1.3],
    [17.5, 3.2, 2.7],
    [8.2, 10.2, 4.1],
    [27.2, 10.2, 5.4],
    [12.0, 20.0, 3.3],
    [23.5, 20.0, 0.9]
  ];
  for (const [ec, er, phase] of extraEyes) {
    if (intro && by + er * px > groundY - px) continue;
    const blink = !collapsing && Math.sin(age * 2.4 + phase * 3.1) > 0.92;
    const ex = bx + ec * px;
    const ey = by + er * px;
    if (blink) {
      rect(g, ex - px * 0.6, ey, px * 1.4, px * 0.5, 0x261013);
    } else {
      const irisColor = tier === 2 || close > 0.35 || collapsing ? 0xe03434 : 0xe49670;
      rect(g, ex - px * 0.6, ey - px * 0.4, px * 1.5, px * 1.1, 0xd8cec0);
      rect(g, ex - px * 0.15, ey - px * 0.15, px * 0.7, px * 0.7, irisColor);
      rect(g, ex + px * 0.05, ey, px * 0.35, px * 0.35, 0x0e0608);
    }
  }

  // Constant blood drips weeping from jaw and chest wounds
  for (let i = 0; i < 6; i++) {
    const cycle = (age * (0.75 + (i % 3) * 0.2) + i * 0.31) % 1;
    const col = 12 + i * 2.3;
    const startRow = i % 2 === 0 ? 11 : 17;
    const dx = bx + col * px;
    const dy = by + (startRow + cycle * 9) * px;
    if (dy < groundY) {
      rect(g, dx, dy, Math.max(2, px * 0.42), Math.max(3, px * (0.9 + cycle * 0.6)), 0x8f1a20, 1 - cycle * 0.65);
    }
  }
}

// ---------------------------------------------------------------------------
// 4. COLOSSAL FUSED ARMS (grasping crater & executing slam / whip)
// ---------------------------------------------------------------------------
export interface HomunculusArmParams {
  side: -1 | 1;
  shoulderX: number;
  shoulderY: number;
  endX: number;
  endY: number;
  apertureY: number;
  px: number;
  grip: number;
  attackArm: boolean;
  intro: boolean;
  close: number;
  isWhip: boolean;
  age: number;
  buriedY?: number;
}

export function drawHomunculusArm(g: Phaser.GameObjects.Graphics, a: HomunculusArmParams) {
  const { side, shoulderX, shoulderY, endX, endY, apertureY, px, grip, attackArm, intro, close, isWhip, age, buriedY } = a;
  const segments = 22;
  const isBuried = buriedY !== undefined && endY > buriedY;

  // Precompute continuous anatomical spine with elbow bend & varying muscle girth
  const pts: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const elbowBend = Math.sin(u * Math.PI) * px * (isWhip ? 8.5 : isBuried ? 4.2 : 5.8);
    const strainX = isBuried ? Math.sin(age * 42 + u * 6) * px * 0.35 : 0;
    const sx = shoulderX + (endX - shoulderX) * u + side * elbowBend + strainX;
    const sy = shoulderY + (endY - shoulderY) * u + (isWhip ? Math.sin(age * 16 + u * 5) * px * 1.4 : 0);
    if (intro && !close && sy > apertureY + px * 0.9) continue;
    if (isBuried && sy > buriedY + px * 0.4) continue;
    // Anatomical muscle swell: thick upper arm, slight pinch at elbow/wrist, wider hand
    const swell = 1 + Math.sin(u * Math.PI * 2) * 0.14;
    const r = px * (1.75 + u * (attackArm ? 1.45 : 0.45) - (isWhip ? u * 0.75 : 0)) * swell;
    pts.push({ x: sx, y: sy, r });
  }
  if (pts.length === 0) return;

  // PASS 1: Single unified outer dark silhouette (no internal box borders!)
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const pad = Math.max(2, px * 0.35);
    rect(g, p.x - p.r - pad, p.y - p.r - pad, (p.r + pad) * 2, (p.r + pad) * 2, 0x13080a);
  }

  // PASS 2: Continuous bruised flesh interior + muscle shading + longitudinal tendons/veins
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    rect(g, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2, 0x4b2927);
    rect(g, p.x - p.r * 0.78, p.y - p.r * 0.85, p.r * 1.25, p.r * 1.35, 0x693e38);
    rect(g, p.x - p.r * 0.58, p.y - p.r * 0.78, p.r * 0.52, p.r * 0.8, 0x87584d);
  }

  // PASS 3: Continuous crimson tendon/vein line running down the limb + whip bone barbs
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    g.lineStyle(Math.max(1.5, curr.r * 0.28), 0x871b22, 0.85).lineBetween(prev.x, prev.y, curr.x, curr.y);
    if (isWhip && i > 5 && i % 3 === 0) {
      rect(g, curr.x - px * 0.35, curr.y - curr.r * 1.35, px * 0.7, curr.r * 0.75, 0xcab89d);
    }
  }

  const last = pts[pts.length - 1];

  // If arm is plunged underground, draw ruptured pixel-art entry hole + asphalt lip + blood splash instead of hand
  if (isBuried) {
    const hx = last.x;
    const hy = buriedY;
    const hw = last.r * 2.2;
    rect(g, hx - hw * 1.05, hy - px * 0.6, hw * 2.1, px * 2.2, 0x0b0506);
    rect(g, hx - hw * 0.82, hy - px * 0.2, hw * 1.64, px * 1.3, 0x6b1117, 0.9);
    // Upturned pixel-art asphalt chunks around the plunged wrist
    rect(g, hx - hw * 1.25, hy - px * 1.5, px * 2.6, px * 1.8, 0x262320);
    rect(g, hx - hw * 1.2, hy - px * 1.5, px * 2.4, px * 0.45, 0x4d453d);
    rect(g, hx + hw * 0.55, hy - px * 1.3, px * 2.8, px * 1.7, 0x1e1b18);
    rect(g, hx + hw * 0.6, hy - px * 1.3, px * 2.5, px * 0.45, 0x4d453d);
    // Spurting blood droplets at the entry collar
    for (let d = 0; d < 4; d++) {
      const cyc = (age * 3.4 + d * 0.27) % 1;
      const dx = hx + (d - 1.5) * px * 2.1;
      const dy = hy - Math.sin(cyc * Math.PI) * px * 4.5;
      rect(g, dx, dy, Math.max(2, px * 0.65), Math.max(2, px * 0.85), d % 2 ? 0xb5292f : 0x7a141b, 1 - cyc * 0.6);
    }
    return;
  }

  // Fused gnarled hand clutching the crater rim or slamming the lane
  const palmW = last.r * 2.3;
  const palmH = last.r * 1.65;
  rect(g, last.x - palmW * 0.54, last.y - palmH * 0.35, palmW * 1.08, palmH * 1.1, 0x13080a);
  rect(g, last.x - palmW * 0.48, last.y - palmH * 0.28, palmW * 0.96, palmH * 0.94, 0x623934);
  rect(g, last.x - palmW * 0.32, last.y - palmH * 0.18, palmW * 0.45, palmH * 0.45, 0x82544a);

  const fingers = 5;
  for (let f = 0; f < fingers; f++) {
    const spread = (f - 2) * (palmW * 0.21);
    const len = px * (1.9 + (2 - Math.abs(f - 2)) * 0.55) * grip;
    const fx = last.x + spread - px * 0.34;
    const fy = last.y + palmH * 0.42;
    rect(g, fx - 1.5, fy, px * 0.72 + 3, len + 2, 0x13080a);
    rect(g, fx, fy, px * 0.72, len, f % 2 ? 0x73463e : 0x5c3430);
    rect(g, fx + px * 0.1, fy + len * 0.68, px * 0.52, len * 0.38, 0xc8b498);
    rect(g, fx + px * 0.16, fy + len * 0.22, px * 0.28, len * 0.45, 0x8f1a21, 0.85);
  }
}

// ---------------------------------------------------------------------------
// 5. EXPOSED ORGANS (replaces arcade reticle) + SUBTLE ASPHALT LANE VEINS
// ---------------------------------------------------------------------------
export function drawOrganLaneVeins(
  g: Phaser.GameObjects.Graphics,
  ground: GroundPointFn,
  weakLane: number,
  age: number,
  hitFlash: number
) {
  const pulse = 0.55 + Math.sin(age * 9.5) * 0.22 + (hitFlash > 0 ? 0.25 : 0);
  // Three sinuous crimson veins creeping along the target lane toward the boss
  for (let v = -1; v <= 1; v++) {
    let prev = ground(weakLane + v * 0.16, 160);
    for (let step = 1; step <= 6; step++) {
      const z = 160 + step * 145;
      const sway = Math.sin(age * 4.5 + step * 1.3 + v * 2.1) * 0.09;
      const next = ground(weakLane * (1 - step * 0.04) + v * 0.15 + sway, z);
      const thick = Math.max(1.5, prev.scale * (v === 0 ? 7.5 : 4.2));
      g.lineStyle(thick + 2, 0x1c080a, 0.65 * pulse).lineBetween(prev.x, prev.y, next.x, next.y);
      g.lineStyle(thick, v === 0 ? 0xb5292f : 0x7c171d, 0.8 * pulse).lineBetween(prev.x, prev.y, next.x, next.y);
      prev = next;
    }
  }
}

export function drawExposedOrgan(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  px: number,
  tier: number,
  age: number,
  hitFlash: number,
  recoil: number
) {
  // Double heartbeat pulse ("lub-dub")
  const beatCycle = (age * 1.45) % 1;
  const lub = Math.max(0, 1 - Math.abs(beatCycle - 0.12) / 0.1);
  const dub = Math.max(0, 1 - Math.abs(beatCycle - 0.30) / 0.09) * 0.65;
  const pulse = 1 + (lub + dub) * 0.16 - recoil * 0.22;
  const u = Math.max(2, px * 0.58 * pulse);
  const jitterX = hitFlash > 0 ? Math.sin(age * 95) * u * 0.7 : 0;
  const jitterY = hitFlash > 0 ? Math.cos(age * 88) * u * 0.5 : 0;
  const ox = cx + jitterX;
  const oy = cy + jitterY;

  // Torn flesh cavity rim framing the organ so it reads immediately against the torso
  g.fillStyle(0x140608, 0.94).fillEllipse(ox, oy, u * 13.5, u * 12.2);
  g.fillStyle(0x6b151b, 0.88).fillEllipse(ox, oy, u * 11.4, u * 10.2);
  // Jagged torn skin flaps around the cavity
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.2;
    const fx = ox + Math.cos(ang) * u * 5.8;
    const fy = oy + Math.sin(ang) * u * 5.2;
    rect(g, fx - u * 0.9, fy - u * 0.9, u * 1.8, u * 1.8, i % 2 ? 0x8c5e53 : 0x5c3431);
  }

  // Subtle crimson glow halo
  g.fillStyle(hitFlash > 0 ? 0xff7b66 : 0xc92c32, 0.28 + lub * 0.18).fillCircle(ox, oy, u * 6.8);

  const flashLight = hitFlash > 0;

  if (tier === 0) {
    // PHASE 1: EXPOSED BEATING HEART (chambers, aorta arch, wet specular shine)
    const heartGrid = [
      '...rr.bb...',
      '..rrr.rr...',
      '.rrrrrrrr..',
      'rrffrrffrr.',
      'rfhfrrfhfr.',
      'rrrrrrrrrr.',
      '.rrrddrrr..',
      '..rrddrr...',
      '...rrrr....',
      '....rr.....'
    ];
    const pal: Record<string, number> = {
      r: flashLight ? 0xff6b5c : 0xc4252d,
      f: flashLight ? 0xffa08a : 0xe04848,
      h: 0xffcbb8,
      d: 0x6b1017,
      b: 0x8f222a
    };
    drawMiniGrid(g, heartGrid, pal, ox, oy, u);
  } else if (tier === 1) {
    // PHASE 2: TORN PULSATING LUNG / VISCERAL SAC
    const lungGrid = [
      '....bb.....',
      '...bbbb....',
      '.ss.bb.ss..',
      'smmsbbmsms.',
      'shmsbbmhms.',
      'smmrbbrmms.',
      'smmrddrmms.',
      'ssrr..rrss.',
      '.rr....rr..'
    ];
    const pal: Record<string, number> = {
      b: 0xb8a38d,
      s: flashLight ? 0xe06055 : 0x7c2d36,
      m: flashLight ? 0xff8a7a : 0xb5484e,
      h: 0xf2b5a7,
      r: 0xc9262e,
      d: 0x4f0e14
    };
    drawMiniGrid(g, lungGrid, pal, ox, oy, u);
  } else {
    // PHASE 3: EXPOSED BRAIN CORE / BLOODSHOT OCULAR BULB
    const brainGrid = [
      '..pppppp...',
      '.ppkppkpp..',
      'ppkwwwwkpp.',
      'pkwrrrrwkp.',
      'pkwrkkwrkp.',
      'pkwrrrrwkp.',
      'ppkwwwwkpp.',
      '.ppkppkpp..',
      '..pppppp...'
    ];
    const pal: Record<string, number> = {
      p: flashLight ? 0xf5b3a6 : 0xb57c74,
      k: 0x4d181e,
      w: 0xe8dfd1,
      r: flashLight ? 0xff5447 : 0xd6242b
    };
    drawMiniGrid(g, brainGrid, pal, ox, oy, u);
  }
}

function drawMiniGrid(
  g: Phaser.GameObjects.Graphics,
  grid: string[],
  palette: Record<string, number>,
  cx: number,
  cy: number,
  u: number
) {
  const rows = grid.length;
  const cols = grid[0].length;
  const left = cx - (cols * u) / 2;
  const top = cy - (rows * u) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const col = palette[grid[r][c]];
      if (!col) continue;
      rect(g, left + c * u, top + r * u, u, u, col);
    }
  }
}

// ---------------------------------------------------------------------------
// 6. PERSISTENT BLOOD SPLATTER PARTICLES
// ---------------------------------------------------------------------------
export function spawnBloodBurst(
  list: BloodSplatter[],
  x: number,
  y: number,
  count: number,
  scale = 1
) {
  const palette = [0xc9282e, 0x99181f, 0x6b0e14, 0xe04f47];
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (95 + Math.random() * 290) * scale;
    list.push({
      x: x + (Math.random() - 0.5) * 14 * scale,
      y: y + (Math.random() - 0.5) * 14 * scale,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 90 * scale,
      size: (3.5 + Math.random() * 5.5) * Math.min(1.8, Math.max(0.7, scale)),
      age: 0,
      life: 0.36 + Math.random() * 0.42,
      color: palette[i % palette.length]
    });
  }
}

export function updateBloodSplatters(list: BloodSplatter[], dt: number) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.age += dt;
    if (p.age >= p.life) {
      list.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 680 * dt; // gravity
    p.vx *= Math.pow(0.28, dt);
  }
}

export function drawBloodSplatters(g: Phaser.GameObjects.Graphics, list: BloodSplatter[]) {
  for (const p of list) {
    const alpha = Math.max(0, 1 - p.age / p.life);
    const stretch = 1 + Math.min(1.6, Math.abs(p.vy) / 280);
    rect(g, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * stretch, p.color, alpha);
  }
}

// ---------------------------------------------------------------------------
// 6B. EXPLOSIVE DEATH GIBS (brain, heart, lungs, eyeballs, ribs, severed hands)
// ---------------------------------------------------------------------------
export function spawnBossExplosionGibs(
  list: BossGib[],
  cx: number,
  cy: number,
  groundY: number,
  px: number
) {
  const kinds: BossGibKind[] = [
    'brain', 'brain', 'heart', 'heart', 'lung', 'lung',
    'eye', 'eye', 'eye', 'eye',
    'hand', 'hand', 'hand',
    'rib', 'rib', 'rib', 'rib',
    'meat', 'meat', 'meat', 'meat', 'meat'
  ];
  for (let i = 0; i < kinds.length; i++) {
    const spread = ((i / (kinds.length - 1)) - 0.5) * 2.2 + (Math.random() - 0.5) * 0.35;
    const speedX = spread * (210 + Math.random() * 190);
    const speedY = -(240 + Math.random() * 340);
    list.push({
      kind: kinds[i],
      x: cx + (Math.random() - 0.5) * px * 16,
      y: cy + (Math.random() - 0.5) * px * 14,
      vx: speedX,
      vy: speedY,
      groundY: groundY + (Math.random() - 0.25) * px * 10,
      size: Math.max(2.6, px * (0.48 + Math.random() * 0.22)),
      bounced: false,
      age: 0,
      life: 2.35
    });
  }
}

export function updateBossGibs(list: BossGib[], dt: number) {
  for (let i = list.length - 1; i >= 0; i--) {
    const gib = list[i];
    gib.age += dt;
    if (gib.age >= gib.life) {
      list.splice(i, 1);
      continue;
    }
    gib.x += gib.vx * dt;
    gib.y += gib.vy * dt;
    gib.vy += 860 * dt;
    if (gib.y >= gib.groundY) {
      gib.y = gib.groundY;
      if (!gib.bounced) {
        gib.bounced = true;
        gib.vy = -Math.abs(gib.vy) * 0.32;
        gib.vx *= 0.55;
      } else {
        gib.vy = 0;
        gib.vx *= Math.pow(0.06, dt);
      }
    }
  }
}

export function drawBossGibs(g: Phaser.GameObjects.Graphics, list: BossGib[]) {
  for (const gib of list) {
    const fade = 1 - ease(gib.age, gib.life - 0.55, gib.life);
    const u = gib.size;
    // Wet blood puddle spreading under landed organs
    if (gib.bounced) {
      g.fillStyle(0x520b10, 0.72 * fade).fillEllipse(gib.x, gib.y + u * 2.2, u * 7.5, u * 2.4);
    }
    if (gib.kind === 'brain') {
      const grid = [
        '..kkkkkk..',
        '.kppkkppk.',
        'kphkppkhpk',
        'kppkrrkppk',
        '.kprrrppk.',
        '..kkkkkk..'
      ];
      drawMiniGridAlpha(g, grid, { k: 0x1a090d, p: 0xc28a86, h: 0xe6b5ad, r: 0x9c2026 }, gib.x, gib.y, u, fade);
    } else if (gib.kind === 'heart') {
      const grid = [
        '.kk..kk.',
        'krrkkrrk',
        'krhrrrhk',
        'krrrrrrk',
        '.krrdrk.',
        '..krrk..',
        '...kk...'
      ];
      drawMiniGridAlpha(g, grid, { k: 0x160609, r: 0xb8222a, h: 0xf2a599, d: 0x630d14 }, gib.x, gib.y, u, fade);
    } else if (gib.kind === 'lung') {
      const grid = [
        '...bb...',
        '.kskbsk.',
        'ksmkbsmk',
        'kshkbsmk',
        'ksrkkrs.',
        '.kk..kk.'
      ];
      drawMiniGridAlpha(g, grid, { k: 0x16070a, b: 0xc8b59b, s: 0x732934, m: 0xa8434a, h: 0xe8a599, r: 0xb5242b }, gib.x, gib.y, u, fade);
    } else if (gib.kind === 'eye') {
      const grid = [
        '.kkkk..',
        'kwwwwk.',
        'kwrkrkr',
        'kwwwwk.',
        '.kkkk..'
      ];
      drawMiniGridAlpha(g, grid, { k: 0x14080a, w: 0xe8dfd1, r: 0xc92a30 }, gib.x, gib.y, u, fade);
    } else if (gib.kind === 'hand') {
      const grid = [
        'k.k.k.k.',
        'm.m.m.m.',
        'kmmmmmmk',
        '.kmhhmk.',
        '..krrk..',
        '..rrrr..'
      ];
      drawMiniGridAlpha(g, grid, { k: 0x14080a, m: 0x855a50, h: 0xa87c6e, r: 0x9c1e24 }, gib.x, gib.y, u, fade);
    } else if (gib.kind === 'rib') {
      const grid = [
        '..kkkkk.',
        '.kbbbbbk',
        'kbbk..rk',
        'kbr....',
        '.kk....'
      ];
      drawMiniGridAlpha(g, grid, { k: 0x160a0b, b: 0xcab89d, r: 0x991e24 }, gib.x, gib.y, u, fade);
    } else {
      const grid = [
        '.kkkkk.',
        'krrfhrk',
        'kdrfrrk',
        '.kkkkk.'
      ];
      drawMiniGridAlpha(g, grid, { k: 0x160709, r: 0x8f1a22, f: 0xb83539, h: 0xf0bfb5, d: 0x4f0c12 }, gib.x, gib.y, u, fade);
    }
  }
}

function drawMiniGridAlpha(
  g: Phaser.GameObjects.Graphics,
  grid: string[],
  palette: Record<string, number>,
  cx: number,
  cy: number,
  u: number,
  alpha: number
) {
  const rows = grid.length;
  const cols = grid[0].length;
  const left = cx - (cols * u) / 2;
  const top = cy - (rows * u) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const col = palette[grid[r][c]];
      if (!col) continue;
      rect(g, left + c * u, top + r * u, u, u, col, alpha);
    }
  }
}

// ---------------------------------------------------------------------------
// 7. HAND-CRAFTED PIXEL-ART FLESH PARKOUR OBSTACLES (100% cohesive with game)
// ---------------------------------------------------------------------------
// Uses the exact weathered body-horror palette of the Homunculus (zero vector ellipses!)
const FLESH_CAR_GRID = [
  '........kkkk..........',
  '......kkddmkk...kk....',
  '.....kddmmhhdkkkbmk...',
  '....kdmhmmmmddkbmmdk..',
  '...kdmhmdgddmmdmmddk..',
  '..kddmddgggdmddffddkk.',
  '.kssdmmdggmmfffrrfddk.',
  '.kssddmmmmmffbrrrbfdk.',
  'kdmhmddmmddffbrrrbfddk',
  'kdmhmmmddddffbrmrbfddk',
  'ksmhhmddffddffrrrfmddk',
  'kssmmddfrrfddfbbffmddk',
  'kssdmmdfrrrfffrrfmmddk',
  'kssddmmffrrrffrrfmmddk',
  'kssddmmddffrrffddmmddk',
  'kssddmmhhddffddhhmmddk',
  'kssddmmhhmmddmmhhmmddk',
  'kssddddmmmmddmmmmddddk',
  'krrrrdddddddddddddrrrk',
  '.kkkkrrrrrrrrrrrrkkkk.'
];

const FLESH_DUCK_GRID = [
  '..kkkkk........kkkkk..',
  '.kddmmmk..kk..kmmmddk.',
  'kddmmhhdkkddkkdhhmmddk',
  'ksmmhhmmddffddmmhhmmsk',
  'kssddmmffbrrbffmmddssk',
  'kssddmffrrrrrrffmddssk',
  'kssdmkrrk.krk.krrkmssk',
  'kssdk.rk...r...kr.kssk',
  'kssdk.............kssk',
  'kssdk.............kssk',
  'kssdk.............kssk',
  'kssdk.............kssk',
  'kssdk.............kssk',
  'kssdk.............kssk',
  'krrdk.............kdrr',
  '.kkkk.............kkkk'
];

const FLESH_JUMP_GRID = [
  '....k.....k.....k.....',
  '...kbk...kbk...kbk....',
  '..kdbdkkkdbdkkkdbdk...',
  '.kdmffmddmffmddmffmdk.',
  'kssffrrfffrrfffrrffssk',
  'kssddmmffrrrrffmmddssk',
  'krrrrdddddddddddddrrrk'
];

export function drawFleshParkourObstacle(
  g: Phaser.GameObjects.Graphics,
  pxCenter: number,
  pyGround: number,
  scale: number,
  shape: 'car' | 'duck' | 'jump',
  alpha: number,
  age: number,
  emerge = 1
) {
  if (emerge <= 0.02 || alpha <= 0.02) return;
  const grid = shape === 'car' ? FLESH_CAR_GRID : shape === 'duck' ? FLESH_DUCK_GRID : FLESH_JUMP_GRID;
  const rows = grid.length;
  const cols = grid[0].length;
  // Scale matches the original 19-col width (`scale * 12` * 19 ~= 228 -> 22 cols * `scale * 10.4`)
  const px = Math.max(1.4, scale * 10.4);
  const left = pxCenter - (cols * px) / 2;
  const riseOffset = (1 - emerge) * rows * px;
  const top = pyGround - rows * px + riseOffset;

  for (let r = 0; r < rows; r++) {
    const rowY = top + r * px;
    if (rowY >= pyGround) continue;
    const line = grid[r];
    // Subtle peristaltic pixel-art breathing wave across rows (living meat feel, zero vector shapes)
    const waveX = Math.sin(age * 4.4 + r * 0.42) * px * 0.16;
    const waveY = Math.cos(age * 3.8 + r * 0.35) * px * 0.08;
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      let color = BODY_PALETTE[ch];
      if (!color) continue;
      // Subtle pulsing vein highlight on raw red pixels (`r`)
      if (ch === 'r' && Math.sin(age * 6.5 + r * 0.7 + c * 0.5) > 0.72) {
        color = 0xc93b3e;
      }
      rect(g, left + c * px + waveX, rowY + waveY, px, px, color, alpha);
    }
  }

  // Subtle wet blood drips falling from the meat (strictly pixel-art rects)
  if (emerge > 0.7) {
    for (let i = 0; i < 3; i++) {
      const cycle = (age * (0.9 + i * 0.25) + i * 0.37) % 1;
      const dc = shape === 'duck' ? (i === 0 ? 6 : i === 1 ? 11 : 15) : (5 + i * 6);
      const startR = shape === 'duck' ? 6 : shape === 'car' ? 12 : 4;
      const dy = top + (startR + cycle * (rows - startR)) * px;
      if (dy < pyGround) {
        rect(g, left + dc * px, dy, Math.max(2, px * 0.5), Math.max(2, px * 0.9), 0x8f1a20, alpha * (1 - cycle * 0.7));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 7B. ORGANIC VISCOUS ACID PROJECTILE & CORROSIVE MULTI-LOBE POOL
// ---------------------------------------------------------------------------
export function drawHomunculusAcid(
  g: Phaser.GameObjects.Graphics,
  ground: GroundPointFn,
  lanes: number[],
  mouthX: number,
  mouthY: number,
  state: string,
  spitPlayed: boolean,
  age: number,
  duration: number
) {
  for (const lane of lanes) {
    const pool = ground(lane, BOSS.acidDepth);
    if (state === 'warning' && spitPlayed) {
      const flight = Math.max(0, Math.min(1, 1 - (duration - age) / BOSS.acidFlight));
      const x = mouthX + (pool.x - mouthX) * flight;
      const y = mouthY + (pool.y - mouthY) * flight - Math.sin(flight * Math.PI) * VIEW.height * 0.17;
      const px = Math.max(2.5, (3 + flight * Math.min(12, pool.scale * 5.2)));

      // Trailing viscous bile droplets behind the lobbed glob
      for (let t = 1; t <= 4; t++) {
        const tf = Math.max(0, flight - t * 0.045);
        const tx = mouthX + (pool.x - mouthX) * tf + Math.sin(age * 20 + t) * px * 0.6;
        const ty = mouthY + (pool.y - mouthY) * tf - Math.sin(tf * Math.PI) * VIEW.height * 0.17;
        const dr = px * (1.2 - t * 0.22);
        rect(g, tx - dr, ty - dr, dr * 2, dr * 2, t % 2 ? 0x7ea83b : 0x4b6924, 0.78 - t * 0.14);
      }

      // Irregular wobbling acid glob (pixel-art organic shape, not a plain circle)
      const glob = [
        '..kk....',
        '.kggkk..',
        'kggbggk.',
        'kgyyyggk',
        'kggbggk.',
        '.kggggk.',
        '..kkkk..'
      ];
      const pal: Record<string, number> = { k: 0x1c290f, g: 0x6f9932, b: 0xa4cf4e, y: 0xdcf28d };
      const left = x - (glob[0].length * px) / 2;
      const top = y - (glob.length * px) / 2;
      for (let r = 0; r < glob.length; r++) {
        for (let c = 0; c < glob[r].length; c++) {
          const col = pal[glob[r][c]];
          if (!col) continue;
          const wob = Math.sin(age * 22 + r + c) * px * 0.15;
          rect(g, left + c * px + wob, top + r * px, px, px, col);
        }
      }
    } else if (state === 'impact') {
      const spread = 0.45 + ease(age, 0, 0.26) * 0.55;
      const fade = 1 - ease(age, 0.86, duration) * 0.72;
      const rx = pool.scale * WORLD.LANE_WIDTH * BOSS.acidRadius * spread;
      const ry = rx * 0.42;

      // Pixel-art irregular corrosive acid puddle (strictly rects, zero smooth ellipses)
      const puddleGrid = [
        '.....kkkkkk........',
        '...kkggggggkkk.....',
        '.kkggbbgggggggkk...',
        'kggbbbyybbggggggk..',
        'kggggbbybbgggggggk.',
        '.kkggggggggbgggkk..',
        '...kkkggggggkkk....',
        '......kkkkkk.......'
      ];
      const pal: Record<string, number> = { k: 0x16210c, g: 0x4b6826, b: 0x86b33d, y: 0xc2e66a };
      const pCols = puddleGrid[0].length;
      const pRows = puddleGrid.length;
      const cellW = (rx * 2.15) / pCols;
      const cellH = (ry * 2.2) / pRows;
      const pLeft = pool.x - (pCols * cellW) / 2;
      const pTop = pool.y - (pRows * cellH) / 2;
      for (let r = 0; r < pRows; r++) {
        for (let c = 0; c < pCols; c++) {
          const col = pal[puddleGrid[r][c]];
          if (!col) continue;
          rect(g, pLeft + c * cellW, pTop + r * cellH, cellW, cellH, col, fade * 0.94);
        }
      }

      // Popping acid bubbles & rising toxic fume wisps
      for (let i = 0; i < 12; i++) {
        const beat = (age * 1.85 + i * 0.27) % 1;
        const bx = pool.x + Math.cos(i * 2.3) * rx * 0.72;
        const by = pool.y + Math.sin(i * 2.3) * ry * 0.65;
        if (i < 7) {
          // Expanding & popping bubble on the surface
          const br = Math.max(2, pool.scale * (3.5 + beat * 7));
          if (beat < 0.82) {
            rect(g, bx - br * 0.5, by - br * 0.5, br, br * 0.85, 0xbce063, fade * (1 - beat * 0.5));
            rect(g, bx - br * 0.25, by - br * 0.35, br * 0.4, br * 0.3, 0xe8fa9d, fade * 0.9);
          }
        } else {
          // Rising acidic steam column
          const sy = by - beat * rx * 0.65;
          const sw = Math.max(3, pool.scale * (5 + beat * 6));
          rect(g, bx + Math.sin(age * 6 + i) * 6 - sw * 0.5, sy, sw, sw * 0.7, 0x9ec454, fade * (1 - beat) * 0.45);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 8. SUBTERRANEAN ERUPTION (low jump attack) & FIRST-PERSON GRAPPLE HANDS
// ---------------------------------------------------------------------------
export function drawGroundSweepTelegraph(
  g: Phaser.GameObjects.Graphics,
  ground: GroundPointFn,
  progress: number,
  age: number,
  mirror: number
) {
  const crack = ease(progress, 0.42, 0.98);
  if (crack <= 0.02) return;

  // Rumbling jagged fissure tearing across the road at foreground depth before arms erupt
  const z = 190;
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const lane = mirror * (1.5 - u * 3.0 * crack);
    const p = ground(lane, z + Math.sin(i * 2.1) * 14);
    const px = Math.max(2, p.scale * 9.5);
    const tremble = Math.sin(age * 45 + i * 1.7) * px * 0.35;
    // Jagged dark asphalt crack + crimson seeping glow
    rect(g, p.x - px * 1.4, p.y - px * 0.5 + tremble, px * 2.8, px * 1.2, 0x0b0405, 0.92);
    rect(g, p.x - px * 0.9, p.y - px * 0.25 + tremble, px * 1.8, px * 0.65, 0x9c1e24, 0.85);
    // Tiny bone/claw tips barely poking through the trembling crack right before eruption
    if (crack > 0.55 && i % 3 === 1) {
      const poke = ease(crack, 0.55, 1) * px * 2.1;
      rect(g, p.x - px * 0.35, p.y - poke, px * 0.7, poke, 0xcab89d, 0.95);
    }
  }
}

function drawEruptingFleshArm(
  g: Phaser.GameObjects.Graphics,
  bx: number,
  by: number,
  u: number,
  height: number,
  tilt: number,
  skeletal: boolean,
  age: number,
  seed: number
) {
  const segs = 7;
  const sway = Math.sin(age * 14 + seed * 2.3) * u * 1.2;
  const pts: { x: number; y: number; w: number }[] = [];
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const x = bx + (tilt * f + Math.sin(f * Math.PI) * sway) * u;
    const y = by - f * height;
    const w = u * (skeletal ? 1.55 - f * 0.35 : 2.35 - f * 0.55);
    pts.push({ x, y, w });
  }

  // Pass 1: dark pixel outline
  for (const p of pts) {
    rect(g, p.x - p.w - u * 0.4, p.y - p.w * 0.75, (p.w + u * 0.4) * 2, p.w * 1.5, 0x12090b);
  }
  // Pass 2: bruised flesh or exposed twin radius/ulna bones wrapped in shredded red muscle
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (skeletal) {
      rect(g, p.x - p.w * 0.85, p.y - p.w * 0.6, p.w * 1.7, p.w * 1.2, 0x6e1319);
      rect(g, p.x - p.w * 0.65, p.y - p.w * 0.55, p.w * 0.48, p.w * 1.1, 0xcab89d);
      rect(g, p.x + p.w * 0.18, p.y - p.w * 0.55, p.w * 0.48, p.w * 1.1, 0xdfd5c5);
    } else {
      rect(g, p.x - p.w, p.y - p.w * 0.65, p.w * 2, p.w * 1.3, 0x522d2c);
      rect(g, p.x - p.w * 0.65, p.y - p.w * 0.55, p.w * 1.0, p.w * 1.0, 0x734a43);
      if (i % 2 === 0) {
        rect(g, p.x + p.w * 0.15, p.y - p.w * 0.4, p.w * 0.45, p.w * 0.85, 0x9c1e24);
      }
    }
  }

  // Splayed clawing hand at the top reaching upward
  const top = pts[pts.length - 1];
  const palmW = top.w * 2.4;
  const palmH = top.w * 1.55;
  rect(g, top.x - palmW * 0.58, top.y - palmH * 0.85, palmW * 1.16, palmH * 1.1, 0x12090b);
  rect(g, top.x - palmW * 0.48, top.y - palmH * 0.72, palmW * 0.96, palmH * 0.88, skeletal ? 0x872328 : 0x734a43);
  if (!skeletal) {
    rect(g, top.x - palmW * 0.32, top.y - palmH * 0.62, palmW * 0.48, palmH * 0.48, 0x946b5f);
  }
  for (let f = 0; f < 5; f++) {
    const spread = (f - 2) * (palmW * 0.24);
    const flen = u * (2.1 + (2 - Math.abs(f - 2)) * 0.65 + Math.sin(age * 18 + seed + f) * 0.35);
    const fx = top.x + spread - u * 0.35;
    const fy = top.y - palmH * 0.75 - flen;
    rect(g, fx - u * 0.22, fy - u * 0.2, u * 0.75 + u * 0.44, flen + u * 0.35, 0x12090b);
    rect(g, fx, fy, u * 0.75, flen, skeletal ? 0xcab89d : 0x734a43);
    // Sharp bloody/bone claw tips
    rect(g, fx + u * 0.1, fy, u * 0.52, flen * 0.36, 0xdfd5c5);
    rect(g, fx + u * 0.18, fy + flen * 0.36, u * 0.36, flen * 0.38, 0xa81f26);
  }
}

function drawEruptingBoneSpike(
  g: Phaser.GameObjects.Graphics,
  bx: number,
  by: number,
  u: number,
  height: number,
  lean: number
) {
  // Jagged curved rib / broken femur bursting out of torn gore
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const f = i / steps;
    const x = bx + lean * f * f * u * 3.5;
    const y = by - f * height;
    const w = u * (1.8 - f * 1.25);
    const h = height / steps + u * 0.3;
    rect(g, x - w - u * 0.35, y - h, (w + u * 0.35) * 2, h + u * 0.2, 0x12090b);
    rect(g, x - w, y - h, w * 2, h, f < 0.28 ? 0x872328 : f > 0.72 ? 0xdfd5c5 : 0xcab89d);
    if (f > 0.25 && f < 0.65) {
      rect(g, x - w * 0.3, y - h * 0.7, w * 0.65, h * 0.55, 0xa31f26, 0.85);
    }
  }
}

export function drawGroundSweep(
  g: Phaser.GameObjects.Graphics,
  ground: GroundPointFn,
  age: number,
  mirror: number
) {
  const erupt = ease(age, 0.0, 0.16);
  const retract = ease(age, 0.56, 0.88);
  const lift = erupt * (1 - retract);
  const trenchFade = 1 - ease(age, 0.68, 0.92);
  if (trenchFade <= 0.02) return;

  const baseZ = 185;

  // 1. Ruptured pixel-art asphalt fissure tearing across all 3 lanes
  const riftSteps = 22;
  for (let i = 0; i <= riftSteps; i++) {
    const u = i / riftSteps;
    const lane = mirror * (1.55 - u * 3.1);
    const zJit = Math.sin(i * 1.9) * 14;
    const p = ground(lane, baseZ + zJit);
    const px = Math.max(2.2, p.scale * 10.5);
    const rw = px * 2.6;
    const rh = px * (1.6 + lift * 1.3);
    // Dark jagged chasm + crimson gore pool
    rect(g, p.x - rw * 0.6, p.y - rh * 0.5, rw * 1.2, rh, 0x0a0405, 0.96 * trenchFade);
    rect(g, p.x - rw * 0.45, p.y - rh * 0.28, rw * 0.9, rh * 0.62, 0x6b1117, 0.9 * trenchFade);
    if (i % 2 === 0) {
      rect(g, p.x - rw * 0.3, p.y - rh * 0.14, rw * 0.6, rh * 0.32, 0xa82228, 0.85 * trenchFade);
    }
  }

  // 2. Erupting wave of grasping arms, flayed skeletal forearms & jagged bone ribs bursting straight out of the road
  if (lift > 0.03) {
    const bursts: { lane: number; zOff: number; kind: 'arm' | 'skeletal' | 'bone'; h: number; tilt: number }[] = [
      { lane: -1.32, zOff: 22, kind: 'bone', h: 12.5, tilt: -1.1 },
      { lane: -1.02, zOff: 8, kind: 'arm', h: 19.5, tilt: -0.9 },
      { lane: -0.68, zOff: -10, kind: 'skeletal', h: 17.0, tilt: 0.6 },
      { lane: -0.34, zOff: 18, kind: 'bone', h: 14.5, tilt: -0.7 },
      { lane: 0.0, zOff: -4, kind: 'arm', h: 22.0, tilt: 0.3 },
      { lane: 0.36, zOff: 14, kind: 'skeletal', h: 18.0, tilt: -0.5 },
      { lane: 0.72, zOff: -12, kind: 'bone', h: 15.0, tilt: 0.9 },
      { lane: 1.04, zOff: 6, kind: 'arm', h: 20.0, tilt: 0.8 },
      { lane: 1.34, zOff: 20, kind: 'skeletal', h: 15.5, tilt: 1.1 }
    ];
    // Sort back-to-front by zOff so closer arms overlap farther ones
    bursts.sort((a, b) => b.zOff - a.zOff);
    for (let i = 0; i < bursts.length; i++) {
      const b = bursts[i];
      const p = ground(b.lane * mirror, baseZ + b.zOff);
      const u = Math.max(2.2, p.scale * 6.8);
      const stagger = ease(age, i * 0.012, 0.16 + i * 0.014) * (1 - retract);
      const h = u * b.h * stagger;
      if (h < u * 1.4) continue;
      if (b.kind === 'bone') {
        drawEruptingBoneSpike(g, p.x, p.y, u, h, b.tilt * mirror);
      } else {
        drawEruptingFleshArm(g, p.x, p.y, u, h, b.tilt * mirror, b.kind === 'skeletal', age, i);
      }
    }
  }

  // 3. Foreground upturned pixel-art asphalt chunks framing the broken trench + flying debris & blood spray
  for (let i = 0; i < 12; i++) {
    const lane = -1.42 + (i / 11) * 2.84;
    const p = ground(lane * mirror, baseZ - 14);
    const px = Math.max(2, p.scale * 9.5);
    const cw = px * (2.2 + (i % 3) * 0.65);
    const ch = px * (1.1 + (i % 2) * 0.55) * (0.4 + lift * 0.7);
    rect(g, p.x - cw * 0.5, p.y - ch * 0.6, cw, ch, 0x0e0c0b, 0.95 * trenchFade);
    rect(g, p.x - cw * 0.42, p.y - ch * 0.5, cw * 0.84, ch * 0.72, i % 2 ? 0x262320 : 0x1e1b18, 0.95 * trenchFade);
    rect(g, p.x - cw * 0.42, p.y - ch * 0.55, cw * 0.84, Math.max(2, px * 0.25), 0x4d453d, 0.85 * trenchFade);

    // Flying asphalt pebbles & blood splashes erupting upward on impact
    if (age < 0.55) {
      const arc = Math.sin(Math.PI * ease(age, (i % 4) * 0.03, 0.48 + (i % 3) * 0.04));
      if (arc > 0.05) {
        const dy = p.y - arc * px * (9 + (i % 4) * 3.5);
        const dx = p.x + Math.cos(i * 1.7) * px * 2.5 * arc;
        rect(g, dx, dy, px * 0.9, px * 0.8, i % 3 === 0 ? 0xb5292f : 0x3b352f, arc * 0.92);
      }
    }
  }
}

export function drawGrappleHands(
  g: Phaser.GameObjects.Graphics,
  age: number,
  duration: number,
  captive: boolean,
  hitFlash: number
) {
  const closing = captive ? ease(age, 0, 0.24) : ease(age, 0.30, duration) * 0.48;
  const px = VIEW.height * 0.043;

  for (const side of [-1, 1] as const) {
    const pts: { x: number; y: number; w: number; h: number }[] = [];
    for (let i = 0; i < 20; i++) {
      const u = i / 19;
      const x = VIEW.cx + side * VIEW.width * (0.58 - u * 0.39 * closing);
      const y = VIEW.height * (0.31 + u * u * 0.34) + Math.sin(age * 9.5 + u * 2.2) * px * 0.18;
      const size = px * (2.8 - u * 0.82);
      pts.push({ x, y, w: size, h: size * 1.5 });
    }
    // PASS 1: Unified dark silhouette (continuous giant arms, no stacked boxes)
    for (const p of pts) {
      rect(g, p.x - p.w * 0.58, p.y - 4, p.w * 1.16, p.h + 8, 0x13080a);
    }
    // PASS 2: Continuous bruised flesh + tendon highlight
    for (const p of pts) {
      rect(g, p.x - p.w * 0.5, p.y, p.w, p.h, 0x522a25);
      rect(g, p.x - p.w * 0.38, p.y + p.h * 0.08, p.w * 0.55, p.h * 0.42, 0x7d4c40);
    }
    // PASS 3: Continuous blood vein + gnarled bone fingernails at the tips
    for (let i = 1; i < pts.length; i++) {
      g.lineStyle(Math.max(3, px * 0.22), 0x8f1a21, 0.8)
        .lineBetween(pts[i - 1].x, pts[i - 1].y + pts[i - 1].h * 0.5, pts[i].x, pts[i].y + pts[i].h * 0.5);
    }
    for (let i = 16; i < pts.length; i++) {
      const p = pts[i];
      rect(g, p.x - p.w * 0.34, p.y + p.h * 0.82, p.w * 0.3, p.h * 0.28, 0xcab89d);
      rect(g, p.x + p.w * 0.04, p.y + p.h * 0.85, p.w * 0.26, p.h * 0.25, 0xb59f84);
    }
  }

  // Exposed bloodshot ocular cyst between the fused palms as the shootable weakpoint
  if (captive) {
    drawExposedOrgan(g, VIEW.cx, VIEW.height * 0.48, px * 0.58, 2, age, hitFlash, hitFlash > 0 ? 0.5 : 0);
  }
}
