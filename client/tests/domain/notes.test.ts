import { describe, expect, it } from 'vitest';
import {
  centsOff,
  hzToMidi,
  midiToHz,
  midiToName,
  wrapCents,
} from '../../src/modules/practice/domain/notes';

describe('notes', () => {
  it('converts A4 between MIDI and Hz', () => {
    expect(midiToHz(69)).toBeCloseTo(440, 6);
    expect(hzToMidi(440)).toBeCloseTo(69, 6);
  });

  it('names notes with octaves', () => {
    expect(midiToName(60)).toBe('C4');
    expect(midiToName(61)).toBe('C#4');
    expect(midiToName(69)).toBe('A4');
    expect(midiToName(84)).toBe('C6');
  });

  it('computes cents relative to a target', () => {
    expect(centsOff(440, 440)).toBeCloseTo(0, 6);
    expect(centsOff(445, 440)).toBeCloseTo(19.56, 1);
    expect(centsOff(220, 440)).toBeCloseTo(-1200, 6);
  });

  it('wraps cents into one octave', () => {
    expect(wrapCents(0)).toBe(0);
    expect(wrapCents(1200)).toBe(0);
    expect(wrapCents(-1200)).toBe(0);
    expect(wrapCents(1250)).toBeCloseTo(50, 6);
    expect(wrapCents(-1250)).toBeCloseTo(-50, 6);
  });
});
