export const GAME_CONSTANTS = {
  WIDTH: 1280,
  HEIGHT: 720,
  HORIZON_Y: 340,
  FOCAL_LENGTH: 320,
  Z_MIN: 20,
  Z_MAX: 1000,
  LANE_WIDTH: 260,
  LANES: [-1, 0, 1],
  PLAYER_MAX_HEALTH: 100,
  OBSTACLE_DAMAGE: 25,
  HEAL_AMOUNT: 25,
  BASE_SPEED: 420,
  MAX_SPEED: 1100,
  ACCELERATION: 6.5,
  MAX_MONSTER_DISTANCE: 100,

  // Camera & Physics
  GRAVITY: 1200,
  JUMP_VELOCITY: 520,
  DUCK_CAMERA_REDUCTION: 0.45, // 45% drop
  BASE_CAMERA_Y: 0,
  BASE_WORLD_Y: 120, // Ground level offset for obstacles

  // Lanes
  LANE_LEFT: -1,
  LANE_CENTER: 0,
  LANE_RIGHT: 1,

  // Spawning distances
  SPAWN_Z: 1000,
  DESPAWN_Z: 10,
  COLLISION_Z_THRESHOLD: 45,

  // Obstacle sizing (world units)
  PLAYER_HEIGHT: 160,
  LANE_FILL: 0.75 // No object may be wider than 75% of its lane
};

const MAX_OBJECT_WIDTH = GAME_CONSTANTS.LANE_WIDTH * GAME_CONSTANTS.LANE_FILL;
const H = GAME_CONSTANTS.PLAYER_HEIGHT;

// World-space bounding boxes. Procedural textures are drawn at 2x these sizes.
export const OBJECT_SIZES = {
  BARRIER: { width: 190, height: Math.floor(H * 0.35) },
  STAND: { width: MAX_OBJECT_WIDTH, height: H, clearance: H * 0.45 },
  SHORTCUT: { width: MAX_OBJECT_WIDTH, height: 200 },
  ITEM: { width: 60, height: 60 }
};

export const HAND_CONTROL = {
  INFERENCE_INTERVAL_MS: 32, // ~30 Hz (small tolerance for frame jitter)
  EMA_ALPHA: 0.35,
  ACTIVE_MIN: 0.18,
  ACTIVE_MAX: 0.82,
  LEFT_LIMIT: 0.36,
  RIGHT_LIMIT: 0.64,
  CALIBRATION_MS: 1500,
  VERTICAL_THRESHOLD: 0.14,
  JUMP_VELOCITY: -0.045,
  FLICK_MIN_RISE: 0.05,
  JUMP_COOLDOWN_MS: 350
};

export const COLORS = {
  ASPHALT_BLACK: 0x0D1117,
  NIGHT_BLUE: 0x1E2638,
  CONCRETE_GRAY: 0x3A4660,
  METALLIC_GRAY: 0x7B8FA8,
  WARM_ORANGE: 0xF4A261,
  ALARM_RED: 0xE63946,
  NEON_CYAN: 0x2EC4B6,
  ENERGY_GREEN: 0x52B788,

  // String forms
  STR: {
    ASPHALT_BLACK: '#0D1117',
    NIGHT_BLUE: '#1E2638',
    CONCRETE_GRAY: '#3A4660',
    METALLIC_GRAY: '#7B8FA8',
    WARM_ORANGE: '#F4A261',
    ALARM_RED: '#E63946',
    NEON_CYAN: '#2EC4B6',
    ENERGY_GREEN: '#52B788'
  }
};

export const ASSET_KEYS = {
  IMAGES: {
    BG_FAR: 'bg_ciudad_lejana',
    BG_MID: 'bg_edificios_medios',
    ROAD_TILE: 'tile_asfalto',
    OBS_JUMP: 'obs_barrera_saltar',
    OBS_DUCK: 'obs_puesto_agacharse',
    SHORTCUT: 'atajo_neon',
    ITEM_HEAL: 'item_vida'
  },
  SHEETS: {
    CLAWS: 'monstruo_garras_sheet',
    HUD_ICONS: 'hud_iconos_sheet'
  },
  AUDIO: {
    STEPS: 'pasos',
    GROWL: 'grunido_loop',
    HIT: 'golpe',
    HEAL: 'curar',
    SHORTCUT: 'atajo',
    CLAW_CATCH: 'captura_garras'
  }
};
