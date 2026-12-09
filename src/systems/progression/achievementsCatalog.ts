export interface AchievementStats {
  deathCauses: string[];
  totalDistance: number;
  runsPlayed: number;
  toolsUsed: string[];
  hammerDemolitions: number;
  weaponsEquipped: string[];
  tracksHeard: string[];
  totalKills: number;
  almanacUnlocked: number;
  almanacTotal: number;
}

interface AchievementDefinition {
  id: string;
  name: string;
  desc: string;
  icon: string;
  secret: boolean;
  deathCause?: string;
  progress?: (stats: AchievementStats) => { current: number; target: number };
}

export const ALL_TOOL_IDS = [
  'sande', 'mask', 'injection', 'nail', 'anchor', 'lung', 'hammer', 'jumpPad', 'grenade', 'strength'
];

export const ALL_TRACK_IDS = [
  'menu-sodium', 'menu-tape04', 'menu-asphalt-memory',
  'run-empty-km', 'run-windshield-fog', 'run-route-echo',
  'ug-cistern', 'ug-concrete',
  'boss-flesh-memory', 'boss-second-beat'
];

/**
 * Every distinct death cause detected in the game code.
 * The secret meta-achievement "Coleccionista de funerales" computes its target
 * automatically from this list.
 */
export const DEATH_CAUSES = [
  'scrap',
  'car',
  'barrier',
  'stand',
  'underground-fall',
  'underground',
  'tentacles',
  'mauler',
  'cocoon',
  'ember-hit',
  'ember-burn',
  'wing',
  'caught',
  'homunculus-acid',
  'homunculus-slam',
  'jumpPad'
];

/**
 * Declarative table of all achievements.
 * Adding a new achievement only requires adding an entry here and firing
 * Achievements.notify(event, data) where appropriate.
 */
export const ACHIEVEMENTS_LIST: AchievementDefinition[] = [
  // --- MUERTES (una por cada causa real en el código) ---
  {
    id: 'death_scrap',
    name: 'Ni que fueras el Coyote',
    desc: 'Choca de lleno contra una barricada de chatarra.',
    icon: 'scrap',
    secret: false,
    deathCause: 'scrap'
  },
  {
    id: 'death_car',
    name: 'El seguro no cubre esto',
    desc: 'Muere tras estrellarte contra un coche abandonado.',
    icon: 'car',
    secret: false,
    deathCause: 'car'
  },
  {
    id: 'death_barrier',
    name: 'Salto con fe (sin salto)',
    desc: 'Muere tras llevarte puesta una valla baja.',
    icon: 'barrier',
    secret: false,
    deathCause: 'barrier'
  },
  {
    id: 'death_stand',
    name: 'Menú del día: tu frente',
    desc: 'Muere tras chocar contra un puesto callejero.',
    icon: 'stand',
    secret: false,
    deathCause: 'stand'
  },
  {
    id: 'death_underground_fall',
    name: 'Mira por dónde caminas',
    desc: 'Cae a un agujero de la calle y muere por el impacto.',
    icon: 'hole',
    secret: false,
    deathCause: 'underground-fall'
  },
  {
    id: 'death_underground',
    name: 'Pasajero sin retorno',
    desc: 'Deja que LNX te arrastre por el pie en el túnel del subsuelo.',
    icon: 'hole',
    secret: false,
    deathCause: 'underground'
  },
  {
    id: 'death_tentacles',
    name: 'Abrazo del asfalto',
    desc: 'Muere atrapado por los tentáculos de una fisura.',
    icon: 'fissure',
    secret: false,
    deathCause: 'tentacles'
  },
  {
    id: 'death_mauler',
    name: 'Arrastrado por el asfalto',
    desc: 'Muere a golpes de El Arrastrado.',
    icon: 'mauler',
    secret: false,
    deathCause: 'mauler'
  },
  {
    id: 'death_cocoon',
    name: 'Desayuno continental',
    desc: 'Muere devorado por Madre Crisálida.',
    icon: 'cocoon',
    secret: false,
    deathCause: 'cocoon'
  },
  {
    id: 'death_ember_hit',
    name: 'Bola de fuego a quemarropa',
    desc: 'Muere por un impacto directo de Cenizo.',
    icon: 'ember',
    secret: false,
    deathCause: 'ember-hit'
  },
  {
    id: 'death_ember_burn',
    name: 'Bien cocido',
    desc: 'Muere por las quemaduras persistentes del fuego.',
    icon: 'fire',
    secret: false,
    deathCause: 'ember-burn'
  },
  {
    id: 'death_wing',
    name: 'Vuelo económico sin paracaídas',
    desc: 'Muere bajo la mirada o la caída de El Testigo del Coro.',
    icon: 'wing',
    secret: false,
    deathCause: 'wing'
  },
  {
    id: 'death_caught',
    name: 'LNX te dio la mano',
    desc: 'Deja que LNX te alcance en plena calle.',
    icon: 'lnx',
    secret: false,
    deathCause: 'caught'
  },
  {
    id: 'death_homunculus_acid',
    name: 'Baño termal extremo',
    desc: 'Muere disuelto por el ácido del Homúnculo.',
    icon: 'acid',
    secret: true,
    deathCause: 'homunculus-acid'
  },
  {
    id: 'death_homunculus_slam',
    name: 'Aplanadora de laboratorio',
    desc: 'Muere aplastado por los brazos del Homúnculo.',
    icon: 'homunculus',
    secret: true,
    deathCause: 'homunculus-slam'
  },
  {
    id: 'death_jump_pad',
    name: 'Aterrizaje forzoso',
    desc: 'Muere por el daño de aterrizaje de tu propio Trampolín verde.',
    icon: 'jumpPad',
    secret: true,
    deathCause: 'jumpPad'
  },
  {
    id: 'death_collector',
    name: 'Coleccionista de funerales',
    desc: 'Muere de absolutamente todas las maneras posibles en el juego.',
    icon: 'skullGold',
    secret: true,
    progress: (stats) => ({ current: stats.deathCauses.length, target: DEATH_CAUSES.length })
  },

  // --- JEFE Y PROGRESO ---
  {
    id: 'boss_slayer',
    name: 'Cierre de laboratorio',
    desc: 'Derrota al Homúnculo a los 10.000 m.',
    icon: 'homunculus',
    secret: true
  },
  {
    id: 'underground_survivor',
    name: 'Topógrafo novato',
    desc: 'Cae al subsuelo y escapa de vuelta a la calle por la escalera.',
    icon: 'ladder',
    secret: false
  },
  {
    id: 'dist_1000',
    name: 'Calentamiento urbano',
    desc: 'Alcanza los 1.000 m en una sola carrera.',
    icon: 'distance',
    secret: false
  },
  {
    id: 'dist_5000',
    name: 'Maratonista del pánico',
    desc: 'Alcanza los 5.000 m en una sola carrera.',
    icon: 'distance',
    secret: false
  },
  {
    id: 'dist_10000',
    name: 'Diez mil razones para correr',
    desc: 'Alcanza los 10.000 m en una sola carrera.',
    icon: 'distance',
    secret: false
  },
  {
    id: 'dist_12000',
    name: 'Más allá de la carne',
    desc: 'Supera los 12.000 m después de sobrevivir al Homúnculo.',
    icon: 'crown',
    secret: true
  },
  {
    id: 'total_dist_50k',
    name: 'Zapatillas gastadas',
    desc: 'Acumula 50.000 m recorridos entre todas tus partidas.',
    icon: 'run',
    secret: false,
    progress: (stats) => ({ current: Math.floor(stats.totalDistance), target: 50000 })
  },
  {
    id: 'runs_10',
    name: 'Cliente frecuente',
    desc: 'Juega 10 partidas reales.',
    icon: 'run',
    secret: false,
    progress: (stats) => ({ current: stats.runsPlayed, target: 10 })
  },
  {
    id: 'runs_50',
    name: 'Adictivo o masoquista',
    desc: 'Juega 50 partidas reales.',
    icon: 'skull',
    secret: false,
    progress: (stats) => ({ current: stats.runsPlayed, target: 50 })
  },
  {
    id: 'runs_100',
    name: 'Residente permanente',
    desc: 'Juega 100 partidas reales.',
    icon: 'crown',
    secret: false,
    progress: (stats) => ({ current: stats.runsPlayed, target: 100 })
  },
  {
    id: 'first_record',
    name: 'Mejor que ayer',
    desc: 'Supera tu récord personal por primera vez.',
    icon: 'star',
    secret: false
  },

  // --- SUERTE, RAREZAS Y HERRAMIENTAS ---
  {
    id: 'suertudo',
    name: 'SUERTUDO',
    desc: 'Alcanza Suerte nivel 3, o combina Suerte nivel 2 con la pistola dorada.',
    icon: 'clover',
    secret: false
  },
  {
    id: 'golden_pistol',
    name: 'Dedos de oro',
    desc: 'Empieza una partida con la rara pistola dorada.',
    icon: 'goldenPistol',
    secret: true
  },
  {
    id: 'close_call_1hp',
    name: 'A un suspiro del obituario',
    desc: 'Sobrevive con 1 HP exacto tras recibir daño.',
    icon: 'heart1',
    secret: true
  },
  {
    id: 'full_belt',
    name: 'Ferretería ambulante',
    desc: 'Lleva las 5 ranuras de herramientas ocupadas a la vez.',
    icon: 'toolbox',
    secret: false
  },
  {
    id: 'max_tool',
    name: 'Ingeniería cuestionable',
    desc: 'Mejora cualquier herramienta hasta su nivel máximo.',
    icon: 'star',
    secret: false
  },
  {
    id: 'all_tools_used',
    name: 'Manitas del apocalipsis',
    desc: 'Activa las 10 herramientas distintas al menos una vez.',
    icon: 'toolbox',
    secret: false,
    progress: (stats) => ({ current: stats.toolsUsed.length, target: ALL_TOOL_IDS.length })
  },
  {
    id: 'phase_scrap',
    name: 'Fantasma de hojalata',
    desc: 'Atraviesa una barricada de chatarra con la Inyección alienígena al máximo.',
    icon: 'injection',
    secret: false
  },
  {
    id: 'jump_over_car',
    name: 'Sin tocar la carrocería',
    desc: 'Sobrevuela un coche abandonado con el Trampolín verde.',
    icon: 'jumpPad',
    secret: false
  },
  {
    id: 'anchor_escape',
    name: 'Hoy no se vuela',
    desc: 'Suéltate del control de El Testigo del Coro usando la Clavija.',
    icon: 'anchor',
    secret: false
  },
  {
    id: 'hammer_time',
    name: 'Reforma sin permiso',
    desc: 'Demuele 10 obstáculos o barricadas con el Martillo de demolición.',
    icon: 'hammer',
    secret: false,
    progress: (stats) => ({ current: stats.hammerDemolitions, target: 10 })
  },

  // --- RETOS, CARTAS, ALMANAQUE Y HUMOR NEGRO ---
  {
    id: 'pacifist_1000',
    name: 'Objetor de conciencia',
    desc: 'Llega a 1.000 m en una partida sin disparar ni una sola bala.',
    icon: 'pacifist',
    secret: false
  },
  {
    id: 'no_drinks_2500',
    name: 'Ni una gota de agua',
    desc: 'Llega a 2.500 m en una partida sin recoger bebidas curativas.',
    icon: 'heal',
    secret: false
  },
  {
    id: 'no_rerolls_left',
    name: 'Ludopatía como Wilber',
    desc: 'Agota todos tus rerolls de cartas en una misma partida. Una más y sale la buena.',
    icon: 'reroll',
    secret: false
  },
  {
    id: 'indecisive',
    name: 'Parálisis por análisis',
    desc: 'Deja que el reloj de oferta de cartas llegue a cero sin elegir.',
    icon: 'clock',
    secret: true
  },
  {
    id: 'speed_death',
    name: 'Velocidad terminal',
    desc: 'Muere en menos de 10 segundos desde que empieza la partida.',
    icon: 'skull',
    secret: true
  },
  {
    id: 'arsenal_swap',
    name: 'Cambio de calibre',
    desc: 'Equipa la SMG Aguamarina y la Escopeta recortada en tus partidas.',
    icon: 'smg',
    secret: false,
    progress: (stats) => ({ current: stats.weaponsEquipped.length, target: 2 })
  },
  {
    id: 'almanac_complete',
    name: 'Archivista de la pesadilla',
    desc: 'Completa todas las entradas del Almanaque.',
    icon: 'book',
    secret: false,
    progress: (stats) => ({ current: stats.almanacUnlocked, target: Math.max(1, stats.almanacTotal) })
  },

  // --- RETOS DE MAESTRÍA, PESADILLA Y CULTURA POP ---
  {
    id: 'no_hit_5000',
    name: '¿Eso era un golpe? No lo sentí',
    desc: 'Alcanza los 5.000 m en una partida sin recibir ni un solo punto de daño.',
    icon: 'star',
    secret: false
  },
  {
    id: 'no_hit_boss_normal',
    name: 'Ultra Instinto de barrio',
    desc: 'Derrota al Homúnculo en modo Normal sin recibir ni un solo punto de daño en toda la partida.',
    icon: 'crown',
    secret: false
  },
  {
    id: 'all_tools_maxed',
    name: 'Modo Creativo activado',
    desc: 'Mejora tus 5 herramientas equipadas al nivel máximo en una misma partida.',
    icon: 'toolbox',
    secret: false
  },
  {
    id: 'humero_enjoyer',
    name: 'Calcio al 200%',
    desc: 'Rompe el Húmero para potenciar tu daño en una partida real.',
    icon: 'strength',
    secret: false
  },
  {
    id: 'pacifist_3000',
    name: 'Gandhi con tenis',
    desc: 'Llega a 3.000 m en una sola carrera sin disparar ni una sola bala.',
    icon: 'pacifist',
    secret: false
  },
  {
    id: 'no_tools_5000',
    name: 'Puro músculo y ansiedad',
    desc: 'Alcanza los 5.000 m en una partida sin activar ninguna herramienta.',
    icon: 'run',
    secret: false
  },
  {
    id: 'survivor_3_tunnels',
    name: 'Las Tortugas Ninja me deben renta',
    desc: 'Escapa del túnel subterráneo 3 veces en una misma partida.',
    icon: 'ladder',
    secret: false
  },
  {
    id: 'boss_cycle_2',
    name: 'Ah shit, here we go again',
    desc: 'Derrota al Homúnculo dos veces en una misma partida (Ciclo 2).',
    icon: 'homunculus',
    secret: true
  },
  {
    id: 'total_dist_150k',
    name: 'Forrest Gump del apocalipsis',
    desc: 'Acumula 150.000 m recorridos entre todas tus partidas.',
    icon: 'crown',
    secret: false,
    progress: (stats) => ({ current: Math.floor(stats.totalDistance), target: 150000 })
  },
  {
    id: 'nightmare_enter',
    name: 'El que avisa no es traidor',
    desc: 'Ignora a la calavera en llamas e inicia tu primera partida en Modo Pesadilla.',
    icon: 'skullNightmare',
    secret: false
  },
  {
    id: 'nightmare_2500',
    name: 'Esto está bien (todo arde)',
    desc: 'Sobrevive 2.500 m en Modo Pesadilla sin perder la cordura.',
    icon: 'fire',
    secret: false
  },
  {
    id: 'nightmare_5000',
    name: 'Doomguy en pijama',
    desc: 'Alcanza los 5.000 m en Modo Pesadilla.',
    icon: 'skullNightmare',
    secret: false
  },
  {
    id: 'nightmare_boss',
    name: 'Pesadilla de la pesadilla',
    desc: 'Derrota al Homúnculo en Modo Pesadilla. Ahora LNX te tiene miedo a ti.',
    icon: 'skullGold',
    secret: true
  },
  {
    id: 'nightmare_no_hit_boss',
    name: 'El verdadero John Wick',
    desc: 'Derrota al Homúnculo en Modo Pesadilla sin recibir ni un solo punto de daño.',
    icon: 'skullGold',
    secret: true
  },
  {
    id: 'speed_death_nightmare',
    name: 'Speedrun de ataúd Any%',
    desc: 'Muere en menos de 15 segundos en Modo Pesadilla. La calavera tenía razón.',
    icon: 'skullNightmare',
    secret: true
  },
  {
    id: 'touch_grass',
    name: 'Toca pasto',
    desc: 'Alcanza los 100.000 m en una sola carrera de Modo Pesadilla. Sal a ver el sol.',
    icon: 'grass',
    secret: true
  },
  {
    id: 'music_connoisseur',
    name: 'Tú sí sabes de música',
    desc: 'Escucha las 10 canciones de la banda sonora entre menú, carretera, túnel y jefe.',
    icon: 'music',
    secret: false,
    progress: (stats) => ({ current: stats.tracksHeard.length, target: ALL_TRACK_IDS.length })
  },
  {
    id: 'custom_skin',
    name: 'Mejor que la skin de TheGrefg',
    desc: 'Personaliza el aspecto o nombre de tu personaje en el Perfil del Sujeto.',
    icon: 'star',
    secret: false
  },
  {
    id: 'tank_survivor',
    name: 'Esponja de balas',
    desc: 'Recibe daño 10 veces en una misma partida y sigue corriendo.',
    icon: 'heart1',
    secret: false
  },
  {
    id: 'trigger_happy',
    name: '¿Apuntar? Eso es para cobardes',
    desc: 'Dispara 150 balas en una sola partida.',
    icon: 'smg',
    secret: false
  },
  {
    id: 'full_pockets',
    name: 'Diógenes del asfalto',
    desc: 'Elige 12 mejoras o cartas en una misma partida.',
    icon: 'toolbox',
    secret: false
  },

  // --- CAZA DE MONSTRUOS ---
  {
    id: 'kills_cocoon_run_10',
    name: '¿Realmente las odias, verdad?',
    desc: 'Elimina 10 Madres Crisálida en una sola partida.',
    icon: 'cocoon',
    secret: false
  },
  {
    id: 'kills_100',
    name: 'Cazador de turno nocturno',
    desc: 'Elimina 100 monstruos en total entre todas tus partidas.',
    icon: 'ember',
    secret: false,
    progress: (stats) => ({ current: stats.totalKills, target: 100 })
  },
  {
    id: 'kills_500',
    name: 'Rip and Tear',
    desc: 'Elimina 500 monstruos en total entre todas tus partidas. Que no quede ni uno.',
    icon: 'skullNightmare',
    secret: false,
    progress: (stats) => ({ current: stats.totalKills, target: 500 })
  },
  {
    id: 'kills_run_30',
    name: 'Nadie pasa de aquí',
    desc: 'Elimina 30 monstruos en una sola partida.',
    icon: 'wing',
    secret: false
  }
];
