import { describe, expect, it } from 'vitest';
import { summarizeFreePractice } from '../../src/modules/practice/domain/free';
import type { PitchFrame } from '../../src/modules/practice/domain/types';

function voiced(
  wallT: number,
  midi: number,
  cents = 0,
): PitchFrame {
  return {
    t: wallT,
    wallT,
    f0: 440,
    clarity: 0.95,
    rms: 0.05,
    midi,
    cents,
  };
}

function silent(wallT: number): PitchFrame {
  return {
    t: wallT,
    wallT,
    f0: 0,
    clarity: 0,
    rms: 0,
    midi: 0,
    cents: 0,
  };
}

describe('summarizeFreePractice', () => {
  it('returns empty stats when there are no frames', () => {
    expect(summarizeFreePractice([], 20)).toEqual({
      totalFrames: 0,
      voicedFrames: 0,
      inTuneRate: 0,
      meanAbs: 0,
      stability: 0,
      lowMidi: null,
      highMidi: null,
      recentNotes: [],
    });
  });

  it('splits notes on silence and keeps recent note samples', () => {
    const frames = [
      voiced(0.0, 69),
      voiced(0.1, 69),
      voiced(0.2, 69, 5),
      silent(0.3),
      silent(0.4),
      voiced(0.5, 57, 10),
      voiced(0.6, 57, 10),
      voiced(0.7, 57, 10),
      silent(0.8),
      voiced(0.9, 70, -10),
      voiced(1.0, 70, -10),
      voiced(1.1, 70, -10),
    ];

    const stats = summarizeFreePractice(frames, 20);

    expect(stats.voicedFrames).toBe(9);
    expect(stats.lowMidi).toBe(57);
    expect(stats.highMidi).toBe(70);
    expect(stats.inTuneRate).toBe(1);
    expect(stats.recentNotes.map((note) => note.name)).toEqual([
      'A4',
      'A3',
      'A#4',
    ]);
    expect(stats.recentNotes[0].cents).toBeCloseTo(5 / 3, 5);
    expect(stats.recentNotes[1].cents).toBe(10);
    expect(stats.recentNotes[2].cents).toBe(-10);
  });

  it('calculates in-tune rate, mean absolute cents and stability', () => {
    const frames = [
      voiced(0.0, 69, -5),
      voiced(0.1, 69, 15),
      voiced(0.2, 69, 0),
      voiced(0.3, 69, 10),
      voiced(0.4, 69, 0),
    ];

    const stats = summarizeFreePractice(frames, 10);

    expect(stats.inTuneRate).toBe(0.8);
    expect(stats.meanAbs).toBe(6);
    expect(stats.stability).toBeCloseTo(7.35, 2);
  });

  it('splits a same-note reattack when the cents jump is large', () => {
    const frames = [
      voiced(0.0, 69, 47),
      voiced(0.1, 69, 46),
      voiced(0.2, 69, -40),
      voiced(0.3, 69, -41),
    ];

    const stats = summarizeFreePractice(frames, 20);

    expect(stats.recentNotes.map((note) => note.name)).toEqual(['A4', 'A4']);
    expect(stats.recentNotes[0].cents).toBeCloseTo(46.5, 1);
    expect(stats.recentNotes[1].cents).toBeCloseTo(-40.5, 1);
  });

  it('keeps only the last eight note segments', () => {
    const frames: PitchFrame[] = [];
    for (let index = 0; index < 10; index++) {
      frames.push(voiced(index, 60 + index));
      frames.push(silent(index + 0.5));
    }

    const stats = summarizeFreePractice(frames, 20);

    expect(stats.recentNotes).toHaveLength(8);
    expect(stats.recentNotes[0].name).toBe('D4');
    expect(stats.recentNotes[7].name).toBe('A4');
  });
});
