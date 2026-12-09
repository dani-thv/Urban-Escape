import type Phaser from 'phaser';
import type { Pistol } from '@systems/combat/Pistol';

interface AlienDeathOptions {
  reason: AlienDeathReason;
  weapon: Pistol['id'];
  golden: boolean;
  screenShake: boolean;
}

import { drawAlien, drawAlienGrip, drawEmber, drawFire, drawMauler, drawMaulerFist, drawWing, drawWingTalons } from '@ui/art/AlienArt';

const SLAMS = [2070, 3030, 3820];
const COCOON_BITE = 2660;
const WING_POP = 2320;
const WING_DROP = 3450;
const COCOON_IMPACTS = [COCOON_BITE];
export const ALIEN_DEATHS = {
  mauler: { title: 'TE APLASTARON', end: 5070,
    cues: [[110, 'mauler'], [1450, 'punch'], [SLAMS[0], 'slam'], [2140, 'weaponDrop'],
      [SLAMS[1], 'slam'], [SLAMS[2], 'crack']] },
  cocoon: { title: 'EL CAPULLO SE ABRIÓ', end: 3760,
    cues: [[120, 'cocoon'], [850, 'strain'], [1620, 'strain'], [2110, 'release'], [COCOON_BITE, 'bite']] },
  ember: { title: 'LAS LLAMAS TE ALCANZARON', end: 3900,
    cues: [[50, 'ignite'], [580, 'scream'], [1770, 'scream'], [2450, 'ignite']] },
  wing: { title: 'SU MIRADA TE QUEBRÓ', end: 4350,
    cues: [[40, 'snatch'], [1150, 'wing-strain'], [WING_POP, 'crack'], [WING_POP + 50, 'bite'], [2580, 'fall'], [WING_DROP, 'drop']] }
} satisfies Record<string, { title: string; end: number; cues: [number, string][] }>;

const unit = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => { const t = unit(value); return t * t * (3 - 2 * t); };
const BUILDINGS = [0.18, 0.29, 0.24, 0.39, 0.22, 0.33, 0.27, 0.21, 0.34, 0.19];

type AlienDeathReason = keyof typeof ALIEN_DEATHS;

export class AlienDeath {
  declare id: AlienDeathReason;
  declare weapon: Pistol['id'];
  declare golden: boolean;
  declare screenShake: boolean;
  declare length: number;
  declare age: number;
  declare width: number;
  declare height: number;
  declare ink: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, { reason, weapon, golden, screenShake }: AlienDeathOptions) {
    this.id = reason;
    this.weapon = weapon;
    this.golden = golden;
    this.screenShake = screenShake;
    this.length = ALIEN_DEATHS[reason].end;
    this.age = 0;
    this.ink = scene.add.graphics().setDepth(50);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.draw();
  }

  update(delta: number) {
    if (!this.width || this.age >= this.length) return;
    this.age = Math.min(this.length, this.age + delta);
    this.draw();
  }

  street(horizon: number, altitude: number, rush: number, hot = false) {
    const { width: w, height: h, ink: g } = this;
    const mid = w * 0.5;
    g.fillStyle(hot ? 0x281816 : 0x14161b, 1).fillRect(0, 0, w, h);
    BUILDINGS.forEach((level, index) => {
      const gap = w / BUILDINGS.length;
      const size = h * level * (1 - altitude * 0.8);
      const x = Math.floor(index * gap);
      g.fillStyle(index % 2 ? 0x282520 : 0x1d1c1b, 1).fillRect(x, horizon - size, Math.ceil(gap), size + h * 0.22);
      for (let light = 0; light < 3; light++) {
        g.fillStyle(hot ? 0x89604e : 0x67563e, 0.5)
          .fillRect(x + gap * 0.28 * (light + 0.35), horizon - size * 0.44, Math.ceil(w / 210), Math.ceil(h / 115));
      }
    });
    g.fillStyle(hot ? 0x30231e : 0x292721, 1).fillTriangle(mid, horizon, -w * rush, h, w * (1 + rush), h);
    g.lineStyle(Math.max(2, Math.round(h / 185)), 0x6b5d4a, 0.72);
    g.lineBetween(mid, horizon, -w * rush, h);
    g.lineBetween(mid, horizon, w * (1 + rush), h);
    for (let i = 1; i < 11; i++) {
      const depth = (i / 11) ** 2;
      const y = horizon + (h - horizon) * depth;
      g.fillStyle(0x8a7761, 0.61).fillRect(mid - depth * w * 0.008, y, depth * w * 0.016, 2 + depth * h * 0.024);
    }
  }

  droppedWeapon(px: number) {
    const { width: w, height: h, ink: g, age } = this;
    const fall = unit((age - SLAMS[0]) / 510);
    const slide = ease((age - SLAMS[0] - 460) / 1050);
    if (fall === 0) return;
    const x = w * (0.48 + fall * 0.12 + slide * 0.18);
    const y = h * (0.62 + fall ** 2 * 0.19);
    const long = this.weapon === 'smg' ? 9 : this.weapon === 'shotgun' ? 11 : 7;
    const steel = this.weapon === 'smg' ? 0x49726b : this.golden && this.weapon === 'pistol' ? 0xa47a41 : 0x857a68;
    g.fillStyle(0x161417, 0.8).fillRect(x - px, y + 4 * px, (long + 3) * px, px);
    g.fillStyle(0x332c28, 1).fillRect(x, y, long * px, 2 * px);
    g.fillStyle(steel, 1).fillRect(x + 2 * px, y, (long - 2) * px, px);
    g.fillStyle(0x624535, 1).fillRect(x + px, y + 2 * px, 3 * px, 2 * px);
    if (this.weapon === 'smg') g.fillStyle(steel, 1).fillRect(x + 5 * px, y + 2 * px, 2 * px, 3 * px);
  }

  bloodOnLens(px: number, impacts = SLAMS, originY = 0.70, drops = 13) {
    const { width: w, height: h, ink: g, age } = this;
    impacts.forEach((at, strike) => {
      const t = age - at;
      if (t < 0) return;
      const spray = ease(t / 155);
      for (let i = 0; i < drops + strike * 11; i++) {
        const side = i % 2 ? -1 : 1;
        const ray = 0.12 + ((i * 17) % 33) / 100;
        const x = Math.round((w * (0.5 + ray * side * spray) + (strike - 1) * px * 3) / px) * px;
        const y = Math.round((h * (originY - (i % 10) * 0.055 * spray) +
          Math.min(h * 0.3, t * (0.055 + i % 4 * 0.04))) / px) * px;
        const size = px * (1 + i % 4);
        const alpha = Math.min(0.82, 0.46 + 0.10 * strike + i % 3 * 0.08);
        g.fillStyle(i % 3 === 0 ? 0x8a343b : 0x4f1d28, alpha).fillRect(x, y, size, size * (1 + 0.65 * spray));
        if (i % 4 === 0) g.fillStyle(0x3f1b22, alpha * 0.8)
          .fillRect(x + px, y + size, px, Math.min(t / 20, h * 0.14));
      }
    });
  }

  draw() {
    const { width: w, height: h, ink: g, age } = this;
    const px = Math.max(3, Math.round(Math.min(w, h) / 120));
    const time = age / 1000;
    g.clear().setPosition(0, 0);

    if (this.id === 'mauler') {
      const next = SLAMS.findIndex(t => t >= age);
      const start = next > 0 ? SLAMS[next - 1] : 0;
      const phase = next < 0 ? 1 : unit((age - start) / (SLAMS[next] - start));
      const lift = (phase < 0.67 ? ease(phase / 0.67) : 1 - ((phase - 0.67) / 0.33) ** 2.8) *
        (next === 0 ? 1 : next === 1 ? 0.69 : 0.49);
      const impact = unit(1 - Math.min(...SLAMS.map(t => Math.abs(age - t))) / 105);
      const dip = this.screenShake ? impact * 0.08 : 0;
      this.street(h * (0.29 + lift * 0.53 + dip), lift * 0.87, impact * 0.73);
      const shoulders = drawMauler(g, w * 0.5, h * (0.78 + lift * 0.15),
        px * (5.6 - lift * 2.4), time, 1, lift, false, { leftPunch: 1, rightPunch: 1 });
      this.droppedWeapon(Math.max(3, Math.round(px * (1.8 - lift * 0.6))));
      for (const side of [-1, 1] as const) {
        const sh = side < 0 ? shoulders.left : shoulders.right;
        drawMaulerFist(g, sh.x, sh.y,
          w * (0.5 + side * (0.28 - 0.10 * lift)), h * (0.68 - lift * 0.20), px * 3.4, side);
      }
      this.bloodOnLens(px);
    } else if (this.id === 'cocoon') {
      g.fillStyle(0x151214, 1).fillRect(0, 0, w, h);
      const open = ease((age - 1960) / 420);
      const reveal = ease((open - 0.19) / 0.71);
      const lunge = ease((age - (COCOON_BITE - 220)) / 220);
      const snap = ease((age - COCOON_BITE) / 110);
      if (reveal > 0) {
        drawAlien(g, 'cocoon', w * 0.5, h * (0.90 + lunge * 0.34),
          px * (3.6 + 4.4 * lunge), time, reveal, open);
      }
      if (lunge > 0) {
        // Vertical maw opening wide left-to-right and slamming shut horizontally to match Madre Crisálida's vertical slit!
        const halfGap = Math.round(w * (0.34 * lunge * (1 - snap * 0.96)));
        const leftWall = Math.round(w * 0.5 - halfGap);
        const rightWall = Math.round(w * 0.5 + halfGap);
        const gumW = Math.max(px * 4, Math.round(w * 0.08 * lunge));

        // Pitch-black abyssal throat inside the vertical maw
        g.fillStyle(0x120a0f, 0.96).fillRect(leftWall, 0, Math.max(0, rightWall - leftWall), h);
        // Fleshy outer cocoon walls & crimson gums closing in from left and right
        g.fillStyle(0x3a322c, 1).fillRect(0, 0, Math.max(0, leftWall - gumW), h);
        g.fillStyle(0x3a322c, 1).fillRect(rightWall + gumW, 0, Math.max(0, w - (rightWall + gumW)), h);
        g.fillStyle(0x782530, 1).fillRect(Math.max(0, leftWall - gumW), 0, gumW, h);
        g.fillStyle(0x782530, 1).fillRect(rightWall, 0, gumW, h);
        g.fillStyle(0xa63844, 0.9).fillRect(Math.max(0, leftWall - Math.round(gumW * 0.45)), 0, Math.round(gumW * 0.45), h);
        g.fillStyle(0xa63844, 0.9).fillRect(rightWall, 0, Math.round(gumW * 0.45), h);

        // Elastic slime strands stretching across the vertical slit before snap
        if (snap < 0.7 && halfGap > px * 2) {
          for (const fy of [0.24, 0.52, 0.78]) {
            g.fillStyle(0xb8bd90, (1 - snap) * 0.65)
              .fillRect(leftWall, Math.round(h * fy), halfGap * 2, Math.max(2, px));
          }
        }

        // Jagged inward-pointing teeth lining BOTH left and right vertical jaws
        for (let i = 0; i < 8; i++) {
          const ty = Math.round(h * (0.07 + i * 0.125));
          const toothLen = Math.round(px * (7 + (i % 3) * 2.5) * lunge);
          const toothH = Math.max(px * 2, Math.round(px * 3.2));
          // Left jaw tooth pointing right
          g.fillStyle(0x140d11, 1).fillRect(leftWall - px, ty - px, toothLen + px * 2, toothH + px * 2);
          g.fillStyle(0xc7ba9d, 0.96).fillRect(leftWall, ty, toothLen, toothH);
          g.fillStyle(0x8c7b63, 0.9).fillRect(leftWall, ty + Math.round(toothH * 0.55), toothLen, Math.round(toothH * 0.45));
          // Right jaw tooth pointing left (staggered)
          const rty = ty + Math.round(h * 0.055);
          g.fillStyle(0x140d11, 1).fillRect(rightWall - toothLen - px, rty - px, toothLen + px * 2, toothH + px * 2);
          g.fillStyle(0xc7ba9d, 0.96).fillRect(rightWall - toothLen, rty, toothLen, toothH);
          g.fillStyle(0x8c7b63, 0.9).fillRect(rightWall - toothLen, rty + Math.round(toothH * 0.55), toothLen, Math.round(toothH * 0.45));
        }
      }
      drawAlienGrip(g, 'cocoon', w, h, time, 1.34 - open * 1.19 + snap * 0.48);
      this.bloodOnLens(px, COCOON_IMPACTS, 0.59, 28);
    } else if (this.id === 'ember') {
      const spread = ease(age / 2100);
      const collapse = ease((age - 2340) / 510);
      this.street(h * (0.46 - spread * 0.13 - collapse * 0.21), 0, spread * 0.7, true);
      drawEmber(g, w * 0.53, h * (0.72 - collapse * 0.13), px * 4.2, time, 0.95, spread, false, { spit: spread });

      // Player hands in unified weaponPixel proportions (8->10px slanted forearms, 3-tone skin charring in flames)
      const baseSize = Math.max(4, Math.min(14, Math.round(Math.min(w, h) / 75)));
      const wp = Math.max(3, Math.round(baseSize * 0.62));
      const skinD = 0x1c1b18;
      const charred = spread > 0.72;
      const skinS = charred ? 0x2b1d1b : 0x4b3329;
      const skinA = charred ? 0x452d28 : 0x745646;
      const skinK = charred ? 0x614038 : 0x916e5b;
      const cuff = 0x262420;

      for (const side of [-1, 1] as const) {
        const shakeX = Math.sin(time * 22 + side * 1.9) * wp * (0.8 + spread * 1.1);
        const shakeY = Math.cos(time * 17 + side) * wp * 0.9;
        const wx = Math.round(w * (0.5 + side * (0.21 - spread * 0.06)) + shakeX);
        const wy = Math.round(h * (0.68 - spread * 0.15 + collapse * 0.28) + shakeY);
        const baseX = Math.round(w * (0.5 + side * 0.34));
        const armSpan = Math.max(wp * 4, h - wy + wp * 6);
        const steps = Math.max(1, Math.ceil(armSpan / wp));

        // Slanted forearm widening smoothly from 8*wp at wrist to 10*wp at bottom edge
        for (let i = 0; i <= steps; i++) {
          const frac = i / steps;
          const ry = wy + wp * 4 + i * wp;
          if (ry > h + wp) break;
          const aw = Math.round((8 + frac * 2) * wp);
          const rx = Math.round(wx + (baseX - wx) * frac - aw * 0.5);
          const isCuff = frac > 0.68;
          g.fillStyle(skinD, 1).fillRect(rx - wp, ry, aw + wp * 2, wp + 1);
          g.fillStyle(isCuff ? cuff : skinA, 1).fillRect(rx, ry, aw, wp + 1);
          g.fillStyle(isCuff ? 0x191714 : skinS, 1)
            .fillRect(side < 0 ? rx : rx + aw - wp * 2, ry, wp * 2, wp + 1);
          if (!isCuff) {
            g.fillStyle(skinK, 0.85)
              .fillRect(side < 0 ? rx + aw - wp * 3 : rx + wp, ry, wp * 2, wp + 1);
          }
        }

        // Open panicked palm + 5 spread fingers charring as flames engulf them
        const pw = 9 * wp;
        const ph = 7 * wp;
        const px0 = Math.round(wx - pw * 0.5);
        const py0 = Math.round(wy - wp * 2);
        g.fillStyle(skinD, 1).fillRect(px0 - wp, py0 - wp, pw + wp * 2, ph + wp * 2);
        g.fillStyle(skinA, 1).fillRect(px0, py0, pw, ph);
        g.fillStyle(skinK, 1).fillRect(px0 + wp, py0 + wp, pw - wp * 3, ph - wp * 3);
        g.fillStyle(skinS, 1).fillRect(px0, py0 + ph - wp * 2, pw, wp * 2);

        // 4 splayed fingers reaching upward + thumb on inner side
        const fingerHeights = [4, 5, 5, 4];
        for (let f = 0; f < 4; f++) {
          const fx = px0 + f * 2 * wp + wp * 0.5;
          const fh = fingerHeights[f] * wp;
          const curl = Math.round(Math.sin(time * 18 + f + side) * wp * 0.5);
          g.fillStyle(skinD, 1).fillRect(fx - wp * 0.5, py0 - fh - wp + curl, wp * 2, fh + wp * 2);
          g.fillStyle(f % 2 === 0 ? skinK : skinA, 1).fillRect(fx, py0 - fh + curl, wp, fh);
        }
        // Inner thumb
        const thumbX = side < 0 ? px0 + pw : px0 - wp * 3;
        g.fillStyle(skinD, 1).fillRect(thumbX - wp * 0.5, py0 + wp, wp * 3.5, wp * 3);
        g.fillStyle(skinK, 1).fillRect(thumbX, py0 + wp * 1.5, wp * 2.5, wp * 2);

        // Flames licking over the burning hands
        drawFire(g, wx, wy - wp * 4, Math.max(wp, Math.round(wp * (1.2 + spread * 1.8))), time + side, spread);
        drawFire(g, wx - side * wp * 3, wy + wp, Math.max(wp, Math.round(wp * (0.9 + spread * 1.2))), time + side * 2, spread * 0.85);
      }
      for (let i = 0; i < 32; i++) {
        const x = ((i * 0.381966) % 1) * w;
        const rise = ((time * (0.21 + i % 5 * 0.04) + i * 0.237) % 1) * spread;
        drawFire(g, Math.round(x), Math.round(h * (1 - rise * 0.77)), px * (2 + i % 3), time + i * 0.14,
          0.48 + spread * 0.36);
      }
    } else {
      // Phase 1: lifted high into the air (0..1150ms)
      const lift = ease(age / 1150);
      // Phase 2: central eye turns blood-red & strains brutally to pop the player's head (1150..2320ms)
      const strain = unit((age - 1150) / (WING_POP - 1150));
      const popped = age >= WING_POP;
      // Phase 3: head explodes (2320ms) -> plummet back down to the asphalt (2450..3450ms)
      const fall = unit((age - 2450) / (WING_DROP - 2450));
      const rush = fall ** 2.6;
      const groundHit = unit(1 - Math.abs(age - WING_DROP) / 160);

      // Growing cranial-pressure camera vibration during eye strain + violent jolt on head burst & ground slam
      const shakeAmt = this.screenShake
        ? (popped ? 0 : strain * strain * px * 2.4) + groundHit * px * 3.2
        : 0;
      const jx = shakeAmt > 0 ? Math.sin(age * 0.13) * shakeAmt : 0;
      const jy = shakeAmt > 0 ? Math.cos(age * 0.17) * shakeAmt : 0;
      g.setPosition(Math.round(jx), Math.round(jy));

      this.street(h * (0.44 + lift * 0.36 - rush * 0.68 + groundHit * 0.06), lift * (1 - fall), rush * 2 + strain * 0.5);

      // The seraph hovers imposingly in front of you, its central eye turning blood-red as it strains,
      // then recedes upward as your lifeless body plummets to the street
      const seraphY = h * (0.64 + lift * 0.06 - rush * 0.85);
      const seraphScale = px * (4.4 + lift * 1.1 + strain * 0.9 - rush * 2.4);
      if (fall < 0.72) {
        drawWing(g, w * 0.5, seraphY, seraphScale, time, 1 - fall * 1.1, 0.5 + strain * 0.5, false, {
          eyeStrain: popped ? 1 : strain,
          bleed: strain > 0.55 ? (strain - 0.55) * 1.8 : 0
        });
      }

      // Initial blinding capture flash as it lifts you
      if (age < 420) {
        g.fillStyle(0xfff7e6, (1 - age / 420) * 0.82).fillRect(0, 0, w, h);
      }

      // Psychic control eyes & crimson pressure closing in while it strains to burst your head
      if (!popped) {
        drawWingTalons(g, w, h, time, 0.45 + lift * 0.35);
        if (strain > 0.05) {
          const edge = Math.round(w * 0.14 * strain);
          g.fillStyle(0x7a0f1a, strain * 0.36)
            .fillRect(0, 0, w, edge)
            .fillRect(0, h - edge, w, edge)
            .fillRect(0, edge, edge, h - edge * 2)
            .fillRect(w - edge, edge, edge, h - edge * 2);
          // Pulsing red pressure flash right before the skull bursts
          g.fillStyle(0xb81e2b, strain * strain * (0.16 + 0.12 * Math.sin(time * 28))).fillRect(0, 0, w, h);
        }
      }

      // Head explosion flash + massive blood splatter coating the lens as you plummet to the ground
      if (popped) {
        const popFlash = unit(1 - (age - WING_POP) / 260);
        if (popFlash > 0) {
          g.fillStyle(0xc81c28, popFlash * 0.72).fillRect(0, 0, w, h);
          g.fillStyle(0xffe6d8, popFlash * popFlash * 0.55).fillRect(0, 0, w, h);
        }
        this.bloodOnLens(px, [WING_POP], 0.85, 36);
      }

      // Wind & blood streaks rushing upward during the fall to the asphalt
      for (let i = 0; i < 16; i++) {
        const x = w * ((i * 0.381966) % 1);
        const y = h * ((time * (0.65 + rush * 1.6) + i * 0.213) % 1);
        const col = popped && i % 3 === 0 ? 0x8a1e26 : 0xb0a696;
        g.fillStyle(col, (lift * 0.09 + rush * 0.32)).fillRect(x, y, px, px * (3 + rush * 14));
      }

      // Heavy blackout jolt when hitting the street
      if (age >= WING_DROP) {
        const splat = ease((age - WING_DROP) / 360);
        g.fillStyle(0x0d080a, splat * 0.62).fillRect(0, 0, w, h);
      }
    }
    const fade = ease((age - (this.length - 860)) / 640);
    g.fillStyle(0x100d0f, fade).fillRect(0, 0, w, h);
  }
}
