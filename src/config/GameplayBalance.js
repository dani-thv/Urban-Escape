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
    nail: { rarity: 'uncommon', duration: [2, 2, 3], cooldown: [28, 22, 22] }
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
