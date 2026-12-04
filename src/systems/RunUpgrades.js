import { CARD_CONFIG as CARDS, ECONOMY, WEAPONS } from '../config/GameplayBalance.js';
import { createRunRandom, debugRun, weightedPick } from './SegmentPlanner.js';

const PASSIVE_NAMES = {
  ammo: 'Bolsillos de munición', cadence: 'Cadencia', damage: 'Munición reforzada',
  handling: 'Disparo en carrera', reload: 'Recarga rápida', stride: 'Zancada', armor: 'Resistencia',
  fireResistance: 'Resistencia al fuego', luck: 'Suerte'
};
const percent = ratio => Math.round(ratio * 100);
const PASSIVES = Object.fromEntries(Object.entries(CARDS.passives).map(([id, config]) => [id, {
  ...config, name: PASSIVE_NAMES[id],
  details: {
    ammo: `+${config.step} al máximo y a la reserva`,
    cadence: `−${percent(config.step)} % al intervalo entre disparos`,
    damage: `+${percent(config.step)} % de daño por disparo`,
    handling: `−${percent(config.step)} % a la penalización al disparar`,
    reload: `−${percent(config.step)} % al tiempo de recarga`,
    stride: `+${percent(config.step)} % de velocidad en la calle`,
    armor: `−${percent(config.step)} % de daño a la salud`,
    fireResistance: `−${percent(config.step)} % de daño de las bolas de fuego y su quemadura`,
    luck: `+${percent(config.step)} puntos de suerte. Favorece cartas raras y suministros útiles`
  }[id]
}]));
const { sande, mask, injection, nail, grenade, anchor, lung, hammer, jumpPad } = CARDS.tools;

export const ROAD_TOOLS = new Set(['grenade', 'anchor', 'lung', 'hammer', 'jumpPad']);

export const TOOL_CARDS = {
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
      `−${percent(1 - mask.fallMultiplier)} % al caer y +${percent(mask.tunnelSpeed[0] - 1)} % en el túnel`,
      `+${percent(mask.tunnelSpeed[1] - 1)} % de velocidad en el túnel`, `Dura ${mask.duration[2]} s`,
      'Actívala para aguantar hasta el tercer golpe en el pozo'
    ]
  },
  injection: {
    ...injection,
    name: 'Inyección alienígena',
    details: [`Parry de ${injection.duration[0]} s. Cuesta ${injection.healthCost[0]} HP`,
      `Enfriamiento de ${injection.cooldown[1]} s`, `La inyección cuesta ${injection.healthCost[2]} HP`,
      'Atraviesa chatarra durante el parry']
  },
  nail: {
    ...nail,
    name: 'Uña arrancada del barro',
    details: [
      `${nail.duration[0]} s: frena menos en las fisuras y evita el agarre`,
      `Enfriamiento de ${nail.cooldown[1]} s`, `Protege durante ${nail.duration[2]} s`
    ]
  },
  anchor: {
    ...anchor,
    name: 'Clavija',
    details: [
      `Evita o corta el agarre del Volador. Cuesta ${anchor.healthCost[0]} HP y te frena`,
      `Clavarte cuesta ${anchor.healthCost[1]} HP`,
      `Dura ${anchor.duration[2]} s y se recarga en ${anchor.cooldown[2]} s`
    ]
  },
  lung: {
    ...lung,
    name: 'Pulmón de repuesto',
    details: [
      'Apaga la quemadura. Inmunidad al fuego y +25 % de velocidad durante 2 s',
      `El pulmón se recarga en ${lung.cooldown[1]} s`,
      '+38 % de velocidad durante 2 s'
    ]
  },
  hammer: {
    ...hammer,
    name: 'Martillo de demolición',
    details: [`Rompe chatarra, metal, coches, vallas y puestos en tu carril. Recarga en ${hammer.cooldown[0]} s`]
  },
  jumpPad: {
    ...jumpPad,
    name: 'Trampolín verde',
    details: [`Písalo para sobrevolar la calle. Aterrizar cuesta hasta ${jumpPad.landingDamage} HP`]
  },
  grenade: {
    ...grenade,
    name: 'Granada de demolición',
    details: [
      `${grenade.damage} de daño en el carril. Rompe tablones. Recarga en ${grenade.cooldown[0]} s`,
      `La granada se recarga en ${grenade.cooldown[1]} s`,
      `Mayor alcance de explosión. ${grenade.damage * grenade.sideDamage[2]} de daño en carriles vecinos`
    ]
  }
};

const SUPPLIES = {
  heal: { name: 'Primeros auxilios', details: `Recupera ${ECONOMY.health.drink} HP` },
  bullets: { name: 'Caja de balas', details: `Añade ${ECONOMY.ammo.box} balas a la reserva` },
  respite: { name: 'Un respiro', details: `Aumenta en ${ECONOMY.supply.respiteLead} la distancia a LNX` },
  reroll: {
    name: 'Otra oportunidad', details: `+${CARDS.rerollReward.amount} reroll para esta partida`,
    rarity: CARDS.rerollReward.rarity
  }
};

export function toolCardAt(id, level) {
  const card = TOOL_CARDS[id];
  return { id, name: card.name, details: card.details[level - 1], level, kind: 'Herramienta', rarity: card.rarity };
}

export const OFFER_SECONDS = CARDS.decisionTime;
export const TOOL_HAND_SECONDS = {
  mask: 0.66, injection: 0.63, nail: 0.83, grenade: grenade.duration[0],
  anchor: 0.60, lung: lung.changeTime, hammer: hammer.duration[0], jumpPad: jumpPad.duration[0]
};
export const MASK_BREATH_SECONDS = 2.25;
export const NAIL_RECOVERY_SECONDS = 0.86;

export class RunUpgrades {
  constructor(pistol, chase) {
    this.pistol = pistol;
    this.chase = chase;
    this.levels = Object.fromEntries(Object.keys(PASSIVES).map(id => [id, 0]));
    this.tools = Array(5).fill(null);
    this.nextOffer = CARDS.interval;
    this.rerolls = CARDS.startingRerolls;
    this.offer = null;
    this.nailRecovery = 0;
    this.timeToolLockout = 0;
    this.random = createRunRandom('cards');
  }

  get streetSpeed() { return 1 + this.levels.stride * PASSIVES.stride.step; }
  get luck() { return this.levels.luck * PASSIVES.luck.step; }
  get fireResistance() { return this.levels.fireResistance * PASSIVES.fireResistance.step; }
  get timeScale() { return this.activeTool('sande') ? sande.timeScale : 1; }
  get parrying() { return Boolean(this.activeTool('injection')); }
  get canPhaseScrap() { return (this.activeTool('injection')?.level ?? 0) >= injection.scrapPhaseLevel; }
  get protectedFromFissures() { return Boolean(this.activeTool('nail')); }
  get anchored() { return Boolean(this.activeTool('anchor')); }
  get fireproof() {
    const tool = this.activeTool('lung');
    return Boolean(tool && tool.active <= tool.activation - lung.changeTime);
  }
  get roadToolSpeed() {
    if (this.anchored) return anchor.speed;
    return this.fireproof ? lung.speed[this.activeTool('lung').level - 1] : 1;
  }
  get handsBusy() {
    return this.nailRecovery > 0 || this.tools.some(tool => tool?.active > 0 &&
      tool.activation - tool.active < (TOOL_HAND_SECONDS[tool.id] ?? 0));
  }
  get tunnelHitLimit() { return (this.activeTool('mask')?.level ?? 0) >= mask.extraHitLevel ? 3 : 2; }
  get tunnelSpeed() {
    const level = this.activeTool('mask')?.level ?? 0;
    return mask.tunnelSpeed[level - 1] ?? 1;
  }

  activeTool(id) {
    return this.tools.find(tool => tool?.id === id && tool.active > 0);
  }

  startOffer(elapsedSeconds, canSwapWeapon = true) {
    if (this.offer || elapsedSeconds < this.nextOffer) return false;
    this.nextOffer = elapsedSeconds + CARDS.interval;
    this.offer = { cards: this.draw([], canSwapWeapon), canSwapWeapon };
    this.logOffer('oferta');
    return true;
  }

  draw(previous = [], canSwapWeapon = true) {
    const passive = Object.keys(PASSIVES).filter(id => this.levels[id] < PASSIVES[id].max);
    const tools = Object.keys(TOOL_CARDS).filter(id => {
      const equipped = this.tools.find(tool => tool?.id === id);
      return equipped ? equipped.level < TOOL_CARDS[id].duration.length : this.tools.includes(null);
    });
    const weapons = canSwapWeapon ? Object.keys(WEAPONS).filter(id => WEAPONS[id].rarity && this.pistol.id !== id) : [];
    const pool = [...passive, ...tools, ...weapons, ...Object.keys(SUPPLIES)];
    const fresh = pool.filter(id => !previous.includes(id));
    if (!fresh.length) return null;
    const ids = [];
    while (ids.length < 3) {
      const choices = fresh.length ? fresh : pool;
      const id = weightedPick(choices, candidate => this.cardWeight(candidate), this.random);
      ids.push(id);
      pool.splice(pool.indexOf(id), 1);
      if (fresh.length) fresh.splice(fresh.indexOf(id), 1);
    }
    for (let i = ids.length - 1; i > 0; i--) {
      const other = Math.floor(this.random() * (i + 1));
      [ids[i], ids[other]] = [ids[other], ids[i]];
    }
    return ids.map(id => {
      const tool = this.tools.find(slot => slot?.id === id);
      const card = TOOL_CARDS[id];
      if (card) {
        const level = (tool?.level ?? 0) + 1;
        return toolCardAt(id, level);
      }
      if (WEAPONS[id]) return { id, ...WEAPONS[id], kind: 'Reemplaza tu arma' };
      const passive = PASSIVES[id];
      return passive
        ? { id, ...passive, level: this.levels[id] + 1, kind: 'Mejora' }
        : { id, ...SUPPLIES[id], kind: 'Suministro' };
    });
  }

  cardWeight(id) {
    const rarity = (TOOL_CARDS[id] ?? PASSIVES[id] ?? WEAPONS[id] ?? SUPPLIES[id]).rarity;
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

  logOffer(event) {
    debugRun(event, {
      cards: this.offer.cards.map(({ id, level, rarity }) => ({ id, level, rarity })),
      lead: this.chase.monsterDistance,
      health: this.chase.health,
      ammo: this.pistol.rounds + this.pistol.reserve,
      luck: this.levels.luck,
      rerolls: this.rerolls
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

  choose(index) {
    const card = this.offer?.cards[index];
    if (!card) return;
    this.offer = null;
    const { id, level } = card;
    if (WEAPONS[id]) {
      this.pistol.equip(id);
      return;
    }
    if (TOOL_CARDS[id]) {
      this.equipTool(id, level);
      return;
    }
    if (PASSIVES[id]) this.levels[id] = level;
    if (id === 'ammo') this.pistol.increaseReserve(PASSIVES.ammo.step);
    if (id === 'cadence') this.pistol.cadenceMultiplier = 1 - level * PASSIVES.cadence.step;
    if (id === 'damage') this.pistol.damageMultiplier = 1 + level * PASSIVES.damage.step;
    if (id === 'handling') this.pistol.dragMultiplier = 1 - level * PASSIVES.handling.step;
    if (id === 'reload') this.pistol.reloadMultiplier = 1 - level * PASSIVES.reload.step;
    if (id === 'armor') this.setArmorLevel(level);
    if (id === 'heal') this.chase.heal();
    if (id === 'bullets') this.pistol.collect();
    if (id === 'respite') this.chase.increaseLead(ECONOMY.supply.respiteLead);
    if (id === 'reroll') this.rerolls += CARDS.rerollReward.amount;
  }

  equipTool(id, level) {
    const existing = this.tools.find(tool => tool?.id === id);
    if (existing) existing.level = level;
    else {
      const slot = this.tools.indexOf(null);
      if (slot !== -1) this.tools[slot] = { id, level, active: 0, cooldown: 0, activation: 0 };
    }
  }

  setArmorLevel(level) {
    this.levels.armor = level;
    this.chase.damageMultiplier = 1 - level * PASSIVES.armor.step;
  }

  activate(index, underground) {
    const tool = this.tools[index];
    if (!tool || tool.active > 0 || tool.cooldown > 0) return;
    if (TOOL_HAND_SECONDS[tool.id] && this.handsBusy) return;
    if ((tool.id === 'sande' || tool.id === 'injection') &&
        (this.timeToolLockout > 0 || this.activeTool('sande') || this.activeTool('injection'))) return;
    if (underground && (tool.id === 'sande' || ROAD_TOOLS.has(tool.id) ||
        (underground.mode !== 'run' && tool.id !== 'injection'))) return;
    const card = TOOL_CARDS[tool.id];
    const cost = card.healthCost?.[tool.level - 1] ?? 0;
    if (this.chase.health <= cost) return;
    this.chase.health -= cost;
    tool.active = card.duration[tool.level - 1];
    tool.activation = tool.active;
    return tool.id;
  }

  end(tool) {
    tool.active = 0;
    tool.cooldown = TOOL_CARDS[tool.id].cooldown[tool.level - 1];
    if (tool.id === 'sande' || tool.id === 'injection') this.timeToolLockout = CARDS.timeToolLockout;
  }

  enterUnderground() {
    const sande = this.activeTool('sande');
    if (sande) this.end(sande);
    return this.activeTool('mask') ? mask.fallMultiplier : 1;
  }

  update(delta) {
    this.nailRecovery = Math.max(0, this.nailRecovery - delta);
    this.timeToolLockout = Math.max(0, this.timeToolLockout - delta);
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
    return nailEnded;
  }
}
