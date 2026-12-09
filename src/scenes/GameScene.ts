import { EventBus } from '@core/EventBus';
import { PlayerProfile } from '@systems/progression/PlayerProfile';
import { SCENES } from '@core/SceneKeys';
import Phaser from 'phaser';
import { GAME_CONSTANTS, ASSET_KEYS, VIEW } from '../config/GameConfig';
import { CARD_CONFIG, ECONOMY, MONSTER_CONFIG } from '../config/GameplayBalance';
import { settings } from '../config/Settings';
import { RoadRenderer } from '@systems/world/RoadRenderer';
import { OBJECT_ALMANAC, DEATH_ALMANAC } from '@config/AlmanacMappings';
import { ChaseSystem } from '@systems/world/ChaseSystem';
import { SpawnerSystem } from '@systems/world/SpawnerSystem';
import { Pistol } from '@systems/combat/Pistol';
import { MASK_BREATH_SECONDS, ROAD_TOOLS, TOOL_HAND_SECONDS, RunUpgrades, type ToolId } from '@systems/progression/RunUpgrades';
import { AMMO, SCRAP, type StreetSupply } from '../entities/StreetSupply';
import { AudioManager } from '@systems/audio/AudioManager';
import { FISSURE } from '../entities/RoadFissure';
import { ROAD_HOLE } from '../entities/RoadHole';
import { UndergroundRun } from '@systems/world/UndergroundRun';
import { currentPhase } from '@systems/world/SegmentPlanner';
import { PlayerState } from '../entities/PlayerState';
import { InputManager } from '../input/InputManager';
import { BackgroundEffects } from '@systems/world/BackgroundEffects';
import { AlienCombat } from '@systems/combat/AlienCombat';
import { Grenade } from '@systems/combat/Grenade';
import { RoadTools } from '@systems/combat/RoadTools';
import { ALIEN, type RoadAlien } from '../entities/RoadAlien';
import { bindResize } from '@ui/common/UiKit';
import { Homunculus } from '@systems/combat/Homunculus';
import { BOSS_CONFIG } from '../config/BossConfig';
import { OBJECT_TYPES, type RoadEntity, type WorldObject } from '../entities/WorldObject';
import { bindAchievementEvents } from '@systems/progression/Achievements';
import { bindAlmanacEvents } from '@systems/progression/Almanac';
import { TutorialController } from '@systems/tutorial/Tutorial';

import type { RunOverlayData } from './RunOverlay';
import type { GameOverData } from './GameOverScene';

type Collision = Extract<ReturnType<WorldObject['checkCollision']>, { collided: true }>;
const toolHandSeconds: Partial<Record<ToolId, number>> = TOOL_HAND_SECONDS;

export class GameScene extends Phaser.Scene {
  declare tutorialMode: boolean;
  declare nightmareMode: boolean;
  declare playerState: PlayerState;
  declare chaseSystem: ChaseSystem;
  declare pistol: Pistol;
  declare upgrades: RunUpgrades;
  declare spawnerSystem: SpawnerSystem;
  declare inputManager: InputManager;
  declare audioManager: AudioManager;
  declare alienCombat: AlienCombat;
  declare grenade: Grenade;
  declare roadTools: RoadTools;
  declare underground: UndergroundRun | null;
  declare tutorial: TutorialController | null;
  declare lastDamageCause: string | null;
  declare seenObjects: Set<RoadEntity>;
  declare bgFar: Phaser.GameObjects.Image;
  declare roadRenderer: RoadRenderer;
  declare backgroundEffects: BackgroundEffects;
  declare boss: Homunculus;
  declare onBlur: () => void;
  declare maskBreathCycle: number;
  declare isGameOver: boolean;
  declare overlayOpen: boolean;
  declare lnxDiscovered: boolean;

  constructor() {
    super(SCENES.GAME);
  }

  create({ tutorial = false, nightmare = false }: { tutorial?: boolean; nightmare?: boolean } = {}) {
    bindAchievementEvents(this);
    bindAlmanacEvents(this);
    // 1. Instantiate Core Systems & Entities
    this.tutorialMode = Boolean(tutorial);
    this.nightmareMode = Boolean(nightmare) && !this.tutorialMode;
    this.playerState = new PlayerState();
    this.chaseSystem = new ChaseSystem(!this.tutorialMode, this.nightmareMode);
    this.pistol = new Pistol();
    this.upgrades = new RunUpgrades(this.pistol, this.chaseSystem);
    this.maskBreathCycle = -1;
    this.spawnerSystem = new SpawnerSystem(this, this.chaseSystem, this.pistol, this.upgrades);
    this.inputManager = new InputManager(this);
    this.audioManager = new AudioManager(this);
    this.alienCombat = new AlienCombat(this);
    this.grenade = new Grenade(this);
    this.roadTools = new RoadTools(this);
    this.isGameOver = false;
    this.overlayOpen = false;
    this.underground = null;
    this.tutorial = null;
    this.lastDamageCause = null;
    this.seenObjects = new Set();
    this.lnxDiscovered = false;
    if (!this.tutorialMode) {
      EventBus.emit('achievement:notify', 'run_start', { golden: this.pistol.golden, nightmare: this.nightmareMode, tutorial: false });
      EventBus.emit('almanac:discover', 'pistol', { tutorial: false });
    }

    // Road animation offset

    // 2. Background Layers (Parallax setup)
    this.bgFar = this.add.image(0, 0, ASSET_KEYS.IMAGES.BG_FAR).setDepth(1);

    // 3. Pseudo-3D Road Graphics Canvas
    this.roadRenderer = new RoadRenderer(this.add.graphics().setDepth(3));

    // UFOs, side buildings, ashes and speed lines
    this.backgroundEffects = new BackgroundEffects(this);
    this.boss = new Homunculus(this);

    // Fill the window: backgrounds are scaled to cover it, with margin for parallax
    bindResize(this, (w, h) => {
      const cover = Math.max(w / GAME_CONSTANTS.WIDTH, h / GAME_CONSTANTS.HEIGHT) * 1.08;
      this.bgFar.setScale(cover).setY(h / 2);
    });

    // 4. Start Ambient Audio
    this.audioManager.startAmbient(!this.tutorialMode);
    if (this.tutorialMode) {
      this.spawnerSystem.manualMode = true;
      this.tutorial = new TutorialController(this);
    }

    // 5. Launch HUD overlay scene in parallel
    EventBus.on(this, 'hud:requestState', receive => receive({
      chaseSystem: this.chaseSystem,
      getUnderground: () => this.underground,
      boss: this.boss,
      alienCombat: this.alienCombat,
      pistol: this.pistol,
      upgrades: this.upgrades,
      player: this.playerState,
      nightmare: this.nightmareMode,
      getCurrentTrack: () => this.audioManager.getCurrentTrack(),
      showAirEmote: () => this.roadTools.airborne && !this.alienCombat.busy,
      showPistolTip: () => !this.tutorialMode && this.spawnerSystem.barricades === 1 &&
        this.spawnerSystem.getActiveObjects().some(obj => obj.type === SCRAP && obj.fragile && obj.intact && obj.z > GAME_CONSTANTS.COLLISION_Z_THRESHOLD)
    }));
    EventBus.on(this, 'hud:activateTool', slot => this.activateTool(slot));
    this.scene.launch(SCENES.HUD);

    // 6. Pause handling: resume event comes from PauseScene
    this.events.on(Phaser.Scenes.Events.RESUME, this.onResume, this);
    this.onBlur = () => this.openPause();
    this.game.events.on(Phaser.Core.Events.BLUR, this.onBlur);

    // Handle scene shutdown / cleanup
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.setCursorVisible(false);
  }

  setCursorVisible(visible: boolean) {
    document.body.classList.toggle('cursor-hidden', !visible);
    const cursor = visible ? 'default' : 'none';
    this.input?.setDefaultCursor(cursor);
    if (this.game?.canvas) this.game.canvas.style.cursor = cursor;
  }

  update(_time: number, delta: number) {
    if (this.isGameOver) return;
    const deltaSeconds = Math.min(delta / 1000, 0.1); // Clamp spike deltas

    // 1. Process Unified Player Actions
    if (this.tutorial) {
      this.tutorial.update(deltaSeconds);
      if (this.tutorial.isWorldFrozen) return;
    }
    let actions = this.inputManager.getActions();
    if (this.tutorial) actions = this.tutorial.consumePendingAction(actions);

    if (actions.pause && !this.tutorialMode) {
      this.openPause();
      return;
    }
    if (!this.tutorialMode && !this.boss.active && !this.underground && !this.alienCombat.busy &&
        !this.chaseSystem.isCaught() && this.chaseSystem.totalDistanceMeters >= this.boss.nextSpawnMeters) {
      this.boss.start();
    }
    if (this.boss.cinematic) {
      this.renderRoadAndParallax(0);
      this.backgroundEffects.update(0, this.chaseSystem, this.playerState);
      this.boss.update(deltaSeconds);
      this.boss.render();
      return;
    }
    if (!this.tutorialMode && !this.boss.active && !this.underground && !this.alienCombat.busy && this.chaseSystem.elapsedTime >= this.upgrades.nextOffer &&
        this.spawnerSystem.offerSafe(this.chaseSystem.playerSpeed, this.upgrades.timeScale) &&
        this.upgrades.startOffer(this.chaseSystem.elapsedTime)) {
      this.openRunOverlay(false);
      return;
    }
    if (actions.stats && !this.tutorialMode) {
      this.openRunOverlay(true);
      return;
    }
    if (this.upgrades.update(deltaSeconds)) this.audioManager.playNailRecovery();
    actions.tools.forEach((pressed, slot) => { if (pressed) this.activateTool(slot); });
    this.updateMaskAudio();

    if (this.underground) {
      this.chaseSystem.advanceUndergroundPursuit(deltaSeconds);
      const outcome = this.underground.update(deltaSeconds, actions, this.upgrades.tunnelSpeed, this.upgrades.parrying);
      if (outcome === 'surface') this.returnToStreet();
      if (outcome === 'caught') {
        const cause = this.underground.fatalFall ? 'underground-fall' : 'underground';
        this.triggerGameOver('underground', cause);
      }
      return;
    }

    // 2. Update Player Entity & Movement
    const movement = this.boss.captive ? {} : this.alienCombat.playerActions(actions);
    this.playerState.update(deltaSeconds, this.chaseSystem.playerSpeed, movement);
    this.roadTools.checkLanding();
    if (this.isGameOver) return;
    this.pistol.update(deltaSeconds, actions, () => this.firePistol(), cue => this.audioManager.playPistolCue(cue, this.pistol.id),
      !this.boss.captive && (this.upgrades.handsBusy || this.alienCombat.stunned ||
        (this.roadTools.airborne && !this.alienCombat.captive)));

    // 3. Update Chase & Hazard Mechanics
    const maxTravel = this.alienCombat.captive || this.boss.captive ? 0 : this.upgrades.parrying && !this.upgrades.canPhaseScrap && !this.roadTools.aboveTraffic
      ? this.spawnerSystem.travelBeforeScrap(Math.round(this.playerState.playerX / GAME_CONSTANTS.LANE_WIDTH))
      : Infinity;
    const toolSpeed = Math.min(CARD_CONFIG.streetSpeedCap,
      this.upgrades.streetSpeed * this.upgrades.roadToolSpeed * this.roadTools.speed);
    const impactSpeed = this.playerState.invulnerableTimer > ECONOMY.health.impactGrace &&
      this.upgrades.impactGrace > ECONOMY.health.impactGrace ? ECONOMY.health.graceMovement : 1;
    const worldDelta = this.chaseSystem.update(deltaSeconds * this.upgrades.timeScale,
      this.pistol.speedMultiplier * toolSpeed * this.playerState.movementMultiplier *
      this.alienCombat.movementMultiplier * impactSpeed, deltaSeconds,
      this.upgrades.protectedFromFissures, maxTravel, this.upgrades.fissureDrag);

    // 4. Update Spawner & Move World Objects
    this.spawnerSystem.update(worldDelta, this.chaseSystem.playerSpeed,
      this.upgrades.nextOffer - this.chaseSystem.elapsedTime);
    const travel = worldDelta * this.chaseSystem.playerSpeed;
    this.grenade.update(deltaSeconds, travel);
    this.roadTools.update(deltaSeconds, travel);
    this.alienCombat.update(deltaSeconds, worldDelta, travel, this.spawnerSystem.getActiveObjects());
    if (this.isGameOver) return;

    // 5. Render Pseudo-3D Road & Parallax
    this.renderRoadAndParallax(worldDelta);
    this.roadTools.render();

    this.backgroundEffects.update(worldDelta, this.chaseSystem, this.playerState);

    // 6. Render & Check Collisions for all Active World Objects
    this.processObjectsAndCollisions(worldDelta);
    if (this.underground || this.isGameOver) return;

    if (this.boss.active) {
      this.boss.update(deltaSeconds * this.upgrades.timeScale, travel);
      this.boss.render();
      if (this.isGameOver || this.boss.cinematic) return;
    }

    // 7. Reactive Audio Feedback
    this.audioManager.update(
      deltaSeconds,
      this.alienCombat.captive || this.boss.captive ? 0 : this.chaseSystem.playerSpeed,
      this.chaseSystem.monsterDistance,
      this.chaseSystem.fissureTime
    );

    // 8. Progress & Game Over Trigger
    if (!this.tutorialMode) {
      EventBus.emit('achievement:notify', 'distance', { meters: this.chaseSystem.totalDistanceMeters, tutorial: false });
      if (!this.lnxDiscovered && this.chaseSystem.monsterDistance < 40) {
        this.lnxDiscovered = true;
        EventBus.emit('almanac:discover', 'lnx', { tutorial: false });
      }
    }
    if (!this.tutorialMode && this.chaseSystem.isCaught()) {
      if (this.upgrades.parrying && this.chaseSystem.health > 0) {
        if (this.chaseSystem.monsterDistance <= 0) this.chaseSystem.increaseLead(MONSTER_CONFIG.parryLeadFloor);
      } else {
        this.triggerGameOver();
      }
    }
  }

  openPause() {
    if (this.tutorialMode || this.isGameOver || this.overlayOpen || !this.scene.isActive()) return;
    this.setCursorVisible(true);
    this.audioManager.setAmbientPaused(true);
    this.scene.pause(SCENES.HUD);
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE);
  }

  openRunOverlay(showStats: boolean, opts: Pick<RunOverlayData, 'tutorial' | 'onChosen'> = {}) {
    this.overlayOpen = true;
    this.setCursorVisible(true);
    this.audioManager.setAmbientPaused(true);
    this.scene.pause(SCENES.HUD);
    this.scene.pause();
    this.scene.launch(SCENES.RUN_OVERLAY, {
      upgrades: this.upgrades,
      showStats,
      tutorial: Boolean(opts.tutorial),
      onChosen: opts.onChosen ?? null,
      close: () => {
        this.overlayOpen = false;
        this.scene.resume(SCENES.HUD);
        this.scene.resume();
      }
    } satisfies RunOverlayData);
  }

  activateTool(slot: number) {
    if (this.isGameOver || this.overlayOpen || this.boss.captive || this.boss.cinematic ||
        this.alienCombat.stunned || !this.scene.isActive()) return;
    if (this.tutorial?.paused) this.tutorial.onToolClicked(slot);
    const id = this.upgrades.tools[slot]?.id;
    const escapingWing = id === 'anchor' && Boolean(this.alienCombat.carry);
    if (this.alienCombat.busy && id && ROAD_TOOLS.has(id) && !escapingWing) return;
    if (this.roadTools.airborne && id && toolHandSeconds[id] && !escapingWing) return;
    const tool = this.upgrades.activate(slot, this.underground);
    if (tool) {
      this.audioManager.playToolActivation(tool);
      if (!this.tutorialMode) {
        EventBus.emit('achievement:notify', 'tool_used', { id: tool, tutorial: false });
        EventBus.emit('almanac:discover', tool, { tutorial: false });
      }
    }
    if (tool === 'anchor' && escapingWing) {
      this.alienCombat.releaseWing();
      const anchor = CARD_CONFIG.tools.anchor;
      if (this.upgrades.tools[slot]!.level >= anchor.counterLevel) this.chaseSystem.increaseLead(anchor.returnLead);
      this.audioManager.playAlienCue('release');
      if (!this.tutorialMode) EventBus.emit('achievement:notify', 'anchor_escape', { tutorial: false });
    }
    if (tool === 'grenade') this.grenade.launch(this.upgrades.tools[slot]!.level);
    if (tool === 'hammer' || tool === 'jumpPad') this.roadTools.activate(tool, this.upgrades.tools[slot]!.level);
    if (tool === 'mask' && this.underground) {
      this.underground.hitLimit = Math.max(this.underground.hitLimit, this.upgrades.tunnelHitLimit);
    }
  }

  updateMaskAudio() {
    const mask = this.upgrades.activeTool('mask');
    if (!mask) {
      if (this.maskBreathCycle !== -1) this.audioManager.stopMaskedBreath();
      this.maskBreathCycle = -1;
      return;
    }
    const age = mask.activation - mask.active - TOOL_HAND_SECONDS.mask;
    if (age < 0) return;
    const cycle = Math.floor(age / MASK_BREATH_SECONDS);
    if (cycle === this.maskBreathCycle) return;
    this.maskBreathCycle = cycle;
    this.audioManager.playMaskedBreath();
  }

  onResume() {
    this.setCursorVisible(false);
    this.audioManager.setAmbientPaused(false);
    this.inputManager.flush(); // Ignore keys pressed while the pause menu was open
  }

  renderRoadAndParallax(deltaSeconds: number) {
    const { LANE_WIDTH } = GAME_CONSTANTS;
    const { playerX, cameraY } = this.playerState;
    const normPlayerX = playerX / LANE_WIDTH;
    this.bgFar.x = VIEW.cx - normPlayerX * 18 * VIEW.zoom;
    this.roadRenderer.render(playerX, cameraY, this.chaseSystem.playerSpeed, deltaSeconds);
  }

  processObjectsAndCollisions(deltaSeconds: number) {
    const activeObjects = this.spawnerSystem.getActiveObjects();
    const playerX = this.playerState.playerX;
    const cameraY = this.playerState.cameraY;
    const lateral = playerX / GAME_CONSTANTS.LANE_WIDTH;
    const lane = Math.round(lateral);

    let touchingFissure = false;
    for (const obj of activeObjects) {
      if (!this.tutorialMode) {
        if (obj.z > 1050) this.seenObjects.delete(obj);
        else if (obj.z <= 840 && !this.seenObjects.has(obj) && !('homunculus' in obj && obj.homunculus)) {
          this.seenObjects.add(obj);
          const almanacId = obj.type === ALIEN ? obj.id : OBJECT_ALMANAC[obj.type];
          if (almanacId) EventBus.emit('almanac:discover', almanacId, { tutorial: false });
        }
      }
      if (obj.type === ALIEN) {
        obj.render(this.playerState, this.alienCombat.captive === obj);
        continue;
      }
      // Render projected sprite
      obj.render(playerX, cameraY);

      if (obj.type === SCRAP) {
        if (obj.consumeArrivalSound()) this.audioManager.playPistolCue('arrival');
        if (obj.intact && !obj.scrapRow.bypassed && obj.reaches(lane) && !this.roadTools.aboveTraffic) {
          if (this.tutorialMode) {
            this.tutorial!.onFail();
            return;
          }
          if (this.upgrades.canPhaseScrap) {
            obj.scrapRow.bypassed = true;
            EventBus.emit('achievement:notify', 'scrap_phased', { tutorial: false });
          } else if (!this.upgrades.parrying) {
            this.triggerGameOver('scrap');
            return;
          }
        }
        continue;
      }
      if (obj.type === AMMO) {
        const edge = !obj.recovery && Math.abs(lateral - obj.laneIndex) > CARD_CONFIG.ammoPickupTolerance;
        const rounds = edge ? Math.floor(ECONOMY.ammo.box * CARD_CONFIG.edgePickupMultiplier) : ECONOMY.ammo.box;
        if (obj.reaches(lateral, this.upgrades.pickupReach(CARD_CONFIG.ammoPickupTolerance)) && (this.pistol.collect(rounds) || this.tutorialMode)) {
          obj.collected = true;
          obj.deactivate();
          this.audioManager.playPistolCue('pickup');
          this.tutorial?.onPickup('ammo');
        }
        continue;
      }

      if (obj.type === ROAD_HOLE) {
        if (obj.consumeOpenSound()) {
          this.audioManager.playHoleOpening((obj.laneIndex - playerX / GAME_CONSTANTS.LANE_WIDTH) * 0.55);
        }
        if (obj.catches(this.playerState)) {
          this.enterUnderground();
          return;
        }
        continue;
      }

      if (obj.type === FISSURE) {
        if (obj.consumeCrackSound()) {
          this.audioManager.playRoadCrack((obj.laneIndex - playerX / GAME_CONSTANTS.LANE_WIDTH) * 0.55);
        }
        touchingFissure ||= !this.roadTools.aboveTraffic && obj.touches(playerX);
        continue;
      }

      // Check collision
      if (!('checkCollision' in obj)) continue;
      const wasPassedOver = obj.passedOver;
      const hitResult = obj.checkCollision(this.playerState, this.roadTools.aboveTraffic,
        this.roadTools.airborne, this.upgrades.pickupTolerance);
      if (!this.tutorialMode && !wasPassedOver && obj.passedOver && obj.type === OBJECT_TYPES.CAR) {
        EventBus.emit('achievement:notify', 'jump_over_car', { tutorial: false });
      }
      if (hitResult.collided) {
        if (this.alienCombat.carry && hitResult.action === 'damage') {
          if (this.alienCombat.damageDuringCarry(hitResult.damage ?? ECONOMY.health.obstacle) && !this.isGameOver) {
            this.audioManager.playAlienCue('slam');
          }
          if (this.isGameOver) return;
        } else {
          const edge = Math.abs(lateral - obj.laneIndex) >= CARD_CONFIG.pickupTolerance;
          this.handleCollision(hitResult, edge);
        }
      }
    }
    this.chaseSystem.updateFissure(touchingFissure, deltaSeconds, this.upgrades.parrying, this.upgrades.protectedFromFissures);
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
    if (!this.tutorialMode) {
      EventBus.emit('achievement:notify', 'shot_fired', { tutorial: false });
      PlayerProfile.recordShot();
    }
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
        if (this.tutorialMode) {
          this.tutorial!.onFail();
          return;
        }
        if (!this.playerState.isInvulnerable() && !this.upgrades.parrying) {
          this.lastDamageCause = OBJECT_ALMANAC[hitResult.type] || null;
          this.playerState.setInvulnerable(this.upgrades.impactGrace);
          this.chaseSystem.takeDamage(hitResult.damage ?? GAME_CONSTANTS.OBSTACLE_DAMAGE);
          EventBus.emit('achievement:notify', 'damage_taken', { health: this.chaseSystem.health, tutorial: false });
          this.audioManager.playHit();
          if (settings.get('screenShake')) this.cameras.main.shake(320, 0.022);
          this.flash(140, 102, 49, 44);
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
        if (this.tutorialMode) this.tutorial!.onPickup('heal');
        else EventBus.emit('achievement:notify', 'drink_collected', { tutorial: false });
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
    this.audioManager.stopAmbient();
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
    this.audioManager.startAmbient();
    this.cameras.main.fadeIn(360, 10, 8, 7);
    if (!this.tutorialMode) {
      EventBus.emit('achievement:notify', 'underground_escaped', { tutorial: false });
      PlayerProfile.recordTunnelEscape();
    }
  }

  triggerGameOver(reason: string | undefined = this.boss?.active && this.boss.state !== 'return' ? 'homunculus' : undefined, detailedCause: string | null = null) {
    if (this.tutorialMode) return;
    this.isGameOver = true;
    this.setCursorVisible(true);
    this.scene.stop(SCENES.HUD);
    this.audioManager.stopAmbient();

    const finalReason = reason ?? (this.chaseSystem.tentacleCaught || this.chaseSystem.fissureTime > 0 ? 'tentacles' : 'caught');
    let deathCause = detailedCause;
    if (!deathCause) {
      if (finalReason === 'homunculus') deathCause = 'homunculus-slam';
      else if (finalReason === 'caught' && this.chaseSystem.health <= 0 && this.lastDamageCause) deathCause = this.lastDamageCause;
      else if (finalReason === 'ember') deathCause = 'ember-hit';
      else deathCause = finalReason;
    }
    EventBus.emit('achievement:notify', 'death', { cause: deathCause, time: this.chaseSystem.elapsedTime, tutorial: false });
    PlayerProfile.recordRunTime(this.chaseSystem.elapsedTime);
    const almanacDeath = DEATH_ALMANAC[deathCause];
    if (almanacDeath) EventBus.emit('almanac:death', almanacDeath, { tutorial: false });

    this.scene.start(SCENES.GAME_OVER, {
      distance: this.chaseSystem.totalDistanceMeters,
      time: this.chaseSystem.elapsedTime,
      reason: finalReason,
      lane: Math.round(this.playerState.playerX / GAME_CONSTANTS.LANE_WIDTH),
      health: this.chaseSystem.health,
      weapon: this.pistol.id,
      golden: this.pistol.golden,
      cycle: Math.max(1, this.boss?.cycleNumber || 1),
      bossesDefeated: this.boss?.defeatedCount || 0,
      nightmare: this.nightmareMode
    } satisfies GameOverData);
  }

  showCycleAlert(cycleNumber: number) {
    this.audioManager?.playBossCue('roar');
    EventBus.emit('hud:cycleAlert', cycleNumber);
  }

  cleanup() {
    this.tutorial?.destroy();
    this.tutorial = null;
    this.underground?.destroy();
    this.underground = null;
    this.setCursorVisible(true);
    this.game.events.off(Phaser.Core.Events.BLUR, this.onBlur);
    this.events.off(Phaser.Scenes.Events.RESUME, this.onResume, this);
    if (this.audioManager) {
      this.audioManager.destroy();
    }
    if (this.spawnerSystem) {
      this.spawnerSystem.clearAll();
    }
    if (this.backgroundEffects) {
      this.backgroundEffects.destroy();
    }
  }
}
