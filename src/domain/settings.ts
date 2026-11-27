import { clamp, midiToName } from './notes';
import { DEFAULT_SCORE_TEXT } from './score';
import type { Settings } from './types';

const SETTINGS_KEY = 'intonation.settings.v1';

export const DEFAULT_SETTINGS: Settings = {
  a4: 440,
  toleranceCents: 20,
  evaluationSeconds: 4,
  octaveAgnostic: true,
  showSolfege: true,
  referenceMode: 'solfege',
  practiceMode: 'single',
  scaleRootMidi: 60,
  scaleType: 'major',
  scaleDirection: 'up',
  customScoreText: DEFAULT_SCORE_TEXT,
  lowMidi: 48, // C3
  highMidi: 84, // C6
  inputDeviceId: '',
  referenceVolume: 0.22,
};

export const A4_OPTIONS = [415, 440, 442] as const;
export const TOLERANCE_OPTIONS = [10, 20, 35] as const;

export const RANGE_OPTIONS = Array.from({ length: 42 }, (_, index) => {
  const midi = 43 + index; // G2 ... C6
  return { midi, name: midiToName(midi) };
});

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };

    const value = parsed as Partial<Settings>;
    const lowMidi = clamp(
      Math.round(Number(value.lowMidi) || DEFAULT_SETTINGS.lowMidi),
      43,
      84,
    );
    const highMidi = clamp(
      Math.round(Number(value.highMidi) || DEFAULT_SETTINGS.highMidi),
      43,
      84,
    );

    return {
      a4:
        A4_OPTIONS.find((option) => option === Number(value.a4)) ??
        DEFAULT_SETTINGS.a4,
      toleranceCents:
        TOLERANCE_OPTIONS.find(
          (option) => option === Number(value.toleranceCents),
        ) ?? DEFAULT_SETTINGS.toleranceCents,
      evaluationSeconds:
        typeof value.evaluationSeconds === 'number'
          ? clamp(value.evaluationSeconds, 1.5, 8)
          : DEFAULT_SETTINGS.evaluationSeconds,
      octaveAgnostic:
        typeof value.octaveAgnostic === 'boolean'
          ? value.octaveAgnostic
          : DEFAULT_SETTINGS.octaveAgnostic,
      showSolfege:
        typeof value.showSolfege === 'boolean'
          ? value.showSolfege
          : DEFAULT_SETTINGS.showSolfege,
      referenceMode:
        value.referenceMode === 'tone' ? 'tone' : 'solfege',
      practiceMode:
        value.practiceMode === 'scale' ||
        value.practiceMode === 'score' ||
        value.practiceMode === 'free'
          ? value.practiceMode
          : 'single',
      scaleRootMidi: clamp(
        Math.round(Number(value.scaleRootMidi) || 60),
        48,
        72,
      ),
      scaleType:
        value.scaleType === 'minor' || value.scaleType === 'pentatonic'
          ? value.scaleType
          : 'major',
      scaleDirection:
        value.scaleDirection === 'down' || value.scaleDirection === 'updown'
          ? value.scaleDirection
          : 'up',
      customScoreText:
        typeof value.customScoreText === 'string' &&
        value.customScoreText.trim()
          ? value.customScoreText
          : DEFAULT_SCORE_TEXT,
      lowMidi,
      highMidi,
      inputDeviceId:
        typeof value.inputDeviceId === 'string' ? value.inputDeviceId : '',
      referenceVolume:
        typeof value.referenceVolume === 'number'
          ? clamp(value.referenceVolume, 0, 1)
          : DEFAULT_SETTINGS.referenceVolume,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 隐私模式下忽略
  }
}
