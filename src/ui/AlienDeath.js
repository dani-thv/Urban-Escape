import { drawAlien, drawAlienGrip, drawFire, drawMaulerFist, drawWingTalons } from './AlienArt.js';

const SLAMS = [2070, 3030, 3820];
const COCOON_BITE = 2660;
const COCOON_IMPACTS = [COCOON_BITE];
export const ALIEN_DEATHS = {
  mauler: { title: 'TE APLASTARON', end: 5070,
    cues: [[110, 'mauler'], [1450, 'punch'], [SLAMS[0], 'slam'], [2140, 'weaponDrop'],
      [SLAMS[1], 'slam'], [SLAMS[2], 'crack']] },
  cocoon: { title: 'EL CAPULLO SE ABRIÓ', end: 3760,
    cues: [[120, 'cocoon'], [850, 'strain'], [1620, 'strain'], [2110, 'release'], [COCOON_BITE, 'bite']] },
  ember: { title: 'LAS LLAMAS TE ALCANZARON', end: 3900,
    cues: [[50, 'ignite'], [580, 'scream'], [1770, 'scream'], [2450, 'ignite']] },
  wing: { title: 'TE SOLTARON DESDE EL CIELO', end: 4300,
    cues: [[40, 'wing'], [1010, 'wing'], [2270, 'fall'], [3260, 'drop']] }
};

const unit = value => Math.max(0, Math.min(1, value));
const ease = value => { const t = unit(value); return t * t * (3 - 2 * t); };
const BUILDINGS = [0.18, 0.29, 0.24, 0.39, 0.22, 0.33, 0.27, 0.21, 0.34, 0.19];

export class AlienDeath {
  constructor(scene, { reason, weapon, golden, screenShake }) {
    this.id = reason;
    this.weapon = weapon;
    this.golden = golden;
    this.screenShake = screenShake;
    this.length = ALIEN_DEATHS[reason].end;
    this.age = 0;
    this.ink = scene.add.graphics().setDepth(50);
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.draw();
  }

  update(delta) {
    if (!this.width || this.age >= this.length) return;
    this.age = Math.min(this.length, this.age + delta);
    this.draw();
  }

  street(horizon, altitude, rush, hot = false) {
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

  droppedWeapon(px) {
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

  bloodOnLens(px, impacts = SLAMS, originY = 0.70, drops = 13) {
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
      drawAlien(g, 'mauler', w * 0.5, h * (0.76 + lift * 0.16), Math.round(px * (5.8 - lift * 2.8)), time, 1, lift);
      this.droppedWeapon(Math.max(3, Math.round(px * (1.8 - lift * 0.6))));
      for (const side of [-1, 1]) {
        drawMaulerFist(g, w * (0.5 + side * 0.53), h * (0.94 - lift * 0.23),
          w * (0.5 + side * (0.27 - 0.10 * lift)), h * (0.65 - lift * 0.21), px * 3, side);
      }
      this.bloodOnLens(px);
    } else if (this.id === 'cocoon') {
      g.fillStyle(0x151214, 1).fillRect(0, 0, w, h);
      const open = ease((age - 1960) / 420);
      const reveal = ease((open - 0.19) / 0.71);
      const lunge = ease((age - (COCOON_BITE - 185)) / 185);
      const snap = ease((age - COCOON_BITE) / 90);
      if (reveal > 0) {
        drawAlien(g, 'cocoon', w * 0.5, h * (0.83 + lunge * 0.39),
          Math.round(px * (3.6 + 4.1 * lunge)), time, reveal);
      }
      if (lunge > 0) {
        const jaw = Math.floor(w * 0.23 * lunge);
        const upper = h * (0.40 + snap * 0.11);
        const lower = upper + h * (0.27 - snap * 0.25) * lunge;
        g.fillStyle(0x140e13, 1).fillRect(w * 0.5 - jaw, upper, jaw * 2, lower - upper);
        for (let i = -4; i <= 4; i++) {
          const tooth = w * 0.5 + jaw * i / 5;
          const toothLength = px * (5 - Math.abs(i % 3)) * lunge;
          g.fillStyle(0xa08d75, 0.87).fillRect(tooth, upper, px * 2, toothLength);
          g.fillStyle(0x796451, 0.93).fillRect(tooth + px, lower - toothLength * 0.7, px * 2, toothLength * 0.7);
        }
      }
      drawAlienGrip(g, 'cocoon', w, h, time, 1.34 - open * 1.19 + snap * 0.48);
      this.bloodOnLens(px, COCOON_IMPACTS, 0.59, 28);
    } else if (this.id === 'ember') {
      const spread = ease(age / 2100);
      const collapse = ease((age - 2340) / 510);
      this.street(h * (0.46 - spread * 0.13 - collapse * 0.21), 0, spread * 0.7, true);
      drawAlien(g, 'ember', w * 0.53, h * (0.72 - collapse * 0.13), px * 4, time, 0.95);
      for (const side of [-1, 1]) {
        const x = w * (0.5 + side * (0.20 - spread * 0.07));
        const y = h * (0.67 - spread * 0.17 + collapse * 0.29 + Math.sin(time * 6 + side) * 0.03);
        g.fillStyle(0x322124, 1).fillRect(x - px * 3, y + px * 6, px * 7, h - y);
        g.fillStyle(0x75513e, 1).fillRect(x - px * 4, y, px * 8, px * 8);
        for (let i = 0; i < 4; i++) {
          g.fillStyle(spread > 0.8 ? 0x3a2728 : 0x91644e, 1)
            .fillRect(x + (i - 2) * 2 * px, y - px * (2 + i % 3), px, px * 5);
        }
        drawFire(g, x, y - 2 * px, Math.max(px, Math.round(px * (1 + spread * 2))), time + side, spread);
      }
      for (let i = 0; i < 32; i++) {
        const x = ((i * 0.381966) % 1) * w;
        const rise = ((time * (0.21 + i % 5 * 0.04) + i * 0.237) % 1) * spread;
        drawFire(g, Math.round(x), Math.round(h * (1 - rise * 0.77)), px * (2 + i % 3), time + i * 0.14,
          0.48 + spread * 0.36);
      }
    } else {
      const lift = ease(age / 1830);
      const fall = unit((age - 2260) / 1000);
      const rush = fall ** 3;
      this.street(h * (0.44 + lift * 0.36 - rush * 0.67), lift * (1 - fall), rush * 2);
      if (fall < 0.36) {
        const retreat = ease(fall / 0.36);
        drawAlien(g, 'wing', w * 0.5, h * (0.51 - retreat * 0.64), Math.round(px * (4.7 - retreat * 2)), time, 1);
        if (fall === 0) drawWingTalons(g, w, h, time, 0.74 + lift * 0.25);
      }
      for (let i = 0; i < 13; i++) {
        const x = w * ((i * 0.381966) % 1);
        const y = h * ((time * (0.6 + rush) + i * 0.213) % 1);
        g.fillStyle(0xa09586, lift * (0.09 + rush * 0.24)).fillRect(x, y, px, px * (3 + rush * 12));
      }
    }
    const fade = ease((age - (this.length - 860)) / 640);
    g.fillStyle(0x100d0f, fade).fillRect(0, 0, w, h);
  }
}
