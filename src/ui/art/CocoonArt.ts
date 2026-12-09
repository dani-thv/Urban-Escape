import type Phaser from 'phaser';

export interface CocoonOpts {
  /** 0..1 hit-flinch / slime-and-ichor spray when shot */
  damage?: number;
  /** 0..1 emergence from asphalt */
  rise?: number;
}

interface CocoonPalette {
  ink: number;
  sacDark: number;
  sacMid: number;
  sacLight: number;
  flesh: number;
  maw: number;
  slime: number;
  slimeBright: number;
  tooth: number;
  eye: number;
  ichor: number;
}

const NORMAL_PALETTE: CocoonPalette = {
  ink: 0x130f13,
  sacDark: 0x322d29,
  sacMid: 0x574e44,
  sacLight: 0x827664,
  flesh: 0x6b2c34,
  maw: 0x9c3842,
  slime: 0x8a9165,
  slimeBright: 0xc2c799,
  tooth: 0xc7ba9d,
  eye: 0xc99c63,
  ichor: 0x7d2330
};

const HIT_PALETTE: CocoonPalette = {
  ink: 0x3b121b,
  sacDark: 0x782832,
  sacMid: 0xb04248,
  sacLight: 0xe3766c,
  flesh: 0xa82e3c,
  maw: 0xe65359,
  slime: 0xc9c275,
  slimeBright: 0xf7f2b0,
  tooth: 0xffe4c4,
  eye: 0xffc385,
  ichor: 0xd93848
};

/**
 * High-detail tentacled & slimy body-horror renderer for "Madre Crisálida" (cocoon).
 * Continuous floating-point sub-pixel scaling (zero small-big popping).
 */
export function drawCocoon(
  g: Phaser.GameObjects.Graphics,
  x: number,
  bottom: number,
  px: number,
  age: number,
  alpha = 1,
  attack = 0,
  hit = false,
  opts: CocoonOpts = {}
) {
  const pal = hit ? HIT_PALETTE : NORMAL_PALETTE;
  const p = Math.max(0.5, px * 0.44);
  const damage = Math.max(0, Math.min(1, opts.damage ?? 0));
  const rise = Math.max(0, Math.min(1, opts.rise ?? 1));

  // Organic breathing pulse + violent flinch spasm when shot
  const pulse = Math.sin(age * 4.4) * 0.8 + Math.sin(age * 11) * damage * 1.4;
  const cx = x + Math.sin(age * 38) * damage * 1.4 * p;
  const by = bottom;

  const rect = (rx: number, ry: number, rw: number, rh: number, color: number, a = alpha) => {
    if (rw <= 0 || rh <= 0) return;
    const x0 = Math.round(rx);
    const y0 = Math.round(ry);
    const x1 = Math.round(rx + rw);
    const y1 = Math.round(ry + rh);
    g.fillStyle(color, a).fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  };

  // --- 1. VISCOUS SLIME & BROKEN ASPHALT POOL AT BASE ---
  const poolW = (24 + pulse * 1.4) * p;
  rect(cx - poolW * 0.5, by - 2.0 * p, poolW, 3.2 * p, pal.ink, alpha * 0.8);
  rect(cx - poolW * 0.42, by - 1.3 * p, poolW * 0.84, 2.0 * p, pal.slime, alpha * 0.65);
  rect(cx - poolW * 0.24, by - 0.9 * p, poolW * 0.48, 1.1 * p, pal.slimeBright, alpha * 0.55);

  // Helper to draw a writhing, slimy tentacle with suckers & wet specular shine
  const drawTentacle = (
    baseX: number, baseY: number,
    side: -1 | 1,
    len: number,
    liftBias: number,
    phase: number,
    thickness: number
  ) => {
    const segs = 11;
    const pts: { x: number; y: number; r: number }[] = [];
    const speed = 4.2 + damage * 9.5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const whip = Math.sin(age * speed + phase + t * 3.6) * (2.6 + t * 3.8 + damage * 2.5) * p;
      const tx = baseX + side * (t * len * p) + whip * 0.45;
      const ty = baseY - t * liftBias * p + Math.cos(age * (speed * 0.8) + phase + t * 2.8) * (1.8 + t * 2.8) * p;
      const r = Math.max(0.65, thickness * (1 - t * 0.72));
      pts.push({ x: tx, y: ty, r });
    }
    // Pass 1: dark outline
    for (const pt of pts) {
      const bw = pt.r * 2 * p;
      rect(pt.x - bw * 0.5 - p, pt.y - bw * 0.5 - p, bw + p * 2, bw + p * 2, pal.ink);
    }
    // Pass 2: slimy body, wet specular, suckers & dripping slime
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const bw = pt.r * 2 * p;
      rect(pt.x - bw * 0.5, pt.y - bw * 0.5, bw, bw, i % 3 === 0 ? pal.sacDark : pal.sacMid);
      // Wet glossy slime highlight along top edge
      rect(pt.x - bw * 0.4, pt.y - bw * 0.45, Math.max(p, bw * 0.75), Math.max(p * 0.7, bw * 0.28),
        i % 2 === 0 ? pal.slimeBright : pal.sacLight, alpha * 0.85);
      // Fleshy pink/red suckers along underside
      if (i > 1 && i < pts.length - 1 && i % 2 === 0) {
        rect(pt.x - p * 0.6, pt.y + bw * 0.2, 1.3 * p, 1.2 * p, pal.maw);
      }
    }
    // Hanging slime strand dripping off the tip
    const tip = pts[pts.length - 1];
    const drip = (age * 1.4 + phase) % 1;
    rect(tip.x - 0.4 * p, tip.y + p, 0.8 * p, (2.2 + drip * 4.5) * p, pal.slimeBright, alpha * (0.75 - drip * 0.55));
  };

  // --- 2. SIX WRITHING TENTACLES ERUPTING FROM THE SIDES & BASE ---
  for (const side of [-1, 1] as const) {
    // Upper reaching tentacle
    drawTentacle(cx + side * 6.5 * p, by - 22 * p * rise, side, 13.5, 8.5, side < 0 ? 0.3 : 2.1, 1.85);
    // Mid grasping tentacle
    drawTentacle(cx + side * 7.8 * p, by - 14 * p * rise, side, 15.5, 2.5, side < 0 ? 1.5 : 3.7, 2.0);
    // Lower rooting tentacle gripping the asphalt
    drawTentacle(cx + side * 6.0 * p, by - 6.5 * p * rise, side, 12.0, -3.8, side < 0 ? 2.9 : 0.8, 1.75);
  }

  // --- 3. BULBOUS ORGANIC COCOON SAC (asymmetrical fleshy pod) ---
  const sacTopY = by - (32.5 - pulse * 0.7) * p;
  const sacRows: [number, number, number][] = [
    [0, 3.6, 0.3],
    [1.8, 5.8, 0.2],
    [3.6, 7.6, 0.0],
    [5.4, 8.8, -0.2],
    [7.2, 9.6, -0.2],
    [9.0, 10.2, 0.0],
    [11.0, 10.4, 0.1],
    [13.0, 10.0, 0.2],
    [15.0, 9.5, 0.1],
    [17.0, 9.0, 0.0],
    [19.0, 8.4, -0.1],
    [21.0, 8.0, 0.0],
    [23.0, 8.2, 0.0],
    [25.0, 8.8, 0.0],
    [27.0, 9.4, 0.0],
    [29.0, 10.0, 0.0]
  ];
  for (const [dy, hw, xo] of sacRows) {
    const wMod = hw + pulse * 0.35;
    rect(cx + xo * p - (wMod + 1.1) * p, sacTopY + dy * p, (wMod * 2 + 2.2) * p, 2.6 * p, pal.ink);
  }
  for (const [dy, hw, xo] of sacRows) {
    const wMod = hw + pulse * 0.35;
    const ry = sacTopY + dy * p;
    const rx = cx + xo * p;
    rect(rx - wMod * p, ry, wMod * 2 * p, 2.2 * p, dy > 22 ? pal.sacDark : pal.sacMid);
    // Wet slimy highlight curving along the left dome
    rect(rx - wMod * 0.82 * p, ry, Math.max(p, wMod * 0.42 * p), 1.8 * p, pal.sacLight);
    // Glossy mucous sheen
    if (dy >= 4 && dy <= 16) {
      rect(rx - wMod * 0.68 * p, ry + 0.3 * p, 1.3 * p, 1.2 * p, pal.slimeBright, alpha * 0.65);
    }
    // Shadowed fleshy ridges on right side
    rect(rx + wMod * 0.48 * p, ry, Math.max(p, wMod * 0.52 * p), 2.0 * p, pal.sacDark);
  }

  // --- 4. GAPING VERTICAL MAW WITH TEETH & STRETCHING SLIME STRANDS ---
  const mawOpen = 1.8 + attack * 2.6 + Math.sin(age * 5.2) * 0.6 + damage * 1.4;
  const mawTop = sacTopY + 9.5 * p;
  const mawH = 14.5 * p;
  rect(cx - (mawOpen + 1.3) * p, mawTop - p, (mawOpen * 2 + 2.6) * p, mawH + 2 * p, pal.ink);
  rect(cx - (mawOpen + 0.5) * p, mawTop, (mawOpen * 2 + 1.0) * p, mawH, pal.flesh);
  rect(cx - mawOpen * 0.72 * p, mawTop + 1.0 * p, mawOpen * 1.44 * p, mawH - 2 * p, pal.maw);
  rect(cx - mawOpen * 0.38 * p, mawTop + 2.2 * p, mawOpen * 0.76 * p, mawH - 4.4 * p, pal.ink);

  // Jagged inward-pointing teeth lining both sides of the vertical slit
  for (let t = 0; t < 5; t++) {
    const ty = mawTop + (1.4 + t * 2.6) * p;
    rect(cx - (mawOpen + 0.2) * p, ty, 1.6 * p, 1.1 * p, pal.tooth);
    rect(cx + (mawOpen - 1.4) * p, ty + 0.8 * p, 1.6 * p, 1.1 * p, pal.tooth);
  }

  // Elastic translucent slime threads stretching across the open maw
  rect(cx - mawOpen * 0.85 * p, mawTop + 4.2 * p, mawOpen * 1.7 * p, 0.8 * p, pal.slimeBright, alpha * 0.78);
  rect(cx - mawOpen * 0.75 * p, mawTop + 9.6 * p, mawOpen * 1.5 * p, 0.7 * p, pal.slime, alpha * 0.75);

  // --- 5. CLUSTER OF UNEVEN BULBOUS EYES ON THE CROWN ---
  const eyes: [number, number, number][] = [
    [-3.6, 5.2, 1.4],
    [2.8, 4.6, 1.6],
    [-0.6, 3.0, 1.1],
    [5.2, 7.6, 1.0]
  ];
  for (const [ex, ey, er] of eyes) {
    const px0 = cx + ex * p;
    const py0 = sacTopY + ey * p;
    rect(px0 - (er + 0.6) * p, py0 - (er + 0.6) * p, (er * 2 + 1.2) * p, (er * 2 + 1.2) * p, pal.ink);
    rect(px0 - er * p, py0 - er * p, er * 2 * p, er * 2 * p, pal.eye);
    rect(px0 - er * 0.45 * p, py0 - er * 0.45 * p, er * 0.9 * p, er * 0.9 * p, pal.ink);
  }

  // --- 6. VISCOUS SLIME & ICHOR SPRAY WHEN DAMAGED BY GUNFIRE ---
  if (damage > 0.08) {
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + age * 2;
      const dist = (4 + (1 - damage) * 14 + (i % 3) * 3) * p;
      const sx = cx + Math.cos(ang) * dist;
      const sy = sacTopY + 14 * p + Math.sin(ang) * dist * 0.8;
      const col = i % 2 === 0 ? pal.slimeBright : pal.ichor;
      rect(sx, sy, (1.4 + (i % 2) * 0.8) * p, (1.4 + (i % 2) * 0.8) * p, col, alpha * damage);
    }
  }
}

/**
 * Death animation when Madre Crisálida is killed:
 * the sac deflates and collapses into a spreading slime/ichor pool while its
 * 6 tentacles keep writhing and twitching as they droop and fall onto the asphalt.
 */
export function drawCocoonDeath(
  g: Phaser.GameObjects.Graphics,
  x: number,
  bottom: number,
  px: number,
  age: number,
  progress: number
) {
  const t = Math.max(0, Math.min(1, progress));
  const p = Math.max(0.7, px * 0.44);
  const cx = x;
  const by = bottom;
  const fade = t < 0.74 ? 1 : Math.max(0, 1 - (t - 0.74) / 0.26);

  const rect = (rx: number, ry: number, rw: number, rh: number, color: number, a = fade) => {
    if (rw <= 0 || rh <= 0) return;
    const x0 = Math.round(rx);
    const y0 = Math.round(ry);
    const x1 = Math.round(rx + rw);
    const y1 = Math.round(ry + rh);
    g.fillStyle(color, a).fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  };

  // Spreading slimy ichor puddle on the road
  const poolW = (20 + Math.min(1, t * 1.6) * 30) * p;
  const poolH = (3.0 + Math.min(1, t * 1.6) * 4.2) * p;
  rect(cx - poolW * 0.5, by - poolH * 0.5, poolW, poolH, 0x3b1820, fade * 0.85);
  rect(cx - poolW * 0.38, by - poolH * 0.36, poolW * 0.76, poolH * 0.72, 0x7d855c, fade * 0.78);

  // Deflating, collapsing central sac sinking into the slime pool
  const sacH = Math.max(3.5, 24 * (1 - Math.min(1, t * 1.25) * 0.82)) * p;
  const sacW = (18 + Math.min(1, t * 1.2) * 8) * p;
  rect(cx - sacW * 0.5 - p, by - sacH - p, sacW + p * 2, sacH + p * 2, 0x130f13, fade);
  rect(cx - sacW * 0.5, by - sacH, sacW, sacH, 0x4b433b, fade);
  rect(cx - sacW * 0.34, by - sacH * 0.8, sacW * 0.68, sacH * 0.55, 0x6b2c34, fade);
  rect(cx - sacW * 0.25, by - sacH * 0.9, sacW * 0.3, sacH * 0.25, 0xb8bd90, fade * 0.7);

  // 6 tentacles actively writhing and twitching as they droop and slump down to the asphalt!
  const fallEase = t * t * (3 - 2 * t);
  for (let k = 0; k < 6; k++) {
    const side = k % 2 === 0 ? -1 : 1;
    const tier = Math.floor(k / 2); // 0=upper, 1=mid, 2=lower
    const startLift = (20 - tier * 6) * p * (1 - fallEase * 0.88);
    const len = (14 + tier * 2.5 + fallEase * 4) * p;
    const segs = 10;
    // Wriggling slows slightly near the end but stays unmistakably alive as they fall
    const twitchAmp = (1 - t * 0.55) * (3.2 - tier * 0.4) * p;
    const baseX = cx + side * (5 + tier * 1.5) * p;
    const baseY = by - Math.max(2 * p, sacH * (0.75 - tier * 0.22));

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const sx = baseX + side * (u * len) + Math.sin(age * 13 + k * 2.1 + u * 4.5) * twitchAmp * 0.4;
      // Drooping arc that falls progressively onto the road
      const archY = baseY - startLift * Math.sin(u * Math.PI * 0.85) + fallEase * u * (startLift + 4 * p);
      const wiggleY = Math.cos(age * 16 + k * 1.7 + u * 5.0) * twitchAmp * (0.4 + u * 0.8);
      const sy = Math.min(by + (tier - 1) * 0.8 * p, archY + wiggleY);
      const bw = Math.max(1.4 * p, (3.6 - u * 2.4) * p);
      rect(sx - bw * 0.5 - p, sy - bw * 0.5 - p, bw + p * 2, bw + p * 2, 0x130f13, fade);
      rect(sx - bw * 0.5, sy - bw * 0.5, bw, bw, i % 3 === 0 ? 0x36302b : 0x5d5348, fade);
      rect(sx - bw * 0.4, sy - bw * 0.4, bw * 0.7, Math.max(p * 0.7, bw * 0.3), 0xb8bd90, fade * 0.8);
      if (i % 2 === 1 && i < segs) {
        rect(sx - p * 0.4, sy + bw * 0.2, p * 1.1, p, 0x9c3842, fade);
      }
    }
  }

  // Flying slime & ichor droplets bursting out as it collapses
  for (let i = 0; i < 14; i++) {
    const ang = -Math.PI * 0.1 - (i / 13) * Math.PI * 0.8;
    const spd = (12 + (i % 4) * 6) * p;
    const dx = cx + Math.cos(ang) * spd * t;
    const dy = Math.min(by + p, by - 14 * p + Math.sin(ang) * spd * t + 44 * p * t * t);
    const sz = Math.max(2, Math.round((1.6 + (i % 2) * 0.8) * p));
    rect(dx, dy, sz, sz, i % 2 === 0 ? 0xc2c799 : 0x7d2330, fade);
  }
}

/**
 * Slimy, sucker-lined tentacles wrapping the player's visor when Madre Crisálida grabs you.
 */
export function drawCocoonGrip(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  age: number,
  closure: number,
  alpha = 1,
  hit = false
) {
  const pal = hit ? HIT_PALETTE : NORMAL_PALETTE;
  const px = Math.max(3, Math.round(height / 105));
  for (const side of [-1, 1]) {
    for (let digit = 0; digit < 3; digit++) {
      const reach = Math.floor(width * (0.16 + closure * 0.34 - digit * 0.025) / px);
      for (let i = 0; i < reach; i++) {
        const t = i / reach;
        const x = side === -1 ? i * px : width - (i + 1) * px;
        const arc = Math.sin(t * 3.1 + age * 4.2 + digit * 1.4) * 0.075;
        const y = Math.round(height * (0.20 + digit * 0.25 + arc + t * (0.06 - digit * 0.035)) / px) * px;
        const bulk = Math.ceil((5.5 + closure * 4.2) * (1 - t * 0.74)) * px;
        // Outline + fleshy tentacle core
        g.fillStyle(pal.ink, alpha).fillRect(x, y, px, bulk + px * 2);
        g.fillStyle(i % 5 === 0 ? pal.sacDark : pal.sacMid, alpha).fillRect(x, y + px, px, bulk);
        // Glossy slime highlight on upper ridge
        g.fillStyle(i % 4 < 2 ? pal.slimeBright : pal.sacLight, alpha * 0.82).fillRect(x, y + px, px, Math.max(px, Math.round(bulk * 0.26)));
        // Fleshy crimson suckers along underside
        if (i % 6 === 2 && t > 0.15 && t < 0.88) {
          g.fillStyle(pal.maw, alpha * 0.92).fillRect(x, y + bulk, px * 2, px * 2);
        }
        // Hanging slime strands dripping down from the tentacles
        if (i % 13 === 5 && t > 0.25) {
          const dripLen = px * (2 + Math.floor((Math.sin(age * 4 + i) + 1) * 2.5));
          g.fillStyle(pal.slimeBright, alpha * 0.65).fillRect(x, y + bulk + px, px, dripLen);
        }
      }
    }
  }
}
