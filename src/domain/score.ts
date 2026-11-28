import { midiToName } from './notes';
import type {
  PracticeScore,
  ScaleDirection,
  ScaleType,
  ScoreNote,
} from './types';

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

  let cursor = 0;
  const notes: ScoreNote[] = midiNotes.map((midi, index) => {
    const duration =
      index === midiNotes.length - 1
        ? Math.max(noteDuration, 1.2)
        : noteDuration;
    const note: ScoreNote = {
      midi,
      name: midiToName(midi),
      start: cursor,
      duration,
    };
    cursor += duration;
    return note;
  });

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
    duration: totalDuration(notes),
  };
}

export function totalDuration(notes: ScoreNote[]): number {
  return notes.reduce(
    (max, note) => Math.max(max, note.start + note.duration),
    0,
  );
}

/**
 * 返回当前时间所在的音符索引。
 * 如果位于音符之间（休止），返回下一个即将开始的音符；超过末尾返回最后一个。
 */
export function findNoteIndex(notes: ScoreNote[], elapsed: number): number {
  for (let index = 0; index < notes.length; index++) {
    const note = notes[index];
    if (elapsed < note.start) return index;
    if (elapsed < note.start + note.duration) return index;
  }
  return Math.max(0, notes.length - 1);
}

/** 找到从指定秒数开始后，第一个即将播放的音符索引。 */
export function findUpcomingNoteIndex(
  notes: ScoreNote[],
  elapsed: number,
): number {
  const index = notes.findIndex((note) => note.start >= elapsed);
  return index >= 0 ? index : Math.max(0, notes.length - 1);
}
