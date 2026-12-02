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

/**
 * Live viewport size. The game uses Phaser.Scale.EXPAND, so the visible area
 * grows to fill the browser window while never going below 1280x720.
 * World logic (lanes, focal length, Z) is unchanged; only screen placement uses VIEW.
 */
export const VIEW = {
  width: GAME_CONSTANTS.WIDTH,
  height: GAME_CONSTANTS.HEIGHT,
  cx: GAME_CONSTANTS.WIDTH / 2,
  cy: GAME_CONSTANTS.HEIGHT / 2,
  horizonY: GAME_CONSTANTS.HORIZON_Y,
  // Uniform factor so perspective fills larger screens (1 at the 1280x720 base)
  zoom: 1
};

export function updateView(width, height) {
  VIEW.width = width;
  VIEW.height = height;
  VIEW.cx = width / 2;
  VIEW.cy = height / 2;
  VIEW.horizonY = height * (GAME_CONSTANTS.HORIZON_Y / GAME_CONSTANTS.HEIGHT);
  VIEW.zoom = Math.max(width / GAME_CONSTANTS.WIDTH, height / GAME_CONSTANTS.HEIGHT);
}

const MAX_OBJECT_WIDTH = GAME_CONSTANTS.LANE_WIDTH * GAME_CONSTANTS.LANE_FILL;
const H = GAME_CONSTANTS.PLAYER_HEIGHT;

// World-space bounding boxes. Procedural textures are drawn at 2x these sizes.
export const OBJECT_SIZES = {
  BARRIER: { width: 190, height: Math.floor(H * 0.35) },
  STAND: { width: MAX_OBJECT_WIDTH, height: H, clearance: H * 0.45 },
  SHORTCUT: { width: MAX_OBJECT_WIDTH, height: 200 },
  ITEM: { width: 60, height: 60 }
};

// Inference rate and vertical sensitivity are player settings (see Settings.js)
export const HAND_CONTROL = {
  EMA_ALPHA: 0.5,          // Higher = more responsive, lower = smoother
  ZONE_HYSTERESIS: 0.03,   // Extra margin to leave a lane zone (prevents flicker)
  ACTIVE_MIN: 0.18,
  ACTIVE_MAX: 0.82,
  LEFT_LIMIT: 0.36,
  RIGHT_LIMIT: 0.64,
  CALIBRATION_MS: 1500,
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
