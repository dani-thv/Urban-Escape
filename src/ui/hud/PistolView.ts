import type Phaser from 'phaser';
import type { PlayerState } from '@entities/PlayerState';
import type { Pistol } from '@systems/combat/Pistol';
import { settings, keyLabel } from '@config/Settings';
import { SHOTGUN_READY, SHOTGUN_OPEN_STOCK, SHOTGUN_HINGE_FRAMES } from '@ui/art/ShotgunArt';
import {
  PISTOL_ICON, PISTOL_READY, PISTOL_RELOAD_OPEN, PISTOL_RELOAD_CLOSED,
  UZI_ICON, UZI_READY, UZI_RELOAD
} from '@ui/art/WeaponArt';
import { FONT, MENU_TONES } from '@ui/common/UiKit';

const HANDS = { s: 0x4b3329, a: 0x745646, k: 0x916e5b };
const COLORS = {
  d: 0x1c1b18, h: 0xa8a596, c: 0x6c6b61, r: 0x42433c,
  m: 0x2c2c28, b: 0xc29e5c, w: 0x4f3427, t: 0x76503c, ...HANDS
};
const GOLD = {
  ...COLORS, h: 0xe3c278, c: 0xb18940, r: 0x735424,
  b: 0xf4dca0, w: 0x43271d, t: 0x693e2d
};
const SMG = {
  d: 0x1c1b18, h: 0x7cbbb0, c: 0x377e77, r: 0x214f4b,
  m: 0x222625, b: 0xb89658, w: 0x2b3e3c, t: 0x3d5c58, ...HANDS
};
const SHOTGUN = {
  d: 0x1c1b18, h: 0xa9aa99, c: 0x6d6e63, r: 0x42453d,
  w: 0x573326, t: 0x86513a, u: 0xaa7551, b: 0x9f875e, ...HANDS
};

type Palette = Partial<Record<string, number>>;
interface WeaponArt {
  icon: readonly string[];
  ready: readonly string[];
  palette?: Palette;
  recoil: number;
  kick: number;
  offset?: number;
  muzzle?: number;
  muzzleY?: number;
  pixelScale: number;
  anchorX: number;
  anchorY: number;
}

const WEAPON_ART: Record<Pistol['id'], WeaponArt> = {
  pistol: {
    icon: PISTOL_ICON, ready: PISTOL_READY,
    recoil: 1.8, kick: 0.08, muzzle: 0, muzzleY: 5,
    pixelScale: 0.62, anchorX: 18, anchorY: 24
  },
  smg: {
    palette: SMG, icon: UZI_ICON, ready: UZI_READY,
    recoil: 1.35, kick: 0.05, muzzle: 0, muzzleY: 2,
    pixelScale: 0.62, anchorX: 18, anchorY: 24
  },
  shotgun: {
    palette: SHOTGUN, recoil: 2.0, kick: 0.12, offset: 0, muzzle: 0, muzzleY: 2,
    pixelScale: 0.62, anchorX: 18, anchorY: 24,
    icon: [
      '........hhhhhhd.', '.....dddhcccccd.', '....dhhdhrrrrrd.', '..wwdccccccdddd.',
      '.wttwddttwdd....', 'wttw..d.........', 'wwwd............', 'dd..............'
    ],
    ready: SHOTGUN_READY
  }
};

export class PistolView {
  declare pistol: Pistol;
  declare weapon: Phaser.GameObjects.Graphics;
  declare echoes: Phaser.GameObjects.Graphics;
  declare meter: Phaser.GameObjects.Graphics;
  declare reserve: Phaser.GameObjects.Text;
  declare tip: Phaser.GameObjects.Text;
  declare displayedRounds: number | undefined;
  declare displayedReserve: number | undefined;
  declare displayedWeapon: Pistol['id'] | undefined;

  constructor(scene: Phaser.Scene, pistol: Pistol) {
    this.pistol = pistol;
    this.weapon = scene.add.graphics().setDepth(12);
    this.echoes = scene.add.graphics().setDepth(11);
    this.meter = scene.add.graphics().setDepth(25);
    const style = { fontFamily: FONT, fontSize: '15px', color: MENU_TONES.STR.IVORY };
    this.reserve = scene.add.text(154, 92, '', style).setDepth(26).setOrigin(0, 0.5);
    this.tip = scene.add.text(0, 125, '', style).setDepth(26).setOrigin(0.5);
  }

  update(w: number, h: number, underground: boolean, showTip: boolean, sande: number, player?: PlayerState) {
    const { pistol, meter, weapon } = this;
    const art = WEAPON_ART[pistol.id];
    if (this.displayedRounds !== pistol.rounds || this.displayedReserve !== pistol.reserve ||
        this.displayedWeapon !== pistol.id) {
      this.displayedRounds = pistol.rounds;
      this.displayedReserve = pistol.reserve;
      this.displayedWeapon = pistol.id;
      meter.clear();
      meter.fillStyle(0x11110f, 0.92).fillRect(16, 79, 198, 27);
      this.drawSprite(meter, art.icon, 26, 82, 1.65);
      const space = Math.min(12, Math.floor(81 / pistol.capacity));
      for (let i = 0; i < pistol.capacity; i++) {
        meter.fillStyle(i < pistol.rounds ? (art.palette?.h ?? (pistol.golden ? GOLD.h : 0xc5a46f)) : 0x564a3d, 1);
        meter.fillRect(67 + i * space, 88, space - 4, 10);
      }
      this.reserve.setText(`/ ${pistol.reserve}`);
    }
    this.tip.setPosition(w / 2, 125).setVisible(!underground && showTip);
    if (this.tip.visible) {
      const fire = keyLabel(settings.getBindings('fire').find(Boolean));
      const reload = keyLabel(settings.getBindings('reload').find(Boolean));
      const message = pistol.id === 'smg' ? `MANTÉN [${fire}] PARA DISPARAR   [${reload}] RECARGAR` :
        pistol.id === 'shotgun' ? `ACÉRCATE A LOS TABLONES [${fire}]   [${reload}] RECARGAR` :
        `DISPARA A LOS TABLONES [${fire}]   RECARGA [${reload}]`;
      if (message !== this.tip.text) this.tip.setText(message);
    }

    weapon.clear();
    this.echoes.clear();
    if (underground || pistol.pose === 'hidden') return;
    const progress = pistol.duration ? 1 - pistol.remaining / pistol.duration : 0;
    const size = Math.max(4, Math.min(14, Math.round(Math.min(w, h) / 75)));
    const pixel = Math.round(size * art.pixelScale);
    const spriteX = -art.anchorX * pixel;
    const spriteY = -art.anchorY * pixel;
    let x = w / 2 - (8 - (art.offset ?? 0)) * size;
    let y = h - 12 * size;
    let angle = 0;
    const sway = player ? (player.targetPlayerX - player.playerX) / 16 : 0;
    x += sway * sande;
    switch (pistol.pose) {
      case 'draw':
        y += (1 - progress) ** 2 * 13 * size;
        angle = (1 - progress) * 0.26;
        break;
      case 'holster':
        y += progress ** 2 * 13 * size;
        angle = progress * 0.23;
        break;
      case 'recoil':
        y -= (1 - progress) ** 2 * art.recoil * size;
        angle = -(1 - progress) * art.kick;
        break;
      case 'reload':
        if (progress < 0.12 || progress >= 0.88) {
          angle = Math.min(progress, 1 - progress) * -1.6;
        } else {
          x += size * 1.4;
          y -= size * 1.8;
          angle = pistol.id === 'shotgun' ? -0.14 : -0.16;
          // Crisp forward jolt when pistol slide snaps closed or Uzi bolt slams
          if (pistol.id !== 'shotgun' && progress >= 0.74 && progress < 0.84) {
            const jolt = Math.sin((progress - 0.74) / 0.10 * Math.PI);
            y += jolt * size * 0.9;
            angle += jolt * 0.05;
          }
        }
        break;
    }
    weapon.setPosition(Math.round(x + 8 * size), Math.round(y + 12 * size)).setRotation(angle);
    if (sande > 0.08) {
      const direction = sway < 0 ? -1 : 1;
      for (let i = 2; i >= 1; i--) {
        this.drawSprite(this.echoes, art.ready, x + 8 * size + spriteX - direction * i * (size + Math.abs(sway)),
          y + 12 * size + spriteY + i * size, pixel,
          sande * (0.23 - i * 0.045), true);
      }
    }
    if (pistol.pose === 'reload' && progress >= 0.12 && progress < 0.88) {
      if (pistol.id === 'shotgun') this.drawShotgunReload(weapon, progress, pixel, spriteX, spriteY);
      else if (pistol.id === 'smg') this.drawUziReload(weapon, progress, pixel, spriteX, spriteY);
      else this.drawPistolReload(weapon, progress, pixel, spriteX, spriteY);
    } else {
      this.drawSprite(weapon, art.ready, spriteX, spriteY, pixel);
    }
    if (pistol.pose === 'recoil' && progress < 0.35 && pistol.duration - pistol.remaining < 0.055 && settings.get('flashes')) {
      const spread = pistol.id === 'shotgun' ? 5 : pistol.id === 'smg' ? 2.5 : 3;
      const muzzle = art.muzzle ?? 0;
      const flashBaseY = spriteY + (art.muzzleY ?? 0) * pixel;
      weapon.fillStyle(0xbe955c, 0.9).fillRect((muzzle - 1) * size, flashBaseY - 4 * size, 2 * size, 4 * size);
      weapon.fillStyle(0xd7be8d, 0.9).fillRect((muzzle - spread) * size, flashBaseY - 2 * size, spread * 2 * size, size);
    }
    if (pistol.pose === 'recoil' && pistol.id !== 'shotgun') {
      weapon.fillStyle(0xb59155, 1 - progress);
      weapon.fillRect(Math.round((3.5 + progress * 11) * size), Math.round((-8.5 - Math.sin(progress * Math.PI) * 4.5) * size), size, size / 2);
    }
  }

  drawPistolReload(graphics: Phaser.GameObjects.Graphics, progress: number, pixel: number, left: number, top: number) {
    const pal = this.pistol.golden ? GOLD : COLORS;
    const ejecting = progress < 0.35;
    const inserting = progress >= 0.38 && progress < 0.74;
    const slideClosed = progress >= 0.74;

    // Magazine drawn behind grip so it slides cleanly out/into the magwell
    if (ejecting || inserting) {
      const motion = ejecting ? (progress - 0.12) / 0.23 : (progress - 0.38) / 0.36;
      const travel = ejecting ? motion ** 1.8 : 1 - Math.min(1, motion);
      const mx = Math.round(left + (11 + travel * (ejecting ? -2 : 5)) * pixel);
      const my = Math.round(top + (19 + travel * 16) * pixel);
      // Detailed magazine body (outline, gunmetal body, highlight edge, baseplate, top brass round)
      graphics.fillStyle(pal.d, 1).fillRect(mx - pixel, my - pixel, 6 * pixel, 11 * pixel);
      graphics.fillStyle(pal.r, 1).fillRect(mx, my, 4 * pixel, 9 * pixel);
      graphics.fillStyle(pal.c, 1).fillRect(mx, my, 2 * pixel, 8 * pixel);
      graphics.fillStyle(pal.m, 1).fillRect(mx - pixel, my + 8 * pixel, 6 * pixel, 2 * pixel);
      if (!ejecting) {
        graphics.fillStyle(pal.b, 1).fillRect(mx, my - pixel, 3 * pixel, 2 * pixel);
      }
      // Left hand pushing the fresh magazine up into the grip
      if (inserting) {
        const hx = mx + 2 * pixel;
        const hy = my + 5 * pixel;
        graphics.fillStyle(pal.d, 1).fillRect(hx - pixel, hy - pixel, 6 * pixel, 16 * pixel);
        graphics.fillStyle(HANDS.s, 1).fillRect(hx, hy, 4 * pixel, 14 * pixel);
        graphics.fillStyle(HANDS.a, 1).fillRect(hx, hy, 3 * pixel, 13 * pixel);
        graphics.fillStyle(HANDS.k, 1).fillRect(hx, hy, 2 * pixel, 3 * pixel);
      }
    }

    // Pistol body: slide locked open during mag swap, snaps closed at 0.74
    this.drawSprite(graphics, slideClosed ? PISTOL_RELOAD_CLOSED : PISTOL_RELOAD_OPEN, left, top, pixel);
  }

  drawUziReload(graphics: Phaser.GameObjects.Graphics, progress: number, pixel: number, left: number, top: number) {
    const ejecting = progress < 0.34;
    const inserting = progress >= 0.38 && progress < 0.72;
    const racking = progress >= 0.72;

    // Long Uzi stick magazine drops/inserts straight from the center pistol grip
    if (ejecting || inserting) {
      const motion = ejecting ? (progress - 0.12) / 0.22 : (progress - 0.38) / 0.34;
      const travel = ejecting ? motion ** 1.8 : 1 - Math.min(1, motion);
      const mx = Math.round(left + (17 + travel * (ejecting ? 0.5 : 4)) * pixel);
      const my = Math.round(top + (20 + travel * 16) * pixel);
      // Long straight Uzi stick mag
      graphics.fillStyle(SMG.d, 1).fillRect(mx - pixel, my - pixel, 6 * pixel, 15 * pixel);
      graphics.fillStyle(SMG.r, 1).fillRect(mx, my, 4 * pixel, 13 * pixel);
      graphics.fillStyle(SMG.c, 1).fillRect(mx, my + pixel, 2 * pixel, 11 * pixel);
      graphics.fillStyle(SMG.m, 1).fillRect(mx - pixel, my + 12 * pixel, 6 * pixel, 2 * pixel);
      if (!ejecting) {
        graphics.fillStyle(SMG.b, 1).fillRect(mx, my - pixel, 3 * pixel, 2 * pixel);
      }
      // Left hand guiding the long stick mag in
      if (inserting) {
        const hx = mx + 2 * pixel;
        const hy = my + 6 * pixel;
        graphics.fillStyle(SMG.d, 1).fillRect(hx - pixel, hy - pixel, 6 * pixel, 16 * pixel);
        graphics.fillStyle(HANDS.s, 1).fillRect(hx, hy, 4 * pixel, 14 * pixel);
        graphics.fillStyle(HANDS.a, 1).fillRect(hx, hy, 3 * pixel, 13 * pixel);
        graphics.fillStyle(HANDS.k, 1).fillRect(hx, hy, 2 * pixel, 3 * pixel);
      }
    }

    // Uzi side profile
    this.drawSprite(graphics, UZI_RELOAD, left, top, pixel);

    // Top-mounted Uzi charging handle (slides back & forward when racking at 0.72-0.88)
    const pull = racking ? Math.sin((progress - 0.72) / 0.16 * Math.PI) : 0;
    const knobX = Math.round(left + (16 - pull * 6) * pixel);
    const knobY = Math.round(top + 5 * pixel);
    graphics.fillStyle(SMG.d, 1).fillRect(knobX - pixel, knobY - pixel, 6 * pixel, 3 * pixel);
    graphics.fillStyle(SMG.h, 1).fillRect(knobX, knobY, 4 * pixel, pixel);
    graphics.fillStyle(SMG.c, 1).fillRect(knobX + pixel, knobY + pixel, 2 * pixel, pixel);

    // Left hand grabbing and racking the top charging handle
    if (racking) {
      const hx = knobX + 2 * pixel;
      const hy = knobY - 3 * pixel;
      graphics.fillStyle(SMG.d, 1).fillRect(hx - pixel, hy - pixel, 6 * pixel, 6 * pixel);
      graphics.fillStyle(HANDS.s, 1).fillRect(hx, hy, 4 * pixel, 4 * pixel);
      graphics.fillStyle(HANDS.a, 1).fillRect(hx, hy, 3 * pixel, 3 * pixel);
      graphics.fillStyle(HANDS.k, 1).fillRect(hx, hy, 2 * pixel, 2 * pixel);
    }
  }

  drawShotgunReload(graphics: Phaser.GameObjects.Graphics, progress: number, pixel: number, left: number, top: number) {
    const open = Math.max(0, Math.min(1, (progress - 0.12) / 0.17, (0.88 - progress) / 0.14));
    const frame = Math.round(open * (SHOTGUN_HINGE_FRAMES.length - 1));
    this.drawSprite(graphics, SHOTGUN_HINGE_FRAMES[frame], left, top, pixel);
    this.drawSprite(graphics, SHOTGUN_OPEN_STOCK, left, top, pixel);
    const eject = progress >= 0.25 && progress < 0.45;
    const insert = progress >= 0.45 && progress < 0.84;
    if (!eject && !insert) return;
    const emptyChambers = this.pistol.capacity - this.pistol.rounds;
    const shells = eject ? emptyChambers : Math.min(emptyChambers, this.pistol.reserve);
    let handAnchorX: number | null = null;
    let handAnchorY: number | null = null;
    for (let i = 0; i < shells; i++) {
      const travel = Math.max(0, Math.min(1, (progress - (eject ? 0.25 : 0.45) - i * 0.04) / (eject ? 0.14 : 0.24)));
      if (eject && travel === 1) continue;
      const dx = eject ? travel * (i ? -10 : -14) : (1 - travel) * 15;
      const dy = eject ? -Math.sin(travel * Math.PI * 0.75) * 14 : (1 - travel) * 14;
      const x = Math.round(left + (15 + i * 5 + dx) * pixel);
      const y = Math.round(top + (14 + dy) * pixel);
      if (insert && travel < 0.95) {
        handAnchorX = x;
        handAnchorY = y;
      }
      const length = insert ? 3 + Math.round((1 - travel) * 4) : 7;
      // Crisp outlined shotgun shell matching Pistol/Uzi detail
      graphics.fillStyle(SHOTGUN.d, 1).fillRect(x - pixel, y - pixel, 5 * pixel, (length + 2) * pixel);
      graphics.fillStyle(0x813e37, 1).fillRect(x, y, 3 * pixel, length * pixel);
      graphics.fillStyle(0xb65f50, 1).fillRect(x, y, pixel, (length - 1) * pixel);
      graphics.fillStyle(0xbb955a, 1).fillRect(x, y + (length - 1) * pixel, 3 * pixel, pixel);
    }
    // Single cohesive outlined 3-tone hand inserting the shells (matches Pistol & Uzi hands)
    if (handAnchorX !== null && handAnchorY !== null) {
      const hx = handAnchorX + 2 * pixel;
      const hy = handAnchorY + 3 * pixel;
      graphics.fillStyle(SHOTGUN.d, 1).fillRect(hx - pixel, hy - pixel, 6 * pixel, 17 * pixel);
      graphics.fillStyle(HANDS.s, 1).fillRect(hx, hy, 4 * pixel, 15 * pixel);
      graphics.fillStyle(HANDS.a, 1).fillRect(hx, hy, 3 * pixel, 14 * pixel);
      graphics.fillStyle(HANDS.k, 1).fillRect(hx, hy, 2 * pixel, 3 * pixel);
    }
  }

  drawSprite(graphics: Phaser.GameObjects.Graphics, sprite: readonly string[], x: number, y: number, size: number, alpha = 1, echo = false) {
    const palette: Palette = WEAPON_ART[this.pistol.id].palette ?? (this.pistol.golden ? GOLD : COLORS);
    sprite.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const color = palette[row[c]];
        if (!color) continue;
        graphics.fillStyle(echo ? 0x8db18a : color, alpha);
        graphics.fillRect(Math.round(x + c * size), Math.round(y + r * size), Math.ceil(size), Math.ceil(size));
      }
    });
  }
}
