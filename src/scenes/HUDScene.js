import Phaser from 'phaser';
import { ASSET_KEYS, VIEW } from '../config/GameConfig.js';
import { ENDLESS_CONFIG, formatMeters } from '../config/EndlessConfig.js';
import { settings, keyLabel } from '../config/Settings.js';
import { FONT, bindResize } from '../ui/UiKit.js';
import { PistolView } from '../ui/PistolView.js';
import { ToolHud } from '../ui/ToolHud.js';

const TEXT_REFRESH_MS = 100; // Text re-rasterization is expensive: ~10 Hz is plenty

export class HUDScene extends Phaser.Scene {
  constructor() {
    super('HUDScene');
  }

  create(data) {
    this.chaseSystem = data.chaseSystem;
    this.getUnderground = data.getUnderground;
    this.boss = data.boss;
    this.alienCombat = data.alienCombat;
    this.showPistolTip = data.showPistolTip;
    this.pistolView = new PistolView(this, data.pistol);
    this.toolHud = new ToolHud(this, data.upgrades, data.activateTool, data.player, data.showAirEmote);
    this.player = data.player;
    this.textTimer = 0;

    // Cached values: Graphics / Text are only redrawn when what they show changes
    this.cache = { health: -1, healthColor: -1, danger: -1, monsterColor: -1, vignette: -1 };

    // 1. Red Danger Vignette at screen borders
    this.vignette = this.add.graphics().setDepth(10);
    this.damageVignette = this.add.graphics().setDepth(18).setVisible(false);
    this.damageAge = Infinity;
    this.damageStrength = 0;
    this.damageColor = 0x9c3635;
    this.lastHealth = this.chaseSystem.health;
    this.lastTunnelHits = 0;

    // 2. Monster Claws Preview Overlay (alpha proportional when distance < 40)
    this.clawWarningLeft = this.add.image(0, 0, ASSET_KEYS.SHEETS.CLAWS, 0).setDepth(15).setAlpha(0);
    this.clawWarningRight = this.add.image(0, 0, ASSET_KEYS.SHEETS.CLAWS, 0).setFlipX(true).setDepth(15).setAlpha(0);

    // 3. Top HUD Bar Background
    this.topBar = this.add.graphics().setDepth(20);

    // 4. Health (left)
    this.healthIcon = this.add.image(42, 38, ASSET_KEYS.SHEETS.HUD_ICONS, 0).setScale(0.8).setDepth(25);
    this.heartDrops = this.add.graphics().setDepth(26);
    this.heartAge = 0;
    this.nextDrip = Phaser.Math.Between(3500, 8000);
    this.dripAge = Infinity;
    this.dripVisible = false;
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
      fontFamily: FONT, fontSize: '14px', fontStyle: '800', color: '#c1b999'
    }).setDepth(25);
    this.distanceText = this.add.text(0, 36, '0 m', {
      fontFamily: FONT, fontSize: '22px', fontStyle: '900', color: '#d2b27e'
    }).setOrigin(1, 0.5).setDepth(25);

    // 7. Shortcut Notification Banner
    this.shortcutBanner = this.add.text(0, 120, '¡IMPULSO DE ATAJO ACTIVO! +30% VEL', {
      fontFamily: FONT, fontSize: '18px', fontStyle: '900', color: '#c1b999',
      backgroundColor: '#0D1117', padding: { x: 16, y: 8 }
    }).setOrigin(0.5).setDepth(30).setVisible(false);

    // 8. Warning Text
    this.warningPulseText = this.add.text(0, 0, '¡LNX ESTÁ MUY CERCA!', {
      fontFamily: FONT, fontSize: '20px', fontStyle: '900', color: '#cf9383',
      stroke: '#11110f', strokeThickness: 5
    }).setOrigin(0.5).setDepth(30).setVisible(false);


    // 10. Pause hint + optional FPS counter (top-right, under the bar)
    const pauseKey = settings.getBindings('pause').find(Boolean);
    this.pauseHint = this.add.text(0, 84, pauseKey ? `[${keyLabel(pauseKey)}] PAUSA` : '', {
      fontFamily: FONT, fontSize: '12px', fontStyle: '800', color: '#aaa294'
    }).setOrigin(1, 0).setDepth(30);

    this.fpsText = this.add.text(0, 102, '', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: '700', color: '#a6ac96',
      backgroundColor: 'rgba(13,17,23,0.7)', padding: { x: 6, y: 3 }
    }).setOrigin(1, 0).setDepth(40);

    bindResize(this, (w, h) => this.layout(w, h));
  }

  drawBarBg(g, x, y, w) {
    g.clear();
    g.fillStyle(0x38342e, 1);
    g.fillRect(x, y, w, 24);
    g.lineStyle(2, 0x11110f, 1);
    g.strokeRect(x, y, w, 24);
  }

  /** Anchors every element to the left / center / right of the current viewport. */
  layout(w, h) {
    const cx = w / 2;

    this.topBar.clear();
    this.topBar.fillStyle(0x11110f, 0.8);
    this.topBar.fillRect(0, 0, w, 75);
    this.topBar.lineStyle(2, 0x6e6252, 0.6);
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

    this.pauseHint.x = w - 16;
    this.fpsText.x = w - 16;
    this.vignetteSize = { w, h };
    this.cache.vignette = -1;
  }

  updateVignette(alpha) {
    // Quantize so the Graphics is not rebuilt for imperceptible changes
    const q = Math.round(alpha * 40) / 40;
    if (q === this.cache.vignette) return;
    this.cache.vignette = q;

    const { w, h } = this.vignetteSize;
    this.vignette.clear();
    if (q <= 0.01) return;

    this.vignette.lineStyle(18, 0x823c38, q * 0.85);
    this.vignette.strokeRect(0, 0, w, h);
    this.vignette.lineStyle(8, 0x823c38, q * 0.5);
    this.vignette.strokeRect(9, 9, w - 18, h - 18);
  }

  updateHeart(delta, healthRatio, panic) {
    const injury = 1 - healthRatio;
    const period = Math.max(320, 1250 - injury * 570 - panic * 680);
    this.heartAge = (this.heartAge + delta) % period;
    const phase = this.heartAge / period;
    const first = Math.max(0, 1 - Math.abs(phase - 0.09) / 0.085);
    const second = Math.max(0, 1 - Math.abs(phase - 0.25) / 0.075);
    this.healthIcon.setScale(0.78 + (first + 0.48 * second) * (0.075 + injury * 0.10 + panic * 0.09));

    this.nextDrip -= delta;
    this.dripAge += delta;
    if (this.nextDrip <= 0) {
      this.dripAge = 0;
      this.nextDrip = Phaser.Math.Between(4500, 9500) * (1 - injury * 0.55);
    }
    const dripping = this.dripAge < 800;
    if (this.dripVisible || dripping) this.heartDrops.clear();
    this.dripVisible = dripping;
    if (dripping) {
      const progress = this.dripAge / 800;
      const x = this.healthIcon.x + 2;
      const y = Math.floor(this.healthIcon.y + 16 + 29 * progress ** 2);
      this.heartDrops.fillStyle(0x8e3737, 1 - progress);
      this.heartDrops.fillRect(x, y, 3, 5);
      if (healthRatio < 0.5 && progress > 0.18) this.heartDrops.fillRect(x - 4, y - 6, 2, 3);
    }
  }

  updateDamageFeedback(delta, health, underground) {
    const hits = underground?.hits ?? 0;
    const loss = this.lastHealth - health;
    const hit = loss > 3 || hits > this.lastTunnelHits;
    this.lastHealth = health;
    this.lastTunnelHits = hits;
    this.damageAge += delta;
    if (hit || (loss > 0 && this.damageAge > 540)) {
      this.damageAge = 0;
      this.damageStrength = hit ? Math.min(1, 0.68 + loss * 0.011) : 0.48;
      this.damageColor = this.alienCombat.burn ? 0xc36339 : 0x9c3635;
      if (hit) this.dripAge = 0;
    }
    if (this.damageAge >= 410) {
      if (this.damageVignette.visible) {
        this.damageVignette.clear().setVisible(false);
        this.healthIcon.clearTint();
      }
      return;
    }

    const strength = (1 - this.damageAge / 410) ** 2 * this.damageStrength;
    const flashes = settings.get('flashes');
    if (flashes && this.damageAge < 180) this.healthIcon.setTint(0xff7970);
    else this.healthIcon.clearTint();
    const { w, h } = this.vignetteSize;
    const step = Math.max(3, Math.round(h / 110));
    const g = this.damageVignette;
    g.clear().setVisible(true);
    for (let band = 0; band < 8; band++) {
      const edge = band * step;
      const alpha = strength * (1 - band / 8) * (flashes ? 0.77 : 0.32);
      g.fillStyle(this.damageColor, alpha);
      g.fillRect(0, edge, w, step);
      g.fillRect(0, h - edge - step, w, step);
      g.fillRect(edge, edge + step, step, h - (edge + step) * 2);
      g.fillRect(w - edge - step, edge + step, step, h - (edge + step) * 2);
    }
  }

  update(time, delta) {
    const { width, height } = this.scale;
    this.toolHud.update(width, height, delta);
    this.pistolView.update(width, height, Boolean(this.getUnderground()) || this.boss?.cinematic, this.showPistolTip(), this.toolHud.tint, this.player);
    if (!this.chaseSystem) return;
    const chase = this.chaseSystem;
    const underground = this.getUnderground?.();


    // 1. Health Bar (redraw only when the displayed width changes)
    const healthRatio = chase.getHealthRatio();
    const health = chase.health;
    const panic = underground ? (underground.hits ? 0.72 : 0) : Math.min(1, chase.fissureTime * 2);
    this.updateDamageFeedback(delta, health, underground);
    this.updateHeart(delta, healthRatio, panic);
    const healthWidth = Math.round(Math.max(0, 196 * healthRatio));
    const healthColor = health > 50 ? 0x777766 : (health > 25 ? 0x9c764e : 0x823c38);
    if (healthWidth !== this.cache.health || healthColor !== this.cache.healthColor) {
      this.cache.health = healthWidth;
      this.cache.healthColor = healthColor;
      this.healthBarFill.clear();
      if (healthWidth > 0) {
        this.healthBarFill.fillStyle(healthColor, 1);
        this.healthBarFill.fillRect(77, 26, healthWidth, 20);
      }
      this.healthText.setText(`${Math.round(health)} HP`);
    }

    // 2. Monster Distance Bar
    const monsterDist = chase.monsterDistance;
    const boss = this.boss?.active ? this.boss : null;
    const showBar = !boss || Boolean(boss.label);
    this.monsterIcon.setVisible(!boss);
    this.monsterBarBg.setVisible(showBar);
    this.monsterBarFill.setVisible(showBar);
    this.monsterText.setVisible(showBar);
    if (this.wasBossBar !== Boolean(boss)) {
      this.wasBossBar = Boolean(boss);
      this.monsterText.setFontSize(boss ? 11 : 12);
    }
    const remaining = boss ? boss.hp / boss.maxHp :
      underground ? 1 - underground.hits / underground.hitLimit : 1 - chase.getMonsterDangerRatio();
    const dangerWidth = Math.round(Math.max(0, 186 * remaining));
    const monsterColor = boss ? 0x823c38 : underground ? (underground.hits ? 0x823c38 : 0x9c764e) :
      (monsterDist < 40 ? 0x823c38 : (monsterDist < 70 ? 0x9c764e : 0x777766));
    if (dangerWidth !== this.cache.danger || monsterColor !== this.cache.monsterColor) {
      this.cache.danger = dangerWidth;
      this.cache.monsterColor = monsterColor;
      this.monsterBarFill.clear();
      if (dangerWidth > 0) {
        this.monsterBarFill.fillStyle(monsterColor, 1);
        this.monsterBarFill.fillRect(VIEW.cx - 93, 26, dangerWidth, 20);
      }
    }

    // setText is a no-op when the string is unchanged, so these are cheap
    if (boss) {
      this.monsterText.setText(boss.label);
    } else if (underground) {
      this.monsterText.setText(`GOLPES  ${underground.hits}/${underground.hitLimit}`);
    } else if (this.alienCombat.captive) {
      this.monsterText.setText('DISPARA PARA SALIR');
    } else if (this.alienCombat.carry) {
      this.monsterText.setText('TE ESTÁ ARRASTRANDO');
    } else if (this.alienCombat.stunned) {
      this.monsterText.setText('ATURDIDO');
    } else if (this.alienCombat.burn) {
      this.monsterText.setText('QUEMADURA');
    } else if (panic > 0) {
      this.monsterText.setText('SAL DEL CARRIL');
    } else if (monsterDist < 30) {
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
      const roadSpeed = this.alienCombat.captive || boss?.captive ? 0 : chase.playerSpeed;
      this.speedText.setText(`${Math.round((underground?.speed ?? roadSpeed) / 5) * 5} KM/H`);
      this.distanceText.setText(formatMeters(chase.totalDistanceMeters));

      if (settings.get('showFps')) {
        let fps = `${Math.round(this.game.loop.actualFps)} FPS`;
        this.fpsText.setVisible(true).setText(fps);
      } else if (this.fpsText.visible) {
        this.fpsText.setVisible(false);
      }
    }

    // 4. Claws Warning & Red Vignette when monsterDistance < 40
    if (!boss && !underground && monsterDist < 40) {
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
    this.shortcutBanner.setVisible(!underground && chase.shortcutTimer > 0);
  }

  showCycleAlert(cycleNumber) {
    const templates = ENDLESS_CONFIG.cycleAlerts;
    const text = templates[(cycleNumber - 2) % templates.length].replace('{cycle}', String(cycleNumber));
    const { width, height } = this.scale;
    const banner = this.add.text(width / 2, height * 0.24, text, {
      fontFamily: FONT,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#ff9e80',
      stroke: '#0e090a',
      strokeThickness: 5
    }).setOrigin(0.5).setDepth(60).setAlpha(0);

    this.tweens.add({
      targets: banner,
      alpha: 1,
      duration: 240,
      hold: 2000,
      yoyo: true,
      onComplete: () => banner.destroy()
    });
  }
}
