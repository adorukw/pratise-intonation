import { describe, expect, it } from 'vitest';
import { BREATH_PACES, breathSteps } from '../../src/modules/practice/domain/breath';

describe('breath coaching', () => {
  it('opens with preparation and ends with the last exhale', () => {
    expect(breathSteps(BREATH_PACES[0], 1)).toEqual([
      { phase: 'ready', round: 1, seconds: 3 },
      { phase: 'inhale', round: 1, seconds: 2 },
      { phase: 'exhale', round: 1, seconds: 3 },
    ]);
  });

  it('pairs each inhale with an immediate exhale and leaves recovery between rounds', () => {
    for (const pace of BREATH_PACES) {
      const steps = breathSteps(pace, 3);
      expect(steps.map(s => s.phase)).toEqual([
        'ready', 'inhale', 'exhale', 'rest', 'inhale', 'exhale', 'rest', 'inhale', 'exhale',
      ]);
      expect(steps.at(-1)?.round).toBe(3);
      expect(steps.reduce((sum, s) => sum + s.seconds, 0)).toBe(15 + 3 * (pace.inhale + pace.exhale));
    }
  });
});
