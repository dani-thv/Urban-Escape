/**
 * Escape LNX - Shared pixel-art icon matrices and renderers for
 * Phaser Graphics (menus, AchievementsScene, AlmanacScene) and
 * HTML5 Canvas (Steam-style achievement toast).
 */

const DEFAULT_PALETTE = {
  a: 0xd6ab68, // amber
  b: 0xfff0d7, // ivory highlight
  s: 0x5d5348, // muted shadow
  d: 0x26211c, // dark ink
  r: 0xcf6353, // rust / blood
  g: 0x8bae8c, // sickly green
  c: 0x75b5a6, // cyan / aquamarine
  f: 0xe38a49, // flame orange
  p: 0x8d5b68, // fleshy purple
  k: 0x0d0b0a  // near black
};

export const PIXEL_ICONS = {
  // Menu & UI
  trophy: {
    rows: [
      '..aaaaaaa..',
      'a.abbbbba.a',
      'a.abaaaba.a',
      '.aabaaabaa.',
      '..aaaaaaa..',
      '...aaaaa...',
      '....aaa....',
      '...ssass...',
      '..sssssss..'
    ],
    palette: { a: 0xd6ab68, b: 0xfff0d7, s: 0x826234 }
  },
  book: {
    rows: [
      '.ssssssss..',
      'sbbbbbbbbs.',
      'sbaaaaaabs.',
      'sbaabaaabs.',
      'sbaaaaaabs.',
      'sbbbbbbbbs.',
      'sdddddddds.',
      'sbbbbbbbbs.',
      '.ssssssss..'
    ],
    palette: { s: 0x6b4735, a: 0xd6ab68, b: 0xc3ac87, d: 0x3b261c }
  },
  secret: {
    rows: [
      '..aaaaa..',
      '.aa...aa.',
      'aa.....aa',
      '......aa.',
      '....aaa..',
      '....aa...',
      '.........',
      '....aa...',
      '....aa...'
    ],
    palette: { a: 0xaaa294 }
  },

  // Deaths & LNX
  skull: {
    rows: [
      '..bbbbb..',
      '.bbbbbbb.',
      'bbbbbbbbb',
      'bkkbbbkkb',
      'bkkbbbkkb',
      '.bbbkbkb.',
      '..bbbbb..',
      '..s.s.s..',
      '..sssss..'
    ],
    palette: { b: 0xd8cdb8, k: 0x120f0e, s: 0x8e8473 }
  },
  skullGold: {
    rows: [
      '..aaaaa..',
      '.abbbbba.',
      'abbbbbbba',
      'akkbbbkka',
      'akkbbbkka',
      '.abbkbka.',
      '..aaaaa..',
      '..s.a.s..',
      '..sssss..'
    ],
    palette: { a: 0xd6ab68, b: 0xfff0d7, k: 0x1a120a, s: 0x8c6832 }
  },
  lnx: {
    rows: [
      '...kkkkk...',
      '..kkkkkkk..',
      '.kkkkkkkkk.',
      '.kkekkkekk.',
      '.kkkkkkkkk.',
      '..kkkkkkk..',
      '.kkskkkskk.',
      'kkkkkkkkkkk',
      'k.kk.k.kk.k'
    ],
    palette: { k: 0x090808, s: 0x1c1816, e: 0xd6ab68 }
  },

  // Aliens
  mauler: {
    rows: [
      '...ppppp...',
      '..ppkkppp..',
      'pp.ppppp.pp',
      'ppp.ppp.ppp',
      'ppp.ppp.ppp',
      'pp..ppp..pp',
      '....p.p....',
      '...pp.pp...',
      '...ss.ss...'
    ],
    palette: { p: 0x7c534a, k: 0x261716, s: 0x452d28 }
  },
  cocoon: {
    rows: [
      '....sss....',
      '...sppps...',
      '..spprpps..',
      '.spprrrpps.',
      '.spprkrpps.',
      '.spprrrpps.',
      '..spprpps..',
      '...sppps...',
      '..ss...ss..'
    ],
    palette: { s: 0x4e3b34, p: 0x826051, r: 0xb55346, k: 0x1c0c0c }
  },
  ember: {
    rows: [
      '....f....',
      '...fbf...',
      '..ffbff..',
      '.rfbbffr.',
      '.rffkffr.',
      '..rfffr..',
      '..srrrs..',
      '...s.s...',
      '..ss.ss..'
    ],
    palette: { f: 0xe38a49, b: 0xffe09c, r: 0xb8462c, k: 0x240f0c, s: 0x4b2f28 }
  },
  fire: {
    rows: [
      '....f....',
      '...ff....',
      '..f.ff...',
      '.ffbf.f..',
      '.ffbbff..',
      'rffbbffr.',
      'rffbbffr.',
      '.rrffrr..',
      '..rrrr...'
    ],
    palette: { f: 0xe38a49, b: 0xfff0c2, r: 0xb5442b }
  },
  wing: {
    rows: [
      'ss.....ss',
      'sss...sss',
      '.sssppss.',
      '..spkeps.',
      '...spps..',
      '..ss..ss.',
      '.s......s',
      '.........',
      '.........'
    ],
    palette: { s: 0x4a4341, p: 0x7d655b, k: 0x1a1312, e: 0xe68b67 }
  },

  // Boss
  homunculus: {
    rows: [
      '..sssssss..',
      '.sbbsssbb..',
      'sbebbsbbebs',
      'sbbbbbbbbbs',
      '.sbtottots.',
      'ssbtoooobss',
      'sbbbsbobbbb',
      '.ssbbbbsss.',
      '..sssssss..'
    ],
    palette: { s: 0x2c1b1c, b: 0x7a463d, e: 0xf08b69, t: 0xcbb092, o: 0x0e090a }
  },
  acid: {
    rows: [
      '....g....',
      '...ggg...',
      '..ggbgg..',
      '..ggggg..',
      '.gggbggg.',
      '.ggggggg.',
      '..ggggg..',
      '.ssgggss.',
      'sssssssss'
    ],
    palette: { g: 0x8ebc46, b: 0xd9ef8b, s: 0x4b6327 }
  },

  // Obstacles
  car: {
    rows: [
      '.........',
      '..sssss..',
      '.scccccs.',
      'sssssssss',
      'saaaaaaas',
      'sbbsssbbs',
      'sssssssss',
      '.kk...kk.',
      '.kk...kk.'
    ],
    palette: { s: 0x62574c, a: 0x8a5244, c: 0x89a09a, b: 0xd6ab68, k: 0x181615 }
  },
  barrier: {
    rows: [
      '.........',
      '.........',
      'aakaaakaa',
      'kaakaaaka',
      'aakaaakaa',
      '.s.....s.',
      '.s.....s.',
      'sss...sss',
      '.........'
    ],
    palette: { a: 0xd6ab68, k: 0x26201a, s: 0x7c7468 }
  },
  stand: {
    rows: [
      'rrrrrrrrr',
      'rbrbrbrbr',
      'rbrbrbrbr',
      '.s.....s.',
      '.s.....s.',
      '.s.....s.',
      '.sssssss.',
      '.s.....s.',
      '.s.....s.'
    ],
    palette: { r: 0x9e4b3c, b: 0xd6c4a8, s: 0x61564b }
  },
  scrap: {
    rows: [
      '..w...i..',
      '.ww..iii.',
      'wwwwwiiis',
      'w.w.wiiss',
      'wwwwwwsss',
      'swwwwwsss',
      'ssmmmmmss',
      'mmmmmmmmm',
      '.........'
    ],
    palette: { w: 0x8a6547, i: 0x6f736a, s: 0x4d4941, m: 0x322f2b }
  },
  fissure: {
    rows: [
      '....k....',
      '...kkp...',
      '..pkk....',
      '...kkk...',
      '..kkkp...',
      '.pkkk....',
      '..kkkk...',
      '...kkk...',
      '....k....'
    ],
    palette: { k: 0x130e0d, p: 0x8f4e42 }
  },
  hole: {
    rows: [
      '..sssss..',
      '.skkkkks.',
      'skkkkkkks',
      'skkdddkks',
      'skkdddkks',
      'skkkkkkks',
      '.skkkkks.',
      '..sssss..',
      '.........'
    ],
    palette: { s: 0x6f6152, k: 0x0b0909, d: 0x291a18 }
  },

  // Items & Weapons
  heal: {
    rows: [
      '...sss...',
      '..sbbbs..',
      '..srrrs..',
      '..sbrbs..',
      '..srrrs..',
      '..srrrs..',
      '..sbbbs..',
      '...sss...',
      '.........'
    ],
    palette: { s: 0x5c4f46, b: 0xfff0d7, r: 0xbe6353 }
  },
  ammo: {
    rows: [
      '.aaaaaaa.',
      'abbbbbbba',
      'asssssssa',
      'as.a.a.sa',
      'as.s.s.sa',
      'asssssssa',
      'aaaaaaaaa',
      '.sssssss.',
      '.........'
    ],
    palette: { a: 0x7c7a56, b: 0xbcb585, s: 0x444332 }
  },
  shortcut: {
    rows: [
      '....c....',
      '...ccc...',
      '..ccbcc..',
      '.cc.c.cc.',
      '....c....',
      '..ccbcc..',
      '.cc.c.cc.',
      '....c....',
      '.........'
    ],
    palette: { c: 0x75b5a6, b: 0xdff5ee }
  },
  pistol: {
    rows: [
      '.........',
      '.bbbbbbb.',
      '.sssssssb',
      '.sssssss.',
      '..ss.s...',
      '..ss.....',
      '.ss......',
      '.ss......',
      '.........'
    ],
    palette: { b: 0xa9a496, s: 0x58554d }
  },
  goldenPistol: {
    rows: [
      '....b....',
      '.aaaaaaa.',
      '.abbbbbb.',
      '.aaaaaaa.',
      '..aa.s...',
      '..aa.....',
      '.as......',
      '.as......',
      '.........'
    ],
    palette: { a: 0xd6ab68, b: 0xfff0b8, s: 0x8a6429 }
  },
  smg: {
    rows: [
      '..ssaa...',
      '.aaaaaaaa',
      'sssssssss',
      '..ss.ss..',
      '.ss..as..',
      '.....as..',
      '.....ss..',
      '.........',
      '.........'
    ],
    palette: { a: 0x75b5a6, s: 0x386260 }
  },
  shotgun: {
    rows: [
      '.........',
      '...aaaaaa',
      '.saaaaaaa',
      'sssssssss',
      '.sss..s..',
      '.ss......',
      'ss.......',
      '.........',
      '.........'
    ],
    palette: { a: 0xb5a386, s: 0x725142 }
  },

  // Tools
  sande: {
    rows: [
      '..aaa..',
      '.asasa.',
      'aasasaa',
      '.asasa.',
      '..sas..',
      '.asasa.',
      '..aaa..'
    ],
    palette: { a: 0x8bae8c, s: 0x455c48 }
  },
  mask: {
    rows: [
      '.aaaaa.',
      'as...sa',
      'asaaasa',
      'as.s.sa',
      '.asasa.',
      '..aaa..',
      '..s.s..'
    ],
    palette: { a: 0xc3a376, s: 0x5d5348 }
  },
  injection: {
    rows: [
      '......c..',
      '.....cc..',
      '....asa..',
      '...amca..',
      '..ammsa..',
      '.ammsa...',
      '.assa....',
      '..sa.....',
      '.c.......'
    ],
    palette: { a: 0x888778, c: 0xc4afa3, m: 0xa45551, s: 0x482e32 }
  },
  nail: {
    rows: [
      '...sss...',
      '..smaas..',
      '.smaaaas.',
      '.smcaams.',
      '.smmmmsg.',
      '..gmmmg..',
      '...ggg...',
      '.........',
      '.........'
    ],
    palette: { a: 0xbf8b66, c: 0xdfb08c, m: 0x915b3f, s: 0x67402c, g: 0xa57b39 }
  },
  anchor: {
    rows: [
      '....aa...',
      '...acca..',
      '..asssa..',
      '..aasss..',
      '....as...',
      '....as...',
      '....a....',
      '....s....',
      '.........'
    ],
    palette: { a: 0x9b9381, c: 0xb4a998, s: 0x59463e }
  },
  lung: {
    rows: [
      '....c....',
      '....c....',
      '..a.cca..',
      '.aac.aaa.',
      '.asc.asa.',
      'aas...saa',
      'asa...asa',
      '.ss...ss.',
      '.........'
    ],
    palette: { a: 0x93574b, c: 0xc09277, s: 0x59352e }
  },
  hammer: {
    rows: [
      '.......a.',
      '..aaa.ass',
      '.accaaaa.',
      'aascsa.a.',
      'aaassa...',
      '..as.....',
      '.as......',
      'as.......',
      '.........'
    ],
    palette: { a: 0x786c5d, c: 0xb6b2a2, s: 0x4b443a }
  },
  jumpPad: {
    rows: [
      '....a....',
      '...aaa...',
      '..a.a.a..',
      '....a....',
      '.........',
      '.sssssss.',
      'saaaaaaas',
      '.sssssss.',
      '.........'
    ],
    palette: { a: 0x8dbb79, s: 0x355c43 }
  },
  grenade: {
    rows: [
      '....hh...',
      '...hd.hg.',
      '..hhhgg..',
      '..dmdgd..',
      '.dmamamd.',
      '.damamad.',
      '.dmamamd.',
      '..dmmmd..',
      '...ddd...'
    ],
    palette: { h: 0xbdb19a, g: 0xb79356, d: 0x272821, m: 0x545745, a: 0x86876a }
  },

  // Progress / Luck / Challenges / Easter eggs
  distance: {
    rows: [
      '....b....',
      '...bab...',
      '..baaab..',
      '..a...a..',
      '.a..b..a.',
      '.a.....a.',
      'a...b...a',
      'a.......a',
      'sssssssss'
    ],
    palette: { a: 0x8e8677, b: 0xd6ab68, s: 0x4d473e }
  },
  crown: {
    rows: [
      '.........',
      'a...a...a',
      'aa.aaa.aa',
      'abaaaaaba',
      'aaaaaaaaa',
      'aaraaaraa',
      'aaaaaaaaa',
      '.sssssss.',
      '.........'
    ],
    palette: { a: 0xd6ab68, b: 0xfff0d7, r: 0xcf6353, s: 0x8c6832 }
  },
  clover: {
    rows: [
      '..gg.gg..',
      '.ggggggg.',
      '..ggbgg..',
      'ggggbgggg',
      'ggggbgggg',
      '..ggbgg..',
      '.ggggggg.',
      '..gg.gg..',
      '....s....'
    ],
    palette: { g: 0x6ea868, b: 0xb8e0a4, s: 0x3c693a }
  },
  heart1: {
    rows: [
      '.rr...rr.',
      'rrrr.rrrr',
      'rrbrrrrrr',
      'rrrrrrrrr',
      '.rrrrrrr.',
      '..rrrrr..',
      '...rrr...',
      '....r....',
      '.........'
    ],
    palette: { r: 0xb84646, b: 0xf0a8a0 }
  },
  cards: {
    rows: [
      '.aaaaa...',
      '.abbaa...',
      '.abaaab..',
      '.abaaab..',
      '.aaaaab..',
      '...bbbb..',
      '...babb..',
      '...bbbb..',
      '.........'
    ],
    palette: { a: 0xd6ab68, b: 0xfff0d7 }
  },
  reroll: {
    rows: [
      '..aaaaa..',
      '.aa...aa.',
      'aa....aaa',
      'aa...aaaa',
      'aa.......',
      '.aa...aa.',
      '..aaaaa..',
      '.........',
      '.........'
    ],
    palette: { a: 0xd6ab68 }
  },
  clock: {
    rows: [
      '..aaaaa..',
      '.asssssa.',
      'ass.b.ssa',
      'ass.b.ssa',
      'ass.bbbsa',
      'assss.ssa',
      '.asssssa.',
      '..aaaaa..',
      '.........'
    ],
    palette: { a: 0xd6ab68, b: 0xfff0d7, s: 0x363029 }
  },
  toolbox: {
    rows: [
      '...sss...',
      '..s...s..',
      'rrrrrrrrr',
      'rbbbbbbbr',
      'rrrraarrr',
      'rrrrrrrrr',
      'rrrrrrrrr',
      '.sssssss.',
      '.........'
    ],
    palette: { r: 0x9c4d3e, b: 0xd6ab68, a: 0xfff0d7, s: 0x4b352d }
  },
  star: {
    rows: [
      '....a....',
      '....a....',
      '...aba...',
      'aaabbbaaa',
      '.aabbbba.',
      '..aabaa..',
      '..aa.aa..',
      '.aa...aa.',
      '.........'
    ],
    palette: { a: 0xd6ab68, b: 0xfff0d7 }
  },
  pacifist: {
    rows: [
      '..aaaaa..',
      '.aa.a.aa.',
      'aa..a..aa',
      'aa..a..aa',
      'aa.aaa.aa',
      'aaa.a.aaa',
      '.aa.a.aa.',
      '..aaaaa..',
      '.........'
    ],
    palette: { a: 0x8bae8c }
  },
  ladder: {
    rows: [
      '.s.....s.',
      '.saaaaas.',
      '.s.....s.',
      '.saaaaas.',
      '.s.....s.',
      '.saaaaas.',
      '.s.....s.',
      '.saaaaas.',
      '.s.....s.'
    ],
    palette: { s: 0x6b4b34, a: 0xd6ab68 }
  },
  run: {
    rows: [
      '.....aa..',
      '.....aa..',
      '...aaaa..',
      '..aa.aa..',
      '....aa...',
      '...aaaa..',
      '..aa..aa.',
      '.aa....a.',
      '.........'
    ],
    palette: { a: 0xd6ab68 }
  }
};

/**
 * Draws a pixel-art icon centered at (cx, cy) into a Phaser Graphics object.
 * @param {Phaser.GameObjects.Graphics} g
 * @param {string} iconId
 * @param {number} cx
 * @param {number} cy
 * @param {number} pixelSize
 * @param {{ alpha?: number, silhouette?: boolean, silhouetteColor?: number }} opts
 */
export function drawPixelIcon(g, iconId, cx, cy, pixelSize = 4, opts = {}) {
  const icon = PIXEL_ICONS[iconId] || PIXEL_ICONS.secret;
  const rows = icon.rows;
  const palette = icon.palette || DEFAULT_PALETTE;
  const alpha = opts.alpha ?? 1;
  const silhouette = Boolean(opts.silhouette);
  const silhouetteColor = opts.silhouetteColor ?? 0x4a453e;
  const w = rows[0].length * pixelSize;
  const h = rows.length * pixelSize;
  const left = Math.round(cx - w / 2);
  const top = Math.round(cy - h / 2);

  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = silhouette ? silhouetteColor : (palette[ch] ?? DEFAULT_PALETTE[ch] ?? 0xd6ab68);
      g.fillStyle(color, alpha);
      g.fillRect(left + x * pixelSize, top + y * pixelSize, pixelSize, pixelSize);
    }
  }
}

/**
 * Renders a pixel-art icon onto an HTML5 <canvas> with crisp pixelated scaling.
 * @param {HTMLCanvasElement} canvas
 * @param {string} iconId
 * @param {number} scale
 */
export function renderPixelIconToCanvas(canvas, iconId, scale = 4) {
  const icon = PIXEL_ICONS[iconId] || PIXEL_ICONS.trophy;
  const rows = icon.rows;
  const palette = icon.palette || DEFAULT_PALETTE;
  const cols = rows[0].length;
  const height = rows.length;
  canvas.width = cols * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < height; y++) {
    const row = rows[y];
    for (let x = 0; x < cols; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const hex = palette[ch] ?? DEFAULT_PALETTE[ch] ?? 0xd6ab68;
      ctx.fillStyle = '#' + hex.toString(16).padStart(6, '0');
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
}
