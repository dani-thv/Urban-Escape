import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig.js';
import { settings, QUALITY_LABELS } from '../config/Settings.js';
import { AudioManager } from '../systems/AudioManager.js';
import {
  FONT, bindResize, createBackdrop, createComicButton, createOptionRow, drawPanel, titleText, MenuNavigator
} from '../ui/UiKit.js';

const QUALITY_ORDER = ['low', 'medium', 'high'];
const HAND_SENSITIVITY = [
  { value: 0.18, label: 'BAJA' },
  { value: 0.14, label: 'MEDIA' },
  { value: 0.10, label: 'ALTA' }
];
const HAND_RATES = [15, 20, 30];
const HAND_DELEGATES = ['CPU', 'GPU'];

const PANEL_W = 720;
const ROW_GAP = 54;

const pct = (v) => `${Math.round(v * 100)}%`;
const yesNo = (v) => (v ? 'SÍ' : 'NO');

/** Cycles through a list, wrapping around. */
function cycle(list, current, dir) {
  const i = list.indexOf(current);
  return list[(((i < 0 ? 0 : i) + dir) % list.length + list.length) % list.length];
}

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('SettingsScene');
  }

  create(data) {
    this.returnTo = (data && data.returnTo) || 'MenuScene';
    this.scene.bringToTop();
    this.audio = new AudioManager(this);

    this.backdrop = createBackdrop(this, 0.7);
    this.root = this.add.container(0, 0);

    const panel = this.add.graphics();
    const title = titleText(this, 0, 0, 'AJUSTES', 46);

    const volumeRow = (label, key) => ({
      label,
      getText: () => pct(settings.get(key)),
      onChange: (dir) => settings.set(key, Phaser.Math.Clamp(Math.round((settings.get(key) + dir * 0.1) * 10) / 10, 0, 1))
    });
    const toggleRow = (label, key) => ({
      label,
      getText: () => yesNo(settings.get(key)),
      onChange: () => settings.set(key, !settings.get(key))
    });

    const rowDefs = [
      { section: 'AUDIO' },
      volumeRow('Volumen general', 'masterVolume'),
      volumeRow('Música / gruñido', 'musicVolume'),
      volumeRow('Efectos de sonido', 'sfxVolume'),
      { section: 'GRÁFICOS Y PANTALLA' },
      {
        label: 'Calidad gráfica',
        getText: () => QUALITY_LABELS[settings.get('quality')],
        onChange: (dir) => settings.set('quality', cycle(QUALITY_ORDER, settings.get('quality'), dir))
      },
      toggleRow('Temblor de cámara', 'screenShake'),
      toggleRow('Destellos de color', 'flashes'),
      toggleRow('Mostrar FPS', 'showFps'),
      {
        label: 'Pantalla completa',
        getText: () => yesNo(this.scale.isFullscreen),
        onChange: () => this.scale.toggleFullscreen()
      },
      { section: 'CONTROL POR CÁMARA (MANO)' },
      {
        label: 'Frecuencia de detección',
        getText: () => `${settings.get('handRateHz')} Hz`,
        onChange: (dir) => settings.set('handRateHz', cycle(HAND_RATES, settings.get('handRateHz'), dir))
      },
      {
        // CPU runs in its own thread without touching the GPU the game uses
        label: 'Procesador de la cámara',
        getText: () => (settings.get('handDelegate') === 'GPU' ? 'GPU' : 'CPU (recom.)'),
        onChange: (dir) => settings.set('handDelegate', cycle(HAND_DELEGATES, settings.get('handDelegate'), dir))
      },
      {
        label: 'Sensibilidad vertical',
        getText: () => {
          const current = settings.get('handSensitivity');
          const match = HAND_SENSITIVITY.find(s => Math.abs(s.value - current) < 0.001);
          return match ? match.label : 'MEDIA';
        },
        onChange: (dir) => {
          const values = HAND_SENSITIVITY.map(s => s.value);
          const current = values.find(v => Math.abs(v - settings.get('handSensitivity')) < 0.001) ?? 0.14;
          settings.set('handSensitivity', cycle(values, current, dir));
        }
      }
    ];

    const items = [];
    const content = [panel, title];
    let y = -10;
    this.rows = [];

    for (const def of rowDefs) {
      if (def.section) {
        y += 12;
        content.push(this.add.text(-PANEL_W / 2 + 50, y, def.section, {
          fontFamily: FONT, fontSize: '14px', fontStyle: '900', color: COLORS.STR.WARM_ORANGE
        }).setOrigin(0, 0.5));
        y += 30;
        continue;
      }
      const row = createOptionRow(this, 0, y, { ...def, width: PANEL_W - 80 });
      items.push(row);
      this.rows.push(row);
      content.push(row);
      y += ROW_GAP;
    }

    y += 16;
    const resetBtn = createComicButton(this, -150, y, 'RESTAURAR VALORES', COLORS.WARM_ORANGE, () => this.resetAll(), { width: 270, height: 48, fontSize: 16 });
    const backBtn = createComicButton(this, 150, y, 'VOLVER [ESC]', COLORS.NEON_CYAN, () => this.close(), { width: 270, height: 48, fontSize: 16 });
    items.push(resetBtn, backBtn);
    content.push(resetBtn, backBtn);

    const hint = this.add.text(0, y + 50, '↑↓ elegir opción  ·  ←→ cambiar valor  ·  ESC volver', {
      fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: COLORS.STR.METALLIC_GRAY
    }).setOrigin(0.5);
    content.push(hint);

    // Panel spans from the title to the hint
    this.contentTop = -80;
    this.contentHeight = y + 80 - this.contentTop;
    title.setY(this.contentTop + 40);
    drawPanel(panel, 0, this.contentTop + this.contentHeight / 2, PANEL_W, this.contentHeight);
    this.root.add(content);

    this.nav = new MenuNavigator(this, items, {
      onBack: () => this.close(),
      onMove: () => this.audio.playUiMove()
    });

    // Keep the fullscreen row accurate when the player presses F11 / Esc
    const refreshRows = () => this.rows.forEach(r => r.refresh());
    this.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, refreshRows);
    this.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, refreshRows);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, refreshRows);
      this.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, refreshRows);
    });

    bindResize(this, (w, h) => this.layout(w, h));
  }

  layout(w, h) {
    this.backdrop.setSize(w, h);
    // Scale the whole panel down on short windows so every option stays visible
    const scale = Math.min(1, (h - 30) / this.contentHeight, (w - 30) / PANEL_W);
    this.root.setScale(scale);
    this.root.setPosition(w / 2, h / 2 - (this.contentTop + this.contentHeight / 2) * scale);
  }

  resetAll() {
    this.audio.playShortcut();
    settings.resetAll();
    this.rows.forEach(r => r.refresh());
  }

  close() {
    this.audio.playShortcut();
    this.scene.stop();
    this.scene.resume(this.returnTo);
  }
}
