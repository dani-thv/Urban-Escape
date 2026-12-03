export const CRASH_SCARE_MS = 5600;
export const CRASH_RESULTS_MS = 6620;
export const CRASH_LAMP_OUTAGES = [[3350, 3610], [3910, 4260], [4430, 5150]];
const unit = value => Math.max(0, Math.min(1, value));
const smooth = value => { const t = unit(value); return t * t * (3 - 2 * t); };
const BUILDINGS = [0.39, 0.52, 0.33, 0.46, 0.27, 0.58, 0.40, 0.49];

export class StreetCrash {
  constructor(scene, { flashes, screenShake, lane }) {
    this.age = 0;
    this.flashes = flashes;
    this.screenShake = screenShake;
    this.direction = lane > 0 ? -1 : 1;
    this.street = scene.add.graphics().setDepth(50);
    this.face = scene.add.image(0, 0, 'lnx_capture_face').setDepth(51).setVisible(false);
    this.eyelids = scene.add.graphics().setDepth(52);
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
    this.draw();
  }

  update(delta) {
    if (this.age >= CRASH_RESULTS_MS) return;
    this.age = Math.min(CRASH_RESULTS_MS, this.age + delta);
    this.draw();
  }

  draw() {
    const { street, eyelids, face, w, h, age } = this;
    const impact = smooth(age / 420);
    const lookBack = smooth((age - 1120) / 1300);
    const turn = this.screenShake ? this.direction * (impact * 0.46 - lookBack * 0.53) : 0;
    const fade = 1 - smooth((age - CRASH_SCARE_MS - 220) / 510);
    const horizon = h * (0.48 - impact * 0.24 + lookBack * 0.10);
    const vanishingX = w * (0.5 + this.direction * (0.19 * impact - 0.19 * lookBack));
    const lampX = vanishingX + this.direction * w * (0.27 - 0.09 * lookBack);
    const lampY = horizon - h * 0.12;
    const baseY = horizon + h * 0.27;
    const lit = !this.flashes || !CRASH_LAMP_OUTAGES.some(([start, end]) => age >= start && age < end);
    const pixel = Math.max(2, Math.round(h / 150));

    street.clear().setPosition(w / 2, h / 2).setRotation(turn);
    const x = value => Math.round(value - w / 2);
    const y = value => Math.round(value - h / 2);
    const rect = (left, top, width, height, color, alpha = 1) =>
      street.fillStyle(color, alpha).fillRect(x(left), y(top), Math.ceil(width), Math.ceil(height));
    rect(-w, -h, w * 3, h * 3, 0x11110f);
    for (let i = 0; i < BUILDINGS.length; i++) {
      const left = vanishingX + (i - 4) * w * 0.21;
      const top = horizon - BUILDINGS[i] * h;
      rect(left, top, w * 0.2, horizon - top + h * 0.14, i % 2 ? 0x1d1d18 : 0x181916);
      rect(left + pixel, top + pixel * 2, pixel, horizon - top, 0x2a2820);
    }
    street.fillStyle(0x141511, 1).fillTriangle(x(-w), y(h * 2), x(vanishingX), y(horizon), x(w * 2), y(h * 2));
    street.lineStyle(pixel, 0x5e5747, 0.64);
    street.lineBetween(x(vanishingX), y(horizon), x(-w), y(h * 1.55));
    street.lineBetween(x(vanishingX), y(horizon), x(w * 2), y(h * 1.55));
    for (let i = 1; i <= 9; i++) {
      const depth = (i / 9) ** 2;
      const markX = vanishingX + this.direction * w * depth * 0.09;
      rect(markX, horizon + h * depth, pixel + depth * pixel * 2, pixel * (0.5 + 3 * depth), 0x77705e, 0.55);
    }

    rect(lampX, lampY, pixel * 2, baseY - lampY, 0x353025);
    rect(lampX - pixel * 5, lampY, pixel * 7, pixel * 2, 0x4b3c2c);
    if (lit) {
      const bulbX = lampX - pixel * 3;
      const bands = 38;
      for (let i = 0; i < bands; i++) {
        const progress = i / bands;
        const halfWidth = pixel * (1.5 + progress * 14);
        rect(bulbX - halfWidth, lampY + pixel + i * pixel, halfWidth * 2, pixel, 0xb2884c, 0.16 - progress * 0.11);
      }
      rect(bulbX - pixel, lampY + pixel, pixel * 3, pixel, 0xd3aa6b);
    }
    if (age < 520) {
      for (let i = 0; i < 9; i++) {
        const spread = age / 520;
        rect(vanishingX + (i - 4) * pixel * (2 + spread * 12),
          h * (0.61 + spread * 0.42) - Math.sin(spread * Math.PI) * pixel * (i % 4),
          pixel * (1 + i % 3), pixel, i % 2 ? 0x69513b : 0x39362f, 1 - spread);
      }
    }

    const lunge = smooth((age - CRASH_SCARE_MS) / 115);
    const size = Math.min(w * 0.95, h * 1.37) * (0.44 + lunge * 0.56);
    face.setVisible(age >= CRASH_SCARE_MS && fade > 0).setAlpha(fade)
      .setPosition(lampX + (w / 2 - lampX) * lunge, lampY + (h * 0.5 - lampY) * lunge)
      .setDisplaySize(size, size);

    const blink = (center, hold, width) => 1 - smooth((Math.abs(age - center) - hold) / width);
    const closed = this.flashes ? Math.max(blink(570, 230, 220), blink(1430, 95, 180)) : 0;
    eyelids.clear().fillStyle(0x080706, 1);
    eyelids.fillRect(0, 0, w, Math.ceil(h * closed / 2));
    eyelids.fillRect(0, Math.floor(h * (1 - closed / 2)), w, Math.ceil(h * closed / 2));
    eyelids.fillStyle(0x0b0b0b, 1 - fade).fillRect(0, 0, w, h);
  }
}
