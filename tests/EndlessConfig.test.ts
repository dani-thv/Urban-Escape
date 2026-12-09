import { describe, expect, it } from 'vitest';
import { ENDLESS_CONFIG, formatMeters, getBossCycleScaling } from '@config/EndlessConfig';

describe('EndlessConfig', () => {
  it('floors fractional cycles, clamps low values and unlocks double acid at cycle two', () => {
    expect(getBossCycleScaling(-3)).toMatchObject({
      cycle: 1, hpMultiplier: 1, warningScale: 1, unlockDoubleAcid: false
    });
    expect(getBossCycleScaling(2.9)).toMatchObject({
      cycle: 2, hpMultiplier: 1.35, warningScale: 0.96, unlockDoubleAcid: true
    });
  });

  it('caps scaling and cycle rewards', () => {
    expect(getBossCycleScaling(100)).toMatchObject({
      cycle: 100,
      hpMultiplier: 3,
      warningScale: 0.68,
      exposureScale: 0.72,
      damageMultiplier: 1.65,
      parkourExtraRows: 3,
      extraAttackSteps: 2,
      extraGrabs: 2,
      captureRoundsExtra: 2
    });
    expect(ENDLESS_CONFIG.reward.healthRestore(100)).toBe(45);
    expect(ENDLESS_CONFIG.reward.ammoRestore(100)).toBe(12);
  });

  it('formats whole meters using the Spanish thousands separator', () => {
    expect(formatMeters(25430.95)).toBe('25.430 m');
    expect(formatMeters(-2)).toBe('0 m');
    expect(formatMeters(Number.NaN)).toBe('0 m');
  });
});
