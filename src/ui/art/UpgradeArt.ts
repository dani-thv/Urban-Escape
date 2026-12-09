const ICONS = {
  cooldown: ['...aaa...', '..asssa..', '.asssssa.', '.as...sa.', '.as.aaaa.', '.aaaas.sa', '.as...sa.', '.asssssa.', '..aaaaa..'],
  sande: ['..aaa..', '.asasa.', 'aasasaa', '.asasa.', '..sas..', '.asasa.', '..aaa..'],
  mask: ['.aaaaa.', 'as...sa', 'asaaasa', 'as.s.sa', '.asasa.', '..aaa..', '..s.s..'],
  injection: ['......c....', '.....cc....', '....asa....', '...amca....', '..ammsa....',
    '.ammsa.....', '.assa......', '..sa.......', '.c.........'],
  nail: ['.....ssss......', '....smaams.....', '...smaaaaams...', '..smaacaaamms..',
    '.smaacaammmsms.', 'smsmaammmsmmms.', 'smmmmsmsmmmmsg.', '.gmsmmmmmmmsg..',
    '..ggsgggggg....', '....ggggg......'],
  anchor: ['....aa...', '...acca..', '..asssa..', '..aasss..', '....as...', '....as...', '....a....', '....s....'],
  lung: ['....c....', '....c....', '..a.cca..', '.aac.aaa.', '.asc.asa.', 'aas...saa', 'asa...asa', '.ss...ss.'],
  hammer: [
    '.....dddd..',
    '....dhhmmd.',
    '...dhhmmmsd',
    '...dmmsmsd.',
    '....ddwdd..',
    '.....dwd...',
    '....dwb....',
    '...dwb.....',
    '..dwb......',
    '.dwb.......',
    '.dd........'
  ],
  jumpPad: ['.........', '....a....', '...aaa...', '..a.a.a..', '....a....', '.sssssss.', 'saaaaaaas', '.sssssss.'],
  grenade: ['....hh...', '...hd.hg.', '..hhhgg..', '..dmdgd..', '.dmamamd.',
    '.damamad.', '.dmamamd.', '..dmmmd..', '...ddd...'],
  ammo: ['.a.a.a.', '.a.a.a.', '.s.s.s.', '.s.s.s.', '.s.s.s.', 'aaaaaaa', 'sssssss'],
  magazine: [
    '..ddbbbdd..',
    '..dhhchmd..',
    '..dhhcmmd..',
    '..dhccmmd..',
    '..dhccmmd..',
    '..dhccmmd..',
    '.ddhccmmd..',
    '.dhhhhmmd..',
    '.dddddddd..'
  ],
  strength: [
    '......dd...',
    '.....dhhd..',
    '.....dhadd.',
    '....dhahhd.',
    '...dhadssd.',
    '...dkad....',
    '..dhad.....',
    '.ddhad.....',
    'dhhad......',
    '.dhssd.....',
    '..ddd......'
  ],
  cadence: ['...a...', '..a....', '.aaaa..', '..aa...', '..a....', '.a.....', 's......'],
  damage: ['...a...', '..aaa..', '.aaaaa.', '.saaas.', '..aaa..', '..sas..', '..sss..'],
  handling: ['....a..', '...aa..', '..aa...', '.aaaaa.', '.....a.', '..ssss.', '.ss....'],
  reload: [
    '....ddbbbdd..',
    '...ddbbbuudd.',
    '...dhhcmchmd.',
    '...dhhcmchmd.',
    '...dhccmchmd.',
    '...dhccmchmd.',
    '..ddhccmchmd.',
    '..dhccmchmmd.',
    '..dhccmchmmd.',
    '..dhccmmhmmd.',
    '.ddhccmmhmmd.',
    '.dhhhhmmmmmd.',
    '.dddddddddd..'
  ],
  smg: ['..ssaa...', '.aaaaaaaa', 'sssssssss', '..ss.ss..', '.ss..as..', '.....as..', '.....ss..'],
  shotgun: ['.........', '...aaaaaa', '.saaaaaaa', 'sssssssss', '.sss..s..', '.ss......', 'ss.......'],
  stride: ['...aa..', '...as..', '..aas..', '..ass..', '.aassaa', '.aaaaaa', '.ssssss'],
  armor: ['.aaaaa.', 'aasasaa', 'aasasaa', 'aasasaa', '.asasa.', '..asa..', '...a...'],
  fireResistance: ['...a...', '...aa..', '.a.asa.', '.aaassa', 'aassssa', '.aasaa.', '..aaa..'],
  luck: [
    '..ddd....',
    '.daaadd..',
    'daassad..',
    '.ddssddd.',
    'ddwsssaad',
    'dwwssaaad',
    '.dddsddd.',
    '...dsd...',
    '..dsd....'
  ],
  heal: ['.aaaaa.', 'aasasaa', 'asssssa', 'aasasaa', 'aasasaa', '.aaaaa.', '.sssss.'],
  bullets: ['.aaaaa.', 'a.a.a.a', 'a.s.s.a', 'aaaaaaa', 'asssssa', 'aaaaaaa', '.sssss.'],
  respite: ['a......', '.aa....', '..aa...', '...aaaa', '..aa...', '.aa....', 'a......'],
  reroll: ['..aaa..', '.a...a.', 'a....aa', 'a...aaa', 'a......', '.a...a.', '..aaa..'],
  body: [
    '...aaa...', '..aaaaa..', '..asasa..', '...sss...', '..aaaaa..', '.aasaasa.',
    'aasassaaa', 'aasasssaa', 'aasaaasaa', '.asaaasa.', '..aasss..', '..aa.aa..',
    '..aa.aa..', '..aa.aa..', '.aaa.aaa.', '.sss.sss.'
  ]
};

const TOOL_PALETTES: Partial<Record<string, Partial<Record<string, number>>>> = {
  anchor: { a: 0x9b9381, c: 0xb4a998, s: 0x59463e },
  lung: { a: 0x93574b, c: 0xc09277, s: 0x59352e },
  hammer: { d: 0x1b1915, h: 0xc2beb0, m: 0x7b786e, s: 0x4b4942, w: 0x93673f, b: 0x5d3f25 },
  strength: { d: 0x1b1915, h: 0xefe6d4, a: 0xd4c6ab, s: 0x998b73, k: 0x4a2e22 },
  magazine: { b: 0xd4ad6a, d: 0x1e1f21, h: 0xa5a497, c: 0x656965, m: 0x424746 },
  jumpPad: { a: 0x8dbb79, s: 0x355c43 },
  grenade: { h: 0xbdb19a, g: 0xb79356, d: 0x272821, m: 0x545745, a: 0x86876a },
  reload: { b: 0xc8a368, u: 0x956347, d: 0x242527, h: 0xa5a497, c: 0x656965, m: 0x424746 },
  fireResistance: { a: 0xb7754c, s: 0xe1af72 },
  smg: { a: 0x75b5a6, s: 0x386260 },
  shotgun: { a: 0xb5a386, s: 0x725142 },
  nail: { a: 0xbf8b66, c: 0xdfb08c, m: 0x915b3f, s: 0x67402c, g: 0xa57b39 },
  injection: { a: 0x888778, c: 0xc4afa3, m: 0xa45551, s: 0x482e32 },
  luck: { d: 0x1b1915, a: 0x738556, s: 0x4c5738, w: 0x8a6d3f }
};

interface PixelSurface {
  fillStyle(color: number, alpha: number): void;
  fillRect(x: number, y: number, width: number, height: number): void;
}

function drawReloadArrow(g: PixelSurface, x: number, y: number, px: number, alpha: number, elapsedMs: number) {
  const angle = (elapsedMs % 1250) / 1250 * Math.PI * 2 - Math.PI / 3;
  const radiusX = 7.4;
  const radiusY = 7.1;
  const dot = (dx: number, dy: number) => g.fillRect(
    Math.round(x + (Math.round(dx) - 0.5) * px), Math.round(y + (Math.round(dy) - 0.5) * px), px, px
  );
  for (let i = 16; i > 0; i--) {
    const tail = angle - i * 0.085;
    g.fillStyle(0xc39459, alpha * (1 - i / 21));
    dot(Math.cos(tail) * radiusX, Math.sin(tail) * radiusY);
  }
  const tipX = Math.cos(angle) * radiusX;
  const tipY = Math.sin(angle) * radiusY;
  const tangent = Math.atan2(Math.cos(angle) * radiusY, -Math.sin(angle) * radiusX);
  const forwardX = Math.cos(tangent);
  const forwardY = Math.sin(tangent);
  g.fillStyle(0xe1b672, alpha);
  dot(tipX, tipY);
  for (const side of [-1, 1]) {
    dot(tipX - forwardX - side * forwardY * 0.75, tipY - forwardY + side * forwardX * 0.75);
    dot(tipX - forwardX * 2 - side * forwardY * 1.5, tipY - forwardY * 2 + side * forwardX * 1.5);
  }
}

export function drawUpgradeIcon(g: PixelSurface, id: keyof typeof ICONS, centerX: number, centerY: number, size: number, alpha = 1, elapsedMs = 0) {
  const pixels = ICONS[id];
  const pixelSize = id === 'nail' ? Math.max(1, Math.round(size * 0.6))
    : (id === 'reload' || id === 'hammer' || id === 'strength' || id === 'magazine') ? Math.max(1, Math.floor(size * 0.8)) : size;
  const accent = id === 'sande' ? 0x8bae8c : id === 'heal' ? 0xbe806b : 0xc3a376;
  const palette = TOOL_PALETTES[id];
  const left = Math.round(centerX - pixels[0].length * pixelSize / 2);
  const top = Math.round(centerY - pixels.length * pixelSize / 2);
  pixels.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const pixel = row[x];
      if (pixel === '.') continue;
      g.fillStyle(palette?.[pixel] ?? (pixel === 'a' ? accent : 0x5d5348), alpha);
      g.fillRect(left + x * pixelSize, top + y * pixelSize, pixelSize, pixelSize);
    }
  });
  if (id === 'reload') drawReloadArrow(g, centerX, centerY, pixelSize, alpha, elapsedMs);
}
