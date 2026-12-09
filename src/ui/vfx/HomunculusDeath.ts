import type Phaser from 'phaser';
import type { AudioManager } from '@systems/audio/AudioManager';
import { drawHomunculusBody } from '@ui/art/HomunculusArt';

interface HomunculusDeathScene extends Phaser.Scene {
  audio: AudioManager;
}

export const HOMUNCULUS_DEATHS = {
  homunculus: { title: 'EL HOMÚNCULO TE DERRIBÓ', duration: 4500 },
  'homunculus-slam': { title: 'EL HOMÚNCULO TE APLASTÓ', duration: 4500 },
  'homunculus-acid': { title: 'EL ÁCIDO TE CONSUMIÓ', duration: 4200 }
};

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const IMPACTS = [1.8, 2.88, 3.64];

function snapRect(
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
  g.fillStyle(color, alpha).fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
}

export class HomunculusDeath {
  declare scene: HomunculusDeathScene;
  declare ink: Phaser.GameObjects.Graphics;
  declare acid: boolean;
  declare age: number;
  declare width: number;
  declare height: number;

  constructor(scene: HomunculusDeathScene, acid: boolean, screenShake: boolean) {
    this.scene = scene;
    this.ink = scene.add.graphics().setDepth(50);
    this.acid = acid;
    this.age = 0;
    this.width = scene.scale.width;
    this.height = scene.scale.height;
    const { audio, time, cameras } = scene;
    if (acid) {
      audio.playBossCue('acid-burn');
      time.delayedCall(580, () => audio.playCaptureBreath(0.85));
      time.delayedCall(1520, () => audio.playBossCue('acid-burn'));
      time.delayedCall(2460, () => audio.playCaptureBreath(1));
    } else {
      audio.playBossCue('face-roar');
      time.delayedCall(840, () => audio.playCaptureBreath(0.76));
      for (const t of IMPACTS) {
        time.delayedCall(t * 1000, () => {
          audio.playBossCue('slam');
          audio.playHit();
          if (screenShake) cameras.main.shake(210, 0.011);
        });
      }
    }
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.render();
  }

  update(delta: number) {
    this.age += Math.min(delta, 80) / 1000;
    this.render();
  }

  renderRoad(horizon: number, ground: number, tint: number) {
    const { ink: g, width: w, height: h } = this;
    const cx = w / 2;
    g.fillStyle(tint).fillRect(0, 0, w, h);
    g.fillStyle(0x1b1b16).fillTriangle(cx, horizon, ground - w * 0.85, h, ground + w * 0.85, h);
    for (let i = 0; i < 13; i++) {
      const side = i % 2 ? -1 : 1;
      const depth = (Math.floor(i / 2) + 1) / 7;
      const y = horizon + (h - horizon) * depth ** 2;
      const x = cx + (ground - cx + side * w * 0.24) * depth ** 2;
      snapRect(g, x, y, 4 + depth * 27, 2 + depth * 7, 0x6b6452, 0.52);
    }
    for (let i = 0; i < 13; i++) {
      const x = (i + 0.1) * w / 13;
      const size = h * (0.09 + (i % 5) * 0.026);
      snapRect(g, x, horizon - size, w / 14, size, i % 2 ? 0x161511 : 0x1b1915);
      snapRect(g, x + w / 32, horizon - size * 0.45, 4, 5, 0x5a452a, 0.75);
    }
  }

  /** Unified first-person survivor hands matching weaponPixel proportions */
  drawSurvivorHands(raise: number, corrode: number, bloodStain: number) {
    const { ink: g, width: w, height: h, age: t } = this;
    const unit = Math.max(4, h / 110);
    const tremor = Math.sin(t * 28) * unit * 0.55;

    const skinHi = corrode > 0.45 ? 0x8ea352 : 0xc49c7e;
    const skinMid = corrode > 0.45 ? 0x65783a : 0x9e755c;
    const skinDark = corrode > 0.45 ? 0x3b4922 : 0x6c4c3c;
    const sleeve = 0x2a2623;
    const cuff = 0x453e37;

    for (const side of [-1, 1] as const) {
      const baseX = w * (0.5 + side * 0.26) + tremor * side;
      const palmY = h * (1.06 - raise * 0.36) + Math.sin(t * 7 + side) * unit * 1.1;

      // Slanted forearm rising from bottom edge
      for (let i = 0; i < 12; i++) {
        const u = i / 11;
        const fx = baseX + side * (1 - u) * unit * 7;
        const fy = palmY + (1 - u) * unit * 24;
        const fw = unit * (9.5 - u * 1.4);
        snapRect(g, fx - fw / 2 - 2, fy, fw + 4, unit * 2.6, 0x110c0b);
        snapRect(g, fx - fw / 2, fy, fw, unit * 2.4, i < 5 ? sleeve : i === 5 ? cuff : skinMid);
        if (i > 5) {
          snapRect(g, fx - fw * 0.3, fy, fw * 0.35, unit * 2.4, skinHi, 0.75);
          snapRect(g, fx + fw * 0.18, fy, fw * 0.28, unit * 2.4, skinDark, 0.8);
        }
      }

      // Palm & 5 splayed desperate fingers
      snapRect(g, baseX - unit * 4.5 - 2, palmY - unit * 5 - 2, unit * 9 + 4, unit * 6.5 + 4, 0x110c0b);
      snapRect(g, baseX - unit * 4.5, palmY - unit * 5, unit * 9, unit * 6.5, skinMid);
      snapRect(g, baseX - unit * 3.5, palmY - unit * 4.2, unit * 4.2, unit * 4.2, skinHi, 0.7);
      for (let f = 0; f < 5; f++) {
        const fx = baseX + (f - 2) * unit * 1.85;
        const flen = unit * (f === 0 || f === 4 ? 4.2 : 5.6);
        const fy = palmY - unit * 4.8 - flen;
        snapRect(g, fx - unit * 0.65 - 1, fy - 1, unit * 1.3 + 2, flen + 2, 0x110c0b);
        snapRect(g, fx - unit * 0.65, fy, unit * 1.3, flen, f % 2 ? skinMid : skinHi);
        if (corrode > 0.2) {
          snapRect(g, fx - unit * 0.5, fy, unit, flen * corrode, 0x8db844, 0.72);
        }
        if (bloodStain > 0.1) {
          snapRect(g, fx - unit * 0.45, fy + flen * 0.3, unit * 0.9, flen * 0.5, 0x8f1a20, bloodStain * 0.85);
        }
      }
    }
  }

  renderAcid() {
    const { ink: g, width: w, height: h, age: t } = this;
    const falling = smooth(t / 1.35);
    this.renderRoad(h * (0.45 - falling * 0.29), w * (0.5 + falling * 0.1), 0x151a12);
    const fog = 0.15 + falling * 0.32;
    g.fillStyle(0x304222, fog).fillRect(0, 0, w, h);

    // Expanding boiling corrosive bile pool
    g.fillStyle(0x3f5b22, 0.84).fillEllipse(w * 0.54, h * 1.02, w * (0.5 + 0.92 * falling), h * 0.66);
    g.lineStyle(4, 0xa8cf56, 0.65).strokeEllipse(w * 0.54, h * 1.02, w * (0.42 + 0.8 * falling), h * 0.54);

    // Survivor hands desperately rising and being corroded by acid
    const handRaise = smooth(t / 0.95) * (1 - smooth((t - 2.35) / 1.1) * 0.55);
    this.drawSurvivorHands(handRaise, smooth((t - 0.55) / 2.2), 0);

    // Rising toxic steam & acid bubbles eating across the visor
    for (let i = 0; i < 48; i++) {
      const progress = (t * (0.38 + (i % 6) * 0.09) + i * 0.145) % 1;
      const x = ((i * 53 % 101) / 101) * w + Math.sin(t * 3.2 + i) * h * 0.021;
      const y = h - progress * h * (0.38 + falling * 0.55);
      const block = Math.max(4, Math.round(h * (0.009 + (i % 5) * 0.006)));
      const opacity = (1 - progress) * (0.52 + falling * 0.44);
      for (let row = 0; row < 5; row++) {
        const bw = block * (1 + row * 0.49);
        const lean = Math.sin(t * 8 + i + row) * block * 0.6;
        snapRect(
          g,
          x + lean - bw / 2,
          y + row * block * 0.75,
          bw,
          block,
          row < 2 ? 0x739e3b : row < 4 ? 0xa4ce52 : 0xd0e582,
          opacity
        );
      }
    }
    g.fillStyle(0x080d06, smooth((t - 2.75) / 1.35) * 0.96).fillRect(0, 0, w, h);
  }

  renderSlams() {
    const { ink: g, width: w, height: h, age: t } = this;
    const grab = smooth((t - 0.15) / 0.62);
    let lift = smooth((t - 0.62) / 0.66);
    let impact = 0;
    let impactCount = 0;
    for (let i = 0; i < IMPACTS.length; i++) {
      const at = IMPACTS[i];
      if (t >= at - 0.36) lift = 1 - smooth((t - (at - 0.36)) / 0.36);
      if (t >= at) {
        impactCount = i + 1;
        impact = 1 - smooth((t - at) / 0.32);
        if (i < IMPACTS.length - 1) lift = smooth((t - at - 0.16) / 0.42);
      }
    }
    const horizon = h * (0.47 - lift * 0.28 - impact * 0.22);
    this.renderRoad(horizon, w * (0.5 + impact * 0.16), 0x180e0d);

    // Looming Homunculus silhouette towering over you as it lifts you up to slam
    const bossPx = Math.max(3, h / 42);
    const bossY = horizon - bossPx * 24 + (1 - lift) * bossPx * 10;
    drawHomunculusBody(g, {
      x: w / 2 - bossPx * 18,
      y: bossY,
      groundY: h,
      px: bossPx,
      age: t,
      tier: 2,
      intro: false,
      transforming: false,
      transformProgress: 0,
      collapsing: false,
      collapseProgress: 0,
      close: 0.45 + lift * 0.35,
      spitting: false,
      hitFlash: false
    });

    // Colossal fused arms originating directly from the Homunculus's shoulders and reaching forward to grab you
    for (const side of [-1, 1] as const) {
      const shoulderX = w / 2 + side * bossPx * 14;
      const shoulderY = bossY + bossPx * 13;
      const handX = w * (0.5 + side * (0.44 - grab * 0.24));
      const handY = h * (0.76 - lift * 0.14 + impact * 0.14);
      const pts: { x: number; y: number; r: number }[] = [];
      for (let i = 0; i <= 22; i++) {
        const u = i / 22;
        const curve = Math.sin(u * Math.PI) * w * 0.11 * side;
        const x = shoulderX + (handX - shoulderX) * u + curve;
        const y = shoulderY + (handY - shoulderY) * (u * u * 0.65 + u * 0.35);
        // Perspective growth from far shoulder to massive foreground grip
        const r = bossPx * 1.9 + (u * u) * h * 0.095;
        pts.push({ x, y, r });
      }
      // PASS 1: Single unified dark outline (no separated stacked boxes)
      for (const p of pts) {
        const pad = Math.max(3, p.r * 0.14);
        snapRect(g, p.x - p.r - pad, p.y - p.r * 0.85 - pad, (p.r + pad) * 2, (p.r * 0.85 + pad) * 2, 0x13080a);
      }
      // PASS 2: Continuous bruised muscular arm + highlight
      for (const p of pts) {
        snapRect(g, p.x - p.r, p.y - p.r * 0.85, p.r * 2, p.r * 1.7, 0x4f2924);
        snapRect(g, p.x - p.r * 0.72, p.y - p.r * 0.72, p.r * 1.15, p.r * 0.95, 0x73443c);
      }
      // PASS 3: Continuous arterial vein running down the arm
      for (let i = 1; i < pts.length; i++) {
        g.lineStyle(Math.max(2, pts[i].r * 0.2), 0x8f1a21, 0.85)
          .lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
      }
      // Foreground gnarled hand & 5 bone-clawed fingers gripping around the player
      const tip = pts[pts.length - 1];
      const fw = tip.r * 0.36;
      const flen = tip.r * 1.15;
      for (let f = 0; f < 5; f++) {
        const fx = tip.x + (f - 2) * (tip.r * 0.42) - fw * 0.5;
        const fy = tip.y + tip.r * 0.45;
        snapRect(g, fx - 2, fy, fw + 4, flen + 3, 0x13080a);
        snapRect(g, fx, fy, fw, flen, f % 2 ? 0x6b3f38 : 0x57312c);
        snapRect(g, fx + fw * 0.15, fy + flen * 0.62, fw * 0.7, flen * 0.42, 0xcab89d);
        snapRect(g, fx + fw * 0.25, fy + flen * 0.2, fw * 0.4, flen * 0.4, 0x8f1a21, 0.85);
      }
    }

    // Survivor hands struggling in foreground
    this.drawSurvivorHands(0.45 + lift * 0.25 - impact * 0.2, 0, Math.min(1, impactCount * 0.35));

    // Shattering asphalt debris & crimson burst on each slam impact
    if (impact > 0) {
      for (let i = 0; i < 32; i++) {
        const x = w * (0.5 + Math.cos(i * 2.4) * (0.16 + (1 - impact) * 0.28));
        const y = h * (0.70 + Math.sin(i * 2.4) * (0.11 + (1 - impact) * 0.28));
        snapRect(g, x, y, 4 + (i % 8), 4 + (i % 5), i % 3 ? 0x991e24 : 0x584431, impact * 0.88);
      }
      g.fillStyle(0x8c161c, impact * 0.34).fillRect(0, 0, w, h);
    }

    // Cumulative pixel-art blood splatters sticking to the lens after each slam
    if (impactCount > 0) {
      const blotches = impactCount * 9;
      for (let i = 0; i < blotches; i++) {
        const bx = ((i * 193 + 47) % 100) / 100 * w;
        const by = ((i * 131 + 29) % 100) / 100 * h;
        const r = Math.max(5, h * (0.012 + (i % 4) * 0.008));
        const col = i % 2 ? 0x7d141a : 0x540c11;
        snapRect(g, bx - r, by - r * 0.7, r * 2, r * 1.4, col, 0.62);
        snapRect(g, bx - r * 0.6, by - r, r * 1.2, r * 2, col, 0.62);
        snapRect(g, bx - r * 0.25, by + r * 0.6, r * 0.5, r * 2.1, 0x6b1016, 0.48);
      }
    }

    g.fillStyle(0x100807, smooth((t - 3.9) / 0.5) * 0.97).fillRect(0, 0, w, h);
  }

  render() {
    this.ink.clear();
    if (this.acid) this.renderAcid();
    else this.renderSlams();
  }
}
