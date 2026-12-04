import { settings, keyLabel } from '../config/Settings.js';
import { SHOTGUN_READY, SHOTGUN_OPEN_STOCK, SHOTGUN_HINGE_FRAMES } from './ShotgunArt.js';
import { FONT, MENU_TONES } from './UiKit.js';

const ICON = [
  '.......ddddd....', '......dhhhhhdd..', '.....dhcccccccd.',
  '.....dccccccccd.', '.....dddddddddd.', '......dcs...d...',
  '.....aaaddddd...', '....aaacs.......', '...aaasss.......',
  '..aaaass........', '.aaaass.........', 'aaaass..........'
];
const FIRST_PERSON = [
  '......dddd......', '.....dhhhhd.....', '.....dccccd.....',
  '.....dccccd.....', '....ddccccdd....', '....dccccccd....',
  '...adddddddda...', '..aaasdccdsaaa..', '..aaasdccdsaaa..',
  '.aaaassddssaaaa.', 'aaaaassddssaaaaa', 'aaaasssddsssaaaa',
  'aaasss....sssaaa', 'aaass......ssaaa', 'aaass......ssaaa',
  'aaass......ssaaa'
];
const RELOAD_PISTOL = [
  '................', '.....dddddddddd.', '....dhhhhhhhhhhd',
  '....dccccccccccd', '....dddddddddddd', '.....dcss.ddd...',
  '.....dcsddd.....', '....adcsd.......', '...aadddd.......',
  '..aaas..........', '.aaass..........', 'aaass...........',
  'aaass...........', 'aaass...........', 'aaass...........',
  'aaass...........'
];
const COLORS = { d: 0x151310, h: 0x9b9181, c: 0x58554f, s: 0x4b3329, a: 0x745646 };
const GOLD = { ...COLORS, h: 0xd4ac66, c: 0x977035 };
const SMG = { ...COLORS, h: 0x7cbbb0, c: 0x377e77 };
const SHOTGUN = {
  d: 0x252521, h: 0xa9aa99, c: 0x6d6e63, r: 0x42453d,
  w: 0x573326, t: 0x86513a, u: 0xaa7551, b: 0x9f875e, s: COLORS.s, a: COLORS.a
};
const WEAPON_ART = {
  pistol: { icon: ICON, ready: FIRST_PERSON, recoil: 2.5, kick: 0.08 },
  smg: {
    palette: SMG, recoil: 1.65, kick: 0.05,
    icon: [
      '....ddddd.......', '...dhhhhdd......', '..dhccccccddddd.', '..dcccccccccccd.',
      '..ddddddddddddd.', '...dcaadcdcdd...', '...aaadddccd....', '..aaas..dccd....',
      '..aaas..dccd....', '.aaaass..ddd....'
    ],
    ready: [
      '.....dddddd.....', '....dhhhhhd.....', '....dcdcccd.....', '....dcdcccd.....',
      '...ddhhhhdd.....', '...dcccccccd....', '..adchhhhccda...', '..adccddcccda...',
      '.aadcccccccdaaa.', '.aasddccddssaaa.', 'aaassdccdsssaaaa', 'aaassddddsssaaaa',
      'aaass.dd..sssaaa', 'aaass.dd...ssaaa', 'aaass.dd...ssaaa', 'aaass......ssaaa',
      'aaass......ssaaa', 'aaass......ssaaa'
    ],
    reload: [
      '................', '....d...........', '...dhddd........', '..dhhhhcddddddd.',
      '..dcccccccccccd.', '..ddddddddddddd.', '...adcd.dccdd...', '..aadddddcd.....',
      '..aas..ddddd....', '.aaas...........', '.aass...........', 'aaass...........',
      'aaass...........', 'aaass...........', 'aaass...........', 'aaass...........'
    ]
  },
  shotgun: {
    palette: SHOTGUN, recoil: 4.5, kick: 0.18, offset: 1.5, muzzle: -1,
    pixelScale: 0.62, anchorX: 18, anchorY: 27,
    icon: [
      '........hhhhhhd.', '.....dddhcccccd.', '....dhhdhrrrrrd.', '..wwdccccccdddd.',
      '.wttwddttwdd....', 'wttw..d.........', 'wwwd............', 'dd..............'
    ],
    ready: SHOTGUN_READY
  }
};

export class PistolView {
  constructor(scene, pistol) {
    this.pistol = pistol;
    this.weapon = scene.add.graphics().setDepth(12);
    this.echoes = scene.add.graphics().setDepth(11);
    this.meter = scene.add.graphics().setDepth(25);
    const style = { fontFamily: FONT, fontSize: '15px', color: MENU_TONES.STR.IVORY };
    this.reserve = scene.add.text(154, 92, '', style).setDepth(26).setOrigin(0, 0.5);
    this.tip = scene.add.text(0, 125, '', style).setDepth(26).setOrigin(0.5);
  }

  update(w, h, underground, showTip, sande, player) {
    const { pistol, meter, weapon } = this;
    const art = WEAPON_ART[pistol.id];
    if (this.displayedRounds !== pistol.rounds || this.displayedReserve !== pistol.reserve ||
        this.displayedWeapon !== pistol.id) {
      this.displayedRounds = pistol.rounds;
      this.displayedReserve = pistol.reserve;
      this.displayedWeapon = pistol.id;
      meter.clear();
      meter.fillStyle(0x11110f, 0.92).fillRect(16, 79, 198, 27);
      this.drawSprite(meter, art.icon, 26, 81, 1.65);
      const space = Math.min(12, Math.floor(81 / pistol.capacity));
      for (let i = 0; i < pistol.capacity; i++) {
        meter.fillStyle(i < pistol.rounds ? (art.palette?.h ?? 0xc5a46f) : 0x564a3d, 1);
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
    const pixel = Math.round(size * (art.pixelScale ?? 1));
    const spriteX = -(art.anchorX ?? 8) * pixel;
    const spriteY = -(art.anchorY ?? 12) * pixel;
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
          angle = Math.min(progress, 1 - progress) * -2;
        } else {
          x += size * 2;
          y -= size * 3;
          angle = -0.18;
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
      else this.drawReload(weapon, progress, size, art.reload ?? RELOAD_PISTOL);
    } else {
      this.drawSprite(weapon, art.ready, spriteX, spriteY, pixel);
    }
    if (pistol.pose === 'recoil' && progress < 0.35 && pistol.duration - pistol.remaining < 0.055 && settings.get('flashes')) {
      const spread = pistol.id === 'shotgun' ? 5 : pistol.id === 'smg' ? 2 : 3;
      const muzzle = art.muzzle ?? 0;
      weapon.fillStyle(0xbe955c, 0.9).fillRect((muzzle - 1) * size, spriteY - 4 * size, 2 * size, 4 * size);
      weapon.fillStyle(0xd7be8d, 0.9).fillRect((muzzle - spread) * size, spriteY - 2 * size, spread * 2 * size, size);
    }
    if (pistol.pose === 'recoil' && pistol.id !== 'shotgun') {
      weapon.fillStyle(0x9a764d, 1 - progress);
      weapon.fillRect(Math.round((4 + progress * 12) * size), Math.round((-8 - Math.sin(progress * Math.PI) * 5) * size), size, size / 2);
    }
  }

  drawReload(graphics, progress, size, sprite) {
    const smg = this.pistol.id === 'smg';
    const ejecting = progress < 0.34;
    const inserting = progress >= 0.40 && progress < 0.79;
    if (ejecting || inserting) {
      const motion = ejecting ? (progress - 0.12) / 0.22 : (progress - 0.40) / 0.39;
      const clearance = ejecting ? motion ** 2 : 1 - motion;
      const x = Math.round(((smg ? 0.1 : -2.7) + clearance * (ejecting ? 1.5 : 4)) * size);
      const y = Math.round((-6 + clearance * 10) * size);
      const length = (smg ? 6 : 4) * size;
      graphics.fillStyle(0x1b1916, 1).fillRect(x, y, 2 * size, length);
      graphics.fillStyle(smg ? SMG.c : 0x877866, 1).fillRect(x, y + size, 0.55 * size, length - size);
      graphics.fillStyle(ejecting ? 0x514638 : 0xb59158, 1).fillRect(x, y, 1.6 * size, 0.7 * size);
      if (inserting) {
        const handY = y + 2.3 * size;
        graphics.fillStyle(COLORS.s, 1).fillRect(x + size, handY + size, 4 * size, 9 * size);
        graphics.fillStyle(COLORS.a, 1).fillRect(x + size, handY, 3 * size, 2 * size);
      }
    }
    this.drawSprite(graphics, sprite, -8 * size, -12 * size, size);
    if (smg && progress >= 0.76) {
      const pull = Math.sin((progress - 0.76) / 0.12 * Math.PI);
      const x = Math.round((2 - pull * 2.5) * size);
      graphics.fillStyle(SMG.h, 1).fillRect(x, -8.5 * size, 2 * size, Math.max(1, size / 2));
      graphics.fillStyle(COLORS.a, 1).fillRect(x + size, -10 * size, 2 * size, 1.5 * size);
    }
  }

  drawShotgunReload(graphics, progress, pixel, left, top) {
    const open = Math.max(0, Math.min(1, (progress - 0.12) / 0.17, (0.88 - progress) / 0.14));
    const frame = Math.round(open * (SHOTGUN_HINGE_FRAMES.length - 1));
    this.drawSprite(graphics, SHOTGUN_HINGE_FRAMES[frame], left, top, pixel);
    this.drawSprite(graphics, SHOTGUN_OPEN_STOCK, left, top, pixel);
    const eject = progress >= 0.25 && progress < 0.45;
    const insert = progress >= 0.45 && progress < 0.84;
    if (!eject && !insert) return;
    const emptyChambers = this.pistol.capacity - this.pistol.rounds;
    const shells = eject ? emptyChambers : Math.min(emptyChambers, this.pistol.reserve);
    for (let i = 0; i < shells; i++) {
      const travel = Math.max(0, Math.min(1, (progress - (eject ? 0.25 : 0.45) - i * 0.04) / (eject ? 0.14 : 0.24)));
      if (eject && travel === 1) continue;
      const dx = eject ? travel * (i ? -10 : -14) : (1 - travel) * 15;
      const dy = eject ? -Math.sin(travel * Math.PI * 0.75) * 14 : (1 - travel) * 14;
      const x = Math.round(left + (15 + i * 5 + dx) * pixel);
      const y = Math.round(top + (14 + dy) * pixel);
      if (insert && travel < 0.95) {
        graphics.fillStyle(COLORS.s, 1).fillRect(x + 3 * pixel, y + 4 * pixel, 6 * pixel, 18 * pixel);
        graphics.fillStyle(COLORS.a, 1).fillRect(x + 2 * pixel, y + 2 * pixel, 5 * pixel, 5 * pixel);
        graphics.fillRect(x + 4 * pixel, y + 7 * pixel, 4 * pixel, 15 * pixel);
      }
      const length = insert ? 3 + Math.round((1 - travel) * 4) : 7;
      graphics.fillStyle(0x813e37, 1).fillRect(x, y, 3 * pixel, length * pixel);
      graphics.fillStyle(0xb65f50, 1).fillRect(x, y, pixel, (length - 1) * pixel);
      graphics.fillStyle(0xbb955a, 1).fillRect(x, y + (length - 1) * pixel, 3 * pixel, pixel);
    }
  }

  drawSprite(graphics, sprite, x, y, size, alpha = 1, echo = false) {
    const palette = WEAPON_ART[this.pistol.id].palette ?? (this.pistol.golden ? GOLD : COLORS);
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
