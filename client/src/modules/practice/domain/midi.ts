import { Midi } from '@tonejs/midi';
import { midiToName } from './notes';
import { totalDuration } from './score';
import type { PracticeScore, ScoreNote } from './types';

const MAX_MIDI_NOTES = 2000;
const MIN_NOTE_DURATION = 0.04;

export interface MidiParseOptions {
  /** 覆盖 MIDI 内部名称，例如内置曲目的中文标题。 */
  title?: string;
  /** 默认裁掉开头的空白，让练习从第一个音开始。 */
  trimLeadingSilence?: boolean;
}

export interface MidiParseResult {
  score: PracticeScore | null;
  error: string | null;
}

function noteName(midi: number): string {
  return midiToName(midi);
}

/**
 * 解析纯旋律 MIDI。
 *
 * 选择音符最多的非鼓轨道；如果检测到和弦/复调，直接拒绝。
 * 时间统一转换为“从第一个音开始”的秒数，方便练习和 UI 展示。
 */
export function parseMidiBuffer(
  buffer: ArrayBuffer,
  options: MidiParseOptions = {},
): MidiParseResult {
  let midi: Midi;

  try {
    midi = new Midi(buffer);
  } catch {
    return { score: null, error: '无法解析这个 MIDI 文件，请确认文件没有损坏。' };
  }

  const tracks = midi.tracks
    .filter((track) => track.notes.length > 0 && track.channel !== 9)
    .sort((a, b) => b.notes.length - a.notes.length);

  const track = tracks[0];
  if (!track) {
    return { score: null, error: '这个 MIDI 里没有找到旋律音符。' };
  }

  const rawNotes = [...track.notes].sort((a, b) => a.time - b.time);
  if (rawNotes.length > MAX_MIDI_NOTES) {
    return {
      score: null,
      error: `这个 MIDI 有 ${rawNotes.length} 个音，暂时最多支持 ${MAX_MIDI_NOTES} 个。`,
    };
  }

  const firstStart = options.trimLeadingSilence === false
    ? 0
    : rawNotes[0].time;
  const trimStart = Math.max(0, firstStart);

  const notes: ScoreNote[] = [];
  let previousEnd = 0;

  for (const raw of rawNotes) {
    const start = Math.max(0, raw.time - trimStart);
    const duration = Math.max(MIN_NOTE_DURATION, raw.duration);
    const end = start + duration;

    // 允许 10ms 的 MIDI 抖动；超过则视为和弦/复调。
    if (start < previousEnd - 0.01) {
      return {
        score: null,
        error: '暂不支持包含和弦或复调的 MIDI，请换一个单旋律文件。',
      };
    }

    previousEnd = Math.max(previousEnd, end);
    notes.push({
      midi: raw.midi,
      name: noteName(raw.midi),
      start: Math.round(start * 1000) / 1000,
      duration: Math.round(duration * 1000) / 1000,
      velocity: raw.velocity,
    });
  }

  const fallbackTitle = track.name?.trim() || midi.name?.trim() || 'MIDI 曲谱';
  const title =
    options.title?.trim() ||
    (fallbackTitle === 'MIDITrack' ? 'MIDI 曲谱' : fallbackTitle);
  const bpm = midi.header.tempos[0]?.bpm ?? 120;

  return {
    score: {
      title,
      shortTitle: title.length > 18 ? `${title.slice(0, 18)}…` : title,
      kind: 'midi',
      notes,
      duration: totalDuration(notes),
      bpm: Math.round(bpm),
    },
    error: null,
  };
}
