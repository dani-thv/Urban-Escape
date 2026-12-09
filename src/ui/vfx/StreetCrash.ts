import type Phaser from 'phaser';

interface CrashOptions { flashes: boolean; screenShake: boolean; lane: number }

export const CRASH_SCARE_MS = 5600;
export const CRASH_RESULTS_MS = 6620;
export const CRASH_LAMP_OUTAGES = [[3350, 3610], [3910, 4260], [4430, 5150]];
const unit = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => { const t = unit(value); return t * t * (3 - 2 * t); };
const BUILDINGS = [
  { h: 0.41, col: 0x24221d, trim: 0x3b362d, lit: [1, 4], sign: false },
  { h: 0.54, col: 0x1c2123, trim: 0x323a3d, lit: [2, 5], sign: true },
  { h: 0.35, col: 0x26211e, trim: 0x3d352e, lit: [0], sign: false },
  { h: 0.47, col: 0x1d1d19, trim: 0x333129, lit: [3], sign: false },
  { h: 0.29, col: 0x211f1b, trim: 0x38342c, lit: [], sign: false },
  { h: 0.58, col: 0x23201c, trim: 0x3b352d, lit: [1, 3, 5], sign: true },
  { h: 0.42, col: 0x1b2021, trim: 0x2f3738, lit: [2], sign: false },
  { h: 0.50, col: 0x25221d, trim: 0x3d382f, lit: [0, 4], sign: false }
];

export class StreetCrash {
  declare age: number;
  declare w: number;
  declare h: number;
  declare direction: number;
  declare flashes: boolean;
  declare screenShake: boolean;
  declare street: Phaser.GameObjects.Graphics;
  declare face: Phaser.GameObjects.Image;
  declare eyelids: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, { flashes, screenShake, lane }: CrashOptions) {
    this.age = 0;
    this.flashes = flashes;
    this.screenShake = screenShake;
    this.direction = lane > 0 ? -1 : 1;
    this.street = scene.add.graphics().setDepth(50);
    this.face = scene.add.image(0, 0, 'lnx_capture_face').setDepth(51).setVisible(false);
    this.eyelids = scene.add.graphics().setDepth(52);
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.draw();
  }

  update(delta: number) {
    if (this.age >= CRASH_RESULTS_MS) return;
    this.age = Math.min(CRASH_RESULTS_MS, this.age + delta);
    this.draw();
  }

  draw() {
    const { street, eyelids, face, w, h, age } = this;
    const impact = smooth(age / 420);
    const lookBack = smooth((age - 1120) / 1300);
    const shake = this.screenShake && age < 380 ? Math.sin(age * 0.09) * (1 - age / 380) * 0.08 : 0;
    const turn = this.screenShake ? this.direction * (impact * 0.46 - lookBack * 0.53) + shake : 0;
    const fade = 1 - smooth((age - CRASH_SCARE_MS - 220) / 510);
    const horizon = h * (0.48 - impact * 0.24 + lookBack * 0.10);
    const vanishingX = w * (0.5 + this.direction * (0.19 * impact - 0.19 * lookBack));
    const lampX = vanishingX + this.direction * w * (0.27 - 0.09 * lookBack);
    const lampY = horizon - h * 0.14;
    const baseY = horizon + h * 0.27;
    const lit = !this.flashes || !CRASH_LAMP_OUTAGES.some(([start, end]) => age >= start && age < end);
    const pixel = Math.max(2, Math.round(h / 150));

    street.clear().setPosition(w / 2, h / 2).setRotation(turn);
    const x = (value: number) => Math.round(value - w / 2);
    const y = (value: number) => Math.round(value - h / 2);
    const rect = (left: number, top: number, width: number, height: number, color: number, alpha = 1) =>
      street.fillStyle(color, alpha).fillRect(x(left), y(top), Math.ceil(width), Math.ceil(height));

    // 1. Gritty night sky gradient + weathered bone-tone moon
    rect(-w, -h, w * 3, h * 3, 0x101210);
    rect(-w, horizon - h * 0.55, w * 3, h * 0.55, 0x171916, 0.85);
    rect(-w, horizon - h * 0.22, w * 3, h * 0.24, 0x232520, 0.72); // horizon fog

    const moonX = vanishingX - this.direction * w * 0.22;
    const moonY = horizon - h * 0.34;
    rect(moonX - pixel * 7, moonY - pixel * 7, pixel * 14, pixel * 14, 0x3b3930, 0.22);
    rect(moonX - pixel * 5, moonY - pixel * 5, pixel * 10, pixel * 10, 0xa89f87, 0.85);
    rect(moonX - pixel * 3, moonY - pixel * 2, pixel * 3, pixel * 2, 0x7d7665, 0.7);
    rect(moonX + pixel, moonY + pixel, pixel * 2, pixel * 2, 0x7d7665, 0.65);

    // 2. Detailed weathered buildings with windows, ledges, watching eyes & faded neon
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      const left = vanishingX + (i - 4) * w * 0.21;
      const bw = w * 0.205;
      const top = horizon - b.h * h;
      const bh = horizon - top + h * 0.16;
      rect(left, top, bw, bh, b.col);
      // Roof cornice & side edge highlight
      rect(left, top, bw, pixel * 2, b.trim);
      rect(left + pixel, top + pixel * 2, pixel, bh, b.trim, 0.65);

      // Gritty window grid
      const cols = 3;
      const rows = Math.max(2, Math.floor((horizon - top) / (pixel * 18)));
      const winW = Math.max(pixel * 4, Math.floor((bw - pixel * 10) / cols) - pixel * 3);
      const winH = pixel * 8;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = left + pixel * 4 + c * (winW + pixel * 3);
          const wy = top + pixel * 6 + r * (winH + pixel * 6);
          if (wy + winH > horizon + pixel * 4) continue;
          const idx = r * cols + c;
          const isLit = b.lit.includes(idx);
          rect(wx - pixel, wy - pixel, winW + pixel * 2, winH + pixel * 2, 0x12110e);
          rect(wx, wy, winW, winH, isLit ? 0x7a6542 : 0x161714, isLit ? 0.65 : 0.95);
          // Window sill
          rect(wx - pixel, wy + winH + pixel, winW + pixel * 2, pixel, b.trim);
          // Watching glowing eyes in one dark window
          if (!isLit && i === 1 && r === 1 && c === 1) {
            rect(wx + pixel * 2, wy + pixel * 3, pixel, pixel, 0xd4a45e, 0.85);
            rect(wx + pixel * 4, wy + pixel * 3, pixel, pixel, 0xd4a45e, 0.85);
          }
        }
      }
      // Dim weathered street sign on select buildings
      if (b.sign) {
        const sy = top + pixel * 14;
        rect(left + pixel * 4, sy, pixel * 16, pixel * 6, 0x141210);
        rect(left + pixel * 5, sy + pixel, pixel * 14, pixel * 4, 0x2e251c);
        const flicker = Math.sin(age * 0.015 + i * 3) > -0.7 ? 0.7 : 0.2;
        rect(left + pixel * 7, sy + pixel * 2, pixel * 10, pixel * 2, 0xb88b4e, flicker);
      }
    }

    // Distant horizon fog veil blending buildings into the road
    rect(-w, horizon - pixel * 8, w * 3, pixel * 14, 0x22241f, 0.52);

    // 3. Asphalt road, sidewalks, curbs & 3-lane dashes (curbs aligned 1:1 with asphalt edge)
    const roadBottomY = h * 2;
    const sidewalkLeftX = -w * 1.15;
    const sidewalkRightX = w * 2.15;
    const roadLeftX = -w * 0.92;
    const roadRightX = w * 1.92;
    street.fillStyle(0x21201c, 1).fillTriangle(x(sidewalkLeftX), y(roadBottomY), x(vanishingX), y(horizon), x(sidewalkRightX), y(roadBottomY));
    street.fillStyle(0x131411, 1).fillTriangle(x(roadLeftX), y(roadBottomY), x(vanishingX), y(horizon), x(roadRightX), y(roadBottomY));
    street.lineStyle(pixel * 1.5, 0x696150, 0.78);
    street.lineBetween(x(vanishingX), y(horizon), x(roadLeftX), y(roadBottomY));
    street.lineBetween(x(vanishingX), y(horizon), x(roadRightX), y(roadBottomY));
    // Two dashed lane dividers matching the 3-lane street
    for (const laneFrac of [-0.33, 0.33]) {
      for (let i = 1; i <= 10; i++) {
        const depth = (i / 10) ** 2;
        const halfRoadAtDepth = ((roadRightX - vanishingX) * depth) * (h / (roadBottomY - horizon));
        const markX = vanishingX + laneFrac * halfRoadAtDepth * 2;
        const dashW = pixel * (0.7 + depth * 1.8);
        const dashH = pixel * (0.8 + depth * 4.2);
        rect(markX - dashW / 2, horizon + h * depth, dashW, dashH, 0x7a7360, 0.58);
      }
    }

    // 4. Scattered foreground wreckage (broken planks, tire chunks & metal shards from your crash)
    const debrisY = horizon + h * 0.34;
    for (let i = 0; i < 6; i++) {
      const dx = vanishingX + (i - 2.5) * w * 0.13;
      const dy = debrisY + (i % 3) * pixel * 9;
      const isWood = i % 2 === 0;
      rect(dx, dy, pixel * (isWood ? 10 : 7), pixel * (isWood ? 3 : 4), 0x12100e);
      rect(dx + pixel, dy + pixel, pixel * (isWood ? 8 : 5), pixel * (isWood ? 1.5 : 2), isWood ? 0x735238 : 0x3b3d38);
    }

    // 5. Flickering streetlamp pole (drawn before foreground LNX so pole doesn't slice LNX's face)
    rect(lampX - pixel, lampY, pixel * 3, baseY - lampY, 0x171511);
    rect(lampX, lampY, pixel * 2, baseY - lampY, 0x3b352a);
    rect(lampX - pixel * 6, lampY, pixel * 8, pixel * 2, 0x4d4030);

    // 6. LNX creeping closer after EACH streetlamp outage (feet grounded cleanly inside the light pool!)
    const stage = age >= 5150 ? 3 : age >= 4260 ? 2 : age >= 3610 ? 1 : 0;
    if (stage > 0 && age < CRASH_SCARE_MS && lit) {
      const sc = stage === 1 ? 0.55 : stage === 2 ? 0.95 : 1.45;
      const bulbX = lampX - pixel * 4;
      const lx = stage === 1
        ? vanishingX + (bulbX - vanishingX) * 0.42
        : stage === 2
          ? vanishingX + (bulbX - vanishingX) * 0.78
          : bulbX;
      const ly = stage === 1
        ? horizon + h * 0.14
        : stage === 2
          ? horizon + h * 0.21
          : baseY;
      const sp = Math.max(2, Math.round(pixel * sc));
      const tremor = stage === 3 ? Math.round(Math.sin(age * 0.08) * pixel) : 0;

      // Ground shadow under LNX
      rect(lx - sp * 6 + tremor, ly - sp, sp * 12, sp * 2, 0x050404, 0.85);
      // Tapered hunched torso & slender legs ending cleanly at ly
      rect(lx - sp * 3 + tremor, ly - sp * 10, sp * 2, sp * 10, 0x090808, 0.96);
      rect(lx + sp + tremor, ly - sp * 10, sp * 2, sp * 10, 0x090808, 0.96);
      rect(lx - sp * 4 + tremor, ly - sp * 18, sp * 8, sp * 10, 0x090808, 0.96);
      // Hunched head & shoulders
      rect(lx - sp * 5 + tremor, ly - sp * 19, sp * 10, sp * 5, 0x090808, 0.96);
      rect(lx - sp * 3 + tremor, ly - sp * 23, sp * 6, sp * 5, 0x090808, 0.96);
      // Long gaunt arms tapering to claws (staying above ground ly)
      rect(lx - sp * 7 + tremor, ly - sp * 17, sp * 2, sp * 12, 0x090808, 0.94);
      rect(lx - sp * 8 + tremor, ly - sp * 7, sp * 2, sp * 4, 0x090808, 0.92);
      rect(lx + sp * 5 + tremor, ly - sp * 17, sp * 2, sp * 12, 0x090808, 0.94);
      rect(lx + sp * 6 + tremor, ly - sp * 7, sp * 2, sp * 4, 0x090808, 0.92);
      // Hollow glowing eyes staring straight down at you
      rect(lx - sp * 2 + tremor, ly - sp * 21, sp * 1.5, sp, 0xd9a862, 0.94);
      rect(lx + sp * 0.5 + tremor, ly - sp * 21, sp * 1.5, sp, 0xd9a862, 0.94);
    }

    // 7. Streetlamp atmospheric light cone reaching all the way to the ground
    if (lit) {
      const bulbX = lampX - pixel * 4;
      const coneTop = lampY + pixel * 2;
      const coneH = Math.max(pixel * 12, baseY - coneTop);
      const steps = Math.max(12, Math.ceil(coneH / pixel));
      for (let i = 0; i < steps; i++) {
        const progress = i / steps;
        const halfWidth = pixel * (1.8 + progress * 22);
        rect(bulbX - halfWidth, coneTop + i * pixel, halfWidth * 2, pixel + 1, 0xb88d4e, 0.17 - progress * 0.12);
      }
      // Warm ground light pool directly around the base of the lamppost
      rect(bulbX - pixel * 20, baseY - pixel * 2, pixel * 40, pixel * 4, 0xb88d4e, 0.08);
      rect(bulbX - pixel, lampY + pixel, pixel * 3, pixel, 0xdec082);
    }

    // 7. Drifting ash & ember particles across the crash scene
    for (let i = 0; i < 14; i++) {
      const ax = ((i * 137 + age * 0.018 * (i % 2 ? 1 : -1)) % w + w) % w;
      const ay = ((i * 89 + age * 0.012) % h + h) % h;
      rect(ax, ay, pixel, pixel, i % 3 === 0 ? 0xb5864c : 0x6f7570, 0.45);
    }

    // 8. Burst of flying splinters & scrap right on impact (0 -> 580ms)
    if (age < 580) {
      const spread = age / 580;
      for (let i = 0; i < 14; i++) {
        rect(
          vanishingX + (i - 6.5) * pixel * (2 + spread * 14),
          h * (0.56 + spread * 0.44) - Math.sin(spread * Math.PI) * pixel * (3 + (i % 5) * 3),
          pixel * (1 + i % 3), pixel * (i % 3 === 0 ? 2 : 1),
          i % 2 ? 0x856042 : 0x45433c, 1 - spread
        );
      }
    }

    // 9. LNX final jumpscare lunge
    const lunge = smooth((age - CRASH_SCARE_MS) / 115);
    const size = Math.min(w * 0.95, h * 1.37) * (0.44 + lunge * 0.56);
    face.setVisible(age >= CRASH_SCARE_MS && fade > 0).setAlpha(fade)
      .setPosition(lampX + (w / 2 - lampX) * lunge, lampY + (h * 0.5 - lampY) * lunge)
      .setDisplaySize(size, size);

    // 10. Concussion blood vignette + heavy eyelids blinking
    const blink = (center: number, hold: number, width: number) => 1 - smooth((Math.abs(age - center) - hold) / width);
    const closed = this.flashes ? Math.max(blink(570, 230, 220), blink(1430, 95, 180)) : 0;
    eyelids.clear();
    if (this.flashes && age < 2600) {
      const hurt = (1 - age / 2600) * 0.34;
      const border = Math.round(Math.min(w, h) * 0.08);
      eyelids.fillStyle(0x78191e, hurt).fillRect(0, 0, w, border);
      eyelids.fillRect(0, h - border, w, border);
      eyelids.fillRect(0, 0, border, h);
      eyelids.fillRect(w - border, 0, border, h);
    }
    eyelids.fillStyle(0x080706, 1);
    eyelids.fillRect(0, 0, w, Math.ceil(h * closed / 2));
    eyelids.fillRect(0, Math.floor(h * (1 - closed / 2)), w, Math.ceil(h * closed / 2));
    eyelids.fillStyle(0x0b0b0b, 1 - fade).fillRect(0, 0, w, h);
  }
}
