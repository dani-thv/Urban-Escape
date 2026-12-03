import { TOOL_ACTIONS, settings, keyLabel } from '../config/Settings.js';
import { TOOL_CARDS } from '../systems/RunUpgrades.js';
import { FONT, MENU_TONES } from './UiKit.js';
import { drawUpgradeIcon } from './UpgradeArt.js';

const SLOT = 41;

export class ToolHud {
  constructor(scene, upgrades, activate) {
    this.upgrades = upgrades;
    this.effects = scene.add.graphics().setDepth(9);
    this.maskView = scene.add.graphics().setDepth(14);
    this.panel = scene.add.graphics().setDepth(25);
    const style = { fontFamily: FONT, fontSize: '11px', color: MENU_TONES.STR.IVORY };
    this.slots = TOOL_ACTIONS.map((action, i) => {
      const x = 241 + SLOT * i;
      const zone = scene.add.zone(x, 100, SLOT - 3, 46).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => { this.hovered = i; });
      zone.on('pointerout', () => { if (i === this.hovered) this.hovered = -1; });
      zone.on('pointerdown', () => activate(i));
      return {
        action, x, zone,
        key: scene.add.text(x, 119, '', style).setDepth(26).setOrigin(0.5),
        time: scene.add.text(x, 98, '', style).setDepth(26).setOrigin(0.5)
      };
    });
    this.hovered = -1;
    this.tooltip = scene.add.text(222, 137, '', {
      ...style, backgroundColor: '#15120e', padding: { x: 8, y: 5 }
    }).setDepth(26);
    this.tint = 0;
  }

  update(w, h, delta) {
    const sande = this.upgrades.activeTool('sande');
    const mask = this.upgrades.activeTool('mask');
    const intensity = Math.min(1, delta / 130);
    this.tint += ((sande ? 1 : 0) - this.tint) * intensity;
    this.effects.clear();
    this.maskView.clear();
    if (this.tint > 0.006) {
      this.effects.fillStyle(0x487b52, this.tint * 0.22).fillRect(0, 0, w, h);
    }
    if (mask) {
      const progress = Math.min(1, (mask.activation - mask.active) / 0.44);
      if (progress < 1) {
        const lift = 1 - (1 - progress) ** 2;
        const alpha = Math.min(1, (1 - progress) * 4);
        const center = w / 2;
        const y = h * (1.10 - lift * 0.60);
        const pixel = Math.max(7, Math.round(Math.min(w, h) / 68));
        for (const side of [-1, 1]) {
          const x = center + side * pixel * 4 - pixel * 1.5;
          this.maskView.fillStyle(0x4b3329, alpha).fillRect(x, y + pixel * 2, pixel * 3, Math.max(0, h - y));
          this.maskView.fillStyle(0x745646, alpha).fillRect(x, y, pixel * 3, pixel * 3);
        }
        drawUpgradeIcon(this.maskView, 'mask', center, y, pixel, alpha);
      }
    }
    this.panel.clear();
    this.slots.forEach(({ action, x, zone, key, time }, i) => {
      const tool = this.upgrades.tools[i];
      const active = tool?.active > 0;
      const cooling = tool?.cooldown > 0;
      zone.input.cursor = tool && !active && !cooling ? 'pointer' : 'default';
      this.panel.fillStyle(active ? 0x8bae8c : tool ? MENU_TONES.AMBER : 0x514634, 1)
        .fillRect(x - 18, 79, 36, 46);
      this.panel.fillStyle(0x141310, 1).fillRect(x - 17, 80, 34, 44);
      if (tool) {
        drawUpgradeIcon(this.panel, tool.id, x, 96, 3, cooling ? 0.35 : 1);
        if (active) {
          this.panel.fillStyle(0x8bae8c, 1);
          this.panel.fillRect(x - 16, 110, 32 * tool.active / tool.activation, 2);
        }
      }
      const binding = keyLabel(settings.getBindings(action).find(Boolean));
      if (key.text !== binding) key.setText(binding);
      const countdown = cooling ? `${Math.ceil(tool.cooldown)}` : '';
      if (time.text !== countdown) time.setText(countdown);
    });
    const tool = this.upgrades.tools[this.hovered];
    this.tooltip.setVisible(Boolean(tool));
    if (tool) {
      const state = tool.active > 0 ? ` · ${Math.ceil(tool.active)} s` : '';
      const label = `${TOOL_CARDS[tool.id].name} · Nivel ${tool.level}${state}`;
      if (this.tooltip.text !== label) this.tooltip.setText(label);
    }
  }
}
