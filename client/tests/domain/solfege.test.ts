import { describe, expect, it } from 'vitest';
import { solfegeForMidi, solfegeForPitchClass } from '../../src/modules/practice/domain/solfege';

describe('solfege', () => {
  it('maps natural notes to fixed-do solfege', () => {
    expect(solfegeForPitchClass(0)).toBe('do');
    expect(solfegeForPitchClass(2)).toBe('re');
    expect(solfegeForPitchClass(4)).toBe('mi');
    expect(solfegeForPitchClass(5)).toBe('fa');
    expect(solfegeForPitchClass(7)).toBe('sol');
    expect(solfegeForPitchClass(9)).toBe('la');
    expect(solfegeForPitchClass(11)).toBe('xi');
  });

  it('maps chromatic notes with sharp names', () => {
    expect(solfegeForPitchClass(1)).toBe('升do');
    expect(solfegeForPitchClass(3)).toBe('升re');
    expect(solfegeForPitchClass(6)).toBe('升fa');
    expect(solfegeForPitchClass(8)).toBe('升sol');
    expect(solfegeForPitchClass(10)).toBe('升la');
  });

  it('works across octaves and negative input', () => {
    expect(solfegeForMidi(60)).toBe('do');
    expect(solfegeForMidi(69)).toBe('la');
    expect(solfegeForMidi(84)).toBe('do');
    expect(solfegeForMidi(-1)).toBe('xi');
  });
});
