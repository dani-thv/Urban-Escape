export type BodyTypeId = 'masc' | 'fem';
export type SkinToneId = 'pale' | 'light' | 'tan' | 'brown' | 'dark';
export type CoatStyleId = 'ash' | 'olive' | 'rust' | 'night' | 'sand' | 'crimson';
export type TopStyleId = 'trench' | 'jacket' | 'tank' | 'hoodie';
export type BottomStyleId = 'pants' | 'skirt' | 'shorts';
export type BottomColorId = 'charcoal' | 'denim' | 'olive' | 'khaki' | 'burgundy';
export type ShirtColorId = 'smoke' | 'bone' | 'black' | 'rust' | 'moss';
export type HairStyleId = 'short' | 'messy' | 'long' | 'ponytail' | 'twintails' | 'bob' | 'bun' | 'shaved';
export type HairColorId = 'black' | 'brown' | 'gray' | 'auburn' | 'blonde' | 'wine' | 'silver';
export type HeadgearId = 'none' | 'cap' | 'hood' | 'bandage' | 'scarf';

export const BODY_TYPES: { id: BodyTypeId; label: string }[] = [
  { id: 'masc', label: 'MASCULINO' },
  { id: 'fem',  label: 'FEMENINO' }
];

export const TOP_STYLES: { id: TopStyleId; label: string }[] = [
  { id: 'trench', label: 'ABRIGO' },
  { id: 'jacket', label: 'CHAQUETA' },
  { id: 'tank',   label: 'CAMISETA' },
  { id: 'hoodie', label: 'SUDADERA' }
];

export const BOTTOM_STYLES: { id: BottomStyleId; label: string }[] = [
  { id: 'pants',  label: 'PANTALÓN' },
  { id: 'skirt',  label: 'FALDA' },
  { id: 'shorts', label: 'SHORTS' }
];

export const BOTTOM_COLORS: { id: BottomColorId; label: string; d: number; m: number; h: number }[] = [
  { id: 'charcoal', label: 'OSCURO',    d: 0x181613, m: 0x2b2722, h: 0x3e3931 },
  { id: 'denim',    label: 'MEZCLILLA', d: 0x16202b, m: 0x26384a, h: 0x3a536b },
  { id: 'olive',    label: 'OLIVA',     d: 0x181f17, m: 0x2a3627, h: 0x3f503a },
  { id: 'khaki',    label: 'CAQUI',     d: 0x2b241a, m: 0x4a3f2d, h: 0x6b5c43 },
  { id: 'burgundy', label: 'VINO',      d: 0x261216, m: 0x451e26, h: 0x632d38 }
];

export const SHIRT_COLORS: { id: ShirtColorId; label: string; d: number; m: number; h: number }[] = [
  { id: 'smoke', label: 'GRIS',   d: 0x26221e, m: 0x3f3830, h: 0x544b40 },
  { id: 'bone',  label: 'HUESO',  d: 0x6b6356, m: 0x998e7c, h: 0xbdb19d },
  { id: 'black', label: 'NEGRO',  d: 0x121110, m: 0x1f1d1b, h: 0x302d29 },
  { id: 'rust',  label: 'ÓXIDO',  d: 0x3b1c17, m: 0x632e25, h: 0x854034 },
  { id: 'moss',  label: 'OLIVA',  d: 0x202b1f, m: 0x364734, h: 0x4d634a }
];

export const HAIR_STYLES: { id: HairStyleId; label: string }[] = [
  { id: 'short',     label: 'CORTO' },
  { id: 'messy',     label: 'DESPEINADO' },
  { id: 'long',      label: 'LARGO' },
  { id: 'ponytail',  label: 'COLETA' },
  { id: 'twintails', label: 'DOS COLETAS' },
  { id: 'bob',       label: 'MELENA BOB' },
  { id: 'bun',       label: 'MOÑO' },
  { id: 'shaved',    label: 'RAPADO' }
];

export const SKIN_TONES: { id: SkinToneId; label: string; d: number; s: number; a: number; k: number }[] = [
  { id: 'pale',  label: 'PÁLIDO',   d: 0x453530, s: 0x6e564c, a: 0x9c7e70, k: 0xc2a393 },
  { id: 'light', label: 'CLARO',    d: 0x3b261f, s: 0x5c3e32, a: 0x825d4c, k: 0xa67e68 },
  { id: 'tan',   label: 'TRIGUEÑO', d: 0x362016, s: 0x593625, a: 0x805139, k: 0xa36e50 },
  { id: 'brown', label: 'MORENO',   d: 0x291811, s: 0x45291d, a: 0x663e2c, k: 0x87553e },
  { id: 'dark',  label: 'OSCURO',   d: 0x1c110d, s: 0x301e17, a: 0x4a2f24, k: 0x664334 }
];

export const COAT_STYLES: { id: CoatStyleId; label: string; d: number; m: number; h: number; l: number }[] = [
  { id: 'ash',     label: 'CENIZA', d: 0x1d1a16, m: 0x332e26, h: 0x4c4437, l: 0x5e5445 },
  { id: 'olive',   label: 'OLIVA',  d: 0x181f17, m: 0x2a3627, h: 0x3f503a, l: 0x53664c },
  { id: 'rust',    label: 'ÓXIDO',  d: 0x261712, m: 0x45281e, h: 0x663b2c, l: 0x7d4c3b },
  { id: 'night',   label: 'NOCHE',  d: 0x12151c, m: 0x202633, h: 0x323b4d, l: 0x445066 },
  { id: 'sand',    label: 'ARENA',  d: 0x292319, m: 0x473d2c, h: 0x695b43, l: 0x827154 },
  { id: 'crimson', label: 'SANGRE', d: 0x261215, m: 0x451d23, h: 0x662b33, l: 0x803942 }
];

export const HAIR_COLORS: { id: HairColorId; label: string; d: number; m: number; h: number }[] = [
  { id: 'black',  label: 'NEGRO',   d: 0x141110, m: 0x241f1c, h: 0x38302b },
  { id: 'brown',  label: 'CASTAÑO', d: 0x241711, m: 0x402a1f, h: 0x5e3f2f },
  { id: 'gray',   label: 'CANOSO',  d: 0x383633, m: 0x5c5852, h: 0x827d74 },
  { id: 'auburn', label: 'COBRIZO', d: 0x331610, m: 0x59261b, h: 0x7d3a2a },
  { id: 'blonde', label: 'RUBIO',   d: 0x4d3c22, m: 0x7d653b, h: 0xad915c },
  { id: 'wine',   label: 'VINO',    d: 0x2e121a, m: 0x541f2e, h: 0x7a2f43 },
  { id: 'silver', label: 'PLATA',   d: 0x595854, m: 0x8c8a84, h: 0xbdbab1 }
];

export const HEADGEAR_OPTIONS: { id: HeadgearId; label: string }[] = [
  { id: 'none',    label: 'NINGUNO' },
  { id: 'cap',     label: 'GORRA' },
  { id: 'hood',    label: 'CAPUCHA' },
  { id: 'bandage', label: 'VENDAJE' },
  { id: 'scarf',   label: 'BUFANDA' }
];

export interface SurvivorAppearance {
  name: string;
  bodyType: BodyTypeId;
  skinTone: SkinToneId;
  topStyle: TopStyleId;
  coatStyle: CoatStyleId;
  shirtColor: ShirtColorId;
  bottomStyle: BottomStyleId;
  bottomColor: BottomColorId;
  hairStyle: HairStyleId;
  hairColor: HairColorId;
  headgear: HeadgearId;
}

export function sanitizeProfileName(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9ÁÉÍÓÚÑ _-]/g, '').trim().slice(0, 14);
  return cleaned || 'SUJETO-04';
}
