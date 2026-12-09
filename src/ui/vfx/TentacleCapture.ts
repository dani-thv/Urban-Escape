import type Phaser from 'phaser';
import { ASSET_KEYS } from '@config/GameConfig';
import { FONT } from '@ui/common/UiKit';

export const CAPTURE_OPEN_MS = 3460;
export const CAPTURE_REVEAL_MS = 3540;
export const CAPTURE_RESULTS_MS = 4740;
export const CAPTURE_BREATHS = [100, 890, 1560, 2110, 2570, 2980];
export const CAPTURE_HEARTBEATS = [170, 780, 1320, 1820, 2280, 2680, 3060, 3420];
const clamp = (value: number) => Math.max(0, Math.min(1, value));

export class TentacleCapture {
  declare coils: Phaser.GameObjects.Graphics;
  declare neck: Phaser.GameObjects.Graphics;
  declare face: Phaser.GameObjects.Image;
  declare heart: Phaser.GameObjects.Image;
  declare vitals: Phaser.GameObjects.Text;
  declare age: number;
  declare w: number;
  declare h: number;

  constructor(scene: Phaser.Scene, health?: number | null) {
    this.coils = scene.add.graphics().setDepth(55);
    this.neck = scene.add.graphics().setDepth(53);
    this.face = scene.add.image(0, 0, 'lnx_capture_face').setDepth(54).setVisible(false);
    this.heart = scene.add.image(32, 34, ASSET_KEYS.SHEETS.HUD_ICONS, 0).setDepth(60);
    this.vitals = scene.add.text(64, 34, `${Math.ceil(health ?? 0)} HP`, {
      fontFamily: FONT, fontSize: '15px', color: '#d8b9a3'
    }).setOrigin(0, 0.5).setDepth(60);
    this.age = 0;
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.draw();
  }

  update(delta: number) {
    if (this.age >= CAPTURE_RESULTS_MS) return;
    this.age = Math.min(CAPTURE_RESULTS_MS, this.age + delta);
    this.draw();
  }

  draw() {
    const { age, w, h, face, neck, coils, heart, vitals } = this;
    const unit = Math.max(2, Math.round(Math.min(w / 190, h / 110)));
    const squeeze = clamp(age / 1630);
    const opening = clamp((age - CAPTURE_OPEN_MS) / 125);
    const fade = 1 - clamp((age - 3780) / 500);
    const advance = clamp((age - CAPTURE_REVEAL_MS) / 110);
    const faceAlpha = age >= CAPTURE_REVEAL_MS ? fade : 0;
    const size = Math.min(w * (0.79 + 0.16 * advance), h * (1.16 + 0.29 * advance));
    const x = w / 2 + Math.sin(age * 0.0018) * w * 0.012;
    const y = h * (0.47 + advance * 0.035);
    face.setPosition(x, y).setDisplaySize(size, size).setVisible(faceAlpha > 0).setAlpha(faceAlpha);

    neck.clear();
    if (faceAlpha > 0) {
      for (let row = Math.floor(y + size * 0.26); row < h; row += unit) {
        const stretch = Math.min(1, (row - y) / size);
        const half = size * (0.11 + stretch * 0.31);
        neck.fillStyle(0x201611, faceAlpha);
        neck.fillRect(x - half, row, half * 2, unit);
        neck.fillStyle(0x51362b, faceAlpha);
        neck.fillRect(x - half + unit, row, unit * (2 + Math.round(stretch * 3)), unit);
        neck.fillStyle(0x322119, faceAlpha);
        neck.fillRect(x + half * 0.35, row, unit * 2, unit);
      }
    }

    const lastBeat = CAPTURE_HEARTBEATS.findLast(cue => cue <= age) ?? -1000;
    const beatAge = age - lastBeat;
    const beat = Math.max(0, 1 - beatAge / 92, 0.56 - Math.abs(beatAge - 112) / 100);
    heart.setScale(0.65 + beat * 0.29).setAlpha(fade);
    vitals.setAlpha(fade);

    coils.clear();
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const root = side < 0 ? 0 : w;
      const row = (Math.floor(i / 2) + 0.5) * h / 3;
      const tighten = Math.sin(age * 0.004 + i) * 0.024 * squeeze;
      const reach = w * (0.07 + squeeze * 0.48 + tighten - opening * (i === 2 || i === 3 ? 0.43 : 0.21));
      for (let step = 0; step <= 32; step++) {
        const p = step / 32;
        const x = root - side * p * reach;
        const y = row + Math.sin(p * 3.1 + i + age * 0.002) * p * h * 0.21;
        const thickness = unit * (3 + (1 - p) * 12);
        const segment = Math.ceil(reach / 32) + unit;
        coils.fillStyle(0x261815, 1);
        coils.fillRect(Math.floor(x / unit) * unit - segment / 2, Math.floor(y / unit) * unit - thickness / 2, segment, thickness);
        coils.fillStyle(0x684238, 1);
        coils.fillRect(Math.floor(x / unit) * unit - segment / 2, Math.floor(y / unit) * unit - thickness / 2, segment, unit);
      }
    }
  }
}
