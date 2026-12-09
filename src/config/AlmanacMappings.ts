import { AMMO, SCRAP } from '@entities/StreetSupply';
import { FISSURE } from '@entities/RoadFissure';
import { ROAD_HOLE } from '@entities/RoadHole';
import { OBJECT_TYPES } from '@entities/WorldObject';

export const OBJECT_ALMANAC: Partial<Record<string, string>> = {
  [OBJECT_TYPES.CAR]: 'car',
  [OBJECT_TYPES.BARRIER_JUMP]: 'barrier',
  [OBJECT_TYPES.FOOD_STAND_DUCK]: 'stand',
  [OBJECT_TYPES.SHORTCUT]: 'shortcut',
  [OBJECT_TYPES.HEAL_ITEM]: 'heal',
  [SCRAP]: 'scrap',
  [AMMO]: 'ammo',
  [ROAD_HOLE]: 'hole',
  [FISSURE]: 'fissure'
};

export const DEATH_ALMANAC: Partial<Record<string, string>> = {
  scrap: 'scrap', car: 'car', barrier: 'barrier', stand: 'stand',
  'underground-fall': 'hole', underground: 'lnx', tentacles: 'fissure',
  mauler: 'mauler', cocoon: 'cocoon', 'ember-hit': 'ember', 'ember-burn': 'ember',
  wing: 'wing', caught: 'lnx', 'homunculus-acid': 'homunculus', 'homunculus-slam': 'homunculus'
};
