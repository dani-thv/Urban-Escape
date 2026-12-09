import type Phaser from 'phaser';
import { MASK_BREATH_SECONDS, TOOL_HAND_SECONDS, type EquippedTool } from '@systems/progression/RunUpgrades';

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const MASK_EQUIP_SECONDS = TOOL_HAND_SECONDS.mask;

export class MaskView {
  declare ink: Phaser.GameObjects.Graphics;
  declare opacity: number;

  constructor(scene: Phaser.Scene) {
    this.ink = scene.add.graphics().setDepth(14);
    this.opacity = 0;
  }

  update(w: number, h: number, delta: number, mask?: EquippedTool | null) {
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

  drawFitting(w: number, h: number, _pixel: number, progress: number) {
    const g = this.ink;
    const lift = 1 - (1 - progress) ** 2;
    const alpha = 1 - clamp((progress - 0.68) / 0.32);
    const baseSize = Math.max(4, Math.min(14, Math.round(Math.min(w, h) / 75)));
    const p = Math.max(3, Math.round(baseSize * 0.62));
    // Mask approaches face (scales up as it lifts)
    const zoom = 1 + 0.75 * clamp((progress - 0.42) / 0.58);
    const mp = Math.max(2, Math.round(p * zoom));
    const cx = Math.round(w / 2);
    const cy = Math.round(h * (1.06 - lift * 0.54));

    // Left & Right slanted forearms rising from bottom-left & bottom-right (exact 8->10px weapon proportion)
    for (const side of [-1, 1]) {
      const wristX = cx + side * Math.round(13 * mp);
      const wristY = cy + Math.round(2 * mp);
      const bottomX = cx + side * Math.round(22 * p);
      const rows = Math.max(1, Math.ceil((h - wristY) / p) + 2);
      for (let r = 0; r < rows; r++) {
        const t = r / Math.max(1, rows - 1);
        const wPx = Math.round(8 + 2 * t);
        const half = Math.floor(wPx / 2);
        const rx = Math.round((wristX + (bottomX - wristX) * t) / p) * p;
        const ry = Math.round(wristY + r * p);
        g.fillStyle(0x1c1b18, alpha).fillRect(rx - (half + 1) * p, ry, (wPx + 2) * p, p + 1);
        g.fillStyle(0x4b3329, alpha).fillRect(rx - half * p, ry, wPx * p, p + 1);
        const midW = Math.max(2, wPx - 4);
        g.fillStyle(0x745646, alpha).fillRect(rx - Math.floor(midW / 2) * p, ry, midW * p, p + 1);
        g.fillStyle(0x916e5b, alpha).fillRect(rx - Math.floor(midW / 2) * p + p, ry, p, p + 1);
      }

      // Rubber head-strap stretched between mask rim and hand
      const strapX = side < 0 ? wristX - 2 * p : cx + 9 * mp;
      const strapW = Math.max(2 * p, Math.abs(wristX - (cx + side * 9 * mp)) + 2 * p);
      g.fillStyle(0x1c1b18, alpha).fillRect(strapX, cy - mp, strapW, 3 * mp);
      g.fillStyle(0x3a352c, alpha).fillRect(strapX, cy, strapW, mp);
    }

    // Gas mask respirator body (weathered dark rubber + outlined shell)
    g.fillStyle(0x1c1b18, alpha).fillRect(cx - 10 * mp, cy - 6 * mp, 20 * mp, 13 * mp);
    g.fillStyle(0x2d2922, alpha).fillRect(cx - 9 * mp, cy - 5 * mp, 18 * mp, 11 * mp);
    g.fillStyle(0x3e392f, alpha).fillRect(cx - 8 * mp, cy - 5 * mp, 16 * mp, 3 * mp);

    // Central filter canister + brass/amber valve ring at bottom-center
    g.fillStyle(0x1c1b18, alpha).fillRect(cx - 4 * mp, cy + 3 * mp, 8 * mp, 7 * mp);
    g.fillStyle(0x36362e, alpha).fillRect(cx - 3 * mp, cy + 4 * mp, 6 * mp, 5 * mp);
    g.fillStyle(0x525246, alpha).fillRect(cx - 2 * mp, cy + 4 * mp, 4 * mp, 2 * mp);
    g.fillStyle(0x9f875e, alpha).fillRect(cx - mp, cy + 6 * mp, 2 * mp, 2 * mp);

    // Twin round goggle lenses with steel rims & diagonal glass glare
    for (const side of [-1, 1]) {
      const lx = cx + side * 5 * mp;
      const ly = cy - mp;
      for (let row = -3; row <= 3; row++) {
        const half = (4 - Math.max(0, Math.abs(row) - 1)) * mp;
        g.fillStyle(0x1c1b18, alpha).fillRect(lx - half - mp, ly + row * mp, (half + mp) * 2, mp + 1);
        g.fillStyle(0x4f4b3e, alpha).fillRect(lx - half, ly + row * mp, half * 2, mp + 1);
        if (Math.abs(row) <= 2) {
          const inner = Math.max(mp, half - mp);
          g.fillStyle(row < 0 ? 0x6f6853 : 0x454337, alpha).fillRect(lx - inner, ly + row * mp, inner * 2, mp + 1);
        }
      }
      // Subtle diagonal glass highlight
      g.fillStyle(0xc5b896, alpha * 0.55).fillRect(lx - 2 * mp, ly - 2 * mp, 2 * mp, mp);
      g.fillStyle(0xc5b896, alpha * 0.4).fillRect(lx - mp, ly - mp, mp, mp);
    }

    // Rounded 3-tone fists gripping the sides of the mask
    for (const side of [-1, 1]) {
      const fx = cx + side * Math.round(11 * mp);
      const fy = cy + Math.round(mp);
      g.fillStyle(0x1c1b18, alpha).fillRect(fx - 4 * p, fy - 4 * p, 8 * p, 7 * p);
      g.fillStyle(0x1c1b18, alpha).fillRect(fx - 5 * p, fy - 3 * p, 10 * p, 5 * p);
      g.fillStyle(0x4b3329, alpha).fillRect(fx - 4 * p, fy - 3 * p, 8 * p, 5 * p);
      g.fillStyle(0x745646, alpha).fillRect(fx - 3 * p, fy - 3 * p, 6 * p, 4 * p);
      g.fillStyle(0x916e5b, alpha).fillRect(fx - 2 * p, fy - 3 * p, 3 * p, 2 * p);
    }
  }

  drawVisor(w: number, h: number, pixel: number, age: number) {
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
