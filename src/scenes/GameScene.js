import Phaser from 'phaser';
import { GAME_CONSTANTS, ASSET_KEYS, VIEW } from '../config/GameConfig.js';
import { CARD_CONFIG, ECONOMY, MONSTER_CONFIG } from '../config/GameplayBalance.js';
import { settings } from '../config/Settings.js';
import { PerspectiveEngine } from '../systems/PerspectiveEngine.js';
import { ChaseSystem } from '../systems/ChaseSystem.js';
import { SpawnerSystem } from '../systems/SpawnerSystem.js';
import { Pistol } from '../systems/Pistol.js';
import { MASK_BREATH_SECONDS, ROAD_TOOLS, TOOL_HAND_SECONDS, RunUpgrades } from '../systems/RunUpgrades.js';
import { AMMO, SCRAP } from '../entities/StreetSupply.js';
import { AudioManager } from '../systems/AudioManager.js';
import { FISSURE } from '../entities/RoadFissure.js';
import { ROAD_HOLE } from '../entities/RoadHole.js';
import { UndergroundRun } from '../systems/UndergroundRun.js';
import { currentPhase } from '../systems/SegmentPlanner.js';
import { PlayerState } from '../entities/PlayerState.js';
import { InputManager } from '../input/InputManager.js';
import { setTouchInGame } from '../input/TouchControls.js';
import { BackgroundEffects } from '../systems/BackgroundEffects.js';
import { AlienCombat } from '../systems/AlienCombat.js';
import { Grenade } from '../systems/Grenade.js';
import { RoadTools } from '../systems/RoadTools.js';
import { ALIEN } from '../entities/RoadAlien.js';
import { bindResize } from '../ui/UiKit.js';
import { Homunculus } from '../systems/Homunculus.js';
import { BOSS_CONFIG } from '../config/BossConfig.js';
import { OBJECT_TYPES } from '../entities/WorldObject.js';
import { Achievements } from '../systems/Achievements.js';
import { Almanac } from '../systems/Almanac.js';
import { TutorialController } from '../systems/Tutorial.js';

const OBJECT_ALMANAC = {
  [OBJECT_TYPES.CAR]: 'car',
  [OBJECT_TYPES.BARRIER_JUMP]: 'barrier',
  [OBJECT_TYPES.FOOD_STAND_DUCK]: 'stand',
  [OBJECT_TYPES.SHORTCUT]: 'shortcut',
  [OBJECT_TYPES.HEAL_ITEM]: 'heal',
  [SCRAP]: 'scrap',
  [AMMO]: 'ammo',
  [ROAD_HOLE]: 'hole',
  [FISSURE]: 'fissure'
};

const DEATH_ALMANAC = {
  scrap: 'scrap', car: 'car', barrier: 'barrier', stand: 'stand',
  'underground-fall': 'hole', underground: 'lnx', tentacles: 'fissure',
  mauler: 'mauler', cocoon: 'cocoon', 'ember-hit': 'ember', 'ember-burn': 'ember',
  wing: 'wing', caught: 'lnx', 'homunculus-acid': 'homunculus', 'homunculus-slam': 'homunculus'
};

const ROAD_HALF_WIDTH = 1.75; // In lanes
const SIDEWALK_EDGE = GAME_CONSTANTS.SIDEWALK_EDGE_LANE;
const DIVIDERS = [-0.5, 0.5];

// Scratch projection results for the road (no per-frame allocations)
const P = Array.from({ length: 8 }, () => ({ x: 0, y: 0, scale: 0, visible: false }));

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create({ tutorial = false } = {}) {
    // 1. Instantiate Core Systems & Entities
    this.tutorialMode = Boolean(tutorial);
    this.playerState = new PlayerState();
    this.chaseSystem = new ChaseSystem(!this.tutorialMode);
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
      Achievements.notify('run_start', { golden: this.pistol.golden, tutorial: false });
      Almanac.discover('pistol', { tutorial: false });
    }

    // Road animation offset
    this.roadZOffset = 0;
    this.segmentLength = 60; // World Z units per dashed line segment

    // 2. Background Layers (Parallax setup)
    this.bgFar = this.add.image(0, 0, ASSET_KEYS.IMAGES.BG_FAR).setDepth(1);

    // 3. Pseudo-3D Road Graphics Canvas
    this.roadGraphics = this.add.graphics().setDepth(3);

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
    this.scene.launch('HUDScene', {
      chaseSystem: this.chaseSystem,
      getUnderground: () => this.underground,
      boss: this.boss,
      alienCombat: this.alienCombat,
      pistol: this.pistol,
      upgrades: this.upgrades,
      player: this.playerState,
      activateTool: slot => this.activateTool(slot),
      showAirEmote: () => this.roadTools.airborne && !this.alienCombat.busy,
      showPistolTip: () => !this.tutorialMode && this.spawnerSystem.barricades === 1 &&
        this.spawnerSystem.getActiveObjects().some(obj => obj.fragile && obj.intact && obj.z > GAME_CONSTANTS.COLLISION_Z_THRESHOLD)
    });

    // 6. Pause handling: resume event comes from PauseScene
    this.events.on(Phaser.Scenes.Events.RESUME, this.onResume, this);
    this.onPauseTouch = () => setTouchInGame(false);
    this.events.on(Phaser.Scenes.Events.PAUSE, this.onPauseTouch);
    this.onBlur = () => this.openPause();
    this.game.events.on(Phaser.Core.Events.BLUR, this.onBlur);

    // Handle scene shutdown / cleanup
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    setTouchInGame(true);
  }

  update(time, delta) {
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
      this.chaseSystem.elapsedTime += deltaSeconds;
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
      this.upgrades.protectedFromFissures, maxTravel);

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
      Achievements.notify('distance', { meters: this.chaseSystem.totalDistanceMeters, tutorial: false });
      if (!this.lnxDiscovered && this.chaseSystem.monsterDistance < 40) {
        this.lnxDiscovered = true;
        Almanac.discover('lnx', { tutorial: false });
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
    this.audioManager.setAmbientPaused(true);
    this.scene.pause('HUDScene');
    this.scene.pause();
    this.scene.launch('PauseScene');
  }

  openRunOverlay(showStats, opts = {}) {
    this.overlayOpen = true;
    this.audioManager.setAmbientPaused(true);
    this.scene.pause('HUDScene');
    this.scene.pause();
    this.scene.launch('RunOverlay', {
      upgrades: this.upgrades,
      showStats,
      tutorial: Boolean(opts.tutorial),
      onChosen: opts.onChosen ?? null,
      close: () => {
        this.overlayOpen = false;
        this.scene.resume('HUDScene');
        this.scene.resume();
      }
    });
  }

  activateTool(slot) {
    if (this.isGameOver || this.overlayOpen || this.boss.captive || this.boss.cinematic ||
        this.alienCombat.stunned || !this.scene.isActive()) return;
    if (this.tutorial?.paused) this.tutorial.onToolClicked(slot);
    const id = this.upgrades.tools[slot]?.id;
    const escapingWing = id === 'anchor' && Boolean(this.alienCombat.carry);
    if (this.alienCombat.busy && ROAD_TOOLS.has(id) && !escapingWing) return;
    if (this.roadTools.airborne && TOOL_HAND_SECONDS[id] && !escapingWing) return;
    const tool = this.upgrades.activate(slot, this.underground);
    if (tool) {
      this.audioManager.playToolActivation(tool);
      if (!this.tutorialMode) {
        Achievements.notify('tool_used', { id: tool, tutorial: false });
        Almanac.discover(tool, { tutorial: false });
      }
    }
    if (tool === 'anchor' && escapingWing) {
      this.alienCombat.releaseWing();
      const anchor = CARD_CONFIG.tools.anchor;
      if (this.upgrades.tools[slot].level >= anchor.counterLevel) this.chaseSystem.increaseLead(anchor.returnLead);
      this.audioManager.playAlienCue('release');
      if (!this.tutorialMode) Achievements.notify('anchor_escape', { tutorial: false });
    }
    if (tool === 'grenade') this.grenade.launch(this.upgrades.tools[slot].level);
    if (tool === 'hammer' || tool === 'jumpPad') this.roadTools.activate(tool, this.upgrades.tools[slot].level);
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
    this.audioManager.setAmbientPaused(false);
    this.inputManager.flush(); // Ignore keys pressed while the pause menu was open
    setTouchInGame(true);
  }

  renderRoadAndParallax(deltaSeconds) {
    const { LANE_WIDTH, Z_MIN, BASE_WORLD_Y, STREET_DEPTH } = GAME_CONSTANTS;
    const playerX = this.playerState.playerX;
    const cameraY = this.playerState.cameraY;
    const zoom = VIEW.zoom;

    // Lateral Parallax on background layers
    const normPlayerX = playerX / LANE_WIDTH;
    this.bgFar.x = VIEW.cx - normPlayerX * 18 * zoom;

    // Advance road segment dash offset towards camera
    this.roadZOffset = (this.roadZOffset - this.chaseSystem.playerSpeed * deltaSeconds) % this.segmentLength;
    if (this.roadZOffset < 0) this.roadZOffset += this.segmentLength;

    const g = this.roadGraphics;
    g.clear();

    // Both road edges and lane markings share the same depth.
    const project = PerspectiveEngine.project;
    const leftNear = project(-ROAD_HALF_WIDTH, BASE_WORLD_Y, Z_MIN, playerX, cameraY, P[0]);
    const rightNear = project(ROAD_HALF_WIDTH, BASE_WORLD_Y, Z_MIN, playerX, cameraY, P[1]);
    const leftFar = project(-ROAD_HALF_WIDTH, BASE_WORLD_Y, STREET_DEPTH, playerX, cameraY, P[2]);
    const rightFar = project(ROAD_HALF_WIDTH, BASE_WORLD_Y, STREET_DEPTH, playerX, cameraY, P[3]);
    const curbLeftFar = project(-SIDEWALK_EDGE, BASE_WORLD_Y, STREET_DEPTH, playerX, cameraY, P[4]);
    const curbLeftNear = project(-SIDEWALK_EDGE, BASE_WORLD_Y, Z_MIN, playerX, cameraY, P[5]);
    const curbRightFar = project(SIDEWALK_EDGE, BASE_WORLD_Y, STREET_DEPTH, playerX, cameraY, P[6]);
    const curbRightNear = project(SIDEWALK_EDGE, BASE_WORLD_Y, Z_MIN, playerX, cameraY, P[7]);

    // Main asphalt surface
    g.fillStyle(0x141512, 1);
    g.beginPath();
    g.moveTo(leftFar.x, leftFar.y);
    g.lineTo(rightFar.x, rightFar.y);
    g.lineTo(rightNear.x, rightNear.y);
    g.lineTo(leftNear.x, leftNear.y);
    g.closePath();
    g.fillPath();

    // Road outer curbs / sidewalks
    g.fillStyle(0x333029, 1);
    g.beginPath();
    g.moveTo(curbLeftFar.x, curbLeftFar.y);
    g.lineTo(leftFar.x, leftFar.y);
    g.lineTo(leftNear.x, leftNear.y);
    g.lineTo(curbLeftNear.x, curbLeftNear.y);
    g.closePath();
    g.moveTo(rightFar.x, rightFar.y);
    g.lineTo(curbRightFar.x, curbRightFar.y);
    g.lineTo(curbRightNear.x, curbRightNear.y);
    g.lineTo(rightNear.x, rightNear.y);
    g.closePath();
    g.fillPath();

    // Road border solid lines
    g.lineStyle(4, 0x8e8677, 0.9);
    g.lineBetween(leftFar.x, leftFar.y, leftNear.x, leftNear.y);
    g.lineBetween(rightFar.x, rightFar.y, rightNear.x, rightNear.y);

    // Fade the dashes as they shrink into the distance, keeping the same spacing.
    const p1 = P[0];
    const p2 = P[1];
    let currentWidth = -1;
    let currentAlpha = -1;
    for (let z = STREET_DEPTH + this.roadZOffset; z > Z_MIN; z -= this.segmentLength) {
      const segZ = Math.min(STREET_DEPTH, z);
      const nextZ = Math.max(Z_MIN, z - this.segmentLength * 0.45);
      if (nextZ >= segZ) continue;
      const visibility = 1 - (segZ - Z_MIN) / (STREET_DEPTH - Z_MIN);
      const alpha = Math.round(0.85 * Math.min(1, visibility * 1.45) * 32) / 32;
      if (alpha === 0) continue;

      for (const laneDiv of DIVIDERS) {
        project(laneDiv, BASE_WORLD_Y, segZ, playerX, cameraY, p1);
        project(laneDiv, BASE_WORLD_Y, nextZ, playerX, cameraY, p2);

        const strokeW = Math.max(1, Math.round(6 * p2.scale * 2) / 2);
        if (strokeW !== currentWidth || alpha !== currentAlpha) {
          g.lineStyle(strokeW, 0x8e8677, alpha);
          currentWidth = strokeW;
          currentAlpha = alpha;
        }
        g.lineBetween(p1.x, p1.y, p2.x, p2.y);
      }
    }
  }

  processObjectsAndCollisions(deltaSeconds) {
    const activeObjects = this.spawnerSystem.getActiveObjects();
    const playerX = this.playerState.playerX;
    const cameraY = this.playerState.cameraY;
    const lateral = playerX / GAME_CONSTANTS.LANE_WIDTH;
    const lane = Math.round(lateral);

    let touchingFissure = false;
    for (const obj of activeObjects) {
      if (!this.tutorialMode) {
        if (obj.z > 1050) this.seenObjects.delete(obj);
        else if (obj.z <= 840 && !this.seenObjects.has(obj) && !obj.homunculus) {
          this.seenObjects.add(obj);
          const almanacId = obj.type === ALIEN ? obj.id : OBJECT_ALMANAC[obj.type];
          if (almanacId) Almanac.discover(almanacId, { tutorial: false });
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
            this.tutorial.onFail();
            return;
          }
          if (this.upgrades.canPhaseScrap) {
            obj.scrapRow.bypassed = true;
            Achievements.notify('scrap_phased', { tutorial: false });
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
      const wasPassedOver = obj.passedOver;
      const hitResult = obj.checkCollision(this.playerState, this.roadTools.aboveTraffic,
        this.roadTools.airborne, this.upgrades.pickupTolerance);
      if (!this.tutorialMode && !wasPassedOver && obj.passedOver && obj.type === OBJECT_TYPES.CAR) {
        Achievements.notify('jump_over_car', { tutorial: false });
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

  pistolTarget() {
    if (this.alienCombat.captive) return this.alienCombat.captive;
    const lane = Math.round(this.playerState.playerX / GAME_CONSTANTS.LANE_WIDTH);
    let target = null;
    for (const object of this.spawnerSystem.getActiveObjects()) {
      if (object.laneIndex !== lane || object.z < GAME_CONSTANTS.DESPAWN_Z) continue;
      const shootable = object.type === ALIEN ? object.targetable :
        object.type === SCRAP && object.intact && !object.scrapRow.bypassed && object.z <= GAME_CONSTANTS.SCRAP_SPAWN_Z;
      if (shootable && (!target || object.z < target.z)) target = object;
    }
    return target;
  }

  firePistol() {
    if (!this.tutorialMode) Achievements.notify('shot_fired', { tutorial: false });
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
    if (damage > 0) {
      if (target.type === ALIEN) {
        this.alienCombat.hitAlien(target, damage);
        return;
      }
      const broken = target.shoot(damage);
      this.audioManager.playPistolCue(broken ? 'collapse' : target.fragile ? 'hit' : 'metal');
    }
  }

  flash(duration, r, g, b) {
    if (settings.get('flashes')) this.cameras.main.flash(duration, r, g, b);
  }

  handleCollision(hitResult, edge = false) {
    switch (hitResult.action) {
      case 'damage': {
        if (this.tutorialMode) {
          this.tutorial.onFail();
          return;
        }
        if (!this.playerState.isInvulnerable() && !this.upgrades.parrying) {
          this.lastDamageCause = OBJECT_ALMANAC[hitResult.type] || null;
          this.playerState.setInvulnerable(this.upgrades.impactGrace);
          this.chaseSystem.takeDamage(hitResult.damage ?? GAME_CONSTANTS.OBSTACLE_DAMAGE);
          Achievements.notify('damage_taken', { health: this.chaseSystem.health, tutorial: false });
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
        if (this.tutorialMode) this.tutorial.onPickup('heal');
        else Achievements.notify('drink_collected', { tutorial: false });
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
    const lane = this.underground.surfaceLane;
    this.underground.destroy();
    this.underground = null;
    this.spawnerSystem.resumeFromTunnel();
    this.chaseSystem.increaseLead(Math.max(0, MONSTER_CONFIG.surfaceLeadFloor - this.chaseSystem.monsterDistance));
    this.chaseSystem.shortcutTimer = 0;
    this.playerState.reset();
    this.playerState.setLane(lane);
    this.playerState.playerX = this.playerState.targetPlayerX;
    this.playerState.setInvulnerable(0.65);
    this.inputManager.flush();
    this.audioManager.stopMusic();
    this.audioManager.startAmbient();
    this.cameras.main.fadeIn(360, 10, 8, 7);
    if (!this.tutorialMode) Achievements.notify('underground_escaped', { tutorial: false });
  }

  triggerGameOver(reason = this.boss?.active && this.boss.state !== 'return' ? 'homunculus' : undefined, detailedCause = null) {
    if (this.tutorialMode) return;
    this.isGameOver = true;
    this.scene.stop('HUDScene');
    this.audioManager.stopAmbient();

    const finalReason = reason ?? (this.chaseSystem.tentacleCaught || this.chaseSystem.fissureTime > 0 ? 'tentacles' : 'caught');
    let deathCause = detailedCause;
    if (!deathCause) {
      if (finalReason === 'homunculus') deathCause = 'homunculus-slam';
      else if (finalReason === 'caught' && this.chaseSystem.health <= 0 && this.lastDamageCause) deathCause = this.lastDamageCause;
      else if (finalReason === 'ember') deathCause = 'ember-hit';
      else deathCause = finalReason;
    }
    Achievements.notify('death', { cause: deathCause, time: this.chaseSystem.elapsedTime, tutorial: false });
    const almanacDeath = DEATH_ALMANAC[deathCause];
    if (almanacDeath) Almanac.recordDeath(almanacDeath, { tutorial: false });

    this.scene.start('GameOverScene', {
      distance: this.chaseSystem.totalDistanceMeters,
      time: this.chaseSystem.elapsedTime,
      reason: finalReason,
      lane: Math.round(this.playerState.playerX / GAME_CONSTANTS.LANE_WIDTH),
      health: this.chaseSystem.health,
      weapon: this.pistol.id,
      golden: this.pistol.golden,
      cycle: Math.max(1, this.boss?.cycleNumber || 1),
      bossesDefeated: this.boss?.defeatedCount || 0
    });
  }

  showCycleAlert(cycleNumber) {
    this.audioManager?.playBossCue('roar');
    this.scene.get('HUDScene')?.showCycleAlert?.(cycleNumber);
  }

  cleanup() {
    this.tutorial?.destroy();
    this.tutorial = null;
    this.underground?.destroy();
    this.underground = null;
    this.game.events.off(Phaser.Core.Events.BLUR, this.onBlur);
    this.events.off(Phaser.Scenes.Events.RESUME, this.onResume, this);
    this.events.off(Phaser.Scenes.Events.PAUSE, this.onPauseTouch);
    setTouchInGame(false);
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
