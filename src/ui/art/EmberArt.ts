import type Phaser from 'phaser';

export interface EmberPose {
  /** 0..1 charging plasma in throat/mouth before spitting */
  charge?: number;
  /** 0..1 jaw flung wide open right after spitting the fireball */
  spit?: number;
}

export interface EmberAnchors {
  mouth: { x: number; y: number };
}

interface EmberPalette {
  ink: number;
  charDark: number;
  charMid: number;
  charLight: number;
  ash: number;
  bone: number;
  boneShade: number;
  lavaDeep: number;
  lavaMid: number;
  lavaHot: number;
  lavaCore: number;
}

const NORMAL_PALETTE: EmberPalette = {
  ink: 0x110a0c,
  charDark: 0x241a1c,
  charMid: 0x3f3030,
  charLight: 0x5d4b47,
  ash: 0x7e726b,
  bone: 0xcabca6,
  boneShade: 0x8e7e6e,
  lavaDeep: 0x99291b,
  lavaMid: 0xd65626,
  lavaHot: 0xf4a144,
  lavaCore: 0xffe8a8
};

const HIT_PALETTE: EmberPalette = {
  ink: 0x3b1218,
  charDark: 0x6e2426,
  charMid: 0xa63c32,
  charLight: 0xd96b4e,
  ash: 0xf0a480,
  bone: 0xffe4c7,
  boneShade: 0xd99275,
  lavaDeep: 0xd94329,
  lavaMid: 0xff7c3b,
  lavaHot: 0xffc76e,
  lavaCore: 0xfff7d6
};

/**
 * Hand-crafted asymmetrical body-horror pixel art for "Cenizo" (34x38):
 * - Top: Half-bisected human skull (left: scorched pale bone, hollow socket & teeth;
 *   right: shattered open crater of boiling magma & live flickering flames)
 * - Left arm: withered skeletal arm clutched up toward its burning face/chest in agony
 * - Torso: crooked, hollowed ribcage furnace dripping molten slag, tattered burnt rags
 * - Right arm: melted obsidian-and-lava stump weeping fire onto the asphalt
 * - Base: asymmetrical gnarled skeletal stance dissolving into ash & magma puddle
 *
 * Palette keys:
 *  k=ink, d=charDark, c=charMid, l=charLight, a=ash,
 *  B=bone, b=boneShade, r=lavaDeep, o=lavaMid, f=lavaHot, y=lavaCore
 */
const EMBER_BODY_GRID: string[] = [
  '.............kkkk.................',
  '...........kkBBBBkk...............',
  '..........kBbbbbBBrok.............',
  '.........kBbkkkbBBoofk............',
  '........kBbkfkBbbrofyfk...........',
  '........kBbkkkbBBooffrk...........',
  '........kBBbBbbBbroork............',
  '.........kbBkkbBbrrrk.............',
  '.........kBkBkBkrook..............',
  '..........kkkkkkrrk...............',
  '........kkddcckrrrk...............',
  '......kkdclccdkrorkk..............',
  '.....kdcllcddkrorrdkk.............',
  '....kdcBkcdkkrrroordck............',
  '....kdBBkcdkrrofyfoordk...........',
  '...kdBBkcdkrrofyfyyordck..........',
  '...kdbkkcdkrBooffyfordck..........',
  '...kdcckcdkrrBboffordcck..........',
  '....kdccldkrroBborrdcdrk..........',
  '....kddccdkrrBboorrdcdork.........',
  '.....kkdcdkrrorrrddckdork.........',
  '.......kkdkdkrrrdcck.kdork........',
  '........kdddkkrddck..kdofk........',
  '........kdcddkkddk....kork........',
  '.......kdclccdddk.....kork........',
  '.......kdccdccddk.....kfk.........',
  '......kdcck.kddck......k..........',
  '......kdck..kdcck.................',
  '.....kdcck..kddck.................',
  '.....kddk....kdck.................',
  '....kdcck....kddk.................',
  '....kddk.....kdcck................',
  '...kdcck.....kddck................',
  '...kdck.......kddk................',
  '..kdcck.......kdck................',
  '..kddk........kddk................',
  '.kddrk........kddrk...............',
  '.kkkk..........kkkk...............'
];

/**
 * High-detail asymmetrical half-skull lava-horror renderer for "Cenizo" (ember).
 * Uses continuous floating-point edge-snapped pixels (x1-x0, y1-y0) so perspective
 * scaling is silky-smooth with zero "small-big" popping.
 */
export function drawEmber(
  g: Phaser.GameObjects.Graphics,
  x: number,
  bottom: number,
  px: number,
  age: number,
  alpha = 1,
  attack = 0,
  hit = false,
  pose: EmberPose = {}
): EmberAnchors {
  const pal = hit ? HIT_PALETTE : NORMAL_PALETTE;
  const p = Math.max(0.5, px * 0.44);

  const charge = Math.max(0, Math.min(1, pose.charge ?? 0));
  const spit = Math.max(0, Math.min(1, pose.spit ?? 0));
  const heat = Math.max(charge, spit, attack * 0.6);

  const pulse = 0.5 + 0.5 * Math.sin(age * 7.8);
  const bob = Math.sin(age * 3.4) * 0.65 * p;
  const twitch = ((age * 2.3) % 1) > 0.89 ? Math.sin(age * 72) * 0.85 * p : 0;

  const cols = EMBER_BODY_GRID[0].length;
  const rows = EMBER_BODY_GRID.length;
  // Slightly shift center so the hunched torso aligns with lane center
  const ox = x - cols * 0.44 * p + twitch * 0.35;
  const oy = bottom - rows * p + bob;

  const rect = (rx: number, ry: number, rw: number, rh: number, color: number, a = alpha) => {
    if (rw <= 0 || rh <= 0) return;
    const x0 = Math.round(rx);
    const y0 = Math.round(ry);
    const x1 = Math.round(rx + rw);
    const y1 = Math.round(ry + rh);
    g.fillStyle(color, a).fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  };

  // --- 1. SMOLDERING MAGMA & ASH CRATER ON THE ASPHALT ---
  rect(x - 13 * p, bottom - 1.6 * p, 26 * p, 2.8 * p, pal.ink, alpha * 0.78);
  rect(x - 9 * p, bottom - 1.0 * p, 18 * p, 1.8 * p, pal.lavaDeep, alpha * (0.5 + pulse * 0.25 + heat * 0.2));
  rect(x - 4.5 * p, bottom - 0.6 * p, 10 * p, 1.0 * p, pal.lavaMid, alpha * (0.4 + heat * 0.35));

  // --- 2. LIVE FLAMES ERUPTING FROM THE SHATTERED RIGHT HALF OF THE SKULL ---
  // Drawn right behind/merging into the skull crater so it feels like a burning half-skull
  const flameBaseX = ox + 17.5 * p;
  const flameBaseY = oy + 4.5 * p;
  for (let i = 0; i < 7; i++) {
    const sway = Math.sin(age * (9 + i * 1.3) + i * 1.7) * (1.2 + i * 0.25) * p;
    const hScale = (1 + 0.35 * Math.sin(age * 13 + i * 2.1) + heat * 0.55);
    const fh = (4.5 + (i % 3) * 2.6) * p * hScale;
    const fw = (2.6 - i * 0.2) * p;
    const fx = flameBaseX + (i - 2.6) * 1.25 * p + sway;
    const fy = flameBaseY - fh;
    // Outer dark-red flame tongue
    rect(fx - fw * 0.65, fy, fw * 1.3, fh + 2 * p, pal.lavaDeep, alpha * 0.9);
    // Mid orange flame
    rect(fx - fw * 0.42, fy + fh * 0.25, fw * 0.85, fh * 0.78, pal.lavaMid, alpha * 0.95);
    // Bright yellow core
    rect(fx - fw * 0.22, fy + fh * 0.52, fw * 0.45, fh * 0.48, i % 2 === 0 ? pal.lavaCore : pal.lavaHot, alpha);
  }

  // --- 3. HAND-CRAFTED ASYMMETRICAL PIXEL-ART BODY ---
  const map: Record<string, number> = {
    k: pal.ink,
    d: pal.charDark,
    c: pal.charMid,
    l: pal.charLight,
    a: pal.ash,
    B: pal.bone,
    b: pal.boneShade,
    r: pal.lavaDeep,
    o: pal.lavaMid,
    f: pal.lavaHot,
    y: pal.lavaCore
  };

  for (let row = 0; row < rows; row++) {
    const line = EMBER_BODY_GRID[row];
    // Slight agonizing twitch on the skull rows (rows 0..10)
    const rowShift = row <= 10 ? twitch : 0;
    const y0 = Math.round(oy + row * p);
    const y1 = Math.round(oy + (row + 1) * p);
    const rh = Math.max(1, y1 - y0);
    for (let col = 0; col < cols; col++) {
      const ch = line[col];
      if (ch === '.') continue;
      let color = map[ch];
      // Animate boiling magma inside the furnace chest & skull crater
      if (ch === 'o' || ch === 'f' || ch === 'y') {
        const wave = Math.sin(age * 11 + row * 0.7 + col * 0.5);
        if (heat > 0.35 && ch === 'o' && wave > 0.2) color = pal.lavaHot;
        else if (ch === 'f' && wave > 0.45) color = pal.lavaCore;
      }
      const x0 = Math.round(ox + col * p + rowShift);
      const x1 = Math.round(ox + (col + 1) * p + rowShift);
      g.fillStyle(color, alpha).fillRect(x0, y0, Math.max(1, x1 - x0), rh);
    }
  }

  // --- 4. FRACTURED UNHINGING LOWER JAW & PLASMA CHARGE/SPIT FROM THE MOUTH ---
  const mouthCenterX = ox + 13.0 * p + twitch;
  const mouthTopY = oy + 8.8 * p;
  const jawDrop = (0.4 + charge * 2.6 + spit * 4.4 + pulse * 0.25) * p;

  if (charge > 0.05 || spit > 0.05) {
    // Glowing molten chasm opening as the jaw unhinges to spit the homing fireball
    rect(mouthCenterX - 3.2 * p, mouthTopY - 0.2 * p, 6.4 * p, jawDrop + 1.8 * p, pal.ink);
    rect(mouthCenterX - 2.4 * p, mouthTopY, 4.8 * p, jawDrop + 0.6 * p, pal.lavaDeep);
    rect(mouthCenterX - 1.7 * p, mouthTopY + 0.2 * p, 3.4 * p, Math.max(p, jawDrop), pal.lavaMid);
    const orbR = (1.3 + charge * 2.0 + spit * 2.8) * p;
    rect(mouthCenterX - orbR, mouthTopY + jawDrop * 0.5 - orbR * 0.75, orbR * 2, orbR * 1.5, pal.lavaHot, alpha * 0.95);
    rect(mouthCenterX - orbR * 0.55, mouthTopY + jawDrop * 0.5 - orbR * 0.45, orbR * 1.1, orbR * 0.9, pal.lavaCore, alpha);
    // Fractured hanging lower jawbone
    rect(mouthCenterX - 2.6 * p, mouthTopY + jawDrop + 0.6 * p, 4.4 * p, 1.3 * p, pal.boneShade);
    rect(mouthCenterX - 2.0 * p, mouthTopY + jawDrop + 0.5 * p, 2.2 * p, 0.9 * p, pal.bone);
  }

  // --- 5. DRIPPING LAVA FROM MELTED RIGHT ARM & HOLLOW RIBCAGE + RISING ASH ---
  const armDrip = (age * 1.7) % 1;
  const armTipX = ox + 24.5 * p;
  const armTipY = oy + 26 * p;
  rect(armTipX, armTipY + armDrip * (bottom - armTipY), 1.1 * p, 1.8 * p, pal.lavaHot, alpha * (1 - armDrip * 0.6));

  const chestDrip = (age * 1.35 + 0.45) % 1;
  const chestTipX = ox + 15.5 * p;
  const chestTipY = oy + 21 * p;
  rect(chestTipX, chestTipY + chestDrip * (bottom - chestTipY), 1.0 * p, 1.5 * p, pal.lavaMid, alpha * (1 - chestDrip * 0.7));

  for (let s = 0; s < 6; s++) {
    const cycle = (age * (0.85 + s * 0.16) + s * 0.19) % 1;
    const sx = flameBaseX + Math.sin(age * 3.2 + s * 2.3) * 5.2 * p + (s - 2.5) * 1.9 * p;
    const sy = oy + 2 * p - cycle * 14 * p;
    const isSpark = s % 2 === 0;
    rect(
      sx, sy,
      (isSpark ? 1.0 : 2.1) * p, (isSpark ? 1.0 : 1.5) * p,
      isSpark ? pal.lavaHot : pal.ash,
      alpha * (1 - cycle) * (isSpark ? 0.92 : 0.44)
    );
  }

  return {
    mouth: {
      x: Math.round(mouthCenterX),
      y: Math.round(mouthTopY + jawDrop * 0.5)
    }
  };
}

/**
 * Death animation when Cenizo is killed by gunfire:
 * its furnace core sputters out and the charred body crumbles into drifting grey ash & dying embers.
 */
export function drawEmberAshDeath(
  g: Phaser.GameObjects.Graphics,
  x: number,
  bottom: number,
  px: number,
  progress: number
) {
  const t = Math.max(0, Math.min(1, progress));
  const p = Math.max(0.7, px * 0.44);
  const cx = x;
  const cy = bottom - 16 * p;
  const fade = t < 0.68 ? 1 : Math.max(0, 1 - (t - 0.68) / 0.32);

  // Growing ash mound on the asphalt with a few dying embers
  const mound = Math.min(1, t * 1.8);
  const mw = (10 + mound * 26) * p;
  const mh = (2 + mound * 4.5) * p;
  g.fillStyle(0x282324, fade * 0.9).fillRect(
    Math.round(cx - mw * 0.5), Math.round(bottom - mh * 0.65), Math.round(mw), Math.round(mh)
  );
  g.fillStyle(0x5b5350, fade * 0.82).fillRect(
    Math.round(cx - mw * 0.36), Math.round(bottom - mh * 0.55), Math.round(mw * 0.72), Math.round(mh * 0.7)
  );

  // Rising dark smoke plume
  for (let s = 0; s < 8; s++) {
    const rise = t * (10 + s * 3.2) * p;
    const drift = Math.sin(t * 7 + s * 1.9) * 6 * p + (s - 3.5) * 2.6 * p;
    const sw = (3.5 + t * 4.5 + (s % 3)) * p;
    g.fillStyle(s % 2 === 0 ? 0x3a3434 : 0x5c5452, fade * (0.48 - t * 0.28))
      .fillRect(Math.round(cx + drift - sw * 0.5), Math.round(cy - rise), Math.round(sw), Math.round(sw * 0.8));
  }

  // 28 crumbling charcoal/ash flakes falling & drifting in the wind + dying sparks
  const ASH_COLORS = [0x6e6662, 0x4c4443, 0x2c2425, 0x8a807a, 0xd45828, 0xf29f46];
  for (let i = 0; i < 28; i++) {
    const seed = (i * 1.6180339) % 1;
    const startX = cx + (seed - 0.5) * 16 * p;
    const startY = bottom - (4 + ((i * 7) % 26)) * p;
    const isEmber = i % 6 === 0 && t < 0.75;
    const wind = (seed - 0.35) * 22 * p * t + Math.sin(t * 9 + i) * 3.5 * p;
    const fall = isEmber
      ? -12 * p * t + 20 * p * t * t // sparks float slightly up before falling
      : (18 + (i % 5) * 6) * p * t * t;
    const py = Math.min(bottom + ((i % 3) - 1) * p, startY + fall);
    const pxPos = startX + wind;
    const size = Math.max(2, Math.round((isEmber ? 1.5 : 1.4 + (i % 3) * 0.75) * p));
    const color = isEmber ? (i % 12 === 0 ? 0xf29f46 : 0xd45828) : ASH_COLORS[i % 4];
    g.fillStyle(color, fade * (isEmber ? 1 : 0.9))
      .fillRect(Math.round(pxPos - size * 0.5), Math.round(py - size * 0.5), size, size);
  }
}

/**
 * Fiery detonation when the player collides directly with Cenizo:
 * it ignites in blinding flames and explodes into fireballs and magma shards.
 */
export function drawEmberExplosion(
  g: Phaser.GameObjects.Graphics,
  x: number,
  bottom: number,
  px: number,
  progress: number
) {
  const t = Math.max(0, Math.min(1, progress));
  const p = Math.max(0.8, px * 0.44);
  const cx = x;
  const cy = bottom - 16 * p;
  const fade = Math.max(0, 1 - t);

  // Expanding fireball shockwave rings
  const rOuter = (10 + t * 38) * p;
  const rMid = (7 + t * 28) * p;
  const rCore = (4 + t * 16) * p;
  g.fillStyle(0x992b1d, fade * 0.85).fillRect(
    Math.round(cx - rOuter), Math.round(cy - rOuter * 0.9), Math.round(rOuter * 2), Math.round(rOuter * 1.8)
  );
  g.fillStyle(0xd45828, fade * 0.92).fillRect(
    Math.round(cx - rMid), Math.round(cy - rMid * 0.9), Math.round(rMid * 2), Math.round(rMid * 1.8)
  );
  if (t < 0.55) {
    const coreFade = 1 - t / 0.55;
    g.fillStyle(0xf29f46, coreFade).fillRect(
      Math.round(cx - rCore), Math.round(cy - rCore * 0.9), Math.round(rCore * 2), Math.round(rCore * 1.8)
    );
    g.fillStyle(0xffe4a3, coreFade).fillRect(
      Math.round(cx - rCore * 0.55), Math.round(cy - rCore * 0.55), Math.round(rCore * 1.1), Math.round(rCore * 1.1)
    );
  }

  // 22 blazing fire & magma chunks blasting outward
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2 + 0.17;
    const speed = (20 + (i % 4) * 9) * p;
    const pxPos = cx + Math.cos(ang) * speed * t;
    const py = Math.min(bottom + p, cy + Math.sin(ang) * speed * t + 32 * p * t * t);
    const size = Math.max(2, Math.round((3.2 - t * 1.8 + (i % 2)) * p));
    const col = i % 3 === 0 ? 0xffe4a3 : i % 3 === 1 ? 0xf29f46 : 0xd45828;
    g.fillStyle(col, fade).fillRect(Math.round(pxPos - size * 0.5), Math.round(py - size * 0.5), size, size);
  }
}
