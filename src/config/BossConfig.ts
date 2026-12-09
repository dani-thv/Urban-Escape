export type BossAttack = 'slam' | 'low' | 'whip' | 'acid';

export interface BossStep {
  attack: BossAttack;
  lanes: number[];
  approach?: ['car' | 'duck' | 'jump', number][];
}

interface BossPhase {
  hp: number;
  warning: number;
  exposure: number;
  patterns: BossStep[][];
}

export const BOSS_CONFIG = {
  meters: 10000,
  intro: 12.4,
  emergence: { fracture: 2.65, hand: 3.7, grip: 4.65, rise: 5.15, stand: 8.65, lunge: 9.25, roar: 9.78, recoil: 10.75 },
  bodyDepth: 1060,
  opening: 1.5,
  transform: 1.2,
  collapse: 4,
  returnGrace: 3,
  targetDepth: 440,
  obstacleLead: 0.9,
  obstacleRecovery: 0.35,
  acidFlight: 0.52,
  acidDepth: 150,
  acidRadius: 0.34,
  parkourLead: 1.18,
  parkourGap: 0.98,
  capture: { warning: 0.85, rounds: 3, initialDamage: 12, squeezeDamage: 6, firstSqueeze: 4, interval: 2 },
  damage: { slam: 26, low: 22, whip: 24, acid: 16 },
  phases: [
    { hp: 175, warning: 1.25, exposure: 2.8, patterns: [
      [{ attack: 'slam', lanes: [-1], approach: [['jump', -1], ['car', 0]] }],
      [{ attack: 'low', lanes: [-1, 0, 1], approach: [['car', -1], ['duck', 0]] }]
    ] },
    { hp: 225, warning: 1.10, exposure: 2.6, patterns: [
      [{ attack: 'acid', lanes: [-1, 0], approach: [['car', 1], ['duck', 0]] },
        { attack: 'whip', lanes: [-1, 0, 1] }],
      [{ attack: 'acid', lanes: [1], approach: [['jump', -1], ['car', 0]] },
        { attack: 'whip', lanes: [-1, 0, 1], approach: [['duck', 0], ['car', 1]] }]
    ] },
    { hp: 275, warning: 0.95, exposure: 2.4, patterns: [
      [{ attack: 'slam', lanes: [-1], approach: [['car', -1], ['duck', 0]] },
        { attack: 'slam', lanes: [0] },
        { attack: 'low', lanes: [-1, 0, 1], approach: [['jump', -1], ['car', 1]] }],
      [{ attack: 'acid', lanes: [1], approach: [['duck', -1], ['jump', 0]] },
        { attack: 'whip', lanes: [-1, 0, 1], approach: [['car', 0], ['jump', 1]] }],
      [{ attack: 'acid', lanes: [0, 1], approach: [['car', -1], ['jump', 1]] },
        { attack: 'low', lanes: [-1, 0, 1] },
        { attack: 'whip', lanes: [-1, 0, 1], approach: [['duck', -1], ['car', 1]] }]
    ] }
  ] satisfies BossPhase[]
};
