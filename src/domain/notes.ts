import type { TargetNote } from './types';

export const NOTE_NAMES_SHARP = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export const NOTE_NAMES_FLAT = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export const WHITE_PITCH_CLASSES = new Set([0, 2, 4, 5, 7, 9, 11]);
export const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function midiToHz(midi: number, a4 = 440): number {
  return a4 * 2 ** ((midi - 69) / 12);
}

export function hzToMidi(hz: number, a4 = 440): number {
  return 69 + 12 * Math.log2(hz / a4);
}

export function centsOff(hz: number, targetHz: number): number {
  return 1200 * Math.log2(hz / targetHz);
}

/** 把任意音分差折回 [-600, +600)，用于八度不敏感的判定。 */
export function wrapCents(cents: number): number {
  return ((((cents + 600) % 1200) + 1200) % 1200) - 600;
}

export function midiToName(midi: number, useFlats = false): string {
  const rounded = Math.round(midi);
  const names = useFlats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  const name = names[((rounded % 12) + 12) % 12];
  return `${name}${Math.floor(rounded / 12) - 1}`;
}

export function midiToTarget(midi: number, a4 = 440): TargetNote {
  const rounded = Math.round(midi);
  return {
    midi: rounded,
    name: midiToName(rounded),
    hz: midiToHz(rounded, a4),
  };
}

export function isWhiteKey(midi: number): boolean {
  return WHITE_PITCH_CLASSES.has(((Math.round(midi) % 12) + 12) % 12);
}

export function isBlackKey(midi: number): boolean {
  return BLACK_PITCH_CLASSES.has(((Math.round(midi) % 12) + 12) % 12);
}

export function formatHz(hz: number | null | undefined): string {
  if (!hz || !Number.isFinite(hz)) return '—';
  return `${hz.toFixed(2)} Hz`;
}

export function formatCents(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return '—';
  const rounded = Math.round(cents);
  if (rounded === 0) return '0¢';
  return `${rounded > 0 ? '+' : ''}${rounded}¢`;
}

export function rangeMidi(low: number, high: number): number[] {
  const start = Math.min(low, high);
  const end = Math.max(low, high);
  const result: number[] = [];
  for (let midi = start; midi <= end; midi++) result.push(midi);
  return result;
}
