export const MONSTER_CONFIG = {
  maxLead: 100,
  startLead: 82,
  baseSpeed: 420,
  maxBaseSpeed: 960,
  acceleration: 6.5,
  metersPerUnit: 0.05,
  injuredSpeedFloor: 0.55,
  nearPace: 0.82,
  farPace: 0.99,
  injuryPressure: 0.18,
  chaseTempo: 0.32,
  recoveryRate: 2.5,
  scaling: {
    secondsToCap: 360, minCleanSeconds: 28, fullCleanSeconds: 75,
    paceStep: 0.012, powerPace: 0.010, cleanPace: 0.008, hurtRelief: 0.012, paceCap: 1.015,
    injuryStep: 0.015, powerInjury: 0.010, recoveryStep: 0.06, powerRecovery: 0.05
  },
  hitPenalty: 32,
  firstHitLeadFloor: 22,
  mistakeWindow: 4.2,
  parryLeadFloor: 10,
  tunnelLeadFloor: 12,
  tunnelCloseRate: 2.5,
  pinnedCloseFactor: 0.72,
  shortcut: { multiplier: 1.30, duration: 2.5, lead: 24, cooldown: 9 },
  fissure: { drag: 0.34, protectedDrag: 0.70, protectedLeadFloor: 1, damage: 34, grabTime: 1.25 }
};

export const MOVEMENT_CONFIG = {
  crouch: { initialDrag: 0.22, maxDrag: 0.60, buildupSeconds: 2.4 },
  jump: { chainWindow: 0.85, dragPerRepeat: 0.12, maxDrag: 0.24, landingDragSeconds: 0.30 }
};

export const ALIEN_CONFIG = {
  maxTier: 6,
  firstSecond: 8,
  interval: [4.1, 6.5],
  chance: [0.50, 0.70, 0.77, 0.83, 0.88],
  tierSeconds: 58,
  phaseTierWeight: 0.55,
  healthAdaptation: 0.45,
  cueAdaptation: 0.25,
  ammoReward: [4, 4, 4, 3, 3, 3, 2],
  types: {
    mauler: { unlock: 2, cost: 3, health: 48, healthStep: 6, damage: 20, damageStep: 1.2, cue: 1010,
      slow: 0.57, duration: 1.25, punchSpeed: 660, speedStep: 27, punchInterval: 0.48, intervalStep: 0.013,
      duckClearance: 0.42, clearanceStep: 0.015, extraPunchTier: 4, contactDamage: 27,
      stunSeconds: 0.72, stunSpeed: 0.40 },
    cocoon: { unlock: 2, cost: 4, health: 55, healthStep: 6, damage: 9, damageStep: 0.75,
      cue: 560, drain: 13, drainStep: 0.72 },
    ember: { unlock: 2, cost: 3, health: 44, healthStep: 6, damage: 8, damageStep: 0.8, cue: 1080,
      projectileSpeed: 480, speedStep: 32, lockDepth: 470, lockStep: 12, turnRate: 1.6, turnStep: 0.23,
      burnTime: 2.6, burnTimeStep: 0.11, burnDps: 6.5, burnDpsStep: 0.53, contactDamage: 12 },
    wing: { unlock: 3, cost: 4, health: 58, healthStep: 7, damage: 19, damageStep: 1.1, cue: 790,
      slow: 0.73, duration: 2.25, durationStep: 0.24, turns: [3, 3, 4, 4, 5, 5, 6],
      impactPerObstacle: 12, carryImpactCap: 22, hazardsAt: [0.28, 0.55], secondHazardTier: 4, recovery: 0.72 }
  }
};

export const wingCarrySeconds = (tier: number) => ALIEN_CONFIG.types.wing.duration + tier * ALIEN_CONFIG.types.wing.durationStep;
export const wingFirstSide = (lane: number) => lane === 1 ? -1 : 1;

export type AlienId = keyof typeof ALIEN_CONFIG.types;

export function alienStats(id: AlienId, tier: number, adaptation = 0) {
  const profile = ALIEN_CONFIG.types[id];
  return {
    id, tier, health: Math.round((profile.health + tier * profile.healthStep) *
      (1 + adaptation * ALIEN_CONFIG.healthAdaptation)),
    damage: profile.damage + tier * profile.damageStep,
    cue: profile.cue * (1 + adaptation * ALIEN_CONFIG.cueAdaptation),
    reward: ALIEN_CONFIG.ammoReward[tier]
  };
}

export const ENCOUNTER_CONFIG = {
  // Shares of encounters, ordered light / combined / double.
  weights: [[1, 0, 0], [0.68, 0.32, 0], [0.45, 0.38, 0.17], [0.35, 0.42, 0.23], [0.25, 0.45, 0.30]],
  combinedDensity: [0.60, 1.10],
  lightDensity: 0.28,
  sameRowTerrain: [0, 0.30, 0.40, 0.50, 0.60],
  doubleCombinedChance: 0.55,
  retrySeconds: 1.2,
  aimSettleSeconds: 0.08,
  maxCombinedStreak: 2,
  hardCombined: 4,
  bonus: { light: 0, combined: 1, double: 2 },
  standardRecovery: 0.35,
  capturePadding: 0.55,
  pairedSpacing: [0.25, 0.70],
  crossfireSeconds: 1.5,
  exitSignalGrace: 3.1,
  scrapSeparationSeconds: 1.25,
  pairs: {
    mauler: { mauler: 1, cocoon: 2, ember: 1, wing: 2 },
    cocoon: { mauler: 2, cocoon: null, ember: 2, wing: 3 },
    ember: { mauler: 1, cocoon: 2, ember: 2, wing: 3 },
    wing: { mauler: 2, cocoon: 3, ember: 3, wing: null }
  }
};

export const POWER_CONFIG = {
  points: { passive: 1, weapon: 1, tool: 1.25, toolLevel: 0.85 },
  // [Minutes, expected upgrade power, baseline threat].
  curve: [[0, 0, 1], [1, 3.2, 1.05], [2, 6.5, 1.10], [4, 13, 1.16], [8, 26, 1.22], [16, 48, 1.25]],
  tolerance: 1.5,
  step: 0.012,
  maxAdaptive: 0.06
};

export const ECONOMY = {
  health: { max: 100, obstacle: 25, car: 30, fall: 40, drink: 25, impactGrace: 0.40,
    minDamageMultiplier: 0.30, maxBonus: 18, bonusHealingTradeoff: 0.05, graceMovement: 0.90 },
  ammo: { carry: 24, box: 6, shotDragTime: 0.28, reserveBonusCap: 12,
    drawSeconds: 0.12, shotInputSeconds: 0.025, firingMargin: 0.13, reloadAlignment: 0.51 },
  scrap: { firstHealth: 50, healthStep: 25, maxHealth: 150, firstSecond: 16, minSecondsBetween: 9,
    shotTimeDuringApproach: 0.65, minFiringGap: 0.85 },
  drinkSpacing: 5.2,
  ammoSpacing: 4.5,
  supply: {
    criticalHealth: 40, lowHealth: 75, lowAmmo: 10, respiteLead: 20,
    healthWeights: [12, 8, 3], ammoWeights: [10, 5, 3], respiteWeight: 2, respiteDangerWeight: 8,
    healthChance: { critical: 0.80, rest: 0.52, street: 0.32 },
    ammoChance: { low: 0.58, rest: 0.28, street: 0.17 },
    shortcutChance: { rest: 0.32, street: 0.21, dangerBonus: 0.24 },
    noPickupWeight: { rest: 0.30, street: 0.45 }
  }
};

export const CARD_CONFIG = {
  interval: 15,
  decisionTime: 10,
  startingRerolls: 3,
  rerollReward: { amount: 1, rarity: 'rare' as const, cap: 3, perRun: 3 },
  timeToolLockout: 3.2,
  timeLockPerCooldown: 0.30,
  rareToolLevel: 3,
  offerSize: 3,
  demolitionLockout: 4.2,
  cooldownFloor: 20,
  globalCooldownFloor: 0.90,
  streetSpeedCap: 1.36,
  pickupTolerance: 0.42,
  ammoPickupTolerance: 0.50,
  maxPickupTolerance: 0.70,
  edgePickupMultiplier: 0.65,
  rarity: { common: 8, uncommon: 4, rare: 2 },
  passives: {
    ammo: { group: 'ammo', max: 3, step: 4, rarity: 'common' as const },
    magazine: { group: 'ammo', max: 3, step: 2, rarity: 'uncommon' as const },
    cadence: { group: 'handling', max: 4, step: 0.07, rarity: 'uncommon' as const },
    damage: { group: 'offense', max: 3, step: 0.15, rarity: 'rare' as const },
    handling: { group: 'mobility', max: 3, step: 0.15, rarity: 'uncommon' as const },
    reload: { group: 'handling', max: 3, step: 0.10, rarity: 'uncommon' as const },
    stride: { group: 'mobility', max: 3, step: 0.035, rarity: 'uncommon' as const },
    armor: { group: 'protection', max: 3, step: 0.065, rarity: 'rare' as const },
    fireResistance: { group: 'protection', max: 3, step: 0.16, rarity: 'uncommon' as const },
    luck: { group: 'luck', max: 3, step: 0.18, rarity: 'uncommon' as const },
    cooldown: { group: 'cooling', max: 2, step: 0.05, rarity: 'rare' as const },
    pickup: { group: 'utility', max: 2, step: 0.15, rarity: 'common' as const, icon: 'ammo' },
    vitality: { group: 'protection', max: 2, step: 9, rarity: 'rare' as const, icon: 'heal' },
    grace: { group: 'protection', max: 2, step: 0.15, rarity: 'uncommon' as const, icon: 'armor' }
  },
  tools: {
    sande: { rarity: 'rare' as const, duration: [2.5, 3.2, 3.2], cooldown: [34, 34, 29], floor: 27, timeScale: 0.55 },
    mask: {
      rarity: 'uncommon' as const, duration: [12, 12, 16, 16], cooldown: [29, 29, 29, 32], floor: 26,
      fallMultiplier: 0.55, tunnelSpeed: [1.18, 1.28, 1.38, 1.48], extraHitLevel: 4
    },
    injection: {
      rarity: 'rare' as const, duration: [1, 1, 1, 1], cooldown: [36, 30, 30, 35], floor: 28, healthCost: [12, 12, 9, 11],
      scrapPhaseLevel: 4
    },
    nail: {
      rarity: 'uncommon' as const, duration: [2, 2.3, 2.6, 3], cooldown: [28, 23, 19, 15], floor: 13, eatTime: 0.56,
      fissureDrag: [0.78, 0.78, 0.78, 0.78]
    },
    anchor: { rarity: 'uncommon' as const, duration: [1.3, 1.3, 1.6, 1.6], cooldown: [27, 27, 23, 28], floor: 21,
      healthCost: [10, 7, 7, 8], speed: [0.56, 0.56, 0.56, 0.50], returnLead: 10, counterLevel: 4 },
    lung: { rarity: 'rare' as const, duration: [2, 2, 2.2, 2.2], cooldown: [34, 29, 29, 34], floor: 27, changeTime: 1.48,
      speed: [1.23, 1.23, 1.26, 1.20], rebreatherLevel: 4, fireBuffer: 16, bufferSeconds: 4 },
    hammer: { rarity: 'rare' as const, duration: [0.66, 0.66, 0.66, 0.66], cooldown: [39, 34, 34, 40], floor: 31,
      reach: [430, 430, 515, 515], impactTime: 0.23, followThrough: 0.65, followThroughLevel: 4, healthCost: [0, 0, 0, 8] },
    jumpPad: { rarity: 'uncommon' as const, duration: [0.44, 0.44, 0.44, 0.44], cooldown: [32, 27, 27, 33], floor: 25,
      depth: 400, velocity: [970, 970, 970, 900], speed: [1.36, 1.36, 1.36, 1.23],
      landingDamage: [18, 18, 13, 18], clearance: 260, airDodgeLevel: 4 },
    grenade: {
      rarity: 'rare' as const, duration: [0.46, 0.46, 0.46, 0.46], cooldown: [31, 26, 26, 32], floor: 24,
      damage: [95, 95, 108, 86], sideDamage: [0.42, 0.42, 0.48, 0.65], range: 1350, emptyRange: 980,
      depthRadius: [155, 155, 185, 215], blastDuration: 0.48, brakeLevel: 4, brakeSeconds: 0.8
    },
    strength: {
      rarity: 'uncommon' as const, duration: [4.5, 5.2, 6, 7], cooldown: [28, 25, 22, 19], floor: 16,
      damageBonus: [0.35, 0.45, 0.55, 0.7]
    }
  }
};

export const WEAPONS = {
  pistol: { name: 'Pistola', capacity: 6, interval: 0.40, reload: 1.18, drag: 0.14, damage: 25 },
  smg: {
    name: 'SMG Aguamarina', rarity: 'uncommon' as const, capacity: 12, interval: 0.115, reload: 1.52,
    drag: 0.12, damage: 20, farDamage: 10, fullRange: 540, range: 2450, aimRange: 1760, automatic: true,
    details: 'Automática. Pierde daño con la distancia'
  },
  shotgun: {
    name: 'Escopeta recortada', rarity: 'uncommon' as const, capacity: 2, interval: 0.50, reload: 1.74,
    drag: 0.22, damage: 72, farDamage: 23, fullRange: 800, range: 1300, aimRange: 800,
    details: 'Dos cartuchos. Máximo daño de cerca'
  }
};

export const LEVEL_CONFIG = {
  roadHole: { length: 156, rimRadius: 1.03, clearance: 56 },
  templateChance: 0.5,
  maxModeStreak: 2,
  maxTemplateStreak: 2,
  recentTemplateWeight: 0.28,
  memoryRows: 7,
  memoryTemplates: 8,
  repeatWeight: 0.62,
  overdueRows: 5,
  overdueWeight: 1.45,
  adjacentWeight: 2.8,
  crossWeight: 0.42,
  routeOpenChance: 0.58,
  routeOpenStep: 0.07,
  restTemplateWeight: 4,
  restObstacleChance: 0.38,
  randomMaxRows: 3,
  randomScrapFactor: 0.045,
  randomScrapCap: 0.65,
  shiftChance: 0.18,
  equivalentChance: 0.14,
  optionalPickupChance: 0.20,
  jumpSettleSeconds: 0.23,
  macroChance: [0, 0.50, 0.64, 0.72, 0.80],
  thirdTemplateChance: 0.35,
  templateAttempts: 5,
  maxSpacingPasses: 12,
  rowDensity: [1.0, 1.85, 2.05, 2.20, 2.40],
  streetRowTargets: [1, 3, 3, 4, 4],
  randomStreetCells: [1, 2, 3, 3, 3],
  streetMinRowGap: [0.80, 0.70, 0.63, 0.58, 0.55],
  multiHoleChance: [0, 0.22, 0.32, 0.42, 0.50],
  fullWidthHoleChance: [0, 0, 0, 0.22, 0.34],
  streetRestBudget: 5,
  streetRestRows: 2,
  hardCost: 11,
  streetHardCosts: [8, 12, 16, 21, 25],
  restRows: 1,
  surfaceRows: 6,
  restDifficultStreak: [2, 3],
  powerDensity: 0.8,
  powerBudget: 0.65,
  reactionSeconds: 0.30,
  minGapSeconds: 0.48,
  laneTolerance: 0.36,
  laneTapSeconds: 0.10,
  frameMargin: 0.10,
  surfaceGraceSeconds: 2.4,
  streetSpawnDepth: 1550,
  openingSeconds: 5,
  openingSpawnDepth: 740,
  holeSpacing: 5,
  groundHazardTarget: [Infinity, 9, 7, 6, 5],
  scrapTarget: 15,
  normalApproachSeconds: 0.66,
  minApproachDepth: 570,
  offerGuardSeconds: 0.85,
  tunnel: { speed: 415, exit: 4650, startLead: 980, rows: 6, segmentRows: 3,
    exitClearSeconds: 0.55, hitSlowMultiplier: 0.66, hitSlowTime: 0.45 },
  phases: [
    { seconds: 0, meters: 0, difficulty: 1, budget: 7 },
    { seconds: 7, meters: 125, difficulty: 2, budget: 18 },
    { seconds: 26, meters: 560, difficulty: 3, budget: 27 },
    { seconds: 56, meters: 1450, difficulty: 4, budget: 36 },
    { seconds: 100, meters: 3000, difficulty: 5, budget: 36 }
  ],
  obstacleCost: { car: 3, jump: 2, duck: 2, fissure: 3, hole: 3, wall: 2, metal: 2, fragile: 4 }
};
