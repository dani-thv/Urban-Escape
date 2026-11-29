import Phaser from 'phaser';
import { GAME_CONSTANTS, COLORS, ASSET_KEYS } from '../config/GameConfig.js';
import { AudioManager } from '../systems/AudioManager.js';
import { handTracker } from '../input/HandTracker.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    const { WIDTH, HEIGHT } = GAME_CONSTANTS;
    this.audio = new AudioManager(this);

    // 1. Background Visuals
    if (this.textures.exists(ASSET_KEYS.IMAGES.BG_FAR)) {
      this.add.image(WIDTH / 2, HEIGHT / 2, ASSET_KEYS.IMAGES.BG_FAR);
    }
    if (this.textures.exists(ASSET_KEYS.IMAGES.BG_MID)) {
      this.add.image(WIDTH / 2, HEIGHT / 2, ASSET_KEYS.IMAGES.BG_MID);
    }

    // Dark comic overlay for readability
    const overlay = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, COLORS.ASPHALT_BLACK, 0.65);

    // 2. Title & Comic Branding
    const title = this.add.text(WIDTH / 2, 140, 'URBAN ESCAPE', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '68px',
      fontStyle: '900',
      color: COLORS.STR.NEON_CYAN,
      stroke: COLORS.STR.ASPHALT_BLACK,
      strokeThickness: 10,
      shadow: {
        offsetX: 4,
        offsetY: 6,
        color: COLORS.STR.ALARM_RED,
        blur: 0,
        stroke: true,
        fill: true
      }
    }).setOrigin(0.5);

    // Pulse animation on title
    this.tweens.add({
      targets: title,
      scaleX: 1.03,
      scaleY: 1.03,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.add.text(WIDTH / 2, 210, 'FIRST-PERSON RUNNER // LA NOCHE TE PERSIGUE', {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '18px',
      fontStyle: '700',
      color: COLORS.STR.WARM_ORANGE,
      stroke: COLORS.STR.ASPHALT_BLACK,
      strokeThickness: 3
    }).setOrigin(0.5);

    // 3. Play Button (Action to start)
    const playBtn = this.createComicButton(WIDTH / 2, 330, '¡INICIAR ESCAPE! [ESPACIO]', COLORS.NEON_CYAN, () => {
      this.startGame();
    });

    // 4. Camera Toggle Button (MediaPipe)
    this.handTracker = handTracker;

    this.cameraBtn = this.createComicButton(WIDTH / 2, 420, 'CONTROL POR CÁMARA: DESACTIVADO [C]', COLORS.CONCRETE_GRAY, async () => {
      await this.toggleCamera();
    });

    this.refreshCameraButton(); // The camera may still be on from a previous run

    // 5. Instruction Panels (Comic card layout)
    this.createControlsInfo(WIDTH / 2, 570);

    // 6. Keyboard shortcuts for immediate start
    this.input.keyboard.on('keydown-SPACE', () => this.startGame());
    this.input.keyboard.on('keydown-ENTER', () => this.startGame());
    this.input.keyboard.on('keydown-C', () => this.toggleCamera());

    // Gamepad start button
    if (this.input.gamepad) {
      this.input.gamepad.once('down', () => {
        this.startGame();
      });
    }
  }

  createComicButton(x, y, text, primaryColor, callback) {
    const container = this.add.container(x, y);

    const bg = this.add.graphics();
    bg.fillStyle(primaryColor, 1);
    bg.fillRoundedRect(-190, -28, 380, 56, 8);
    bg.lineStyle(3, COLORS.ASPHALT_BLACK, 1);
    bg.strokeRoundedRect(-190, -28, 380, 56, 8);

    const label = this.add.text(0, 0, text, {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '18px',
      fontStyle: '800',
      color: COLORS.STR.ASPHALT_BLACK
    }).setOrigin(0.5);

    container.add([bg, label]);
    container.setSize(380, 56);
    container.setInteractive({ useHandCursor: true });

    container.on('pointerover', () => {
      this.tweens.add({
        targets: container,
        scaleX: 1.05,
        scaleY: 1.05,
        duration: 100
      });
    });

    container.on('pointerout', () => {
      this.tweens.add({
        targets: container,
        scaleX: 1.0,
        scaleY: 1.0,
        duration: 100
      });
    });

    container.on('pointerdown', () => {
      this.audio.playShortcut();
      callback();
    });

    container.btnBg = bg;
    container.btnLabel = label;

    return container;
  }

  async toggleCamera() {
    if (this.handTracker.isRunning) {
      this.handTracker.stopCamera();
    } else {
      const ok = await this.handTracker.startCamera();
      if (!ok) {
        alert('No se pudo acceder a la cámara o el modelo de MediaPipe aún no está listo.');
      }
    }

    // The player may have left the menu while the camera was starting
    if (this.scene.isActive()) {
      this.refreshCameraButton();
    }
  }

  refreshCameraButton() {
    const active = this.handTracker.isRunning;
    const stateText = active ? 'ACTIVADO' : 'DESACTIVADO';
    const color = active ? COLORS.ENERGY_GREEN : COLORS.CONCRETE_GRAY;

    this.cameraBtn.btnLabel.setText(`CONTROL POR CÁMARA: ${stateText} [C]`);
    this.cameraBtn.btnBg.clear();
    this.cameraBtn.btnBg.fillStyle(color, 1);
    this.cameraBtn.btnBg.fillRoundedRect(-190, -28, 380, 56, 8);
    this.cameraBtn.btnBg.lineStyle(3, COLORS.ASPHALT_BLACK, 1);
    this.cameraBtn.btnBg.strokeRoundedRect(-190, -28, 380, 56, 8);
  }

  createControlsInfo(x, y) {
    const card = this.add.graphics();
    card.fillStyle(COLORS.CONCRETE_GRAY, 0.45);
    card.fillRoundedRect(x - 420, y - 75, 840, 145, 8);
    card.lineStyle(2, COLORS.METALLIC_GRAY, 0.8);
    card.strokeRoundedRect(x - 420, y - 75, 840, 145, 8);

    const helpText = [
      '🕹️  CONTROLES:',
      '• Moverse: Teclas A / D  o  Flechas Izq / Der  o  Joystick Gamepad  o  Mano Izq / Der',
      '• Saltar: Tecla W / ESPACIO / Flecha Arriba  o  Botón A  o  Mano Arriba',
      '• Agacharse: Tecla S / Flecha Abajo  o  Botón B  o  Mano Abajo',
      '• Cámara en partida: [C] activa o recalibra  |  [Shift + C] apaga',
      '⚡ Atajos Neón Cian dan impulso de velocidad y alejan al monstruo  |  ❤️ Bebidas Verdes restauran salud (+25)'
    ].join('\n');

    this.add.text(x, y - 5, helpText, {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '14px',
      color: COLORS.STR.METALLIC_GRAY,
      align: 'center',
      lineSpacing: 6
    }).setOrigin(0.5);
  }

  startGame() {
    this.audio.playShortcut();
    this.scene.start('GameScene');
  }
}
