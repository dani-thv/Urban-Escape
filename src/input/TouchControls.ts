import Phaser from 'phaser';
import { ACTION_LABELS, TOOL_ACTIONS } from '@config/Settings';
import { SCENES } from '@core/SceneKeys';
import type { GameScene } from '@scenes/GameScene';
import type { RunOverlay } from '@scenes/RunOverlay';
import { TOOL_CARDS } from '@systems/progression/RunUpgrades';
import { drawUpgradeIcon } from '@ui/art/UpgradeArt';
import './TouchControls.css';

const KEYS = {
  jump: ['ArrowUp', 'ArrowUp', 38],
  duck: ['ArrowDown', 'ArrowDown', 40],
  left: ['ArrowLeft', 'ArrowLeft', 37],
  right: ['ArrowRight', 'ArrowRight', 39],
  fire: ['j', 'KeyJ', 74],
  reload: ['r', 'KeyR', 82],
  pause: ['p', 'KeyP', 80],
  back: ['Escape', 'Escape', 27],
  previousTab: ['q', 'KeyQ', 81],
  nextTab: ['e', 'KeyE', 69],
  stats: ['Tab', 'Tab', 9],
  tool1: ['e', 'KeyE', 69],
  tool2: ['q', 'KeyQ', 81],
  tool3: ['c', 'KeyC', 67],
  tool4: ['x', 'KeyX', 88],
  tool5: ['f', 'KeyF', 70]
} as const;

const MENU_LABELS = {
  jump: 'Arriba',
  duck: 'Abajo',
  left: 'Izquierda',
  right: 'Derecha',
  fire: 'Aceptar (FUEGO)',
  reload: 'Acción secundaria (REC)'
} as const;

type ButtonAction = keyof typeof KEYS;
type TabAction = 'previousTab' | 'nextTab';
type TouchAction = Exclude<ButtonAction, 'back' | TabAction>;

function gameplayAction(action: ButtonAction): TouchAction | undefined {
  if (action === 'previousTab' || action === 'nextTab') return undefined;
  return action === 'back' ? 'pause' : action;
}

const held = new Set<TouchAction>();
const presses = new Set<TouchAction>();

export const consumeTouchPress = (action: TouchAction) => presses.delete(action);
export const isTouchHeld = (action: TouchAction) => held.has(action);
export const clearTouchPresses = () => presses.clear();

export function isTouchDevice() {
  const override = new URLSearchParams(location.search).get('touch');
  if (override === '1') return true;
  if (override === '0') return false;
  return matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

const ICONS = {
  arrow: ['...##...', '..####..', '.######.', '########', '..####..', '..####..', '..####..', '........'],
  stats: ['......##', '......##', '...##.##', '...##.##', '#..##.##', '#..##.##', '########', '........'],
  fire: ['...##...', '.#.##.#.', '..#..#..', '##....##', '##....##', '..#..#..', '.#.##.#.', '...##...'],
  reload: ['..#####.', '.#...###', '#.....##', '#.......', '#......#', '##.....#', '###...#.', '.#####..'],
  pause: ['........', '.##..##.', '.##..##.', '.##..##.', '.##..##.', '.##..##.', '.##..##.', '........'],
  fullscreen: ['###..###', '#......#', '#......#', '........', '........', '#......#', '#......#', '###..###'],
  slot: ['........', '..####..', '.#....#.', '.#.##.#.', '.#.##.#.', '.#....#.', '..####..', '........'],
  phone: ['................', '################', '#.#..........#.#', '#.#..##......#.#', '#.#....##....#.#', '#.#..........#.#', '################', '................']
};

function icon(name: keyof typeof ICONS) {
  const pixels = ICONS[name];
  return `<canvas class="tc-icon" width="${pixels[0].length}" height="${pixels.length}" data-icon="${name}" aria-hidden="true"></canvas>`;
}

function button(action: ButtonAction | 'fullscreen', label: string, markup: string, classes = '') {
  return `<button type="button" class="tc-button ${classes}" data-action="${action}" aria-label="${label}">${markup}</button>`;
}

function keyEvent(action: ButtonAction) {
  const [key, code, keyCode] = KEYS[action];
  const event = new KeyboardEvent('keydown', { key, code, keyCode, cancelable: true });
  if (event.keyCode !== keyCode) Object.defineProperty(event, 'keyCode', { value: keyCode });
  return event;
}

export function initTouchControls(game: Phaser.Game) {
  const host = document.getElementById('game-container')!;
  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.dataset.mode = 'loading';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Controles táctiles');
  root.innerHTML = `
    <div class="tc-dpad">
      ${(['jump', 'left', 'right', 'duck'] as const).map(action =>
        button(action, ACTION_LABELS[action], icon('arrow'), 'tc-direction')).join('')}
    </div>
    <div class="tc-actions">
      ${button('stats', 'Estadísticas de la partida', `${icon('stats')} TAB`, 'tc-stats')}
      ${TOOL_ACTIONS.map((action, i) => button(action, ACTION_LABELS[action], `
        ${icon('slot')}
        <canvas class="tc-tool-icon" width="24" height="24" aria-hidden="true"></canvas>
        <span class="tc-tool-time" aria-hidden="true"></span>
        <span class="tc-tool-bar" aria-hidden="true"></span>
        <span>${'EQCXF'[i]}</span>
      `, 'tc-tool')).join('')}
      ${button('fullscreen', 'Pantalla completa', icon('fullscreen'), 'tc-utility tc-fullscreen')}
      ${button('back', 'Volver (ESC)', 'ESC', 'tc-utility tc-back')}
      ${button('previousTab', 'Pestaña anterior (Q)', 'Q', 'tc-utility tc-tab')}
      ${button('nextTab', 'Pestaña siguiente (E)', 'E', 'tc-utility tc-tab')}
      ${button('pause', 'Pausa', icon('pause'), 'tc-utility tc-pause')}
      ${button('reload', 'Recargar', `${icon('reload')} REC`, 'tc-combat tc-reload')}
      ${button('fire', 'Disparar', `${icon('fire')} FUEGO`, 'tc-combat tc-fire')}
    </div>
  `;
  const rotate = document.createElement('div');
  rotate.id = 'touch-rotate';
  rotate.innerHTML = `
    <div class="tc-rotate-card" role="status">
      ${icon('phone')}
      <strong>GIRA TU CELULAR</strong>
      <span>Juega en modo horizontal</span>
    </div>
  `;
  host.append(root);
  document.body.append(rotate);

  for (const canvas of document.querySelectorAll<HTMLCanvasElement>('#touch-controls [data-icon], #touch-rotate [data-icon]')) {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f6e0b9';
    ICONS[canvas.dataset.icon as keyof typeof ICONS].forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '#') ctx.fillRect(x, y, 1, 1);
      }
    });
  }

  const buttons = new Map(Array.from(root.querySelectorAll<HTMLButtonElement>('button'),
    entry => [entry.dataset.action!, entry]));
  const toolSlots = TOOL_ACTIONS.map(action => {
    const element = buttons.get(action)!;
    const canvas = element.querySelector<HTMLCanvasElement>('.tc-tool-icon')!;
    const ctx = canvas.getContext('2d')!;
    return {
      element, canvas, ctx, iconKey: '', action,
      time: element.querySelector<HTMLElement>('.tc-tool-time')!,
      bar: element.querySelector<HTMLElement>('.tc-tool-bar')!,
      surface: {
        fillStyle(color: number, alpha: number) {
          ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
          ctx.globalAlpha = alpha;
        },
        fillRect(x: number, y: number, w: number, h: number) { ctx.fillRect(x, y, w, h); }
      }
    };
  });

  const activePointers = new Map<number, ButtonAction>();
  const directionPointers = new Set<number>();
  let mode = 'loading';
  const active = (key: string) => game.scene.isActive(key);
  const currentGame = () => game.scene.getScene<GameScene>(SCENES.GAME);

  function press(action: ButtonAction) {
    if (mode !== 'play') {
      window.dispatchEvent(keyEvent(action));
      return;
    }

    const tutorial = currentGame()?.tutorial;
    const input = gameplayAction(action);
    if (!input) return;
    held.add(input);
    if (tutorial) {
      const wasFrozen = tutorial.isWorldFrozen;
      tutorial.handleKeyDown(keyEvent(action));
      if (wasFrozen) return;
    }
    presses.add(input);
  }

  function track(pointerId: number, next?: ButtonAction) {
    const previous = activePointers.get(pointerId);
    if (previous === next) return;
    activePointers.delete(pointerId);
    const otherPointers = [...activePointers.values()];
    if (previous && !otherPointers.includes(previous)) {
      buttons.get(previous)?.classList.remove('is-pressed');
      const input = gameplayAction(previous);
      if (input) held.delete(input);
    }
    if (!next) return;
    activePointers.set(pointerId, next);
    if (!otherPointers.includes(next)) {
      buttons.get(next)?.classList.add('is-pressed');
      press(next);
    }
  }

  function releaseAll() {
    for (const action of activePointers.values()) buttons.get(action)?.classList.remove('is-pressed');
    activePointers.clear();
    directionPointers.clear();
    held.clear();
    clearTouchPresses();
  }

  let nextToolUpdate = 0;
  game.events.on(Phaser.Core.Events.POST_STEP, (time: number) => {
    const scene = currentGame();
    const playing = active(SCENES.GAME) && scene && !scene.isGameOver;
    const overlay = active(SCENES.RUN_OVERLAY) && game.scene.getScene<RunOverlay>(SCENES.RUN_OVERLAY);
    const next = playing ? 'play'
      : overlay && overlay.stats ? 'stats'
      : active(SCENES.BOOT) || active(SCENES.PRELOAD) ? 'loading'
      : active(SCENES.PROFILE) ? 'profile'
      : active(SCENES.SETTINGS) || active(SCENES.ALMANAC) ? 'tabs'
      : active(SCENES.MENU) || active(SCENES.GAME_OVER) || overlay ? 'menu' : 'back';
    if (next !== mode) {
      releaseAll();
      mode = next;
      nextToolUpdate = 0;
      root.dataset.mode = mode;
      buttons.get('stats')?.setAttribute('aria-pressed', String(mode === 'stats'));
      for (const action of Object.keys(MENU_LABELS) as (keyof typeof MENU_LABELS)[]) {
        buttons.get(action)?.setAttribute('aria-label', playing ? ACTION_LABELS[action] : MENU_LABELS[action]);
      }
    }
    if (!playing || time < nextToolUpdate) return;
    nextToolUpdate = time + 80;
    toolSlots.forEach((slot, index) => {
      const { element, canvas, ctx, action, surface, time, bar } = slot;
      const tool = scene.upgrades.tools[index];
      const cooling = Boolean(tool && tool.cooldown > 0);
      const equipped = tool ? `${tool.id}:${cooling}` : '';
      if (equipped !== slot.iconKey) {
        slot.iconKey = equipped;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (tool) drawUpgradeIcon(surface, tool.id, canvas.width / 2, canvas.height / 2, 1, cooling ? 0.35 : 1);
        element.classList.toggle('has-tool', Boolean(tool));
        element.setAttribute('aria-label', tool ? TOOL_CARDS[tool.id].name : ACTION_LABELS[action]);
      }
      const countdown = tool && cooling ? String(Math.ceil(tool.cooldown)) : '';
      if (time.textContent !== countdown) time.textContent = countdown;
      const progress = tool && tool.activation > 0 ? Phaser.Math.Clamp(tool.active / tool.activation, 0, 1) : 0;
      const width = `${Math.round(progress * 100)}%`;
      if (bar.style.width !== width) bar.style.width = width;
    });
  });

  function actionButton(target: EventTarget | null) {
    return target instanceof Element ? target.closest<HTMLButtonElement>('.tc-button') : null;
  }

  root.addEventListener('pointerdown', event => {
    const element = actionButton(event.target);
    const action = element?.dataset.action as ButtonAction | 'fullscreen' | undefined;
    if (!element || !action || action === 'fullscreen' || event.button !== 0) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    if (element.classList.contains('tc-direction')) directionPointers.add(event.pointerId);
    track(event.pointerId, action);
  });

  root.addEventListener('pointermove', event => {
    if (!directionPointers.has(event.pointerId)) return;
    const target = actionButton(document.elementFromPoint(event.clientX, event.clientY));
    track(event.pointerId, target?.classList.contains('tc-direction') ? target.dataset.action as ButtonAction : undefined);
  });

  const end = (event: PointerEvent) => {
    directionPointers.delete(event.pointerId);
    track(event.pointerId);
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('lostpointercapture', end);
  root.addEventListener('contextmenu', event => event.preventDefault());
  root.addEventListener('click', event => {
    const action = actionButton(event.target)?.dataset.action as ButtonAction | 'fullscreen' | undefined;
    if (action === 'fullscreen') game.scale.toggleFullscreen();
    else if (action && event.detail === 0) {
      press(action);
      const input = gameplayAction(action);
      if (input) held.delete(input);
    }
  });

  const fullscreen = buttons.get('fullscreen')!;
  fullscreen.hidden = !game.device.fullscreen.available;
  fullscreen.setAttribute('aria-pressed', 'false');
  game.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, () => fullscreen.setAttribute('aria-pressed', 'true'));
  game.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, () => fullscreen.setAttribute('aria-pressed', 'false'));

  let refreshTimer = 0;
  const refresh = () => {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      // Phaser can read the new parent size during rotation before resizing the canvas.
      const { width, height } = host.getBoundingClientRect();
      const canvas = game.canvas.getBoundingClientRect();
      if (Math.abs(width - canvas.width) > 1 || Math.abs(height - canvas.height) > 1) {
        game.scale.getParentBounds();
        game.scale.refresh();
      }
    }, 180);
  };
  const orientation = matchMedia('(orientation: portrait)');
  orientation.addEventListener('change', () => {
    releaseAll();
    refresh();
  });
  window.visualViewport?.addEventListener('resize', refresh);
  window.addEventListener('resize', refresh);
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseAll();
  });
}
