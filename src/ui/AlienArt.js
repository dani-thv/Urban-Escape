const SPRITES = {
  mauler: [
    '..dd...............', '.dbbd......ddd.....', 'dbhhbdd..ddbhbd....',
    'dhbbbhbdbhhbebd.dd.', 'dbbbhbbbbdbbbdddbd.', 'dbhrbbbddtttddbbbd.',
    'dbbbdddbrrdddbhhbd.', '.dhbddbhrbbbdbbbbd.', '.dbbddbbrbbddbbbd..',
    'dbbbdddbhbdddbrhd..', 'dhbbd.dbhbd.dbbbd..', 'dbbbd.dbbbd.dbbbd..',
    'dbhrddbrbdbddbhbbd.', 'drrdddbb.ddddbbbhd.', 'dhd...dbh.d..dhbrd.',
    'dd....db..d..dhdhd.', '.....ddd.ddd..d.d..'
  ],
  cocoon: [
    '.....d..ddd........', '.....b.dbhbd.d.....', '.....dbhthbbdd.....',
    '.....debdebedbd....', '....dhbddddbbbd....', '....dbttdttdbbd....',
    '...dbbdddddbbbbd...', '..dbbbdbrbbdbbbbd..', '.dbbbdbrrrbbdbbbbd.',
    '.dbbdbrrhrrbbdbbbd.', '..dbdbbrrrbdbdbbd..', '...dbdbbrbd.bdbd...',
    '...dbbddbdddbbd....', '..dbb..dbd..bbbd...', '.dbd..dbbbd..dbbd..',
    'ddd..ddddddd..dddd.'
  ],
  ember: [
    '........d....d.....', '......ddbd..dbd....', '.....dbhbbddbd.....',
    '.....dbhdbdbd......', '....dbedebrbd......', '.....ddbdbbdd......',
    '..d...dbdbbd....d..', '.dbbddbderhddd.dbd.', 'dbdrdbtrrebdhbdbbd.',
    'dbhd.dbteeeddbbdd..', '.dbd.dbrrrbddbdbd..', '..dbddhtrbd..dbhd..',
    '..dbd.dbbbdd..dbd..', '..dd.ddbrbb...ddd..', '.....dbd.dbd.......',
    '....dbd..dbdd......', '...ddd....dddd.....'
  ],
  wing: [
    '.......d...d.......', '.......dbdbd.......', '......dbhehbd......',
    '......debbedd......', '.......dtdtd.......', '......dbtdbd.......',
    '.....dbbrbbbd......', '......dbrrhd.......', '.......dbbd........',
    '.......d.bdd.......', '......db..dbd......', '.....dbd...dbd.....',
    '....dd.d...d.dd....'
  ]
};

const COLORS = {
  mauler: { d: 0x151116, b: 0x503633, h: 0x795447, r: 0x692e34, e: 0xca7662, t: 0xa68b71 },
  cocoon: { d: 0x151415, b: 0x393830, h: 0x777060, r: 0x5c4844, e: 0xbb9362, t: 0xae9a80 },
  ember: { d: 0x1c1314, b: 0x4b3733, h: 0x716053, r: 0xa34b32, e: 0xdc9154, t: 0x8e6d52 },
  wing: { d: 0x141318, b: 0x3a323d, h: 0x60525d, r: 0x755659, e: 0xbf7468, t: 0x998780 }
};

const HIT_COLORS = { d: 0x401821, b: 0xa63539, h: 0xe97765, r: 0xb04546, e: 0xffae89, t: 0xf29375 };

export function drawAlien(g, id, x, bottom, px, age, alpha = 1, attack = 0, hit = false) {
  const pattern = SPRITES[id];
  const palette = hit ? HIT_COLORS : COLORS[id];
  const left = Math.round(x - 9.5 * px);
  const top = Math.round(bottom - pattern.length * px);
  if (id === 'wing') {
    const flap = Math.round(Math.sin(age * 15) * 4);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const y = top + (6 - i * (1.05 + flap * 0.23) + attack * i * 0.45 + side * i * 0.12) * px;
        const span = Math.max(1, 8 - Math.floor(i * 0.4) - i % 4);
        const xWing = x + (3 + i) * side * px - (side < 0 ? px : 0);
        g.fillStyle(palette.d, alpha).fillRect(Math.round(xWing), Math.round(y), px, span * px);
        g.fillStyle(i % 4 === 1 ? palette.h : palette.b, alpha)
          .fillRect(Math.round(xWing), Math.round(y + px), px, Math.max(px, (span - 2) * px));
      }
    }
  }
  for (let row = 0; row < pattern.length; row++) {
    for (let column = 0; column < pattern[row].length; column++) {
      const pixel = pattern[row][column];
      if (pixel === '.') continue;
      const swing = id === 'mauler' && (column < 5 || column > 13)
        ? Math.round(Math.sin(age * 4 + column * 0.16) - attack * 4) * px : 0;
      g.fillStyle(palette[pixel], alpha).fillRect(left + column * px, top + row * px + swing, px, px);
    }
  }
}

export function drawMaulerFist(g, sx, sy, x, y, px, side, alpha = 1) {
  const length = Math.hypot(x - sx, y - sy);
  const steps = Math.min(44, Math.max(1, Math.ceil(length / px)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = px * (1.4 + t * 2);
    const ax = Math.round(sx + (x - sx) * t + side * Math.sin(t * Math.PI) * px * 2);
    const ay = Math.round(sy + (y - sy) * t);
    g.fillStyle(0x26171a, alpha).fillRect(ax - w, ay - w, w * 2 + 1, w * 2 + 1);
    g.fillStyle(i % 6 < 3 ? 0x65413b : 0x4e302f, alpha).fillRect(ax - w + 2, ay - w + 2, w * 2 - 2, w * 1.5);
  }
  const outline = ['.dddddd.', 'dhhbhhbd', 'dbbbbbbd', 'drddrbbd', '.drrbdd.', '..dddd..'];
  const tones = { d: 0x2b191b, h: 0x9d6b55, b: 0x6c453a, r: 0x873a40 };
  outline.forEach((row, i) => [...row].forEach((key, j) => {
    if (key !== '.') g.fillStyle(tones[key], alpha).fillRect(
      Math.round(x + (j - 3.5) * px), Math.round(y + (i - 2.5) * px), px, px);
  }));
}

export function drawWingTalons(g, w, h, age, grip) {
  const px = Math.max(3, Math.round(h / 92));
  for (const side of [-1, 1]) {
    for (let toe = 0; toe < 3; toe++) {
      for (let segment = 0; segment < 19; segment++) {
        const t = segment / 18;
        const x = w * (side === -1 ? 0.11 : 0.89) + side * (-t * w * (0.13 + grip * 0.16) + toe * px * 4);
        const y = h * (-0.15 + (0.48 + grip * 0.24 - toe * 0.09) * t) +
          Math.sin(age * 13 + toe + t * 5) * px * 2;
        const size = px * (t < 0.8 ? 4 : 2);
        g.fillStyle(t > 0.85 ? 0x927d70 : segment % 4 === 0 ? 0x65515c : 0x302630, 0.96)
          .fillRect(Math.round(x / px) * px, Math.round(y / px) * px, size, size);
      }
    }
  }
}

export function drawFire(g, x, y, px, age, alpha = 1) {
  const flicker = Math.floor(age * 15) % 3;
  g.fillStyle(0x522a24, alpha).fillRect(x - 3 * px, y - 2 * px, 6 * px, 5 * px);
  g.fillStyle(0x975038, alpha).fillRect(x - 2 * px, y - (3 + flicker) * px, 4 * px, (5 + flicker) * px);
  g.fillStyle(0xcc7547, alpha).fillRect(x - px, y - 2 * px, 3 * px, 4 * px);
  g.fillStyle(0xe2aa6e, alpha).fillRect(x - px, y - px, 2 * px, 2 * px);
}

export function drawAlienGrip(g, id, width, height, age, closure, alpha = 1, hit = false) {
  const { d, b, h, r } = hit ? HIT_COLORS : COLORS[id];
  const px = Math.max(3, Math.round(height / 105));
  for (const side of [-1, 1]) {
    for (let digit = 0; digit < 3; digit++) {
      const reach = Math.floor(width * (0.15 + closure * 0.32 - digit * 0.025) / px);
      for (let i = 0; i < reach; i++) {
        const t = i / reach;
        const x = side === -1 ? i * px : width - (i + 1) * px;
        const arc = Math.sin(t * 2.6 + age * 3 + digit) * 0.07;
        const y = Math.round(height * (0.21 + digit * 0.24 + arc + t * (0.07 - digit * 0.04)) / px) * px;
        const bulk = Math.ceil((5.5 + closure * 4) * (1 - t * 0.76)) * px;
        g.fillStyle(d, alpha).fillRect(x, y, px, bulk + px * 2);
        g.fillStyle(b, alpha).fillRect(x, y + px, px, bulk);
        g.fillStyle(i % 5 < 3 ? h : r, alpha * 0.71).fillRect(x, y + px, px, px);
      }
    }
  }
}
