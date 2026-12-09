export const SCENES = {
  BOOT: 'BootScene',
  PRELOAD: 'PreloadScene',
  MENU: 'MenuScene',
  GAME: 'GameScene',
  HUD: 'HUDScene',
  GAME_OVER: 'GameOverScene',
  PAUSE: 'PauseScene',
  SETTINGS: 'SettingsScene',
  CONTROLS: 'ControlsScene',
  RUN_OVERLAY: 'RunOverlay',
  ACHIEVEMENTS: 'AchievementsScene',
  ALMANAC: 'AlmanacScene',
  PROFILE: 'ProfileScene',
  TEST_LAB: 'TestLabScene', // TEMP: PRUEBAS
} as const;

export type SceneKey = typeof SCENES[keyof typeof SCENES];
