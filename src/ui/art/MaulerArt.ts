import type Phaser from 'phaser';

export interface MaulerPose {
  /** 0 = hanging/idle, >0..1 = left arm extended punching toward player */
  leftPunch?: number;
  /** 0 = hanging/idle, >0..1 = right arm extended punching toward player */
  rightPunch?: number;
  /** -1 = left arm winding up, 1 = right arm winding up, 0 = none */
  windupSide?: number;
  /** 0..1 progress of wind-up before throwing the punch */
  windup?: number;
}

export interface MaulerShoulders {
  left: { x: number; y: number };
  right: { x: number; y: number };
}

interface MaulerPalette {
  ink: number;
  skinDark: number;
  skinMid: number;
  skinLight: number;
  bruise: number;
  flesh: number;
  blood: number;
  bloodFresh: number;
  bone: number;
  wrap: number;
  wrapDark: number;
}

const NORMAL_PALETTE: MaulerPalette = {
  ink: 0x110c0f,
  skinDark: 0x453133,
  skinMid: 0x6f534f,
  skinLight: 0x997b70,
  bruise: 0x35232d,
  flesh: 0x5c2026,
  blood: 0x8a2029,
  bloodFresh: 0xb83037,
  bone: 0xc4b29a,
  wrap: 0x665a4d,
  wrapDark: 0x3e352e
};

const HIT_PALETTE: MaulerPalette = {
  ink: 0x3a141c,
  skinDark: 0x932d33,
  skinMid: 0xc9524c,
  skinLight: 0xf28b74,
  bruise: 0x6f1f2b,
  flesh: 0xb53238,
  blood: 0xd94848,
  bloodFresh: 0xff8975,
  bone: 0xffd2b8,
  wrap: 0xb05a52,
  wrapDark: 0x733030
};

/**
 * High-detail body-horror renderer for "El Arrastrado" (mauler).
 * Inspired by Silent Hill (Closer / Twin Victim) & Fear & Hunger:
 * - Emaciated, hunched humanoid with exposed bruised ribcage & bleeding chest gash
 * - Faceless tilted pale head with sunken bleeding eye-slits & dark weeping mouth-seam
 * - Unnaturally elongated, blood-drenched arms hanging past the knees with dirty hand wraps
 *   and massive calcified bone-knuckle fists dripping blood onto the asphalt
 * - Dynamic torso lean/twist and shoulder articulation so punching arms emerge directly
 *   from its actual shoulders (never spawning floating extra arms)
 */
export function drawMauler(
  g: Phaser.GameObjects.Graphics,
  x: number,
  bottom: number,
  px: number,
  age: number,
  alpha = 1,
  attack = 0,
  hit = false,
  pose: MaulerPose = {}
): MaulerShoulders {
  const pal = hit ? HIT_PALETTE : NORMAL_PALETTE;
  // Continuous sub-pixel scale (no integer rounding) so perspective zoom & lifts stay silky-smooth
  const p = Math.max(0.5, px * 0.44);
  const cx = x;
  const by = bottom;

  const leftPunch = Math.max(0, Math.min(1, pose.leftPunch ?? 0));
  const rightPunch = Math.max(0, Math.min(1, pose.rightPunch ?? 0));
  const windupSide = pose.windupSide ?? 0;
  const windup = Math.max(0, Math.min(1, pose.windup ?? 0));

  // Unnerving heavy breathing + occasional erratic horror head twitch
  const breath = Math.sin(age * 3.1) * 0.7;
  const lunge = Math.max(leftPunch, rightPunch);
  const torsoTwist = (rightPunch - leftPunch) * 2.2 - windupSide * windup * 1.8;
  const crouch = lunge * 2.4 + attack * 1.2 + breath * 0.5;
  const twitchCycle = (age * 1.7) % 1;
  const headTwitch = twitchCycle > 0.88 ? Math.sin(age * 78) * 1.3 : 0;

  const rect = (rx: number, ry: number, rw: number, rh: number, color: number, a = alpha) => {
    if (rw <= 0 || rh <= 0) return;
    const x0 = Math.round(rx);
    const y0 = Math.round(ry);
    const x1 = Math.round(rx + rw);
    const y1 = Math.round(ry + rh);
    g.fillStyle(color, a).fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  };

  // Helper to draw a pixelated tapered limb segment with dark outline
  const drawLimb = (
    x0: number, y0: number, x1: number, y1: number,
    r0: number, r1: number,
    opts?: { wrapStart?: number; wrapEnd?: number; bloodFrom?: number }
  ) => {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(2, Math.ceil(dist / Math.max(1, p * 0.85)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sx = x0 + (x1 - x0) * t;
      const sy = y0 + (y1 - y0) * t;
      const r = (r0 + (r1 - r0) * t) * p;
      const bw = Math.max(p, Math.round(r * 2));
      // Outline
      rect(sx - bw * 0.5 - p, sy - bw * 0.5 - p, bw + p * 2, bw + p * 2, pal.ink);
    }
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sx = x0 + (x1 - x0) * t;
      const sy = y0 + (y1 - y0) * t;
      const r = (r0 + (r1 - r0) * t) * p;
      const bw = Math.max(p, Math.round(r * 2));
      const inWrap = opts?.wrapStart !== undefined && t >= opts.wrapStart && t <= (opts.wrapEnd ?? 1);
      const inBlood = opts?.bloodFrom !== undefined && t >= opts.bloodFrom;
      let fill = pal.skinMid;
      if (inBlood) fill = (i % 3 === 0) ? pal.bloodFresh : pal.blood;
      else if (inWrap) fill = (i % 2 === 0) ? pal.wrap : pal.wrapDark;
      else if (i % 4 === 0) fill = pal.skinDark;
      rect(sx - bw * 0.5, sy - bw * 0.5, bw, bw, fill);
      // Thin sickly highlight on upper-left edge
      if (!inBlood && !inWrap && bw >= p * 2) {
        rect(sx - bw * 0.5, sy - bw * 0.5, p, Math.max(p, bw - p), pal.skinLight);
      }
      // Blood streak trickling along wrapped forearm
      if (inWrap && i % 3 === 1) {
        rect(sx - p * 0.5, sy, p, p, pal.blood);
      }
    }
  };

  // --- 1. BLOOD PUDDLE UNDER FEET ---
  rect(cx - 14 * p, by - 1.5 * p, 28 * p, 2.5 * p, pal.flesh, alpha * 0.55);
  rect(cx - 9 * p, by - p, 18 * p, 1.8 * p, pal.blood, alpha * 0.45);

  // --- 2. EMACIATED LEGS (slightly bowed, unstable horror stance) ---
  const hipY = by - (15 - crouch * 0.35) * p;
  const hipX = cx + torsoTwist * 0.5 * p;
  const leftKneeX = cx - 5.2 * p;
  const leftKneeY = by - 7.5 * p;
  const rightKneeX = cx + 5.6 * p;
  const rightKneeY = by - 7.8 * p;
  const leftFootX = cx - 4.4 * p;
  const rightFootX = cx + 4.8 * p;

  drawLimb(hipX - 2.6 * p, hipY, leftKneeX, leftKneeY, 1.5, 1.2);
  drawLimb(leftKneeX, leftKneeY, leftFootX, by - p, 1.2, 1.0, { bloodFrom: 0.72 });
  drawLimb(hipX + 2.6 * p, hipY, rightKneeX, rightKneeY, 1.5, 1.2);
  drawLimb(rightKneeX, rightKneeY, rightFootX, by - p, 1.2, 1.0, { bloodFrom: 0.68 });

  // Bony bare feet planted in the puddle
  rect(leftFootX - 2.5 * p, by - 2 * p, 5 * p, 2 * p, pal.ink);
  rect(leftFootX - 1.5 * p, by - 1.5 * p, 3 * p, 1.2 * p, pal.skinDark);
  rect(rightFootX - 2.5 * p, by - 2 * p, 5 * p, 2 * p, pal.ink);
  rect(rightFootX - 1.5 * p, by - 1.5 * p, 3 * p, 1.2 * p, pal.skinDark);

  // --- 3. HUNCHED TORSO & EXPOSED BRUISED RIBCAGE ---
  const torsoTopY = by - (31.5 - crouch) * p;
  const torsoX = cx + torsoTwist * p;

  // Pelvis / tattered dark waistcloth rags
  rect(hipX - 5 * p, hipY - 2 * p, 10 * p, 4.5 * p, pal.ink);
  rect(hipX - 4 * p, hipY - 1.2 * p, 8 * p, 3 * p, pal.bruise);
  rect(hipX - 3 * p, hipY + p, 2 * p, 2.2 * p, pal.wrapDark);
  rect(hipX + p, hipY + p, 2 * p, 2.6 * p, pal.wrapDark);

  // Narrow gaunt waist widening into asymmetrical hunched shoulders
  const torsoRows: [number, number, number][] = [
    // [dy from torsoTopY, halfWidth, xOffset]
    [0, 7.5, -0.4],
    [1.5, 8.2, -0.3],
    [3.0, 7.8, -0.2],
    [4.5, 6.8, -0.1],
    [6.0, 6.2, 0],
    [7.5, 5.5, 0],
    [9.0, 4.8, 0],
    [10.5, 4.3, 0],
    [12.0, 4.0, 0],
    [13.5, 4.2, 0]
  ];
  for (const [dy, hw, xo] of torsoRows) {
    const ry = torsoTopY + dy * p;
    const rx = torsoX + xo * p;
    rect(rx - (hw + 1) * p, ry, (hw * 2 + 2) * p, 2.2 * p, pal.ink);
  }
  for (const [dy, hw, xo] of torsoRows) {
    const ry = torsoTopY + dy * p;
    const rx = torsoX + xo * p;
    const isLower = dy >= 9;
    rect(rx - hw * p, ry, hw * 2 * p, 1.8 * p, isLower ? pal.skinDark : pal.skinMid);
    // Pale sickly highlight along left collarbone/pectoral
    if (dy <= 5) {
      rect(rx - hw * p, ry, Math.max(p, hw * 0.45 * p), 1.4 * p, pal.skinLight);
    }
    // Deep bruise shadow on right flank
    rect(rx + hw * 0.45 * p, ry, Math.max(p, hw * 0.55 * p), 1.6 * p, pal.bruise);
  }

  // Clavicles & sunken ribcage ridges (body-horror emaciation)
  rect(torsoX - 6 * p, torsoTopY + 1.5 * p, 4.5 * p, p, pal.bone, alpha * 0.85);
  rect(torsoX + 1.5 * p, torsoTopY + 1.2 * p, 4.8 * p, p, pal.bone, alpha * 0.8);
  for (let r = 0; r < 3; r++) {
    const ry = torsoTopY + (4.5 + r * 2.1) * p;
    rect(torsoX - 4.8 * p, ry, 3.4 * p, p, pal.bruise);
    rect(torsoX - 4.5 * p, ry - 0.6 * p, 3 * p, 0.8 * p, pal.skinLight, alpha * 0.75);
    rect(torsoX + 1.4 * p, ry, 3.4 * p, p, pal.bruise);
    rect(torsoX + 1.6 * p, ry - 0.6 * p, 2.8 * p, 0.8 * p, pal.skinLight, alpha * 0.65);
  }

  // Open bleeding sternum/chest wound dripping down abdomen
  rect(torsoX - 1.2 * p, torsoTopY + 3.2 * p, 2.6 * p, 5.2 * p, pal.flesh);
  rect(torsoX - 0.6 * p, torsoTopY + 4 * p, 1.4 * p, 4 * p, pal.blood);
  rect(torsoX - 0.4 * p, torsoTopY + 5 * p, 0.9 * p, 5.8 * p, pal.bloodFresh);
  // Animated blood drip falling from chest wound
  const chestDrip = ((age * 1.4) % 1);
  rect(torsoX - 0.3 * p, torsoTopY + (10 + chestDrip * 18) * p, p, 1.5 * p, pal.bloodFresh, alpha * (1 - chestDrip * 0.7));

  // --- 4. FACELESS TILTED HEAD (sunken weeping eye-slits, twitching neck) ---
  // Asymmetric hunched neck leaning forward & slightly to the right
  const neckX = torsoX + (0.8 + headTwitch * 0.35) * p;
  const neckY = torsoTopY - 2.2 * p;
  rect(neckX - 2.6 * p, neckY, 5.2 * p, 3.5 * p, pal.ink);
  rect(neckX - 1.6 * p, neckY + 0.5 * p, 3.2 * p, 2.8 * p, pal.skinDark);
  // Taut neck tendons
  rect(neckX - p, neckY + 0.6 * p, 0.8 * p, 2.4 * p, pal.skinLight);
  rect(neckX + 0.6 * p, neckY + 0.6 * p, 0.8 * p, 2.4 * p, pal.blood);

  const headX = neckX + (1.4 + headTwitch) * p;
  const headY = torsoTopY - (8.8 - lunge * 1.1) * p;
  // Elongated eerie pale cranium (slightly tilted)
  rect(headX - 4.2 * p, headY - 0.5 * p, 8.4 * p, 8.5 * p, pal.ink);
  rect(headX - 3.2 * p, headY + 0.4 * p, 6.4 * p, 6.8 * p, pal.skinMid);
  rect(headX - 2.8 * p, headY + 0.6 * p, 3.6 * p, 4.2 * p, pal.skinLight);
  // Gaunt shadowed jaw/cheek
  rect(headX + 0.8 * p, headY + 1.8 * p, 2.4 * p, 5.2 * p, pal.skinDark);

  // NO EYES: Two hollow, bruised/sutured sockets weeping dark blood streaks
  rect(headX - 2.4 * p, headY + 2.4 * p, 2.1 * p, 1.3 * p, pal.ink);
  rect(headX - 2.1 * p, headY + 2.7 * p, 1.5 * p, 0.7 * p, pal.flesh);
  rect(headX + 0.4 * p, headY + 2.7 * p, 2.0 * p, 1.2 * p, pal.ink);
  rect(headX + 0.7 * p, headY + 3.0 * p, 1.4 * p, 0.6 * p, pal.flesh);
  // Continuous dark blood tears running down the smooth faceless mask
  rect(headX - 1.7 * p, headY + 3.6 * p, 0.9 * p, 3.8 * p, pal.blood);
  rect(headX + 1.1 * p, headY + 3.8 * p, 0.9 * p, 3.5 * p, pal.blood);
  rect(headX - 1.5 * p, headY + 4.4 * p, 0.6 * p, 1.8 * p, pal.bloodFresh);

  // Gaping dark lipless mouth-slit / unhinged jaw weeping blood
  const jawOpen = lunge > 0.05 || windup > 0.35 ? 1.8 : 1.0;
  rect(headX - 2.0 * p, headY + 5.2 * p, 3.8 * p, jawOpen * p, pal.ink);
  rect(headX - 1.4 * p, headY + 5.3 * p, 2.6 * p, 0.7 * p, pal.bone, alpha * 0.8); // faint exposed teeth
  rect(headX - 0.8 * p, headY + (5.4 + jawOpen) * p, 1.2 * p, 2.2 * p, pal.bloodFresh);

  // --- 5. SHOULDER JOINTS (returned so punching arms attach seamlessly!) ---
  // Left shoulder slightly higher & hunched; shifts forward on punch or back on wind-up
  const leftShoulder = {
    x: Math.round(torsoX - (7.6 - leftPunch * 1.4 + (windupSide === -1 ? windup * 1.8 : 0)) * p),
    y: Math.round(torsoTopY + (2.0 + leftPunch * 1.2 - (windupSide === -1 ? windup * 2.2 : 0)) * p)
  };
  const rightShoulder = {
    x: Math.round(torsoX + (7.8 - rightPunch * 1.4 + (windupSide === 1 ? windup * 1.8 : 0)) * p),
    y: Math.round(torsoTopY + (2.8 + rightPunch * 1.2 - (windupSide === 1 ? windup * 2.2 : 0)) * p)
  };

  // Draw bulbous bruised deltoid caps over both shoulders
  for (const sh of [leftShoulder, rightShoulder]) {
    rect(sh.x - 2.6 * p, sh.y - 2.4 * p, 5.2 * p, 5.0 * p, pal.ink);
    rect(sh.x - 1.8 * p, sh.y - 1.6 * p, 3.6 * p, 3.4 * p, pal.skinMid);
    rect(sh.x - 1.5 * p, sh.y - 1.4 * p, 1.8 * p, 1.8 * p, pal.skinLight);
    rect(sh.x + 0.2 * p, sh.y + 0.2 * p, 1.4 * p, 1.4 * p, pal.flesh);
  }

  // --- 6. GROTESQUELY LONG HANGING ARMS (ONLY drawn when that arm is NOT currently punching!) ---
  const drawHangingArm = (side: -1 | 1, sh: { x: number; y: number }) => {
    const isWindup = windupSide === side && windup > 0;
    const sway = Math.sin(age * 2.6 + side * 1.4) * 1.4;
    const otherPunch = side === -1 ? rightPunch : leftPunch;

    // Elbow & wrist: abnormally long arms dangling almost to the ground,
    // or cocked violently back & up when winding up a punch!
    const elbowX = sh.x + side * (3.2 + sway * 0.4 + (isWindup ? windup * 4.5 : otherPunch * 2.2)) * p;
    const elbowY = sh.y + (11.5 - (isWindup ? windup * 9.5 : otherPunch * 3.0)) * p;

    const wristX = sh.x + side * (4.4 + sway + (isWindup ? windup * 7.2 : otherPunch * 3.4)) * p;
    const wristY = sh.y + (24.5 - (isWindup ? windup * 19.0 : otherPunch * 5.2)) * p;

    // Upper arm (gaunt, bruised)
    drawLimb(sh.x, sh.y, elbowX, elbowY, 1.55, 1.25);
    // Forearm (abnormally long, wrapped in filthy blood-soaked boxing bandages)
    drawLimb(elbowX, elbowY, wristX, wristY, 1.35, 1.95, { wrapStart: 0.25, wrapEnd: 0.85, bloodFrom: 0.82 });

    // Massive grotesque blood-drenched fist with exposed calcified bone knuckles
    const fw = 5.4 * p;
    const fh = 6.2 * p;
    const fx = wristX - fw * 0.5;
    const fy = wristY - 1.0 * p;

    rect(fx - p, fy - p, fw + 2 * p, fh + 2 * p, pal.ink);
    rect(fx, fy, fw, fh, pal.skinMid);
    // Bloody tattered wrap around wrist/palm
    rect(fx, fy, fw, 2.0 * p, pal.wrap);
    rect(fx + p, fy + 0.5 * p, fw - 2 * p, p, pal.blood);
    // Swollen blood-soaked fist meat
    rect(fx, fy + 2.0 * p, fw, fh - 2.0 * p, pal.blood);
    rect(fx + 0.6 * p, fy + 2.4 * p, fw - 1.2 * p, 2.2 * p, pal.bloodFresh);
    // 3 calcified protruding bone knuckles
    for (let k = 0; k < 3; k++) {
      const kx = fx + (0.6 + k * 1.6) * p;
      rect(kx, fy + 2.6 * p, 1.1 * p, 1.3 * p, pal.bone);
    }
    // Elongated curled bloody fingers hanging almost to the asphalt
    for (let f = 0; f < 3; f++) {
      const fingX = fx + (0.4 + f * 1.7) * p;
      const fingH = (2.6 + (f === 1 ? 1.0 : 0)) * p;
      rect(fingX, fy + fh, 1.2 * p, fingH, pal.ink);
      rect(fingX + 0.2 * p, fy + fh, 0.8 * p, fingH - 0.5 * p, pal.blood);
    }

    // Dripping blood falling from the massive hanging hand to the road
    if (!isWindup) {
      const drip = ((age * 1.8 + (side === -1 ? 0.2 : 0.7)) % 1);
      const dropY = fy + fh + 2 * p + drip * Math.max(2 * p, by - (fy + fh + 2 * p));
      if (dropY < by) {
        rect(wristX - 0.4 * p, dropY, p, 1.6 * p, pal.bloodFresh, alpha * (1 - drip * 0.6));
      }
    }
  };

  if (leftPunch <= 0.02) drawHangingArm(-1, leftShoulder);
  if (rightPunch <= 0.02) drawHangingArm(1, rightShoulder);

  return { left: leftShoulder, right: rightShoulder };
}

/**
 * High-detail elongated horror arm + massive calcified bloody fist shooting from
 * the Mauler's actual shoulder toward the player (or crashing across the lens on impact).
 */
export function drawMaulerFist(
  g: Phaser.GameObjects.Graphics,
  sx: number,
  sy: number,
  x: number,
  y: number,
  px: number,
  side: number,
  alpha = 1,
  hit = false
) {
  const pal = hit ? HIT_PALETTE : NORMAL_PALETTE;
  const p = Math.max(0.5, px * 0.46);

  // --- 1. STRETCHED ELASTIC ARM CONNECTING SHOULDER (sx, sy) TO FIST (x, y) ---
  const length = Math.hypot(x - sx, y - sy);
  const steps = Math.min(48, Math.max(4, Math.ceil(length / Math.max(2, p * 1.4))));

  // First pass: dark outline along the entire stretched arm
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const arc = side * Math.sin(t * Math.PI) * Math.min(length * 0.14, p * 14);
    const droop = Math.sin(t * Math.PI) * p * 3.5;
    const ax = Math.round(sx + (x - sx) * t + arc);
    const ay = Math.round(sy + (y - sy) * t + droop);
    // Perspective taper: gaunt near shoulder, swelling massively toward the fist
    const halfW = Math.max(p * 1.2, p * (1.2 + t * t * 4.4));
    g.fillStyle(pal.ink, alpha).fillRect(ax - halfW - p, ay - halfW - p, (halfW + p) * 2, (halfW + p) * 2);
  }

  // Second pass: pale stretched flesh, torn sinew, filthy boxing bandages, and blood
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const arc = side * Math.sin(t * Math.PI) * Math.min(length * 0.14, p * 14);
    const droop = Math.sin(t * Math.PI) * p * 3.5;
    const ax = Math.round(sx + (x - sx) * t + arc);
    const ay = Math.round(sy + (y - sy) * t + droop);
    const halfW = Math.max(p, p * (1.1 + t * t * 4.2));

    const isWrapped = t > 0.42 && t < 0.88;
    const isBloody = t >= 0.82;
    let bodyColor = pal.skinMid;
    if (isBloody) bodyColor = i % 3 === 0 ? pal.bloodFresh : pal.blood;
    else if (isWrapped) bodyColor = i % 3 === 0 ? pal.wrapDark : pal.wrap;
    else if (i % 4 === 0) bodyColor = pal.skinDark;

    g.fillStyle(bodyColor, alpha).fillRect(ax - halfW, ay - halfW, halfW * 2, halfW * 2);
    // Taut pale tendon / top highlight
    if (!isBloody) {
      g.fillStyle(isWrapped ? pal.bone : pal.skinLight, alpha * 0.72)
        .fillRect(ax - halfW, ay - halfW, halfW * 2, Math.max(p, halfW * 0.35));
    }
    // Torn flesh/blood streak running along the stretched arm
    if (i % 2 === 0 && t > 0.25) {
      g.fillStyle(pal.blood, alpha * 0.9)
        .fillRect(ax - halfW * 0.25, ay + halfW * 0.2, Math.max(p, halfW * 0.6), Math.max(p, halfW * 0.45));
    }
  }

  // --- 2. HIGH-DETAIL MASSIVE BLOODY FIST WITH CALCIFIED BONE KNUCKLES ---
  // 18x15 detailed pixel-art fist (no more giant 8x6 brown toaster!)
  const FIST_GRID = [
    '....dddddddddd....',
    '..ddllbbbbbbrrdd..',
    '.dlBBBlBBBlBBBbdd.',
    'ddBBBBbBBBBbBBBbdd',
    'dlBbbBbBbbBbBbbBbd',
    'dbbbbbdbbbbdbbbbdd',
    'dbbrrbdbbrrdbbrrdd',
    'drrFFrrbrrFFrrrddd',
    'drrFFrrrrrFFrrrbd.',
    'ddrrrrdbbrrrrdbbd.',
    '.dwwrrdbbrrrdbwwd.',
    '.dWWwwdwwrrddWwwd.',
    '..dWWwwwwwwwwWWd..',
    '...ddwwrrwwwwdd...',
    '.....dddddddd.....'
  ];
  const FIST_MAP: Record<string, number> = {
    d: pal.ink,
    l: pal.skinLight,
    b: pal.skinMid,
    r: pal.blood,
    F: pal.bloodFresh,
    B: pal.bone,
    w: pal.wrap,
    W: pal.wrapDark
  };

  const cols = FIST_GRID[0].length;
  const rows = FIST_GRID.length;
  const ox = x - (cols * 0.5) * p;
  const oy = y - (rows * 0.5) * p;

  for (let row = 0; row < rows; row++) {
    const line = FIST_GRID[row];
    const y0 = Math.round(oy + row * p);
    const y1 = Math.round(oy + (row + 1) * p);
    const rh = Math.max(1, y1 - y0);
    for (let col = 0; col < cols; col++) {
      // Mirror horizontally when punching from the opposite side for anatomical thumb/knuckle flow
      const srcCol = side < 0 ? col : cols - 1 - col;
      const ch = line[srcCol];
      if (ch === '.') continue;
      const x0 = Math.round(ox + col * p);
      const x1 = Math.round(ox + (col + 1) * p);
      g.fillStyle(FIST_MAP[ch], alpha).fillRect(x0, y0, Math.max(1, x1 - x0), rh);
    }
  }

  // Hanging blood droplets flying off the impact knuckles
  g.fillStyle(pal.bloodFresh, alpha * 0.85)
    .fillRect(ox + 3 * p, oy + rows * p, p, 2.2 * p)
    .fillRect(ox + (cols - 5) * p, oy + (rows - 1) * p, p, 2.8 * p)
    .fillRect(ox + Math.round(cols * 0.5) * p, oy + rows * p, p * 1.4, 1.8 * p);
}

/**
 * Visceral blood-and-gore explosion when El Arrastrado is killed by gunfire.
 * Progress runs 0..1 across MAULER_BURST_TIME.
 */
export function drawMaulerBloodBurst(
  g: Phaser.GameObjects.Graphics,
  x: number,
  bottom: number,
  px: number,
  progress: number
) {
  const t = Math.max(0, Math.min(1, progress));
  const p = Math.max(0.7, px * 0.44);
  const cx = x;
  const cy = bottom - 17 * p;
  const fade = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);

  // 1. Rapidly spreading blood pool on the asphalt
  const poolGrow = Math.min(1, t * 2.2);
  const poolW = (14 + poolGrow * 34) * p;
  const poolH = (2.4 + poolGrow * 4.2) * p;
  g.fillStyle(0x3a0e15, fade * 0.88).fillRect(
    Math.round(cx - poolW * 0.5), Math.round(bottom - poolH * 0.5),
    Math.round(poolW), Math.round(poolH)
  );
  g.fillStyle(0x7a1822, fade * 0.82).fillRect(
    Math.round(cx - poolW * 0.36), Math.round(bottom - poolH * 0.34),
    Math.round(poolW * 0.72), Math.round(poolH * 0.68)
  );

  // 2. Central crimson mist & rupture flash (early burst)
  if (t < 0.45) {
    const burst = t / 0.45;
    const mistAlpha = (1 - burst) * 0.75;
    const r1 = (7 + burst * 22) * p;
    const r2 = (4 + burst * 15) * p;
    g.fillStyle(0x6e141d, mistAlpha).fillRect(
      Math.round(cx - r1), Math.round(cy - r1 * 0.85), Math.round(r1 * 2), Math.round(r1 * 1.7)
    );
    g.fillStyle(0xb83037, mistAlpha * 0.9).fillRect(
      Math.round(cx - r2), Math.round(cy - r2 * 0.8), Math.round(r2 * 2), Math.round(r2 * 1.6)
    );
    // Radial blood jets streaking outward
    for (let j = 0; j < 8; j++) {
      const ang = j * (Math.PI / 4) + 0.25;
      const dist = (5 + burst * 24) * p;
      const jx = cx + Math.cos(ang) * dist;
      const jy = cy + Math.sin(ang) * dist * 0.85;
      const jw = Math.max(2, Math.round((3.4 - burst * 1.8) * p));
      g.fillStyle(j % 2 === 0 ? 0xb83037 : 0x7c1822, mistAlpha)
        .fillRect(Math.round(jx - jw * 0.5), Math.round(jy - jw * 0.5), jw, jw);
    }
  }

  // 3. 26 deterministic gore chunks, blood globs, and calcified bone shards arcing to the asphalt
  const GORE_COLORS = [0xb83037, 0x8a2029, 0x5c2026, 0x3f1018, 0xc4b29a, 0x6f534f];
  for (let i = 0; i < 26; i++) {
    const seed = (i * 1.6180339) % 1;
    const angle = -Math.PI * 0.08 - (i / 25) * Math.PI * 0.84 + (seed - 0.5) * 0.35;
    const speed = (14 + (i % 5) * 6.5 + seed * 8) * p;
    const vx = Math.cos(angle) * speed * (i % 2 === 0 ? 1.15 : -1.15);
    const vy = Math.sin(angle) * speed * 1.35 - (4 + (i % 4) * 3) * p;
    const gravity = 76 * p;

    const rawX = cx + vx * t;
    const rawY = cy + vy * t + 0.5 * gravity * t * t;
    const groundY = bottom + ((i % 3) - 1) * 1.4 * p;
    const landed = rawY >= groundY;
    const py = landed ? groundY : rawY;
    const pxPos = landed ? cx + vx * Math.min(t, 0.55) : rawX;

    const isBone = i % 7 === 0;
    const color = isBone ? 0xc4b29a : GORE_COLORS[i % (GORE_COLORS.length - 1)];
    const size = Math.max(2, Math.round((isBone ? 2.1 : 1.7 + (i % 3) * 0.9) * p));
    const sw = landed ? Math.round(size * 1.45) : size;
    const sh = landed ? Math.max(2, Math.round(size * 0.6)) : size;

    // Dark outline for crisp horror silhouette on large chunks
    if (size >= 3) {
      g.fillStyle(0x160a0e, fade * 0.85)
        .fillRect(Math.round(pxPos - sw * 0.5) - 1, Math.round(py - sh * 0.5) - 1, sw + 2, sh + 2);
    }
    g.fillStyle(color, fade).fillRect(Math.round(pxPos - sw * 0.5), Math.round(py - sh * 0.5), sw, sh);
  }
}
