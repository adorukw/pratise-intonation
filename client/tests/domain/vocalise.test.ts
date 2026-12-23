import { describe, expect, it } from 'vitest';
import { makeVocalRound, splitSyllables, VOCALISES } from '../../src/modules/practice/domain/vocalise';

describe('钢琴带练', () => {
  it.each(VOCALISES)('$name 的预备拍和乐句按整小节对齐，换气时只有低音拍点', lesson => {
    const round = makeVocalRound(lesson, 60, 60, '', 440);
    expect(round.cues[0].start).toBe(lesson.meter);
    for (const line of round.lines) {
      expect(line[0].start % lesson.meter).toBe(0);
      const rest = line.at(-1)!;
      expect(rest).toMatchObject({ text: '换气', beats: 2, degree: 0 });
      expect((rest.start + rest.beats) % lesson.meter).toBe(0);
      const during = round.tones.filter(t =>
        t.start < rest.start + rest.beats && t.start + t.duration > rest.start,
      );
      expect(during).toHaveLength(2);
      expect(during.every(t => t.midi < 60)).toBe(true);
    }
    expect(round.beats).toBe(round.cues.at(-1)!.start + 2);
  });

  it('在每句开头重新循环自选字', () => {
    expect(splitSyllables('咪、妈 mi ma')).toEqual(['咪', '妈', 'mi', 'ma']);
    const { lines } = makeVocalRound(VOCALISES[0], 60, 75, '哩啦', 440);
    for (const line of lines) {
      expect(line.map(c => c.text)).toEqual(['哩', '啦', '哩', '啦', '哩', '换气']);
    }
  });

  it('移调和调速同步作用于旋律、钢琴低音与换气点', () => {
    const low = makeVocalRound(VOCALISES[3], 55, 60, '', 440);
    const high = makeVocalRound(VOCALISES[3], 56, 120, '', 440);
    expect(high.lines[0].map(c => c.start)).toEqual([4, 5.5, 6, 7.5, 8, 10]);
    expect(high.beatSeconds).toBe(.5);
    high.tones.forEach((tone, index) => {
      const before = low.tones[index];
      expect(tone.midi).toBe(before.midi + 1);
      expect(tone.start).toBe(before.start / 2);
      expect(tone.duration).toBe(before.duration / 2);
      expect(tone.hz / before.hz).toBeCloseTo(2 ** (1 / 12));
    });
  });
});
