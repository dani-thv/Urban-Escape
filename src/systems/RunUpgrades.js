import { CARD_CONFIG as CARDS, ECONOMY } from '../config/GameplayBalance.js';
import { createRunRandom, debugRun, weightedPick } from './SegmentPlanner.js';

const PASSIVE_NAMES = {
  ammo: 'Bolsillos de munición', cadence: 'Cadencia', stride: 'Zancada', armor: 'Resistencia'
};
const percent = ratio => Math.round(ratio * 100);
const PASSIVES = Object.fromEntries(Object.entries(CARDS.passives).map(([id, config]) => [id, {
  ...config, name: PASSIVE_NAMES[id],
  details: {
    ammo: `+${config.step} al máximo y a la reserva`,
    cadence: `−${percent(config.step)} % al intervalo entre disparos`,
    stride: `+${percent(config.step)} % de velocidad en la calle`,
    armor: `−${percent(config.step)} % de daño a la salud`
  }[id]
}]));
const { sande, mask, injection, nail } = CARDS.tools;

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
      `Enfriamiento de ${injection.cooldown[1]} s`, `La inyección cuesta ${injection.healthCost[2]} HP`]
  },
  nail: {
    ...nail,
    name: 'Uña arrancada del barro',
    details: [
      `${nail.duration[0]} s: frena menos en las fisuras y evita el agarre`,
      `Enfriamiento de ${nail.cooldown[1]} s`, `Protege durante ${nail.duration[2]} s`
    ]
  }
};

const SUPPLIES = {
  heal: { name: 'Primeros auxilios', details: `Recupera ${ECONOMY.health.drink} HP`, type: 'salud' },
  bullets: { name: 'Caja de balas', details: `Añade ${ECONOMY.ammo.box} balas a la reserva`, type: 'munición' },
  respite: { name: 'Un respiro', details: `Aumenta en ${ECONOMY.supply.respiteLead} la distancia a LNX`, type: 'distancia' }
};

export const OFFER_SECONDS = CARDS.decisionTime;
export const OFFER_REROLLS = CARDS.rerolls;
export const TOOL_HAND_SECONDS = { mask: 0.66, injection: 0.63, nail: 0.83 };
export const MASK_BREATH_SECONDS = 2.25;
export const NAIL_RECOVERY_SECONDS = 0.86;

export class RunUpgrades {
  constructor(pistol, chase) {
    this.pistol = pistol;
    this.chase = chase;
    this.levels = { ammo: 0, cadence: 0, stride: 0, armor: 0 };
    this.tools = Array(5).fill(null);
    this.nextOffer = CARDS.interval;
    this.offer = null;
    this.nailRecovery = 0;
    this.timeToolLockout = 0;
    this.random = createRunRandom('cards');
  }

  get streetSpeed() { return 1 + this.levels.stride * PASSIVES.stride.step; }
  get timeScale() { return this.activeTool('sande') ? sande.timeScale : 1; }
  get parrying() { return Boolean(this.activeTool('injection')); }
  get protectedFromFissures() { return Boolean(this.activeTool('nail')); }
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

  startOffer(elapsedSeconds) {
    if (this.offer || elapsedSeconds < this.nextOffer) return false;
    this.nextOffer = elapsedSeconds + CARDS.interval;
    this.offer = { cards: this.draw(), rerolls: OFFER_REROLLS };
    this.logOffer('oferta');
    return true;
  }

  draw(previous = []) {
    const passive = Object.keys(PASSIVES).filter(id => this.levels[id] < PASSIVES[id].max);
    const tools = Object.keys(TOOL_CARDS).filter(id => {
      const equipped = this.tools.find(tool => tool?.id === id);
      return equipped ? equipped.level < TOOL_CARDS[id].duration.length : this.tools.includes(null);
    });
    const supplies = Object.keys(SUPPLIES);
    const buckets = [passive, tools, supplies].filter(bucket => bucket.length);
    const ids = [];
    for (const bucket of buckets) {
      const fresh = bucket.filter(id => !previous.includes(id));
      const choices = fresh.length ? fresh : bucket;
      ids.push(weightedPick(choices, id => this.cardWeight(id), this.random));
    }
    while (ids.length < 3) {
      // Exhausted upgrades yield different resources instead of repeated card types.
      const choices = supplies.filter(id => !ids.includes(id));
      const fresh = choices.filter(id => !previous.includes(id));
      ids.push(weightedPick(fresh.length ? fresh : choices, id => this.cardWeight(id), this.random));
    }
    if (previous.length && ids.every(id => previous.includes(id))) return null;
    for (let i = ids.length - 1; i > 0; i--) {
      const other = Math.floor(this.random() * (i + 1));
      [ids[i], ids[other]] = [ids[other], ids[i]];
    }
    return ids.map(id => {
      const tool = this.tools.find(slot => slot?.id === id);
      const card = TOOL_CARDS[id];
      if (card) {
        const level = (tool?.level ?? 0) + 1;
        return { id, name: card.name, details: card.details[level - 1], level, kind: 'Herramienta', rarity: card.rarity };
      }
      const passive = PASSIVES[id];
      return passive
        ? { id, ...passive, level: this.levels[id] + 1, kind: 'Mejora' }
        : { id, ...SUPPLIES[id], kind: 'Suministro' };
    });
  }

  cardWeight(id) {
    const unlockOrUpgrade = TOOL_CARDS[id] ?? PASSIVES[id];
    if (unlockOrUpgrade) return CARDS.rarity[unlockOrUpgrade.rarity];
    const { criticalHealth, lowHealth, lowAmmo, healthWeights, ammoWeights,
      respiteWeight, respiteDangerWeight } = ECONOMY.supply;
    if (id === 'heal') return healthWeights[this.chase.health <= criticalHealth ? 0 : this.chase.health <= lowHealth ? 1 : 2];
    if (id === 'bullets') return ammoWeights[this.pistol.rounds + this.pistol.reserve <= lowAmmo ? 0 :
      this.pistol.reserve < this.pistol.reserveCapacity ? 1 : 2];
    return respiteWeight + respiteDangerWeight * this.chase.getMonsterDangerRatio();
  }

  logOffer(event) {
    debugRun(event, {
      cards: this.offer.cards.map(({ id, level, rarity }) => ({ id, level, rarity })),
      lead: this.chase.monsterDistance,
      health: this.chase.health,
      ammo: this.pistol.rounds + this.pistol.reserve
    });
  }

  reroll() {
    if (!this.offer?.rerolls) return false;
    const cards = this.draw(this.offer.cards.map(card => card.id));
    if (!cards) return false;
    this.offer.cards = cards;
    this.offer.rerolls--;
    this.logOffer('reroll');
    return true;
  }

  choose(index) {
    const card = this.offer?.cards[index];
    if (!card) return;
    this.offer = null;
    const { id, level } = card;
    if (TOOL_CARDS[id]) {
      const existing = this.tools.find(tool => tool?.id === id);
      if (existing) existing.level = level;
      else this.tools[this.tools.indexOf(null)] = { id, level, active: 0, cooldown: 0, activation: 0 };
      return;
    }
    if (PASSIVES[id]) this.levels[id] = level;
    if (id === 'ammo') this.pistol.increaseReserve(PASSIVES.ammo.step);
    if (id === 'cadence') this.pistol.cadenceMultiplier = 1 - level * PASSIVES.cadence.step;
    if (id === 'armor') this.chase.damageMultiplier = 1 - level * PASSIVES.armor.step;
    if (id === 'heal') this.chase.heal();
    if (id === 'bullets') this.pistol.collect();
    if (id === 'respite') this.chase.increaseLead(ECONOMY.supply.respiteLead);
  }

  activate(index, underground) {
    const tool = this.tools[index];
    if (!tool || tool.active > 0 || tool.cooldown > 0) return;
    if (TOOL_HAND_SECONDS[tool.id] && this.handsBusy) return;
    if ((tool.id === 'sande' || tool.id === 'injection') &&
        (this.timeToolLockout > 0 || this.activeTool('sande') || this.activeTool('injection'))) return;
    if (underground && (tool.id === 'sande' || (underground.mode !== 'run' && tool.id !== 'injection'))) return;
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
