// Each character is a lane, from left to right. Pickups occupy clear lanes.
export const CELLS = {
  '.': 'clear', C: 'car', J: 'jump', D: 'duck', F: 'fissure', H: 'hole',
  W: 'wall', M: 'metal', B: 'fragile', A: 'ammo', V: 'heal', S: 'shortcut', E: 'alien'
};

const pattern = (id, difficulty, weight, tags, ...rows) => ({
  id, difficulty, weight, tags, rows: rows.map(row => [...row].map(cell => CELLS[cell]))
});

export const STREET_PATTERNS = [
  pattern('desvio', 1, 9, ['lane'], 'C..', '.J.'),
  pattern('valla-lateral', 1, 8, ['jump'], 'J..', '..C'),
  pattern('puesto', 1, 8, ['duck'], 'D..', '.C.'),
  pattern('descanso', 1, 7, ['rest'], '.V.', 'A..'),
  pattern('cruce-central', 2, 8, ['lane'], 'CC.', 'C.C'),
  pattern('salto-obligado', 2, 7, ['jump'], 'CCJ'),
  pattern('bajo-el-puesto', 2, 7, ['duck'], 'DCC'),
  pattern('hueco-y-coche', 2, 7, ['hole'], 'CH.', '..J'),
  pattern('riesgo-bebida', 2, 6, ['risk'], 'V.C', 'F.J'),
  pattern('mezcla', 3, 7, ['mixed'], 'DJ.', '.CD'),
  pattern('zigzag', 3, 6, ['lane'], '.CC', 'C.C', 'CC.'),
  pattern('pasillo', 3, 5, ['supply'], 'VCC', 'ACC', '.CC'),
  pattern('slalom', 3, 7, ['mixed'], 'J.D', 'D.J', '.CJ'),
  pattern('calle-partida', 4, 5, ['hole', 'fissure'], 'CF.', '.HC', 'D.C'),
  pattern('postura', 4, 5, ['mixed'], 'CCJ', 'DCC', 'C.C'),
  pattern('chatarra', 4, 4, ['scrap'], 'A..', 'BMM'),
  pattern('pulso', 5, 4, ['mixed', 'hole'], 'CJD', 'H.C', 'CCJ'),
  pattern('contramano', 5, 4, ['mixed'], 'DCC', 'F.C', 'CCJ'),
  pattern('recarga-en-marcha', 1, 8, ['rest', 'window'], 'A..', '..D'),
  pattern('farola-rota', 1, 8, ['jump', 'supply'], 'J.V', 'A..'),
  pattern('vuelta-al-centro', 1, 8, ['lane'], 'C.J', '.A.'),
  pattern('solo-un-puesto', 1, 7, ['duck', 'supply'], '.D.', 'V..'),
  pattern('via-de-servicio', 1, 7, ['rest', 'shortcut'], '..S', 'AV.'),
  pattern('dos-salidas', 2, 8, ['mixed'], 'CD.', 'J.C'),
  pattern('zigzag-corto', 2, 8, ['lane'], '.CC', 'C.D'),
  pattern('embudo-abierto', 2, 7, ['lane', 'funnel'], 'C.J', 'CC.'),
  pattern('coche-y-puesto', 2, 8, ['duck', 'lane'], 'CD.', '.JC'),
  pattern('desvio-al-amanecer', 2, 6, ['risk', 'supply'], '..V', 'C.F'),
  pattern('paso-con-grieta', 2, 7, ['fissure'], 'F.C', '..D'),
  pattern('dientes-de-sierra', 3, 7, ['jump', 'duck'], 'C.J', '.DC', 'J..'),
  pattern('un-carril-mas', 3, 6, ['lane', 'stairs'], '.CC', 'C.D', 'CC.'),
  pattern('ultimo-surtidor', 3, 7, ['supply', 'corridor'], 'VCC', '.CC', '..A'),
  pattern('lata-en-la-orilla', 3, 6, ['risk', 'hole'], '..A', 'C.H', 'D..'),
  pattern('foso-al-centro', 3, 6, ['hole', 'jump'], '.HC', 'JC.'),
  pattern('doble-chasis', 3, 6, ['tool', 'corridor'], 'C..', 'C.J', 'C.A'),
  pattern('relevo', 3, 7, ['mixed', 'window'], '.DC', 'A..', 'CJ.'),
  pattern('escalera-de-huida', 4, 5, ['lane', 'stairs'], '.CC', 'C.C', 'CC.', 'C.C'),
  pattern('pasillo-largo', 4, 5, ['corridor', 'tool'], 'VCC', '.CC', 'ACC', 'JC.'),
  pattern('sin-parar', 4, 5, ['mixed', 'funnel'], 'J.D', 'CD.', '.CC', 'D..'),
  pattern('cortina-de-chatarra', 4, 4, ['scrap', 'window'], 'C.D', '.A.', 'MBM'),
  pattern('amago', 4, 6, ['risk', 'fissure'], 'V.C', 'F.J', 'C.D', 'A..'),
  pattern('zigzag-largo', 5, 4, ['lane', 'stairs', 'high'], '.CC', '.JD', 'CC.', 'J.C', '.JC'),
  pattern('caravana-muerta', 5, 4, ['tool', 'corridor', 'high'], 'C.J', 'C.D', 'C.A', 'C.C', 'DC.'),
  pattern('semaforo-ciego', 5, 5, ['hole', 'mixed', 'high'], 'CH.', 'DC.', 'C.F', 'CCJ'),
  pattern('cuello-de-botella', 5, 4, ['mixed', 'funnel', 'high'], 'J.C', 'C.D', '.CC', 'D.J', 'C.J')
];

export const TUNNEL_PATTERNS = [
  pattern('pared', 1, 8, ['lane'], 'W..', '..J'),
  pattern('fibras', 1, 8, ['duck'], '.D.', 'J..'),
  pattern('masa', 1, 7, ['jump'], 'J..', '..W'),
  pattern('doble-pared', 2, 8, ['lane'], 'W.W', 'D..'),
  pattern('filamentos', 2, 7, ['mixed'], 'W.J', '.DW'),
  pattern('contraluz', 2, 7, ['mixed'], 'J.D', 'W.J'),
  pattern('embudo-bajo', 3, 6, ['jump'], 'WJW', 'D.W'),
  pattern('embudo-alto', 3, 6, ['duck'], 'WDW', 'W.J'),
  pattern('rastro', 4, 5, ['mixed'], 'WJW', 'WDW', 'D.W'),
  pattern('nudo', 5, 4, ['mixed'], 'WJD', 'WDW', 'DJW'),
  pattern('cavidad', 1, 8, ['rest'], '...', 'J..'),
  pattern('pared-latente', 2, 8, ['lane'], 'W..', '.D.', '..W'),
  pattern('masa-cruzada', 2, 7, ['jump', 'lane'], 'J.W', 'W..'),
  pattern('horquilla', 3, 6, ['mixed'], 'W.D', 'J.W', '.D.'),
  pattern('corte-lateral', 3, 6, ['stairs'], '.DW', 'W.W', 'WJ.'),
  pattern('bajo-la-costilla', 4, 5, ['duck', 'funnel'], 'W.J', 'WDW', 'J..'),
  pattern('raiz-doble', 4, 5, ['mixed'], 'WD.', 'J.W', 'WJW'),
  pattern('estrechamiento', 4, 5, ['lane', 'funnel'], 'W.D', 'W.W', 'DW.'),
  pattern('vientre', 5, 4, ['mixed', 'high'], 'J.W', 'WDW', 'W.J'),
  pattern('rafaga-viscosa', 5, 4, ['stairs', 'high'], '.JW', 'W.W', 'W.D')
];

// Enemy markers travel with the layout when a pattern is mirrored. A carry
// row is part of the layout and stays dodgeable when nobody is carried.
const combat = (id, difficulty, enemy, minLevel, tags, ...rows) => ({
  ...pattern(id, difficulty, 6 - Math.floor(difficulty / 2), ['combate-movimiento', ...tags], ...rows),
  enemy, minLevel
});

export const COMBAT_PATTERNS = [
  combat('punos-bajo-techo', 2, 'mauler', 1, ['duck'], 'DJ.', 'E..', '.J.'),
  combat('punos-a-un-lado', 2, 'mauler', 1, ['lane'], 'C..', '.E.', '.D.'),
  combat('punos-salto-tardio', 3, 'mauler', 2, ['crossfire'], 'J..', 'E..', 'J.C'),
  combat('punos-falso-centro', 3, 'mauler', 2, ['jump', 'duck'], '.D.', '.E.', 'J..'),
  combat('punos-callejon', 4, 'mauler', 3, ['crossfire', 'lane'], 'D.C', 'E..', 'JC.'),
  combat('capullo-recarga', 2, 'cocoon', 1, ['window'], 'A.J', '.E.', 'D..'),
  combat('capullo-zanja', 3, 'cocoon', 1, ['lane'], '.C.', 'E..', '..J'),
  combat('capullo-dos-orillas', 3, 'cocoon', 2, ['mixed'], 'D..', '..E', '.C.'),
  combat('capullo-salida-estrecha', 4, 'cocoon', 2, ['lane'], '.CJ', '.E.', 'D..', '..C'),
  combat('capullo-ultima-bala', 4, 'cocoon', 3, ['window', 'mixed'], '.DA', 'J.C', '..E', 'D..'),
  combat('fuego-ventanal', 2, 'ember', 1, ['lane'], 'J..', '.E.', '..C'),
  combat('fuego-lateral', 2, 'ember', 1, ['duck'], '..D', 'E..', 'C..'),
  combat('fuego-cruce', 3, 'ember', 2, ['crossfire'], '..C', '.E.', '.J.'),
  combat('fuego-entre-coches', 4, 'ember', 2, ['lane', 'tool'], 'C.J', '.E.', 'C..', '..D'),
  combat('fuego-dos-salidas', 4, 'ember', 3, ['mixed'], '.D.', 'E..', 'J.C', 'C..'),
  combat('alas-chasis', 3, 'wing', 1, ['carry', 'tool'], '.D.', 'E..', '..C'),
  combat('alas-arco', 3, 'wing', 1, ['carry', 'jump'], 'J..', '.E.', 'C..'),
  combat('alas-paso-estrecho', 4, 'wing', 2, ['carry', 'lane'], '.CJ', '..E', 'C..', '..D'),
  combat('alas-grua', 4, 'wing', 3, ['carry', 'mixed'], 'D.C', 'E..', '..C', 'J..'),
  combat('alas-calle-sin-luz', 5, 'wing', 4, ['carry', 'high', 'tool'], 'CJ.', '.E.', '..C', 'D..')
];

export function mirrored(patterns) {
  return patterns.flatMap(template => [template, {
    ...template, id: `${template.id}-espejo`, baseId: template.id,
    rows: template.rows.map(row => [...row].reverse())
  }]);
}
