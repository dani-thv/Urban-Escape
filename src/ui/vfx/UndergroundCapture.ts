import type Phaser from 'phaser';
export const DRAG_SCARE_MS = 3420;
export const DRAG_RESULTS_MS = 4450;
const clamp = (value: number) => Math.max(0, Math.min(1, value));

export class UndergroundCapture {
  declare floor: Phaser.GameObjects.Graphics;
  declare face: Phaser.GameObjects.Image;
  declare age: number;
  declare w: number;
  declare h: number;

  constructor(scene: Phaser.Scene) {
    this.floor = scene.add.graphics().setDepth(50);
    this.face = scene.add.image(0, 0, 'lnx_capture_face').setDepth(51).setVisible(false);
    this.age = 0;
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.draw();
  }

  update(delta: number) {
    if (this.age >= DRAG_RESULTS_MS) return;
    this.age = Math.min(DRAG_RESULTS_MS, this.age + delta);
    this.draw();
  }

  draw() {
    const { age, w, h, face } = this;
    const g = this.floor;
    const fall = clamp(age / 340) ** 2;
    const drag = clamp((age - 490) / 1330);
    const liftProgress = clamp((age - 1880) / 1450);
    const lift = liftProgress * liftProgress * (3 - 2 * liftProgress);
    const fade = 1 - clamp((age - DRAG_SCARE_MS - 200) / 580);
    const horizon = h * (0.46 - fall * 0.31 + lift * 0.42);
    const tilt = w * Math.sin(drag * 9) * 0.032 * (1 - lift);
    g.clear();
    g.fillStyle(0x130e0d, 1);
    g.fillRect(0, 0, w, h);
    g.fillStyle(0x30211e, fade);
    g.fillTriangle(0, h, w / 2 + tilt, horizon, w, h);
    for (let i = 0; i < 12; i++) {
      const phase = (i / 12 + drag * 2.6) % 1;
      const y = horizon + (h - horizon) * phase ** 2;
      const half = w * (0.035 + phase * 0.46);
      g.fillStyle(i % 2 ? 0x573832 : 0x44302a, fade * (0.3 + phase * 0.4));
      g.fillRect(w / 2 - half + tilt, y, half * 2, Math.max(2, h * 0.011 * phase));
    }

    if (age < DRAG_SCARE_MS) {
      const unit = Math.max(2, Math.floor(Math.min(w, h) / 100));
      const heelX = w * (0.52 - drag * 0.17 + lift * 0.15) + tilt;
      const heelY = h * (1.09 - fall * 0.25 - drag * 0.13 - lift * 0.53);
      const branch = clamp((age - 360) / 360);
      const endX = w * 0.98 + (heelX - w * 0.98) * branch;
      const endY = h * 0.85 + (heelY - h * 0.85) * branch;
      g.fillStyle(0x221b18, 1);
      g.fillRect(heelX - unit * 3, heelY, unit * 8, h - heelY + unit);
      g.fillStyle(0x4a3b32, 1);
      g.fillRect(heelX - unit * 6, heelY - unit * 2, unit * 10, unit * 4);
      g.fillStyle(0x755b48, 1);
      g.fillRect(heelX - unit * 6, heelY + unit, unit * 10, unit);
      for (let i = 0; i <= 32; i++) {
        const p = i / 32;
        const x = w * 0.98 + (endX - w * 0.98) * p;
        const y = h * 0.85 + (endY - h * 0.85) * p + Math.sin(p * Math.PI) * h * 0.11;
        const length = Math.abs(endX - w * 0.98) / 32 + unit * 2;
        const thick = (7 - p * 4) * unit;
        g.fillStyle(0x4f2e2a, 1);
        g.fillRect(x - length / 2, y - thick / 2, length, thick);
        g.fillStyle(0x8e5b49, 1);
        g.fillRect(x - length / 2, y - thick / 2, length, unit);
      }
      if (branch >= 1) {
        g.fillStyle(0x6c4035, 1);
        g.fillRect(heelX - unit * 2, heelY - unit * 3, unit * 4, unit * 7);
      }
    }

    const lunge = clamp((age - DRAG_SCARE_MS) / 100);
    const size = Math.min(w * (0.9 + 0.15 * lunge), h * (1.18 + 0.42 * lunge));
    face.setPosition(w / 2, h * 0.48).setDisplaySize(size, size)
      .setVisible(age >= DRAG_SCARE_MS && fade > 0).setAlpha(fade);
  }
}
