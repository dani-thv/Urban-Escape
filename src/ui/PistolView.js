import { settings, keyLabel } from '../config/Settings.js';
import { PISTOL_CAPACITY } from '../systems/Pistol.js';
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
    if (this.displayedRounds !== pistol.rounds || this.displayedReserve !== pistol.reserve) {
      this.displayedRounds = pistol.rounds;
      this.displayedReserve = pistol.reserve;
      meter.clear();
      meter.fillStyle(0x11110f, 0.92).fillRect(16, 79, 198, 27);
      this.drawSprite(meter, ICON, 26, 81, 1.65);
      for (let i = 0; i < PISTOL_CAPACITY; i++) {
        meter.fillStyle(i < pistol.rounds ? 0xc5a46f : 0x564a3d, 1);
        meter.fillRect(67 + i * 12, 88, 7, 10);
      }
      this.reserve.setText(`/ ${pistol.reserve}`);
    }
    this.tip.setPosition(w / 2, 125).setVisible(!underground && showTip);
    if (this.tip.visible) {
      const fire = keyLabel(settings.getBindings('fire').find(Boolean));
      const reload = keyLabel(settings.getBindings('reload').find(Boolean));
      const message = `DISPARA A LOS TABLONES [${fire}]   RECARGA [${reload}]`;
      if (message !== this.tip.text) this.tip.setText(message);
    }

    weapon.clear();
    this.echoes.clear();
    if (underground || pistol.pose === 'hidden') return;
    const progress = pistol.duration ? 1 - pistol.remaining / pistol.duration : 0;
    const size = Math.max(4, Math.min(14, Math.round(Math.min(w, h) / 75)));
    let x = w / 2 - 8 * size;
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
        y -= (1 - progress) ** 2 * 2.5 * size;
        angle = -(1 - progress) * 0.08;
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
        this.drawSprite(this.echoes, FIRST_PERSON, x - direction * i * (size + Math.abs(sway)), y + i * size, size,
          sande * (0.23 - i * 0.045), true);
      }
    }
    if (pistol.pose === 'reload' && progress >= 0.12 && progress < 0.88) {
      this.drawReload(weapon, progress, size);
    } else {
      this.drawSprite(weapon, FIRST_PERSON, -8 * size, -12 * size, size);
    }
    if (pistol.pose === 'recoil' && progress < 0.29 && settings.get('flashes')) {
      weapon.fillStyle(0xbe955c, 0.9).fillRect(-size, -16 * size, 2 * size, 4 * size);
      weapon.fillStyle(0xd7be8d, 0.9).fillRect(-3 * size, -14 * size, 6 * size, size);
    }
    if (pistol.pose === 'recoil') {
      weapon.fillStyle(0x9a764d, 1 - progress);
      weapon.fillRect(Math.round((4 + progress * 12) * size), Math.round((-8 - Math.sin(progress * Math.PI) * 5) * size), size, size / 2);
    }
  }

  drawReload(graphics, progress, size) {
    const ejecting = progress < 0.34;
    const inserting = progress >= 0.40 && progress < 0.79;
    if (ejecting || inserting) {
      const motion = ejecting ? (progress - 0.12) / 0.22 : (progress - 0.40) / 0.39;
      const clearance = ejecting ? motion ** 2 : 1 - motion;
      const x = Math.round((-2.7 + clearance * (ejecting ? 1.5 : 4)) * size);
      const y = Math.round((-6 + clearance * 10) * size);
      graphics.fillStyle(0x1b1916, 1).fillRect(x, y, 2 * size, 4 * size);
      graphics.fillStyle(0x877866, 1).fillRect(x, y + size, 0.55 * size, 3 * size);
      graphics.fillStyle(ejecting ? 0x514638 : 0xb59158, 1).fillRect(x, y, 1.6 * size, 0.7 * size);
      if (inserting) {
        const handY = y + 2.3 * size;
        graphics.fillStyle(COLORS.s, 1).fillRect(x + size, handY + size, 4 * size, 9 * size);
        graphics.fillStyle(COLORS.a, 1).fillRect(x + size, handY, 3 * size, 2 * size);
      }
    }
    this.drawSprite(graphics, RELOAD_PISTOL, -8 * size, -12 * size, size);
  }

  drawSprite(graphics, sprite, x, y, size, alpha = 1, echo = false) {
    const palette = this.pistol.golden ? GOLD : COLORS;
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
