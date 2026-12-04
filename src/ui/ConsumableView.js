import { NAIL_RECOVERY_SECONDS, TOOL_HAND_SECONDS } from '../systems/RunUpgrades.js';
import { settings } from '../config/Settings.js';
import { drawUpgradeIcon } from './UpgradeArt.js';

const ease = t => 1 - (1 - Math.max(0, Math.min(1, t))) ** 2;

export class ConsumableView {
  constructor(scene) {
    this.tint = scene.add.graphics().setDepth(13);
    this.hands = scene.add.graphics().setDepth(16);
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
