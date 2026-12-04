// Each character is a lane, from left to right. Pickups occupy clear lanes.
export const CELLS = {
  '.': 'clear', C: 'car', J: 'jump', D: 'duck', F: 'fissure', H: 'hole',
  W: 'wall', M: 'metal', B: 'fragile', A: 'ammo', V: 'heal'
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
  pattern('contramano', 5, 4, ['mixed'], 'DCC', 'F.C', 'CCJ')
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
  pattern('nudo', 5, 4, ['mixed'], 'WJD', 'WDW', 'DJW')
];
