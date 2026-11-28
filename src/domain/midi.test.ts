import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseMidiBuffer } from './midi';

function readFixture(): ArrayBuffer {
  const file = readFileSync(
    new URL('../assets/midi/tianlong-babu.mid', import.meta.url),
  );
  return file.buffer.slice(
    file.byteOffset,
    file.byteOffset + file.byteLength,
  ) as ArrayBuffer;
}

describe('parseMidiBuffer', () => {
  it('parses the built-in monophonic MIDI song', () => {
    const result = parseMidiBuffer(readFixture(), {
      title: '天龙八部之宿敌',
    });

    expect(result.error).toBeNull();
    const score = result.score;
    expect(score).not.toBeNull();
    if (!score) return;

    expect(score.title).toBe('天龙八部之宿敌');
    expect(score.kind).toBe('midi');
    expect(score.bpm).toBe(96);
    expect(score.notes).toHaveLength(341);
    expect(score.duration).toBeCloseTo(221.875, 2);
    expect(score.notes[0]).toMatchObject({
      midi: 67,
      name: 'G4',
      start: 0,
    });
    expect(score.notes.at(-1)?.midi).toBe(60);
    expect(score.notes.every((note) => note.start >= 0)).toBe(true);
  });

  it('returns an error for invalid data', () => {
    const result = parseMidiBuffer(new ArrayBuffer(16));
    expect(result.score).toBeNull();
    expect(result.error).toBeTruthy();
  });
});
