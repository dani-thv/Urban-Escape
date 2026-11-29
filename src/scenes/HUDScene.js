import Phaser from 'phaser';
import { GAME_CONSTANTS, COLORS, ASSET_KEYS, HAND_CONTROL } from '../config/GameConfig.js';
import { handTracker } from '../input/HandTracker.js';

export class HUDScene extends Phaser.Scene {
  constructor() {
    super('HUDScene');
  }

  create(data) {
    this.chaseSystem = data.chaseSystem;
    const { WIDTH, HEIGHT } = GAME_CONSTANTS;

    // 1. Red Danger Vignette at screen borders
    this.vignette = this.add.graphics();
    this.vignette.setDepth(10);
    this.updateVignette(0);

    // 2. Monster Claws Preview Overlay (Section 7.1: Frame 0 with proportional alpha when distance < 40)
    this.clawWarningLeft = this.add.image(160, HEIGHT / 2, ASSET_KEYS.SHEETS.CLAWS, 0);
    this.clawWarningLeft.setOrigin(0.5, 0.5);
    this.clawWarningLeft.setDepth(15);
    this.clawWarningLeft.setAlpha(0);

    this.clawWarningRight = this.add.image(WIDTH - 160, HEIGHT / 2, ASSET_KEYS.SHEETS.CLAWS, 0);
    this.clawWarningRight.setOrigin(0.5, 0.5);
    this.clawWarningRight.setFlipX(true);
    this.clawWarningRight.setDepth(15);
    this.clawWarningRight.setAlpha(0);

    // 3. Top HUD Bar Background
    const topBar = this.add.graphics();
    topBar.fillStyle(COLORS.ASPHALT_BLACK, 0.8);
    topBar.fillRect(0, 0, WIDTH, 75);
    topBar.lineStyle(2, COLORS.METALLIC_GRAY, 0.6);
    topBar.lineBetween(0, 75, WIDTH, 75);
    topBar.setDepth(20);

    // 4. Health Bar UI (Heart icon + progress bar)
    this.add.image(42, 38, ASSET_KEYS.SHEETS.HUD_ICONS, 0)
      .setScale(0.8)
      .setDepth(25);

    this.healthBarBg = this.add.graphics().setDepth(22);
    this.healthBarBg.fillStyle(COLORS.CONCRETE_GRAY, 1);
    this.healthBarBg.fillRoundedRect(75, 24, 200, 24, 5);
    this.healthBarBg.lineStyle(2, COLORS.ASPHALT_BLACK, 1);
    this.healthBarBg.strokeRoundedRect(75, 24, 200, 24, 5);

    this.healthBarFill = this.add.graphics().setDepth(23);
    this.healthText = this.add.text(175, 36, '100 HP', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '13px',
      fontStyle: '800',
      color: '#FFFFFF'
    }).setOrigin(0.5).setDepth(24);

    // 5. Monster Proximity Alert (Exclamation Icon + Meter)
    this.add.image(WIDTH / 2 - 130, 38, ASSET_KEYS.SHEETS.HUD_ICONS, 1)
      .setScale(0.8)
      .setDepth(25);

    this.monsterBarBg = this.add.graphics().setDepth(22);
    this.monsterBarBg.fillStyle(COLORS.CONCRETE_GRAY, 1);
    this.monsterBarBg.fillRoundedRect(WIDTH / 2 - 95, 24, 190, 24, 5);
    this.monsterBarBg.lineStyle(2, COLORS.ASPHALT_BLACK, 1);
    this.monsterBarBg.strokeRoundedRect(WIDTH / 2 - 95, 24, 190, 24, 5);

    this.monsterBarFill = this.add.graphics().setDepth(23);
    this.monsterText = this.add.text(WIDTH / 2, 36, 'DISTANCIA SEGURA', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12px',
      fontStyle: '800',
      color: '#FFFFFF'
    }).setOrigin(0.5).setDepth(24);

    // 6. Speed & Distance Counter (Right side)
    this.add.image(WIDTH - 290, 38, ASSET_KEYS.SHEETS.HUD_ICONS, 2)
      .setScale(0.8)
      .setDepth(25);

    this.speedText = this.add.text(WIDTH - 250, 26, '420 KM/H', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '14px',
      fontStyle: '800',
      color: COLORS.STR.NEON_CYAN
    }).setDepth(25);

    this.distanceText = this.add.text(WIDTH - 40, 36, '0 m', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '22px',
      fontStyle: '900',
      color: COLORS.STR.WARM_ORANGE
    }).setOrigin(1, 0.5).setDepth(25);

    // 7. Shortcut Notification Banner (Cian pulse)
    this.shortcutBanner = this.add.text(WIDTH / 2, 120, '⚡ ¡IMPULSO DE ATAJO ACTIVO! +30% VEL ⚡', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '18px',
      fontStyle: '900',
      color: COLORS.STR.NEON_CYAN,
      backgroundColor: '#0D1117',
      padding: { x: 16, y: 8 }
    }).setOrigin(0.5).setDepth(30).setVisible(false);

    // 8. Warning Text
    this.warningPulseText = this.add.text(WIDTH / 2, HEIGHT - 60, '¡EL MONSTRUO ESTÁ MUY CERCA!', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '20px',
      fontStyle: '900',
      color: COLORS.STR.ALARM_RED,
      stroke: COLORS.STR.ASPHALT_BLACK,
      strokeThickness: 5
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
    this.handLabel = this.add.text(24, HEIGHT - 62, '', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12px',
      fontStyle: '800',
      color: COLORS.STR.NEON_CYAN,
      stroke: COLORS.STR.ASPHALT_BLACK,
      strokeThickness: 3
    }).setDepth(31);
  }

  updateHandIndicator() {
    this.handIndicator.clear();
    if (!handTracker.isRunning) {
      this.handLabel.setText('');
      return;
    }

    const x = 24;
    const y = GAME_CONSTANTS.HEIGHT - 42;
    const w = 180;
    const h = 22;
    const leftEdge = x + w * HAND_CONTROL.LEFT_LIMIT;
    const rightEdge = x + w * HAND_CONTROL.RIGHT_LIMIT;

    this.handIndicator.fillStyle(COLORS.ASPHALT_BLACK, 0.8);
    this.handIndicator.fillRoundedRect(x, y, w, h, 5);

    if (handTracker.handVisible) {
      const zoneX = [x, leftEdge, rightEdge, x + w];
      const i = handTracker.zone + 1;
      this.handIndicator.fillStyle(COLORS.CONCRETE_GRAY, 0.9);
      this.handIndicator.fillRect(zoneX[i], y + 2, zoneX[i + 1] - zoneX[i], h - 4);
    }

    this.handIndicator.lineStyle(2, COLORS.METALLIC_GRAY, 0.9);
    this.handIndicator.strokeRoundedRect(x, y, w, h, 5);
    this.handIndicator.lineBetween(leftEdge, y, leftEdge, y + h);
    this.handIndicator.lineBetween(rightEdge, y, rightEdge, y + h);

    if (handTracker.handVisible) {
      this.handIndicator.fillStyle(COLORS.NEON_CYAN, 1);
      this.handIndicator.fillCircle(x + 7 + handTracker.normX * (w - 14), y + h / 2, 7);
    }

    if (!handTracker.handVisible) {
      this.handLabel.setText('MUESTRA TU MANO');
    } else if (handTracker.isCalibrating()) {
      this.handLabel.setText('CALIBRANDO... MANO QUIETA');
    } else {
      this.handLabel.setText('MANO DETECTADA  [C] RECALIBRAR');
    }
  }

  updateVignette(alpha) {
    const { WIDTH, HEIGHT } = GAME_CONSTANTS;
    this.vignette.clear();
    if (alpha <= 0.01) return;

    // Draw red warning perimeter glow
    this.vignette.lineStyle(18, COLORS.ALARM_RED, alpha * 0.85);
    this.vignette.strokeRect(0, 0, WIDTH, HEIGHT);

    this.vignette.lineStyle(8, COLORS.ALARM_RED, alpha * 0.5);
    this.vignette.strokeRect(9, 9, WIDTH - 18, HEIGHT - 18);
  }

  update() {
    if (!this.chaseSystem) return;

    this.updateHandIndicator();

    const { WIDTH } = GAME_CONSTANTS;
    const health = this.chaseSystem.health;
    const healthRatio = this.chaseSystem.getHealthRatio();
    const monsterDist = this.chaseSystem.monsterDistance;
    const speed = Math.round(this.chaseSystem.playerSpeed);
    const distanceMeters = Math.floor(this.chaseSystem.totalDistanceMeters);

    // 1. Health Bar
    this.healthBarFill.clear();
    const healthColor = health > 50 ? COLORS.ENERGY_GREEN : (health > 25 ? COLORS.WARM_ORANGE : COLORS.ALARM_RED);
    this.healthBarFill.fillStyle(healthColor, 1);
    this.healthBarFill.fillRoundedRect(77, 26, Math.max(0, 196 * healthRatio), 20, 4);
    this.healthText.setText(`${Math.round(health)} HP`);

    // 2. Monster Distance Bar
    this.monsterBarFill.clear();
    const dangerRatio = this.chaseSystem.getMonsterDangerRatio(); // 0 safe -> 1 danger
    const monsterColor = monsterDist < 40 ? COLORS.ALARM_RED : (monsterDist < 70 ? COLORS.WARM_ORANGE : COLORS.ENERGY_GREEN);
    this.monsterBarFill.fillStyle(monsterColor, 1);
    this.monsterBarFill.fillRoundedRect(WIDTH / 2 - 93, 26, Math.max(0, 186 * (1 - dangerRatio)), 20, 4);

    if (monsterDist < 30) {
      this.monsterText.setText('¡PELIGRO INMINENTE!');
    } else if (monsterDist < 60) {
      this.monsterText.setText('ACECHANDO CERCA');
    } else {
      this.monsterText.setText('DISTANCIA SEGURA');
    }

    // 3. Speed & Distance
    this.speedText.setText(`${speed} KM/H`);
    this.distanceText.setText(`${distanceMeters} m`);

    // 4. Section 7.1: Claws Warning & Red Vignette when monsterDistance < 40
    if (monsterDist < 40) {
      const alpha = (40 - monsterDist) / 40;
      this.clawWarningLeft.setAlpha(alpha);
      this.clawWarningRight.setAlpha(alpha);
      this.updateVignette(alpha);
      this.warningPulseText.setVisible(true);
    } else {
      this.clawWarningLeft.setAlpha(0);
      this.clawWarningRight.setAlpha(0);
      this.updateVignette(0);
      this.warningPulseText.setVisible(false);
    }

    // 5. Shortcut active banner
    if (this.chaseSystem.shortcutTimer > 0) {
      this.shortcutBanner.setVisible(true);
    } else {
      this.shortcutBanner.setVisible(false);
    }
  }
}
