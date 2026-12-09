import { CARD_CONFIG as CARDS, ECONOMY, POWER_CONFIG as POWER, WEAPONS } from '@config/GameplayBalance';
import { createRunRandom, debugRun, weightedPick } from '@systems/world/SegmentPlanner';

import type { Pistol } from '@systems/combat/Pistol';
import type { ChaseSystem } from '@systems/world/ChaseSystem';

type PassiveId = keyof typeof CARDS.passives;
export type ToolId = keyof typeof CARDS.tools;
type WeaponId = keyof typeof WEAPONS;
type SupplyId = keyof typeof SUPPLIES;
type CardId = PassiveId | ToolId | WeaponId | SupplyId;
type Rarity = keyof typeof CARDS.rarity;

interface Card {
  id: CardId;
  name: string;
  kind: string;
  details?: string;
  icon?: string;
  rarity?: Rarity;
  level?: number;
}

interface ToolCard {
  name: string;
  details: string[];
  rarity: Rarity;
  duration: number[];
  cooldown: number[];
  floor: number;
  healthCost?: number[];
}

export interface EquippedTool {
  id: ToolId;
  level: number;
  active: number;
  cooldown: number;
  activation: number;
}

type Offer = { cards: Card[]; canSwapWeapon: boolean };

const PASSIVE_NAMES: Record<PassiveId, string> = {
  ammo: 'Bolsillos de munición', magazine: 'Cargador ampliado', cadence: 'Cadencia', damage: 'Munición reforzada',
  handling: 'Disparo en carrera', reload: 'Recarga rápida', stride: 'Zancada', armor: 'Resistencia',
  fireResistance: 'Resistencia al fuego', luck: 'Suerte',
  cooldown: 'Circuito de reserva', pickup: 'Alcance de recogida', vitality: 'Pulso reforzado', grace: 'Recuperación de impacto'
};
const percent = (ratio: number) => Math.round(ratio * 100);
const PASSIVES = Object.fromEntries((Object.entries(CARDS.passives) as [PassiveId, typeof CARDS.passives[PassiveId]][]).map(([id, config]) => [id, {
  ...config, name: PASSIVE_NAMES[id],
  details: {
    ammo: `+${config.step} al máximo y a la reserva`,
    magazine: `+${config.step} balas por cargador en cualquier arma`,
    cadence: `−${percent(config.step)} % al intervalo entre disparos`,
    damage: `+${percent(config.step)} % de daño por disparo`,
    handling: `−${percent(config.step)} % a la penalización al disparar`,
    reload: `−${percent(config.step)} % al tiempo de recarga`,
    stride: `+${percent(config.step)} % de velocidad en la calle`,
    armor: `−${percent(config.step)} % de daño a la salud`,
    fireResistance: `−${percent(config.step)} % de daño de las bolas de fuego y su quemadura`,
    luck: `+${percent(config.step)} puntos de suerte. Favorece cartas raras y suministros útiles`,
    cooldown: `−${percent(config.step)} % de enfriamiento. Mayor espera entre efectos temporales`,
    pickup: `+${percent(config.step)} puntos de alcance lateral. Los suministros de borde rinden menos`,
    vitality: `+${config.step} HP máximos. Recuperas un ${percent(ECONOMY.health.bonusHealingTradeoff)} % menos por nivel`,
    grace: `+${config.step} s de gracia tras un choque. Te frenas durante la protección adicional`
  }[id]
}])) as Record<PassiveId, { name: string; details: string; group: string; max: number; step: number; rarity: Rarity; icon?: string }>;
const { sande, mask, injection, nail, grenade, anchor, lung, hammer, jumpPad, strength } = CARDS.tools;

export const ROAD_TOOLS = new Set(['grenade', 'anchor', 'lung', 'hammer', 'jumpPad']);

export const TOOL_CARDS: Record<ToolId, ToolCard> = {
  sande: {
    ...sande,
    name: 'Sandevistan',
    details: [`El mundo va al ${percent(sande.timeScale)} % durante ${sande.duration[0]} s`,
      `Dura ${sande.duration[1]} s`, `Enfriamiento de ${sande.cooldown[2]} s`]
  },
  mask: {
    ...mask,
    name: 'Máscara del pozo',
    details: [
      `−${percent(1 - mask.fallMultiplier)} % al caer y +${percent(mask.tunnelSpeed[0] - 1)} % vel. en el túnel`,
      `+${percent(mask.tunnelSpeed[1] - 1)} % de velocidad en el túnel`,
      `Dura ${mask.duration[2]} s y +${percent(mask.tunnelSpeed[2] - 1)} % vel. en el túnel`,
      `+${percent(mask.tunnelSpeed[3] - 1)} % vel. y aguanta hasta 3 golpes en el pozo (+enfriamiento)`
    ]
  },
  injection: {
    ...injection,
    name: 'Inyección alienígena',
    details: [`Parry de ${injection.duration[0]} s. Cuesta ${injection.healthCost[0]} HP`,
      `Enfriamiento de ${injection.cooldown[1]} s`, `La inyección cuesta ${injection.healthCost[2]} HP`,
      'Atraviesa chatarra durante el parry. Cuesta más vida y tarda más en recargar']
  },
  nail: {
    ...nail,
    name: 'Uña arrancada del barro',
    details: [
      `${nail.duration[0]} s tras comerla: inmune al daño y agarre de fisuras (${Math.round(nail.fissureDrag[0] * 100)}% vel.)`,
      `Protege ${nail.duration[1]} s · enfriamiento de ${nail.cooldown[1]} s`,
      `Protege ${nail.duration[2]} s · enfriamiento de ${nail.cooldown[2]} s`,
      `Protege ${nail.duration[3]} s · respuesta rápida (${nail.cooldown[3]} s de enfriamiento)`
    ]
  },
  anchor: {
    ...anchor,
    name: 'Clavija',
    details: [
      `Evita o corta el agarre del Volador. Cuesta ${anchor.healthCost[0]} HP y te frena`,
      `Clavarte cuesta ${anchor.healthCost[1]} HP`,
      `Dura ${anchor.duration[2]} s y se recarga en ${anchor.cooldown[2]} s`,
      `Si ya te agarró el Volador, al soltarte ganas ${anchor.returnLead} de ventaja. Te frena más y cuesta más HP`
    ]
  },
  lung: {
    ...lung,
    name: 'Pulmón de repuesto',
    details: [
      `Apaga la quemadura. Inmunidad al fuego y +${percent(lung.speed[0] - 1)} % de velocidad durante 2 s`,
      `El pulmón se recarga en ${lung.cooldown[1]} s`,
      `+${percent(lung.speed[2] - 1)} % de velocidad e inmunidad durante ${lung.duration[2].toFixed(1)} s`,
      `Al terminar absorbe hasta ${lung.fireBuffer} de fuego durante ${lung.bufferSeconds} s. Menos impulso y más enfriamiento`
    ]
  },
  hammer: {
    ...hammer,
    name: 'Martillo de demolición',
    details: [
      `Rompe chatarra, metal, coches, vallas y puestos en tu carril. Recarga en ${hammer.cooldown[0]} s`,
      `El martillo se recarga en ${hammer.cooldown[1]} s`,
      'Puedes golpear desde más lejos',
      `Tras un impacto puede tirar otra valla o puesto. Cuesta ${hammer.healthCost[3]} HP y tarda más en recargar`
    ]
  },
  jumpPad: {
    ...jumpPad,
    name: 'Trampolín verde',
    details: [
      `Sobrevuela la calle. Aterrizar cuesta hasta ${jumpPad.landingDamage[0]} HP`,
      `El trampolín se recarga en ${jumpPad.cooldown[1]} s`,
      `El aterrizaje cuesta hasta ${jumpPad.landingDamage[2]} HP`,
      'En lo alto esquivas un agarre del Volador. Menos impulso y aterrizaje más duro'
    ]
  },
  grenade: {
    ...grenade,
    name: 'Granada de demolición',
    details: [
      `${grenade.damage[0]} de daño en el carril. Daña tablones. Recarga en ${grenade.cooldown[0]} s`,
      `La granada se recarga en ${grenade.cooldown[1]} s`,
      `${grenade.damage[2]} de daño y más alcance de explosión`,
      'Interrumpe ataques en el área. Menos daño directo y mayor enfriamiento'
    ]
  },
  strength: {
    ...strength,
    name: 'Húmero',
    details: [
      `Parte el húmero y gana +${percent(strength.damageBonus[0])} % de daño durante ${strength.duration[0]} s`,
      `+${percent(strength.damageBonus[1])} % de daño durante ${strength.duration[1]} s`,
      `+${percent(strength.damageBonus[2])} % de daño durante ${strength.duration[2]} s`,
      `+${percent(strength.damageBonus[3])} % de daño durante ${strength.duration[3]} s y menor enfriamiento`
    ]
  }
};

const DEMOLITION_TOOLS = new Set(['grenade', 'hammer', 'jumpPad']);
const TIME_TOOLS = new Set(['sande', 'injection']);
const SUPPLY_TYPES = { heal: 'medical', bullets: 'supplies', respite: 'escape', reroll: 'reroll' };

function isTool(id: CardId): id is ToolId {
  return id in TOOL_CARDS;
}

function isWeapon(id: CardId): id is WeaponId {
  return id in WEAPONS;
}

function isPassive(id: CardId): id is PassiveId {
  return id in PASSIVES;
}

function offerType(id: CardId) {
  if (isTool(id)) return 'tool';
  if (isWeapon(id)) return 'weapon';
  return isPassive(id) ? PASSIVES[id].group : SUPPLY_TYPES[id];
}

const SUPPLIES: Record<'heal' | 'bullets' | 'respite' | 'reroll', { name: string; details: string; rarity?: Rarity }> = {
  heal: { name: 'Primeros auxilios', details: `Recupera ${ECONOMY.health.drink} HP` },
  bullets: { name: 'Caja de balas', details: `Añade ${ECONOMY.ammo.box} balas a la reserva` },
  respite: { name: 'Un respiro', details: `Aumenta en ${ECONOMY.supply.respiteLead} la distancia a LNX` },
  reroll: {
    name: 'Otra oportunidad', details: `+${CARDS.rerollReward.amount} reroll para esta partida`,
    rarity: CARDS.rerollReward.rarity
  }
};

export function toolCardAt(id: ToolId, level: number): Card {
  const card = TOOL_CARDS[id];
  const kind = level === 1 ? 'Nueva herramienta' : 'Mejora de herramienta';
  return { id, name: card.name, details: card.details[level - 1], level, kind,
    rarity: level === card.duration.length && level >= CARDS.rareToolLevel ? 'rare' : card.rarity };
}

export const OFFER_SECONDS = CARDS.decisionTime;
export const TOOL_HAND_SECONDS = {
  mask: 0.66, injection: 0.63, nail: nail.eatTime, grenade: grenade.duration[0],
  anchor: 0.60, lung: lung.changeTime, hammer: hammer.duration[0], jumpPad: jumpPad.duration[0],
  strength: 0.72
} satisfies Partial<Record<ToolId, number>>;
const handSeconds: Partial<Record<ToolId, number>> = TOOL_HAND_SECONDS;
export const MASK_BREATH_SECONDS = 2.25;
export const NAIL_RECOVERY_SECONDS = 0.86;

export class RunUpgrades {
  declare pistol: Pistol;
  declare chase: ChaseSystem;
  declare levels: Record<PassiveId, number>;
  declare tools: (EquippedTool | null)[];
  declare offer: Offer | null;
  declare random: () => number;
  declare nextOffer: number;
  declare rerolls: number;
  declare rerollsEarned: number;
  declare nailRecovery: number;
  declare timeToolLockout: number;
  declare demolitionLockout: number;
  declare fireBuffer: number;
  declare fireBufferTime: number;

  constructor(pistol: Pistol, chase: ChaseSystem) {
    this.pistol = pistol;
    this.chase = chase;
    this.levels = Object.fromEntries(Object.keys(PASSIVES).map(id => [id, 0])) as Record<PassiveId, number>;
    this.tools = Array(5).fill(null);
    this.nextOffer = CARDS.interval;
    this.rerolls = CARDS.startingRerolls;
    this.rerollsEarned = 0;
    this.offer = null;
    this.nailRecovery = 0;
    this.timeToolLockout = 0;
    this.demolitionLockout = 0;
    this.fireBuffer = 0;
    this.fireBufferTime = 0;
    this.random = createRunRandom('cards');
  }

  get streetSpeed() { return 1 + this.levels.stride * PASSIVES.stride.step; }
  get pickupTolerance() { return this.pickupReach(CARDS.pickupTolerance); }

  pickupReach(base: number) {
    return Math.min(CARDS.maxPickupTolerance, base + this.levels.pickup * PASSIVES.pickup.step);
  }
  get impactGrace() { return ECONOMY.health.impactGrace + this.levels.grace * PASSIVES.grace.step; }

  get power() {
    return Object.values(this.levels).reduce((points, level) => points + level * POWER.points.passive, 0) +
      (this.pistol.id !== 'pistol' ? POWER.points.weapon : 0) +
      this.tools.reduce((points, tool) => points + (tool ? POWER.points.tool + (tool.level - 1) * POWER.points.toolLevel : 0), 0);
  }

  difficultyAt(seconds: number) {
    const minutes = seconds / 60;
    const next = POWER.curve.findIndex(([minute]) => minute > minutes);
    const right = next < 0 ? POWER.curve.at(-1)! : POWER.curve[next];
    const left = next < 0 ? right : POWER.curve[next - 1];
    const progress = left === right ? 0 : (minutes - left[0]) / (right[0] - left[0]);
    const expected = left[1] + (right[1] - left[1]) * progress;
    const baseline = left[2] + (right[2] - left[2]) * progress;
    const power = this.power;
    const adaptive = Math.min(POWER.maxAdaptive, Math.max(0, power - expected - POWER.tolerance) * POWER.step);
    return { power, expected, baseline, threat: baseline + adaptive, adaptive };
  }

  get luck() { return this.levels.luck * PASSIVES.luck.step; }
  get fireResistance() { return this.levels.fireResistance * PASSIVES.fireResistance.step; }
  get timeScale() { return this.activeTool('sande') ? sande.timeScale : 1; }
  get parrying() { return Boolean(this.activeTool('injection')); }
  get canPhaseScrap() { return (this.activeTool('injection')?.level ?? 0) >= injection.scrapPhaseLevel; }
  get protectedFromFissures() {
    const tool = this.activeTool('nail');
    return Boolean(tool && tool.activation - tool.active >= nail.eatTime);
  }
  get fissureDrag() {
    const level = this.activeTool('nail')?.level ?? 1;
    return nail.fissureDrag[level - 1] ?? nail.fissureDrag[0];
  }
  get anchored() { return Boolean(this.activeTool('anchor')); }
  get fireproof() {
    const tool = this.activeTool('lung');
    return Boolean(tool && tool.active <= tool.activation - lung.changeTime);
  }
  get roadToolSpeed() {
    if (this.anchored) return anchor.speed[this.activeTool('anchor')!.level - 1];
    return this.fireproof ? lung.speed[this.activeTool('lung')!.level - 1] : 1;
  }
  get handsBusy() {
    return this.nailRecovery > 0 || this.tools.some(tool => tool && tool.active > 0 &&
      tool.activation - tool.active < (handSeconds[tool.id] ?? 0));
  }
  get tunnelHitLimit() { return (this.activeTool('mask')?.level ?? 0) >= mask.extraHitLevel ? 3 : 2; }
  get tunnelSpeed() {
    const level = this.activeTool('mask')?.level ?? 0;
    return mask.tunnelSpeed[level - 1] ?? 1;
  }

  activeTool(id: ToolId) {
    return this.tools.find(tool => tool?.id === id && tool.active > 0);
  }

  startOffer(elapsedSeconds: number, canSwapWeapon = true) {
    if (this.offer || elapsedSeconds < this.nextOffer) return false;
    this.nextOffer = elapsedSeconds + CARDS.interval;
    this.offer = { cards: this.draw([], canSwapWeapon)!, canSwapWeapon };
    this.logOffer('oferta');
    return true;
  }

  nextToolLevel(id: ToolId) {
    const equipped = this.tools.find(tool => tool?.id === id);
    if (!equipped) return this.tools.includes(null) ? 1 : null;
    const next = equipped.level + 1;
    return next <= TOOL_CARDS[id].duration.length ? next : null;
  }

  draw(previous: CardId[] = [], canSwapWeapon = true): Card[] | null {
    const passive = (Object.keys(PASSIVES) as PassiveId[]).filter(id => this.levels[id] < PASSIVES[id].max);
    const tools = (Object.keys(TOOL_CARDS) as ToolId[]).filter(id => this.nextToolLevel(id) !== null);
    const weapons = canSwapWeapon ? (Object.keys(WEAPONS) as WeaponId[]).filter(id => 'rarity' in WEAPONS[id] && this.pistol.id !== id) : [];
    const supplies = (Object.keys(SUPPLIES) as SupplyId[]).filter(id => id !== 'reroll' ||
      (this.rerolls < CARDS.rerollReward.cap && this.rerollsEarned < CARDS.rerollReward.perRun));
    let pool = [...passive, ...tools, ...weapons, ...supplies];
    if (pool.every(id => previous.includes(id))) return null;
    const useful = (id: CardId) => id === 'heal' ? this.chase.health < this.chase.maxHealth :
      id === 'bullets' ? this.pistol.reserve < this.pistol.reserveCapacity :
      id !== 'respite' || this.chase.getMonsterDangerRatio() > 0;
    const ids: CardId[] = [];
    while (ids.length < CARDS.offerSize && pool.length) {
      const fresh = pool.filter(id => !previous.includes(id));
      const eligible = fresh.length ? fresh : pool;
      const live = eligible.filter(useful);
      const id = weightedPick(live.length ? live : eligible, candidate => this.cardWeight(candidate), this.random)!;
      ids.push(id);
      pool = pool.filter(candidate => offerType(candidate) !== offerType(id));
    }
    for (let i = ids.length - 1; i > 0; i--) {
      const other = Math.floor(this.random() * (i + 1));
      [ids[i], ids[other]] = [ids[other], ids[i]];
    }
    return ids.map(id => {
      if (isTool(id)) return toolCardAt(id, this.nextToolLevel(id)!);
      if (isWeapon(id)) return { id, ...WEAPONS[id], kind: 'Reemplaza tu arma' };
      return isPassive(id)
        ? { id, ...PASSIVES[id], level: this.levels[id] + 1, kind: 'Mejora' }
        : { id, ...SUPPLIES[id], kind: 'Suministro' };
    });
  }

  cardWeight(id: CardId) {
    const weapon: { name: string; rarity?: Rarity } | null = isWeapon(id) ? WEAPONS[id] : null;
    const rarity = isTool(id) ? toolCardAt(id, this.nextToolLevel(id)!).rarity :
      isPassive(id) ? PASSIVES[id].rarity :
        weapon ? weapon.rarity : SUPPLIES[id as SupplyId].rarity;
    if (rarity) {
      const boost = rarity === 'rare' ? this.luck : rarity === 'uncommon' ? this.luck / 2 : 0;
      return CARDS.rarity[rarity] * (1 + boost);
    }
    const { criticalHealth, lowHealth, lowAmmo, healthWeights, ammoWeights,
      respiteWeight, respiteDangerWeight } = ECONOMY.supply;
    if (id === 'heal') {
      const base = healthWeights[2];
      const target = this.chase.health <= criticalHealth ? healthWeights[0] :
        this.chase.health <= lowHealth ? healthWeights[1] : base;
      return base + (target - base) * this.luck;
    }
    if (id === 'bullets') {
      const base = ammoWeights[2];
      const target = this.pistol.reserve >= this.pistol.reserveCapacity ? base :
        this.pistol.rounds + this.pistol.reserve <= lowAmmo ? ammoWeights[0] : ammoWeights[1];
      return base + (target - base) * this.luck;
    }
    const danger = Math.max(0, 2 * this.chase.getMonsterDangerRatio() - 1);
    return respiteWeight + respiteDangerWeight * danger * this.luck;
  }

  logOffer(event: string) {
    debugRun(event, {
      cards: this.offer!.cards.map(({ id, level, rarity }) => ({ id, level, rarity })),
      lead: this.chase.monsterDistance,
      health: this.chase.health,
      ammo: this.pistol.rounds + this.pistol.reserve,
      luck: this.levels.luck,
      rerolls: this.rerolls,
      tuning: this.difficultyAt(this.chase.elapsedTime)
    });
  }

  reroll() {
    if (!this.offer || this.rerolls <= 0) return false;
    const cards = this.draw(this.offer.cards.map(card => card.id), this.offer.canSwapWeapon);
    if (!cards) return false;
    this.offer.cards = cards;
    this.rerolls--;
    this.logOffer('reroll');
    return true;
  }

  choose(index: number) {
    const card = this.offer?.cards[index];
    if (!card) return;
    this.offer = null;
    const { id, level } = card;
    if (isWeapon(id)) {
      this.pistol.equip(id);
      return;
    }
    if (isTool(id)) {
      if (this.nextToolLevel(id) === level) this.equipTool(id, level!);
      return;
    }
    if (isPassive(id)) this.levels[id] = level!;
    if (id === 'ammo') this.pistol.increaseReserve(PASSIVES.ammo.step);
    if (id === 'magazine') {
      this.pistol.capacityBonus += PASSIVES.magazine.step;
      this.pistol.rounds += PASSIVES.magazine.step;
    }
    if (id === 'cadence') this.pistol.cadenceMultiplier = 1 - level! * PASSIVES.cadence.step;
    if (id === 'damage') this.pistol.damageMultiplier = 1 + level! * PASSIVES.damage.step;
    if (id === 'handling') this.pistol.dragMultiplier = 1 - level! * PASSIVES.handling.step;
    if (id === 'reload') this.pistol.reloadMultiplier = 1 - level! * PASSIVES.reload.step;
    if (id === 'armor') this.setArmorLevel(level!);
    if (id === 'vitality') {
      const bonus = Math.min(ECONOMY.health.maxBonus, PASSIVES.vitality.step * level!);
      const previous = this.chase.maxHealth;
      this.chase.maxHealth = ECONOMY.health.max + bonus;
      this.chase.health += this.chase.maxHealth - previous;
      this.chase.healingMultiplier = 1 - level! * ECONOMY.health.bonusHealingTradeoff;
    }
    if (id === 'heal') this.chase.heal();
    if (id === 'bullets') this.pistol.collect();
    if (id === 'respite') this.chase.increaseLead(ECONOMY.supply.respiteLead);
    if (id === 'reroll') {
      this.rerolls = Math.min(CARDS.rerollReward.cap, this.rerolls + CARDS.rerollReward.amount);
      this.rerollsEarned += CARDS.rerollReward.amount;
    }
  }

  equipTool(id: ToolId, level: number) {
    const existing = this.tools.find(tool => tool?.id === id);
    if (existing) existing.level = level;
    else {
      const slot = this.tools.indexOf(null);
      if (slot !== -1) this.tools[slot] = { id, level, active: 0, cooldown: 0, activation: 0 };
    }
  }

  setArmorLevel(level: number) {
    this.levels.armor = level;
    this.chase.damageMultiplier = 1 - level! * PASSIVES.armor.step;
  }

  activate(index: number, underground?: { mode: string } | null) {
    const tool = this.tools[index];
    if (!tool || tool.active > 0 || tool.cooldown > 0) return;
    if (handSeconds[tool.id] && this.handsBusy) return;
    if (TIME_TOOLS.has(tool.id) &&
        (this.timeToolLockout > 0 || this.activeTool('sande') || this.activeTool('injection'))) return;
    if (DEMOLITION_TOOLS.has(tool.id) && this.demolitionLockout > 0) return;
    if (underground && (tool.id === 'sande' || ROAD_TOOLS.has(tool.id) ||
        (underground.mode !== 'run' && tool.id !== 'injection'))) return;
    const card = TOOL_CARDS[tool.id];
    const cost = card.healthCost?.[tool.level - 1] ?? 0;
    if (this.chase.health <= cost) return;
    this.chase.health -= cost;
    if (cost) this.chase.lastDamage = this.chase.elapsedTime;
    if (tool.id === 'lung') this.fireBuffer = this.fireBufferTime = 0;
    if (DEMOLITION_TOOLS.has(tool.id)) this.demolitionLockout = CARDS.demolitionLockout;
    const extraWindup = tool.id === 'nail' ? nail.eatTime
      : tool.id === 'lung' ? lung.changeTime
        : tool.id === 'strength' ? TOOL_HAND_SECONDS.strength : 0;
    tool.active = card.duration[tool.level - 1] + extraWindup;
    tool.activation = tool.active;
    return tool.id;
  }

  end(tool: EquippedTool) {
    tool.active = 0;
    const card = TOOL_CARDS[tool.id];
    const factor = Math.max(CARDS.globalCooldownFloor, 1 - this.levels.cooldown * PASSIVES.cooldown.step);
    tool.cooldown = Math.max(CARDS.cooldownFloor, card.floor, card.cooldown[tool.level - 1] * factor);
    if (TIME_TOOLS.has(tool.id)) this.timeToolLockout = CARDS.timeToolLockout + this.levels.cooldown * CARDS.timeLockPerCooldown;
    if (tool.id === 'lung' && tool.level >= lung.rebreatherLevel) {
      this.fireBuffer = lung.fireBuffer;
      this.fireBufferTime = lung.bufferSeconds;
    }
  }

  absorbFire(amount: number) {
    if (!this.fireBufferTime) return amount;
    const absorbed = Math.min(amount, this.fireBuffer);
    this.fireBuffer -= absorbed;
    return amount - absorbed;
  }

  enterUnderground() {
    const sande = this.activeTool('sande');
    if (sande) this.end(sande);
    return this.activeTool('mask') ? mask.fallMultiplier : 1;
  }

  update(delta: number) {
    this.nailRecovery = Math.max(0, this.nailRecovery - delta);
    this.timeToolLockout = Math.max(0, this.timeToolLockout - delta);
    this.demolitionLockout = Math.max(0, this.demolitionLockout - delta);
    this.fireBufferTime = Math.max(0, this.fireBufferTime - delta);
    let nailEnded = false;
    for (const tool of this.tools) {
      if (!tool) continue;
      if (tool.active > 0) {
        tool.active -= delta;
        if (tool.active <= 0) {
          this.end(tool);
          if (tool.id === 'nail') {
            this.nailRecovery = NAIL_RECOVERY_SECONDS;
            nailEnded = true;
          }
        }
      } else {
        tool.cooldown = Math.max(0, tool.cooldown - delta);
      }
    }
    this.pistol.tempDamageMultiplier = this.activeTool('strength')
      ? 1 + strength.damageBonus[this.activeTool('strength')!.level - 1]
      : 1;
    return nailEnded;
  }
}
