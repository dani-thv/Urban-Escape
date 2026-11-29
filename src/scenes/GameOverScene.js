import Phaser from 'phaser';
import { GAME_CONSTANTS, COLORS, ASSET_KEYS } from '../config/GameConfig.js';
import { AudioManager } from '../systems/AudioManager.js';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOverScene');
  }

  create(data) {
    const { WIDTH, HEIGHT } = GAME_CONSTANTS;
    const distanceMeters = Math.floor(data.distance || 0);
    const timeSeconds = Math.floor(data.time || 0);

    this.audio = new AudioManager(this);

    // 1. Dark vignette background
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, COLORS.ASPHALT_BLACK);

    // 2. Play Claw Catch Audio & Camera Shake (Section 7.2)
    this.audio.playClawCatch();
    this.cameras.main.shake(450, 0.025);

    // 3. Claws Animation (Section 7.2: cuadros 0, 1, 2, 3 a 12 FPS sin bucle)
    // Left claws
    this.clawsLeft = this.add.sprite(WIDTH / 2 - 240, HEIGHT / 2, ASSET_KEYS.SHEETS.CLAWS, 0);
    this.clawsLeft.setScale(1.6);
    this.clawsLeft.setDepth(50);

    // Right claws
    this.clawsRight = this.add.sprite(WIDTH / 2 + 240, HEIGHT / 2, ASSET_KEYS.SHEETS.CLAWS, 0);
    this.clawsRight.setScale(1.6);
    this.clawsRight.setFlipX(true);
    this.clawsRight.setDepth(50);

    this.clawsLeft.play('claws_grab');
    this.clawsRight.play('claws_grab');

    // 4. Red flash overlay
    const redFlash = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, COLORS.ALARM_RED, 0.5);
    this.tweens.add({
      targets: redFlash,
      alpha: 0,
      duration: 500
    });

    // 5. Container for final results UI (Fades in after claw grab sequence)
    this.resultsContainer = this.add.container(WIDTH / 2, HEIGHT / 2);
    this.resultsContainer.setAlpha(0);
    this.resultsContainer.setDepth(100);

    this.createResultsUI(distanceMeters, timeSeconds);

    this.time.delayedCall(450, () => {
      this.tweens.add({
        targets: this.resultsContainer,
        alpha: 1,
        y: HEIGHT / 2,
        duration: 400,
        ease: 'Cubic.easeOut'
      });
    });

    // 6. Keyboard & Gamepad shortcuts
    this.input.keyboard.on('keydown-SPACE', () => this.restartGame());
    this.input.keyboard.on('keydown-ENTER', () => this.restartGame());
    this.input.keyboard.on('keydown-R', () => this.restartGame());
    this.input.keyboard.on('keydown-ESC', () => this.gotoMenu());

    if (this.input.gamepad) {
      this.input.gamepad.once('down', (pad, button) => {
        if (button.index === 0) { // Button A
          this.restartGame();
        } else if (button.index === 1) { // Button B
          this.gotoMenu();
        }
      });
    }
  }

  createResultsUI(distance, time) {
    // Backdrop Card
    const card = this.add.graphics();
    card.fillStyle(COLORS.ASPHALT_BLACK, 0.92);
    card.fillRoundedRect(-280, -220, 560, 440, 12);
    card.lineStyle(3, COLORS.ALARM_RED, 1);
    card.strokeRoundedRect(-280, -220, 560, 440, 12);

    // Title
    const title = this.add.text(0, -160, '¡TE HAN ATRAPADO!', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '44px',
      fontStyle: '900',
      color: COLORS.STR.ALARM_RED,
      stroke: COLORS.STR.ASPHALT_BLACK,
      strokeThickness: 8
    }).setOrigin(0.5);

    const sub = this.add.text(0, -110, 'Las sombras de la noche te alcanzaron...', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '16px',
      color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    // Score Board
    const distLabel = this.add.text(0, -50, 'DISTANCIA RECORRIDA', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '14px',
      fontStyle: '700',
      color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    const distVal = this.add.text(0, -15, `${distance} METROS`, {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '38px',
      fontStyle: '900',
      color: COLORS.STR.WARM_ORANGE
    }).setOrigin(0.5);

    const timeVal = this.add.text(0, 35, `Tiempo sobrevivido: ${time}s`, {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '16px',
      color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);

    // Restart Button
    const restartBtn = this.createButton(0, 95, 'REINTENTAR ESCAPE [ESPACIO]', COLORS.NEON_CYAN, () => {
      this.restartGame();
    });

    // Menu Button
    const menuBtn = this.createButton(0, 160, 'MENÚ PRINCIPAL [ESC]', COLORS.CONCRETE_GRAY, () => {
      this.gotoMenu();
    });

    this.resultsContainer.add([card, title, sub, distLabel, distVal, timeVal, restartBtn, menuBtn]);
  }

  createButton(x, y, text, color, callback) {
    const container = this.add.container(x, y);

    const bg = this.add.graphics();
    bg.fillStyle(color, 1);
    bg.fillRoundedRect(-180, -22, 360, 44, 6);
    bg.lineStyle(2, COLORS.ASPHALT_BLACK, 1);
    bg.strokeRoundedRect(-180, -22, 360, 44, 6);

    const label = this.add.text(0, 0, text, {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '16px',
      fontStyle: '800',
      color: COLORS.STR.ASPHALT_BLACK
    }).setOrigin(0.5);

    container.add([bg, label]);
    container.setSize(360, 44);
    container.setInteractive({ useHandCursor: true });

    container.on('pointerover', () => {
      this.tweens.add({ targets: container, scaleX: 1.05, scaleY: 1.05, duration: 100 });
    });
    container.on('pointerout', () => {
      this.tweens.add({ targets: container, scaleX: 1.0, scaleY: 1.0, duration: 100 });
    });
    container.on('pointerdown', callback);

    return container;
  }

  restartGame() {
    this.audio.playShortcut();
    this.scene.start('GameScene');
  }

  gotoMenu() {
    this.audio.playShortcut();
    this.scene.start('MenuScene');
  }
}
