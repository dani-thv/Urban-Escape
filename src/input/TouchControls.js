/**
 * On-screen touch controls for mobile browsers (landscape-first).
 * Mounted inside #game-container so controls remain visible in fullscreen.
 * Dispatches standard KeyboardEvents so every scene (gameplay, menus,
 * card selection, pause, game over, almanac) works with the same buttons.
 */
import { drawUpgradeIcon } from '../ui/UpgradeArt.js';

const BUTTON_KEYS = {
  up:     { key: 'ArrowUp',    code: 'ArrowUp',    keyCode: 38 },
  down:   { key: 'ArrowDown',  code: 'ArrowDown',  keyCode: 40 },
  left:   { key: 'ArrowLeft',  code: 'ArrowLeft',  keyCode: 37 },
  right:  { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  fire:   { key: 'j',          code: 'KeyJ',       keyCode: 74 },
  reload: { key: 'r',          code: 'KeyR',       keyCode: 82 },
  pause:  { key: 'p',          code: 'KeyP',       keyCode: 80 },
  esc:    { key: 'Escape',     code: 'Escape',     keyCode: 27 },
  tool1:  { key: 'e',          code: 'KeyE',       keyCode: 69 },
  tool2:  { key: 'q',          code: 'KeyQ',       keyCode: 81 },
  tool3:  { key: 'c',          code: 'KeyC',       keyCode: 67 },
  tool4:  { key: 'x',          code: 'KeyX',       keyCode: 88 },
  tool5:  { key: 'f',          code: 'KeyF',       keyCode: 70 }
};

let touchRoot = null;
let skillSlots = null;

export function isTouchDevice() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('touch') === '1') return true;
  if (params.get('touch') === '0') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    navigator.maxTouchPoints > 0 ||
    'ontouchstart' in window
  );
}

/** Shows or hides the E/Q/C/X/F skill grid (only visible during active gameplay). */
export function setTouchInGame(inGame) {
  if (!touchRoot) return;
  touchRoot.classList.toggle('tc-in-game', Boolean(inGame));
  if (!inGame && skillSlots) {
    for (const slot of skillSlots) {
      slot.lastKey = '';
      slot.ctx.clearRect(0, 0, slot.canvas.width, slot.canvas.height);
      slot.cd.textContent = '';
      slot.bar.style.width = '0%';
      slot.btn.classList.remove('has-tool', 'is-active', 'is-cooling');
    }
  }
}

/** Syncs equipped tool icons, active bars and cooldowns into the 5 mobile skill boxes. */
export function syncTouchSkills(tools) {
  if (!skillSlots || !tools) return;
  for (let i = 0; i < skillSlots.length; i++) {
    const slot = skillSlots[i];
    const tool = tools[i] || null;
    const active = tool && tool.active > 0;
    const cooling = tool && tool.cooldown > 0;
    const countdown = cooling ? `${Math.ceil(tool.cooldown)}` : '';
    const iconKey = `${tool?.id || ''}|${cooling ? '1' : '0'}`;

    if (slot.lastKey !== iconKey) {
      slot.lastKey = iconKey;
      const { ctx, canvas } = slot;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (tool) {
        const adapter = {
          fillStyle(color, alpha = 1) {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
          },
          fillRect(x, y, w, h) {
            ctx.fillRect(x, y, w, h);
          }
        };
        drawUpgradeIcon(adapter, tool.id, canvas.width / 2, canvas.height / 2, 2, cooling ? 0.35 : 1);
        ctx.globalAlpha = 1;
      }
    }

    slot.btn.classList.toggle('has-tool', Boolean(tool));
    slot.btn.classList.toggle('is-active', Boolean(active));
    slot.btn.classList.toggle('is-cooling', Boolean(cooling));

    if (slot.cd.textContent !== countdown) {
      slot.cd.textContent = countdown;
    }

    const pct = active && tool.activation > 0
      ? `${Math.max(0, Math.min(100, (tool.active / tool.activation) * 100)).toFixed(1)}%`
      : '0%';
    if (slot.bar.style.width !== pct) {
      slot.bar.style.width = pct;
    }
  }
}

function dispatchKey(type, spec) {
  const ev = new KeyboardEvent(type, {
    key: spec.key,
    code: spec.code,
    keyCode: spec.keyCode,
    which: spec.keyCode,
    bubbles: true,
    cancelable: true
  });
  // Ensure legacy keyCode/which getters match in browsers that ignore them in init
  if (ev.keyCode !== spec.keyCode) {
    Object.defineProperty(ev, 'keyCode', { get: () => spec.keyCode });
  }
  if (ev.which !== spec.keyCode) {
    Object.defineProperty(ev, 'which', { get: () => spec.keyCode });
  }
  window.dispatchEvent(ev);
}

function lockLandscape() {
  try {
    const lock = window.screen?.orientation?.lock?.('landscape');
    if (lock && typeof lock.catch === 'function') lock.catch(() => {});
  } catch {
    // Ignore on browsers that do not support orientation lock (e.g. iOS Safari)
  }
}

function skillButtonMarkup(action, letter, extraClass) {
  return `
    <button type="button" class="tc-btn tc-skill ${extraClass}" data-action="${action}" aria-label="Habilidad ${letter}">
      <div class="tc-skill-box">
        <canvas class="tc-skill-icon" width="32" height="26"></canvas>
        <span class="tc-skill-cd"></span>
        <span class="tc-skill-bar"></span>
      </div>
      <span class="tc-skill-key">${letter}</span>
    </button>
  `;
}

export function initTouchControls(game = null) {
  if (!isTouchDevice()) return null;
  if (document.getElementById('touch-controls')) return null;

  // Mount inside #game-container so Phaser fullscreen keeps controls & rotate overlay visible
  const host = document.getElementById('game-container') || document.body;

  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.setAttribute('aria-label', 'Controles táctiles');
  root.innerHTML = `
    <div class="tc-dpad" data-tc-group="dpad">
      <button type="button" class="tc-btn tc-dir tc-up" data-action="up" aria-label="Arriba / Saltar">
        <span class="tc-arrow">▲</span>
      </button>
      <button type="button" class="tc-btn tc-dir tc-left" data-action="left" aria-label="Izquierda">
        <span class="tc-arrow">◀</span>
      </button>
      <button type="button" class="tc-btn tc-dir tc-right" data-action="right" aria-label="Derecha">
        <span class="tc-arrow">▶</span>
      </button>
      <button type="button" class="tc-btn tc-dir tc-down" data-action="down" aria-label="Abajo / Agacharse">
        <span class="tc-arrow">▼</span>
      </button>
    </div>

    <div class="tc-actions">
      <div class="tc-right-grid">
        ${skillButtonMarkup('tool4', 'X', 'tc-pos-x')}
        ${skillButtonMarkup('tool5', 'F', 'tc-pos-f')}
        ${skillButtonMarkup('tool1', 'E', 'tc-pos-e')}
        ${skillButtonMarkup('tool2', 'Q', 'tc-pos-q')}
        ${skillButtonMarkup('tool3', 'C', 'tc-pos-c')}

        <button type="button" class="tc-btn tc-util tc-fullscreen tc-pos-fs" data-util="fullscreen" aria-label="Pantalla completa">
          <span class="tc-label">⛶</span>
        </button>
        <button type="button" class="tc-btn tc-util tc-esc tc-pos-esc" data-action="esc" aria-label="Volver / ESC">
          <span class="tc-label">ESC</span>
        </button>
        <button type="button" class="tc-btn tc-util tc-pause tc-pos-pause" data-action="pause" aria-label="Pausa / Menú">
          <span class="tc-label">II</span>
        </button>
      </div>

      <div class="tc-combat">
        <button type="button" class="tc-btn tc-reload" data-action="reload" aria-label="Recargar">
          <span class="tc-icon">↻</span>
          <span class="tc-sub">REC</span>
        </button>
        <button type="button" class="tc-btn tc-fire" data-action="fire" aria-label="Disparar / Aceptar">
          <span class="tc-icon">◎</span>
          <span class="tc-sub">FUEGO</span>
        </button>
      </div>
    </div>
  `;

  const rotateOverlay = document.createElement('div');
  rotateOverlay.id = 'rotate-overlay';
  rotateOverlay.setAttribute('role', 'alert');
  rotateOverlay.innerHTML = `
    <div class="rotate-card">
      <div class="rotate-phone" aria-hidden="true">📱</div>
      <p class="rotate-title">GIRA TU CELULAR</p>
      <p class="rotate-sub">Juega en modo horizontal</p>
    </div>
  `;

  host.appendChild(root);
  host.appendChild(rotateOverlay);
  touchRoot = root;

  // Cache the 5 skill slot elements in tool index order (tool1..tool5 -> E, Q, C, X, F)
  skillSlots = ['tool1', 'tool2', 'tool3', 'tool4', 'tool5'].map((action) => {
    const btn = root.querySelector(`[data-action="${action}"]`);
    const canvas = btn.querySelector('.tc-skill-icon');
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return {
      btn,
      canvas,
      ctx,
      cd: btn.querySelector('.tc-skill-cd'),
      bar: btn.querySelector('.tc-skill-bar'),
      lastKey: ''
    };
  });

  // Mobile browsers often settle viewport dimensions 100-350ms after rotation/bar animation;
  // force Phaser's ScaleManager to refresh so the canvas never stays cropped.
  let refreshTimers = [];
  const scheduleScaleRefresh = () => {
    if (!game?.scale) return;
    for (const id of refreshTimers) clearTimeout(id);
    refreshTimers = [];
    const doRefresh = () => {
      if (game?.scale) game.scale.refresh();
    };
    requestAnimationFrame(doRefresh);
    refreshTimers.push(setTimeout(doRefresh, 120));
    refreshTimers.push(setTimeout(doRefresh, 350));
  };

  window.addEventListener('orientationchange', scheduleScaleRefresh);
  window.screen?.orientation?.addEventListener?.('change', scheduleScaleRefresh);
  window.visualViewport?.addEventListener?.('resize', scheduleScaleRefresh);
  window.addEventListener('resize', scheduleScaleRefresh);

  // Fullscreen toggle + landscape lock
  const fsBtn = root.querySelector('[data-util="fullscreen"]');
  const syncFullscreenState = () => {
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement || game?.scale?.isFullscreen);
    fsBtn?.classList.toggle('is-active', isFs);
    if (isFs) lockLandscape();
    scheduleScaleRefresh();
  };

  if (fsBtn) {
    const canFs = Boolean(
      document.fullscreenEnabled ||
      document.webkitFullscreenEnabled ||
      host.requestFullscreen ||
      host.webkitRequestFullscreen
    );
    if (!canFs) fsBtn.style.display = 'none';

    fsBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (game?.scale) {
        game.scale.toggleFullscreen();
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch?.(() => {});
      } else {
        (host.requestFullscreen || host.webkitRequestFullscreen)?.call(host)?.catch?.(() => {});
      }
      lockLandscape();
    }, { passive: false });
  }

  document.addEventListener('fullscreenchange', syncFullscreenState);
  document.addEventListener('webkitfullscreenchange', syncFullscreenState);

  // Active pointer -> action name, plus reference count per action for multitouch safety
  const pointerActions = new Map();
  const actionCounts = new Map();
  const buttonsByAction = new Map();

  for (const btn of root.querySelectorAll('[data-action]')) {
    buttonsByAction.set(btn.dataset.action, btn);
  }

  function pressAction(action) {
    const spec = BUTTON_KEYS[action];
    if (!spec) return;
    const prev = actionCounts.get(action) || 0;
    actionCounts.set(action, prev + 1);
    if (prev === 0) {
      buttonsByAction.get(action)?.classList.add('is-pressed');
      dispatchKey('keydown', spec);
    }
  }

  function releaseAction(action) {
    const spec = BUTTON_KEYS[action];
    if (!spec) return;
    const prev = actionCounts.get(action) || 0;
    if (prev <= 1) {
      actionCounts.delete(action);
      buttonsByAction.get(action)?.classList.remove('is-pressed');
      if (prev === 1) dispatchKey('keyup', spec);
    } else {
      actionCounts.set(action, prev - 1);
    }
  }

  function releasePointer(pointerId) {
    const action = pointerActions.get(pointerId);
    if (!action) return;
    pointerActions.delete(pointerId);
    releaseAction(action);
  }

  function releaseAll() {
    for (const pointerId of Array.from(pointerActions.keys())) {
      releasePointer(pointerId);
    }
  }

  function actionFromPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    const btn = el?.closest?.('[data-action]');
    return btn ? btn.dataset.action : null;
  }

  // Track which pointers started on the D-pad so sliding the thumb switches directions smoothly
  const dpadPointers = new Set();

  root.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest?.('[data-action]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();

    const action = btn.dataset.action;
    if (btn.classList.contains('tc-dir')) {
      dpadPointers.add(e.pointerId);
    }

    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }

    pointerActions.set(e.pointerId, action);
    pressAction(action);
  }, { passive: false });

  root.addEventListener('pointermove', (e) => {
    if (!dpadPointers.has(e.pointerId)) return;
    e.preventDefault();
    const nextAction = actionFromPoint(e.clientX, e.clientY);
    const prevAction = pointerActions.get(e.pointerId);
    const validNext = nextAction && buttonsByAction.get(nextAction)?.classList.contains('tc-dir')
      ? nextAction
      : null;

    if (validNext !== prevAction) {
      if (prevAction) releaseAction(prevAction);
      if (validNext) {
        pointerActions.set(e.pointerId, validNext);
        pressAction(validNext);
      } else {
        pointerActions.delete(e.pointerId);
      }
    }
  }, { passive: false });

  const onEnd = (e) => {
    if (!pointerActions.has(e.pointerId) && !dpadPointers.has(e.pointerId)) return;
    e.preventDefault();
    dpadPointers.delete(e.pointerId);
    releasePointer(e.pointerId);
  };

  root.addEventListener('pointerup', onEnd, { passive: false });
  root.addEventListener('pointercancel', onEnd, { passive: false });
  root.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseAll();
  });

  return { root, rotateOverlay, releaseAll };
}
