import { midiToName } from './notes';
import type {
  PracticeScore,
  ScaleDirection,
  ScaleType,
  ScoreNote,
} from './types';

const LETTER_TO_PITCH_CLASS: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const SCALE_INTERVALS: Record<ScaleType, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11, 12],
  minor: [0, 2, 3, 5, 7, 8, 10, 12],
  pentatonic: [0, 2, 4, 7, 9, 12],
};

export const SCALE_LABELS: Record<ScaleType, string> = {
  major: '大调',
  minor: '自然小调',
  pentatonic: '五声音阶',
};

export const DIRECTION_LABELS: Record<ScaleDirection, string> = {
  up: '上行',
  down: '下行',
  updown: '上下行',
};

export const SCALE_TYPE_OPTIONS: ScaleType[] = [
  'major',
  'minor',
  'pentatonic',
];

export const SCALE_DIRECTION_OPTIONS: ScaleDirection[] = [
  'up',
  'down',
  'updown',
];

/** 根音可选 C3–C5（MIDI 48–72）。 */
export const SCALE_ROOT_OPTIONS = Array.from({ length: 25 }, (_, index) => {
  const midi = 48 + index;
  return { midi, name: midiToName(midi) };
});

export const DEFAULT_SCORE_TEXT = [
  'C4 0.7',
  'C4 0.7',
  'G4 0.7',
  'G4 0.7',
  'A4 0.7',
  'A4 0.7',
  'G4 1.2',
].join('\n');

export interface ParseNoteResult {
  midi: number;
  name: string;
}

export function parseNoteName(text: string): ParseNoteResult | null {
  const match = /^([A-Ga-g])(#|b)?(-?\d+)$/.exec(text.trim());
  if (!match) return null;

  const letter = match[1].toUpperCase();
  const accidental = match[2] ?? '';
  const octave = Number(match[3]);
  const pitchClass =
    LETTER_TO_PITCH_CLASS[letter] +
    (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);
  const midi = 12 * (octave + 1) + pitchClass;

  if (!Number.isFinite(midi) || midi < 24 || midi > 108) return null;
  return { midi, name: midiToName(midi) };
}

export function scoreNoteFromName(
  text: string,
  duration: number,
): ScoreNote | null {
  const parsed = parseNoteName(text);
  if (!parsed) return null;
  return {
    midi: parsed.midi,
    name: parsed.name,
    duration: Math.round(duration * 100) / 100,
  };
}

export interface ParseScoreResult {
  score: PracticeScore | null;
  error: string | null;
}

export function parseScoreText(text: string): ParseScoreResult {
  const cleaned = text
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/[,\uFF0C;\uFF1B]/g, ' ')
    .trim();

  if (!cleaned) {
    return { score: null, error: '曲谱还是空的，先写几个音吧。' };
  }

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const notes: ScoreNote[] = [];
  let index = 0;

  while (index < tokens.length) {
    let noteToken = tokens[index];
    let durationToken: string | undefined;

    const inline = noteToken.match(/^(.+?)[:：=](.+)$/);
    if (inline) {
      noteToken = inline[1];
      durationToken = inline[2];
    } else {
      durationToken = tokens[index + 1];
      index += 2;
    }

    if (!durationToken) {
      return {
        score: null,
        error: `第 ${notes.length + 1} 个音缺少时长，例如写成 C4 1。`,
      };
    }

    const note = scoreNoteFromName(noteToken, Number(durationToken));
    if (!note) {
      return {
        score: null,
        error: `无法识别「${noteToken}」，音名请写成 C4、C#4、Bb3 这种格式。`,
      };
    }

    if (!Number.isFinite(note.duration) || note.duration < 0.1) {
      return {
        score: null,
        error: `「${note.name}」的时长太短，至少 0.1 秒。`,
      };
    }

    if (note.duration > 10) {
      return {
        score: null,
        error: `「${note.name}」的时长太长，单个音最多 10 秒。`,
      };
    }

    notes.push(note);
    if (notes.length > 64) {
      return { score: null, error: '曲谱最多支持 64 个音。' };
    }

    if (inline) index += 1;
  }

  if (!notes.length) {
    return { score: null, error: '没有解析到可用的音。' };
  }

  if (totalDuration(notes) > 60) {
    return { score: null, error: '曲谱总时长最多 60 秒。' };
  }

  return {
    score: {
      title: '自定义曲谱',
      shortTitle: '自定义曲谱',
      kind: 'custom',
      notes,
    },
    error: null,
  };
}

export function formatScoreText(notes: ScoreNote[]): string {
  return notes
    .map((note) => {
      const duration = Number(note.duration.toFixed(2)).toString();
      return `${note.name} ${duration}`;
    })
    .join('\n');
}

export function makeScaleScore(
  rootMidi: number,
  type: ScaleType,
  direction: ScaleDirection,
  noteDuration = 0.8,
): PracticeScore {
  const intervals = SCALE_INTERVALS[type];
  const ascending = intervals.map((interval) => rootMidi + interval);

  let midiNotes: number[];
  if (direction === 'down') {
    midiNotes = [...ascending].reverse();
  } else if (direction === 'updown') {
    midiNotes = [
      ...ascending,
      ...ascending.slice(0, -1).reverse(),
    ];
  } else {
    midiNotes = ascending;
  }

  const notes: ScoreNote[] = midiNotes.map((midi, index) => ({
    midi,
    name: midiToName(midi),
    duration:
      index === midiNotes.length - 1
        ? Math.max(noteDuration, 1.2)
        : noteDuration,
  }));

  const rootName = midiToName(rootMidi);
  const pitchClass = rootName.replace(/\d+$/, '');
  const scaleLabel = SCALE_LABELS[type];
  const title =
    type === 'pentatonic'
      ? `${pitchClass} ${scaleLabel}（${DIRECTION_LABELS[direction]}）`
      : `${pitchClass} ${scaleLabel}音阶（${DIRECTION_LABELS[direction]}）`;
  const shortTitle =
    type === 'pentatonic'
      ? `${pitchClass} ${scaleLabel}`
      : `${pitchClass} ${scaleLabel}`;

  return {
    title,
    shortTitle,
    kind: 'scale',
    notes,
  };
}

export function totalDuration(notes: ScoreNote[]): number {
  return notes.reduce((sum, note) => sum + note.duration, 0);
}

export function findNoteIndex(notes: ScoreNote[], elapsed: number): number {
  let cursor = 0;
  for (let index = 0; index < notes.length; index++) {
    const end = cursor + notes[index].duration;
    if (elapsed < end) return index;
    cursor = end;
  }
  return Math.max(0, notes.length - 1);
}
