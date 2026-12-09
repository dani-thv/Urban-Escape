import type { RunUpgrades, ToolId } from '@systems/progression/RunUpgrades';
import {
  BOTTOM_COLORS,
  COAT_STYLES,
  HAIR_COLORS,
  PlayerProfile,
  SHIRT_COLORS,
  SKIN_TONES,
  type HairStyleId,
  type HeadgearId,
  type SurvivorAppearance
} from '@systems/progression/PlayerProfile';

const C = {
  ink: 0x120f0e,
  skinD: 0x3b261f,
  skinS: 0x5c3e32,
  skinA: 0x825d4c,
  skinK: 0xa67e68,
  hairD: 0x181412,
  hairM: 0x2b241f,
  hairH: 0x42382f,
  coatD: 0x1d1a16,
  coatM: 0x332e26,
  coatH: 0x4c4437,
  coatL: 0x5e5445,
  shirtD: 0x26221e,
  shirtM: 0x3f3830,
  shirtH: 0x544b40,
  pantD: 0x181613,
  pantM: 0x2b2722,
  pantH: 0x3e3931,
  bootD: 0x151311,
  bootM: 0x2d2822,
  bootH: 0x4d4438,
  bloodD: 0x4d0a0e,
  bloodM: 0x8f1820,
  bloodH: 0xcf3038,
  boneS: 0x998c74,
  boneH: 0xd4c7ad,
  steelD: 0x333630,
  steelM: 0x64675c,
  steelH: 0xa6a999,
  exoGlow: 0x7fb588,
  exoCore: 0xbfe3c4,
  padG: 0x48704d,
  padH: 0x7ca87e,
  mudD: 0x332417,
  mudM: 0x5c4228,
  brass: 0xc29e5c
};

const PALETTE: Record<string, number> = {
  k: C.ink,
  h: C.hairD,
  H: C.hairM,
  g: C.hairH,
  d: C.skinD,
  s: C.skinS,
  a: C.skinA,
  K: C.skinK,
  c: C.coatD,
  C: C.coatM,
  l: C.coatH,
  L: C.coatL,
  t: C.shirtD,
  T: C.shirtM,
  u: C.shirtH,
  p: C.pantD,
  P: C.pantM,
  q: C.pantH,
  b: C.bootD,
  B: C.bootM,
  o: C.bootH,
  y: C.brass,
  // Weapon & held-item tones
  w: 0x543522, // dark wood
  W: 0x7d5034, // mid wood
  v: 0xa6704c, // wood highlight
  m: C.steelD, // dark steel
  M: C.steelM, // mid steel
  S: C.steelH, // bright steel
  G: 0x42523b, // grenade dark olive
  E: 0x6c8061, // grenade highlight olive
  z: 0x214f4b, // uzi dark teal
  Z: 0x377e77, // uzi mid teal
  A: 0x7cbbb0, // uzi highlight aqua
  r: C.bloodM, // dried blood on hammer
  R: C.bloodD  // dark blood
};

// Contoured hand-crafted pixel-art grids for all 5 held items (zero boxy rectangles!)
const GRENADE_GRID = [
  '....kkk....',
  '...kMyyk...',
  '..kkmMkk...',
  '.kkGEEGGk..',
  'kGEEkGEGGk.',
  'kGEkGGkGGk.',
  'kGGkGGkGGk.',
  '.kGGGGGGk..',
  '..kGGGGk...',
  '...kkkk....'
];

const HAMMER_GRID = [
  '..kkkkkkkkkkkkkk..',
  '.kSSMMMMMMMMMMSSk.',
  'kSMMMMMMMMMMMMMMSk',
  'kSMmmRrmmmmrmmmMSk',
  'kSMmmmrmmmmrmmmMSk',
  '.kSmmmmmMMmmmmmSk.',
  '..kkkkkkMMkkkkkk..',
  '.......kvwk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvWk.......',
  '.......kvwk.......',
  '......kkWWkk......',
  '......kwwwwk......',
  '.......kkkk.......'
];

const SHOTGUN_GRID = [
  '..kkk.....',
  '.kvwWk....',
  '.kvWWk....',
  '..kvWwk...',
  '..kkWWk...',
  '...kmmkk..',
  '...kmMyk..',
  '...kmMmk..',
  '..kkwWkk..',
  '..kvWSMk..',
  '..kvWSMk..',
  '..kwWSMk..',
  '..kkSMMk..',
  '...kSMMk..',
  '...kSMMk..',
  '...kSMMk..',
  '...kSMMk..',
  '...kSMMk..',
  '...kmmmk..',
  '....kkk...'
];

const SMG_GRID = [
  '..kkk.........',
  '.kmmmk........',
  '.kAAZkk.......',
  '.kAAZZkkkkkk..',
  '.kAAZZkMMSSk..',
  'kkAAZZkmmmmk..',
  'kAAAZzkkkkkk..',
  'kkAAZzkk......',
  '.kAAZzk.......',
  '.kAAZzk.......',
  '.kAzZzk.......',
  '.kAAZzk.......',
  '..kzzk........',
  '..kmmk........',
  '..kMmk........',
  '...kk.........'
];

const PISTOL_GRID = [
  '.kkk.....',
  'kvwWk....',
  'kvWWk....',
  '.kwwkk...',
  '.kkSMMk..',
  'k.kSMMk..',
  'kkkmMMk..',
  '..kSMMk..',
  '..kSMMk..',
  '..kSMMk..',
  '..kSMMk..',
  '..kSMMy..',
  '..kmMMk..',
  '...kkk...'
];

const RIGHT_FIST_GRID = [
  '.kkkkk.',
  'kKKaask',
  'kKaaask',
  '.ksssk.',
  '..kkk..'
];

const LEFT_FIST_GRID = [
  '.kkkk.',
  'kKKask',
  'kKaask',
  '.kssk.',
  '..kk..'
];

// 18 cols (ox: -9..+8), 18 rows (oy: hy-1..hy+16): rounded cranium, disheveled hair, ears, sculpted jaw & neck
const HEAD_GRID = [
  '.....kkkkkkkk.....',
  '...kkhhHHggHHkk...',
  '..khhHHgHggHHhhk..',
  '.khhHHgHHHHHhhhk..',
  '.khHhhHhhhhHhhhk..',
  '.khHkaKaaKaaKhHk..',
  '.kksKKKaKKaaassk..',
  'ksksddddaadsssask.',
  'ksksdKkadskKasask.',
  '.kksKaKaaKaaassk..',
  '.kksaKKassaaassk..',
  '..kssaaassaaask...',
  '..kdsdakkkasddk...',
  '...kssaaaaassk....',
  '....kkssssskk.....',
  '.....kksaask......',
  '.....kssassk......',
  '....kkdsasskk.....'
];

// 18 cols (ox: -9..+8), 18 rows: feminine sculpted head (softer jaw, subtle lash framing, slimmer neck)
const HEAD_FEM_GRID = [
  '.....kkkkkkkk.....',
  '...kkhhHHggHHkk...',
  '..khhHHgHggHHhhk..',
  '.khhHHgHHHHHhhhk..',
  '.khHhhHhhhhHhhhk..',
  '.khHkaKaaKaaKhHk..',
  '.kksKKKaKKaaassk..',
  'kskskkddaaadkksk..',
  'ksksdKkadskKasask.',
  '.kksKaKaaKaaassk..',
  '..ksaKKassaaask...',
  '..kssaaassaaask...',
  '...ksdakkkasdk....',
  '....kssaaassk.....',
  '.....kkssskk......',
  '......ksaak.......',
  '......ksask.......',
  '.....kdsassk......'
];

// 36 cols (ox: -18..+17), 24 rows: feminine contoured trenchcoat (slimmer shoulders, fitted waist, flared coat tails)
const TORSO_ARMS_FEM_GRID = [
  '............kkk..kkk................',
  '..........kkllkttklckk..............',
  '........kkllCCkTTkcCCckk............',
  '......kkllLCcckTTkccCCcckk..........',
  '.....kllLCckcckTuTkcckcCCck.........',
  '....klLCccklccktTTkccckcCCck........',
  '...klLCck.klCcktTTkcCck.kcCck.......',
  '..klLCck..klCcktTTkcCck..kcCck......',
  '..klCck...klCcktTTkcCck...kCck......',
  '.klCck....klCcktTTkcCck....kCck.....',
  '.klCk.....kllcktTTkcCck.....kCk.....',
  '.klCk......klcktTTkcCk......kCk.....',
  '.kCck......klcktttkcCk......kck.....',
  '.kCck.....kCCccccccCCk......kck.....',
  '.kskk.....kkkkkkkkkkkk.....kkck.....',
  '.kKak....kkccbyyybcckk.....kssk.....',
  '.kKask...kkkkkkkkkkkkk....kaask.....',
  '.kKask...kCCcckkkccCCk....kassk.....',
  '..kask..kllCCck.kcCCCck...kassk.....',
  '..ksk...kllCCk...kCCCck....kksk.....',
  '...k....klCCk.....kCCck.....kk......',
  '........kllk.......kCCk.............',
  '........kck.........kck.............',
  '.........k...........k..............'
];

// Extra hair overlays (18 cols, ox: -9..+8)
const HAIR_LONG_BACK_GRID = [
  '..................',
  '..................',
  '..khh..........hhk',
  '.khhH..........Hhhk',
  '.khHH..........HHhk',
  '.khHH..........HHhk',
  '.khHH..........HHhk',
  '.khHH..........HHhk',
  '.khHH..........HHhk',
  '.khHH..........HHhk',
  '.khHH..........HHhk',
  '.khHh..........hHhk',
  '.khHh..........hHhk',
  '..khh..........hhk',
  '..khh..........hhk',
  '...kh..........hk.',
  '...kk..........kk.',
  '..................'
];

const HAIR_PONYTAIL_GRID = [
  '..................',
  '.............kkkk.',
  '............kHHggk',
  '.............kHHhk',
  '..............kHhk',
  '..............kHhk',
  '...............kHk',
  '...............kHk',
  '...............khk',
  '................kk'
];

const HAIR_MESSY_GRID = [
  '....kk..kkkk..k...',
  '..kkhhHHggHHhhkk..',
  '.khhHHgHggHHhhHhk.',
  'khhHHgHHhhHHhHHhhk',
  '.khHhh..hh..hhHhk.',
  '..kh..........hk..'
];

const HAIR_TWINTAILS_GRID = [
  '..................',
  '.kkk..........kkk.',
  'kHggk........kggHk',
  'kHHhk........khHHk',
  'kHHhk........khHHk',
  'kHhhk........khhHk',
  'kHhhk........khhHk',
  'kHhhk........khhHk',
  '.khhk........khhk.',
  '.khhk........khhk.',
  '..khk........khk..',
  '..kk..........kk..'
];

const HAIR_BOB_GRID = [
  '....kkkkkkkkkk....',
  '..kkhhHHggHHhhkk..',
  '.khhHHgHggHHhhHhk.',
  '.khHHgHHHHHHgHHhk.',
  'khhHHh......hHHhhk',
  'khhHh........hHhhk',
  'khhHh........hHhhk',
  'khhHk........kHhhk',
  '.khhk........khhk.',
  '.khhk........khhk.',
  '..kkk........kkk..'
];

const HAIR_BUN_GRID = [
  '......kkkkkk......',
  '.....khhggHHk.....',
  '.....khHHHHhk.....',
  '......kkkkkk......'
];

// Sleeveless tank top (masc & fem) — shows bare sculpted shoulders & arms
const TORSO_TANK_MASC_GRID = [
  '............kkk..kkk................',
  '.........kkkttk..kttkkk.............',
  '.......kkssstTk..kTtsaskk...........',
  '.....kkKKassTTkTTkTTssasskk.........',
  '....kKKaasskTTTuuTTTkssassdk........',
  '...kKaassdkkTTTTTTTtkkdssasdk.......',
  '..kKaasdk..kTTTTTTTtk..kdsasdk......',
  '..kKassk...kTTuTTTTtk...ksasdk......',
  '.kKassk....kTTuTTTTtk....ksasdk.....',
  '.kKask.....kTTTTTTTtk.....ksask.....',
  '.kKask.....kTTTTTTTtk.....ksask.....',
  '.kKask.....kTTTTTTTtk.....ksask.....',
  '.kaask.....ktTTTTTTtk.....ksask.....',
  '.kaask.....kttTTTTttk.....ksask.....',
  '.kskkk.....kttttttttk.....kkssk.....',
  '.kKaak.....kkkkkkkkkk.....ksssk.....',
  '.kKaask...kcccbyyybcck...kaassk.....',
  '.kKaask...kkkkkkkkkkkk...kasssk.....',
  '..kaask...................kassk.....',
  '..kssk.....................kksk.....',
  '...kk.......................kk......'
];

const TORSO_TANK_FEM_GRID = [
  '............kkk..kkk................',
  '..........kkttk..kttkk..............',
  '........kkastTk..kTtsakk............',
  '......kkKaasTTkTTkTTsasskk..........',
  '.....kKaasskTTTuuTTTkssasdk.........',
  '....kKasdk.kTTTTTTTtk.ksasdk........',
  '...kKasdk..kTTuTTTTtk..ksasdk.......',
  '..kKassk...kTTuTTTTtk...ksasdk......',
  '..kKask....kTTTTTTTtk....ksask......',
  '.kKask.....kTTTTTTTtk.....ksask.....',
  '.kKak......kTTTTTTTtk......ksak.....',
  '.kKak......ktTTTTTTtk......ksak.....',
  '.kaak......kttTTTTttk......ksak.....',
  '.kaak......kttttttttk......ksak.....',
  '.kskk.....kkkkkkkkkkkk.....kksk.....',
  '.kKak....kkccbyyybcckk.....kssk.....',
  '.kKask...kkkkkkkkkkkkk....kaask.....',
  '.kKask....................kassk.....',
  '..kask....................kassk.....',
  '..ksk......................kksk.....',
  '...k........................kk......'
];

// Cozy dark survival hoodie with closed front, drawstrings & pouch pocket
const TORSO_HOODIE_GRID = [
  '............kkk..kkk................',
  '.........kkkllkcckllkkk.............',
  '.......kklllCCccccCCCcckk...........',
  '.....kkllLCCCcuyycCCCCccckk.........',
  '....kllLCCccCcuCCucCCCccCCck........',
  '...klLCCccClCCuCCuCCCCccCCcck.......',
  '..klLCCck.klCCuCCuCCCck.kcCck.......',
  '..klLCck..klCCCCCCCCCCk..kcCck......',
  '.klLCck...klCCCCCCCCCCk...kCck......',
  '.klLCk....kllCCCCCCCCck....kCck.....',
  '.klCCk....kllCkkkkkkCck....kCck.....',
  '.klCck....klCkCCCCCCkck....kCck.....',
  '.kCCck....klCkCCCCCCkck....kCck.....',
  '.kCcck....kCCkcccccckck....kcck.....',
  '.kskkk....kCCccccccccck....kkck.....',
  '.kKaak....kkkkkkkkkkkkk....kssk.....',
  '.kKaask...kcccbyyybccck...kaask.....',
  '.kKaask...kkkkkkkkkkkkk...kassk.....',
  '..kaask...................kassk.....',
  '..kssk.....................kksk.....',
  '...kk.......................kk......'
];

// Pleated survival skirt + knee-high dark stockings + sculpted laced combat boots (oy: 3..32)
const LEGS_SKIRT_GRID = [
  '.........kpPPPqPPqPPPpk.............',
  '.........kpPPPqPPqPPPpk.............',
  '.........kpPPPqPPqPPPpk.............',
  '.........kpPPPqPPqPPPpk.............',
  '........kpPPPqpPPpqPPPpk............',
  '........kpPPkqpPPpqkPPpk............',
  '.......kkpPPkqpPPpqkPPpkk...........',
  '.......kpPPPkqpPPpqkPPPpk...........',
  '.......kpPPPkppPPppkPPPpk...........',
  '.......kppppkppppppkppppk...........',
  '.......kkkkkkkkkkkkkkkkkk...........',
  '.........ksKask..ksask..............',
  '.........ksKask..ksask..............',
  '.........ksKask..ksask..............',
  '.........ksKask..ksask..............',
  '.........kssask..ksask..............',
  '........kkbbbbk..kbbbkk.............',
  '........kbbBbbk..kbBbbk.............',
  '........kbbBbbk..kbBbbk.............',
  '........kbbBbbk..kbBbbk.............',
  '........kkbBbbk..kbBbkk.............',
  '........kBoooBk..kBoooBk............',
  '.......kBBoBBBk..kBBBoBBk...........',
  '.......kBBkBkBk..kBkBkBBk...........',
  '.......kBBBBBbk..kbBBBBBk...........',
  '......kBBoBkBbk..kbBkBoBBk..........',
  '......kBBBBBBbk..kbBBBBBBk..........',
  '......kbbbbbbbk..kbbbbbbbk..........',
  '......kkkkkkkkk..kkkkkkkkk..........',
  '....................................'
];

// Rugged tactical shorts + bare knees/calves + sculpted laced combat boots (oy: 3..32)
const LEGS_SHORTS_GRID = [
  '.........kpPPPpkkpPPPpk.............',
  '.........kpPPPpkkpPPPpk.............',
  '.........kpPPPpkkpPPPpk.............',
  '.........kpPPPpkkpPPPpk.............',
  '.........kpPPPk..kPPPpk.............',
  '.........kpPPqk..kPPppk.............',
  '.........kpPqPk..kPqPpk.............',
  '.........kpPqPk..kPqPpk.............',
  '.........kpPPPk..kPPPpk.............',
  '.........kppppk..kppppk.............',
  '.........kkkkkk..kkkkkk.............',
  '.........ksKask..ksask..............',
  '.........ksKask..ksask..............',
  '.........ksKask..ksask..............',
  '.........kssask..ksask..............',
  '.........ksKask..ksask..............',
  '.........ksKask..ksask..............',
  '.........kssask..ksask..............',
  '.........kssask..ksask..............',
  '.........kssask..ksask..............',
  '........kkssask..ksaskk.............',
  '........kBoooBk..kBoooBk............',
  '.......kBBoBBBk..kBBBoBBk...........',
  '.......kBBkBkBk..kBkBkBBk...........',
  '.......kBBBBBbk..kbBBBBBk...........',
  '......kBBoBkBbk..kbBkBoBBk..........',
  '......kBBBBBBbk..kbBBBBBBk..........',
  '......kbbbbbbbk..kbbbbbbbk..........',
  '......kkkkkkkkk..kkkkkkkkk..........',
  '....................................'
];

const SCARF_GRID = [
  '....kkkkkkkkkk....',
  '...kCCllllllCCk...',
  '...kCCCllllCCCk...',
  '....kcccCCccck....',
  '.....kcccccck.....',
  '......kkkkkk......'
];

// 36 cols (ox: -18..+17), 24 rows (oy: ty-1..ty+22): sloped shoulders, contoured trenchcoat, relaxed anatomical arms
const TORSO_ARMS_GRID = [
  '............kkk..kkk................',
  '.........kkkllkttklckkk.............',
  '.......kklllCckTTkcCCcckk...........',
  '.....kkllLCCcckTTkccCCCcckk.........',
  '....kllLCCckcckTuTkcckcCCcck........',
  '...klLCCccklccktTTkccckcCCcck.......',
  '..klLCCckcllCcktTTkcCcckcCCcck......',
  '..klLCck.klCCcktTTkcCCck.kcCck......',
  '.klLCck..klCCcktTTkcCCck..kcCck.....',
  '.klLCk...klCCcktTTkcCCck...kCck.....',
  '.klCCk...klLCcktTTkcCCck...kCck.....',
  '.klCck...kllCcktTTkcCCck...kCck.....',
  '.kCCck....klCcktTTkcCck....kCck.....',
  '.kCcck....klCcktttkcCck....kcck.....',
  '.kskkk....kCCccccccCCck....kkck.....',
  '.kKaak....kkkkkkkkkkkkk....kssk.....',
  '.kKaask...kcccbyyybccck...kaask.....',
  '.kKaask...kkkkkkkkkkkkk...kassk.....',
  '..kaask...kCCcckkkccCCk...kassk.....',
  '..kssk...kllCCck.kcCCCck...kksk.....',
  '...kk....kllCCk...kCCCck....kk......',
  '.........klCCk.....kCCck............',
  '.........kcck.......kcck............',
  '..........kk.........kk.............'
];

// 36 cols (ox: -18..+17), 30 rows (oy: 3..32): anatomical stance legs with seamless waistband behind belt
const LEGS_GRID = [
  '.........kpPPPpkkpPPPpk.............',
  '.........kpPPPpkkpPPPpk.............',
  '.........kpPPPpkkpPPPpk.............',
  '.........kpPPPpkkpPPPpk.............',
  '.........kpPPPk..kPPPpk.............',
  '.........kpPPqk..kPPppk.............',
  '.........kpPqPk..kPqPpk.............',
  '.........kpPqPk..kPqPpk.............',
  '.........kpPqPk..kPqPpk.............',
  '.........kpPPPk..kPPPpk.............',
  '.........kpPPPk..kPPPpk.............',
  '........kkpPqPk..kPqPpkk............',
  '........kpPPkPk..kPkPPpk............',
  '........kpPPqPk..kPqPPpk............',
  '........kpPPqPk..kPqPPpk............',
  '........kpPPPk....kPPPpk............',
  '........kpPPPk....kPPPpk............',
  '........kpPPPk....kPPPpk............',
  '........kppPPk....kPPppk............',
  '........kppPPk....kPPppk............',
  '........kkpPPk....kPPpkk............',
  '........kBoooBk..kBoooBk............',
  '.......kBBoBBBk..kBBBoBBk...........',
  '.......kBBkBkBk..kBkBkBBk...........',
  '.......kBBBBBbk..kbBBBBBk...........',
  '......kBBoBkBbk..kbBkBoBBk..........',
  '......kBBBBBBbk..kbBBBBBBk..........',
  '......kbbbbbbbk..kbbbbbbbk..........',
  '......kkkkkkkkk..kkkkkkkkk..........',
  '....................................'
];

interface PixelSurface {
  fillStyle(color: number, alpha: number): {
    fillRect(x: number, y: number, width: number, height: number): unknown;
  };
}

function drawGrid(
  g: PixelSurface,
  x: number,
  y: number,
  p: number,
  grid: string[],
  ox: number,
  oy: number,
  overrides?: Record<string, number>
) {
  for (let row = 0; row < grid.length; row++) {
    const line = grid[row];
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      const colHex = overrides?.[ch] ?? PALETTE[ch];
      if (colHex === undefined) continue;
      g.fillStyle(colHex, 1).fillRect(x + (ox + col) * p, y + (oy + row) * p, p, p);
    }
  }
}

const CAP_GRID = [
  '....kkkkkkkkkk....',
  '...kCCllllllCCk...',
  '..kCCCllllllCCCk..',
  '.kccccCCCCCCcccck.',
  'kkkkkkkkkkkkkkkkkk',
  '.kcccccccccccccck.'
];

const HOOD_GRID = [
  '...kkkkkkkkkkkk...',
  '..kCCllllllllCCk..',
  '.kCClccccccccClCk.',
  '.kCCck......kcCCk.',
  'kCCck........kcCCk',
  'kCCck........kcCCk',
  'kCCck........kcCCk',
  'kCCck........kcCCk',
  '.kCCk........kCCk.',
  '.kCCk........kCCk.',
  '..kCkk......kkCk..',
  '..kCCk......kCCk..',
  '...kCk......kCk...'
];

const BANDAGE_GRID = [
  '....kkkkkkkkkk....',
  '...kSSBBBBBBSSk...',
  '..kSBBBRrBBBBBSk..',
  '..kSSBBrrBBBBSSk..',
  '...kSSBBBBBBSSk...'
];

function buildAppearanceOverrides(app: SurvivorAppearance): Record<string, number> {
  const skin = SKIN_TONES.find(t => t.id === app.skinTone) ?? SKIN_TONES[1];
  const coat = COAT_STYLES.find(c => c.id === app.coatStyle) ?? COAT_STYLES[0];
  const shirt = SHIRT_COLORS.find(s => s.id === app.shirtColor) ?? SHIRT_COLORS[0];
  const bottom = BOTTOM_COLORS.find(b => b.id === app.bottomColor) ?? BOTTOM_COLORS[0];
  const hair = HAIR_COLORS.find(h => h.id === app.hairColor) ?? HAIR_COLORS[0];
  const shaved = app.hairStyle === 'shaved';
  return {
    d: skin.d,
    s: skin.s,
    a: skin.a,
    K: skin.k,
    c: coat.d,
    C: coat.m,
    l: coat.h,
    L: coat.l,
    t: shirt.d,
    T: shirt.m,
    u: shirt.h,
    p: bottom.d,
    P: bottom.m,
    q: bottom.h,
    h: shaved ? skin.s : hair.d,
    H: shaved ? skin.a : hair.m,
    g: shaved ? skin.k : hair.h
  };
}

function selectTorsoGrid(app: SurvivorAppearance): string[] {
  const fem = app.bodyType === 'fem';
  if (app.topStyle === 'tank') return fem ? TORSO_TANK_FEM_GRID : TORSO_TANK_MASC_GRID;
  if (app.topStyle === 'hoodie') return TORSO_HOODIE_GRID;
  const base = fem ? TORSO_ARMS_FEM_GRID : TORSO_ARMS_GRID;
  if (app.topStyle === 'jacket') {
    // Cropped jacket: trim ONLY the center coat tails below the belt (cols 7..24) so both hands stay 100% intact!
    return base.map((row, r) => (r < 18 ? row : `${row.slice(0, 7)}${'.'.repeat(18)}${row.slice(25)}`));
  }
  return base;
}

function selectLegsGrid(app: SurvivorAppearance): string[] {
  if (app.bottomStyle === 'skirt') return LEGS_SKIRT_GRID;
  if (app.bottomStyle === 'shorts') return LEGS_SHORTS_GRID;
  return LEGS_GRID;
}

function drawHairStyleBack(
  g: PixelSurface,
  x: number,
  y: number,
  p: number,
  hy: number,
  hairStyle: HairStyleId,
  overrides: Record<string, number>
) {
  if (hairStyle === 'long') {
    drawGrid(g, x, y, p, HAIR_LONG_BACK_GRID, -9, hy - 1, overrides);
  } else if (hairStyle === 'ponytail') {
    drawGrid(g, x, y, p, HAIR_PONYTAIL_GRID, -9, hy, overrides);
  } else if (hairStyle === 'twintails') {
    drawGrid(g, x, y, p, HAIR_TWINTAILS_GRID, -9, hy + 2, overrides);
  } else if (hairStyle === 'bun') {
    drawGrid(g, x, y, p, HAIR_BUN_GRID, -9, hy - 4, overrides);
  }
}

function drawHairStyleFront(
  g: PixelSurface,
  x: number,
  y: number,
  p: number,
  hy: number,
  hairStyle: HairStyleId,
  overrides: Record<string, number>
) {
  if (hairStyle === 'messy') {
    drawGrid(g, x, y, p, HAIR_MESSY_GRID, -9, hy - 2, overrides);
  } else if (hairStyle === 'bob') {
    drawGrid(g, x, y, p, HAIR_BOB_GRID, -9, hy - 1, overrides);
  }
}

function drawHeadgear(
  g: PixelSurface,
  x: number,
  y: number,
  p: number,
  hy: number,
  headgear: HeadgearId,
  overrides: Record<string, number>
) {
  if (headgear === 'cap') {
    drawGrid(g, x, y, p, CAP_GRID, -9, hy - 1, overrides);
  } else if (headgear === 'hood') {
    drawGrid(g, x, y, p, HOOD_GRID, -9, hy - 2, overrides);
  } else if (headgear === 'bandage') {
    drawGrid(g, x, y, p, BANDAGE_GRID, -9, hy + 1, {
      ...overrides,
      S: C.boneS,
      B: C.boneH,
      r: C.bloodM,
      R: C.bloodH
    });
  } else if (headgear === 'scarf') {
    drawGrid(g, x, y, p, SCARF_GRID, -9, hy + 10, overrides);
  }
}

/** Compact pixel-art bust portrait for the Menu Profile tray. */
export function drawProfileAvatar(
  g: PixelSurface,
  cx: number,
  cy: number,
  p: number,
  appearance: SurvivorAppearance = PlayerProfile.getAppearance()
) {
  const overrides = buildAppearanceOverrides(appearance);
  const x = Math.round(cx);
  const y = Math.round(cy);
  const torsoGrid = selectTorsoGrid(appearance);
  const headGrid = appearance.bodyType === 'fem' ? HEAD_FEM_GRID : HEAD_GRID;
  drawHairStyleBack(g, x, y, p, -10, appearance.hairStyle, overrides);
  drawGrid(g, x, y, p, torsoGrid.slice(0, 7), -18, 4, overrides);
  drawGrid(g, x, y, p, headGrid, -9, -11, overrides);
  drawHairStyleFront(g, x, y, p, -10, appearance.hairStyle, overrides);
  drawHeadgear(g, x, y, p, -10, appearance.headgear, overrides);
}

/**
 * High-detail contoured pixel-art survivor portrait for the Stats & Profile screens.
 * Progressively transforms into a Fear & Hunger / Signalis-inspired body-horror figure
 * as tools & mutations are accumulated, while respecting player appearance customization.
 */
export function drawStatsSurvivor(
  g: PixelSurface,
  cx: number,
  cy: number,
  p: number,
  upgrades: RunUpgrades | null,
  ageMs: number,
  appearance: SurvivorAppearance = PlayerProfile.getAppearance()
) {
  const sec = ageMs / 1000;
  const owned = new Set<ToolId>();
  if (upgrades) {
    for (const t of upgrades.tools) if (t) owned.add(t.id);
  }
  const overrides = buildAppearanceOverrides(appearance);

  const count = owned.size;
  // Unsettling subtle twitch when heavily mutated (3+ items)
  const twitch = count >= 3 && Math.sin(sec * 19) > 0.93 ? (Math.sin(sec * 103) > 0 ? p : -p) : 0;
  const breath = Math.round(Math.sin(sec * (2.4 + count * 0.45)) * 0.8);
  const x = Math.round(cx) + twitch;
  const y = Math.round(cy);

  const r = (ox: number, oy: number, w: number, h: number, color: number, alpha = 1) => {
    g.fillStyle(color, alpha).fillRect(x + ox * p, y + oy * p, w * p, h * p);
  };

  // --- GROUND SHADOW & BLOOD POOL (contoured stepped pixel oval) ---
  r(-13, 31, 26, 3, 0x090707, 0.85);
  r(-15, 32, 30, 2, 0x090707, 0.65);
  if (owned.has('anchor') || owned.has('lung') || owned.has('jumpPad') || count >= 4) {
    const spread = owned.has('anchor') || owned.has('jumpPad') ? 15 : 10;
    r(-spread, 31, spread * 2, 2, C.bloodD, 0.92);
    r(-spread + 2, 32, (spread - 2) * 2, 2, C.bloodD, 0.85);
    if (owned.has('anchor') || owned.has('jumpPad')) {
      r(-13, 31, 13, 3, C.bloodM, 0.9);
      r(-11, 31, 8, 2, C.bloodH, 0.78);
    }
  }

  const ty = -13 + breath; // Torso top Y

  // --- BACK GEAR (behind torso) ---
  // Sandevistan cybernetic shoulder pistons & dorsal frame
  if (owned.has('sande')) {
    for (const side of [-1, 1]) {
      const sx = side < 0 ? -15 : 9;
      r(sx, ty - 2, 6, 7, C.ink);
      r(sx + 1, ty - 1, 4, 5, C.steelD);
      r(sx + 1, ty - 1, 4, 2, C.steelH);
      r(sx + 2, ty + 1, 2, 2, C.exoGlow);
    }
  }

  // --- LEGS & BOOTS (or LEGLESS amputated stumps when JumpPad is equipped!) ---
  if (owned.has('jumpPad')) {
    // Torn bloody pant stumps — NO LEGS!
    for (const side of [-1, 1]) {
      const lx = side < 0 ? -9 : 2;
      r(lx - 1, 8, 8, 6, C.ink);
      r(lx, 8, 6, 5, C.pantM);
      r(lx + (side < 0 ? 0 : 4), 8, 2, 5, C.pantD);
      // Jagged torn cloth & bloodied bone/flesh stump ends
      r(lx, 12, 6, 3, C.bloodD);
      r(lx + 1, 13, 4, 2, C.bloodM);
      r(lx + 2, 14, 2, 2, C.boneH); // exposed bone tip
      // Dripping blood droplets falling from the stumps toward the jump pad
      const dropY = 16 + Math.floor((sec * 7 + (side < 0 ? 0 : 3)) % 7);
      r(lx + 3, dropY, 1, 2, C.bloodH, 0.9);
    }
    // Weathered green JumpPad sitting on the ground beneath the legless survivor
    r(-13, 25, 26, 7, C.ink);
    r(-12, 26, 24, 5, C.padG);
    r(-11, 26, 22, 2, C.padH);
    r(-9, 29, 4, 2, C.steelM);
    r(5, 29, 4, 2, C.steelM);
  } else {
    drawGrid(g, x, y, p, selectLegsGrid(appearance), -18, 2, overrides);

    // Sandevistan hydraulic leg exo-braces conforming to leg stance
    if (owned.has('sande')) {
      for (const side of [-1, 1]) {
        const ex = side < 0 ? -12 : 9;
        r(ex, 10, 3, 15, C.ink);
        r(ex + 1, 11, 1, 13, C.steelM);
        r(ex + 1, 14, 1, 3, C.exoGlow);
        r(ex + 1, 20, 1, 2, C.exoGlow);
      }
    }

    // Anchor: thick riveted iron spike nailed straight THROUGH the left contoured boot!
    if (owned.has('anchor')) {
      r(-8, 17, 5, 14, C.ink);
      r(-7, 18, 3, 12, C.steelM);
      r(-7, 18, 1, 12, C.steelH);
      // Spike ring head
      r(-10, 15, 9, 4, C.ink);
      r(-9, 16, 7, 2, C.steelH);
      // Blood gushing over pierced boot
      r(-11, 27, 9, 4, C.bloodM);
      r(-10, 28, 6, 3, C.bloodH);
      r(-9, 30, 4, 2, C.bloodD);
    }
  }

  // --- CONTOURED TORSO, SLOPED SHOULDERS & RELAXED ANATOMICAL ARMS ---
  const hy = ty - 16;
  drawHairStyleBack(g, x, y, p, hy, appearance.hairStyle, overrides);
  const torsoGrid = selectTorsoGrid(appearance);
  drawGrid(g, x, y, p, torsoGrid, -18, ty - 1, overrides);

  // Sandevistan: bolted metallic exoskeleton harness & pulsing neural spine
  if (owned.has('sande')) {
    // Collar yoke following sloped shoulders
    r(-8, ty + 1, 16, 3, C.ink);
    r(-7, ty + 2, 14, 1, C.steelH);
    // Central neural spine conduit
    r(-3, ty + 3, 6, 12, C.ink);
    r(-2, ty + 4, 4, 10, C.steelD);
    for (let i = 0; i < 4; i++) {
      const pulse = 0.55 + 0.45 * Math.sin(sec * 7.5 - i * 0.8);
      r(-1, ty + 5 + i * 2, 2, 1, C.exoGlow, pulse);
      if (pulse > 0.85) r(0, ty + 5 + i * 2, 1, 1, C.exoCore);
    }
    // Side rib clamps
    r(-7, ty + 7, 4, 2, C.steelM);
    r(3, ty + 7, 4, 2, C.steelM);
    r(-7, ty + 11, 4, 2, C.steelM);
    r(3, ty + 11, 4, 2, C.steelM);
    // Forearm exo-rails
    r(-18, ty + 6, 2, 8, C.steelM);
    r(-18, ty + 9, 1, 3, C.exoGlow);
    r(14, ty + 6, 2, 8, C.steelM);
    r(15, ty + 9, 1, 3, C.exoGlow);
  }

  // Lung: grotesquely torn-open bloody chest with exposed curved ribs & live beating lung!
  if (owned.has('lung')) {
    // Jagged torn coat & dark chest cavity
    r(-7, ty + 3, 14, 12, C.ink);
    r(-6, ty + 4, 12, 10, C.bloodD);
    r(-5, ty + 5, 10, 8, 0x360609);

    // Live inflating/deflating wet pink-crimson twin lung lobes inside ribcage!
    const beat = Math.sin(sec * 6.8) > 0 ? 1 : 0;
    // Trachea
    r(-1, ty + 4, 2, 3, 0xb88f82);
    // Left & right lobes
    r(-4, ty + 6, 3 + beat, 6, 0x993239);
    r(1 - beat, ty + 6, 3 + beat, 6, 0x993239);
    r(-4, ty + 7, 3, 4, 0xc7565c);
    r(1, ty + 7, 3, 4, 0xc7565c);
    r(-4, ty + 7, 1, 2, 0xf2a7a2);
    r(2, ty + 7, 1, 2, 0xf2a7a2);

    // 6 individual exposed pale-ivory ribs curving over the open cavity
    for (let rib = 0; rib < 3; rib++) {
      const ry = ty + 5 + rib * 3;
      r(-6, ry, 3, 2, C.boneS);
      r(-5, ry, 2, 1, C.boneH);
      r(3, ry, 3, 2, C.boneS);
      r(3, ry, 2, 1, C.boneH);
    }

    // Animated blood dripping down past the belt
    const drip = Math.floor((sec * 3.5) % 5);
    r(-4, ty + 14, 3, 4, C.bloodM);
    r(-3, ty + 17, 1, 2 + (drip % 3), C.bloodH);
    r(2, ty + 14, 2, 5, C.bloodM);
    r(2, ty + 18, 1, 1 + ((drip + 2) % 3), C.bloodH);
  }

  // Injection: glowing branching crimson bio-veins on left arm
  if (owned.has('injection')) {
    r(-16, ty + 13, 1, 5, C.bloodH, 0.9);
    r(-15, ty + 15, 1, 3, C.bloodM, 0.85);
  }

  // Húmero (strength): compound fracture on left upper arm with exposed jagged humerus bone & marrow dust
  if (owned.has('strength')) {
    // Deep bruised laceration across the left upper arm
    r(-16, ty + 6, 5, 6, C.bloodD);
    r(-15, ty + 7, 4, 4, C.bloodM);
    r(-14, ty + 8, 2, 2, C.bloodH);
    // Exposed fractured humerus shaft jutting sharply outward from the break
    r(-20, ty + 7, 6, 3, C.ink);
    r(-19, ty + 8, 5, 2, C.boneS);
    r(-19, ty + 8, 4, 1, C.boneH);
    // Jagged broken bone tip
    r(-20, ty + 7, 2, 1, C.boneH);
    r(-20, ty + 9, 1, 1, C.boneH);
    // Blood running down the broken forearm
    const drip = Math.floor((sec * 3) % 4);
    r(-16, ty + 12, 2, 3 + (drip % 2), C.bloodM);
    r(-15, ty + 14, 1, 2 + (drip % 3), C.bloodH);
    // Floating pale marrow-dust flecks drifting off the fracture
    const dustY = Math.floor((sec * 4.2) % 5);
    r(-21, ty + 6 - dustY, 1, 1, C.boneH, 0.85 - dustY * 0.14);
    r(-18, ty + 5 - ((dustY + 2) % 5), 1, 1, C.boneS, 0.75);
  }

  // --- HELD ITEMS IN HANDS (contoured pixel-art sprites, zero blocky rectangles!) ---
  // Left hand: Demolition grenade
  if (owned.has('grenade')) {
    drawGrid(g, x, y, p, GRENADE_GRID, -22, ty + 12);
    drawGrid(g, x, y, p, LEFT_FIST_GRID, -18, ty + 15, overrides);
  }

  // Right hand: Demolition sledgehammer (if owned) OR Equipped Weapon resting downward
  const weaponId = upgrades?.pistol.id ?? 'pistol';
  const golden = Boolean(upgrades?.pistol.golden);
  if (owned.has('hammer')) {
    drawGrid(g, x, y, p, HAMMER_GRID, 5, ty - 17);
    drawGrid(g, x, y, p, RIGHT_FIST_GRID, 10, ty + 14, overrides);
  } else if (weaponId === 'shotgun') {
    drawGrid(g, x, y, p, SHOTGUN_GRID, 9, ty + 13);
    drawGrid(g, x, y, p, RIGHT_FIST_GRID, 9, ty + 14, overrides);
  } else if (weaponId === 'smg') {
    drawGrid(g, x, y, p, SMG_GRID, 9, ty + 14);
    drawGrid(g, x, y, p, RIGHT_FIST_GRID, 9, ty + 14, overrides);
  } else {
    const goldOverrides = golden
      ? { S: 0xe3c278, M: 0xb18940, m: 0x735424 }
      : undefined;
    drawGrid(g, x, y, p, PISTOL_GRID, 10, ty + 14, goldOverrides);
    drawGrid(g, x, y, p, RIGHT_FIST_GRID, 9, ty + 14, overrides);
  }

  // Nail: mud-caked fingers with jagged dark-bone claws (drawn over hands)
  if (owned.has('nail')) {
    r(-17, ty + 17, 5, 3, C.mudD);
    r(-17, ty + 19, 1, 3, C.boneH);
    r(-15, ty + 20, 1, 3, C.boneH);
    r(-13, ty + 19, 1, 3, C.boneS);
    r(9, ty + 17, 5, 2, C.mudD);
    r(10, ty + 19, 1, 2, C.boneH);
    r(12, ty + 19, 1, 2, C.boneH);
  }

  // --- CONTOURED HEAD, FACE & MUTATIONS ---
  const headGrid = appearance.bodyType === 'fem' ? HEAD_FEM_GRID : HEAD_GRID;
  drawGrid(g, x, y, p, headGrid, -9, hy - 1, overrides);
  drawHairStyleFront(g, x, y, p, hy, appearance.hairStyle, overrides);
  drawHeadgear(g, x, y, p, hy, appearance.headgear, overrides);

  // Injection neck veins
  if (owned.has('injection')) {
    r(1, hy + 13, 1, 4, C.bloodM);
  }

  // Nail: dark smeared mud & grime around contoured mouth & chin
  if (owned.has('nail')) {
    r(-3, hy + 10, 6, 3, C.mudM);
    r(-2, hy + 11, 4, 2, C.mudD);
  }

  if (!owned.has('mask')) {
    // Faint pale sclera glint (creepy stare when heavily mutated)
    if (count >= 3) {
      r(-4, hy + 7, 1, 1, 0xd4c7ad);
    }

    // Injection: swollen bloodshot crimson right eye + animated blood tears dripping down cheek!
    if (owned.has('injection')) {
      r(1, hy + 6, 4, 3, C.bloodD);
      r(2, hy + 7, 2, 2, C.bloodH);
      r(3, hy + 7, 1, 1, 0xffa699);
      const tearLen = 3 + Math.floor((sec * 4.5) % 6);
      r(2, hy + 9, 2, Math.min(4, tearLen), C.bloodM);
      r(3, hy + 9, 1, tearLen, C.bloodH);
      // Left eye slightly bloodshot too
      r(-4, hy + 7, 1, 1, C.bloodM);
    }
  } else {
    // Contoured Gas Mask fitted cleanly over the sculpted face!
    r(-6, hy + 5, 12, 9, C.ink);
    r(-5, hy + 6, 10, 7, 0x2c2822);
    // Head straps wrapping back to the ears
    r(-7, hy + 7, 2, 2, C.steelD);
    r(5, hy + 7, 2, 2, C.steelD);
    // Twin rounded steel-rimmed goggles
    r(-5, hy + 6, 4, 4, C.steelM);
    r(-4, hy + 7, 2, 2, 0x454337);
    r(-4, hy + 7, 1, 1, 0xc9bc98);
    r(1, hy + 6, 4, 4, C.steelM);
    r(2, hy + 7, 2, 2, 0x454337);
    // Injection bloodshot eye glowing eerily THROUGH the right gas mask lens & leaking blood below!
    if (owned.has('injection')) {
      r(2, hy + 7, 2, 2, C.bloodH);
      r(3, hy + 7, 1, 1, 0xffa699);
      const tearLen = 2 + Math.floor((sec * 4.5) % 5);
      r(3, hy + 10, 1, tearLen, C.bloodM);
    } else {
      r(2, hy + 7, 1, 1, 0xc9bc98);
    }
    // Ribbed central filter canister + brass vent
    r(-3, hy + 10, 6, 6, C.ink);
    r(-2, hy + 11, 4, 4, 0x3b3b32);
    r(-2, hy + 12, 4, 1, 0x57574a);
    r(-1, hy + 13, 2, 2, C.brass);
  }
}

export function mutationStatusLabel(toolCount: number): { label: string; color: string } {
  if (toolCount === 0) return { label: 'SUJETO · INTACTO', color: '#aaa294' };
  if (toolCount === 1) return { label: 'SUJETO · ALTERADO', color: '#c7a46b' };
  if (toolCount === 2) return { label: 'SUJETO · INTERVENIDO', color: '#c98657' };
  if (toolCount === 3) return { label: 'SUJETO · MUTADO', color: '#c95c50' };
  return { label: 'SUJETO · ABERRACIÓN', color: '#d63a40' };
}
