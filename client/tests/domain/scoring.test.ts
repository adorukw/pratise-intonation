import { describe, expect, it } from 'vitest';
import { midiToHz } from '../../src/modules/practice/domain/notes';
import { evaluateAttempt, evaluateSequence } from '../../src/modules/practice/domain/scoring';
import type { PitchFrame, ScoreNote } from '../../src/modules/practice/domain/types';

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

  it('scores a sequence note by note', () => {
    const notes: ScoreNote[] = [
      { midi: 60, name: 'C4', start: 0, duration: 0.8 },
      { midi: 62, name: 'D4', start: 0.8, duration: 0.8 },
    ];
    const start = 10;
    const frames: PitchFrame[] = [];

    for (const [midi, noteStart] of [
      [60, 10.2],
      [62, 10.9],
    ] as const) {
      const hz = midiToHz(midi);
      for (let index = 0; index < 25; index++) {
        frames.push({
          t: noteStart + index * 0.02,
          wallT: noteStart + index * 0.02,
          f0: hz,
          clarity: 0.96,
          rms: 0.05,
          midi,
          cents: 0,
        });
      }
    }

    const result = evaluateSequence(frames, notes, start);
    expect(result.valid).toBe(true);
    if (!result.valid) return;

    expect(result.validNotes).toBe(2);
    expect(result.inTuneNotes).toBe(2);
    expect(result.totalNotes).toBe(2);
    expect(result.score).toBeGreaterThanOrEqual(90);
    expect(result.noteResults[0].result.valid).toBe(true);
    expect(result.noteResults[1].result.valid).toBe(true);
  });

  it('returns no-voice when a sequence has no frames', () => {
    const notes: ScoreNote[] = [
      { midi: 60, name: 'C4', start: 0, duration: 0.8 },
    ];
    const result = evaluateSequence([], notes, 0);
    expect(result.valid).toBe(false);
    expect(result.grade).toBe('no-voice');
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
