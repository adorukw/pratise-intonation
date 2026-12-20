import { midiToName } from './notes';
import type {
  PracticeScore,
  ScaleDirection,
  ScalePattern,
  ScaleType,
  ScoreNote,
} from './types';

const SCALE_INTERVALS: Record<ScaleType, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11, 12],
  minor: [0, 2, 3, 5, 7, 8, 10, 12],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11, 12],
  pentatonic: [0, 2, 4, 7, 9, 12],
};

export const SCALE_LABELS: Record<ScaleType, string> = {
  major: '大调',
  minor: '自然小调',
  harmonicMinor: '和声小调',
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
  'harmonicMinor',
  'pentatonic',
];

export const SCALE_DIRECTION_OPTIONS: ScaleDirection[] = [
  'up',
  'down',
  'updown',
];

export const SCALE_PATTERNS = {
  three: { label: '三音热身', tip: '先用轻松的「嗯」哼一遍，再换成「呜」。' },
  five: { label: '五音连唱', tip: '用一个「啊」连起五个音，换音时别把声音切断。' },
  triad: { label: '三和弦', tip: '用「啦」唱每个音，先在心里听到下一个音，再轻轻落上去。' },
  skips: { label: '隔音跳进', tip: '每两个音一组，用「咪」唱清每一跳，注意下一组的起音。' },
  octave: { label: '八度琶音', tip: '先试听最高音，感觉费力就降低根音，或回到三和弦。' },
  full: { label: '完整音阶', tip: '先分开练上行和下行，熟悉后再连起来。需要时随时换气。' },
} satisfies Record<ScalePattern, { label: string; tip: string }>;

export const PATTERN_OPTIONS = Object.keys(SCALE_PATTERNS) as ScalePattern[];
export const TEMPO_OPTIONS = [50, 60, 75, 90, 105, 120];

function patternIntervals(type: ScaleType, pattern: ScalePattern): number[] {
  const scale = SCALE_INTERVALS[type];
  // 五声音阶省略四级音，和弦的五级音仍在根音上方七个半音。
  const triad = [0, scale[2], 7];
  switch (pattern) {
    case 'three': return scale.slice(0, 3);
    case 'five': return scale.slice(0, 5);
    case 'triad': return triad;
    case 'skips': return [0, 2, 1, 3, 2, 4].map(i => scale[i]);
    case 'octave': return [...triad, 12];
    case 'full': return scale;
  }
}

/** 根音可选 G2–C5（MIDI 43–72）。 */
export const SCALE_ROOT_OPTIONS = Array.from({ length: 30 }, (_, index) => {
  const midi = 43 + index;
  return { midi, name: midiToName(midi) };
});

export function makeScaleScore(
  rootMidi: number,
  type: ScaleType,
  direction: ScaleDirection,
  noteDuration = 0.8,
  pattern: ScalePattern = 'full',
): PracticeScore {
  const intervals = patternIntervals(type, pattern);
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
  const label = SCALE_PATTERNS[pattern].label;
  const shortTitle = pattern === 'full'
    ? `${pitchClass} ${scaleLabel}`
    : `${rootName} ${scaleLabel} · ${label}`;
  const title = `${shortTitle}（${DIRECTION_LABELS[direction]}）`;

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
