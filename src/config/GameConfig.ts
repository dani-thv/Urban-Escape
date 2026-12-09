import { ECONOMY, MONSTER_CONFIG } from './GameplayBalance';

export const GAME_CONSTANTS = {
  WIDTH: 1280,
  HEIGHT: 720,
  HORIZON_Y: 340,
  FOCAL_LENGTH: 320,
  Z_MIN: 20,
  Z_MAX: 1000,
  STREET_DEPTH: 3000,
  SCRAP_SPAWN_Z: 2940,
  LANE_WIDTH: 260,
  SIDEWALK_EDGE_LANE: 2.5,
  LANES: [-1, 0, 1],
  PLAYER_MAX_HEALTH: ECONOMY.health.max,
  OBSTACLE_DAMAGE: ECONOMY.health.obstacle,
  CAR_DAMAGE: ECONOMY.health.car,
  HOLE_FALL_DAMAGE: ECONOMY.health.fall,
  FISSURE_LENGTH: 480,
  HEAL_AMOUNT: ECONOMY.health.drink,
  BASE_SPEED: MONSTER_CONFIG.baseSpeed,
  MAX_SPEED: 1100, // Reference for the existing visual speed effects
  MAX_MONSTER_DISTANCE: MONSTER_CONFIG.maxLead,

  // Camera & Physics
  GRAVITY: 1200,
  JUMP_VELOCITY: 520,
  LANE_SMOOTHING: 0.001,
  DUCK_SMOOTHING: 0.0001,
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
 * Live viewport size. The browser canvas expands on the longer axis.
 * World logic (lanes, focal length, Z) is unchanged; only screen placement uses VIEW.
 */
export const VIEW = {
  width: GAME_CONSTANTS.WIDTH,
  height: GAME_CONSTANTS.HEIGHT,
  cx: GAME_CONSTANTS.WIDTH / 2,
  cy: GAME_CONSTANTS.HEIGHT / 2,
  horizonY: GAME_CONSTANTS.HORIZON_Y,
  // Uniform factor for world projection (1 at the 1280x720 base)
  zoom: 1
};

export function updateView(width: number, height: number, expand = false) {
  VIEW.width = width;
  VIEW.height = height;
  VIEW.cx = width / 2;
  VIEW.cy = height / 2;
  VIEW.horizonY = height * (GAME_CONSTANTS.HORIZON_Y / GAME_CONSTANTS.HEIGHT);
  const horizontalScale = width / GAME_CONSTANTS.WIDTH;
  const verticalScale = height / GAME_CONSTANTS.HEIGHT;
  VIEW.zoom = expand ? Math.min(horizontalScale, verticalScale) : Math.max(horizontalScale, verticalScale);
}

const MAX_OBJECT_WIDTH = GAME_CONSTANTS.LANE_WIDTH * GAME_CONSTANTS.LANE_FILL;
const H = GAME_CONSTANTS.PLAYER_HEIGHT;

// World-space bounding boxes. Procedural textures are drawn at 2x these sizes.
export const OBJECT_SIZES = {
  CAR: { width: MAX_OBJECT_WIDTH, height: 168 },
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
  ASPHALT_BLACK: 0x100D16,
  NIGHT_BLUE: 0x23172C,
  CONCRETE_GRAY: 0x45344E,
  METALLIC_GRAY: 0xC0ACBF,
  WARM_ORANGE: 0xF7B56A,
  ALARM_RED: 0xF24B75,
  NEON_CYAN: 0x61F1DA,
  ENERGY_GREEN: 0x84CF79,

  // String forms
  STR: {
    ASPHALT_BLACK: '#100D16',
    NIGHT_BLUE: '#23172C',
    CONCRETE_GRAY: '#45344E',
    METALLIC_GRAY: '#C0ACBF',
    WARM_ORANGE: '#F7B56A',
    ALARM_RED: '#F24B75',
    NEON_CYAN: '#61F1DA',
    ENERGY_GREEN: '#84CF79'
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
