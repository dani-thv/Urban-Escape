export const HOMUNCULUS_DEATHS = {
  homunculus: { title: 'EL HOMÚNCULO TE DERRIBÓ', duration: 4500 },
  'homunculus-slam': { title: 'EL HOMÚNCULO TE APLASTÓ', duration: 4500 },
  'homunculus-acid': { title: 'EL ÁCIDO TE CONSUMIÓ', duration: 4200 }
};

const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const IMPACTS = [1.8, 2.88, 3.64];

export class HomunculusDeath {
  constructor(scene, acid, screenShake) {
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
      audio.playBossCue('roar');
      time.delayedCall(840, () => audio.playCaptureBreath(0.76));
      for (const t of IMPACTS) {
        time.delayedCall(t * 1000, () => {
          audio.playBossCue('slam');
          audio.playHit();
          if (screenShake) cameras.main.shake(180, 0.009);
        });
      }
    }
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.render();
  }

  update(delta) {
    this.age += Math.min(delta, 80) / 1000;
    this.render();
  }

  renderRoad(horizon, ground, tint) {
    const { ink: g, width: w, height: h } = this;
    const cx = w / 2;
    g.fillStyle(tint).fillRect(0, 0, w, h);
    g.fillStyle(0x1b1b16).fillTriangle(cx, horizon, ground - w * 0.8, h, ground + w * 0.8, h);
    for (let i = 0; i < 13; i++) {
      const side = i % 2 ? -1 : 1;
      const depth = (Math.floor(i / 2) + 1) / 7;
      const y = horizon + (h - horizon) * depth ** 2;
      const x = cx + (ground - cx + side * w * 0.24) * depth ** 2;
      g.fillStyle(0x6b6452, 0.52).fillRect(x, y, 4 + depth * 27, 2 + depth * 7);
    }
    for (let i = 0; i < 13; i++) {
      const x = (i + 0.1) * w / 13;
      const size = h * (0.09 + (i % 5) * 0.026);
      g.fillStyle(i % 2 ? 0x161511 : 0x1b1915).fillRect(x, horizon - size, w / 14, size);
      g.fillStyle(0x5a452a, 0.75).fillRect(x + w / 32, horizon - size * 0.45, 4, 5);
    }
  }

  renderAcid() {
    const { ink: g, width: w, height: h, age: t } = this;
    const falling = smooth(t / 1.35);
    this.renderRoad(h * (0.45 - falling * 0.29), w * (0.5 + falling * 0.1), 0x151a12);
    const fog = 0.13 + falling * 0.26;
    g.fillStyle(0x344326, fog).fillRect(0, 0, w, h);
    g.fillStyle(0x4c6928, 0.73).fillEllipse(w * 0.57, h * 1.04, w * (0.46 + 0.86 * falling), h * 0.6);
    for (let i = 0; i < 45; i++) {
      const progress = (t * (0.38 + i % 6 * 0.09) + i * 0.145) % 1;
      const x = ((i * 53 % 101) / 101) * w + Math.sin(t * 3 + i) * h * 0.019;
      const y = h - progress * h * (0.35 + falling * 0.53);
      const block = Math.max(4, Math.round(h * (0.009 + i % 5 * 0.006)));
      const opacity = (1 - progress) * (0.5 + falling * 0.42);
      for (let row = 0; row < 5; row++) {
        const width = block * (1 + row * 0.49);
        const lean = Math.sin(t * 8 + i + row) * block * 0.6;
        g.fillStyle(row < 2 ? 0x739e3b : row < 4 ? 0xa4ce52 : 0xd0e582, opacity)
          .fillRect(Math.round(x + lean - width / 2), Math.round(y + row * block * 0.75), width, block);
      }
    }
    g.fillStyle(0x080d06, smooth((t - 2.75) / 1.35) * 0.96).fillRect(0, 0, w, h);
  }

  renderSlams() {
    const { ink: g, width: w, height: h, age: t } = this;
    const grab = smooth((t - 0.15) / 0.64);
    let lift = smooth((t - 0.65) / 0.65);
    let impact = 0;
    for (let i = 0; i < IMPACTS.length; i++) {
      const at = IMPACTS[i];
      if (t >= at - 0.36) lift = 1 - smooth((t - (at - 0.36)) / 0.36);
      if (t >= at) {
        impact = 1 - smooth((t - at) / 0.29);
        if (i < IMPACTS.length - 1) lift = smooth((t - at - 0.16) / 0.42);
      }
    }
    const horizon = h * (0.47 - lift * 0.29 - impact * 0.21);
    this.renderRoad(horizon, w * (0.5 + impact * 0.16), 0x180e0d);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 24; i++) {
        const u = i / 23;
        const x = w * (0.5 + side * (0.59 - grab * u * 0.47));
        const y = h * (0.35 - lift * 0.20 + u * u * 0.47 + impact * 0.17);
        const size = h * (0.16 + u * 0.08);
        g.fillStyle(i % 5 === 0 ? 0x74453a : 0x492722)
          .fillRect(Math.round(x - size / 2), Math.round(y), size, size * 0.68);
        if (i >= 21) {
          g.fillStyle(0x986454).fillRect(Math.round(x), Math.round(y + size * 0.3), size * 0.2, size * 0.36);
        }
      }
    }
    if (impact > 0) {
      for (let i = 0; i < 28; i++) {
        const x = w * (0.5 + Math.cos(i * 2.4) * (0.18 + (1 - impact) * 0.24));
        const y = h * (0.72 + Math.sin(i * 2.4) * (0.11 + (1 - impact) * 0.26));
        g.fillStyle(i % 3 ? 0x752a24 : 0x584431, impact * 0.81).fillRect(x, y, 4 + i % 7, 4 + i % 4);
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
