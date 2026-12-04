import Phaser from 'phaser';
import { AudioManager } from '../systems/AudioManager.js';
import { OFFER_SECONDS, TOOL_CARDS } from '../systems/RunUpgrades.js';
import { FONT, MENU_TONES, bindResize, createBackdrop, createComicButton, drawPanel } from '../ui/UiKit.js';
import { drawUpgradeIcon } from '../ui/UpgradeArt.js';
import { Achievements } from '../systems/Achievements.js';
import { Almanac } from '../systems/Almanac.js';

const CARD_WIDTH = 250;
const CARD_HEIGHT = 216;
const FIRE_CONFIRM_DELAY_SECONDS = 1;

export class RunOverlay extends Phaser.Scene {
  constructor() { super('RunOverlay'); }

  create({ upgrades, showStats, close, tutorial = false, onChosen = null }) {
    this.upgrades = upgrades;
    this.closeOverlay = close;
    this.closed = false;
    this.stats = showStats;
    this.tutorial = tutorial;
    this.onChosen = onChosen;
    this.audio = new AudioManager(this);
    this.unfocused = false;
    this.remaining = OFFER_SECONDS;
    this.selection = 1;
    this.cardAge = 0;
    this.scene.bringToTop();
    this.backdrop = createBackdrop(this, 0.73);
    this.root = this.add.container();
    this.frame = this.add.graphics();
    this.root.add(this.frame);
    this.heading = this.text(0, -175, this.stats ? 'ESTADÍSTICAS' : 'ELIGE UNA CARTA', 30);
    if (this.stats) this.buildStats();
    else this.buildOffer();

    const blur = () => { this.unfocused = true; };
    const focus = () => { this.unfocused = false; };
    this.game.events.on(Phaser.Core.Events.BLUR, blur);
    this.game.events.on(Phaser.Core.Events.FOCUS, focus);
    this.input.keyboard.on('keydown', this.onKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, blur);
      this.game.events.off(Phaser.Core.Events.FOCUS, focus);
      this.input.keyboard.off('keydown', this.onKey, this);
      this.audio.destroy();
    });
    bindResize(this, (w, h) => this.layout(w, h));
  }

  layout(w, h) {
    this.portrait = w / h < 1;
    const panelW = this.portrait ? 460 : 850;
    const panelH = this.portrait ? 700 : 432;
    const scale = Math.min((w - 32) / panelW, (h - 32) / panelH, this.portrait ? 3 : 1.16);
    this.backdrop.setSize(w, h);
    this.root.setPosition(w / 2, h / 2).setScale(scale);
    drawPanel(this.frame, 0, 0, panelW, panelH);
    this.heading.setY(this.portrait ? -306 : -175);
    if (this.stats) {
      this.renderStats();
    } else {
      this.timer.setY(this.portrait ? -258 : -132);
      this.offerButton.setY(this.portrait ? 305 : 167);
      this.cards.forEach((view, i) => {
        view.root.setPosition(this.portrait ? 0 : (i - 1) * 270,
          this.portrait ? ((i - 1) * 160 + 28) : 0);
        view.hit.setPosition(0, this.portrait ? 0 : 22).setSize(this.portrait ? 412 : CARD_WIDTH,
          this.portrait ? 146 : CARD_HEIGHT);
        view.hit.input.hitArea.setTo(0, 0, view.hit.width, view.hit.height);
        view.kind.setPosition(this.portrait ? 32 : 0, this.portrait ? -49 : -63);
        view.name.setPosition(this.portrait ? 32 : 0, this.portrait ? -18 : 32);
        view.description.setPosition(this.portrait ? 32 : 0, this.portrait ? 14 : 71)
          .setWordWrapWidth(this.portrait ? 240 : 218);
        view.key.setPosition(this.portrait ? 32 : 0, this.portrait ? 48 : 110);
      });
      this.renderCards();
    }
  }

  text(x, y, value, size, options = {}, parent = this.root) {
    const label = this.add.text(x, y, value, {
      fontFamily: FONT, fontSize: `${size}px`, color: MENU_TONES.STR.IVORY, align: 'center', ...options
    }).setOrigin(0.5).setResolution(2);
    parent.add(label);
    return label;
  }

  buildStats() {
    const { levels, tools, pistol, chase } = this.upgrades;
    this.figure = this.add.graphics();
    this.root.add(this.figure);
    const closeDamage = pistol.damageAt(0);
    const damage = pistol.profile.range ? `${closeDamage} cerca / ${pistol.damageAt(pistol.profile.range)} al límite` : closeDamage;
    const seconds = value => value.toFixed(2).replace('.', ',');
    const stats = [
      `Salud                 ${Math.ceil(chase.health)} HP`,
      `Velocidad en calle    +${levels.stride * 4} %`,
      `Daño por disparo      ${damage}`,
      `Intervalo de disparo  ${seconds(pistol.shotInterval)} s`,
      `Freno al disparar     −${(pistol.shotDrag * 100).toFixed(1).replace('.', ',')} %`,
      `Tiempo de recarga     ${seconds(pistol.reloadSeconds)} s`,
      `Daño recibido         ${levels.armor ? '−' : ''}${levels.armor * 8} %`,
      `Resistencia al fuego  ${Math.round(this.upgrades.fireResistance * 100)} %`,
      `${pistol.profile.name.padEnd(22)}${pistol.rounds}/${pistol.capacity} + ${pistol.reserve}/${pistol.reserveCapacity}`,
      `Suerte                ${Math.round(this.upgrades.luck * 100)} %`,
      `Rerolls restantes     ${this.upgrades.rerolls}`
    ];
    this.statsText = this.text(-178, -53, stats.join('\n'), 14, { align: 'left', lineSpacing: 5 }).setOrigin(0, 0.5);
    this.toolLabels = tools.map(tool => tool
      ? this.text(0, 0, `${TOOL_CARDS[tool.id].name}\nNivel ${tool.level}`, 13, { wordWrap: { width: 95 } })
      : null);
    this.statsExit = this.text(0, 177, '[TAB / ESC] Volver', 16);
  }

  renderStats() {
    const { figure, portrait } = this;
    figure.clear();
    drawUpgradeIcon(figure, 'body', portrait ? 0 : -287, portrait ? -176 : -9, portrait ? 10 : 12);
    this.statsText.setPosition(portrait ? -176 : -178, portrait ? 32 : -53);
    this.statsExit.setY(portrait ? 307 : 177);
    for (let i = 0; i < this.upgrades.tools.length; i++) {
      const x = portrait ? (i - 2) * 79 : -145 + i * 110;
      const y = portrait ? 177 : 73;
      const tool = this.upgrades.tools[i];
      figure.fillStyle(0x514634, 1).fillRect(x - 20, y - 20, 40, 40);
      figure.fillStyle(0x15130f, 1).fillRect(x - 19, y - 19, 38, 38);
      if (!tool) continue;
      drawUpgradeIcon(figure, tool.id, x, y, 4);
      this.toolLabels[i].setPosition(x, y + 48).setWordWrapWidth(portrait ? 74 : 96);
    }
  }

  buildOffer() {
    this.timer = this.text(0, -132, '', 17, {});
    this.timerBar = this.add.graphics();
    this.root.add(this.timerBar);
    this.cards = Array.from({ length: 3 }, (_, i) => {
      const root = this.add.container();
      this.root.add(root);
      const ink = this.add.graphics();
      root.add(ink);
      const hit = this.add.zone(0, 22, CARD_WIDTH, CARD_HEIGHT).setInteractive({ useHandCursor: true });
      root.add(hit);
      hit.on('pointerover', () => this.select(i));
      hit.on('pointerdown', () => this.choose(i));
      return {
        root, ink, hit,
        kind: this.text(0, -63, '', 14, { color: MENU_TONES.STR.AMBER }, root),
        name: this.text(0, 32, '', 19, {}, root),
        description: this.text(0, 71, '', 16, { wordWrap: { width: 218 } }, root),
        key: this.text(0, 110, `[${i + 1}]`, 14, {}, root)
      };
    });
    this.offerButton = createComicButton(this, 0, 167, '', null, () => this.reroll(), {
      width: 250, height: 38, fontSize: 15
    });
    this.root.add(this.offerButton);
    this.refreshOffer();
  }

  get offerCards() { return this.upgrades.offer.cards; }

  refreshOffer() {
    this.cardAge = 0;
    this.offerCards.forEach((card, i) => {
      const view = this.cards[i];
      view.kind.setText(card.level ? `${card.kind} · Nivel ${card.level}` : card.kind);
      view.name.setText(card.name);
      view.description.setText(card.details);
    });
    this.offerButton.setLabel(`[R] Rerolls restantes  ${this.upgrades.rerolls}`);
    this.renderCards();
  }

  renderCards() {
    const width = this.portrait ? 412 : CARD_WIDTH;
    const height = this.portrait ? 146 : CARD_HEIGHT;
    const top = this.portrait ? -73 : -86;
    const cards = this.offerCards;
    this.cards.forEach(({ ink }, i) => {
      const selected = i === this.selection;
      const border = selected ? 2 : 1;
      ink.clear().fillStyle(selected ? MENU_TONES.AMBER : 0x514634, 1);
      ink.fillRect(-width / 2, top, width, height);
      ink.fillStyle(selected ? MENU_TONES.FOCUS : MENU_TONES.ROW, 1);
      ink.fillRect(-width / 2 + border, top + border, width - border * 2, height - border * 2);
      const bob = Math.round(Math.sin(this.cardAge / 230 + i) * 3);
      const appearance = Math.min(1, this.cardAge / 220);
      drawUpgradeIcon(ink, cards[i].icon ?? cards[i].id, this.portrait ? -133 : 0,
        (this.portrait ? 0 : -20) + bob, this.portrait ? 7 : 5, appearance, this.cardAge);
    });
  }

  select(index) {
    if (this.closed || this.selection === index) return;
    this.selection = index;
    this.audio.playUiMove();
  }

  choose(index, timedOut = false) {
    if (this.closed) return;
    const picked = this.upgrades.offer?.cards[index];
    this.upgrades.choose(index);
    if (!this.tutorial) {
      if (picked) {
        const toolDef = TOOL_CARDS[picked.id];
        const isMaxToolLevel = Boolean(toolDef && picked.level >= toolDef.duration.length);
        Achievements.notify('card_chosen', {
          upgrades: this.upgrades,
          card: { ...picked, isMaxToolLevel },
          tutorial: false
        });
        if (toolDef || picked.id === 'smg' || picked.id === 'shotgun') {
          Almanac.discover(picked.id, { tutorial: false, count: !toolDef });
        }
      }
      if (timedOut) Achievements.notify('offer_timeout', { tutorial: false });
    }
    this.audio.playUiMove();
    const cb = this.onChosen;
    this.finish(true);
    cb?.(picked);
  }

  reroll() {
    if (this.closed) return;
    if (!this.upgrades.reroll()) {
      this.offerButton.setLabel(this.upgrades.rerolls ? 'Sin cartas nuevas' : 'Sin rerolls');
      return;
    }
    if (!this.tutorial) Achievements.notify('reroll_used', { remaining: this.upgrades.rerolls, tutorial: false });
    this.audio.playUiMove();
    this.refreshOffer();
  }

  finish(accepted = false) {
    this.closed = true;
    this.scene.stop();
    this.closeOverlay(accepted);
  }

  onKey(event) {
    if (event.repeat || this.closed) return;
    if (this.stats) {
      if (event.code !== 'Escape' && event.code !== 'Tab') return;
      this.finish();
    } else {
      switch (event.code) {
        case 'Digit1': case 'Digit2': case 'Digit3': this.choose(Number(event.code.at(-1)) - 1); break;
        case 'ArrowUp': case 'KeyW': if (this.portrait) this.select((this.selection + 2) % 3); break;
        case 'ArrowDown': case 'KeyS': if (this.portrait) this.select((this.selection + 1) % 3); break;
        case 'ArrowLeft': case 'KeyA': this.select((this.selection + 2) % 3); break;
        case 'ArrowRight': case 'KeyD': this.select((this.selection + 1) % 3); break;
        case 'Enter': case 'NumpadEnter': this.choose(this.selection); break;
        case 'KeyJ':
          if (this.cardAge >= FIRE_CONFIRM_DELAY_SECONDS * 1000) this.choose(this.selection);
          break;
        case 'Space': break;
        case 'KeyR': this.reroll(); break;
        case 'Tab': break;
        default: return;
      }
    }
    event.preventDefault();
  }

  update(_time, delta) {
    if (this.stats || this.closed || this.unfocused || document.hidden) return;
    this.cardAge += delta;
    const barY = this.portrait ? -235 : -111;
    if (this.tutorial) {
      const label = `${OFFER_SECONDS} s · TUTORIAL`;
      if (this.timer.text !== label) this.timer.setText(label);
      this.timerBar.clear().fillStyle(MENU_TONES.AMBER, 1).fillRect(-120, barY, 240, 3);
      this.renderCards();
      return;
    }
    this.remaining = Math.max(0, this.remaining - delta / 1000);
    const timer = `${Math.ceil(this.remaining)} s`;
    if (this.timer.text !== timer) this.timer.setText(timer);
    this.timerBar.clear().fillStyle(0x514634, 1).fillRect(-120, barY, 240, 3);
    this.timerBar.fillStyle(MENU_TONES.AMBER, 1).fillRect(-120, barY, 240 * this.remaining / OFFER_SECONDS, 3);
    if (!this.remaining) this.choose(this.selection, true);
    else this.renderCards();
  }
}
