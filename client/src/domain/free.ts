import { midiToName } from './notes';
import type {
  FreeNoteSample,
  FreePracticeStats,
  PitchFrame,
} from './types';

interface FreePitchSegment {
  midi: number;
  lastCents: number;
  sum: number;
  squares: number;
  count: number;
  start: number;
  end: number;
}

/**
 * 连续自由练习的实时统计。
 *
 * 每个音高段按 MIDI 音名切分，遇到无声或换音就结束上一段；
 * 稳定度取各持续音段内部音分波动的平均值，避免把换音误判成抖动。
 */
export function summarizeFreePractice(
  frames: PitchFrame[],
  toleranceCents: number,
): FreePracticeStats {
  const segments: FreePitchSegment[] = [];
  let segment: FreePitchSegment | null = null;
  let voicedFrames = 0;
  let inTuneFrames = 0;
  let absSum = 0;
  let lowMidi: number | null = null;
  let highMidi: number | null = null;

  for (const frame of frames) {
    if (frame.f0 <= 0) {
      if (segment) {
        segments.push(segment);
        segment = null;
      }
      continue;
    }

    voicedFrames++;
    absSum += Math.abs(frame.cents);
    if (Math.abs(frame.cents) <= toleranceCents) inTuneFrames++;

    lowMidi = lowMidi == null ? frame.midi : Math.min(lowMidi, frame.midi);
    highMidi =
      highMidi == null ? frame.midi : Math.max(highMidi, frame.midi);

    // 同一个 MIDI 音内如果出现大幅跳变，也视为重新起音，
    // 避免把两次相差几十音分的演唱平均成一个看似“准”的音。
    const jumpedWithinNote =
      segment != null &&
      segment.midi === frame.midi &&
      Math.abs(frame.cents - segment.lastCents) > 35;

    if (!segment || segment.midi !== frame.midi || jumpedWithinNote) {
      if (segment) segments.push(segment);
      segment = {
        midi: frame.midi,
        lastCents: frame.cents,
        sum: 0,
        squares: 0,
        count: 0,
        start: frame.wallT,
        end: frame.wallT,
      };
    }

    segment.sum += frame.cents;
    segment.squares += frame.cents ** 2;
    segment.count++;
    segment.lastCents = frame.cents;
    segment.end = frame.wallT;
  }

  if (segment) segments.push(segment);

  const stableSegments = segments.filter((item) => item.count >= 5);
  const stabilityValues = stableSegments.map((item) => {
    const meanCents = item.sum / item.count;
    return Math.sqrt(
      Math.max(0, item.squares / item.count - meanCents ** 2),
    );
  });
  const stability = stabilityValues.length
    ? stabilityValues.reduce((sum, value) => sum + value, 0) /
      stabilityValues.length
    : 0;

  const recentNotes: FreeNoteSample[] = segments
    .slice(-8)
    .map((item) => ({
      midi: item.midi,
      name: midiToName(item.midi),
      cents: item.sum / item.count,
      duration: Math.max(0, item.end - item.start),
    }));

  return {
    totalFrames: frames.length,
    voicedFrames,
    inTuneRate: voicedFrames ? inTuneFrames / voicedFrames : 0,
    meanAbs: voicedFrames ? absSum / voicedFrames : 0,
    stability,
    lowMidi,
    highMidi,
    recentNotes,
  };
}
