import type Phaser from 'phaser';
import type { PlayerState } from '@entities/PlayerState';
import type { RunUpgrades } from '@systems/progression/RunUpgrades';
import { NAIL_RECOVERY_SECONDS, TOOL_HAND_SECONDS } from '@systems/progression/RunUpgrades';
import { settings } from '@config/Settings';
import { drawUpgradeIcon } from '@ui/art/UpgradeArt';

const ease = (t: number) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 2;
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const INJECTION_ANIM_SECONDS = 1.48;

const SKIN = { d: 0x1c1b18, s: 0x4b3329, a: 0x745646, k: 0x916e5b, cuff: 0x262420 };

export class ConsumableView {
  declare tint: Phaser.GameObjects.Graphics;
  declare hands: Phaser.GameObjects.Graphics;
  declare player: PlayerState;
  declare showAirEmote: (() => boolean) | undefined;
  declare injectionAnimAge: number;
  declare injectionWasActive: boolean;
  declare lastInjectionRemaining: number;
  declare airTime: number;

  constructor(scene: Phaser.Scene, player: PlayerState, showAirEmote?: () => boolean) {
    this.tint = scene.add.graphics().setDepth(13);
    this.hands = scene.add.graphics().setDepth(16);
    this.player = player;
    this.showAirEmote = showAirEmote;
    this.injectionAnimAge = Infinity;
    this.injectionWasActive = false;
    this.lastInjectionRemaining = 0;
    this.airTime = 0;
  }

  weaponPixel(w: number, h: number) {
    const baseSize = Math.max(4, Math.min(14, Math.round(Math.min(w, h) / 75)));
    return Math.max(3, Math.round(baseSize * 0.62));
  }

  update(w: number, h: number, upgrades: RunUpgrades, delta = 16.6) {
    this.tint.clear();
    this.hands.clear();
    const dt = Math.min(delta / 1000, 0.1);
    const unit = Math.max(3, Math.round(Math.min(w, h) / 116));
    const injection = upgrades.activeTool('injection');
    const nail = upgrades.activeTool('nail');
    const strength = upgrades.activeTool('strength');

    // Trigger independent visual animation on activation (even if re-triggered in TestLab)
    if (injection) {
      const restarted = !this.injectionWasActive || injection.active > this.lastInjectionRemaining + 0.05;
      if (restarted) this.injectionAnimAge = 0;
      this.injectionWasActive = true;
      this.lastInjectionRemaining = injection.active;
    } else {
      this.injectionWasActive = false;
      this.lastInjectionRemaining = 0;
    }

    if (this.injectionAnimAge < INJECTION_ANIM_SECONDS) {
      this.drawInjection(w, h, unit, this.injectionAnimAge);
      this.injectionAnimAge += dt;
    }

    if (nail) {
      const nailAge = nail.activation - nail.active;
      if (nailAge < TOOL_HAND_SECONDS.nail) {
        this.drawBites(w, h, unit, nailAge);
      } else {
        const effectAge = nailAge - TOOL_HAND_SECONDS.nail;
        this.drawNailImmunityOverlay(w, h, unit, effectAge, nail.active);
      }
    }
    if (strength) {
      const strAge = strength.activation - strength.active;
      if (strAge < TOOL_HAND_SECONDS.strength) {
        this.drawBoneSnap(w, h, unit, strAge);
      } else {
        const effectAge = strAge - TOOL_HAND_SECONDS.strength;
        this.drawStrengthOverlay(w, h, unit, effectAge, strength.active);
      }
    }
    if (upgrades.nailRecovery > 0) this.drawRecovery(w, h, unit, upgrades.nailRecovery);
    for (const id of ['anchor', 'lung', 'hammer', 'jumpPad'] as const) {
      const tool = upgrades.activeTool(id);
      if (tool) this.drawRoadTool(id, w, h, unit, tool.activation - tool.active);
    }
    const airborne = Boolean(this.showAirEmote?.() && !upgrades.handsBusy);
    if (airborne) {
      this.airTime += dt;
      this.drawAirEmote(w, h, this.weaponPixel(w, h), this.airTime);
    } else {
      this.airTime = 0;
    }
  }

  drawRoadTool(id: 'anchor' | 'lung' | 'hammer' | 'jumpPad', w: number, h: number, u: number, age: number) {
    const duration = TOOL_HAND_SECONDS[id];
    if (id === 'lung') {
      if (age >= duration) {
        this.tint.fillStyle(0x7b997b, 0.08).fillRect(0, 0, w, h);
        return;
      }
      this.drawLungSwap(w, h, this.weaponPixel(w, h), age, duration);
      return;
    }
    if (age >= duration) return;
    const t = age / duration;
    const lift = ease(t / 0.24) * ease((1 - t) / 0.22);
    const g = this.hands;
    const p = this.weaponPixel(w, h);
    const cx = Math.round(w / 2);

    if (id === 'anchor') {
      // Boots planted at bottom + steel anchor spike nailed THROUGH the LEFT foot with blood splatter!
      const strike = ease((t - 0.28) / 0.22);
      const bootY = Math.round(h + 4 * p - 13 * p * lift);
      for (const side of [-1, 1]) {
        const bx = cx + side * 9 * p;
        // Outlined rugged boot
        g.fillStyle(SKIN.d, 1).fillRect(bx - 5 * p, bootY - p, 10 * p, 14 * p);
        g.fillStyle(0x2a2824, 1).fillRect(bx - 4 * p, bootY, 8 * p, 12 * p);
        g.fillStyle(0x4c4337, 1).fillRect(bx - 4 * p, bootY, 8 * p, 4 * p);
        g.fillStyle(0x6b5f4f, 1).fillRect(bx - 3 * p, bootY, 5 * p, 2 * p);
        // Boot sole rim
        g.fillStyle(0x191815, 1).fillRect(bx - 4 * p, bootY + 4 * p, 8 * p, p);
      }

      // Steel anchor spike positioned directly on the LEFT boot (driven straight through it on strike)
      const spikeX = cx - 9 * p;
      const spikeY = Math.round(bootY - 6 * p + strike * 7 * p);
      // Blood stain spreading across the left boot once pierced
      if (t >= 0.40) {
        const stain = clamp01((t - 0.40) / 0.25);
        const sw = Math.round((3 + stain * 4) * p);
        g.fillStyle(0x6e1519, 0.95).fillRect(spikeX - Math.floor(sw / 2), bootY + p, sw, 3 * p);
        g.fillStyle(0xa82429, 0.9).fillRect(spikeX - p, bootY + 2 * p, 3 * p, 2 * p);
      }
      // Spike head + shaft
      g.fillStyle(SKIN.d, 1).fillRect(spikeX - 2 * p, spikeY - 3 * p, 5 * p, 3 * p);
      g.fillStyle(0xa9aa99, 1).fillRect(spikeX - p, spikeY - 2 * p, 3 * p, p);
      g.fillStyle(SKIN.d, 1).fillRect(spikeX - p, spikeY, 3 * p, Math.max(2 * p, bootY + 3 * p - spikeY));
      g.fillStyle(0x6d6e63, 1).fillRect(spikeX, spikeY, p, Math.max(p, bootY + 2 * p - spikeY));

      // Hammer swings across to smash the spike into the LEFT boot
      const hx = Math.round(cx + 6 * p - strike * 11 * p);
      const hy = Math.round(h + 6 * p - 29 * p * lift + strike * 12 * p);
      this.drawHammer(hx, hy, cx + 15 * p, h, p, t, -0.25 - strike * 0.65);

      // Blood splatter burst + subtle red pain pulse when the spike pierces the left foot
      if (t >= 0.40) {
        const bt = clamp01((t - 0.40) / 0.45);
        if (settings.get('flashes') && bt < 0.45) {
          this.tint.fillStyle(0x9c1e24, (1 - bt / 0.45) * 0.22).fillRect(0, 0, w, h);
        }
        for (let i = 0; i < 9; i++) {
          const spread = (i - 4) * (1.8 + bt * 5.5) * p;
          const arcY = -Math.sin(bt * Math.PI * 0.9) * (6 + (i % 3) * 4) * p + bt * bt * 8 * p;
          const bx = Math.round(spikeX + spread);
          const by = Math.round(bootY + p + arcY);
          const dropSize = i % 3 === 0 ? 2 * p : p;
          g.fillStyle(i % 2 === 0 ? 0xb5242b : 0x73161a, 1 - bt * 0.85).fillRect(bx, by, dropSize, dropSize);
        }
      }
    } else if (id === 'hammer') {
      // Powerful wind-up and diagonal demolition slam with motion arc
      const windup = t < 0.25 ? ease(t / 0.25) : 1;
      const swing = ease((t - 0.20) / 0.32);
      const hx = Math.round(cx + (12 * windup - swing * 11) * p);
      const hy = Math.round(h + 8 * p - (29 * lift - swing * 11) * p);
      const angle = 0.28 * windup - swing * 0.95;

      // Subtle motion smear arc during peak slam
      if (t >= 0.24 && t < 0.54) {
        const arcA = Math.sin(((t - 0.24) / 0.30) * Math.PI) * 0.35;
        g.fillStyle(0xc5beaa, arcA).fillRect(hx - 10 * p, hy - 10 * p, 14 * p, 3 * p);
        g.fillStyle(0x8e8d7e, arcA * 0.7).fillRect(hx - 12 * p, hy - 7 * p, 12 * p, 2 * p);
      }
      this.drawHammer(hx, hy, cx + 15 * p, h, p, t, angle);
    } else {
      // JumpPad deploy: right arm tosses the green pad down onto the street
      const reach = ease(t / 0.50);
      const handX = Math.round(cx + (12 - reach * 6) * p);
      const handY = Math.round(h + 8 * p - (24 * lift - reach * 4) * p);
      this.drawSlantedArm(g, handX, handY, cx + 16 * p, h, p, 8, 10);
      this.drawFist(g, handX, handY, p);

      const padFade = 1 - ease((t - 0.54) / 0.24);
      if (padFade > 0.02) {
        const px = Math.round(handX - (4 + reach * 8) * p);
        const py = Math.round(handY - (3 - reach * 7) * p);
        drawUpgradeIcon(g, 'jumpPad', px, py, 1.45 * p, padFade);
      }
    }
  }

  // Detailed pixel-art lung organ: either charred/bloody old lung or fresh wet pulsing spare lung
  drawLungOrgan(
    g: Phaser.GameObjects.Graphics,
    cx: number, cy: number, p: number,
    burned: boolean, pulseScale: number, age: number
  ) {
    const s = Math.max(2, Math.round(p * pulseScale));
    const x = Math.round(cx);
    const y = Math.round(cy);

    // Palette: old lung = scorched charcoal/necrotic maroon + blood; new lung = wet fleshy pink-crimson
    const dark = burned ? 0x261515 : 0x6e262c;
    const mid = burned ? 0x452020 : 0xa8434a;
    const hi = burned ? 0x6b2f2a : 0xd47274;
    const spec = burned ? 0xb5242b : 0xf0a8a3;
    const tube = burned ? 0x3b2220 : 0xc49c8e;

    // Trachea / windpipe at top-center
    g.fillStyle(SKIN.d, 1).fillRect(x - 2 * s, y - 9 * s, 4 * s, 5 * s);
    g.fillStyle(tube, 1).fillRect(x - s, y - 8 * s, 2 * s, 4 * s);
    g.fillStyle(SKIN.d, 1).fillRect(x - s, y - 7 * s, 2 * s, Math.max(1, Math.round(s * 0.5)));

    // Twin lung lobes (left & right anatomical curves)
    for (const side of [-1, 1]) {
      const lx = x + side * 4 * s;
      // Outer dark ink silhouette
      g.fillStyle(SKIN.d, 1).fillRect(lx - 4 * s, y - 5 * s, 8 * s, 11 * s);
      g.fillStyle(SKIN.d, 1).fillRect(lx - 5 * s, y - 3 * s, 10 * s, 8 * s);
      // Base lobe mass
      g.fillStyle(dark, 1).fillRect(lx - 3 * s, y - 4 * s, 6 * s, 9 * s);
      g.fillStyle(dark, 1).fillRect(lx - 4 * s, y - 2 * s, 8 * s, 6 * s);
      // Mid fleshy tone
      g.fillStyle(mid, 1).fillRect(lx - 2 * s, y - 3 * s, 5 * s, 7 * s);
      g.fillStyle(mid, 1).fillRect(lx - 3 * s, y - s, 6 * s, 4 * s);
      // Upper lobe highlight + wet specular glint
      g.fillStyle(hi, 1).fillRect(lx - 2 * s, y - 3 * s, 3 * s, 4 * s);
      g.fillStyle(spec, 1).fillRect(lx - s, y - 2 * s, s, 2 * s);
      // Dark fissure / scorched vein lines
      g.fillStyle(burned ? 0x160c0c : 0x521b20, 1).fillRect(lx - 2 * s, y + s, 4 * s, s);
      if (burned) {
        // Glowing ember/soot spots on the old ruined lung
        g.fillStyle(0x141010, 0.95).fillRect(lx - s, y - s, 3 * s, 3 * s);
        if (Math.sin(age * 26 + side) > 0) {
          g.fillStyle(0xc95532, 0.9).fillRect(lx, y, s, s);
        }
      }
    }

    // Dangling torn bloody vessels underneath the ripped-out old lung
    if (burned) {
      for (const ox of [-4, -1, 2, 5]) {
        const len = 3 + ((Math.abs(ox) * 3) % 4);
        g.fillStyle(SKIN.d, 1).fillRect(x + ox * s - Math.round(s * 0.5), y + 5 * s, 2 * s, len * s);
        g.fillStyle(0x9e1c22, 1).fillRect(x + ox * s, y + 5 * s, s, (len - 1) * s);
      }
    }
  }

  // Visceral first-person lung transplant: rip out old charred lung -> chest blood & strands -> toss -> blink -> shove fresh lung in
  drawLungSwap(w: number, h: number, p: number, age: number, duration: number) {
    const t = clamp01(age / duration);
    const g = this.hands;
    const cx = Math.round(w / 2);

    // 1. Blood vignette & pain blackout blink
    if (settings.get('flashes')) {
      // Crimson chest-wound vignette peaks during rip & empty-chest gasp (t: 0.14 -> 0.72)
      const bloodIntensity = Math.sin(clamp01((t - 0.10) / 0.75) * Math.PI);
      if (bloodIntensity > 0.02) {
        const border = Math.round(Math.min(w, h) * 0.08 * bloodIntensity);
        this.tint.fillStyle(0x6e0d12, bloodIntensity * 0.34).fillRect(0, 0, w, h);
        this.tint.fillStyle(0x8f141b, bloodIntensity * 0.55).fillRect(0, h - border * 2, w, border * 2);
        this.tint.fillStyle(0x540a0e, bloodIntensity * 0.45).fillRect(0, 0, w, border);
      }
      // Heavy agonizing blink right between tossing the old lung and grabbing the new one (t: 0.44 -> 0.60)
      const blink = Math.max(0, 1 - Math.abs(t - 0.52) / 0.085);
      if (blink > 0.01) {
        const lidH = blink * h * 0.54;
        this.tint.fillStyle(0x0c0506, 0.97).fillRect(0, 0, w, lidH);
        this.tint.fillRect(0, h - lidH, w, lidH);
        this.tint.fillStyle(0x631117, 0.55 * blink).fillRect(0, lidH - 6, w, 6);
        this.tint.fillRect(0, h - lidH, w, 6);
      }
      // Fresh oxygen rush tint as the new lung seats (t > 0.86)
      if (t > 0.86) {
        const fresh = (t - 0.86) / 0.14;
        this.tint.fillStyle(0x7b997b, fresh * 0.16).fillRect(0, 0, w, h);
      }
    }

    // 2. PHASE 1 (t: 0.00 -> 0.55): Rip out old charred lung with LEFT hand, stretch blood strands, and fling it away!
    if (t < 0.56) {
      if (t < 0.38) {
        // 0.00-0.16: plunge hand down into chest & grip; 0.16-0.38: violently yank upward!
        const plunge = ease(t / 0.14);
        const rip = ease((t - 0.15) / 0.22);
        const shudder = (t >= 0.10 && t < 0.34) ? Math.round(Math.sin(age * 62) * 1.4 * p) : 0;

        const organX = Math.round(cx - 2 * p + shudder);
        const organY = Math.round(h + 6 * p - plunge * 6 * p - rip * 27 * p);

        // Stretching & snapping viscous blood/tissue strands from chest bottom up to the ripped lung!
        if (rip > 0.05) {
          for (let i = 0; i < 6; i++) {
            const snapAt = 0.55 + (i % 3) * 0.16;
            if (rip < snapAt) {
              const stretch = rip / snapAt;
              const sx = organX + (i - 2.5) * 3 * p;
              const topY = organY + 5 * p;
              const thick = Math.max(2, Math.round(p * (1.3 - stretch * 0.8)));
              g.fillStyle(0x4a090d, 0.95).fillRect(sx - 1, topY, thick + 2, Math.max(0, h - topY));
              g.fillStyle(i % 2 === 0 ? 0xa81b22 : 0x7a1217, 0.95).fillRect(sx, topY, thick, Math.max(0, h - topY));
            }
          }
        }

        // Old charred/bloody lung being ripped out
        if (rip > 0.02) {
          this.drawLungOrgan(g, organX, organY, p, true, 1.05, age);
        }

        // Left arm + blood-stained fist ripping it out
        const hx = organX - 3 * p;
        const hy = organY + 4 * p;
        this.drawSlantedArm(g, hx, hy + 2 * p, cx - 15 * p, h, p, 8, 10);
        this.drawFist(g, hx, hy, p);
        // Blood soaking the knuckles & wrist
        if (t > 0.14) {
          const stain = clamp01((t - 0.14) / 0.16);
          g.fillStyle(0x96181e, 0.9 * stain).fillRect(hx - 3 * p, hy - 3 * p, 6 * p, 3 * p);
          g.fillStyle(0x630f13, 0.85 * stain).fillRect(hx - 2 * p, hy + p, 4 * p, 5 * p);
        }
      } else {
        // 0.38-0.56: Hurl the ripped-out charred lung flying off to the left!
        const toss = clamp01((t - 0.38) / 0.18);
        const startX = cx - 2 * p;
        const startY = h - 27 * p;
        const ox = Math.round(startX - toss * 44 * p);
        const oy = Math.round(startY - Math.sin(toss * Math.PI * 0.8) * 14 * p + toss * toss * 18 * p);
        this.drawLungOrgan(g, ox, oy, p, true, 1.0 - toss * 0.18, age);

        // Left hand follows through and drops out of frame
        const hx = Math.round(startX - 3 * p - toss * 18 * p);
        const hy = Math.round(startY + 4 * p + toss * 24 * p);
        this.drawSlantedArm(g, hx, hy + 2 * p, cx - 18 * p, h, p, 8, 10);
        this.drawFist(g, hx, hy, p);
        g.fillStyle(0x8f161c, 0.85).fillRect(hx - 3 * p, hy - 3 * p, 6 * p, 3 * p);
      }

      // Erupting chest blood spray & droplets (t: 0.16 -> 0.54)
      if (t >= 0.16) {
        const bt = clamp01((t - 0.16) / 0.38);
        for (let i = 0; i < 14; i++) {
          const spread = (i - 6.5) * (2.2 + bt * 6.5) * p;
          const arcY = -Math.sin(bt * Math.PI * 0.92) * (10 + (i % 4) * 6) * p + bt * bt * 14 * p;
          const bx = Math.round(cx + spread);
          const by = Math.round(h - 6 * p + arcY);
          const sz = i % 3 === 0 ? 2 * p : p;
          g.fillStyle(i % 2 === 0 ? 0xb51f26 : 0x6b0f14, 1 - bt * 0.85).fillRect(bx, by, sz, sz);
        }
      }
    }

    // 3. PHASE 2 (t: 0.52 -> 1.00): RIGHT hand brings up the fresh pulsing spare lung & shoves it into the chest!
    if (t >= 0.52) {
      const p2 = clamp01((t - 0.52) / 0.48);
      const liftIn = ease(p2 / 0.36);
      const shoveDown = ease((p2 - 0.52) / 0.38);
      const seatJolt = p2 > 0.78 ? Math.sin(((p2 - 0.78) / 0.22) * Math.PI) * 1.5 * p : 0;
      const livePulse = 1.05 + 0.07 * Math.sin(age * 28);

      const organX = Math.round(cx + (6 * (1 - shoveDown)) * p + seatJolt);
      const organY = Math.round(h + 8 * p - liftIn * 33 * p + shoveDown * 30 * p);

      // Fresh wet pulsing spare lung
      this.drawLungOrgan(g, organX, organY, p, false, livePulse, age);

      // Right arm + fist shoving the new lung down into the chest
      const hx = organX + 3 * p;
      const hy = organY + 4 * p;
      this.drawSlantedArm(g, hx, hy + 2 * p, cx + 16 * p, h, p, 8, 10);
      this.drawFist(g, hx, hy, p);

      // Wet crimson splash as the fresh lung seats firmly inside the chest!
      if (p2 >= 0.68) {
        const st = clamp01((p2 - 0.68) / 0.32);
        for (let i = 0; i < 8; i++) {
          const dx = Math.round((i - 3.5) * (2.5 + st * 5) * p);
          const dy = Math.round((-4 - Math.sin(st * Math.PI) * (7 + (i % 3) * 3)) * p);
          g.fillStyle(i % 2 === 0 ? 0xc2272f : 0x7d1419, 1 - st)
            .fillRect(cx + dx, h - 4 * p + dy, i % 3 === 0 ? 2 * p : p, p);
        }
      }
    }
  }

  // Detailed demolition sledgehammer with weapon-proportion slanted arm + fist
  drawHammer(x: number, y: number, bottomX: number, h: number, p: number, t: number, angle: number) {
    const g = this.hands;
    const shift = Math.round(Math.sin(t * Math.PI) * 2 * p);
    const hx = x + shift;
    const hy = y;

    // Wooden handle shaft (angled)
    this.drawRotatedBar(g, hx, hy, angle - Math.PI * 0.5, -4 * p, 14 * p, 1.3 * p, 0x6b4530, 0x946548);

    // Heavy beveled steel sledgehammer head at top of shaft
    const headX = hx + Math.cos(angle - Math.PI * 0.5) * 12 * p;
    const headY = hy + Math.sin(angle - Math.PI * 0.5) * 12 * p;
    this.drawRotatedBar(g, headX, headY, angle, -8 * p, 8 * p, 3.2 * p, 0x42453d, 0xa9aa99);
    // Steel strike faces on both ends
    this.drawRotatedBar(g, headX, headY, angle, -8.5 * p, -6.5 * p, 3.6 * p, 0x6d6e63, 0xbec0b0);
    this.drawRotatedBar(g, headX, headY, angle, 6.5 * p, 8.5 * p, 3.6 * p, 0x6d6e63, 0xbec0b0);

    // Weapon-proportion arm + rounded fist gripping the handle
    this.drawSlantedArm(g, hx, hy + 2 * p, bottomX, h, p, 8, 10);
    this.drawFist(g, hx, hy + p, p);
  }

  // Mid-air JumpPad emote: Butterfly-Knife (Balisong) twirl/trick in mid-air!
  drawAirEmote(w: number, h: number, p: number, airAge: number) {
    const g = this.hands;
    const cx = Math.round(w / 2);
    const lift = ease(this.player.jumpHeight / 190);
    const sway = Math.round(Math.sin(airAge * 5.2) * 2.5 * p + this.player.jumpVelocity * 0.018);
    const hx = Math.round(cx + 12 * p + sway);
    const hy = Math.round(h + 8 * p - 24 * p * lift);

    // Right arm rising from bottom-right (exact 8->10px weapon proportion)
    this.drawSlantedArm(g, hx, hy + 2 * p, cx + 19 * p, h, p, 8, 10);

    // Continuous rhythmic balisong trick cycle (0.85s per flourish: spin -> fan open -> flip closed -> snap open)
    const cycle = (airAge % 0.85) / 0.85;
    const bladeAngle = airAge * 10.5 + Math.sin(cycle * Math.PI * 2) * 0.8;
    const openWave = 0.5 + 0.5 * Math.sin(airAge * 7.4);
    const spread = (1 - openWave) * Math.PI * 0.88;

    const pivotX = hx - 2 * p;
    const pivotY = hy - 3 * p;

    // Articulated twin gunmetal balisong handles
    this.drawRotatedBar(g, pivotX, pivotY, bladeAngle + Math.PI - spread, 0, 10 * p, 1.3 * p, 0x42453d, 0x8e9082);
    this.drawRotatedBar(g, pivotX, pivotY, bladeAngle + Math.PI + spread, 0, 10 * p, 1.3 * p, 0x2f312c, 0x6d6e63);

    // Sharp steel butterfly-knife blade
    this.drawRotatedBar(g, pivotX, pivotY, bladeAngle, 0, 11.5 * p, 1.4 * p, 0x7b7e73, 0xd4d6c8);

    // Brass pivot pin
    g.fillStyle(SKIN.d, 1).fillRect(Math.round(pivotX - p), Math.round(pivotY - p), 2 * p, 2 * p);
    g.fillStyle(0xc29e5c, 1).fillRect(Math.round(pivotX - p * 0.5), Math.round(pivotY - p * 0.5), p, p);

    // Metallic glint spark at blade tip during fast spin
    if (Math.sin(airAge * 18) > 0.65) {
      const tipX = Math.round(pivotX + Math.cos(bladeAngle) * 11 * p);
      const tipY = Math.round(pivotY + Math.sin(bladeAngle) * 11 * p);
      g.fillStyle(0xe8e6d8, 0.9).fillRect(tipX - p, tipY, 3 * p, p);
      g.fillStyle(0xe8e6d8, 0.9).fillRect(tipX, tipY - p, p, 3 * p);
    }

    // Rounded 3-tone fist twirling the pivot
    this.drawFist(g, hx, hy, p);
  }

  // Helper: draw an outlined pixel-crisp rotated bar (for butterfly-knife handles & spinning syringe)
  drawRotatedBar(
    g: Phaser.GameObjects.Graphics,
    cx: number, cy: number, angle: number,
    x0: number, x1: number, halfThick: number,
    fill: number, highlight?: number, outline = SKIN.d
  ) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pt = (lx: number, ly: number) => ({
      x: Math.round(cx + lx * cos - ly * sin),
      y: Math.round(cy + lx * sin + ly * cos)
    });
    const pad = Math.max(2, Math.round(halfThick * 0.45));
    const o0 = pt(x0 - pad, -halfThick - pad);
    const o1 = pt(x1 + pad, -halfThick - pad);
    const o2 = pt(x1 + pad, halfThick + pad);
    const o3 = pt(x0 - pad, halfThick + pad);
    g.fillStyle(outline, 1).fillPoints([o0, o1, o2, o3], true);

    const p0 = pt(x0, -halfThick);
    const p1 = pt(x1, -halfThick);
    const p2 = pt(x1, halfThick);
    const p3 = pt(x0, halfThick);
    g.fillStyle(fill, 1).fillPoints([p0, p1, p2, p3], true);

    if (highlight !== undefined) {
      const h0 = pt(x0, -halfThick);
      const h1 = pt(x1, -halfThick);
      const h2 = pt(x1, -halfThick * 0.2);
      const h3 = pt(x0, -halfThick * 0.2);
      g.fillStyle(highlight, 1).fillPoints([h0, h1, h2, h3], true);
    }
  }

  // Draw the Octane-style butterfly-knife alien syringe
  drawButterflySyringe(
    g: Phaser.GameObjects.Graphics,
    cx: number, cy: number, u: number,
    bodyAngle: number, handleOpen: number, fillLevel: number, age: number
  ) {
    // Two butterfly-knife (balisong) handles pivoting from the back of the syringe barrel
    // handleOpen: 0 = folded forward around needle, 1 = flipped 180° back into a locked handle
    const cos = Math.cos(bodyAngle);
    const sin = Math.sin(bodyAngle);
    const pivotX = cx + 4 * u * cos;
    const pivotY = cy + 4 * u * sin;
    const spread = (1 - handleOpen) * Math.PI * 0.96;
    const topHandleAngle = bodyAngle - spread;
    const botHandleAngle = bodyAngle + spread;

    // Top & bottom balisong handles (gunmetal with rivets)
    this.drawRotatedBar(g, pivotX, pivotY, topHandleAngle, 0, 9.5 * u, 1.3 * u, 0x4b4d45, 0x8e9082);
    this.drawRotatedBar(g, pivotX, pivotY, botHandleAngle, 0, 9.5 * u, 1.3 * u, 0x3b3d37, 0x6d6e63);

    // Needle pointing along -cos/-sin (to the left when bodyAngle = 0)
    this.drawRotatedBar(g, cx, cy, bodyAngle, -11.5 * u, -4.5 * u, 0.7 * u, 0xb8b5a8, 0xe0ddd0);

    // Syringe glass barrel housing
    this.drawRotatedBar(g, cx, cy, bodyAngle, -5 * u, 4.5 * u, 2.2 * u, 0x262421, 0x5c5951);

    // Alien crimson serum inside glass chamber (drains as fillLevel goes 1 -> 0)
    if (fillLevel > 0.02) {
      const serumStart = -4.2 * u;
      const serumEnd = serumStart + 7.8 * u * clamp01(fillLevel);
      this.drawRotatedBar(g, cx, cy, bodyAngle, serumStart, serumEnd, 1.35 * u, 0xb52b34, 0xe36b5d, 0x45161b);
      // Tiny glowing bio-bubbles inside the liquid
      const bubbleX = serumStart + ((age * 16) % Math.max(1, serumEnd - serumStart));
      const bx = Math.round(cx + bubbleX * cos);
      const by = Math.round(cy + bubbleX * sin);
      g.fillStyle(0xf2b085, 0.9).fillRect(bx, by - Math.round(u * 0.5), u, u);
    }

    // Pivot pin in brass/amber
    g.fillStyle(SKIN.d, 1).fillRect(Math.round(pivotX - u), Math.round(pivotY - u), 2 * u, 2 * u);
    g.fillStyle(0xc29e5c, 1).fillRect(Math.round(pivotX - u * 0.5), Math.round(pivotY - u * 0.5), u, u);
  }

  // Draw a stepped diagonal pixel-art forearm rising from the bottom of the screen
  // Matches WeaponArt hands: ~8px interior at wrist widening to ~10px near camera bottom
  drawSlantedArm(
    g: Phaser.GameObjects.Graphics,
    topX: number, topY: number, bottomX: number, h: number, p: number,
    topWidth = 8, bottomWidth = 10
  ) {
    const rows = Math.max(1, Math.ceil((h - topY) / p) + 2);
    for (let r = 0; r < rows; r++) {
      const t = r / Math.max(1, rows - 1);
      const wPx = Math.round(topWidth + (bottomWidth - topWidth) * t);
      const half = Math.floor(wPx / 2);
      const cx = Math.round((topX + (bottomX - topX) * t) / p) * p;
      const y = Math.round(topY + r * p);
      // Dark outline
      g.fillStyle(SKIN.d, 1).fillRect(cx - (half + 1) * p, y, (wPx + 2) * p, p + 1);
      // Shadow base (outer left & right edges, like WeaponArt's ss...ss)
      g.fillStyle(SKIN.s, 1).fillRect(cx - half * p, y, wPx * p, p + 1);
      // Midtone core (aaa)
      const midW = Math.max(2, wPx - 4);
      g.fillStyle(SKIN.a, 1).fillRect(cx - Math.floor(midW / 2) * p, y, midW * p, p + 1);
      // Highlight stripe (k) on inner-top side
      g.fillStyle(SKIN.k, 1).fillRect(cx - Math.floor(midW / 2) * p + p, y, p, p + 1);
    }
  }

  // Draw an organic rounded pixel-art fist seamlessly connected to the wrist
  drawFist(g: Phaser.GameObjects.Graphics, cx: number, cy: number, p: number) {
    const x = Math.round(cx / p) * p;
    const y = Math.round(cy / p) * p;
    // Rounded outline (no sharp corners)
    g.fillStyle(SKIN.d, 1).fillRect(x - 4 * p, y - 4 * p, 8 * p, 7 * p);
    g.fillStyle(SKIN.d, 1).fillRect(x - 5 * p, y - 3 * p, 10 * p, 5 * p);
    // Shadow base
    g.fillStyle(SKIN.s, 1).fillRect(x - 4 * p, y - 3 * p, 8 * p, 5 * p);
    // Midtone knuckles
    g.fillStyle(SKIN.a, 1).fillRect(x - 3 * p, y - 3 * p, 6 * p, 4 * p);
    // Top-left knuckle highlights
    g.fillStyle(SKIN.k, 1).fillRect(x - 2 * p, y - 3 * p, 3 * p, 2 * p);
    // Subtle finger crease
    g.fillStyle(SKIN.s, 1).fillRect(x - 2 * p, y, 4 * p, p);
  }

  // Draw crisp pixel-art 🤘 Rock / Horns hand sign rising from the bottom (same proportion as weapon hands)
  drawRockHand(g: Phaser.GameObjects.Graphics, x: number, y: number, h: number, p: number, age: number) {
    const px = Math.round(x / p) * p;
    const py = Math.round(y / p) * p;

    // Adrenaline energy sparks around the rock sign
    for (let i = 0; i < 6; i++) {
      const phase = (age * 3.8 + i * 0.19) % 1;
      const sx = px + Math.round(Math.sin(i * 2.3 + age * 6) * (7 + phase * 5) * p);
      const sy = py - Math.round((5 + phase * 12) * p);
      g.fillStyle(i % 2 === 0 ? 0xd94848 : 0xc99654, (1 - phase) * 0.85)
        .fillRect(sx, sy, p, p);
    }

    // Diagonal forearm rising from bottom-left (exact same 8->10px weapon arm thickness)
    this.drawSlantedArm(g, px, py + 4 * p, px - 6 * p, h, p, 8, 10);

    // Palm block (outlined 3-tone, rounded corners)
    g.fillStyle(SKIN.d, 1).fillRect(px - 5 * p, py - 3 * p, 10 * p, 8 * p);
    g.fillStyle(SKIN.d, 1).fillRect(px - 6 * p, py - 2 * p, 12 * p, 6 * p);
    g.fillStyle(SKIN.s, 1).fillRect(px - 5 * p, py - 2 * p, 10 * p, 6 * p);
    g.fillStyle(SKIN.a, 1).fillRect(px - 4 * p, py - 2 * p, 8 * p, 5 * p);
    g.fillStyle(SKIN.k, 1).fillRect(px - 3 * p, py - 2 * p, 3 * p, 2 * p);

    // PINKY finger straight up (left side)
    g.fillStyle(SKIN.d, 1).fillRect(px - 6 * p, py - 10 * p, 4 * p, 9 * p);
    g.fillStyle(SKIN.a, 1).fillRect(px - 5 * p, py - 9 * p, 2 * p, 8 * p);
    g.fillStyle(SKIN.k, 1).fillRect(px - 5 * p, py - 9 * p, p, 4 * p);

    // INDEX finger straight up (right side)
    g.fillStyle(SKIN.d, 1).fillRect(px + 2 * p, py - 12 * p, 4 * p, 11 * p);
    g.fillStyle(SKIN.a, 1).fillRect(px + 3 * p, py - 11 * p, 2 * p, 10 * p);
    g.fillStyle(SKIN.k, 1).fillRect(px + 3 * p, py - 11 * p, p, 5 * p);

    // Curled middle & ring fingers in center
    g.fillStyle(SKIN.d, 1).fillRect(px - 2 * p, py - 3 * p, 4 * p, 4 * p);
    g.fillStyle(SKIN.s, 1).fillRect(px - p, py - 2 * p, 2 * p, 2 * p);
    g.fillStyle(SKIN.d, 1).fillRect(px, py - 2 * p, p, 2 * p);

    // Thumb folded across curled fingers
    g.fillStyle(SKIN.d, 1).fillRect(px - 2 * p, py, 7 * p, 4 * p);
    g.fillStyle(SKIN.a, 1).fillRect(px - p, py + p, 5 * p, 2 * p);
    g.fillStyle(SKIN.k, 1).fillRect(px, py + p, 3 * p, p);
  }

  drawInjection(w: number, h: number, _u: number, age: number) {
    // Match PistolView's exact pixel density (size * 0.62) so hands match the weapons 1:1
    const baseSize = Math.max(4, Math.min(14, Math.round(Math.min(w, h) / 75)));
    const p = Math.max(3, Math.round(baseSize * 0.62));
    const cx = Math.round(w / 2);

    // 1. Crimson adrenaline screen pulse on stab & rush
    if (settings.get('flashes')) {
      const stabPulse = Math.max(0, 1 - Math.abs(age - 0.36) / 0.14);
      const rushPulse = Math.max(0, 1 - Math.abs(age - 0.88) / 0.20) * 0.40;
      const alpha = (stabPulse + rushPulse) * 0.22;
      if (alpha > 0.005) this.tint.fillStyle(0x9c232b, alpha).fillRect(0, 0, w, h);
    }

    const g = this.hands;

    // Anchor point in center-left where the needle physically stabs into the left forearm
    const stabTargetX = cx - 4 * p;
    const stabTargetY = h - 15 * p;

    // PHASE A (0.00 -> 0.82): Left forearm rises FROM THE BOTTOM (same proportion as weapon hands)
    if (age < 0.82) {
      const enter = ease(age / 0.16);
      const stabRecoil = age >= 0.32 && age < 0.50 ? Math.sin(((age - 0.32) / 0.18) * Math.PI) * 1.5 * p : 0;
      const toRock = clamp01((age - 0.70) / 0.12);

      const wristX = Math.round(stabTargetX - 2 * p - stabRecoil - toRock * 5 * p);
      const wristY = Math.round(h + 10 * p - enter * 29 * p + stabRecoil * 0.6 + toRock * 4 * p);
      const bottomX = Math.round(cx - 14 * p);

      // Slanted left forearm rising from bottom edge (8px -> 10px taper, matching WeaponArt)
      this.drawSlantedArm(g, wristX, wristY, bottomX, h, p, 8, 10);
      // Rounded clenched left fist seamlessly attached to wrist
      this.drawFist(g, wristX, wristY - p, p);

      // Bio-vein crimson glow pulsing down the forearm while injecting (0.34 -> 0.78)
      if (age >= 0.34) {
        const veinAlpha = Math.sin(clamp01((age - 0.34) / 0.44) * Math.PI);
        g.fillStyle(0xd94848, veinAlpha * 0.95).fillRect(wristX + p, wristY + 3 * p, 2 * p, 4 * p);
        g.fillStyle(0xf09369, veinAlpha * 0.85).fillRect(wristX - p, wristY + 6 * p, p, 3 * p);
      }

      // Impact droplets bursting right at the needle contact point
      if (age >= 0.32 && age < 0.60) {
        const dt = (age - 0.32) / 0.28;
        for (let i = 0; i < 5; i++) {
          const dx = Math.round((i - 2) * (1.5 + dt * 4) * p);
          const dy = Math.round((-1 - Math.sin(dt * Math.PI) * (4 + (i % 3) * 2.5)) * p);
          g.fillStyle(i % 2 === 0 ? 0xd94848 : 0xf09369, 1 - dt)
            .fillRect(wristX + 4 * p + dx, wristY + 3 * p + dy, p, p);
        }
      }
    }

    // PHASE B (0.00 -> 0.96): Butterfly-knife syringe + right arm rising FROM THE BOTTOM-RIGHT
    if (age < 0.96) {
      if (age < 0.66) {
        // 0.00-0.28: rise & butterfly-flick open; 0.28-0.36: stab into left arm; 0.36-0.66: drain serum
        const rise = ease(age / 0.15);
        const openT = ease((age - 0.05) / 0.20);
        const stabT = ease((age - 0.28) / 0.09);
        const drainT = clamp01((age - 0.36) / 0.26);

        const flickSpin = age < 0.26 ? Math.sin((age / 0.26) * Math.PI) * -0.55 : 0;
        // When stabT=1, needle tip (sx - 11.5*p) embeds right into right edge of left forearm (~cx - 2*p)
        const sx = Math.round(cx + (17 - stabT * 8) * p);
        const sy = Math.round(h + 8 * p - rise * 23 * p + stabT * 0.5 * p);

        // Butterfly syringe (balisong handles flip open around pivot)
        this.drawButterflySyringe(g, sx, sy, p, flickSpin - stabT * 0.06, openT, 1 - drainT, age);

        // Right arm rising from bottom-right (same 8px -> 10px proportion as left arm & weapons)
        const handX = Math.round(sx + 6 * p);
        const handY = Math.round(sy + p);
        this.drawSlantedArm(g, handX, handY, cx + 16 * p, h, p, 8, 10);
        // Matching rounded right fist gripping the butterfly handles
        this.drawFist(g, handX, handY, p);
      } else {
        // 0.66-0.96: Toss empty butterfly syringe spinning up & away to the right!
        const tossT = clamp01((age - 0.66) / 0.30);
        const startX = cx + 9 * p;
        const startY = stabTargetY;
        const sx = Math.round(startX + tossT * 36 * p);
        const sy = Math.round(startY - Math.sin(tossT * Math.PI * 0.85) * 24 * p + tossT * tossT * 20 * p);
        const spin = -0.1 + tossT * Math.PI * 3.4;
        this.drawButterflySyringe(g, sx, sy, p, spin, 0.85 - tossT * 0.3, 0, age);

        // Right arm drops back down to bottom-right
        if (tossT < 0.55) {
          const drop = ease(tossT / 0.55);
          const handX = Math.round(startX + 6 * p + drop * 6 * p);
          const handY = Math.round(startY + drop * 22 * p);
          this.drawSlantedArm(g, handX, handY, cx + 16 * p, h, p, 8, 10);
          this.drawFist(g, handX, handY, p);
        }
      }
    }

    // PHASE C (0.78 -> 1.48): Left hand throws the 🤘 ROCK SIGN rising from bottom-left!
    if (age >= 0.78) {
      const rockIn = ease((age - 0.78) / 0.14);
      const rockOut = ease((INJECTION_ANIM_SECONDS - age) / 0.18);
      const lift = rockIn * rockOut;
      const pump = Math.sin((age - 0.82) * 20) * 1.4 * p * rockIn * rockOut;
      const rx = Math.round(cx - 12 * p);
      const ry = Math.round(h + 8 * p - lift * 24 * p + pump);
      this.drawRockHand(g, rx, ry, h, p, age);
    }
  }

  drawBites(w: number, h: number, _u: number, age: number) {
    const dur = TOOL_HAND_SECONDS.nail;
    if (age >= dur) return;
    const t = age / dur;
    const p = this.weaponPixel(w, h);
    const cx = Math.round(w / 2);
    const lift = ease(t / 0.24) * ease((1 - t) / 0.22);
    // Two snappy chomp jolts scaled cleanly to the faster eating duration
    const chomp1 = t >= 0.30 && t < 0.50 ? Math.sin(((t - 0.30) / 0.20) * Math.PI) : 0;
    const chomp2 = t >= 0.56 && t < 0.76 ? Math.sin(((t - 0.56) / 0.20) * Math.PI) : 0;
    const chomp = Math.max(chomp1, chomp2);

    const hx = Math.round(cx + 4 * p);
    const hy = Math.round(h + 8 * p - (29 * lift - chomp * 3.5) * p);
    const g = this.hands;

    // Weapon-proportion right arm rising from bottom-right
    this.drawSlantedArm(g, hx, hy + 2 * p, cx + 14 * p, h, p, 8, 10);

    // Rounded 3-tone fist holding the nail
    this.drawFist(g, hx, hy, p);

    // Actual 'nail' icon prominently above the fist — visibly bitten down in 2 stages!
    if (t < 0.86) {
      const stage = t < 0.42 ? 0 : t < 0.68 ? 1 : 2;
      const iconScale = stage === 0 ? p * 1.45 : stage === 1 ? p * 1.05 : p * 0.65;
      const ny = hy - Math.round((stage === 0 ? 7.5 : stage === 1 ? 6 : 4.5) * p);
      drawUpgradeIcon(g, 'nail', hx - p, ny, iconScale);
    }

    // Thumb pinching the base of the nail in front
    g.fillStyle(SKIN.d, 1).fillRect(hx - 3 * p, hy - 3 * p, 4 * p, 3 * p);
    g.fillStyle(SKIN.a, 1).fillRect(hx - 2 * p, hy - 2 * p, 2 * p, p);

    // Burst of mud & nail crumbs on each bite
    if (t >= 0.34) {
      const burstAge = t < 0.60 ? (t - 0.34) / 0.28 : (t - 0.60) / 0.32;
      if (burstAge < 1) {
        for (let i = 0; i < 7; i++) {
          const dx = Math.round((i - 3) * (1.8 + burstAge * 4.5) * p);
          const dy = Math.round((-8 - Math.sin(burstAge * Math.PI) * (5 + (i % 3) * 3) + burstAge * burstAge * 6) * p);
          g.fillStyle(i % 2 ? 0xc2a87e : 0x543c26, 1 - burstAge)
            .fillRect(hx - p + dx, hy + dy, p, p);
        }
      }
    }
  }

  // Fiery crimson tentacle-ward screen border indicating active fissure immunity
  drawNailImmunityOverlay(w: number, h: number, u: number, effectAge: number, remaining: number) {
    const fadeIn = ease(effectAge / 0.16);
    const fadeOut = remaining < 0.35 ? ease(remaining / 0.35) : 1;
    const expireFlicker = remaining < 0.45 ? 0.72 + Math.sin(effectAge * 36) * 0.28 : 1;
    const alpha = fadeIn * fadeOut * expireFlicker;
    if (alpha <= 0.02) return;

    const pulse = 0.85 + Math.sin(effectAge * 8.5) * 0.15;
    // Reddish-ember atmospheric tint + layered crimson screen vignette
    this.tint.fillStyle(0x7a1418, 0.11 * alpha * pulse).fillRect(0, 0, w, h);
    const edge = Math.max(12, Math.round(Math.min(w, h) * 0.045));
    this.tint.fillStyle(0x5c0c10, 0.28 * alpha * pulse).fillRect(0, 0, w, edge);
    this.tint.fillStyle(0x5c0c10, 0.34 * alpha * pulse).fillRect(0, h - edge, w, edge);
    this.tint.fillStyle(0x5c0c10, 0.28 * alpha * pulse).fillRect(0, edge, edge, h - edge * 2);
    this.tint.fillStyle(0x5c0c10, 0.28 * alpha * pulse).fillRect(w - edge, edge, edge, h - edge * 2);

    // Writhing pixel-art fiery-crimson tendrils creeping inward from left, right & bottom borders
    const g = this.tint;
    const px = Math.max(2, Math.round(u * 0.9));
    const tendrils: { ox: number; oy: number; dirX: number; dirY: number; len: number; phase: number }[] = [
      // Left edge tendrils
      { ox: 0, oy: h * 0.24, dirX: 1, dirY: 0.12, len: 13, phase: 0.0 },
      { ox: 0, oy: h * 0.52, dirX: 1, dirY: -0.08, len: 15, phase: 1.7 },
      { ox: 0, oy: h * 0.78, dirX: 1, dirY: -0.22, len: 17, phase: 3.1 },
      // Right edge tendrils
      { ox: w, oy: h * 0.26, dirX: -1, dirY: 0.14, len: 13, phase: 0.9 },
      { ox: w, oy: h * 0.54, dirX: -1, dirY: -0.10, len: 15, phase: 2.5 },
      { ox: w, oy: h * 0.80, dirX: -1, dirY: -0.20, len: 17, phase: 4.2 },
      // Bottom corner tendrils licking upward like dark fire
      { ox: w * 0.16, oy: h, dirX: 0.18, dirY: -1, len: 14, phase: 1.1 },
      { ox: w * 0.84, oy: h, dirX: -0.18, dirY: -1, len: 14, phase: 3.8 }
    ];

    for (const td of tendrils) {
      const segs = 9;
      for (let s = 0; s < segs; s++) {
        const f = s / (segs - 1);
        const reach = (td.len * px) * f * (0.85 + Math.sin(effectAge * 7 + td.phase) * 0.15);
        const wave = Math.sin(effectAge * 10.5 + td.phase + f * 4.2) * px * (1.2 + f * 2.6);
        const perpX = -td.dirY;
        const perpY = td.dirX;
        const x = Math.round(td.ox + td.dirX * reach + perpX * wave);
        const y = Math.round(td.oy + td.dirY * reach + perpY * wave);
        const thick = Math.max(px, Math.round(px * (3.2 - f * 2.3)));

        // Dark charred outline + crimson core + fiery ember-orange inner lick
        g.fillStyle(0x1a0608, 0.82 * alpha * (1 - f * 0.35))
          .fillRect(x - thick, y - thick, thick * 2, thick * 2);
        const coreCol = f > 0.68 ? 0xe87a35 : f > 0.38 ? 0xc42f26 : 0x7a1218;
        g.fillStyle(coreCol, 0.88 * alpha * (1 - f * 0.2))
          .fillRect(x - Math.round(thick * 0.65), y - Math.round(thick * 0.65), Math.max(px, Math.round(thick * 1.3)), Math.max(px, Math.round(thick * 1.3)));
        if (f > 0.45 && s % 2 === 1) {
          g.fillStyle(0xf5b35d, 0.85 * alpha)
            .fillRect(x - Math.round(px * 0.5), y - Math.round(px * 0.5), px, px);
        }
      }
      // Rising fiery ember spark detaching from each tendril tip
      const sparkCyc = (effectAge * 2.4 + td.phase * 0.31) % 1;
      const sx = Math.round(td.ox + td.dirX * (td.len * px * (0.7 + sparkCyc * 0.5)));
      const sy = Math.round(td.oy + td.dirY * (td.len * px * 0.7) - sparkCyc * px * 9);
      g.fillStyle(sparkCyc < 0.5 ? 0xf5b35d : 0xd94b2b, (1 - sparkCyc) * 0.85 * alpha)
        .fillRect(sx, sy, px, px);
    }
  }

  drawRecovery(w: number, h: number, u: number, remaining: number) {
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

  /** First-person two-hand animation snapping the marrow bone in half (matching injection/nail hand style). */
  drawBoneSnap(w: number, h: number, _u: number, age: number) {
    const dur = TOOL_HAND_SECONDS.strength;
    if (age >= dur) return;
    const t = age / dur;
    const p = this.weaponPixel(w, h);
    const cx = Math.round(w / 2);
    const g = this.hands;

    const enter = ease(t / 0.24);
    const exit = ease((1 - t) / 0.22);
    const lift = enter * exit;
    const snapped = t >= 0.50;
    const strain = !snapped && t >= 0.24 ? Math.sin(age * 68) * 1.1 * p : 0;
    const split = snapped ? ease((t - 0.50) / 0.26) : 0;

    // Brief bone-white flash right on the snap
    if (settings.get('flashes') && snapped && t < 0.68) {
      const flashA = (1 - (t - 0.50) / 0.18) * 0.18;
      this.tint.fillStyle(0xe8d8b5, flashA).fillRect(0, 0, w, h);
    }

    const baseY = Math.round(h + 10 * p - lift * 28 * p + strain * 0.4);
    const leftHandX = Math.round(cx - (10 + split * 8) * p + strain);
    const rightHandX = Math.round(cx + (10 + split * 8) * p - strain);
    const handY = Math.round(baseY - split * 2 * p);

    // Both forearms rising from bottom-left & bottom-right (same 8px -> 10px taper as injection)
    this.drawSlantedArm(g, leftHandX, handY + 2 * p, cx - 18 * p, h, p, 8, 10);
    this.drawSlantedArm(g, rightHandX, handY + 2 * p, cx + 18 * p, h, p, 8, 10);

    // Bone halves (joined before t=0.50, snapped apart after t=0.50)
    const drawBoneHalf = (side: -1 | 1, hx: number, hy: number) => {
      const tipX = side < 0 ? hx + 8 * p : hx - 8 * p;
      const shaftStart = Math.min(hx, tipX);
      const shaftW = Math.abs(tipX - hx) + (snapped ? -p : p);
      const tiltY = snapped ? Math.round(split * 2.5 * p) : 0;
      const by = hy - 2 * p;

      // Dark pixel outline
      g.fillStyle(SKIN.d, 1).fillRect(shaftStart - p, by - p, shaftW + 2 * p, 5 * p);
      // Outer bone joint knob protruding outside the fist
      const knobX = side < 0 ? hx - 5 * p : hx + 2 * p;
      g.fillStyle(SKIN.d, 1).fillRect(knobX - p, by - 3 * p, 5 * p, 9 * p);
      g.fillStyle(0xd8ccb2, 1).fillRect(knobX, by - 2 * p, 3 * p, 3 * p);
      g.fillStyle(0xefe6d4, 1).fillRect(knobX, by - 2 * p, 2 * p, p);
      g.fillStyle(0xb5a68c, 1).fillRect(knobX, by + 2 * p, 3 * p, 3 * p);

      // Bone shaft
      g.fillStyle(0xefe6d4, 1).fillRect(shaftStart, by, shaftW, p);
      g.fillStyle(0xd8ccb2, 1).fillRect(shaftStart, by + p, shaftW, p);
      g.fillStyle(0xa6987e, 1).fillRect(shaftStart, by + 2 * p, shaftW, p);

      // Jagged fracture teeth at break point
      if (snapped) {
        const edgeX = side < 0 ? shaftStart + shaftW : shaftStart - p;
        g.fillStyle(0x4a2e22, 1).fillRect(edgeX, by + tiltY * 0.2, p, 3 * p);
        g.fillStyle(0xefe6d4, 1).fillRect(edgeX + side * -p, by, p, p);
      }
    };

    drawBoneHalf(-1, leftHandX, handY);
    drawBoneHalf(1, rightHandX, handY);

    // Hairline stress crack right in the middle before the snap
    if (!snapped && t >= 0.28) {
      g.fillStyle(0x3a241b, 1).fillRect(cx, handY - 2 * p, p, p);
      g.fillStyle(0x3a241b, 1).fillRect(cx - p, handY - p, p, p);
      g.fillStyle(0x3a241b, 1).fillRect(cx, handY, p, p);
    }

    // Both clenched fists gripping the bone ends in front
    this.drawFist(g, leftHandX, handY, p);
    this.drawFist(g, rightHandX, handY, p);

    // Marrow-dust explosion + bone splinters bursting upward from the snap!
    if (snapped) {
      const dt = clamp01((t - 0.50) / 0.48);
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2 + 0.2;
        const dist = (2 + dt * (11 + (i % 4) * 4)) * p;
        const px = Math.round(cx + Math.cos(angle) * dist);
        const py = Math.round(handY - 2 * p + Math.sin(angle) * dist * 0.65 - dt * 8 * p);
        const sz = i % 3 === 0 ? 2 * p : p;
        const col = i % 3 === 0 ? 0xf2ead9 : i % 3 === 1 ? 0xd6c7a9 : 0x9e8f76;
        g.fillStyle(col, (1 - dt) * 0.92).fillRect(px, py, sz, sz);
      }
    }
  }

  /** Rising pixel-art upward arrows & warm amber edge glow while Hueso de médula damage boost is active. */
  drawStrengthOverlay(w: number, h: number, u: number, effectAge: number, remaining: number) {
    const fadeIn = ease(effectAge / 0.18);
    const fadeOut = remaining < 0.4 ? ease(remaining / 0.4) : 1;
    const expireFlicker = remaining < 0.5 ? 0.7 + Math.sin(effectAge * 34) * 0.3 : 1;
    const alpha = fadeIn * fadeOut * expireFlicker;
    if (alpha <= 0.02) return;

    const g = this.tint;
    const pulse = 0.85 + Math.sin(effectAge * 7.5) * 0.15;
    const edge = Math.max(10, Math.round(Math.min(w, h) * 0.032));

    // Warm subtle amber/bone vignette along edges
    g.fillStyle(0x9e7130, 0.14 * alpha * pulse).fillRect(0, 0, edge, h);
    g.fillStyle(0x9e7130, 0.14 * alpha * pulse).fillRect(w - edge, 0, edge, h);
    g.fillStyle(0x9e7130, 0.10 * alpha * pulse).fillRect(edge, h - edge, w - edge * 2, edge);

    // Rising pixel-art upward arrows (↑) along both left and right sides
    const px = Math.max(2, Math.round(u * 0.85));
    const lanes = [
      { x: Math.round(w * 0.045), phase: 0.0, speed: 0.52 },
      { x: Math.round(w * 0.088), phase: 0.48, speed: 0.62 },
      { x: Math.round(w * 0.955), phase: 0.24, speed: 0.54 },
      { x: Math.round(w * 0.912), phase: 0.72, speed: 0.60 }
    ];

    const drawUpArrow = (ax: number, ay: number, a: number) => {
      // Dark outline
      g.fillStyle(0x1b1712, a * 0.85);
      g.fillRect(ax - px, ay - 3 * px, 3 * px, px);
      g.fillRect(ax - 2 * px, ay - 2 * px, 5 * px, px);
      g.fillRect(ax - 3 * px, ay - px, 7 * px, 2 * px);
      g.fillRect(ax - px, ay + px, 3 * px, 4 * px);
      // Amber body
      g.fillStyle(0xd9a452, a);
      g.fillRect(ax, ay - 2 * px, px, px);
      g.fillRect(ax - px, ay - px, 3 * px, px);
      g.fillRect(ax - 2 * px, ay, 5 * px, px);
      g.fillRect(ax, ay + px, px, 3 * px);
      // Bright bone-ivory core highlight
      g.fillStyle(0xf4e8ce, a * 0.92);
      g.fillRect(ax, ay - px, px, 2 * px);
    };

    for (const lane of lanes) {
      for (let k = 0; k < 2; k++) {
        const cyc = (effectAge * lane.speed + lane.phase + k * 0.5) % 1;
        const ay = Math.round(h * (0.88 - cyc * 0.68));
        const arrowAlpha = Math.sin(cyc * Math.PI) * 0.88 * alpha;
        if (arrowAlpha > 0.04) drawUpArrow(lane.x, ay, arrowAlpha);
      }
    }
  }
}
