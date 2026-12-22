import { midiToHz } from './notes';
import type { SequenceTone } from './types';

type Syllable = [degree: number, beats: number, text: string];
interface Vocalise {
  name: string;
  meter: 2 | 3 | 4;
  bpm: number;
  focus: string;
  review: string;
  phrases: Syllable[][];
}

// 每行末尾留出两拍换气。音级相对当前大调，时值以四分音符为一拍。
export const VOCALISES: Vocalise[] = [
  {
    name: '三音开口', meter: 4, bpm: 76,
    focus: '先轻唱「咪」，再把口形打开唱「妈」。最后一个字唱两拍。',
    review: '换成「妈」以后，音高和音量还能保持平稳吗？',
    phrases: [
      [[1, 1, '咪'], [2, 1, '咪'], [3, 1, '咪'], [2, 1, '咪'], [1, 2, '咪']],
      [[1, 1, '妈'], [2, 1, '妈'], [3, 1, '妈'], [2, 1, '妈'], [1, 2, '妈']],
    ],
  },
  {
    name: '三拍连唱', meter: 3, bpm: 84,
    focus: '每小节数「一二三」。把三个短音连起来，下一小节轻轻收尾。',
    review: '换字时声音有没有突然断开？可以放慢速度再听一次。',
    phrases: [
      [[1, 1, '咪'], [2, 1, '咿'], [3, 1, '呀'], [1, 1, '啊']],
      [[3, 1, '呜'], [2, 1, '哦'], [1, 1, '啊'], [1, 1, '嗯']],
    ],
  },
  {
    name: '轻巧跳音', meter: 2, bpm: 72,
    focus: '前两拍每拍唱两个「啦」，音要短而轻。最后一个音拉长。',
    review: '快音有没有越唱越急？先用手打拍子，每拍对准两个字。',
    phrases: [
      [[1, .5, '啦'], [2, .5, '啦'], [3, .5, '啦'], [2, .5, '啦'], [1, 2, '啦']],
      [[1, .5, '哒'], [3, .5, '哒'], [5, .5, '哒'], [3, .5, '哒'], [1, 2, '哒']],
    ],
  },
  {
    name: '附点与换气', meter: 4, bpm: 72,
    focus: '每对长短音唱「长、短」，前一个字占一拍半，后一个字占半拍。',
    review: '短音能赶上下一拍吗？先听清长短比例，再把两个字连起来。',
    phrases: [
      [[1, 1.5, '妈'], [3, .5, '咿'], [5, 1.5, '妈'], [3, .5, '咿'], [1, 2, '啊']],
      [[5, 1.5, '咿'], [4, .5, '呀'], [3, 1.5, '咿'], [2, .5, '呀'], [1, 2, '啊']],
    ],
  },
];

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export const BREAK_BEATS = 2;

export function splitSyllables(text: string): string[] {
  return text.match(/[a-zü]+|[\p{Script=Han}]/giu) ?? [];
}

export interface VocalCue {
  start: number;
  beats: number;
  text: string;
  degree: number;
  midi: number;
}

export function makeVocalRound(
  lesson: Vocalise, root: number, bpm: number, words: string, a4: number,
) {
  const beatSeconds = 60 / bpm;
  const syllables = splitSyllables(words);
  let cursor: number = lesson.meter;
  const lines = lesson.phrases.map(phrase => {
    const line: VocalCue[] = phrase.map(([degree, beats, text], index) => {
      const cue = {
        start: cursor, beats, degree, midi: root + MAJOR[degree - 1],
        text: syllables.length ? syllables[index % syllables.length] : text,
      };
      cursor += beats;
      return cue;
    });
    line.push({ start: cursor, beats: BREAK_BEATS, degree: 0, midi: 0, text: '换气' });
    cursor += BREAK_BEATS;
    return line;
  });

  const tones: SequenceTone[] = [];
  function tone(midi: number, start: number, beats: number, velocity: number) {
    tones.push({
      midi, hz: midiToHz(midi, a4), start: start * beatSeconds,
      duration: beats * beatSeconds, velocity,
    });
  }
  // 预备小节先给起音。低音标出每小节强拍，换气时只保留拍点。
  tone(root, 0, .85, .7);
  for (let beat = 0; beat < cursor; beat++) {
    const strong = beat % lesson.meter === 0;
    tone(root - (strong ? 12 : 5), beat, strong ? .32 : .17, strong ? .32 : .1);
  }
  const cues = lines.flat();
  for (const cue of cues) {
    if (!cue.degree) continue;
    // 同音重唱也要留足断开的时间，避免上一音的 noteOff 截断下一音。
    const gate = cue.beats === .5 ? .68 : .92;
    tone(cue.midi, cue.start, cue.beats * gate, .78);
  }
  return { lines, cues, tones, beats: cursor, beatSeconds };
}
