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
  hitPenalty: 32,
  firstHitLeadFloor: 22,
  mistakeWindow: 4.2,
  parryLeadFloor: 10,
  surfaceLeadFloor: 44,
  shortcut: { multiplier: 1.30, duration: 2.5, lead: 24, cooldown: 9 },
  fissure: { drag: 0.34, protectedDrag: 0.70, protectedLeadFloor: 1, damage: 34, grabTime: 1.25 }
};

export const MOVEMENT_CONFIG = {
  crouch: { initialDrag: 0.22, maxDrag: 0.60, buildupSeconds: 2.4 },
  jump: { chainWindow: 0.85, dragPerRepeat: 0.12, maxDrag: 0.24, landingDragSeconds: 0.30 }
};

export const ALIEN_CONFIG = {
  trialHealth: 18,
  maxTier: 6,
  firstSecond: 12,
  interval: 9,
  chance: 0.67,
  ammoReward: 4,
  types: {
    mauler: { unlock: 1, health: 50, healthStep: 15, damage: 24, damageStep: 3, cue: 1010,
      slow: 0.57, duration: 1.4, punchSpeed: 660, punchInterval: 0.43, duckClearance: 0.42,
      contactDamage: 28, stunSeconds: 0.72, stunSpeed: 0.40 },
    cocoon: { unlock: 2, health: 60, healthStep: 16, damage: 10, damageStep: 2, cue: 530, drain: 16 },
    ember: { unlock: 2, health: 46, healthStep: 13, damage: 8, damageStep: 2, cue: 1080,
      projectileSpeed: 500, speedStep: 60, lockDepth: 420, burnTime: 3.2, burnDps: 8, contactDamage: 13 },
    wing: { unlock: 3, health: 62, healthStep: 15, damage: 22, damageStep: 3, cue: 770,
      slow: 0.72, duration: 2.35, durationStep: 0.12, obstacles: [0.26, 0.67] }
  }
};

export const wingCarrySeconds = tier => ALIEN_CONFIG.types.wing.duration + tier * ALIEN_CONFIG.types.wing.durationStep;
export const wingFirstSide = lane => lane === 1 ? -1 : 1;

export const ECONOMY = {
  health: { max: 100, obstacle: 25, car: 30, fall: 40, drink: 25, impactGrace: 0.40 },
  ammo: { carry: 24, box: 6, shotDragTime: 0.28 },
  scrap: { firstHealth: 50, healthStep: 25, maxHealth: 150, firstSecond: 22, minSecondsBetween: 12 },
  drinkSpacing: 4.5,
  ammoSpacing: 4,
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
  rerollReward: { amount: 1, rarity: 'rare' },
  timeToolLockout: 2,
  rarity: { common: 8, uncommon: 4, rare: 2 },
  passives: {
    ammo: { max: 3, step: 6, rarity: 'common' },
    cadence: { max: 4, step: 0.10, rarity: 'uncommon' },
    damage: { max: 3, step: 0.20, rarity: 'rare' },
    handling: { max: 3, step: 0.20, rarity: 'uncommon' },
    reload: { max: 3, step: 0.12, rarity: 'uncommon' },
    stride: { max: 3, step: 0.04, rarity: 'uncommon' },
    armor: { max: 3, step: 0.08, rarity: 'rare' },
    fireResistance: { max: 3, step: 0.20, rarity: 'uncommon' },
    luck: { max: 3, step: 0.25, rarity: 'uncommon' }
  },
  tools: {
    sande: { rarity: 'rare', duration: [2.5, 3.5, 3.5], cooldown: [32, 32, 26], timeScale: 0.50 },
    mask: {
      rarity: 'uncommon', duration: [12, 12, 16, 16], cooldown: [26, 26, 26, 26],
      fallMultiplier: 0.5, tunnelSpeed: [1.12, 1.20, 1.20, 1.20], extraHitLevel: 4
    },
    injection: {
      rarity: 'rare', duration: [1, 1, 1, 1], cooldown: [34, 27, 27, 27], healthCost: [12, 12, 8, 8],
      scrapPhaseLevel: 4
    },
    nail: { rarity: 'uncommon', duration: [2, 2, 3], cooldown: [28, 22, 22] },
    anchor: { rarity: 'uncommon', duration: [1.3, 1.3, 1.65], cooldown: [26, 26, 20], healthCost: [10, 6, 6], speed: 0.56 },
    lung: { rarity: 'rare', duration: [3.48, 3.48, 3.48], cooldown: [32, 26, 26], changeTime: 1.48,
      speed: [1.25, 1.25, 1.38] },
    hammer: { rarity: 'rare', duration: [0.66], cooldown: [38], reach: 430, impactTime: 0.23 },
    jumpPad: { rarity: 'uncommon', duration: [0.44], cooldown: [30], depth: 400, velocity: 970,
      speed: 1.42, landingDamage: 18, clearance: 260 },
    grenade: {
      rarity: 'rare', duration: [0.46, 0.46, 0.46], cooldown: [28, 22, 22],
      damage: 180, sideDamage: [0.5, 0.5, 0.75], range: 1350, emptyRange: 980,
      depthRadius: [155, 155, 220], blastDuration: 0.48
    }
  }
};

export const WEAPONS = {
  pistol: { name: 'Pistola', capacity: 6, interval: 0.38, reload: 1.18, drag: 0.14, damage: 25 },
  smg: {
    name: 'SMG Aguamarina', rarity: 'uncommon', capacity: 12, interval: 0.105, reload: 1.48,
    drag: 0.11, damage: 22, farDamage: 10, fullRange: 540, range: 2450, aimRange: 1760, automatic: true,
    details: 'Automática. Pierde daño con la distancia'
  },
  shotgun: {
    name: 'Escopeta recortada', rarity: 'uncommon', capacity: 2, interval: 0.46, reload: 1.70,
    drag: 0.22, damage: 84, farDamage: 24, fullRange: 800, range: 1300, aimRange: 800,
    details: 'Dos cartuchos. Máximo daño de cerca'
  }
};

export const LEVEL_CONFIG = {
  templateChance: 0.5,
  maxModeStreak: 2,
  maxTemplateStreak: 2,
  recentTemplateWeight: 0.28,
  reactionSeconds: 0.30,
  minGapSeconds: 0.48,
  laneTolerance: 0.36,
  laneTapSeconds: 0.10,
  frameMargin: 0.10,
  surfaceGraceSeconds: 2.4,
  streetSpawnDepth: 1550,
  holeSpacing: 5,
  offerGuardSeconds: 0.85,
  tunnel: { speed: 415, exit: 4210, startLead: 760, rows: 5, hitSlowMultiplier: 0.66, hitSlowTime: 0.45 },
  phases: [
    { seconds: 0, meters: 0, difficulty: 1, budget: 5 },
    { seconds: 8, meters: 150, difficulty: 2, budget: 8 },
    { seconds: 20, meters: 480, difficulty: 3, budget: 12 },
    { seconds: 40, meters: 1100, difficulty: 4, budget: 16 },
    { seconds: 70, meters: 2300, difficulty: 5, budget: 21 }
  ],
  obstacleCost: { car: 3, jump: 2, duck: 2, fissure: 3, hole: 3, wall: 2, metal: 2, fragile: 4 }
};
