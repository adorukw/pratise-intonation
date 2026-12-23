import { describe, expect, it } from 'vitest';
import { getVoiceProfile } from '../../src/modules/practice/audio/SolfegeVoice';

describe('SolfegeVoice profiles', () => {
  it('maps the seven natural notes to distinct consonants and vowels', () => {
    const expected = [
      [60, 'do', 'd'],
      [62, 're', 'r'],
      [64, 'mi', 'm'],
      [65, 'fa', 'f'],
      [67, 'sol', 's'],
      [69, 'la', 'l'],
      [71, 'xi', 'x'],
    ] as const;

    for (const [midi, syllable, consonant] of expected) {
      const profile = getVoiceProfile(midi);
      expect(profile.syllable).toBe(syllable);
      expect(profile.consonant).toBe(consonant);
      expect(profile.vowel.f1).toBeGreaterThan(0);
      expect(profile.vowel.f2).toBeGreaterThan(profile.vowel.f1);
    }
  });

  it('borrows the base vowel for chromatic notes', () => {
    const profile = getVoiceProfile(61);
    expect(profile.syllable).toBe('升do');
    expect(profile.consonant).toBe('d');
    expect(profile.vowel.f1).toBe(500);
  });
});
