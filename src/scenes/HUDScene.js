import Phaser from 'phaser';
import { COLORS, ASSET_KEYS, HAND_CONTROL, VIEW } from '../config/GameConfig.js';
import { settings, keyLabel } from '../config/Settings.js';
import { handTracker } from '../input/HandTracker.js';
import { FONT, bindResize } from '../ui/UiKit.js';

const TEXT_REFRESH_MS = 100; // Text re-rasterization is expensive: ~10 Hz is plenty

export class HUDScene extends Phaser.Scene {
  constructor() {
    super('HUDScene');
  }

  create(data) {
    this.chaseSystem = data.chaseSystem;
    this.textTimer = 0;

    // Cached values: Graphics / Text are only redrawn when what they show changes
    this.cache = { health: -1, healthColor: -1, danger: -1, monsterColor: -1, vignette: -1, hand: '' };

    // 1. Red Danger Vignette at screen borders
    this.vignette = this.add.graphics().setDepth(10);

    // 2. Monster Claws Preview Overlay (alpha proportional when distance < 40)
    this.clawWarningLeft = this.add.image(0, 0, ASSET_KEYS.SHEETS.CLAWS, 0).setDepth(15).setAlpha(0);
    this.clawWarningRight = this.add.image(0, 0, ASSET_KEYS.SHEETS.CLAWS, 0).setFlipX(true).setDepth(15).setAlpha(0);

    // 3. Top HUD Bar Background
    this.topBar = this.add.graphics().setDepth(20);

    // 4. Health (left)
    this.healthIcon = this.add.image(42, 38, ASSET_KEYS.SHEETS.HUD_ICONS, 0).setScale(0.8).setDepth(25);
    this.healthBarBg = this.add.graphics().setDepth(22);
    this.drawBarBg(this.healthBarBg, 75, 24, 200);
    this.healthBarFill = this.add.graphics().setDepth(23);
    this.healthText = this.add.text(175, 36, '100 HP', {
      fontFamily: FONT, fontSize: '13px', fontStyle: '800', color: '#FFFFFF'
    }).setOrigin(0.5).setDepth(24);

    // 5. Monster Proximity (center)
    this.monsterIcon = this.add.image(0, 38, ASSET_KEYS.SHEETS.HUD_ICONS, 1).setScale(0.8).setDepth(25);
    this.monsterBarBg = this.add.graphics().setDepth(22);
    this.monsterBarFill = this.add.graphics().setDepth(23);
    this.monsterText = this.add.text(0, 36, 'DISTANCIA SEGURA', {
      fontFamily: FONT, fontSize: '12px', fontStyle: '800', color: '#FFFFFF'
    }).setOrigin(0.5).setDepth(24);

    // 6. Speed & Distance (right)
    this.speedIcon = this.add.image(0, 38, ASSET_KEYS.SHEETS.HUD_ICONS, 2).setScale(0.8).setDepth(25);
    this.speedText = this.add.text(0, 26, '420 KM/H', {
      fontFamily: FONT, fontSize: '14px', fontStyle: '800', color: COLORS.STR.NEON_CYAN
    }).setDepth(25);
    this.distanceText = this.add.text(0, 36, '0 m', {
      fontFamily: FONT, fontSize: '22px', fontStyle: '900', color: COLORS.STR.WARM_ORANGE
    }).setOrigin(1, 0.5).setDepth(25);

    // 7. Shortcut Notification Banner
    this.shortcutBanner = this.add.text(0, 120, '⚡ ¡IMPULSO DE ATAJO ACTIVO! +30% VEL ⚡', {
      fontFamily: FONT, fontSize: '18px', fontStyle: '900', color: COLORS.STR.NEON_CYAN,
      backgroundColor: '#0D1117', padding: { x: 16, y: 8 }
    }).setOrigin(0.5).setDepth(30).setVisible(false);

    // 8. Warning Text
    this.warningPulseText = this.add.text(0, 0, '¡EL MONSTRUO ESTÁ MUY CERCA!', {
      fontFamily: FONT, fontSize: '20px', fontStyle: '900', color: COLORS.STR.ALARM_RED,
      stroke: COLORS.STR.ASPHALT_BLACK, strokeThickness: 5
    }).setOrigin(0.5).setDepth(30).setVisible(false);

    this.tweens.add({
      targets: this.warningPulseText,
      alpha: 0.2,
      duration: 350,
      yoyo: true,
      repeat: -1
    });

    // 9. Hand position indicator (bottom-left, only while the camera is on)
    this.handIndicator = this.add.graphics().setDepth(30);
    this.handLabel = this.add.text(24, 0, '', {
      fontFamily: FONT, fontSize: '12px', fontStyle: '800', color: COLORS.STR.NEON_CYAN,
      stroke: COLORS.STR.ASPHALT_BLACK, strokeThickness: 3
    }).setDepth(31);

    // 10. Pause hint + optional FPS counter (top-right, under the bar)
    const pauseKey = settings.getBindings('pause').find(Boolean);
    this.pauseHint = this.add.text(0, 84, pauseKey ? `[${keyLabel(pauseKey)}] PAUSA` : '', {
      fontFamily: FONT, fontSize: '12px', fontStyle: '800', color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(1, 0).setDepth(30);

    this.fpsText = this.add.text(0, 102, '', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: '700', color: COLORS.STR.ENERGY_GREEN,
      backgroundColor: 'rgba(13,17,23,0.7)', padding: { x: 6, y: 3 }
    }).setOrigin(1, 0).setDepth(40);

    bindResize(this, (w, h) => this.layout(w, h));
  }

  drawBarBg(g, x, y, w) {
    g.clear();
    g.fillStyle(COLORS.CONCRETE_GRAY, 1);
    g.fillRoundedRect(x, y, w, 24, 5);
    g.lineStyle(2, COLORS.ASPHALT_BLACK, 1);
    g.strokeRoundedRect(x, y, w, 24, 5);
  }

  /** Anchors every element to the left / center / right of the current viewport. */
  layout(w, h) {
    const cx = w / 2;

    this.topBar.clear();
    this.topBar.fillStyle(COLORS.ASPHALT_BLACK, 0.8);
    this.topBar.fillRect(0, 0, w, 75);
    this.topBar.lineStyle(2, COLORS.METALLIC_GRAY, 0.6);
    this.topBar.lineBetween(0, 75, w, 75);

    const clawScale = h / 720;
    this.clawWarningLeft.setPosition(160 * clawScale, h / 2).setScale(clawScale);
    this.clawWarningRight.setPosition(w - 160 * clawScale, h / 2).setScale(clawScale);

    this.monsterIcon.x = cx - 130;
    this.drawBarBg(this.monsterBarBg, cx - 95, 24, 190);
    this.monsterText.x = cx;
    this.cache.danger = -1; // Force the fill to redraw at the new position

    this.speedIcon.x = w - 290;
    this.speedText.x = w - 250;
    this.distanceText.x = w - 40;

    this.shortcutBanner.x = cx;
    this.warningPulseText.setPosition(cx, h - 60);
    this.handLabel.y = h - 62;
    this.cache.hand = null;

    this.pauseHint.x = w - 16;
    this.fpsText.x = w - 16;
    this.vignetteSize = { w, h };
    this.cache.vignette = -1;
  }

  updateHandIndicator() {
    if (!handTracker.isRunning) {
      if (this.cache.hand !== 'off') {
        this.handIndicator.clear();
        this.handLabel.setText('');
        this.cache.hand = 'off';
      }
      return;
    }

    // Redraw only when the hand moved or the state changed
    const state = `${handTracker.handVisible}|${handTracker.zone}|${handTracker.normX.toFixed(3)}|${handTracker.isCalibrating()}`;
    if (state === this.cache.hand) return;
    this.cache.hand = state;

    const g = this.handIndicator;
    g.clear();

    const x = 24;
    const y = VIEW.height - 42;
    const w = 180;
    const h = 22;
    const leftEdge = x + w * HAND_CONTROL.LEFT_LIMIT;
    const rightEdge = x + w * HAND_CONTROL.RIGHT_LIMIT;

    g.fillStyle(COLORS.ASPHALT_BLACK, 0.8);
    g.fillRoundedRect(x, y, w, h, 5);

    if (handTracker.handVisible) {
      const zoneX = [x, leftEdge, rightEdge, x + w];
      const i = handTracker.zone + 1;
      g.fillStyle(COLORS.CONCRETE_GRAY, 0.9);
      g.fillRect(zoneX[i], y + 2, zoneX[i + 1] - zoneX[i], h - 4);
    }

    g.lineStyle(2, COLORS.METALLIC_GRAY, 0.9);
    g.strokeRoundedRect(x, y, w, h, 5);
    g.lineBetween(leftEdge, y, leftEdge, y + h);
    g.lineBetween(rightEdge, y, rightEdge, y + h);

    if (handTracker.handVisible) {
      g.fillStyle(COLORS.NEON_CYAN, 1);
      g.fillCircle(x + 7 + handTracker.normX * (w - 14), y + h / 2, 7);
    }

    if (!handTracker.handVisible) {
      this.handLabel.setText('MUESTRA TU MANO');
    } else if (handTracker.isCalibrating()) {
      this.handLabel.setText('CALIBRANDO... MANO QUIETA');
    } else {
      const camKey = settings.getBindings('camera').find(Boolean);
      this.handLabel.setText(`MANO DETECTADA  [${keyLabel(camKey)}] RECALIBRAR`);
    }
  }

  updateVignette(alpha) {
    // Quantize so the Graphics is not rebuilt for imperceptible changes
    const q = Math.round(alpha * 40) / 40;
    if (q === this.cache.vignette) return;
    this.cache.vignette = q;

    const { w, h } = this.vignetteSize;
    this.vignette.clear();
    if (q <= 0.01) return;

    this.vignette.lineStyle(18, COLORS.ALARM_RED, q * 0.85);
    this.vignette.strokeRect(0, 0, w, h);
    this.vignette.lineStyle(8, COLORS.ALARM_RED, q * 0.5);
    this.vignette.strokeRect(9, 9, w - 18, h - 18);
  }

  update(time, delta) {
    if (!this.chaseSystem) return;
    const chase = this.chaseSystem;

    this.updateHandIndicator();

    // 1. Health Bar (redraw only when the displayed width changes)
    const healthRatio = chase.getHealthRatio();
    const health = chase.health;
    const healthWidth = Math.round(Math.max(0, 196 * healthRatio));
    const healthColor = health > 50 ? COLORS.ENERGY_GREEN : (health > 25 ? COLORS.WARM_ORANGE : COLORS.ALARM_RED);
    if (healthWidth !== this.cache.health || healthColor !== this.cache.healthColor) {
      this.cache.health = healthWidth;
      this.cache.healthColor = healthColor;
      this.healthBarFill.clear();
      if (healthWidth > 0) {
        this.healthBarFill.fillStyle(healthColor, 1);
        this.healthBarFill.fillRoundedRect(77, 26, healthWidth, 20, 4);
      }
      this.healthText.setText(`${Math.round(health)} HP`);
    }

    // 2. Monster Distance Bar
    const monsterDist = chase.monsterDistance;
    const dangerWidth = Math.round(Math.max(0, 186 * (1 - chase.getMonsterDangerRatio())));
    const monsterColor = monsterDist < 40 ? COLORS.ALARM_RED : (monsterDist < 70 ? COLORS.WARM_ORANGE : COLORS.ENERGY_GREEN);
    if (dangerWidth !== this.cache.danger || monsterColor !== this.cache.monsterColor) {
      this.cache.danger = dangerWidth;
      this.cache.monsterColor = monsterColor;
      this.monsterBarFill.clear();
      if (dangerWidth > 0) {
        this.monsterBarFill.fillStyle(monsterColor, 1);
        this.monsterBarFill.fillRoundedRect(VIEW.cx - 93, 26, dangerWidth, 20, 4);
      }
    }

    // setText is a no-op when the string is unchanged, so these are cheap
    if (monsterDist < 30) {
      this.monsterText.setText('¡PELIGRO INMINENTE!');
    } else if (monsterDist < 60) {
      this.monsterText.setText('ACECHANDO CERCA');
    } else {
      this.monsterText.setText('DISTANCIA SEGURA');
    }

    // 3. Speed, distance and FPS change every frame: refresh at ~10 Hz
    this.textTimer -= delta;
    if (this.textTimer <= 0) {
      this.textTimer = TEXT_REFRESH_MS;
      this.speedText.setText(`${Math.round(chase.playerSpeed / 5) * 5} KM/H`);
      this.distanceText.setText(`${Math.floor(chase.totalDistanceMeters)} m`);

      if (settings.get('showFps')) {
        let fps = `${Math.round(this.game.loop.actualFps)} FPS`;
        if (handTracker.isRunning) {
          fps += `  ·  Mano: ${handTracker.mode} ${Math.round(handTracker.avgInferenceMs)} ms`;
        }
        this.fpsText.setVisible(true).setText(fps);
      } else if (this.fpsText.visible) {
        this.fpsText.setVisible(false);
      }
    }

    // 4. Claws Warning & Red Vignette when monsterDistance < 40
    if (monsterDist < 40) {
      const alpha = (40 - monsterDist) / 40;
      this.clawWarningLeft.setAlpha(alpha);
      this.clawWarningRight.setAlpha(alpha);
      this.updateVignette(alpha);
      this.warningPulseText.setVisible(true);
    } else {
      if (this.clawWarningLeft.alpha !== 0) {
        this.clawWarningLeft.setAlpha(0);
        this.clawWarningRight.setAlpha(0);
      }
      this.updateVignette(0);
      this.warningPulseText.setVisible(false);
    }

    // 5. Shortcut active banner
    this.shortcutBanner.setVisible(chase.shortcutTimer > 0);
  }
}
