// The hands shift with the magazine as it snaps upward.
const RELOAD_FRAMES = [
  [
    '......bb.....', '..v..hbch....', '.vv..chhc..v.', '.....chcc..vv',
    '...k.chcc.k..', '..kkkchcckkk.', '.kksschcsskk.', '.kkssccccssk.',
    'kkss.hhhhhssk', 'kss..ccccc.ss', 'ss.........ss'
  ],
  [
    '.............', '....v........', '...v..bb...v.', '.....hbch.vv.',
    '..k..chhc....', '.kkk.chcc.k..', '.kkkschcckkk.', 'kkssschcsskk.',
    'kss..ccccsskk', 'ss...hhhhhssk', '.....ccccc.ss'
  ]
];

const ICONS = {
  sande: ['..aaa..', '.asasa.', 'aasasaa', '.asasa.', '..sas..', '.asasa.', '..aaa..'],
  mask: ['.aaaaa.', 'as...sa', 'asaaasa', 'as.s.sa', '.asasa.', '..aaa..', '..s.s..'],
  injection: ['......c....', '.....cc....', '....asa....', '...amca....', '..ammsa....',
    '.ammsa.....', '.assa......', '..sa.......', '.c.........'],
  nail: ['.....ssss......', '....smaams.....', '...smaaaaams...', '..smaacaaamms..',
    '.smaacaammmsms.', 'smsmaammmsmmms.', 'smmmmsmsmmmmsg.', '.gmsmmmmmmmsg..',
    '..ggsgggggg....', '....ggggg......'],
  ammo: ['.a.a.a.', '.a.a.a.', '.s.s.s.', '.s.s.s.', '.s.s.s.', 'aaaaaaa', 'sssssss'],
  cadence: ['...a...', '..a....', '.aaaa..', '..aa...', '..a....', '.a.....', 's......'],
  damage: ['...a...', '..aaa..', '.aaaaa.', '.saaas.', '..aaa..', '..sas..', '..sss..'],
  handling: ['....a..', '...aa..', '..aa...', '.aaaaa.', '.....a.', '..ssss.', '.ss....'],
  smg: ['..ssaa...', '.aaaaaaaa', 'sssssssss', '..ss.ss..', '.ss..as..', '.....as..', '.....ss..'],
  shotgun: ['.........', '...aaaaaa', '.saaaaaaa', 'sssssssss', '.sss..s..', '.ss......', 'ss.......'],
  stride: ['...aa..', '...as..', '..aas..', '..ass..', '.aassaa', '.aaaaaa', '.ssssss'],
  armor: ['.aaaaa.', 'aasasaa', 'aasasaa', 'aasasaa', '.asasa.', '..asa..', '...a...'],
  luck: ['.aaaaa.', 'aaaaaaa', 'aasasaa', 'aaasaaa', 'aasasaa', 'aaaaaaa', '.sssss.'],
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

const TOOL_PALETTES = {
  reload: { b: 0xc3a376, h: 0xa9aa99, c: 0x525650, k: 0x926953, s: 0x654737, v: 0x8f8272 },
  smg: { a: 0x75b5a6, s: 0x386260 },
  shotgun: { a: 0xb5a386, s: 0x725142 },
  nail: { a: 0xbf8b66, c: 0xdfb08c, m: 0x915b3f, s: 0x67402c, g: 0xa57b39 },
  injection: { a: 0x888778, c: 0xc4afa3, m: 0xa45551, s: 0x482e32 }
};

export function drawUpgradeIcon(g, id, centerX, centerY, size, alpha = 1, elapsedMs = 0) {
  const pixels = id === 'reload' ? RELOAD_FRAMES[Math.floor(elapsedMs / 160) % RELOAD_FRAMES.length] : ICONS[id];
  const accent = id === 'sande' ? 0x8bae8c : id === 'heal' ? 0xbe806b : 0xc3a376;
  const palette = TOOL_PALETTES[id];
  const left = Math.round(centerX - pixels[0].length * size / 2);
  const top = Math.round(centerY - pixels.length * size / 2);
  pixels.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const pixel = row[x];
      if (pixel === '.') continue;
      g.fillStyle(palette?.[pixel] ?? (pixel === 'a' ? accent : 0x5d5348), alpha);
      g.fillRect(left + x * size, top + y * size, size, size);
    }
  });
}
