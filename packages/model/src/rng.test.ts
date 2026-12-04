import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { seededRng } from './rng';
import { syntheticLog } from './testing';

describe('seededRng', () => {
  it('repeats for a seed, differs for another, and stays in [0, 1)', () => {
    const draw = (seed: number) => {
      const rng = seededRng(seed);
      return Array.from({ length: 50 }, () => rng.next());
    };
    expect(draw(7)).toEqual(draw(7));
    expect(draw(7)).not.toEqual(draw(8));
    for (const x of draw(7)) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  // The log changed with ADR 131 (an early answer is right at EARLY_OK), not with the generator.
  it('keeps the generator of syntheticLog: the same log as before the move', () => {
    const events = syntheticLog({ answers: 1000, seed: 1 });
    expect(events).toHaveLength(1085);
    expect(createHash('sha256').update(JSON.stringify(events)).digest('hex')).toBe(
      'ca78db5dbe627fdcbb3c653a4ffb60b1489de705e92977b923e56e2800dfe3c7',
    );
  });
});
