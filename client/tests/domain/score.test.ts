import { describe, expect, it } from 'vitest';
import {
  findNoteIndex,
  makeScaleScore,
  totalDuration,
} from '../../src/modules/practice/domain/score';
import type { ScoreNote } from '../../src/modules/practice/domain/types';

describe('scale generation', () => {
  it('generates a C major scale with absolute start times', () => {
    const score = makeScaleScore(60, 'major', 'up', 0.5);
    expect(score.notes.map((note) => note.midi)).toEqual([
      60, 62, 64, 65, 67, 69, 71, 72,
    ]);
    expect(score.notes.map((note) => note.start)).toEqual([
      0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5,
    ]);
    expect(score.notes.at(-1)?.duration).toBeGreaterThan(
      score.notes[0].duration,
    );
    expect(score.shortTitle).toBe('C 大调');
  });

  it('supports descending and up-down directions', () => {
    const down = makeScaleScore(60, 'major', 'down');
    expect(down.notes[0].midi).toBe(72);
    expect(down.notes.at(-1)?.midi).toBe(60);

    const updown = makeScaleScore(60, 'major', 'updown');
    expect(updown.notes).toHaveLength(15);
    expect(updown.notes[0].midi).toBe(60);
    expect(updown.notes.at(-1)?.midi).toBe(60);
  });

  it('calculates total duration from the last note end', () => {
    const score = makeScaleScore(60, 'pentatonic', 'up', 0.5);
    expect(score.duration).toBeCloseTo(0.5 * 5 + 1.2, 5);
    expect(totalDuration(score.notes)).toBeCloseTo(score.duration, 5);
  });
});

describe('score timing', () => {
  const notes: ScoreNote[] = [
    { midi: 60, name: 'C4', start: 0, duration: 1 },
    { midi: 62, name: 'D4', start: 2, duration: 1 },
  ];

  it('finds the note under the playhead and skips rests', () => {
    expect(findNoteIndex(notes, 0.2)).toBe(0);
    expect(findNoteIndex(notes, 1.5)).toBe(1);
    expect(findNoteIndex(notes, 2.2)).toBe(1);
    expect(findNoteIndex(notes, 99)).toBe(1);
  });

  it('uses the maximum note end for duration', () => {
    expect(totalDuration(notes)).toBe(3);
  });
});

describe('vocal exercises', () => {
  it('turns at the top without duplicating the peak', () => {
    const score = makeScaleScore(55, 'major', 'updown', 60 / 90, 'three');
    expect(score.notes.map(n => n.midi)).toEqual([55, 57, 59, 57, 55]);
    expect(score.notes[3].start).toBeCloseTo(2);
    expect(score.duration).toBeCloseTo(4 * 60 / 90 + 1.2);
  });

  it('keeps the fifth in minor and pentatonic arpeggios', () => {
    expect(makeScaleScore(60, 'minor', 'down', 1, 'octave').notes.map(n => n.midi))
      .toEqual([72, 67, 63, 60]);
    expect(makeScaleScore(60, 'pentatonic', 'up', 1, 'triad').notes.map(n => n.midi))
      .toEqual([60, 64, 67]);
  });

  it('uses the selected scale for five-note and skip patterns', () => {
    expect(makeScaleScore(60, 'pentatonic', 'up', 1, 'five').notes.map(n => n.midi))
      .toEqual([60, 62, 64, 67, 69]);
    expect(makeScaleScore(60, 'minor', 'up', 1, 'skips').notes.map(n => n.midi))
      .toEqual([60, 63, 62, 65, 63, 67]);
    expect(makeScaleScore(60, 'harmonicMinor', 'up').notes.map(n => n.midi))
      .toEqual([60, 62, 63, 65, 67, 68, 71, 72]);
  });
});
