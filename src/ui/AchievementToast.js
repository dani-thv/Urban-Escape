/**
 * Escape LNX - Steam-style pixel-art achievement toast (bottom-right corner).
 * Lives in the DOM above the Phaser canvas with pointer-events: none so it
 * never pauses the game, never blocks input, and persists across scene changes
 * (including GameScene -> GameOverScene).
 */
import { renderPixelIconToCanvas } from './PixelIcons.js';
import { playAchievementJingle } from '../systems/AudioManager.js';

const DISPLAY_MS = 4000;
const ANIM_MS = 320;

let styleInjected = false;

function ensureStyles() {
  if (styleInjected || typeof document === 'undefined') return;
  styleInjected = true;
  const style = document.createElement('style');
  style.id = 'lnx-achievement-toast-styles';
  style.textContent = `
    #lnx-toast-host {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 1200;
      pointer-events: none;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-family: Consolas, monospace;
    }
    .lnx-toast {
      display: flex;
      align-items: center;
      gap: 12px;
      width: min(350px, calc(100vw - 32px));
      padding: 10px 14px;
      background: #0e0d0c;
      border: 3px solid #d6ab68;
      box-shadow: 0 0 0 2px #0b0b0b, inset 0 0 0 2px #2d251a, 0 8px 20px rgba(0, 0, 0, 0.72);
      color: #fff0d7;
      transform: translateX(120%);
      opacity: 0;
      transition: transform ${ANIM_MS}ms steps(8, end), opacity ${ANIM_MS}ms linear;
    }
    .lnx-toast.visible {
      transform: translateX(0);
      opacity: 1;
    }
    .lnx-toast.leaving {
      transform: translateY(140%);
      opacity: 0;
    }
    .lnx-toast-icon-box {
      flex: 0 0 48px;
      width: 48px;
      height: 48px;
      background: #1a1814;
      border: 2px solid #514634;
      display: grid;
      place-items: center;
    }
    .lnx-toast-icon-box canvas {
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      width: 36px;
      height: 36px;
    }
    .lnx-toast-body {
      min-width: 0;
      flex: 1;
    }
    .lnx-toast-kicker {
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.1em;
      color: #d6ab68;
      margin-bottom: 2px;
    }
    .lnx-toast-title {
      font-size: 14px;
      font-weight: 900;
      color: #fff0d7;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-bottom: 2px;
    }
    .lnx-toast-desc {
      font-size: 11px;
      color: #aaa294;
      line-height: 1.25;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
  `;
  document.head.appendChild(style);
}

class AchievementToastQueue {
  constructor() {
    this.queue = [];
    this.showing = false;
    this.host = null;
  }

  getHost() {
    if (typeof document === 'undefined') return null;
    ensureStyles();
    if (!this.host || !document.body.contains(this.host)) {
      this.host = document.createElement('div');
      this.host.id = 'lnx-toast-host';
      document.body.appendChild(this.host);
    }
    // Shift above webcam preview if hand-tracking webcam is visible in bottom-right
    const webcam = document.getElementById('webcam-container');
    const webcamVisible = webcam && getComputedStyle(webcam).display !== 'none';
    this.host.style.bottom = webcamVisible ? '174px' : '16px';
    return this.host;
  }

  enqueue(achievement) {
    this.queue.push(achievement);
    if (!this.showing) this.next();
  }

  next() {
    if (!this.queue.length) {
      this.showing = false;
      return;
    }
    const host = this.getHost();
    if (!host) {
      this.queue.length = 0;
      this.showing = false;
      return;
    }
    this.showing = true;
    const item = this.queue.shift();

    const card = document.createElement('div');
    card.className = 'lnx-toast';

    const iconBox = document.createElement('div');
    iconBox.className = 'lnx-toast-icon-box';
    const canvas = document.createElement('canvas');
    renderPixelIconToCanvas(canvas, item.icon, 4);
    iconBox.appendChild(canvas);

    const body = document.createElement('div');
    const kicker = document.createElement('div');
    kicker.className = 'lnx-toast-kicker';
    kicker.textContent = '¡LOGRO DESBLOQUEADO!';

    const title = document.createElement('div');
    title.className = 'lnx-toast-title';
    title.textContent = item.name;

    const desc = document.createElement('div');
    desc.className = 'lnx-toast-desc';
    desc.textContent = item.shortDesc || item.desc;

    body.className = 'lnx-toast-body';
    body.append(kicker, title, desc);
    card.append(iconBox, body);
    host.appendChild(card);

    // Trigger entry animation on next frame + play chiptune "turu~" jingle
    requestAnimationFrame(() => {
      card.classList.add('visible');
      playAchievementJingle();
    });

    setTimeout(() => {
      card.classList.remove('visible');
      card.classList.add('leaving');
      setTimeout(() => {
        card.remove();
        this.next();
      }, ANIM_MS + 40);
    }, DISPLAY_MS);
  }
}

export const achievementToast = new AchievementToastQueue();
