import Phaser from 'phaser';
import { ALIEN_CONFIG, WEAPONS } from '../config/GameplayBalance.js';
import { TOOL_TRIALS } from '../config/ToolTrials.js';
import { AudioManager } from '../systems/AudioManager.js';
import { TOOL_CARDS, toolCardAt } from '../systems/RunUpgrades.js';
import { bindResize, createBackdrop, createComicButton, createOptionRow, drawPanel, titleText, MenuNavigator } from '../ui/UiKit.js';

const ENEMIES = {
  mauler: 'BRAZOS LARGOS',
  cocoon: 'CAPULLO',
  ember: 'LANZAFUEGO',
  wing: 'VOLADOR'
};
const WEAPON_IDS = Object.keys(WEAPONS);
const TOOL_IDS = Object.keys(TOOL_TRIALS);
const cycle = (value, offset, count) => (value + offset + count) % count;

export class TrialScene extends Phaser.Scene {
  constructor() { super('TrialScene'); }

  create(trial = {}) {
    this.weapon = trial.weapon ?? 'pistol';
    this.lowHealth = trial.lowHealth ?? false;
    this.level = trial.level ?? 1;
    this.tool = trial.tool ?? TOOL_IDS[0];
    this.toolLevel = trial.toolLevel ?? 1;
    this.scenario = trial.scenario ?? 0;
    this.bossEntry = trial.boss ?? '1';
    this.audio = new AudioManager(this);
    this.backdrop = createBackdrop(this, 1);
    this.root = this.add.container();
    const panel = this.add.graphics();
    drawPanel(panel, 0, 0, 620, 562);
    this.root.add([panel, titleText(this, 0, -234, trial.toolMode ? 'PRUEBAS DE HERRAMIENTAS' : 'PRUEBAS', 36)]);
    if (trial.toolMode) this.buildToolMenu();
    else this.buildAlienMenu(trial);

    bindResize(this, (w, h) => {
      this.backdrop.setSize(w, h);
      this.root.setPosition(w / 2, h / 2).setScale(Math.min((w - 40) / 620, (h - 40) / 562, 1.18));
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.audio.destroy());
  }

  buildAlienMenu(trial) {
    const weapon = createOptionRow(this, 0, -175, {
      label: 'ARMA', width: 542,
      getText: () => this.weapon === 'shotgun' ? 'Escopeta' : WEAPONS[this.weapon].name,
      onChange: direction => {
        const next = (WEAPON_IDS.indexOf(this.weapon) + direction + WEAPON_IDS.length) % WEAPON_IDS.length;
        this.weapon = WEAPON_IDS[next];
      }
    });
    const health = createOptionRow(this, 0, -116, {
      label: 'SALUD INICIAL', width: 542,
      getText: () => this.lowHealth ? `CRÍTICA · ${ALIEN_CONFIG.trialHealth} HP` : 'COMPLETA',
      onChange: () => { this.lowHealth = !this.lowHealth; }
    });
    const level = createOptionRow(this, 0, -57, {
      label: 'NIVEL DEL ALIEN', width: 542,
      getText: () => String(this.level),
      onChange: direction => {
        const count = ALIEN_CONFIG.maxTier + 1;
        this.level = (this.level - 1 + direction + count) % count + 1;
      }
    });
    const enemies = Object.entries(ENEMIES).map(([enemy, label], index) =>
      createComicButton(this, 0, -7 + index * 46, label, null,
        () => this.launchEncounter(enemy), { width: 378, height: 39 }));
    const bossEntry = createOptionRow(this, 0, 175, {
      label: 'JEFE', width: 542,
      getText: () => this.bossEntry === 'intro' ? 'CINEMÁTICA' : `FASE ${this.bossEntry}`,
      onChange: direction => {
        const entries = ['1', '2', '3', 'intro'];
        this.bossEntry = entries[cycle(entries.indexOf(this.bossEntry), direction, entries.length)];
      }
    });
    const boss = createComicButton(this, -107, 223, 'HOMÚNCULO', null, () => {
      this.audio.ensureAudioContext();
      this.scene.start('GameScene', { trial: { boss: this.bossEntry, weapon: this.weapon, lowHealth: this.lowHealth } });
    }, { width: 201, height: 38 });
    const tools = createComicButton(this, 107, 223, 'HERRAMIENTAS', null, () => this.switchMode(true),
      { width: 201, height: 38 });
    const goBack = () => this.scene.start('MenuScene');
    const back = createComicButton(this, 0, 263, 'VOLVER [ESC]', null, goBack, { width: 250, height: 31 });
    const items = [weapon, health, level, ...enemies, bossEntry, boss, tools, back];
    this.root.add(items);
    this.nav = new MenuNavigator(this, items, { onBack: goBack, onMove: () => this.audio.playUiMove() });
    const enemyIndex = Object.keys(ENEMIES).indexOf(trial.enemy);
    this.nav.focus(trial.boss ? items.indexOf(boss) : enemyIndex < 0 ? 3 : enemyIndex + 3, true);
  }

  buildToolMenu() {
    let level;
    const toolLevel = createOptionRow(this, 0, -109, {
      label: 'NIVEL DE HERRAMIENTA', width: 542,
      getText: () => `${this.toolLevel} / ${TOOL_CARDS[this.tool].duration.length}`,
      onChange: direction => {
        this.toolLevel = 1 + cycle(this.toolLevel - 1, direction, TOOL_CARDS[this.tool].duration.length);
      }
    });
    const scenario = createOptionRow(this, 0, -44, {
      label: 'ESCENARIO', width: 542,
      getText: () => TOOL_TRIALS[this.tool].scenarios[this.scenario].label,
      onChange: direction => {
        this.scenario = cycle(this.scenario, direction, TOOL_TRIALS[this.tool].scenarios.length);
        level.refresh();
      }
    });
    const tool = createOptionRow(this, 0, -174, {
      label: 'HERRAMIENTA', width: 542,
      getText: () => TOOL_TRIALS[this.tool].label,
      onChange: direction => {
        this.tool = TOOL_IDS[cycle(TOOL_IDS.indexOf(this.tool), direction, TOOL_IDS.length)];
        this.toolLevel = 1;
        this.scenario = 0;
        toolLevel.refresh();
        scenario.refresh();
        level.refresh();
      }
    });
    level = createOptionRow(this, 0, 21, {
      label: 'NIVEL DEL ALIEN', width: 542,
      getText: () => TOOL_TRIALS[this.tool].scenarios[this.scenario].enemy ? String(this.level) : '—',
      onChange: direction => {
        if (TOOL_TRIALS[this.tool].scenarios[this.scenario].enemy) {
          this.level = 1 + cycle(this.level - 1, direction, ALIEN_CONFIG.maxTier + 1);
        }
      }
    });
    const preview = createComicButton(this, 0, 111, 'VER CARTA Y PROBAR', null, () => this.previewTool(),
      { width: 378, height: 44 });
    const goBack = () => this.switchMode(false);
    const back = createComicButton(this, 0, 221, 'VOLVER [ESC]', null, goBack, { width: 250, height: 36 });
    const items = [tool, toolLevel, scenario, level, preview, back];
    this.root.add(items);
    this.nav = new MenuNavigator(this, items, { onBack: goBack, onMove: () => this.audio.playUiMove() });
  }

  switchMode(toolMode) {
    if (!this.nav.enabled) return;
    this.nav.enabled = false;
    this.scene.restart({ toolMode, weapon: this.weapon, lowHealth: this.lowHealth, level: this.level,
      tool: this.tool, toolLevel: this.toolLevel, scenario: this.scenario });
  }

  previewTool() {
    if (!this.nav.enabled) return;
    const trial = { toolMode: true, tool: this.tool, toolLevel: this.toolLevel, scenario: this.scenario,
      level: this.level, weapon: this.weapon, lowHealth: this.lowHealth };
    this.nav.enabled = false;
    this.scene.pause();
    this.scene.launch('RunOverlay', {
      preview: { card: toolCardAt(this.tool, this.toolLevel), hint: TOOL_TRIALS[this.tool].scenarios[this.scenario].hint },
      close: accepted => {
        if (accepted) this.scene.start('GameScene', { trial });
        else {
          this.nav.enabled = true;
          this.scene.resume();
        }
      }
    });
  }

  launchEncounter(enemy) {
    if (!this.nav.enabled) return;
    this.nav.enabled = false;
    this.audio.playUiMove();
    this.scene.start('GameScene', { trial: { enemy, weapon: this.weapon, lowHealth: this.lowHealth, level: this.level } });
  }
}
