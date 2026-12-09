type TutorialAction = 'left' | 'right' | 'jump' | 'duck' | 'fire' | 'any' | 'overlay' | 'stats';

interface TutorialStep {
  id: 'lane' | 'jump' | 'duck' | 'shoot' | 'items' | 'cards' | 'stats' | 'hud' | 'finish';
  number: number;
  title: string;
  text: string;
  keys: string[];
  expect: TutorialAction[];
  pauseZ?: number;
}

/**
 * Declarative table of tutorial steps (8 steps in order).
 * Each step defines its id, display title, prompt text, keycaps, spawn setup,
 * pause trigger, required action, and completion condition.
 */
export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'lane',
    number: 1,
    title: 'CAMBIAR DE CARRIL',
    text: 'Un coche bloquea el carril central. Muévete a izquierda o derecha para esquivarlo.',
    keys: ['A', 'D', '←', '→'],
    expect: ['left', 'right'],
    pauseZ: 360
  },
  {
    id: 'jump',
    number: 2,
    title: 'SALTAR',
    text: '¡Valla baja delante! Salta por encima ahora.',
    keys: ['W', '↑', 'ESPACIO'],
    expect: ['jump'],
    pauseZ: 225
  },
  {
    id: 'duck',
    number: 3,
    title: 'AGACHARSE',
    text: 'Puesto callejero bloqueando el paso. Agáchate para deslizar por debajo.',
    keys: ['S', '↓'],
    expect: ['duck'],
    pauseZ: 210
  },
  {
    id: 'shoot',
    number: 4,
    title: 'DISPARAR Y MUNICIÓN',
    text: 'Barricada de tablones frágiles. Dispara con J para romperla (R recarga). Vigila tu munición arriba a la izquierda.',
    keys: ['J', 'R'],
    expect: ['fire'],
    pauseZ: 740
  },
  {
    id: 'items',
    number: 5,
    title: 'RECOGER ÍTEMS',
    text: 'Pasa sobre el Suero (recupera salud) y la Caja de balas (recarga reserva). Pulsa J o muévete para continuar.',
    keys: ['J', 'A', 'D'],
    expect: ['any'],
    pauseZ: 640
  },
  {
    id: 'cards',
    number: 6,
    title: 'CARTAS Y HERRAMIENTAS',
    text: 'Usa A/D para elegir carta, J para confirmar (se habilita 1 s después de abrirse) y R para cambiar la oferta (3 cambios por partida, 10 s de límite).',
    keys: ['A', 'D', 'J', 'R'],
    expect: ['overlay']
  },
  {
    id: 'stats',
    number: 7,
    title: 'ESTADÍSTICAS DEL PERSONAJE',
    text: 'Pulsa TAB en cualquier momento para ver tus estadísticas, mejoras activas y el estado de tu personaje. Pruébalo ahora y pulsa TAB o ESC para volver.',
    keys: ['TAB'],
    expect: ['stats']
  },
  {
    id: 'hud',
    number: 8,
    title: 'CONOCE TU HUD',
    text: 'Revisa los indicadores clave antes de empezar. Pulsa cualquier tecla para continuar.',
    keys: ['J'],
    expect: ['any']
  },
  {
    id: 'finish',
    number: 9,
    title: '¡LISTO! AHORA SOBREVIVE.',
    text: 'La calle real no perdona. LNX ya está detrás de ti...',
    keys: ['J'],
    expect: ['any']
  }
];
