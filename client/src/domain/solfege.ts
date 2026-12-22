/** 固定唱名：C=do, D=re, E=mi, F=fa, G=sol, A=la, B=xi。 */
export const SOLFEGE_NAMES = [
  'do',
  '升do',
  're',
  '升re',
  'mi',
  'fa',
  '升fa',
  'sol',
  '升sol',
  'la',
  '升la',
  'xi',
] as const;

export function solfegeForPitchClass(pitchClass: number): string {
  const normalized = ((Math.round(pitchClass) % 12) + 12) % 12;
  return SOLFEGE_NAMES[normalized];
}

export function solfegeForMidi(midi: number): string {
  return solfegeForPitchClass(midi);
}
