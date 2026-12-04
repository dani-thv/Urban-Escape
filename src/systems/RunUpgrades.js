const PASSIVES = {
  ammo: { name: 'Bolsillos de munición', details: '+6 al máximo y a la reserva', max: 3 },
  cadence: { name: 'Cadencia', details: '−10 % al intervalo entre disparos', max: 3 },
  stride: { name: 'Zancada', details: '+4 % de velocidad en la calle', max: 3 },
  armor: { name: 'Resistencia', details: '−8 % de daño a la salud', max: 3 }
};

export const TOOL_CARDS = {
  sande: {
    name: 'Sandevistan',
    details: ['El mundo va al 40 % durante 3 s', '+1 s de duración', 'Enfriamiento de 24 s'],
    duration: [3, 4, 4], cooldown: [30, 30, 24]
  },
  mask: {
    name: 'Máscara del pozo',
    details: [
      'Mitad del daño al caer y +15 % en el túnel', '+25 % de velocidad en el túnel', '+4 s de duración',
      'Actívala para aguantar hasta el tercer golpe en el pozo'
    ],
    duration: [15, 15, 19, 19], cooldown: [25, 25, 25, 25]
  },
  injection: {
    name: 'Inyección alienígena',
    details: ['Parry de 1 s. Cuesta 12 HP', 'Enfriamiento de 22 s', 'La inyección cuesta 7 HP'],
    duration: [1, 1, 1], cooldown: [30, 22, 22], healthCost: [12, 12, 7]
  },
  nail: {
    name: 'Uña arrancada del barro',
    details: [
      '2 s: frena menos en las fisuras y evita el agarre',
      'Enfriamiento de 19 s', '+1 s de protección en fisuras'
    ],
    duration: [2, 2, 3], cooldown: [26, 19, 19]
  }
};

const SUPPLIES = {
  heal: { name: 'Primeros auxilios', details: 'Recupera 25 HP' },
  bullets: { name: 'Caja de balas', details: 'Añade 6 balas a la reserva' },
  respite: { name: 'Un respiro', details: 'Aumenta en 20 la distancia a LNX' }
};

export const OFFER_SECONDS = 10;
export const OFFER_REROLLS = 3;
const OFFER_INTERVAL_SECONDS = 15;
export const TOOL_HAND_SECONDS = { mask: 0.66, injection: 0.63, nail: 0.83 };
export const MASK_BREATH_SECONDS = 2.25;
export const NAIL_RECOVERY_SECONDS = 0.86;

export class RunUpgrades {
  constructor(pistol, chase) {
    this.pistol = pistol;
    this.chase = chase;
    this.levels = { ammo: 0, cadence: 0, stride: 0, armor: 0 };
    this.tools = Array(5).fill(null);
    this.nextOffer = OFFER_INTERVAL_SECONDS;
    this.offer = null;
    this.nailRecovery = 0;
  }

  get streetSpeed() { return 1 + this.levels.stride * 0.04; }
  get timeScale() { return this.activeTool('sande') ? 0.4 : 1; }
  get parrying() { return Boolean(this.activeTool('injection')); }
  get protectedFromFissures() { return Boolean(this.activeTool('nail')); }
  get handsBusy() {
    return this.nailRecovery > 0 || this.tools.some(tool => tool?.active > 0 &&
      tool.activation - tool.active < (TOOL_HAND_SECONDS[tool.id] ?? 0));
  }
  get tunnelHitLimit() { return (this.activeTool('mask')?.level ?? 0) >= 4 ? 3 : 2; }
  get tunnelSpeed() {
    const mask = this.activeTool('mask');
    return mask ? (mask.level >= 2 ? 1.25 : 1.15) : 1;
  }

  activeTool(id) {
    return this.tools.find(tool => tool?.id === id && tool.active > 0);
  }

  startOffer(elapsedSeconds) {
    if (this.offer || elapsedSeconds < this.nextOffer) return false;
    const first = this.nextOffer === OFFER_INTERVAL_SECONDS;
    this.nextOffer = elapsedSeconds + OFFER_INTERVAL_SECONDS;
    this.offer = { cards: this.draw(first ? 'sande' : null), rerolls: OFFER_REROLLS };
    return true;
  }

  draw(guaranteed = null, previous = []) {
    const eligible = [
      ...Object.keys(PASSIVES).filter(id => this.levels[id] < PASSIVES[id].max),
      ...Object.keys(TOOL_CARDS).filter(id => {
        const equipped = this.tools.find(tool => tool?.id === id);
        return equipped ? equipped.level < TOOL_CARDS[id].duration.length : this.tools.includes(null);
      })
    ];
    const ids = guaranteed ? [guaranteed] : [];
    const pool = eligible.length < 3 || (previous.length && !eligible.some(id => !previous.includes(id)))
      ? [...eligible, ...Object.keys(SUPPLIES)] : eligible;
    if (previous.length) {
      const fresh = pool.filter(id => !previous.includes(id));
      if (!fresh.length) return null;
      ids.push(fresh[Math.floor(Math.random() * fresh.length)]);
    }
    while (ids.length < 3) {
      let choices = eligible.filter(id => !ids.includes(id));
      if (!choices.length) choices = pool.filter(id => !ids.includes(id));
      ids.push(choices[Math.floor(Math.random() * choices.length)]);
    }
    return ids.map(id => {
      const tool = this.tools.find(slot => slot?.id === id);
      const card = TOOL_CARDS[id];
      if (card) {
        const level = (tool?.level ?? 0) + 1;
        return { id, name: card.name, details: card.details[level - 1], level, kind: 'Herramienta' };
      }
      const passive = PASSIVES[id];
      return passive
        ? { id, ...passive, level: this.levels[id] + 1, kind: 'Mejora' }
        : { id, ...SUPPLIES[id], kind: 'Suministro' };
    });
  }

  reroll() {
    if (!this.offer?.rerolls) return false;
    const cards = this.draw(null, this.offer.cards.map(card => card.id));
    if (!cards) return false;
    this.offer.cards = cards;
    this.offer.rerolls--;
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
    if (id === 'ammo') this.pistol.increaseReserve();
    if (id === 'cadence') this.pistol.cadenceMultiplier = 1 - level * 0.10;
    if (id === 'armor') this.chase.damageMultiplier = 1 - level * 0.08;
    if (id === 'heal') this.chase.heal();
    if (id === 'bullets') this.pistol.collect();
    if (id === 'respite') this.chase.increaseLead(20);
  }

  activate(index, underground) {
    const tool = this.tools[index];
    if (!tool || tool.active > 0 || tool.cooldown > 0) return;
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
  }

  enterUnderground() {
    const sande = this.activeTool('sande');
    if (sande) this.end(sande);
    return this.activeTool('mask') ? 0.5 : 1;
  }

  update(delta) {
    this.nailRecovery = Math.max(0, this.nailRecovery - delta);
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
