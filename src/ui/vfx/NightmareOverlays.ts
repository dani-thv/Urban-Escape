import Phaser from 'phaser';
import { FONT, MENU_TONES } from '@ui/common/UiKit';
import { settings } from '@config/Settings';
import { playSkullLaugh } from '@systems/audio/SfxSynth';

/**
 * Detailed pixel-art cranium (upper skull) and separate lower jaw so the jaw
 * chatters and laughs in sync with the macabre cackle.
 */
const SKULL_CRANIUM: string[] = [
  '....bbbbbbbb....',
  '..bbHHHHHHHHbb..',
  '.bHHbbbbbbbbHHb.',
  '.bHbbbbbbbbbbHb.',
  'bbHbbbbbbbbbbHbb',
  'bbbbkkkkkkkkbbbb',
  'bbbkkEEkkEEkkbbb',
  'bbbkkEEkkEEkkbbb',
  'bbbbkkkkkkkkbbbb',
  '.bbbbbbkkbbbbbb.',
  '.bsbbbkkkkbbbsb.',
  '..bssbbbbbbssb..',
  '...b.b.b.b.b....'
];

const SKULL_JAW: string[] = [
  '....s.s.s.s.....',
  '...bsbsbsbsb....',
  '....bbbbbbb.....',
  '.....sssss......'
];

function drawPixelSkull(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  px: number,
  jawOpenPx: number,
  eyeColor: number,
  alpha = 1
) {
  const cols = SKULL_CRANIUM[0].length;
  const totalH = (SKULL_CRANIUM.length + SKULL_JAW.length) * px;
  const left = Math.round(cx - (cols * px) / 2);
  const top = Math.round(cy - totalH / 2);

  const palette: Record<string, number> = {
    H: 0xf2e6d0,
    b: 0xc9bc9f,
    s: 0x7a6f5e,
    k: 0x0b0707,
    E: eyeColor
  };

  // Dark mouth cavity behind open jaw
  if (jawOpenPx > 0) {
    g.fillStyle(0x090505, alpha).fillRect(
      left + 3 * px,
      top + (SKULL_CRANIUM.length - 1) * px,
      (cols - 6) * px,
      jawOpenPx + 2 * px
    );
  }

  for (let r = 0; r < SKULL_CRANIUM.length; r++) {
    const row = SKULL_CRANIUM[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      g.fillStyle(palette[ch] ?? 0xc9bc9f, alpha).fillRect(left + c * px, top + r * px, px, px);
    }
  }

  const jawTop = top + SKULL_CRANIUM.length * px + Math.round(jawOpenPx);
  for (let r = 0; r < SKULL_JAW.length; r++) {
    const row = SKULL_JAW[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      g.fillStyle(palette[ch] ?? 0x7a6f5e, alpha).fillRect(left + c * px, jawTop + r * px, px, px);
    }
  }
}

/**
 * Draws layered pixel-art flames licking around and above a centered skull.
 */
function drawPixelFlames(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  px: number,
  elapsedSec: number,
  alpha: number
) {
  const cols = 28;
  const rows = 28;
  const left = Math.round(cx - (cols * px) / 2);
  const top = Math.round(cy - (rows * px) / 2 - 4 * px);

  for (let r = 0; r < rows; r++) {
    const ny = r / (rows - 1); // 0 = top flame tip, 1 = bottom base
    for (let c = 0; c < cols; c++) {
      const nx = (c - (cols - 1) / 2) / ((cols - 1) / 2); // -1..1
      const dist = Math.abs(nx);

      // Tapered flame silhouette with animated flickering tongues
      const wave1 = Math.sin(c * 0.72 + elapsedSec * 14.5 + r * 0.25) * 0.16;
      const wave2 = Math.cos(c * 1.25 - elapsedSec * 19.0 + r * 0.38) * 0.11;
      const widthAtRow = (0.18 + Math.pow(ny, 0.72) * 0.86) + wave1 + wave2;
      const heightCutoff = 0.08 + dist * 0.55 + Math.sin(c * 0.9 + elapsedSec * 16) * 0.12;
      if (dist > widthAtRow || ny < heightCutoff) continue;

      // Pixel dither noise for gritty retro fire texture
      const flicker = Math.sin(c * 3.1 + r * 2.7 - elapsedSec * 24) * 0.5 + 0.5;
      const heat = ny * 0.85 - dist * 0.42 + flicker * 0.22;

      let col: number;
      if (heat > 0.78) col = 0xfff0c2;      // hot ivory core
      else if (heat > 0.58) col = 0xf09b3a; // bright amber flame
      else if (heat > 0.36) col = 0xc94426; // deep fiery orange-red
      else col = 0x6b1714;                  // dark blood-crimson outer lick

      g.fillStyle(col, alpha * (heat > 0.36 ? 0.95 : 0.8)).fillRect(left + c * px, top + r * px, px, px);
    }
  }
}

/**
 * Unlock animation played right after defeating the first Homunculus boss:
 * 3 laughing pixel-art skulls + "DESBLOQUEASTE MODO PESADILLA" banner.
 */
export function playNightmareUnlockOverlay(scene: Phaser.Scene): void {
  const depth = 2400;
  const container = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
  const gfx = scene.add.graphics();
  const title = scene.add.text(0, 0, 'DESBLOQUEASTE MODO PESADILLA', {
    fontFamily: FONT,
    fontSize: '30px',
    fontStyle: '900',
    color: '#e85243',
    stroke: '#090606',
    strokeThickness: 6
  }).setOrigin(0.5);
  const sub = scene.add.text(0, 0, 'AHORA DISPONIBLE EN EL MENÚ PRINCIPAL', {
    fontFamily: FONT,
    fontSize: '14px',
    fontStyle: '900',
    color: MENU_TONES.STR.AMBER,
    stroke: '#090606',
    strokeThickness: 4
  }).setOrigin(0.5);

  container.add([gfx, title, sub]);
  playSkullLaugh('unlock');
  if (settings.get('screenShake')) {
    scene.cameras.main.shake(280, 0.007);
  }

  let elapsed = 0;
  const totalSec = 4.4;
  const embers = Array.from({ length: 24 }, (_, i) => ({
    xFrac: 0.18 + ((i * 37) % 64) / 100,
    yFrac: 0.32 + ((i * 53) % 36) / 100,
    speed: 18 + (i % 5) * 9,
    size: i % 3 === 0 ? 5 : 3
  }));

  const onUpdate = (_time: number, delta: number) => {
    elapsed += Math.min(delta, 100) / 1000;
    const w = scene.scale.width;
    const h = scene.scale.height;
    const cx = w / 2;
    const cy = h * 0.38;

    const fadeIn = Phaser.Math.Clamp(elapsed / 0.25, 0, 1);
    const fadeOut = elapsed > totalSec - 0.65 ? Phaser.Math.Clamp((totalSec - elapsed) / 0.65, 0, 1) : 1;
    const alpha = fadeIn * fadeOut;

    gfx.clear();
    // Dark crimson-black banner band across center
    const bandH = Math.round(Math.min(260, h * 0.42));
    gfx.fillStyle(0x090505, 0.84 * alpha).fillRect(0, cy - bandH / 2, w, bandH);
    gfx.fillStyle(0xb8352a, 0.9 * alpha)
      .fillRect(0, cy - bandH / 2, w, 3)
      .fillRect(0, cy + bandH / 2 - 3, w, 3);

    // Rising ash/ember sparks
    for (const e of embers) {
      const ex = e.xFrac * w + Math.sin(elapsed * 3.5 + e.speed) * 14;
      const ey = (cy + bandH / 2 - ((elapsed * e.speed + e.yFrac * 120) % bandH));
      gfx.fillStyle(e.size > 3 ? 0xe06834 : 0xd6ab68, 0.68 * alpha).fillRect(Math.round(ex), Math.round(ey), e.size, e.size);
    }

    // 3 laughing pixel-art skulls (chattering jaws synced to laugh cadence)
    const laughPulse = Math.max(0, Math.sin(elapsed * 19.5));
    const sidePulse = Math.max(0, Math.sin(elapsed * 19.5 + 1.1));
    const eyeGlow = laughPulse > 0.5 ? 0xff7b3b : 0xd93829;
    const pxCenter = Math.max(4, Math.round(Math.min(w / 240, h / 145)));
    const pxSide = Math.max(3, Math.round(pxCenter * 0.72));
    const bobC = Math.round(Math.sin(elapsed * 19.5) * 4);
    const bobS = Math.round(Math.sin(elapsed * 19.5 + 1.1) * 3);

    drawPixelSkull(gfx, cx - 170, cy - 28 + bobS, pxSide, sidePulse * pxSide * 2.2, eyeGlow, alpha * 0.92);
    drawPixelSkull(gfx, cx + 170, cy - 28 + bobS, pxSide, sidePulse * pxSide * 2.2, eyeGlow, alpha * 0.92);
    drawPixelSkull(gfx, cx, cy - 34 + bobC, pxCenter, laughPulse * pxCenter * 2.6, eyeGlow, alpha);

    title.setPosition(cx, cy + 56).setAlpha(alpha);
    sub.setPosition(cx, cy + 92).setAlpha(alpha * 0.92);

    if (elapsed >= totalSec) {
      scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
      container.destroy(true);
    }
  };

  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
    if (container.scene) container.destroy(true);
  });
}

/**
 * Fullscreen dark cinematic played when clicking "MODO PESADILLA" in the menu:
 * A giant flaming pixel-art skull laughing in the center of the screen saying "ESTÚPIDO",
 * then launches Nightmare Mode.
 */
export function playNightmareStartOverlay(scene: Phaser.Scene, onComplete: () => void): void {
  const depth = 3000;
  const container = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
  const gfx = scene.add.graphics();
  const tauntText = scene.add.text(0, 0, 'ESTÚPIDO', {
    fontFamily: FONT,
    fontSize: '58px',
    fontStyle: '900',
    color: '#e84133',
    stroke: '#090404',
    strokeThickness: 8
  }).setOrigin(0.5).setAlpha(0);

  container.add([gfx, tauntText]);
  playSkullLaugh('taunt');
  if (settings.get('screenShake')) {
    scene.cameras.main.shake(520, 0.012);
  }

  let elapsed = 0;
  const totalSec = 2.45;
  let finished = false;
  const sparks = Array.from({ length: 36 }, (_, i) => ({
    angle: (i / 36) * Math.PI * 2,
    radius: 65 + (i % 7) * 26,
    speed: 45 + (i % 6) * 22,
    size: i % 3 === 0 ? 6 : 4,
    phase: i * 0.7
  }));

  const onUpdate = (_time: number, delta: number) => {
    if (finished) return;
    elapsed += Math.min(delta, 100) / 1000;
    const w = scene.scale.width;
    const h = scene.scale.height;
    const cx = w / 2;
    const cy = h * 0.44;

    const fadeIn = Phaser.Math.Clamp(elapsed / 0.18, 0, 1);
    const fadeOut = elapsed > totalSec - 0.35 ? Phaser.Math.Clamp((totalSec - elapsed) / 0.35, 0, 1) : 1;
    const alpha = fadeIn * fadeOut;

    gfx.clear();
    // Pitch-dark nightmare backdrop (stays opaque at the end so scene transition is seamless)
    gfx.fillStyle(0x060304, Math.min(0.97, fadeIn * 0.97)).fillRect(0, 0, w, h);

    // Subtle pulsing crimson vignette around the edges
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 14);
    const border = Math.round(Math.min(w, h) * 0.09);
    gfx.fillStyle(0x521010, (0.28 + pulse * 0.14) * alpha)
      .fillRect(0, 0, w, border)
      .fillRect(0, h - border, w, border)
      .fillRect(0, 0, border, h)
      .fillRect(w - border, 0, border, h);

    const px = Math.max(7, Math.round(Math.min(w / 130, h / 82)));

    // Rising burning sparks around the skull
    for (const s of sparks) {
      const rise = (elapsed * s.speed + s.phase * 40) % (h * 0.72);
      const sx = cx + Math.cos(s.angle + elapsed * 0.9) * (s.radius + Math.sin(elapsed * 5 + s.phase) * 14);
      const sy = cy + 120 - rise;
      const col = rise < h * 0.25 ? 0xffe49c : rise < h * 0.48 ? 0xe86a2c : 0x9c2119;
      gfx.fillStyle(col, 0.78 * alpha).fillRect(Math.round(sx), Math.round(sy), s.size, s.size);
    }

    // Animated pixel-art fire halo behind and around the skull
    drawPixelFlames(gfx, cx, cy - px * 1.2, px, elapsed, alpha);

    // Centered laughing skull with intense jaw chatter & fiery eyes
    const cackle = Math.max(0, Math.sin(elapsed * 22));
    const headShakeX = Math.round(Math.sin(elapsed * 34) * (elapsed < 1.6 ? 4 : 1.5));
    const headBobY = Math.round(-cackle * 7);
    const eyeCol = cackle > 0.45 ? 0xfff0b8 : 0xff4929;
    drawPixelSkull(gfx, cx + headShakeX, cy + headBobY, px, cackle * px * 3.1, eyeCol, alpha);

    // Slam "ESTÚPIDO" below the skull with slight eerie jitter
    const textAppear = Phaser.Math.Clamp((elapsed - 0.14) / 0.14, 0, 1);
    const textScale = 1.45 - 0.45 * Phaser.Math.Easing.Back.Out(textAppear);
    const jitterX = elapsed < 1.5 ? Math.round((Math.random() - 0.5) * 4) : 0;
    const jitterY = elapsed < 1.5 ? Math.round((Math.random() - 0.5) * 3) : 0;
    tauntText
      .setPosition(cx + jitterX, cy + px * 14.5 + jitterY)
      .setScale(textScale)
      .setAlpha(textAppear * alpha);

    if (elapsed >= totalSec) {
      finished = true;
      scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
      onComplete();
    }
  };

  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
    if (container.scene) container.destroy(true);
  });
}
