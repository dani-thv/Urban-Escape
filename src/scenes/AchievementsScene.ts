import { SCENES, type SceneKey } from '@core/SceneKeys';
import Phaser from 'phaser';
import { Achievements } from '@systems/progression/Achievements';
import { AudioManager } from '@systems/audio/AudioManager';
import { drawPixelIcon } from '@ui/common/PixelIcons';
import {
  FONT, MENU_TONES, bindResize, createBackdrop, createComicButton, type ComicButton, drawPanel, titleText
} from '@ui/common/UiKit';

type Achievement = ReturnType<typeof Achievements.getAll>[number];

const PANEL_W = 980;
const PANEL_H = 620;
const COLS = 2;
const ROWS = 5;
const PER_PAGE = COLS * ROWS;
const CARD_W = 446;
const CARD_H = 82;
const GAP_X = 18;
const GAP_Y = 10;

export class AchievementsScene extends Phaser.Scene {
  declare returnTo: SceneKey;
  declare audio: AudioManager;
  declare root: Phaser.GameObjects.Container;
  declare backdrop: Phaser.GameObjects.Rectangle;
  declare onKey: (event: KeyboardEvent) => void;
  declare backBtn: ComicButton;
  declare items: Achievement[];
  declare page: number;
  declare totalPages: number;
  declare cardsLayer: Phaser.GameObjects.Container;
  declare prevBtn: ComicButton;
  declare nextBtn: ComicButton;
  declare pageText: Phaser.GameObjects.Text;
  declare onWheel: (pointer: Phaser.Input.Pointer, objects: Phaser.GameObjects.GameObject[], dx: number, dy: number) => void;

  constructor() {
    super(SCENES.ACHIEVEMENTS);
  }

  create(data?: { returnTo?: SceneKey }) {
    this.returnTo = (data && data.returnTo) || SCENES.MENU;
    this.scene.bringToTop();
    this.audio = new AudioManager(this);
    this.items = Achievements.getAll();
    this.page = 0;
    this.totalPages = Math.max(1, Math.ceil(this.items.length / PER_PAGE));

    this.backdrop = createBackdrop(this, 0.78);
    this.root = this.add.container(0, 0);

    const panel = this.add.graphics();
    drawPanel(panel, 0, 0, PANEL_W, PANEL_H);

    const headerG = this.add.graphics();
    drawPixelIcon(headerG, 'trophy', -PANEL_W / 2 + 54, -PANEL_H / 2 + 44, 4);

    const title = titleText(this, -PANEL_W / 2 + 94, -PANEL_H / 2 + 44, 'LOGROS', 36).setOrigin(0, 0.5);

    const unlocked = Achievements.getUnlockedCount();
    const total = Achievements.getTotalCount();
    const pct = total > 0 ? Math.round((unlocked / total) * 100) : 0;
    const counter = this.add.text(PANEL_W / 2 - 34, -PANEL_H / 2 + 44, `${unlocked} / ${total}  (${pct}%)`, {
      fontFamily: FONT, fontSize: '20px', fontStyle: '900', color: MENU_TONES.STR.AMBER
    }).setOrigin(1, 0.5);

    // Subtle divider under header
    headerG.lineStyle(2, 0x514634, 0.9);
    headerG.lineBetween(-PANEL_W / 2 + 26, -PANEL_H / 2 + 78, PANEL_W / 2 - 26, -PANEL_H / 2 + 78);

    this.cardsLayer = this.add.container(0, 0);

    const footerY = PANEL_H / 2 - 42;
    this.prevBtn = createComicButton(this, -310, footerY, '◀ ANTERIOR', null, () => this.changePage(-1), {
      width: 170, height: 40, fontSize: 15
    });
    this.pageText = this.add.text(-130, footerY, '', {
      fontFamily: FONT, fontSize: '15px', fontStyle: '800', color: MENU_TONES.STR.MUTED
    }).setOrigin(0.5);
    this.nextBtn = createComicButton(this, 50, footerY, 'SIGUIENTE ▶', null, () => this.changePage(1), {
      width: 170, height: 40, fontSize: 15
    });
    this.backBtn = createComicButton(this, 315, footerY, 'VOLVER [ESC]', null, () => this.close(), {
      width: 210, height: 40, fontSize: 15
    });

    this.root.add([panel, headerG, title, counter, this.cardsLayer, this.prevBtn, this.pageText, this.nextBtn, this.backBtn]);

    this.renderPage();

    this.onKey = (event: KeyboardEvent) => {
      if (event.code === 'Escape' || event.code === 'Backspace') {
        this.close();
      } else if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        this.changePage(-1);
      } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        this.changePage(1);
      } else {
        return;
      }
      event.preventDefault?.();
    };
    this.onWheel = (_pointer, _objs, _dx, dy) => {
      if (dy > 10) this.changePage(1);
      else if (dy < -10) this.changePage(-1);
    };
    this.input.keyboard!.on('keydown', this.onKey);
    this.input.on('wheel', this.onWheel);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown', this.onKey);
      this.input.off('wheel', this.onWheel);
      this.audio.destroy();
    });

    bindResize(this, (w, h) => this.layout(w, h));
  }

  changePage(dir: number) {
    const next = Phaser.Math.Clamp(this.page + dir, 0, this.totalPages - 1);
    if (next === this.page) return;
    this.page = next;
    this.audio.playUiMove();
    this.renderPage();
  }

  renderPage() {
    this.cardsLayer.removeAll(true);
    const start = this.page * PER_PAGE;
    const slice = this.items.slice(start, start + PER_PAGE);
    const startX = -((COLS - 1) * (CARD_W + GAP_X)) / 2;
    const startY = -PANEL_H / 2 + 134;

    slice.forEach((item, idx) => {
      const col = idx % COLS;
      const row = Math.floor(idx / COLS);
      const cx = startX + col * (CARD_W + GAP_X);
      const cy = startY + row * (CARD_H + GAP_Y);
      this.cardsLayer.add(this.buildCard(item, cx, cy));
    });

    this.pageText.setText(`PÁGINA ${this.page + 1} / ${this.totalPages}`);
    const hasPrev = this.page > 0;
    const hasNext = this.page < this.totalPages - 1;
    this.prevBtn.setAlpha(hasPrev ? 1 : 0.4);
    this.nextBtn.setAlpha(hasNext ? 1 : 0.4);
    if (!hasPrev) this.prevBtn.setFocused(false);
    if (!hasNext) this.nextBtn.setFocused(false);
  }

  buildCard(item: Achievement, cx: number, cy: number) {
    const container = this.add.container(cx, cy);
    const g = this.add.graphics();
    const unlocked = item.unlocked;
    const hiddenSecret = item.secret && !unlocked;

    // Card background & border
    g.fillStyle(unlocked ? 0x201c16 : 0x141210, 1);
    g.fillRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);
    g.lineStyle(2, unlocked ? MENU_TONES.AMBER : 0x3b352c, 1);
    g.strokeRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);

    // Icon box
    const boxX = -CARD_W / 2 + 40;
    g.fillStyle(unlocked ? 0x2d251a : 0x100f0d, 1);
    g.fillRect(boxX - 26, -26, 52, 52);
    g.lineStyle(1, unlocked ? MENU_TONES.AMBER : 0x453e34, 1);
    g.strokeRect(boxX - 26, -26, 52, 52);

    if (hiddenSecret) {
      drawPixelIcon(g, 'secret', boxX, 0, 4, { alpha: 0.75 });
    } else if (unlocked) {
      drawPixelIcon(g, item.icon, boxX, 0, 4);
    } else {
      drawPixelIcon(g, item.icon, boxX, 0, 4, { silhouette: true, silhouetteColor: 0x524c44, alpha: 0.85 });
    }

    const textLeft = -CARD_W / 2 + 78;
    const nameStr = hiddenSecret ? '???' : item.name;
    const descStr = hiddenSecret ? '???' : item.desc;

    const nameText = this.add.text(textLeft, -26, nameStr, {
      fontFamily: FONT,
      fontSize: '15px',
      fontStyle: '900',
      color: unlocked ? MENU_TONES.STR.IVORY : MENU_TONES.STR.MUTED
    }).setOrigin(0, 0);

    const badgeText = this.add.text(CARD_W / 2 - 12, -25, unlocked ? '✓' : (item.secret ? 'SECRETO' : ''), {
      fontFamily: FONT,
      fontSize: unlocked ? '16px' : '10px',
      fontStyle: '900',
      color: unlocked ? MENU_TONES.STR.AMBER : '#6b6358'
    }).setOrigin(1, 0);

    const progress = !hiddenSecret ? item.progressInfo : null;
    const descText = this.add.text(textLeft, -6, descStr, {
      fontFamily: FONT,
      fontSize: '12px',
      color: unlocked ? '#cfc6b6' : '#7f786d',
      wordWrap: { width: CARD_W - 94 }
    }).setOrigin(0, 0);

    container.add([g, nameText, badgeText, descText]);

    if (progress) {
      const { current, target } = progress;
      const ratio = Math.max(0, Math.min(1, current / Math.max(1, target)));
      const barX = textLeft;
      const barY = 26;
      const barW = CARD_W - 156;
      const barH = 8;
      g.fillStyle(0x2a251f, 1);
      g.fillRect(barX, barY, barW, barH);
      if (ratio > 0) {
        g.fillStyle(unlocked ? MENU_TONES.AMBER : 0x8a7554, 1);
        g.fillRect(barX, barY, Math.round(barW * ratio), barH);
      }
      g.lineStyle(1, 0x514634, 1);
      g.strokeRect(barX, barY, barW, barH);

      const progLabel = this.add.text(CARD_W / 2 - 12, barY + 4, `${Math.min(current, target)}/${target}`, {
        fontFamily: FONT,
        fontSize: '11px',
        fontStyle: '800',
        color: unlocked ? MENU_TONES.STR.AMBER : MENU_TONES.STR.MUTED
      }).setOrigin(1, 0.5);
      container.add(progLabel);
    }

    return container;
  }

  layout(w: number, h: number) {
    this.backdrop.setSize(w, h);
    const scale = Math.min(1.1, (w - 28) / PANEL_W, (h - 28) / PANEL_H);
    this.root.setPosition(w / 2, h / 2).setScale(scale);
  }

  close() {
    this.audio.playUiMove();
    this.scene.stop();
    this.scene.resume(this.returnTo);
  }
}
