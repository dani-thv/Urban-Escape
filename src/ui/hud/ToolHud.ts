import type Phaser from 'phaser';
import type { PlayerState } from '@entities/PlayerState';
import type { RunUpgrades } from '@systems/progression/RunUpgrades';
import { TOOL_ACTIONS, settings, keyLabel } from '@config/Settings';
import { TOOL_CARDS, TOOL_HAND_SECONDS } from '@systems/progression/RunUpgrades';
import { FONT, MENU_TONES } from '@ui/common/UiKit';
import { drawUpgradeIcon } from '@ui/art/UpgradeArt';
import { MaskView } from '@ui/hud/MaskView';
import { ConsumableView } from '@ui/hud/ConsumableView';

const SLOT = 41;

export class ToolHud {
  declare upgrades: RunUpgrades;
  declare effects: Phaser.GameObjects.Graphics;
  declare maskView: MaskView;
  declare consumables: ConsumableView;
  declare panel: Phaser.GameObjects.Graphics;
  declare slots: { action: typeof TOOL_ACTIONS[number]; x: number; zone: Phaser.GameObjects.Zone; key: Phaser.GameObjects.Text; time: Phaser.GameObjects.Text }[];
  declare hovered: number;
  declare tooltip: Phaser.GameObjects.Text;
  declare tint: number;

  constructor(scene: Phaser.Scene, upgrades: RunUpgrades, activate: (slot: number) => void,
    player: PlayerState, showAirEmote?: () => boolean) {
    this.upgrades = upgrades;
    this.effects = scene.add.graphics().setDepth(9);
    this.maskView = new MaskView(scene);
    this.consumables = new ConsumableView(scene, player, showAirEmote);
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

  update(w: number, h: number, delta: number) {
    const sande = this.upgrades.activeTool('sande');
    const mask = this.upgrades.activeTool('mask');
    const intensity = Math.min(1, delta / 130);
    this.tint += ((sande ? 1 : 0) - this.tint) * intensity;
    this.effects.clear();
    this.maskView.update(w, h, delta, mask);
    this.consumables.update(w, h, this.upgrades, delta);
    if (this.tint > 0.006) {
      this.effects.fillStyle(0x487b52, this.tint * 0.22).fillRect(0, 0, w, h);
    }
    this.panel.clear();
    this.slots.forEach(({ action, x, zone, key, time }, i) => {
      const tool = this.upgrades.tools[i];
      const active = tool && tool.active > 0;
      const cooling = tool && tool.cooldown > 0;
      zone.input!.cursor = tool && !active && !cooling ? 'pointer' : 'default';
      this.panel.fillStyle(active ? 0x8bae8c : tool ? MENU_TONES.AMBER : 0x514634, 1)
        .fillRect(x - 18, 79, 36, 46);
      this.panel.fillStyle(0x141310, 1).fillRect(x - 17, 80, 34, 44);
      if (tool) {
        drawUpgradeIcon(this.panel, tool.id, x, 96, 3, cooling ? 0.35 : 1);
        if (active) {
          const windup = tool.id === 'nail' ? TOOL_HAND_SECONDS.nail : tool.id === 'lung' ? TOOL_HAND_SECONDS.lung : 0;
          const effectTotal = Math.max(0.01, tool.activation - windup);
          const windingUp = windup > 0 && tool.activation - tool.active < windup;
          const frac = windingUp ? 1 : Math.max(0, Math.min(1, tool.active / effectTotal));
          this.panel.fillStyle(windingUp ? MENU_TONES.AMBER : tool.id === 'nail' ? 0xd94b3b : 0x8bae8c, 1);
          this.panel.fillRect(x - 16, 110, 32 * frac, 2);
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
      const windup = tool.id === 'nail' ? TOOL_HAND_SECONDS.nail : tool.id === 'lung' ? TOOL_HAND_SECONDS.lung : 0;
      const shownSec = Math.ceil(Math.min(tool.active, Math.max(0, tool.activation - windup)));
      const state = tool.active > 0 ? ` · ${shownSec} s` : '';
      const label = `${TOOL_CARDS[tool.id].name} · Nivel ${tool.level}${state}`;
      if (this.tooltip.text !== label) this.tooltip.setText(label);
    }
  }
}
