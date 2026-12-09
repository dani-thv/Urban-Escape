interface OverlayActions {
  openSkipModal(): void;
  closeSkipModal(): void;
  exitToNormalGame(): void;
  exitToMenu(): void;
  onHudClick(): void;
}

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

export class TutorialOverlay {
  private readonly root: HTMLDivElement;
  private readonly badgeEl: HTMLDivElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly cardEl: HTMLDivElement;
  private readonly titleEl: HTMLDivElement;
  private readonly textEl: HTMLDivElement;
  private readonly keysEl: HTMLDivElement;
  private readonly feedbackEl: HTMLDivElement;
  private readonly hudCalloutsEl: HTMLDivElement;
  private readonly modalEl: HTMLDivElement;
  private feedbackTimer?: ReturnType<typeof setTimeout>;

  constructor(actions: OverlayActions) {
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
    this.skipBtn.addEventListener('click', actions.openSkipModal);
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
    this.hudCalloutsEl.addEventListener('click', actions.onHudClick);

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
      const action = (e.target as HTMLElement | null)?.dataset?.skip;
      if (!action) return;
      if (action === 'cancel') actions.closeSkipModal();
      else if (action === 'play') actions.exitToNormalGame();
      else if (action === 'menu') actions.exitToMenu();
    });

    this.root.append(topbar, this.cardEl, this.feedbackEl, this.hudCalloutsEl, this.modalEl);
    document.body.appendChild(this.root);
  }

  setProgress(step: number, total: number): void {
    this.badgeEl.textContent = `TUTORIAL · PASO ${step}/${total}`;
  }

  setHudCalloutsVisible(visible: boolean): void {
    this.hudCalloutsEl.classList.toggle('visible', visible);
  }

  setSkipModalVisible(visible: boolean): void {
    this.modalEl.classList.toggle('visible', visible);
  }

  showPrompt(title: string, text: string, keys: string[] = [], bottomMode = false) {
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
  }

  flashFeedback(text: string, isRetry = false) {
    clearTimeout(this.feedbackTimer);
    this.feedbackEl.textContent = text;
    this.feedbackEl.classList.toggle('retry', isRetry);
    this.feedbackEl.classList.add('visible');
    this.feedbackTimer = setTimeout(() => {
      this.feedbackEl?.classList.remove('visible');
    }, 950);
  }

  destroy(): void {
    clearTimeout(this.feedbackTimer);
    this.root.remove();
  }
}
