/**
 * Escape LNX - Interactive Guided Tutorial (declarative state machine + pixel-art UI).
 * Runs on top of the real GameScene engine with scripted obstacles, interactive pauses,
 * animated pixel-art keycaps, HUD callouts, skip confirmation, and zero impact on
 * achievements, almanac, records, or saved run stats.
 */
import { GAME_CONSTANTS as WORLD } from '../config/GameConfig.js';
import { OBJECT_TYPES } from '../entities/WorldObject.js';
import { AMMO, SCRAP } from '../entities/StreetSupply.js';
import { TOOL_CARDS, toolCardAt } from './RunUpgrades.js';
import { playTutorialReady, playTutorialRetry, playTutorialSuccess } from './AudioManager.js';

const COMPLETED_KEY = 'urbanEscape.tutorialCompleted.v1';

export function isTutorialCompleted() {
  try {
    return localStorage.getItem(COMPLETED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTutorialCompleted() {
  try {
    localStorage.setItem(COMPLETED_KEY, '1');
  } catch {
    /* ignore */
  }
}

/**
 * Declarative table of tutorial steps (8 steps in order).
 * Each step defines its id, display title, prompt text, keycaps, spawn setup,
 * pause trigger, required action, and completion condition.
 */
export const TUTORIAL_STEPS = [
  {
    id: 'lane',
    number: 1,
    title: 'CAMBIAR DE CARRIL',
    text: 'Un coche bloquea el carril central. Muévete a izquierda o derecha para esquivarlo.',
    keys: ['A', 'D', '←', '→'],
    expect: ['left', 'right'],
    pauseZ: 360
  },
  {
    id: 'jump',
    number: 2,
    title: 'SALTAR',
    text: '¡Valla baja delante! Salta por encima ahora.',
    keys: ['W', '↑', 'ESPACIO'],
    expect: ['jump'],
    pauseZ: 225
  },
  {
    id: 'duck',
    number: 3,
    title: 'AGACHARSE',
    text: 'Puesto callejero bloqueando el paso. Agáchate para deslizar por debajo.',
    keys: ['S', '↓'],
    expect: ['duck'],
    pauseZ: 210
  },
  {
    id: 'shoot',
    number: 4,
    title: 'DISPARAR Y MUNICIÓN',
    text: 'Barricada de tablones frágiles. Dispara con J para romperla (R recarga). Vigila tu munición arriba a la izquierda.',
    keys: ['J', 'R'],
    expect: ['fire'],
    pauseZ: 740
  },
  {
    id: 'items',
    number: 5,
    title: 'RECOGER ÍTEMS',
    text: 'Pasa sobre el Suero (recupera salud) y la Caja de balas (recarga reserva). Pulsa J o muévete para continuar.',
    keys: ['J', 'A', 'D'],
    expect: ['any'],
    pauseZ: 640
  },
  {
    id: 'cards',
    number: 6,
    title: 'CARTAS Y HERRAMIENTAS',
    text: 'Usa A/D para elegir carta, J para confirmar (se habilita 1 s después de abrirse) y R para cambiar la oferta (3 cambios por partida, 10 s de límite).',
    keys: ['A', 'D', 'J', 'R'],
    expect: ['overlay']
  },
  {
    id: 'hud',
    number: 7,
    title: 'CONOCE TU HUD',
    text: 'Revisa los indicadores clave antes de empezar. Pulsa cualquier tecla para continuar.',
    keys: ['J'],
    expect: ['any']
  },
  {
    id: 'finish',
    number: 8,
    title: '¡LISTO! AHORA SOBREVIVE.',
    text: 'La calle real no perdona. LNX ya está detrás de ti...',
    keys: ['J'],
    expect: ['any']
  }
];

let styleInjected = false;

function ensureStyles() {
  if (styleInjected || typeof document === 'undefined') return;
  styleInjected = true;
  const style = document.createElement('style');
  style.id = 'lnx-tutorial-styles';
  style.textContent = `
    #lnx-tutorial-root {
      position: fixed;
      inset: 0;
      z-index: 1100;
      pointer-events: none;
      font-family: Consolas, monospace;
      color: #fff0d7;
      user-select: none;
    }
    .lnx-tut-topbar {
      position: fixed;
      top: 132px;
      right: 16px;
      display: flex;
      align-items: center;
      gap: 10px;
      pointer-events: auto;
    }
    .lnx-tut-badge {
      background: #0e0d0c;
      border: 2px solid #d6ab68;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.08em;
      color: #d6ab68;
      box-shadow: 0 3px 0 #050505;
    }
    .lnx-tut-skip {
      background: #1a1814;
      border: 2px solid #514634;
      color: #cfc6b6;
      font-family: Consolas, monospace;
      font-size: 12px;
      font-weight: 800;
      padding: 5px 10px;
      cursor: pointer;
      box-shadow: 0 3px 0 #050505;
    }
    .lnx-tut-skip:hover {
      background: #2d251a;
      border-color: #d6ab68;
      color: #fff0d7;
    }
    .lnx-tut-card {
      position: fixed;
      left: 50%;
      top: 128px;
      transform: translateX(-50%);
      width: min(620px, calc(100vw - 32px));
      background: rgba(14, 13, 12, 0.94);
      border: 3px solid #d6ab68;
      box-shadow: 0 0 0 2px #0b0b0b, inset 0 0 0 2px #2d251a, 0 10px 26px rgba(0,0,0,0.75);
      padding: 14px 18px;
      text-align: center;
      display: none;
    }
    .lnx-tut-card.visible { display: block; }
    .lnx-tut-card.bottom-mode {
      top: auto;
      bottom: 20px;
      width: min(760px, calc(100vw - 32px));
      padding: 10px 16px;
    }
    .lnx-tut-card.shake {
      animation: lnx-tut-shake 220ms steps(4, end);
    }
    @keyframes lnx-tut-shake {
      0%, 100% { transform: translateX(-50%); }
      25% { transform: translateX(calc(-50% - 8px)); }
      75% { transform: translateX(calc(-50% + 8px)); }
    }
    .lnx-tut-title {
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.08em;
      color: #d6ab68;
      margin-bottom: 6px;
    }
    .lnx-tut-text {
      font-size: 14px;
      line-height: 1.4;
      color: #fff0d7;
      margin-bottom: 12px;
    }
    .lnx-tut-keys {
      display: flex;
      justify-content: center;
      flex-wrap: wrap;
      gap: 10px;
    }
    .lnx-keycap {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 38px;
      height: 34px;
      padding: 0 10px;
      background: #231e18;
      border: 2px solid #d6ab68;
      box-shadow: 0 4px 0 #7a5c30, inset 0 2px 0 #423628;
      color: #fff0d7;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.05em;
      animation: lnx-keycap-press 1.1s steps(2, end) infinite;
    }
    @keyframes lnx-keycap-press {
      0%, 60%, 100% {
        transform: translateY(0);
        box-shadow: 0 4px 0 #7a5c30, inset 0 2px 0 #423628;
        background: #231e18;
      }
      75%, 90% {
        transform: translateY(3px);
        box-shadow: 0 1px 0 #7a5c30, inset 0 1px 0 #2d251a;
        background: #3b2f1f;
      }
    }
    .lnx-tut-feedback {
      position: fixed;
      left: 50%;
      top: 42%;
      transform: translate(-50%, -50%);
      padding: 10px 24px;
      background: rgba(14, 13, 12, 0.92);
      border: 3px solid #8bae8c;
      color: #d7f2c9;
      font-size: 24px;
      font-weight: 900;
      letter-spacing: 0.1em;
      display: none;
      box-shadow: 0 0 0 2px #0b0b0b;
    }
    .lnx-tut-feedback.retry {
      border-color: #cf8973;
      color: #ffcdb8;
    }
    .lnx-tut-feedback.visible { display: block; }

    /* HUD callouts (Step 7) */
    .lnx-hud-callouts {
      position: fixed;
      inset: 0;
      display: none;
      background: rgba(8, 7, 7, 0.52);
    }
    .lnx-hud-callouts.visible { display: block; }
    .lnx-callout {
      position: fixed;
      background: #0e0d0c;
      border: 2px solid #d6ab68;
      padding: 8px 12px;
      max-width: 240px;
      font-size: 12px;
      line-height: 1.35;
      box-shadow: 0 0 0 2px #0b0b0b;
    }
    .lnx-callout b {
      display: block;
      color: #d6ab68;
      font-size: 13px;
      margin-bottom: 3px;
    }
    .lnx-callout-health { top: 84px; left: 26px; }
    .lnx-callout-ammo { top: 176px; left: 26px; max-width: 280px; }
    .lnx-callout-lnx { top: 88px; left: 50%; transform: translateX(-50%); text-align: center; }
    .lnx-callout-speed { top: 88px; right: 26px; text-align: right; }
    .lnx-callout-cta {
      position: fixed;
      left: 50%;
      top: 52%;
      transform: translate(-50%, -50%);
      background: #0e0d0c;
      border: 3px solid #d6ab68;
      padding: 16px 24px;
      text-align: center;
      pointer-events: auto;
      cursor: pointer;
    }

    /* Skip confirmation modal */
    .lnx-tut-modal {
      position: fixed;
      inset: 0;
      background: rgba(8, 7, 7, 0.78);
      display: none;
      place-items: center;
      pointer-events: auto;
    }
    .lnx-tut-modal.visible { display: grid; }
    .lnx-tut-modal-box {
      width: min(440px, calc(100vw - 32px));
      background: #0e0d0c;
      border: 3px solid #d6ab68;
      box-shadow: 0 0 0 2px #0b0b0b;
      padding: 20px;
      text-align: center;
    }
    .lnx-tut-modal-box h3 {
      margin: 0 0 8px;
      font-size: 18px;
      color: #fff0d7;
    }
    .lnx-tut-modal-box p {
      margin: 0 0 16px;
      font-size: 13px;
      color: #aaa294;
    }
    .lnx-tut-modal-btns {
      display: flex;
      justify-content: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .lnx-tut-btn {
      background: #1a1814;
      border: 2px solid #514634;
      color: #fff0d7;
      font-family: Consolas, monospace;
      font-size: 13px;
      font-weight: 900;
      padding: 8px 14px;
      cursor: pointer;
    }
    .lnx-tut-btn.primary {
      border-color: #d6ab68;
      background: #2d251a;
    }
    .lnx-tut-btn:hover {
      border-color: #d6ab68;
      background: #382d1f;
    }
  `;
  document.head.appendChild(style);
}

const KEY_TO_ACTION = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyW: 'jump', ArrowUp: 'jump', Space: 'jump',
  KeyS: 'duck', ArrowDown: 'duck',
  KeyJ: 'fire',
  KeyE: 'tool1'
};

export class TutorialController {
  constructor(scene) {
    this.scene = scene;
    this.stepIndex = 0;
    this.subPhase = 'spawn'; // 'spawn' | 'approach' | 'paused' | 'live' | 'done_wait' | 'tool_offer' | 'tool_pause' | 'tool_live'
    this.paused = false;
    this.skipModalOpen = false;
    this.pendingAction = null;
    this.duckHoldTime = 0;
    this.trackedObjects = [];
    this.itemsCollected = { heal: false, ammo: false };
    this.waitTimer = 0;
    this.feedbackTimer = null;
    this.destroyed = false;

    this.buildDom();
    this.onKeyDown = (e) => this.handleKeyDown(e);
    window.addEventListener('keydown', this.onKeyDown, true);

    this.startStep(0);
  }

  get currentStep() {
    return TUTORIAL_STEPS[this.stepIndex];
  }

  get isWorldFrozen() {
    return this.paused || this.skipModalOpen;
  }

  buildDom() {
    ensureStyles();
    this.root = document.createElement('div');
    this.root.id = 'lnx-tutorial-root';

    // Top-left progress + skip button
    const topbar = document.createElement('div');
    topbar.className = 'lnx-tut-topbar';
    this.badgeEl = document.createElement('div');
    this.badgeEl.className = 'lnx-tut-badge';
    this.skipBtn = document.createElement('button');
    this.skipBtn.className = 'lnx-tut-skip';
    this.skipBtn.type = 'button';
    this.skipBtn.textContent = 'SALTAR TUTORIAL';
    this.skipBtn.addEventListener('click', () => this.openSkipModal());
    topbar.append(this.badgeEl, this.skipBtn);

    // Main prompt card
    this.cardEl = document.createElement('div');
    this.cardEl.className = 'lnx-tut-card';
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'lnx-tut-title';
    this.textEl = document.createElement('div');
    this.textEl.className = 'lnx-tut-text';
    this.keysEl = document.createElement('div');
    this.keysEl.className = 'lnx-tut-keys';
    this.cardEl.append(this.titleEl, this.textEl, this.keysEl);

    // Feedback toast ("¡BIEN!" / "¡CASI!")
    this.feedbackEl = document.createElement('div');
    this.feedbackEl.className = 'lnx-tut-feedback';

    // HUD callouts (Step 7)
    this.hudCalloutsEl = document.createElement('div');
    this.hudCalloutsEl.className = 'lnx-hud-callouts';
    this.hudCalloutsEl.innerHTML = `
      <div class="lnx-callout lnx-callout-health">
        <b>▲ SALUD (HP)</b>
        Tu vida. Si baja, corres más lento y LNX se acerca.
      </div>
      <div class="lnx-callout lnx-callout-ammo">
        <b>▲ MUNICIÓN Y HERRAMIENTAS</b>
        Balas cargadas/reserva (recarga con R) y ranuras activables con E / Q / C / X / F o clic.
      </div>
      <div class="lnx-callout lnx-callout-lnx">
        <b>▲ CERCANÍA DE LNX</b>
        Indica qué tan cerca está LNX detrás de ti. Si llega a 0, te atrapa.
      </div>
      <div class="lnx-callout lnx-callout-speed">
        <b>▲ VELOCIDAD Y DISTANCIA</b>
        Tu ritmo y metros recorridos. ¡A los 10.000 m aparece el jefe!
      </div>
      <div class="lnx-callout-cta">
        <div class="lnx-tut-title">CONOCE TU HUD</div>
        <div class="lnx-tut-text" style="margin-bottom:8px;">Pulsa cualquier tecla o haz clic para continuar.</div>
        <div class="lnx-tut-keys"><span class="lnx-keycap">J</span></div>
      </div>
    `;
    this.hudCalloutsEl.addEventListener('click', () => {
      if (this.currentStep?.id === 'hud' && this.paused && !this.skipModalOpen) {
        this.completeStep();
      }
    });

    // Skip confirmation modal
    this.modalEl = document.createElement('div');
    this.modalEl.className = 'lnx-tut-modal';
    this.modalEl.innerHTML = `
      <div class="lnx-tut-modal-box">
        <h3>¿SALTAR EL TUTORIAL?</h3>
        <p>Puedes ir directo a una partida normal o volver al menú principal.</p>
        <div class="lnx-tut-modal-btns">
          <button type="button" class="lnx-tut-btn primary" data-skip="play">IR A JUGAR</button>
          <button type="button" class="lnx-tut-btn" data-skip="menu">MENÚ PRINCIPAL</button>
          <button type="button" class="lnx-tut-btn" data-skip="cancel">SEGUIR</button>
        </div>
      </div>
    `;
    this.modalEl.addEventListener('click', (e) => {
      const action = e.target?.dataset?.skip;
      if (!action) return;
      if (action === 'cancel') this.closeSkipModal();
      else if (action === 'play') this.exitToNormalGame();
      else if (action === 'menu') this.exitToMenu();
    });

    this.root.append(topbar, this.cardEl, this.feedbackEl, this.hudCalloutsEl, this.modalEl);
    document.body.appendChild(this.root);
  }

  openSkipModal() {
    if (this.destroyed || this.skipModalOpen) return;
    this.skipModalOpen = true;
    this.scene.audioManager.setAmbientPaused(true);
    this.modalEl.classList.add('visible');
  }

  closeSkipModal() {
    this.skipModalOpen = false;
    this.modalEl.classList.remove('visible');
    if (!this.paused && !this.scene.overlayOpen) {
      this.scene.audioManager.setAmbientPaused(false);
    }
  }

  exitToNormalGame() {
    this.destroy();
    this.scene.scene.stop('RunOverlay');
    this.scene.scene.stop('HUDScene');
    this.scene.scene.start('GameScene', { tutorial: false });
  }

  exitToMenu() {
    this.destroy();
    this.scene.scene.stop('RunOverlay');
    this.scene.scene.stop('HUDScene');
    this.scene.scene.start('MenuScene');
  }

  showPrompt(title, text, keys = [], bottomMode = false) {
    this.titleEl.textContent = title;
    this.textEl.textContent = text;
    this.keysEl.innerHTML = '';
    for (const k of keys) {
      const el = document.createElement('span');
      el.className = 'lnx-keycap';
      el.textContent = k;
      this.keysEl.appendChild(el);
    }
    this.cardEl.classList.toggle('bottom-mode', bottomMode);
    this.cardEl.classList.add('visible');
  }

  hidePrompt() {
    this.cardEl.classList.remove('visible', 'bottom-mode');
  }

  shakePrompt() {
    this.cardEl.classList.remove('shake');
    void this.cardEl.offsetWidth;
    this.cardEl.classList.add('shake');
    playTutorialRetry();
  }

  flashFeedback(text, isRetry = false) {
    clearTimeout(this.feedbackTimer);
    this.feedbackEl.textContent = text;
    this.feedbackEl.classList.toggle('retry', isRetry);
    this.feedbackEl.classList.add('visible');
    this.feedbackTimer = setTimeout(() => {
      this.feedbackEl?.classList.remove('visible');
    }, 950);
  }

  setPaused(flag) {
    this.paused = flag;
    this.scene.audioManager?.setAmbientPaused(flag);
  }

  startStep(index) {
    this.stepIndex = index;
    const step = this.currentStep;
    if (!step) return;

    this.badgeEl.textContent = `TUTORIAL · PASO ${step.number}/${TUTORIAL_STEPS.length}`;
    this.trackedObjects = [];
    this.hidePrompt();
    this.hudCalloutsEl.classList.remove('visible');
    this.setPaused(false);
    this.scene.spawnerSystem.resetRoad();
    this.scene.chaseSystem.health = this.scene.chaseSystem.maxHealth;
    this.scene.pistol.rounds = this.scene.pistol.capacity;
    this.scene.pistol.reserve = this.scene.pistol.reserveCapacity;

    const spawner = this.scene.spawnerSystem;
    const player = this.scene.playerState;

    switch (step.id) {
      case 'lane': {
        player.setLane(0);
        player.playerX = player.targetPlayerX;
        const car = spawner.spawnObject(OBJECT_TYPES.CAR, 0, 1080);
        this.trackedObjects = [car];
        this.subPhase = 'approach';
        break;
      }
      case 'jump': {
        this.trackedObjects = [-1, 0, 1].map(lane => spawner.spawnObject(OBJECT_TYPES.BARRIER_JUMP, lane, 1020));
        this.subPhase = 'approach';
        break;
      }
      case 'duck': {
        this.trackedObjects = [-1, 0, 1].map(lane => spawner.spawnObject(OBJECT_TYPES.FOOD_STAND_DUCK, lane, 1040));
        this.subPhase = 'approach';
        break;
      }
      case 'shoot': {
        const scrapRow = { bypassed: false };
        this.trackedObjects = [-1, 0, 1].map(lane => {
          const s = spawner.spawnObject(SCRAP, lane, 1180, 25, false, true);
          s.scrapRow = scrapRow;
          return s;
        });
        this.subPhase = 'approach';
        break;
      }
      case 'items': {
        player.setLane(0);
        player.playerX = player.targetPlayerX;
        this.scene.chaseSystem.health = 75;
        this.scene.pistol.reserve = Math.max(0, this.scene.pistol.reserveCapacity - 6);
        this.itemsCollected = { heal: false, ammo: false };
        const heal = spawner.spawnObject(OBJECT_TYPES.HEAL_ITEM, 0, 960);
        const ammo = spawner.spawnObject(AMMO, 0, 1280);
        this.trackedObjects = [heal, ammo];
        this.subPhase = 'approach';
        break;
      }
      case 'cards': {
        this.subPhase = 'card_offer';
        this.openTutorialCardOffer(false);
        break;
      }
      case 'hud': {
        this.subPhase = 'paused';
        this.setPaused(true);
        this.hudCalloutsEl.classList.add('visible');
        break;
      }
      case 'finish': {
        markTutorialCompleted();
        playTutorialReady();
        this.subPhase = 'finish_wait';
        this.waitTimer = 2.4;
        this.setPaused(true);
        this.showPrompt(step.title, step.text, ['J']);
        break;
      }
    }
  }

  openTutorialCardOffer(isToolOffer) {
    const upgrades = this.scene.upgrades;
    if (!isToolOffer) {
      upgrades.offer = {
        canSwapWeapon: false,
        cards: [
          { id: 'damage', name: 'Munición reforzada', details: '+15 % de daño por disparo', level: 1, kind: 'Mejora' },
          { id: 'stride', name: 'Zancada', details: '+3,5 % de velocidad en la calle', level: 1, kind: 'Mejora' },
          { id: 'heal', name: 'Primeros auxilios', details: 'Recupera 25 HP', kind: 'Suministro' }
        ]
      };
      this.showPrompt(
        'MENÚ DE MEJORAS (CARTAS)',
        'A/D elige carta · J confirma (se activa 1 s tras abrirse) · R cambia oferta (3 cambios/partida, 10 s límite).',
        ['A', 'D', 'J', 'R'],
        true
      );
      this.scene.openRunOverlay(false, {
        tutorial: true,
        onChosen: () => {
          this.hidePrompt();
          playTutorialSuccess();
          this.openTutorialCardOffer(true);
        }
      });
    } else {
      upgrades.offer = {
        canSwapWeapon: false,
        cards: [
          toolCardAt('sande', 1),
          toolCardAt('grenade', 1),
          toolCardAt('jumpPad', 1)
        ]
      };
      this.showPrompt(
        'ELIGE UNA HERRAMIENTA',
        'Las herramientas se equipan en ranuras activables (E, Q, C, X, F o clic) y tienen enfriamiento. Elige una.',
        ['A', 'D', 'J'],
        true
      );
      this.scene.openRunOverlay(false, {
        tutorial: true,
        onChosen: () => {
          this.hidePrompt();
          const tool = upgrades.tools[0];
          const toolName = tool ? TOOL_CARDS[tool.id].name : 'tu herramienta';
          this.subPhase = 'tool_pause';
          this.setPaused(true);
          this.showPrompt(
            `ACTIVA ${toolName.toUpperCase()}`,
            `Pulsa E (o haz clic en su icono arriba a la izquierda) para activar ${toolName}. Las demás ranuras usan Q, C, X y F y tienen tiempo de espera.`,
            ['E']
          );
        }
      });
    }
  }

  handleKeyDown(event) {
    if (this.destroyed || this.scene.overlayOpen) return;
    if (this.skipModalOpen) {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.closeSkipModal();
      }
      return;
    }

    const step = this.currentStep;
    if (!step) return;

    // While paused by tutorial, only accept the expected action
    if (!this.paused) return;

    if (step.id === 'hud') {
      event.preventDefault();
      event.stopPropagation();
      this.completeStep();
      return;
    }

    if (step.id === 'finish') {
      if (event.code === 'KeyJ' || event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        event.stopPropagation();
        this.exitToNormalGame();
      }
      return;
    }

    const action = KEY_TO_ACTION[event.code];
    if (this.subPhase === 'tool_pause') {
      if (action === 'tool1') {
        event.preventDefault();
        this.pendingAction = 'tool1';
        this.hidePrompt();
        this.setPaused(false);
        this.subPhase = 'tool_live';
        this.waitTimer = 1.1;
      } else if (!event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        this.shakePrompt();
      }
      return;
    }

    const expected = step.expect || [];
    if (expected.includes('any')) {
      if (action === 'left' || action === 'right' || action === 'fire' || event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        this.hidePrompt();
        this.setPaused(false);
        this.subPhase = 'live';
      } else if (!event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        this.shakePrompt();
      }
      return;
    }

    if (action && expected.includes(action)) {
      event.preventDefault();
      this.pendingAction = action;
      this.hidePrompt();
      this.setPaused(false);
      this.subPhase = 'live';
    } else if (!event.repeat) {
      event.preventDefault();
      event.stopPropagation();
      this.shakePrompt();
    }
  }

  /** Called if the player clicks the tool slot in ToolHud during the tool_pause step. */
  onToolClicked(slot) {
    if (this.subPhase === 'tool_pause' && slot === 0) {
      this.hidePrompt();
      this.setPaused(false);
      this.subPhase = 'tool_live';
      this.waitTimer = 1.1;
      return true;
    }
    return false;
  }

  /** Injects the exact key action that unpaused the tutorial into GameScene's input frame. */
  consumePendingAction(actions) {
    let merged = actions;
    if (this.pendingAction) {
      const act = this.pendingAction;
      this.pendingAction = null;
      merged = { ...actions, tools: [...actions.tools] };
      if (act === 'left') merged.moveLeft = true;
      if (act === 'right') merged.moveRight = true;
      if (act === 'jump') merged.jump = true;
      if (act === 'duck') {
        merged.duck = true;
        this.duckHoldTime = 0.55;
      }
      if (act === 'fire') merged.fire = true;
      if (act === 'tool1') merged.tools[0] = true;
    } else if (this.duckHoldTime > 0) {
      merged = { ...actions, duck: true };
    }
    return merged;
  }

  onFail() {
    if (this.destroyed) return;
    playTutorialRetry();
    this.flashFeedback('¡CASI! INTÉNTALO DE NUEVO', true);
    this.startStep(this.stepIndex);
  }

  onPickup(type) {
    if (this.currentStep?.id !== 'items') return;
    if (type === 'heal') this.itemsCollected.heal = true;
    if (type === 'ammo') this.itemsCollected.ammo = true;
  }

  completeStep() {
    if (this.destroyed) return;
    this.hidePrompt();
    this.hudCalloutsEl.classList.remove('visible');
    this.setPaused(false);
    playTutorialSuccess();
    this.flashFeedback('¡BIEN!', false);
    this.subPhase = 'done_wait';
    this.waitTimer = 0.75;
  }

  update(deltaSeconds) {
    if (this.destroyed || this.skipModalOpen) return;
    if (this.duckHoldTime > 0 && !this.paused) {
      this.duckHoldTime = Math.max(0, this.duckHoldTime - deltaSeconds);
    }
    const step = this.currentStep;
    if (!step) return;

    // Keep health & ammo safe during tutorial
    if (this.scene.chaseSystem.health < 50) this.scene.chaseSystem.health = 75;
    if (this.scene.pistol.rounds + this.scene.pistol.reserve < 6) {
      this.scene.pistol.reserve = this.scene.pistol.reserveCapacity;
    }

    if (this.subPhase === 'finish_wait') {
      this.waitTimer -= deltaSeconds;
      if (this.waitTimer <= 0) this.exitToNormalGame();
      return;
    }

    if (this.subPhase === 'done_wait') {
      this.waitTimer -= deltaSeconds;
      if (this.waitTimer <= 0) {
        this.startStep(this.stepIndex + 1);
      }
      return;
    }

    if (this.subPhase === 'tool_live') {
      this.waitTimer -= deltaSeconds;
      if (this.waitTimer <= 0) this.completeStep();
      return;
    }

    if (this.paused) return;

    const lead = this.trackedObjects[0];
    if (this.subPhase === 'approach' && lead && lead.z <= step.pauseZ) {
      this.setPaused(true);
      this.subPhase = 'paused';
      this.showPrompt(step.title, step.text, step.keys);
      return;
    }

    if (this.subPhase === 'live') {
      if (step.id === 'shoot') {
        const broken = this.trackedObjects.some(obj => !obj.intact);
        if (broken) {
          this.trackedObjects.forEach(obj => obj.demolish());
          this.completeStep();
        } else if (lead && lead.z <= WORLD.COLLISION_Z_THRESHOLD + 24) {
          this.onFail();
        }
        return;
      }

      if (step.id === 'items') {
        const last = this.trackedObjects.at(-1);
        if ((this.itemsCollected.heal && this.itemsCollected.ammo) || (last && last.z < WORLD.DESPAWN_Z + 40)) {
          this.completeStep();
        }
        return;
      }

      // lane, jump, duck: passed safely once obstacle clears player Z
      if (lead && lead.z < WORLD.DESPAWN_Z + 40) {
        this.completeStep();
      }
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    clearTimeout(this.feedbackTimer);
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.root?.remove();
    this.root = null;
  }
}
