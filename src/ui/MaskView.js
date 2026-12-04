import { MASK_BREATH_SECONDS, TOOL_HAND_SECONDS } from '../systems/RunUpgrades.js';

const clamp = value => Math.max(0, Math.min(1, value));
const MASK_EQUIP_SECONDS = TOOL_HAND_SECONDS.mask;

export class MaskView {
  constructor(scene) {
    this.ink = scene.add.graphics().setDepth(14);
    this.opacity = 0;
  }

  update(w, h, delta, mask) {
    this.ink.clear();
    if (!mask && this.opacity < 0.01) return;
    const age = mask ? mask.activation - mask.active : MASK_EQUIP_SECONDS;
    const fitting = clamp(age / MASK_EQUIP_SECONDS);
    const target = mask ? clamp((fitting - 0.64) / 0.36) : 0;
    this.opacity += (target - this.opacity) * Math.min(1, delta / 75);
    const pixel = Math.max(2, Math.round(Math.min(w, h) / 148));
    if (mask && fitting < 1) this.drawFitting(w, h, pixel, fitting);
    if (this.opacity > 0.01) this.drawVisor(w, h, pixel, age);
  }

  drawFitting(w, h, pixel, progress) {
    const g = this.ink;
    const lift = 1 - (1 - progress) ** 2;
    const alpha = 1 - clamp((progress - 0.65) / 0.35);
    const size = pixel * (2 + 2 * clamp((progress - 0.45) / 0.55));
    const cy = Math.round(h * (1.14 - lift * 0.58));
    const center = w / 2;
    g.fillStyle(0x211c16, alpha);
    g.fillRect(center - size * 4, cy - size * 6, size * 8, size * 14);
    g.fillStyle(0x151310, alpha);
    g.fillRect(center - size * 3, cy + size * 4, size * 6, size * 5);
    for (const side of [-1, 1]) {
      const x = center + side * size * 5.5;
      g.fillStyle(0x4a392e, alpha);
      g.fillRect(x + side * size * 2 - size * 2, cy + size, size * 4, Math.max(0, h - cy));
      g.fillStyle(0x856751, alpha);
      g.fillRect(x + side * size - size * 2, cy - size, size * 4, size * 4);
      g.fillRect(x - size * 2, cy + size * 2, size * 4, size);
      for (let row = -4; row <= 4; row++) {
        const half = (5 - Math.max(0, Math.abs(row) - 2)) * size;
        g.fillStyle(0x151310, alpha);
        g.fillRect(x - half, cy + row * size, half * 2, size);
        g.fillStyle(row < 0 ? 0x736b54 : 0x4d4a3b, alpha);
        g.fillRect(x - half + size, cy + row * size, (half - size) * 2, size);
      }
      g.fillStyle(0xbaad8c, alpha * 0.48);
      g.fillRect(x - size * 2, cy - size * 2, size * 3, size);
    }
  }

  drawVisor(w, h, pixel, age) {
    const { ink: g, opacity } = this;
    const phase = Math.max(0, age - MASK_EQUIP_SECONDS) % MASK_BREATH_SECONDS / MASK_BREATH_SECONDS;
    const breath = clamp(1 - Math.abs(phase - 0.67) / 0.32) ** 1.5;
    const cy = h * 0.51 + breath * pixel;
    const left = w * 0.28;
    const right = w * 0.72;
    const rx = w * 0.315;
    const ry = h * 0.55;

    for (let y = 0; y < h; y += pixel) {
      const relativeY = (y - cy) / ry;
      const half = Math.floor(rx * Math.sqrt(Math.max(0, 1 - relativeY ** 2)) / pixel) * pixel;
      const outerLeft = Math.max(0, left - half);
      const outerRight = Math.min(w, right + half);
      const bridge = right - left - half * 2;
      g.fillStyle(0x0c0c09, opacity * 0.93);
      g.fillRect(0, y, outerLeft, pixel);
      g.fillRect(outerRight, y, w - outerRight, pixel);
      if (bridge > 0) g.fillRect(left + half, y, bridge, pixel);

      const rim = pixel * (Math.abs(relativeY) > 0.86 ? 3 : 2);
      g.fillStyle(0x4a4435, opacity * 0.80);
      if (outerLeft > 0) g.fillRect(outerLeft, y, rim, pixel);
      if (outerRight < w) g.fillRect(outerRight - rim, y, rim, pixel);
      if (bridge > 0) {
        g.fillRect(left + half - rim, y, rim, pixel);
        g.fillRect(right - half, y, rim, pixel);
      }
    }
  }
}
