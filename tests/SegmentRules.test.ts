import { describe, expect, it } from 'vitest';
import { requiredRowGap, routesFor, validateSegment } from '@systems/world/SegmentRules';

const speed = 300;
const options = { speed, shootingLead: 500 };

describe('SegmentRules', () => {
  it('identifies passable lanes and changes a hole into a jump when enabled', () => {
    const cells = ['car', 'hole', 'duck'];
    expect(routesFor({ cells })).toEqual([{ lane: 2, action: 'duck' }]);
    expect(routesFor({ cells, holeJump: true })).toEqual([
      { lane: 1, action: 'jump' },
      { lane: 2, action: 'duck' }
    ]);
  });

  it('accepts the minimum row gap and rejects a row one unit closer', () => {
    const first = { at: 1000, cells: ['car', 'clear', 'car'] };
    const next = { at: 0, cells: ['clear', 'car', 'car'] };
    const gap = requiredRowGap(first, next, speed);
    next.at = first.at + gap;

    expect(validateSegment([first, next], options)).toEqual({
      valid: true,
      route: [{ lane: 1, action: 'clear' }, { lane: 0, action: 'clear' }]
    });
    expect(validateSegment([first, { ...next, at: next.at - 1 }], options))
      .toMatchObject({ valid: false, index: 1, reason: 'distancia insuficiente' });
  });

  it('rejects a blocked row and rows that exceed the obstacle budget', () => {
    expect(validateSegment([{ at: 1000, cells: ['car', 'car', 'car'] }], options))
      .toMatchObject({ valid: false, index: 0, reason: 'sin ruta' });
    expect(validateSegment([{ at: 1000, cells: ['car', 'clear', 'car'] }], {
      ...options,
      budget: 5
    })).toMatchObject({ valid: false, index: 0, reason: 'presupuesto excedido' });
  });

  it('requires enough distance to shoot through a fragile barricade', () => {
    const row = { at: 1000, cells: ['metal', 'fragile', 'metal'], shots: 2, shootingLead: 499 };

    expect(validateSegment([row], options))
      .toMatchObject({ valid: false, index: 0, reason: 'ventana de disparo insuficiente' });
    expect(validateSegment([{ ...row, shootingLead: 500 }], options))
      .toMatchObject({ valid: true });
  });
});
