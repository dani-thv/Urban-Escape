export const TOOL_TRIALS = {
  grenade: {
    label: 'Granada',
    scenarios: [
      { label: 'Capullo', enemy: 'cocoon', hint: 'Espera a que emerja y lanza la granada en su carril.' },
      { label: 'Tablones', obstacle: 'fragile', hint: 'Lanza la granada por el carril central para abrir paso.' }
    ]
  },
  anchor: {
    label: 'Clavija',
    scenarios: [{ label: 'Volador', enemy: 'wing', hint: 'Usa la Clavija antes del agarre o mientras el Volador te lleva.' }]
  },
  lung: {
    label: 'Pulmón',
    scenarios: [{ label: 'Lanzafuego', enemy: 'ember', hint: 'Recibe una quemadura y activa el pulmón para apagarla.' }]
  },
  hammer: {
    label: 'Martillo',
    scenarios: [
      { label: 'Coche', obstacle: 'car' },
      { label: 'Valla', obstacle: 'jump' },
      { label: 'Puesto', obstacle: 'duck' },
      { label: 'Metal', obstacle: 'metal' },
      { label: 'Tablones', obstacle: 'fragile' }
    ].map(scenario => ({ ...scenario, hint: 'Espera a que el obstáculo se acerque y golpea desde su carril.' }))
  },
  jumpPad: {
    label: 'Trampolín',
    scenarios: [
      { label: 'Sin mejora', armor: 0 },
      { label: 'Resistencia III', armor: 3 }
    ].map(scenario => ({ ...scenario, obstacle: 'pad-course', hint: 'Lanza el trampolín al empezar y mantente en el carril central.' }))
  }
};
