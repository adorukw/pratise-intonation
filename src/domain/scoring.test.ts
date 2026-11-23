import { describe, expect, it } from 'vitest';
import { evaluateAttempt } from './scoring';
import type { PitchFrame } from './types';

function framesAtCents(
  cents: number,
  count = 40,
  targetHz = 440,
): PitchFrame[] {
  const hz = targetHz * 2 ** (cents / 1200);
  return Array.from({ length: count }, (_, index) => ({
    t: index * 0.02,
    wallT: index * 0.02,
    f0: hz,
    clarity: 0.96,
    rms: 0.05,
    midi: Math.round(69 + cents / 100),
    cents: 0,
  }));
}

describe('evaluateAttempt', () => {
  it('scores a perfectly tuned note highly', () => {
    const result = evaluateAttempt(framesAtCents(0), 440);
    expect(result.valid).toBe(true);
    if (!result.valid) return;

    expect(result.grade).toBe('excellent');
    expect(result.score).toBeGreaterThanOrEqual(90);
    expect(result.octaveCorrect).toBe(true);
    expect(result.meanAbs).toBeCloseTo(0, 4);
    expect(result.hitRate).toBeCloseTo(1, 4);
  });

  it('detects a sharp note', () => {
    const result = evaluateAttempt(framesAtCents(15), 440);
    expect(result.valid).toBe(true);
    if (!result.valid) return;

    expect(result.meanError).toBeGreaterThan(10);
    expect(result.hitRate).toBeCloseTo(1, 4);
    expect(result.octaveCorrect).toBe(true);
  });

  it('allows octave differences when octave-agnostic', () => {
    const result = evaluateAttempt(framesAtCents(-1200), 440, {
      octaveAgnostic: true,
      targetMidi: 69,
    });
    expect(result.valid).toBe(true);
    if (!result.valid) return;

    expect(result.octaveCorrect).toBe(false);
    expect(result.meanAbs).toBeCloseTo(0, 4);
    expect(result.grade).toBe('excellent');
  });

  it('rejects octave differences in strict mode', () => {
    const result = evaluateAttempt(framesAtCents(-1200), 440, {
      octaveAgnostic: false,
      targetMidi: 69,
    });
    expect(result.valid).toBe(true);
    if (!result.valid) return;

    expect(result.grade).toBe('off');
    expect(result.meanAbs).toBeGreaterThan(1000);
  });

  it('does not mistake a tritone for an octave error', () => {
    const result = evaluateAttempt(framesAtCents(600), 440, {
      octaveAgnostic: false,
      targetMidi: 69,
    });
    expect(result.valid).toBe(true);
    if (!result.valid) return;

    expect(result.octaveCorrect).toBe(true);
    expect(result.grade).toBe('off');
  });

  it('returns no-voice for silence', () => {
    const silence: PitchFrame[] = Array.from({ length: 30 }, (_, index) => ({
      t: index * 0.02,
      wallT: index * 0.02,
      f0: 0,
      clarity: 0,
      rms: 0.001,
      midi: 0,
      cents: 0,
    }));

    const result = evaluateAttempt(silence, 440);
    expect(result.valid).toBe(false);
    expect(result.grade).toBe('no-voice');
  });
});
