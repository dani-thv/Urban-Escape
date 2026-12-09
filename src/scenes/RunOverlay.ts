import { SCENES } from '@core/SceneKeys';
import Phaser from 'phaser';
import { AudioManager } from '@systems/audio/AudioManager';
import { OFFER_SECONDS, TOOL_CARDS, type RunUpgrades, type ToolId } from '@systems/progression/RunUpgrades';
import { FONT, MENU_TONES, bindResize, createBackdrop, createComicButton, drawPanel, type ComicButton } from '@ui/common/UiKit';
import { drawUpgradeIcon } from '@ui/art/UpgradeArt';
import { drawStatsSurvivor, mutationStatusLabel } from '@ui/art/StatsBodyArt';
import { Achievements } from '@systems/progression/Achievements';
import { Almanac } from '@systems/progression/Almanac';

type UpgradeCard = NonNullable<ReturnType<RunUpgrades['draw']>>[number];

export interface RunOverlayData {
  upgrades: RunUpgrades;
  showStats: boolean;
  close(accepted: boolean): void;
  tutorial?: boolean;
  onChosen?: ((card: UpgradeCard | undefined) => void) | null;
}

interface CardView {
  root: Phaser.GameObjects.Container;
  ink: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Zone;
  kind: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
  description: Phaser.GameObjects.Text;
  key: Phaser.GameObjects.Text;
}

const CARD_WIDTH = 250;
const CARD_HEIGHT = 216;
const INPUT_LOCK_SECONDS = 0.6;
const STATS_VEIL_SECONDS = 0.62;

export class RunOverlay extends Phaser.Scene {
  declare upgrades: RunUpgrades;
  declare closeOverlay: RunOverlayData['close'];
  declare onChosen: RunOverlayData['onChosen'];
  declare audio: AudioManager;
  declare backdrop: Phaser.GameObjects.Rectangle;
  declare root: Phaser.GameObjects.Container;
  declare frame: Phaser.GameObjects.Graphics;
  declare heading: Phaser.GameObjects.Text;
  declare figure: Phaser.GameObjects.Graphics;
  declare statCards: { icon: Parameters<typeof drawUpgradeIcon>[1]; label: Phaser.GameObjects.Text; value: Phaser.GameObjects.Text }[];
  declare subjectTitle: Phaser.GameObjects.Text;
  declare subjectMeta: Phaser.GameObjects.Text;
  declare toolsHeading: Phaser.GameObjects.Text;
  declare toolLabels: (Phaser.GameObjects.Text | null)[];
  declare statsExit: Phaser.GameObjects.Text;
  declare timer: Phaser.GameObjects.Text;
  declare timerBar: Phaser.GameObjects.Graphics;
  declare revealVeil: Phaser.GameObjects.Graphics;
  declare cards: CardView[];
  declare offerButton: ComicButton;
  declare closed: boolean;
  declare stats: boolean;
  declare tutorial: boolean;
  declare unfocused: boolean;
  declare portrait: boolean;
  declare remaining: number;
  declare inputLock: number;
  declare statsVeil: number;
  declare selection: number;
  declare cardAge: number;

  constructor() { super(SCENES.RUN_OVERLAY); }

  create({ upgrades, showStats, close, tutorial = false, onChosen = null }: RunOverlayData) {
    this.upgrades = upgrades;
    this.closeOverlay = close;
    this.closed = false;
    this.stats = showStats;
    this.tutorial = tutorial;
    this.onChosen = onChosen;
    this.audio = new AudioManager(this);
    this.unfocused = false;
    this.remaining = OFFER_SECONDS;
    this.inputLock = showStats ? 0 : INPUT_LOCK_SECONDS;
    this.statsVeil = showStats ? STATS_VEIL_SECONDS : 0;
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
    this.input.keyboard!.on('keydown', this.onKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, blur);
      this.game.events.off(Phaser.Core.Events.FOCUS, focus);
      this.input.keyboard!.off('keydown', this.onKey, this);
      this.audio.destroy();
    });
    bindResize(this, (w, h) => this.layout(w, h));
  }

  layout(w: number, h: number) {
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
      this.renderStatsVeil();
    } else {
      this.timer.setY(this.portrait ? -258 : -132);
      this.offerButton.setY(this.portrait ? 305 : 167);
      this.cards.forEach((view, i) => {
        view.root.setPosition(this.portrait ? 0 : (i - 1) * 270,
          this.portrait ? ((i - 1) * 160 + 28) : 0);
        view.hit.setPosition(0, this.portrait ? 0 : 22).setSize(this.portrait ? 412 : CARD_WIDTH,
          this.portrait ? 146 : CARD_HEIGHT);
        (view.hit.input!.hitArea as Phaser.Geom.Rectangle).setTo(0, 0, view.hit.width, view.hit.height);
        view.kind.setPosition(this.portrait ? 32 : 0, this.portrait ? -49 : -63);
        view.name.setPosition(this.portrait ? 32 : 0, this.portrait ? -18 : 32);
        view.description.setPosition(this.portrait ? 32 : 0, this.portrait ? 14 : 71)
          .setWordWrapWidth(this.portrait ? 240 : 218);
        view.key.setPosition(this.portrait ? 32 : 0, this.portrait ? 48 : 110);
      });
      this.renderCards();
      this.renderRevealVeil();
    }
  }

  text(x: number, y: number, value: string, size: number, options: Phaser.Types.GameObjects.Text.TextStyle = {},
    parent = this.root) {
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

    const toolCount = tools.filter(Boolean).length;
    const status = mutationStatusLabel(toolCount);
    this.subjectTitle = this.text(-275, -138, status.label, 12, {
      color: status.color, fontStyle: 'bold'
    });
    const weaponTag = pistol.golden ? `${pistol.profile.name.toUpperCase()} ★` : pistol.profile.name.toUpperCase();
    this.subjectMeta = this.text(-275, 132, `${Math.ceil(chase.health)}/${chase.maxHealth} HP · ${weaponTag}`, 11, {
      color: MENU_TONES.STR.AMBER
    });

    const closeDamage = pistol.damageAt(0);
    const damage = pistol.profile.range ? `${closeDamage}/${pistol.damageAt(pistol.profile.range)}` : `${closeDamage}`;
    const seconds = (value: number) => `${value.toFixed(2).replace('.', ',')}s`;
    const entries: [Parameters<typeof drawUpgradeIcon>[1], string, string][] = [
      ['stride', 'Velocidad', `+${levels.stride * 4}%`],
      ['armor', 'Daño recib.', `${levels.armor ? '−' : ''}${levels.armor * 8}%`],
      ['damage', 'Daño', damage],
      ['fireResistance', 'Res. fuego', `${Math.round(this.upgrades.fireResistance * 100)}%`],
      ['cadence', 'Intervalo', seconds(pistol.shotInterval)],
      ['ammo', 'Munición', `${pistol.rounds}/${pistol.capacity} (+${pistol.reserve})`],
      ['handling', 'Freno tiro', `−${(pistol.shotDrag * 100).toFixed(0)}%`],
      ['luck', 'Suerte', `${Math.round(this.upgrades.luck * 100)}%`],
      ['reload', 'Recarga', seconds(pistol.reloadSeconds)],
      ['reroll', 'Rerolls', `${this.upgrades.rerolls}`]
    ];

    this.statCards = entries.map(([icon, name, val]) => ({
      icon,
      label: this.text(0, 0, name, 12, { align: 'left', color: MENU_TONES.STR.MUTED }).setOrigin(0, 0.5),
      value: this.text(0, 0, val, 12, { align: 'right', color: MENU_TONES.STR.IVORY, fontStyle: 'bold' }).setOrigin(1, 0.5)
    }));

    this.toolsHeading = this.text(-132, 48, 'EQUIPO Y MUTACIONES', 11, {
      align: 'left', color: MENU_TONES.STR.AMBER, fontStyle: 'bold'
    }).setOrigin(0, 0.5);

    this.toolLabels = tools.map(tool => tool
      ? this.text(0, 0, `${TOOL_CARDS[tool.id].name}\nNv.${tool.level}`, 11, {
        wordWrap: { width: 92 }, color: MENU_TONES.STR.IVORY
      })
      : null);
    this.statsExit = this.text(0, 182, '[TAB / ESC] Volver', 14, { color: MENU_TONES.STR.MUTED });
    this.revealVeil = this.add.graphics();
    this.root.add(this.revealVeil);
  }

  renderStats() {
    const { figure, portrait } = this;
    const { tools, chase } = this.upgrades;
    const toolCount = tools.filter(Boolean).length;
    figure.clear();

    // Specimen chamber frame behind the high-detail survivor figure
    const boxX = portrait ? -185 : -394;
    const boxY = portrait ? -275 : -154;
    const boxW = portrait ? 370 : 236;
    const boxH = portrait ? 210 : 306;
    const chamberCenterX = boxX + boxW / 2;
    const chamberCenterY = boxY + (portrait ? 104 : 140);

    // Warm backlit concrete diagnostic chamber (keeps black hair/clothes crisp; tints crimson with mutations)
    figure.fillStyle(0x24201b, 0.98).fillRect(boxX, boxY, boxW, boxH);
    for (let i = 0; i < 10; i++) {
      const f = i / 10;
      const bandY = boxY + 26 + f * (boxH - 84);
      const bandH = (boxH - 84) / 10 + 1;
      const hwSpot = boxW * (0.18 + f * 0.28);
      figure.fillStyle(0x473f33, 0.30 - f * 0.14).fillRect(chamberCenterX - hwSpot, bandY, hwSpot * 2, bandH);
    }
    figure.fillStyle(0x5c5140, 0.22).fillRect(chamberCenterX - 48, boxY + 48, 96, 140);
    if (toolCount > 0) {
      figure.fillStyle(0x521216, Math.min(0.28, toolCount * 0.055)).fillRect(boxX + 2, boxY + 2, boxW - 4, boxH - 4);
    }
    // Subtle dark CRT scanlines inside specimen chamber
    for (let sy = boxY + 6; sy < boxY + boxH - 4; sy += 6) {
      figure.fillStyle(0x14120f, 0.34).fillRect(boxX + 3, sy, boxW - 6, 2);
    }
    // Chamber frame + metallic corner brackets
    figure.lineStyle(1, toolCount >= 3 ? 0x7d292d : 0x514634, 0.9).strokeRect(boxX, boxY, boxW, boxH);
    const cCol = toolCount >= 3 ? 0xb53c42 : MENU_TONES.AMBER;
    const cl = 10;
    figure.fillStyle(cCol, 0.95);
    figure.fillRect(boxX, boxY, cl, 2).fillRect(boxX, boxY, 2, cl);
    figure.fillRect(boxX + boxW - cl, boxY, cl, 2).fillRect(boxX + boxW - 2, boxY, 2, cl);
    figure.fillRect(boxX, boxY + boxH - 2, cl, 2).fillRect(boxX, boxY + boxH - cl, 2, cl);
    figure.fillRect(boxX + boxW - cl, boxY + boxH - 2, cl, 2).fillRect(boxX + boxW - 2, boxY + boxH - cl, 2, cl);

    // High-detail animated body-horror survivor figure (~46x68 grid at p=3)
    drawStatsSurvivor(figure, chamberCenterX, chamberCenterY, portrait ? 2 : 3, this.upgrades, this.cardAge);

    // Live Signalis-style ECG heartbeat line + HP bar at bottom of specimen chamber
    const barW = boxW - 32;
    const barX = chamberCenterX - barW / 2;
    const hpRatio = Math.max(0, Math.min(1, chase.health / Math.max(1, chase.maxHealth)));
    const ecgY = boxY + boxH - 46;
    const ecgCol = toolCount >= 3 || hpRatio < 0.35 ? 0xc93a40 : 0x82a37d;
    const ecgSpeed = 1.6 + toolCount * 0.45 + (1 - hpRatio) * 1.4;
    const phase = (this.cardAge / 1000) * ecgSpeed;
    figure.lineStyle(1, ecgCol, 0.78);
    figure.beginPath();
    const steps = 36;
    for (let s = 0; s <= steps; s++) {
      const fx = barX + (s / steps) * barW;
      const cycle = ((s / steps) * 2.2 - phase) % 1;
      const c = cycle < 0 ? cycle + 1 : cycle;
      let dy = 0;
      if (c > 0.42 && c < 0.46) dy = -4;
      else if (c >= 0.46 && c < 0.50) dy = 9;
      else if (c >= 0.50 && c < 0.54) dy = -11;
      else if (c >= 0.54 && c < 0.59) dy = 4;
      if (s === 0) figure.moveTo(fx, ecgY + dy);
      else figure.lineTo(fx, ecgY + dy);
    }
    figure.strokePath();

    const barY = boxY + boxH - 32;
    figure.fillStyle(0x1a1512, 1).fillRect(barX, barY, barW, 6);
    figure.fillStyle(hpRatio > 0.35 ? 0x8f3834 : 0xd63a40, 1).fillRect(barX + 1, barY + 1, Math.round((barW - 2) * hpRatio), 4);

    this.subjectTitle.setPosition(chamberCenterX, boxY + 15);
    this.subjectMeta.setPosition(chamberCenterX, boxY + boxH - 14);

    // Right side: 2-column x 5-row diagnostic stat cards with pixel icons
    const gridLeft = portrait ? -185 : -144;
    const gridW = portrait ? 370 : 540;
    const gridTop = portrait ? -50 : -154;
    const gapX = 10;
    const gapY = 6;
    const cellW = Math.floor((gridW - gapX) / 2);
    const cellH = 31;

    this.statCards.forEach((card, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = gridLeft + col * (cellW + gapX);
      const cy = gridTop + row * (cellH + gapY);

      // Recessed stat tile
      figure.fillStyle(0x14120f, 0.92).fillRect(cx, cy, cellW, cellH);
      figure.lineStyle(1, 0x3b3327, 0.8).strokeRect(cx, cy, cellW, cellH);
      // Framed icon socket on left of each stat tile
      figure.fillStyle(0x0c0a08, 1).fillRect(cx + 4, cy + 4, 23, 23);
      figure.lineStyle(1, 0x514634, 0.8).strokeRect(cx + 4, cy + 4, 23, 23);
      drawUpgradeIcon(figure, card.icon, cx + 15, cy + 15, card.icon === 'reload' ? 1.5 : 2.2, 1, this.cardAge);

      card.label.setPosition(cx + 34, cy + cellH / 2);
      card.value.setPosition(cx + cellW - 10, cy + cellH / 2);
    });

    const toolsTop = portrait ? 148 : 42;
    this.toolsHeading.setPosition(gridLeft, toolsTop - 6);
    figure.fillStyle(0x514634, 0.85).fillRect(gridLeft, toolsTop + 5, gridW, 1);

    this.statsExit.setY(portrait ? 314 : 182);

    // 5 Tool slots
    for (let i = 0; i < tools.length; i++) {
      const x = portrait ? (i - 2) * 74 : gridLeft + 46 + i * 110;
      const y = portrait ? 190 : 88;
      const tool = tools[i];
      figure.fillStyle(tool ? MENU_TONES.AMBER : 0x453b2c, 1).fillRect(x - 23, y - 23, 46, 46);
      figure.fillStyle(tool ? 0x1e1813 : 0x12100d, 1).fillRect(x - 21, y - 21, 42, 42);
      if (!tool) continue;
      drawUpgradeIcon(figure, tool.id, x, y, 4);
      this.toolLabels[i]!.setPosition(x, y + 40).setWordWrapWidth(portrait ? 70 : 98);
    }
  }

  // Pale human-skin Homunculus membrane (matching Homunculus boss palette) peeling & tearing open vertically
  renderStatsVeil() {
    const g = this.revealVeil;
    if (!g) return;
    if (this.statsVeil <= 0) {
      g.clear().setVisible(false);
      return;
    }
    g.setVisible(true).clear();

    const progress = 1 - this.statsVeil / STATS_VEIL_SECONDS;
    const ease = progress < 0.16
      ? (progress / 0.16) * 0.05
      : 0.05 + Math.pow((progress - 0.16) / 0.84, 1.35) * 0.95;

    const halfW = this.portrait ? 222 : 416;
    const halfH = this.portrait ? 340 : 206;
    const px = 6;
    const gapHalf = ease * (halfH + 30);
    const fade = Math.min(1, (1 - progress) * 4.2);

    // Homunculus cadaverous human-skin tones (pale skin, bruised fold, subcutaneous vein, raw inner seam)
    const skinBase = 0x9c7b66;
    const skinPale = 0xb79a7d;
    const skinFold = 0x735243;
    const skinVein = 0x4e3c46;
    const rawSeam = 0x8c4239;

    const cols = Math.ceil((halfW * 2) / px);
    for (let c = 0; c < cols; c++) {
      const x = -halfW + c * px;
      const w = Math.min(px, halfW - x);
      const wave = Math.round((Math.sin(c * 0.42 + progress * 2.5) * 14 + Math.cos(c * 1.2) * 6) * (1 - ease * 0.5));
      const topEdge = Math.min(0, Math.round((-gapHalf + wave) / px) * px);
      const botEdge = Math.max(0, Math.round((gapHalf - wave) / px) * px);
      const tone = (c % 5 === 0) ? skinFold : (c % 3 === 0 ? skinPale : skinBase);

      // Upper stretched human-skin sheet
      if (topEdge > -halfH) {
        const h = topEdge - (-halfH);
        g.fillStyle(tone, 0.97 * fade).fillRect(x, -halfH, w, h);
        // Subtle subcutaneous purplish-blue veins & skin pores
        if (c % 7 === 2 && h > px * 4) {
          g.fillStyle(skinVein, 0.42 * fade).fillRect(x, -halfH + ((c * 17) % Math.max(px, h - px * 3)), w, px * 3);
        }
        // Stretched bruised skin rim + thin raw inner-flesh tear edge
        const rimH = Math.min(h, px * 2);
        g.fillStyle(skinFold, 0.95 * fade).fillRect(x, topEdge - rimH, w, rimH);
        g.fillStyle(rawSeam, 0.9 * fade).fillRect(x, topEdge - px, w, Math.min(h, px));
      }

      // Lower stretched human-skin sheet
      if (botEdge < halfH) {
        const h = halfH - botEdge;
        g.fillStyle(tone, 0.97 * fade).fillRect(x, botEdge, w, h);
        if (c % 7 === 5 && h > px * 4) {
          g.fillStyle(skinVein, 0.42 * fade).fillRect(x, botEdge + ((c * 13) % Math.max(px, h - px * 3)), w, px * 3);
        }
        const rimH = Math.min(h, px * 2);
        g.fillStyle(skinFold, 0.95 * fade).fillRect(x, botEdge, w, rimH);
        g.fillStyle(rawSeam, 0.9 * fade).fillRect(x, botEdge, w, Math.min(h, px));
      }
    }

    // Elastic pale human-skin & translucent pink-tan fascia strands stretching and snapping
    const strandCount = this.portrait ? 9 : 13;
    for (let i = 0; i < strandCount; i++) {
      const sx = -halfW + Math.round(((i + 0.5) / strandCount) * (halfW * 2) / px) * px;
      const snapAt = 0.36 + ((i * 5) % 5) * 0.12;
      const cIdx = Math.floor((sx + halfW) / px);
      const wave = Math.round((Math.sin(cIdx * 0.42 + progress * 2.5) * 14 + Math.cos(cIdx * 1.2) * 6) * (1 - ease * 0.5));
      const ty = Math.max(-halfH, Math.min(0, -gapHalf + wave));
      const by = Math.min(halfH, Math.max(0, gapHalf - wave));
      const span = by - ty;
      if (span <= px) continue;

      if (progress < snapAt) {
        const stretch = progress / snapAt;
        const thick = Math.max(2, Math.round(px * (1 - stretch * 0.65)));
        g.fillStyle(0x472f28, 0.9 * fade).fillRect(sx - 1, ty, thick + 2, span);
        g.fillStyle(i % 2 === 0 ? 0xc2987e : 0xa37360, 0.92 * fade).fillRect(sx, ty, thick, span);
        // Wet pale-skin highlight bead along the taut strand
        const dropY = ty + Math.round(span * (0.3 + (i % 3) * 0.2));
        g.fillStyle(0xdec0a8, 0.85 * fade).fillRect(sx, dropY, Math.max(2, thick - 1), px);
      } else if (progress < snapAt + 0.20) {
        const recoil = 1 - (progress - snapAt) / 0.20;
        const tail = Math.round(px * 4 * recoil);
        if (tail > 1) {
          if (ty > -halfH) {
            g.fillStyle(0x9c6e5b, 0.9 * fade).fillRect(sx, ty, 4, tail);
            g.fillStyle(0xd9b59c, 0.85 * fade).fillRect(sx, ty + Math.max(0, tail - 4), 4, 4);
          }
          if (by < halfH) {
            g.fillStyle(0x9c6e5b, 0.9 * fade).fillRect(sx, by - tail, 4, tail);
            g.fillStyle(0xd9b59c, 0.85 * fade).fillRect(sx, by - tail, 4, 4);
          }
        }
      }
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
    if (this.inputLock > 0) this.offerButton.setAlpha(0.45);
    this.root.add(this.offerButton);
    this.revealVeil = this.add.graphics();
    this.root.add(this.revealVeil);
    this.refreshOffer();
  }

  get inputLocked() { return !this.stats && this.inputLock > 0; }

  get offerCards() { return this.upgrades.offer!.cards; }

  refreshOffer() {
    this.cardAge = 0;
    this.offerCards.forEach((card, i) => {
      const view = this.cards[i];
      view.kind.setText(card.level ? `${card.kind} · Nivel ${card.level}` : card.kind);
      view.name.setText(card.name);
      view.description.setText(card.details ?? '');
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
      drawUpgradeIcon(ink, (cards[i].icon ?? cards[i].id) as Parameters<typeof drawUpgradeIcon>[1], this.portrait ? -133 : 0,
        (this.portrait ? 0 : -20) + bob, this.portrait ? 7 : 5, appearance, this.cardAge);
    });
  }

  select(index: number) {
    if (this.closed || this.inputLocked || this.selection === index) return;
    this.selection = index;
    this.audio.playUiMove();
  }

  choose(index: number, timedOut = false) {
    if (this.closed || (!timedOut && this.inputLocked)) return;
    const picked = this.upgrades.offer?.cards[index];
    this.upgrades.choose(index);
    if (!this.tutorial) {
      if (picked) {
        const toolDef = TOOL_CARDS[picked.id as ToolId];
        const isMaxToolLevel = Boolean(toolDef && picked.level! >= toolDef.duration.length);
        const allToolsMaxed = this.upgrades.tools.every(t => Boolean(t && t.level >= TOOL_CARDS[t.id].duration.length));
        Achievements.notify('card_chosen', {
          upgrades: this.upgrades,
          card: { ...picked, isMaxToolLevel },
          allToolsMaxed,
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
    if (this.closed || this.inputLocked) return;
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

  onKey(event: KeyboardEvent) {
    if (event.repeat || this.closed) return;
    if (this.stats) {
      if (event.code !== 'Escape' && event.code !== 'Tab') return;
      const cb = this.onChosen;
      this.finish();
      cb?.(undefined);
    } else {
      if (this.inputLocked) {
        event.preventDefault();
        return;
      }
      switch (event.code) {
        case 'Digit1': case 'Digit2': case 'Digit3': this.choose(Number(event.code.at(-1)) - 1); break;
        case 'ArrowUp': case 'KeyW': if (this.portrait) this.select((this.selection + 2) % 3); break;
        case 'ArrowDown': case 'KeyS': if (this.portrait) this.select((this.selection + 1) % 3); break;
        case 'ArrowLeft': case 'KeyA': this.select((this.selection + 2) % 3); break;
        case 'ArrowRight': case 'KeyD': this.select((this.selection + 1) % 3); break;
        case 'Enter': case 'NumpadEnter':
        case 'KeyJ': this.choose(this.selection); break;
        case 'Space': break;
        case 'KeyR': this.reroll(); break;
        case 'Tab': break;
        default: return;
      }
    }
    event.preventDefault();
  }

  renderRevealVeil() {
    const g = this.revealVeil;
    if (!g) return;
    if (this.inputLock <= 0) {
      g.clear().setVisible(false);
      return;
    }
    g.setVisible(true).clear();

    const progress = 1 - this.inputLock / INPUT_LOCK_SECONDS;
    // Brief tension crack at the center, then smooth tear outward left & right
    const ease = progress < 0.18
      ? (progress / 0.18) * 0.06
      : 0.06 + Math.pow((progress - 0.18) / 0.82, 1.4) * 0.94;

    const halfW = this.portrait ? 220 : 414;
    const top = this.portrait ? -336 : -202;
    const bottom = this.portrait ? 336 : 202;
    const px = 6;
    const gapHalf = ease * (halfW + 34);
    const fade = Math.min(1, (1 - progress) * 4.5);

    const rows = Math.ceil((bottom - top) / px);
    for (let r = 0; r < rows; r++) {
      const y = top + r * px;
      const h = Math.min(px, bottom - y);
      const wave = Math.round((Math.sin(r * 0.65 + progress * 2) * 14 + Math.cos(r * 1.7) * 7) * (1 - ease * 0.5));
      const leftEdge = Math.min(0, Math.round((-gapHalf + wave) / px) * px);
      const rightEdge = Math.max(0, Math.round((gapHalf - wave) / px) * px);

      // Left LNX viscous mass
      if (leftEdge > -halfW) {
        const w = leftEdge - (-halfW);
        g.fillStyle(0x090808, 0.97 * fade).fillRect(-halfW, y, w, h);
        const rimW = Math.min(w, px * 2);
        g.fillStyle(0x1f1913, 0.95 * fade).fillRect(leftEdge - rimW, y, rimW, h);
        if (r % 2 === 0 || progress < 0.3) {
          g.fillStyle(0x9e7b47, 0.88 * fade).fillRect(leftEdge - px, y, Math.min(w, px), h);
        } else {
          g.fillStyle(0x524027, 0.85 * fade).fillRect(leftEdge - px, y, Math.min(w, px), h);
        }
      }

      // Right LNX viscous mass
      if (rightEdge < halfW) {
        const w = halfW - rightEdge;
        g.fillStyle(0x090808, 0.97 * fade).fillRect(rightEdge, y, w, h);
        const rimW = Math.min(w, px * 2);
        g.fillStyle(0x1f1913, 0.95 * fade).fillRect(rightEdge, y, rimW, h);
        if (r % 2 === 1 || progress < 0.3) {
          g.fillStyle(0x9e7b47, 0.88 * fade).fillRect(rightEdge, y, Math.min(w, px), h);
        } else {
          g.fillStyle(0x524027, 0.85 * fade).fillRect(rightEdge, y, Math.min(w, px), h);
        }
      }
    }

    // Stretching & snapping viscous black/amber strands across the tear
    const strandCount = this.portrait ? 11 : 8;
    for (let i = 0; i < strandCount; i++) {
      const sy = top + Math.round(((i + 0.6) / strandCount) * (bottom - top) / px) * px;
      const snapAt = 0.38 + ((i * 7) % 5) * 0.12;
      const rIdx = Math.floor((sy - top) / px);
      const wave = Math.round((Math.sin(rIdx * 0.65 + progress * 2) * 14 + Math.cos(rIdx * 1.7) * 7) * (1 - ease * 0.5));
      const lx = Math.max(-halfW, Math.min(0, -gapHalf + wave));
      const rx = Math.min(halfW, Math.max(0, gapHalf - wave));
      const span = rx - lx;
      if (span <= px) continue;

      if (progress < snapAt) {
        const stretch = progress / snapAt;
        const thick = Math.max(2, Math.round(px * (1 - stretch * 0.65)));
        const droop = Math.round((6 + (i % 3) * 4) * stretch);
        const steps = Math.max(4, Math.ceil(span / px));
        for (let s = 0; s < steps; s++) {
          const t = s / Math.max(1, steps - 1);
          const sx = Math.round(lx + t * span);
          const dy = Math.round(Math.sin(t * Math.PI) * droop);
          const sw = Math.min(px + 1, rx - sx);
          if (sw <= 0) continue;
          g.fillStyle(0x0b0908, 0.95 * fade).fillRect(sx, sy + dy, sw, thick + 2);
          g.fillStyle(s % 3 === 1 ? 0xc79e59 : 0x7a5e36, 0.9 * fade).fillRect(sx, sy + dy, sw, Math.max(1, thick - 1));
        }
      } else if (progress < snapAt + 0.18) {
        // Recoiling droplets on both torn edges right after snapping
        const recoil = 1 - (progress - snapAt) / 0.18;
        const tail = Math.round(px * 3 * recoil);
        if (tail > 1) {
          if (lx > -halfW) {
            g.fillStyle(0x0b0908, 0.9 * fade).fillRect(lx, sy, tail, 4);
            g.fillStyle(0xb58d52, 0.85 * fade).fillRect(lx + Math.max(0, tail - 4), sy, 4, 3);
          }
          if (rx < halfW) {
            g.fillStyle(0x0b0908, 0.9 * fade).fillRect(rx - tail, sy, tail, 4);
            g.fillStyle(0xb58d52, 0.85 * fade).fillRect(rx - tail, sy, 4, 3);
          }
        }
      }
    }
  }

  update(_time: number, delta: number) {
    if (this.closed || this.unfocused || document.hidden) return;
    this.cardAge += delta;
    if (this.stats) {
      if (this.statsVeil > 0) {
        this.statsVeil = Math.max(0, this.statsVeil - delta / 1000);
        this.renderStatsVeil();
      } else if (this.revealVeil?.visible) {
        this.revealVeil.clear().setVisible(false);
      }
      this.renderStats();
      return;
    }
    const barY = this.portrait ? -235 : -111;
    if (this.inputLock > 0) {
      this.inputLock = Math.max(0, this.inputLock - delta / 1000);
      if (this.inputLock === 0) this.offerButton.setAlpha(1);
      const label = this.tutorial ? `${OFFER_SECONDS} s · TUTORIAL` : `${OFFER_SECONDS} s`;
      if (this.timer.text !== label) this.timer.setText(label);
      this.timerBar.clear().fillStyle(0x514634, 1).fillRect(-120, barY, 240, 3);
      this.renderCards();
      this.renderRevealVeil();
      return;
    }
    if (this.revealVeil?.visible) this.revealVeil.clear().setVisible(false);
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
