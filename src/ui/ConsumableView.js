import { NAIL_RECOVERY_SECONDS, TOOL_HAND_SECONDS } from '../systems/RunUpgrades.js';
import { settings } from '../config/Settings.js';
import { drawUpgradeIcon } from './UpgradeArt.js';

const ease = t => 1 - (1 - Math.max(0, Math.min(1, t))) ** 2;

export class ConsumableView {
  constructor(scene, player, showAirEmote) {
    this.tint = scene.add.graphics().setDepth(13);
    this.hands = scene.add.graphics().setDepth(16);
    this.player = player;
    this.showAirEmote = showAirEmote;
  }

  update(w, h, upgrades) {
    this.tint.clear();
    this.hands.clear();
    const unit = Math.max(3, Math.round(Math.min(w, h) / 116));
    const injection = upgrades.activeTool('injection');
    const nail = upgrades.activeTool('nail');
    if (injection) this.drawInjection(w, h, unit, injection.activation - injection.active);
    if (nail) this.drawBites(w, h, unit, nail.activation - nail.active);
    if (upgrades.nailRecovery > 0) this.drawRecovery(w, h, unit, upgrades.nailRecovery);
    for (const id of ['anchor', 'lung', 'hammer', 'jumpPad']) {
      const tool = upgrades.activeTool(id);
      if (tool) this.drawRoadTool(id, w, h, unit, tool.activation - tool.active);
    }
    if (this.showAirEmote?.() && !upgrades.handsBusy) this.drawAirEmote(w, h, unit);
  }

  drawRoadTool(id, w, h, u, age) {
    const duration = TOOL_HAND_SECONDS[id];
    if (id === 'lung') {
      if (age >= duration) {
        this.tint.fillStyle(0x7b997b, 0.08).fillRect(0, 0, w, h);
        return;
      }
      if (settings.get('flashes')) {
        const blink = Math.max(0, 1 - Math.abs(age / duration - 0.51) / 0.075);
        this.tint.fillStyle(0x110b0b, 0.94).fillRect(0, 0, w, blink * h * 0.5);
        this.tint.fillRect(0, h - blink * h * 0.5, w, blink * h * 0.5);
      }
    }
    if (age >= duration) return;
    const t = age / duration;
    const lift = ease(t / 0.24) * ease((1 - t) / 0.22);
    const g = this.hands;
    const x = Math.round(w * 0.57);
    const y = Math.round(h + 4 * u - 27 * u * lift);
    if (id === 'anchor') {
      const strike = ease((t - 0.27) / 0.24);
      const bootY = h + 3 * u - 14 * u * lift;
      for (const side of [-1, 1]) {
        const bootX = w * 0.5 + side * 8 * u;
        g.fillStyle(0x282723, 1).fillRect(bootX - 4 * u, bootY, 8 * u, 12 * u);
        g.fillStyle(0x51473a, 1).fillRect(bootX - 4 * u, bootY, 8 * u, 4 * u);
      }
      drawUpgradeIcon(g, 'anchor', w * 0.5 + 8 * u, bootY + strike * 2 * u, u);
      this.drawHammer(x + 4 * u, y + strike * 16 * u, h, u, t);
    } else if (id === 'hammer') {
      this.drawHammer(x + (1 - t) * 10 * u, y + ease((t - 0.18) / 0.30) * 13 * u, h, u, t);
    } else if (id === 'lung') {
      const old = t < 0.51;
      const progress = old ? t / 0.51 : (t - 0.51) / 0.49;
      const show = ease(progress / 0.30) * ease((1 - progress) / 0.22);
      const organX = Math.round(w / 2 + (old ? -1 : 1) * (4 + (1 - show) * 9) * u);
      const organY = Math.round(h + 6 * u - show * 33 * u);
      const pulse = 1.6 + 0.08 * Math.sin(age * 24);
      g.fillStyle(0x604638, 1).fillRect(organX - 5 * u, organY + 4 * u, 10 * u, Math.max(0, h - organY));
      drawUpgradeIcon(g, 'lung', organX, organY - 2 * u, u * pulse, old ? 0.81 : 1);
      g.fillStyle(0x94705a, 1).fillRect(organX - 6 * u, organY + 2 * u, 12 * u, 4 * u);
    } else {
      const reach = ease(t / 0.51);
      g.fillStyle(0x695043, 1).fillRect(x - 4 * u, y + 2 * u, 8 * u, Math.max(0, h - y));
      drawUpgradeIcon(g, 'jumpPad', x - 9 * reach * u, y - 6 * reach * u, 1.6 * u, 1 - ease((t - 0.52) / 0.22));
    }
  }

  drawHammer(x, y, h, u, t) {
    const g = this.hands;
    const shift = Math.round(4 * Math.sin(t * Math.PI));
    g.fillStyle(0x654c3d, 1).fillRect(x + (shift - 2) * u, y + 4 * u, 7 * u, Math.max(0, h - y));
    g.fillStyle(0x9c7860, 1).fillRect(x + (shift - 3) * u, y + 5 * u, 7 * u, 4 * u);
    g.fillStyle(0x806341, 1).fillRect(x + shift * u, y, 3 * u, 9 * u);
    g.fillStyle(0x363832, 1).fillRect(x - 6 * u, y - 3 * u, 14 * u, 5 * u);
    g.fillStyle(0x9d9e8d, 1).fillRect(x - 6 * u, y - 3 * u, 13 * u, u);
    g.fillStyle(0x696c60, 1).fillRect(x - 7 * u, y - 2 * u, 3 * u, 5 * u);
  }

  drawAirEmote(w, h, u) {
    const lift = ease(this.player.jumpHeight / 210);
    const x = Math.round(w * 0.67 + this.player.jumpVelocity * 0.024);
    const y = h + 3 * u - Math.round(23 * lift) * u;
    const g = this.hands;
    g.fillStyle(0x47352c, 1).fillRect(x - u, y + 7 * u, 9 * u, Math.max(0, h - y));
    g.fillStyle(0x98745d, 1).fillRect(x - 3 * u, y + u, 11 * u, 7 * u);
    g.fillRect(x - 3 * u, y - 6 * u, 3 * u, 9 * u);
    g.fillRect(x + u, y - 8 * u, 3 * u, 11 * u);
    g.fillStyle(0x6e503f, 1).fillRect(x + 4 * u, y - 2 * u, 4 * u, 6 * u);
  }

  drawInjection(w, h, u, age) {
    if (settings.get('flashes')) {
      const pulse = Math.max(0, 1 - Math.abs(age - 0.21) / 0.16)
        + Math.max(0, 1 - Math.abs(age - 0.52) / 0.15) * 0.52;
      this.tint.fillStyle(0x871f26, pulse * 0.22).fillRect(0, 0, w, h);
    }
    if (age >= TOOL_HAND_SECONDS.injection) return;
    const lift = ease(age / 0.18) * ease((TOOL_HAND_SECONDS.injection - age) / 0.18);
    const press = ease((age - 0.15) / 0.15);
    const g = this.hands;
    const x = Math.round(w * 0.53 - press * 4 * u);
    const y = Math.round(h + 8 * u - lift * 25 * u);
    g.fillStyle(0x3d3029, 1).fillRect(x - 16 * u, y + 3 * u, 15 * u, Math.max(0, h - y + 2 * u));
    g.fillStyle(0x8d6954, 1).fillRect(x - 15 * u, y + 2 * u, 14 * u, 6 * u);
    g.fillStyle(0x191613, 1).fillRect(x - u, y - 2 * u, 11 * u, 7 * u);
    g.fillStyle(0x756e63, 1).fillRect(x, y - u, 8 * u, 5 * u);
    g.fillStyle(0x37262a, 1).fillRect(x + u, y, 6 * u, 3 * u);
    for (let i = 0; i < 5; i++) {
      const drift = Math.round(Math.sin(age * 23 - i * 0.8));
      g.fillStyle(i === 0 ? 0xc77b68 : 0xa75155, 1);
      g.fillRect(x + (6 - i * 0.9 - press * 2) * u, y + (1 + drift) * u, u, u);
    }
    g.fillStyle(0xada79a, 1).fillRect(x - 5 * u, y + u, 5 * u, u);
    g.fillStyle(0x876450, 1).fillRect(x + 8 * u, y + 2 * u, 6 * u, 8 * u);
    g.fillStyle(0x4b382c, 1).fillRect(x + 10 * u, y + 8 * u, 6 * u, Math.max(0, h - y));
  }

  drawBites(w, h, u, age) {
    if (age >= TOOL_HAND_SECONDS.nail) return;
    const lift = ease(age / 0.23) * ease((TOOL_HAND_SECONDS.nail - age) / 0.19);
    const bite = Math.abs(Math.sin(age * 19));
    const x = w * 0.55;
    const y = h + 7 * u - (25 + bite * 3) * u * lift;
    const g = this.hands;
    g.fillStyle(0x4a382e, 1).fillRect(x + 4 * u, y + 4 * u, 8 * u, Math.max(0, h - y));
    g.fillStyle(0x896751, 1).fillRect(x, y + 2 * u, 10 * u, 6 * u);
    if (age < 0.64) drawUpgradeIcon(g, 'nail', x, y, u * (age < 0.38 ? 1.25 : 0.8));
    if (age > 0.28) {
      for (let i = 0; i < 5; i++) {
        const rise = (age * 8 + i * 0.27) % 1;
        g.fillStyle(i % 2 ? 0xb57b51 : 0x735036, 1 - rise);
        g.fillRect(x + (i - 2) * u * 4 * rise, y - (3 + rise * 8) * u, u, u);
      }
    }
  }

  drawRecovery(w, h, u, remaining) {
    const age = NAIL_RECOVERY_SECONDS - remaining;
    const intensity = Math.sin(Math.PI * age / NAIL_RECOVERY_SECONDS);
    this.tint.fillStyle(0x493f22, intensity * 0.10).fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const flight = (age * 2.8 + i * 0.13) % 1;
      const spread = (i % 7 - 3) * (1 + flight * 4) * u;
      const x = w / 2 + spread + Math.sin(age * 22) * 2 * u;
      const y = h * 0.94 - (flight * (1 - flight) * 72 - flight * 5) * u;
      this.hands.fillStyle(i % 2 ? 0x806739 : 0x53472b, intensity * (1 - flight * 0.54));
      this.hands.fillRect(x, y, Math.ceil((1 + flight * 2) * u), u * 2);
    }
  }
}
