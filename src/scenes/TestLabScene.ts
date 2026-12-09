/**
 * TEMP: PRUEBAS — Escena temporal de laboratorio con jugabilidad real
 * (movimiento, salto, agacharse, disparo, recarga, cartas, herramientas y ataques reales),
 * pero sin spawn automático: solo aparece lo que el jugador invoque.
 * Para eliminar por completo: borrar este archivo y las líneas marcadas con "TEMP: PRUEBAS".
 */
import Phaser from 'phaser';
import { SCENES } from '@core/SceneKeys';
import { GAME_CONSTANTS, ASSET_KEYS, VIEW } from '@config/GameConfig';
import { alienStats, CARD_CONFIG, ECONOMY, type AlienId } from '@config/GameplayBalance';
import { settings } from '@config/Settings';
import { PlayerState } from '@entities/PlayerState';
import { WorldObject, OBJECT_TYPES } from '@entities/WorldObject';
import { SCRAP, AMMO, type StreetSupply } from '@entities/StreetSupply';
import { ROAD_HOLE } from '@entities/RoadHole';
import { FISSURE } from '@entities/RoadFissure';
import { ALIEN, type RoadAlien } from '@entities/RoadAlien';
import { InputManager } from '@input/InputManager';
import { Pistol } from '@systems/combat/Pistol';
import { AlienCombat } from '@systems/combat/AlienCombat';
import { Grenade } from '@systems/combat/Grenade';
import { Homunculus } from '@systems/combat/Homunculus';
import { RoadTools } from '@systems/combat/RoadTools';
import { BOSS_CONFIG } from '@config/BossConfig';
import { ChaseSystem } from '@systems/world/ChaseSystem';
import { SpawnerSystem } from '@systems/world/SpawnerSystem';
import { UndergroundRun } from '@systems/world/UndergroundRun';
import { currentPhase } from '@systems/world/SegmentPlanner';
import { ROAD_TOOLS, TOOL_HAND_SECONDS, RunUpgrades, type ToolId } from '@systems/progression/RunUpgrades';
import { RoadRenderer } from '@systems/world/RoadRenderer';
import { BackgroundEffects } from '@systems/world/BackgroundEffects';
import { AudioManager } from '@systems/audio/AudioManager';
import { PistolView } from '@ui/hud/PistolView';
import { MaskView } from '@ui/hud/MaskView';
import { ConsumableView } from '@ui/hud/ConsumableView';
import { FONT, MENU_TONES, bindResize } from '@ui/common/UiKit';
import { unlockNightmare } from '@config/NightmareConfig';
import { playNightmareStartOverlay, playNightmareUnlockOverlay } from '@ui/vfx/NightmareOverlays';
import type { RunOverlayData } from './RunOverlay';
import type { GameOverData } from './GameOverScene';

type Collision = Extract<ReturnType<WorldObject['checkCollision']>, { collided: true }>;
const toolHandSeconds: Partial<Record<ToolId, number>> = TOOL_HAND_SECONDS;

export class TestLabScene extends Phaser.Scene {
  declare tutorialMode: boolean;
  declare isGameOver: boolean;
  declare bgFar: Phaser.GameObjects.Image;
  declare roadRenderer: RoadRenderer;
  declare backgroundEffects: BackgroundEffects;
  declare playerState: PlayerState;
  declare chaseSystem: ChaseSystem;
  declare pistol: Pistol;
  declare pistolView: PistolView;
  declare maskView: MaskView;
  declare consumableView: ConsumableView;
  declare sandeEffects: Phaser.GameObjects.Graphics;
  declare sandeTint: number;
  declare upgrades: RunUpgrades;
  declare spawnerSystem: SpawnerSystem;
  declare inputManager: InputManager;
  declare audioManager: AudioManager;
  declare alienCombat: AlienCombat;
  declare grenade: Grenade;
  declare roadTools: RoadTools;
  declare boss: Homunculus;
  declare underground: UndergroundRun | null;
  declare uiBar: Phaser.GameObjects.Container;
  declare statusText: Phaser.GameObjects.Text;
  declare alertText: Phaser.GameObjects.Text;
  declare pauseBtnText: Phaser.GameObjects.Text;
  declare pauseKey: Phaser.Input.Keyboard.Key;
  declare escKey: Phaser.Input.Keyboard.Key;
  declare clearKey: Phaser.Input.Keyboard.Key;
  declare nudgeUpKey: Phaser.Input.Keyboard.Key;
  declare nudgeDownKey: Phaser.Input.Keyboard.Key;
  declare paused: boolean;
  declare overlayOpen: boolean;
  declare alertTimer: number;

  constructor() {
    super(SCENES.TEST_LAB);
  }

  create() {
    document.body.classList.remove('cursor-hidden');
    this.input?.setDefaultCursor('default');
    if (this.game?.canvas) this.game.canvas.style.cursor = 'default';

    // tutorialMode=true prevents achievements/almanac pollution while keeping real gameplay
    this.tutorialMode = true;
    this.isGameOver = false;
    this.paused = false;
    this.overlayOpen = false;
    this.alertTimer = 0;

    this.playerState = new PlayerState();
    this.chaseSystem = new ChaseSystem(false);
    this.pistol = new Pistol();
    this.pistol.reserve = 99;
    this.pistol.setPose('ready');
    this.upgrades = new RunUpgrades(this.pistol, this.chaseSystem);
    this.spawnerSystem = new SpawnerSystem(this, this.chaseSystem, this.pistol, this.upgrades);
    this.spawnerSystem.manualMode = true;
    this.inputManager = new InputManager(this);
    this.audioManager = new AudioManager(this);
    this.alienCombat = new AlienCombat(this);
    this.grenade = new Grenade(this);
    this.roadTools = new RoadTools(this);
    this.boss = new Homunculus(this);
    this.underground = null;

    this.bgFar = this.add.image(0, 0, ASSET_KEYS.IMAGES.BG_FAR).setDepth(1);
    this.roadRenderer = new RoadRenderer(this.add.graphics().setDepth(3));
    this.backgroundEffects = new BackgroundEffects(this);
    this.pistolView = new PistolView(this, this.pistol);
    this.pistolView.weapon.setDepth(1600);
    this.pistolView.echoes.setDepth(1599);
    this.pistolView.meter.setDepth(1605);
    this.pistolView.reserve.setDepth(1606);
    this.pistolView.tip.setVisible(false);

    this.sandeEffects = this.add.graphics().setDepth(1595);
    this.sandeTint = 0;
    this.maskView = new MaskView(this);
    this.maskView.ink.setDepth(1612);
    this.consumableView = new ConsumableView(this, this.playerState, () => this.roadTools.airborne && !this.alienCombat.busy);
    this.consumableView.tint.setDepth(1610);
    this.consumableView.hands.setDepth(1615);

    this.buildControlBar();
    this.setupKeys();

    bindResize(this, (w, h) => {
      const cover = Math.max(w / GAME_CONSTANTS.WIDTH, h / GAME_CONSTANTS.HEIGHT) * 1.08;
      this.bgFar.setScale(cover).setPosition(w / 2, h / 2);
      this.layoutBar(w);
    });

    this.events.on(Phaser.Scenes.Events.RESUME, () => {
      this.inputManager.flush();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.underground?.destroy();
      this.underground = null;
      this.spawnerSystem.clearAll();
      this.backgroundEffects.destroy();
      this.audioManager.destroy();
    });
  }

  setupKeys() {
    const kb = this.input.keyboard!;
    this.pauseKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.P);
    this.escKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.clearKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.BACKSPACE);
    this.nudgeUpKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP);
    this.nudgeDownKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN);
  }

  buildControlBar() {
    this.uiBar = this.add.container(0, 0).setDepth(1700);
    const bg = this.add.rectangle(0, 0, 1280, 172, 0x0d0c0a, 0.88).setOrigin(0, 0);
    this.uiBar.add(bg);

    const makeBtn = (x: number, y: number, w: number, label: string, onClick: () => void, accent = false) => {
      const box = this.add.rectangle(x, y, w, 24, accent ? 0x3b2f1f : 0x1e1b17, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(1, accent ? MENU_TONES.AMBER : 0x514634)
        .setInteractive({ useHandCursor: true });
      const txt = this.add.text(x + w / 2, y + 12, label, {
        fontFamily: FONT, fontSize: '11px', fontStyle: 'bold',
        color: accent ? MENU_TONES.STR.AMBER : MENU_TONES.STR.IVORY
      }).setOrigin(0.5);
      box.on('pointerover', () => box.setFillStyle(0x332b21, 1));
      box.on('pointerout', () => box.setFillStyle(accent ? 0x3b2f1f : 0x1e1b17, 1));
      box.on('pointerdown', () => {
        this.audioManager.playUiMove();
        onClick();
      });
      this.uiBar.add([box, txt]);
      return txt;
    };

    // Row 1: Weapons & Utility
    let rx = 14;
    makeBtn(rx, 8, 68, 'PISTOLA', () => this.equipWeapon('pistol', false)); rx += 74;
    makeBtn(rx, 8, 66, 'DORADA', () => this.equipWeapon('pistol', true)); rx += 72;
    makeBtn(rx, 8, 46, 'SMG', () => this.equipWeapon('smg', false)); rx += 52;
    makeBtn(rx, 8, 80, 'ESCOPETA', () => this.equipWeapon('shotgun', false)); rx += 86;
    makeBtn(rx, 8, 86, 'VER CARTAS', () => this.openRunOverlay(false), true); rx += 92;
    makeBtn(rx, 8, 76, 'STATS [TAB]', () => this.openRunOverlay(true)); rx += 82;
    this.pauseBtnText = makeBtn(rx, 8, 92, 'PAUSAR [P]', () => this.togglePause(), true); rx += 98;
    makeBtn(rx, 8, 82, 'CURAR HP', () => this.healFull()); rx += 88;
    makeBtn(rx, 8, 82, 'LIMPIAR', () => this.clearAllEntities()); rx += 88;
    makeBtn(rx, 8, 92, 'VOLVER [ESC]', () => this.scene.start(SCENES.MENU), true);

    // Row 2: Spawners (real behavior & attacks)
    rx = 14;
    const row2: [string, number, () => void][] = [
      ['COCHE', 58, () => this.spawnWorldObject(OBJECT_TYPES.CAR)],
      ['VALLA', 54, () => this.spawnWorldObject(OBJECT_TYPES.BARRIER_JUMP)],
      ['PUESTO', 62, () => this.spawnWorldObject(OBJECT_TYPES.FOOD_STAND_DUCK)],
      ['ATAJO', 54, () => this.spawnWorldObject(OBJECT_TYPES.SHORTCUT)],
      ['CURA', 50, () => this.spawnWorldObject(OBJECT_TYPES.HEAL_ITEM)],
      ['TABLONES', 76, () => this.spawnScrap()],
      ['MUNICIÓN', 72, () => this.spawnAmmo()],
      ['AGUJERO', 70, () => this.spawnHole()],
      ['GRIETA', 60, () => this.spawnFissure()],
      ['ARRASTRADO', 88, () => this.spawnAlien('mauler')],
      ['CRISÁLIDA', 80, () => this.spawnAlien('cocoon')],
      ['CENIZO', 60, () => this.spawnAlien('ember')],
      ['TESTIGO', 66, () => this.spawnAlien('wing')]
    ];
    for (const [label, w, fn] of row2) {
      makeBtn(rx, 38, w, label, fn);
      rx += w + 5;
    }

    // Row 3: All Tools (instant trigger for testing animations & effects) + Bossfight direct access
    rx = 14;
    const row3: [string, number, ToolId][] = [
      ['SANDEVISTAN', 94, 'sande'],
      ['MÁSCARA', 72, 'mask'],
      ['INYECCIÓN', 80, 'injection'],
      ['UÑA', 46, 'nail'],
      ['CLAVIJA', 66, 'anchor'],
      ['PULMÓN', 66, 'lung'],
      ['MARTILLO', 76, 'hammer'],
      ['TRAMPOLÍN', 84, 'jumpPad'],
      ['GRANADA', 74, 'grenade'],
      ['HÚMERO', 68, 'strength']
    ];
    for (const [label, w, toolId] of row3) {
      makeBtn(rx, 68, w, label, () => this.triggerTestTool(toolId), true);
      rx += w + 5;
    }
    makeBtn(rx, 68, 92, 'BOSSFIGHT', () => this.startBossfight('intro'), true); rx += 97;
    makeBtn(rx, 68, 72, 'BOSS F+', () => this.advanceBossPhase(), true);

    // Row 4: All Death Animations preview (launches GameOverScene directly without affecting records)
    rx = 14;
    const row4: [string, number, string][] = [
      ['M:CHOCAR', 72, 'scrap'],
      ['M:LNX', 52, 'caught'],
      ['M:TENTÁC.', 72, 'tentacles'],
      ['M:TÚNEL', 62, 'underground'],
      ['M:HOMÚNC.', 76, 'homunculus'],
      ['M:ÁCIDO', 62, 'homunculus-acid'],
      ['M:ARRAST.', 74, 'mauler'],
      ['M:CRISÁL.', 72, 'cocoon'],
      ['M:CENIZO', 68, 'ember'],
      ['M:TESTIGO', 74, 'wing']
    ];
    for (const [label, w, reason] of row4) {
      makeBtn(rx, 98, w, label, () => this.previewDeath(reason));
      rx += w + 5;
    }
    makeBtn(rx, 98, 118, 'DESBL. PESADILLA', () => {
      unlockNightmare();
      playNightmareUnlockOverlay(this);
    }, true); rx += 123;
    makeBtn(rx, 98, 116, 'JUGAR PESADILLA', () => {
      this.audioManager.stopAmbient();
      playNightmareStartOverlay(this, () => {
        this.scene.start(SCENES.GAME, { tutorial: false, nightmare: true });
      });
    }, true);

    this.statusText = this.add.text(14, 128, '', {
      fontFamily: FONT, fontSize: '12px', color: MENU_TONES.STR.MUTED
    });
    this.alertText = this.add.text(14, 148, '', {
      fontFamily: FONT, fontSize: '12px', fontStyle: 'bold', color: MENU_TONES.STR.AMBER
    });
    this.uiBar.add([this.statusText, this.alertText]);
    this.updateStatus();
  }

  layoutBar(w: number) {
    const bg = this.uiBar.list[0] as Phaser.GameObjects.Rectangle;
    bg.setSize(w, 172);
    const scale = Math.min(1, w / 960);
    this.uiBar.setScale(scale);
  }

  previewDeath(reason: string) {
    this.scene.start(SCENES.GAME_OVER, {
      reason,
      distance: 0,
      time: 0,
      lane: this.playerState.lane,
      health: this.chaseSystem.health,
      weapon: this.pistol.id,
      golden: this.pistol.golden,
      cycle: 1,
      bossesDefeated: 0
    } satisfies GameOverData);
  }

  triggerTestTool(id: ToolId) {
    // Clear lockouts & equip into an empty slot (up to 5) so multiple tools can stack for STATS preview
    this.upgrades.timeToolLockout = 0;
    this.upgrades.demolitionLockout = 0;
    this.upgrades.nailRecovery = 0;
    let slot = this.upgrades.tools.findIndex(t => t?.id === id);
    if (slot === -1) slot = this.upgrades.tools.findIndex(t => t === null);
    if (slot === -1) slot = 0;
    this.upgrades.tools[slot] = { id, level: 1, active: 0, cooldown: 0, activation: 0 };
    if (this.paused) this.togglePause();
    this.activateTool(slot);
  }

  showAlert(msg: string) {
    this.alertText.setText(msg);
    this.alertTimer = 2.2;
  }

  updateStatus() {
    const hp = Math.ceil(this.chaseSystem.health);
    const maxHp = this.chaseSystem.maxHealth;
    const mode = this.paused ? 'PAUSADO (↑/↓ acerca/aleja)' : 'JUGANDO';
    const bossInfo = this.boss?.active && this.boss.state !== 'return'
      ? `  ·  HOMÚNCULO F${this.boss.tier + 1}/3 (${Math.ceil(this.boss.hp)}/${this.boss.maxHp} HP · ${this.boss.state})`
      : '';
    this.statusText.setText(
      `HP: ${hp}/${maxHp}${bossInfo}  ·  ${mode}  ·  A/D carril · ESPACIO/W saltar · S agachar · J disparar · R recargar · P pausar · ESC menú`
    );
    this.pauseBtnText?.setText(this.paused ? 'REANUDAR [P]' : 'PAUSAR [P]');
  }

  startBossfight(entry: 'intro' | number = 'intro') {
    if (this.paused) this.togglePause();
    this.underground?.destroy();
    this.underground = null;
    this.chaseSystem.health = this.chaseSystem.maxHealth;
    this.boss.cycleNumber = 0;
    this.boss.start(entry);
    this.showAlert(entry === 'intro' ? 'Bossfight del Homúnculo iniciada (Intro completa)' : `Homúnculo Fase ${entry}/3`);
    this.updateStatus();
  }

  advanceBossPhase() {
    if (!this.boss.active || this.boss.state === 'return') {
      this.startBossfight(1);
      return;
    }
    const nextTier = Math.min(3, this.boss.tier + 2);
    this.startBossfight(nextTier);
  }

  showCycleAlert(cycle: number) {
    this.showAlert(`Homúnculo · Ciclo ${cycle}`);
  }

  equipWeapon(id: Pistol['id'], golden: boolean) {
    this.pistol.golden = golden;
    if (this.pistol.id !== id) this.pistol.equip(id);
    this.pistol.rounds = this.pistol.capacity;
    this.pistol.reserve = 99;
    this.pistol.setPose('ready');
    this.pistolView.displayedWeapon = undefined;
  }

  healFull() {
    this.chaseSystem.health = this.chaseSystem.maxHealth;
    this.alienCombat.reset();
    this.showAlert('HP restaurado al máximo');
    this.updateStatus();
  }

  togglePause() {
    this.paused = !this.paused;
    this.updateStatus();
  }

  clearAllEntities() {
    this.spawnerSystem.releaseAll();
    this.alienCombat.reset();
    this.grenade.clear();
    this.roadTools.clear();
    if (this.boss.active) {
      this.boss.ink.clear().setVisible(false);
      this.boss.enter('idle', 0);
      this.audioManager.stopMusic();
      this.pistol.setPose('ready');
    }
    this.showAlert('Calle limpiada');
  }

  spawnWorldObject(type: WorldObject['type']) {
    const z = this.paused ? 280 : 900;
    this.spawnerSystem.spawnObject(type, this.playerState.lane, z);
  }

  spawnScrap() {
    const z = this.paused ? 260 : GAME_CONSTANTS.SCRAP_SPAWN_Z;
    const scrapRow = { at: 0, cells: ['metal', 'fragile', 'metal'], bypassed: false };
    for (const lane of GAME_CONSTANTS.LANES) {
      const fragile = lane === this.playerState.lane;
      const obj = this.spawnerSystem.spawnObject(SCRAP, lane, z, fragile ? 40 : 999, false, fragile);
      obj.scrapRow = scrapRow;
    }
  }

  spawnAmmo() {
    const z = this.paused ? 250 : 850;
    this.spawnerSystem.spawnObject(AMMO, this.playerState.lane, z);
  }

  spawnHole() {
    const z = this.paused ? 260 : 880;
    this.spawnerSystem.spawnObject(ROAD_HOLE, this.playerState.lane, z);
  }

  spawnFissure() {
    const z = this.paused ? 260 : 880;
    this.spawnerSystem.spawnObject(FISSURE, this.playerState.lane, z);
  }

  spawnAlien(id: AlienId) {
    const z = this.paused ? 300 : 860;
    const stats = { ...alienStats(id, 0), handling: 0 };
    this.spawnerSystem.spawnObject(ALIEN, this.playerState.lane, z, stats);
  }

  openRunOverlay(showStats: boolean) {
    if (this.overlayOpen) return;
    if (!showStats) {
      const cards = this.upgrades.draw([], true);
      if (!cards) {
        this.showAlert('No quedan cartas disponibles');
        return;
      }
      this.upgrades.offer = { cards, canSwapWeapon: true };
    }
    this.overlayOpen = true;
    this.scene.pause();
    this.scene.launch(SCENES.RUN_OVERLAY, {
      upgrades: this.upgrades,
      showStats,
      tutorial: true,
      close: () => {
        this.overlayOpen = false;
        this.pistolView.displayedWeapon = undefined;
        this.scene.resume();
      }
    } satisfies RunOverlayData);
  }

  activateTool(slot: number) {
    if (this.overlayOpen || this.alienCombat.stunned) return;
    const id = this.upgrades.tools[slot]?.id;
    const escapingWing = id === 'anchor' && Boolean(this.alienCombat.carry);
    if (this.alienCombat.busy && id && ROAD_TOOLS.has(id) && !escapingWing) return;
    if (this.roadTools.airborne && id && toolHandSeconds[id] && !escapingWing) return;
    const tool = this.upgrades.activate(slot, this.underground);
    if (tool) {
      this.audioManager.playToolActivation(tool);
      this.showAlert(`Herramienta activada: ${tool}`);
    }
    if (tool === 'anchor' && escapingWing) {
      this.alienCombat.releaseWing();
      this.audioManager.playAlienCue('release');
    }
    if (tool === 'grenade') this.grenade.launch(this.upgrades.tools[slot]!.level);
    if (tool === 'hammer' || tool === 'jumpPad') this.roadTools.activate(tool, this.upgrades.tools[slot]!.level);
    if (tool === 'mask' && this.underground) {
      this.underground.hitLimit = Math.max(this.underground.hitLimit, this.upgrades.tunnelHitLimit);
    }
  }

  pistolTarget(): StreetSupply | RoadAlien | null {
    if (this.alienCombat.captive) return this.alienCombat.captive;
    const lane = Math.round(this.playerState.playerX / GAME_CONSTANTS.LANE_WIDTH);
    let target: StreetSupply | RoadAlien | null = null;
    for (const object of this.spawnerSystem.getActiveObjects()) {
      if (object.laneIndex !== lane || object.z < GAME_CONSTANTS.DESPAWN_Z) continue;
      if (object.type !== ALIEN && object.type !== SCRAP) continue;
      const shootable = object.type === ALIEN ? object.targetable :
        object.type === SCRAP && object.intact && !object.scrapRow.bypassed && object.z <= GAME_CONSTANTS.SCRAP_SPAWN_Z;
      if (shootable && (!target || object.z < target.z)) target = object;
    }
    return target;
  }

  firePistol() {
    this.audioManager.playPistolCue('fire', this.pistol.id);
    if (this.boss.captive) {
      this.boss.shootGrip(this.pistol.id);
      return;
    }
    if (this.boss.targetable && this.boss.lane === this.boss.weakLane) {
      this.boss.hit(this.pistol.damageAt(BOSS_CONFIG.targetDepth), this.pistol.id);
      return;
    }
    const target = this.pistolTarget();
    const damage = target ? this.pistol.damageAt(target.z) : 0;
    if (target && damage > 0) {
      if (target.type === ALIEN) {
        this.alienCombat.hitAlien(target, damage);
        return;
      }
      const broken = target.shoot(damage);
      this.audioManager.playPistolCue(broken ? 'collapse' : target.fragile ? 'hit' : 'metal');
    }
  }

  flash(duration: number, r: number, g: number, b: number) {
    if (settings.get('flashes')) this.cameras.main.flash(duration, r, g, b);
  }

  handleCollision(hitResult: Collision, edge = false) {
    switch (hitResult.action) {
      case 'damage': {
        if (!this.playerState.isInvulnerable() && !this.upgrades.parrying) {
          this.playerState.setInvulnerable(this.upgrades.impactGrace);
          this.chaseSystem.takeDamage(hitResult.damage ?? GAME_CONSTANTS.OBSTACLE_DAMAGE);
          this.audioManager.playHit();
          if (settings.get('screenShake')) this.cameras.main.shake(280, 0.02);
          this.flash(140, 102, 49, 44);
          if (this.chaseSystem.health <= 0) this.triggerGameOver('collision');
        }
        break;
      }
      case 'shortcut': {
        this.chaseSystem.activateShortcut();
        this.audioManager.playShortcut();
        this.flash(150, 91, 103, 110);
        break;
      }
      case 'heal': {
        this.chaseSystem.heal(GAME_CONSTANTS.HEAL_AMOUNT * (edge ? CARD_CONFIG.edgePickupMultiplier : 1));
        this.audioManager.playHeal();
        this.flash(140, 95, 104, 78);
        break;
      }
    }
  }

  enterUnderground() {
    this.alienCombat.reset();
    this.grenade.clear();
    this.roadTools.clear();
    this.pistol.hide();
    const fallDamage = GAME_CONSTANTS.HOLE_FALL_DAMAGE * this.upgrades.enterUnderground();
    this.chaseSystem.updateFissure(false, 0);
    this.underground = new UndergroundRun(this, this.playerState, this.audioManager, () => {
      if (!this.upgrades.parrying) this.chaseSystem.takeDamage(fallDamage, 0);
      if (settings.get('screenShake')) this.cameras.main.shake(210, 0.013);
      return this.chaseSystem.health > 0;
    }, this.upgrades.tunnelHitLimit, {
      planner: this.spawnerSystem.tunnelPlanner,
      random: this.spawnerSystem.tunnelRandom,
      phase: currentPhase(this.chaseSystem.elapsedTime, this.chaseSystem.totalDistanceMeters),
      chase: this.chaseSystem,
      pistol: this.pistol
    });
  }

  returnToStreet() {
    const underground = this.underground!;
    const lane = underground.surfaceLane;
    underground.destroy();
    this.underground = null;
    this.spawnerSystem.resumeFromTunnel();
    this.chaseSystem.shortcutTimer = 0;
    this.playerState.reset();
    this.playerState.setLane(lane);
    this.playerState.playerX = this.playerState.targetPlayerX;
    this.playerState.setInvulnerable(0.65);
    this.inputManager.flush();
    this.audioManager.stopMusic();
    this.cameras.main.fadeIn(360, 10, 8, 7);
    this.pistol.setPose('ready');
  }

  // Instead of Game Over, flash & restore HP so testing is uninterrupted
  triggerGameOver(reason?: string) {
    this.audioManager.playHit();
    this.flash(180, 140, 45, 38);
    this.chaseSystem.health = this.chaseSystem.maxHealth;
    this.playerState.setInvulnerable(1.2);
    if (this.alienCombat.captive) {
      this.alienCombat.captive.deactivate();
      this.alienCombat.reset();
    }
    this.showAlert(`¡Impacto letal (${reason ?? 'daño'})! HP restaurado para seguir probando`);
  }

  processObjectsAndCollisions(deltaSeconds: number) {
    const activeObjects = this.spawnerSystem.getActiveObjects();
    const { playerX, cameraY } = this.playerState;
    const lateral = playerX / GAME_CONSTANTS.LANE_WIDTH;
    const lane = Math.round(lateral);

    let touchingFissure = false;
    for (const obj of activeObjects) {
      if (obj.type === ALIEN) {
        obj.render(this.playerState, this.alienCombat.captive === obj);
        continue;
      }
      obj.render(playerX, cameraY);

      if (obj.type === SCRAP) {
        if (obj.consumeArrivalSound()) this.audioManager.playPistolCue('arrival');
        if (obj.intact && !obj.scrapRow.bypassed && obj.reaches(lane) && !this.roadTools.aboveTraffic) {
          obj.scrapRow.bypassed = true;
          if (!this.upgrades.canPhaseScrap && !this.upgrades.parrying) {
            this.triggerGameOver('tablones');
          }
        }
        continue;
      }
      if (obj.type === AMMO) {
        const edge = !obj.recovery && Math.abs(lateral - obj.laneIndex) > CARD_CONFIG.ammoPickupTolerance;
        const rounds = edge ? Math.floor(ECONOMY.ammo.box * CARD_CONFIG.edgePickupMultiplier) : ECONOMY.ammo.box;
        if (obj.reaches(lateral, this.upgrades.pickupReach(CARD_CONFIG.ammoPickupTolerance))) {
          this.pistol.collect(rounds);
          obj.collected = true;
          obj.deactivate();
          this.audioManager.playPistolCue('pickup');
          this.showAlert(`+${rounds} munición`);
        }
        continue;
      }
      if (obj.type === ROAD_HOLE) {
        if (obj.consumeOpenSound()) {
          this.audioManager.playHoleOpening((obj.laneIndex - lateral) * 0.55);
        }
        if (obj.catches(this.playerState)) {
          this.enterUnderground();
          return;
        }
        continue;
      }
      if (obj.type === FISSURE) {
        if (obj.consumeCrackSound()) {
          this.audioManager.playRoadCrack((obj.laneIndex - lateral) * 0.55);
        }
        touchingFissure ||= !this.roadTools.aboveTraffic && obj.touches(playerX);
        continue;
      }
      if (!('checkCollision' in obj)) continue;
      const hitResult = obj.checkCollision(this.playerState, this.roadTools.aboveTraffic,
        this.roadTools.airborne, this.upgrades.pickupTolerance);
      if (hitResult.collided) {
        if (this.alienCombat.carry && hitResult.action === 'damage') {
          if (this.alienCombat.damageDuringCarry(hitResult.damage ?? ECONOMY.health.obstacle)) {
            this.audioManager.playAlienCue('slam');
          }
        } else {
          const edge = Math.abs(lateral - obj.laneIndex) >= CARD_CONFIG.pickupTolerance;
          this.handleCollision(hitResult, edge);
        }
      }
    }
    this.chaseSystem.updateFissure(touchingFissure, deltaSeconds, this.upgrades.parrying, this.upgrades.protectedFromFissures);
  }

  update(_time: number, delta: number) {
    if (this.overlayOpen) return;
    const deltaSeconds = Math.min(delta / 1000, 0.1);

    if (this.alertTimer > 0) {
      this.alertTimer = Math.max(0, this.alertTimer - deltaSeconds);
      if (this.alertTimer === 0) this.alertText.setText('');
    }

    if (Phaser.Input.Keyboard.JustDown(this.escKey)) {
      this.scene.start(SCENES.MENU);
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.pauseKey)) {
      this.togglePause();
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.clearKey)) {
      this.clearAllEntities();
    }

    const actions = this.inputManager.getActions();
    if (actions.stats) {
      this.openRunOverlay(true);
      return;
    }

    // Paused inspection mode: world freezes, UP/DOWN nudges spawned objects closer/farther
    if (this.paused) {
      const zShift = ((this.nudgeDownKey.isDown ? -1 : 0) + (this.nudgeUpKey.isDown ? 1 : 0)) * 220 * deltaSeconds;
      const { playerX, cameraY } = this.playerState;
      if (zShift !== 0) {
        for (const obj of this.spawnerSystem.getActiveObjects()) {
          obj.z = Phaser.Math.Clamp(obj.z + zShift, 60, 950);
          if (obj.type === ALIEN) obj.render(this.playerState, this.alienCombat.captive === obj);
          else obj.render(playerX, cameraY);
        }
      }
      this.pistolView.update(VIEW.width, VIEW.height, false, false, 0, this.playerState);
      return;
    }

    if (this.upgrades.update(deltaSeconds)) this.audioManager.playNailRecovery();
    actions.tools.forEach((pressed, slot) => { if (pressed) this.activateTool(slot); });

    if (this.underground) {
      this.chaseSystem.advanceUndergroundPursuit(deltaSeconds);
      const outcome = this.underground.update(deltaSeconds, actions, this.upgrades.tunnelSpeed, this.upgrades.parrying);
      if (outcome === 'surface') this.returnToStreet();
      if (outcome === 'caught') {
        this.returnToStreet();
        this.triggerGameOver('túnel');
      }
      this.updateStatus();
      return;
    }

    if (this.boss.cinematic) {
      const { playerX, cameraY } = this.playerState;
      this.bgFar.x = VIEW.cx - (playerX / GAME_CONSTANTS.LANE_WIDTH) * 18 * VIEW.zoom;
      this.roadRenderer.render(playerX, cameraY, this.chaseSystem.playerSpeed, 0);
      this.backgroundEffects.update(0, this.chaseSystem, this.playerState);
      this.boss.update(deltaSeconds);
      this.boss.render();
      this.updateStatus();
      return;
    }

    // 1. Real Player Movement (jump with SPACE/W/UP, duck with S/DOWN, lanes with A/D/LEFT/RIGHT)
    const movement = this.boss.captive ? {} : this.alienCombat.playerActions(actions);
    this.playerState.update(deltaSeconds, this.chaseSystem.playerSpeed, movement);
    this.roadTools.checkLanding();

    // Keep plenty of reserve ammo in lab while still allowing reload testing
    if (this.pistol.reserve < 20) this.pistol.reserve = 99;
    this.pistol.update(
      deltaSeconds,
      actions,
      () => this.firePistol(),
      cue => this.audioManager.playPistolCue(cue, this.pistol.id),
      !this.boss.captive && (this.upgrades.handsBusy || this.alienCombat.stunned || (this.roadTools.airborne && !this.alienCombat.captive))
    );

    // 2. Chase & Speed (same physics as real game)
    const maxTravel = this.alienCombat.captive || this.boss.captive ? 0 :
      this.upgrades.parrying && !this.upgrades.canPhaseScrap && !this.roadTools.aboveTraffic
        ? this.spawnerSystem.travelBeforeScrap(Math.round(this.playerState.playerX / GAME_CONSTANTS.LANE_WIDTH))
        : Infinity;
    const toolSpeed = Math.min(CARD_CONFIG.streetSpeedCap,
      this.upgrades.streetSpeed * this.upgrades.roadToolSpeed * this.roadTools.speed);
    const impactSpeed = this.playerState.invulnerableTimer > ECONOMY.health.impactGrace &&
      this.upgrades.impactGrace > ECONOMY.health.impactGrace ? ECONOMY.health.graceMovement : 1;
    const worldDelta = this.chaseSystem.update(
      deltaSeconds * this.upgrades.timeScale,
      this.pistol.speedMultiplier * toolSpeed * this.playerState.movementMultiplier *
      this.alienCombat.movementMultiplier * impactSpeed,
      deltaSeconds,
      this.upgrades.protectedFromFissures,
      maxTravel,
      this.upgrades.fissureDrag
    );

    // 3. Spawner (manualMode=true: only updates spawned objects, never auto-spawns)
    this.spawnerSystem.update(worldDelta, this.chaseSystem.playerSpeed, 999);
    const travel = worldDelta * this.chaseSystem.playerSpeed;
    this.grenade.update(deltaSeconds, travel);
    this.roadTools.update(deltaSeconds, travel);
    this.alienCombat.update(deltaSeconds, worldDelta, travel, this.spawnerSystem.getActiveObjects());

    // 4. Render road, parallax, background, tools, objects & collisions
    const { playerX, cameraY } = this.playerState;
    this.bgFar.x = VIEW.cx - (playerX / GAME_CONSTANTS.LANE_WIDTH) * 18 * VIEW.zoom;
    this.roadRenderer.render(playerX, cameraY, this.chaseSystem.playerSpeed, worldDelta);
    this.roadTools.render();
    this.backgroundEffects.update(worldDelta, this.chaseSystem, this.playerState);
    this.processObjectsAndCollisions(worldDelta);
    if (this.underground) return;

    if (this.boss.active) {
      this.boss.update(deltaSeconds * this.upgrades.timeScale, travel);
      this.boss.render();
      if (this.boss.cinematic) {
        this.updateStatus();
        return;
      }
    }

    // Render tool overlays & animations (Sandevistan tint, Mask, Injection, Nail, Anchor, Lung, Air Emote)
    const sande = this.upgrades.activeTool('sande');
    const mask = this.upgrades.activeTool('mask');
    this.sandeTint += ((sande ? 1 : 0) - this.sandeTint) * Math.min(1, delta / 130);
    this.sandeEffects.clear();
    if (this.sandeTint > 0.006) {
      this.sandeEffects.fillStyle(0x487b52, this.sandeTint * 0.22).fillRect(0, 0, VIEW.width, VIEW.height);
    }
    this.maskView.update(VIEW.width, VIEW.height, delta, mask);
    this.consumableView.update(VIEW.width, VIEW.height, this.upgrades, delta);

    this.pistolView.update(
      VIEW.width, VIEW.height,
      this.roadTools.airborne && !this.alienCombat.busy,
      false,
      this.sandeTint,
      this.playerState
    );
    this.updateStatus();
  }
}
