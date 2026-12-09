import { readCommunity, onCommunityPublished } from '@core/Community';
import type { CommunitySnapshot, RankedPlayer } from '@core/CommunityTypes';
import { getSurvivorRank } from '@systems/progression/PlayerProfile';
import { renderPixelIconToCanvas } from '@ui/common/PixelIcons';
import { drawProfileAvatar, drawStatsSurvivor } from '@ui/art/StatsBodyArt';
import './CommunityBoard.css';

const format = new Intl.NumberFormat('es');

function canvasPixels(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  return {
    fillStyle(color: number, alpha = 1) {
      context.globalAlpha = alpha;
      context.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      return this;
    },
    fillRect(x: number, y: number, width: number, height: number) {
      context.fillRect(x, y, width, height);
      return this;
    }
  };
}

export class CommunityBoard {
  private root = document.createElement('aside');
  private dialog = document.createElement('dialog');
  private rows: HTMLButtonElement[] = [];
  private snapshot?: CommunitySnapshot;
  private selected?: string;
  private request?: AbortController;
  private timer = 0;
  private active = false;

  constructor() {
    this.root.className = 'community-board';
    this.root.setAttribute('aria-label', 'Tabla de posiciones');
    this.root.innerHTML = `
      <section class="community-panel">
        <h2>Tabla de posiciones</h2>
        <ol></ol>
        <p role="status">Cargando clasificación…</p>
      </section>
      <div class="community-music-slot" aria-hidden="true"></div>
    `;
    const list = this.root.querySelector('ol')!;
    for (let index = 0; index < 5; index++) {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.hidden = true;
      button.innerHTML = `
        <span class="community-rank"></span>
        <canvas class="community-avatar" width="28" height="28" aria-hidden="true"></canvas>
        <strong></strong>
        <span class="community-score"></span>
      `;
      button.addEventListener('click', event => this.open(index, event.detail > 0));
      li.append(button);
      list.append(li);
      this.rows.push(button);
    }
    this.dialog.className = 'community-detail';
    this.dialog.setAttribute('aria-labelledby', 'community-player-name');
    this.dialog.innerHTML = `
      <header class="community-detail-header">
        <div class="community-detail-identity">
          <p>Expediente del jugador</p>
          <h2 id="community-player-name"></h2>
        </div>
        <form method="dialog"><button aria-label="Cerrar perfil" autofocus>×</button></form>
      </header>
      <div class="community-player">
        <div class="community-portrait">
          <p class="community-player-rank"></p>
          <canvas width="144" height="216" aria-label="Personaje"></canvas>
          <div class="community-rank-progress">
            <p class="community-position"></p>
            <progress aria-label="Progreso hacia el próximo rango"></progress>
            <p class="community-rank-goal"></p>
          </div>
        </div>
        <div class="community-career">
          <section>
            <h3>Récords de huida</h3>
            <dl class="community-stat-grid community-records">
              <div><dt>Récord normal</dt><dd data-stat="normal"></dd></div>
              <div><dt>Récord pesadilla</dt><dd data-stat="nightmare"></dd></div>
              <div><dt>Tiempo sobrevivido</dt><dd data-stat="time"></dd></div>
              <div><dt>Túneles escapados</dt><dd data-stat="tunnels"></dd></div>
            </dl>
          </section>
          <section>
            <h3>Combate y bajas</h3>
            <dl class="community-stat-grid community-combat">
              <div><canvas data-icon="skull" aria-hidden="true"></canvas><dt>Enemigos abatidos</dt><dd data-stat="kills"></dd></div>
              <div><canvas data-icon="homunculus" aria-hidden="true"></canvas><dt>Jefes derrotados</dt><dd data-stat="bosses"></dd></div>
              <div><canvas data-icon="pistol" aria-hidden="true"></canvas><dt>Disparos</dt><dd data-stat="shots"></dd></div>
            </dl>
          </section>
        </div>
      </div>
      <p class="community-unranked" role="status" hidden>Perfil fuera de la clasificación</p>
    `;
    this.dialog.querySelectorAll<HTMLCanvasElement>('canvas[data-icon]').forEach(canvas => {
      renderPixelIconToCanvas(canvas, canvas.dataset.icon!, 2);
    });
    this.dialog.addEventListener('close', () => {
      this.selected = undefined;
    });
    document.getElementById('game-container')!.append(this.root);
    document.body.append(this.dialog);
  }

  get musicSlot() {
    return this.root.querySelector<HTMLElement>('.community-music-slot')!;
  }

  show() {
    this.active = true;
    this.root.hidden = false;
    onCommunityPublished(this.refresh);
    document.addEventListener('visibilitychange', this.refresh);
    this.refresh();
  }

  hide() {
    this.active = false;
    this.root.hidden = true;
    if (this.dialog.open) this.dialog.close();
    this.request?.abort();
    window.clearTimeout(this.timer);
    onCommunityPublished();
    document.removeEventListener('visibilitychange', this.refresh);
  }

  destroy() {
    this.hide();
    this.root.remove();
    this.dialog.remove();
  }

  private refresh = async () => {
    this.request?.abort();
    window.clearTimeout(this.timer);
    if (!this.active || document.hidden) return;
    const request = new AbortController();
    this.request = request;
    try {
      this.snapshot = await readCommunity(this.selected, request.signal);
      if (request.signal.aborted) return;
      this.render(this.snapshot);
    } catch {
      if (!request.signal.aborted && !this.snapshot) {
        this.root.querySelector('p')!.textContent = 'Clasificación no disponible';
      }
    } finally {
      if (!request.signal.aborted) this.timer = window.setTimeout(this.refresh, this.snapshot ? 5000 : 15000);
    }
  };

  private render(snapshot: CommunitySnapshot) {
    this.rows.forEach((button, index) => {
      const player = snapshot.leaders[index];
      button.hidden = !player;
      if (!player) return;
      button.querySelector('.community-rank')!.textContent = String(player.rank);
      button.querySelector('strong')!.textContent = player.appearance.name;
      button.querySelector('.community-score')!.textContent = `${format.format(Math.max(player.normal, player.nightmare))} m`;
      const pixels = canvasPixels(button.querySelector('canvas')!);
      if (pixels) drawProfileAvatar(pixels, 14, 15, 1, player.appearance);
    });
    const visits = `${format.format(snapshot.visits)} ${snapshot.visits === 1 ? 'visita' : 'visitas'}`;
    const players = `${format.format(snapshot.players)} ${snapshot.players === 1 ? 'jugador' : 'jugadores'}`;
    const counts = `${visits} · ${players}`;
    this.root.querySelector('p')!.textContent = snapshot.leaders.length ? counts : `Sin marcas · ${counts}`;
    if (!this.selected) return;
    if (snapshot.selected?.id === this.selected) this.renderPlayer(snapshot.selected);
    else if (!snapshot.leaders.some(player => player.id === this.selected)) {
      this.dialog.querySelector<HTMLElement>('.community-player')!.hidden = true;
      this.dialog.querySelector<HTMLElement>('.community-unranked')!.hidden = false;
    }
  }

  private open(index: number, fromPointer: boolean) {
    const player = this.snapshot?.leaders[index];
    if (!player || this.dialog.open) return;
    this.selected = player.id;
    this.renderPlayer(player);
    // The dialog restores the element focused at opening when it closes.
    if (fromPointer) this.root.parentElement?.focus({ preventScroll: true });
    this.dialog.showModal();
    this.refresh();
  }

  private renderPlayer(player: RankedPlayer) {
    this.dialog.querySelector<HTMLElement>('.community-player')!.hidden = false;
    this.dialog.querySelector<HTMLElement>('.community-unranked')!.hidden = true;
    this.dialog.querySelector('h2')!.textContent = player.appearance.name;

    const meters = Math.max(player.normal, player.nightmare);
    const rank = getSurvivorRank(meters);
    const rankLabel = this.dialog.querySelector<HTMLElement>('.community-player-rank')!;
    rankLabel.textContent = rank.title;
    rankLabel.style.color = rank.color;
    this.dialog.querySelector('.community-position')!.textContent = `Puesto ${format.format(player.rank)}`;
    const progress = this.dialog.querySelector('progress')!;
    progress.max = rank.nextMeters === null ? 1 : rank.nextMeters - rank.minMeters;
    progress.value = rank.nextMeters === null ? 1 : meters - rank.minMeters;
    this.dialog.querySelector('.community-rank-goal')!.textContent = rank.nextMeters === null
      ? 'Rango máximo'
      : `${format.format(meters)} / ${format.format(rank.nextMeters)} m`;

    const seconds = Math.floor(player.stats.totalTimeSeconds);
    const stats = {
      normal: `${format.format(player.normal)} m`,
      nightmare: `${format.format(player.nightmare)} m`,
      time: `${format.format(Math.floor(seconds / 60))}m ${String(seconds % 60).padStart(2, '0')}s`,
      tunnels: format.format(player.stats.tunnelsEscaped),
      kills: format.format(player.stats.totalKills),
      bosses: format.format(player.stats.bossesDefeated),
      shots: format.format(player.stats.shotsFired)
    };
    for (const [key, value] of Object.entries(stats)) {
      this.dialog.querySelector(`[data-stat="${key}"]`)!.textContent = value;
    }

    const canvas = this.dialog.querySelector<HTMLCanvasElement>('.community-portrait canvas')!;
    const pixels = canvasPixels(canvas);
    if (pixels) drawStatsSurvivor(pixels, 72, 113, 3, null, 0, player.appearance);
  }
}
