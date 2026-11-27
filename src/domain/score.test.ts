import { describe, expect, it } from 'vitest';
import {
  makeScaleScore,
  parseNoteName,
  parseScoreText,
  totalDuration,
} from './score';

describe('note notation', () => {
  it('parses uppercase note names and sharps', () => {
    expect(parseNoteName('C4')?.midi).toBe(60);
    expect(parseNoteName('C#4')?.midi).toBe(61);
    expect(parseNoteName('A4')?.midi).toBe(69);
    expect(parseNoteName('B3')?.midi).toBe(59);
    expect(parseNoteName('c#4')?.name).toBe('C#4');
  });

  it('rejects invalid notes', () => {
    expect(parseNoteName('H4')).toBeNull();
    expect(parseNoteName('C#')).toBeNull();
    expect(parseNoteName('C99')).toBeNull();
  });
});

describe('custom score parser', () => {
  it('parses note/duration pairs in both formats', () => {
    const result = parseScoreText('C4 1 D4:0.5 E4 0.8');
    expect(result.error).toBeNull();
    expect(result.score?.notes.map((note) => note.name)).toEqual([
      'C4',
      'D4',
      'E4',
    ]);
    expect(result.score?.notes.map((note) => note.duration)).toEqual([
      1,
      0.5,
      0.8,
    ]);
  });

  it('reports useful errors', () => {
    expect(parseScoreText('').error).toContain('空');
    expect(parseScoreText('C4').error).toContain('缺少时长');
    expect(parseScoreText('C4 0').error).toContain('太短');
    expect(parseScoreText('H4 1').error).toContain('无法识别');
  });

  it('rejects scores that are too long', () => {
    const text = Array.from({ length: 8 }, () => 'C4 10').join(' ');
    expect(parseScoreText(text).error).toContain('60');
  });
});

describe('scale generation', () => {
  it('generates a C major scale with the final note held longer', () => {
    const score = makeScaleScore(60, 'major', 'up');
    expect(score.notes.map((note) => note.midi)).toEqual([
      60, 62, 64, 65, 67, 69, 71, 72,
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

  it('calculates total duration', () => {
    const score = makeScaleScore(60, 'pentatonic', 'up', 0.5);
    expect(totalDuration(score.notes)).toBeCloseTo(0.5 * 5 + 1.2, 5);
  });
});
