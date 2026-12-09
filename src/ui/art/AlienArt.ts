import type Phaser from 'phaser';
import type { AlienId } from '@config/GameplayBalance';
import { drawMauler, drawMaulerBloodBurst, drawMaulerFist, type MaulerPose, type MaulerShoulders } from './MaulerArt';
import { drawEmber, drawEmberAshDeath, drawEmberExplosion, type EmberPose } from './EmberArt';
import { drawWing, drawWingControl, drawWingFlashDeath, type WingOpts } from './WingArt';
import { drawCocoon, drawCocoonDeath, drawCocoonGrip, type CocoonOpts } from './CocoonArt';

export { drawMauler, drawMaulerBloodBurst, drawMaulerFist, type MaulerPose, type MaulerShoulders };
export { drawEmber, drawEmberAshDeath, drawEmberExplosion, type EmberPose };
export { drawWing, drawWingControl, drawWingFlashDeath, type WingOpts };
export { drawCocoon, drawCocoonDeath, drawCocoonGrip, type CocoonOpts };

type Palette = Record<string, number>;
const COLORS: Record<AlienId, Palette> = {
  mauler: { d: 0x151116, b: 0x503633, h: 0x795447, r: 0x692e34, e: 0xca7662, t: 0xa68b71 },
  cocoon: { d: 0x151415, b: 0x393830, h: 0x777060, r: 0x5c4844, e: 0xbb9362, t: 0xae9a80 },
  ember: { d: 0x1c1314, b: 0x4b3733, h: 0x716053, r: 0xa34b32, e: 0xdc9154, t: 0x8e6d52 },
  wing: { d: 0x141318, b: 0x3a323d, h: 0x60525d, r: 0x755659, e: 0xbf7468, t: 0x998780 }
};

const HIT_COLORS: Palette = { d: 0x401821, b: 0xa63539, h: 0xe97765, r: 0xb04546, e: 0xffae89, t: 0xf29375 };

export function drawAlien(g: Phaser.GameObjects.Graphics, id: AlienId, x: number, bottom: number, px: number, age: number, alpha = 1, attack = 0, hit = false) {
  if (id === 'mauler') {
    drawMauler(g, x, bottom, px, age, alpha, attack, hit);
    return;
  }
  if (id === 'ember') {
    drawEmber(g, x, bottom, px, age, alpha, attack, hit);
    return;
  }
  if (id === 'wing') {
    drawWing(g, x, bottom, px, age, alpha, attack, hit);
    return;
  }
  drawCocoon(g, x, bottom, px, age, alpha, attack, hit);
}

export function drawWingTalons(g: Phaser.GameObjects.Graphics, w: number, h: number, age: number, grip: number) {
  drawWingControl(g, w, h, age, grip);
}

export function drawFire(g: Phaser.GameObjects.Graphics, x: number, y: number, px: number, age: number, alpha = 1) {
  const flicker = Math.floor(age * 15) % 3;
  g.fillStyle(0x522a24, alpha).fillRect(x - 3 * px, y - 2 * px, 6 * px, 5 * px);
  g.fillStyle(0x975038, alpha).fillRect(x - 2 * px, y - (3 + flicker) * px, 4 * px, (5 + flicker) * px);
  g.fillStyle(0xcc7547, alpha).fillRect(x - px, y - 2 * px, 3 * px, 4 * px);
  g.fillStyle(0xe2aa6e, alpha).fillRect(x - px, y - px, 2 * px, 2 * px);
}

export function drawAlienGrip(g: Phaser.GameObjects.Graphics, id: AlienId, width: number, height: number, age: number, closure: number, alpha = 1, hit = false) {
  if (id === 'cocoon') {
    drawCocoonGrip(g, width, height, age, closure, alpha, hit);
    return;
  }
  const { d, b, h, r } = hit ? HIT_COLORS : COLORS[id];
  const px = Math.max(3, Math.round(height / 105));
  for (const side of [-1, 1]) {
    for (let digit = 0; digit < 3; digit++) {
      const reach = Math.floor(width * (0.15 + closure * 0.32 - digit * 0.025) / px);
      for (let i = 0; i < reach; i++) {
        const t = i / reach;
        const x = side === -1 ? i * px : width - (i + 1) * px;
        const arc = Math.sin(t * 2.6 + age * 3 + digit) * 0.07;
        const y = Math.round(height * (0.21 + digit * 0.24 + arc + t * (0.07 - digit * 0.04)) / px) * px;
        const bulk = Math.ceil((5.5 + closure * 4) * (1 - t * 0.76)) * px;
        g.fillStyle(d, alpha).fillRect(x, y, px, bulk + px * 2);
        g.fillStyle(b, alpha).fillRect(x, y + px, px, bulk);
        g.fillStyle(i % 5 < 3 ? h : r, alpha * 0.71).fillRect(x, y + px, px, px);
      }
    }
  }
}
