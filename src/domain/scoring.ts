import { centsOff, clamp, midiToHz, wrapCents } from './notes';
import { totalDuration } from './score';
import type {
  PitchFrame,
  ScoreNote,
  ScoreResult,
  ScoreSuccess,
  SequenceScoreResult,
} from './types';

export interface ScoreOptions {
  toleranceCents?: number;
  octaveAgnostic?: boolean;
  minVoicedRatio?: number;
  /** 目标音 MIDI，用于更准确地判断八度错误。 */
  targetMidi?: number;
}

export function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function evaluateAttempt(
  frames: PitchFrame[],
  targetHz: number,
  options: ScoreOptions = {},
): ScoreResult {
  const {
    toleranceCents = 20,
    octaveAgnostic = true,
    minVoicedRatio = 0.3,
  } = options;

  const voiced = frames.filter(
    (frame) => frame.f0 > 0 && frame.clarity >= 0.85,
  );
  const voicedRatio = frames.length ? voiced.length / frames.length : 0;

  if (voiced.length < 5 || voicedRatio < minVoicedRatio) {
    return {
      valid: false,
      grade: 'no-voice',
      voicedRatio,
      toleranceCents,
    };
  }

  const rawErrors = voiced.map((frame) => centsOff(frame.f0, targetHz));
  const errors = rawErrors.map((error) =>
    octaveAgnostic ? wrapCents(error) : error,
  );
  const absErrors = errors.map(Math.abs);

  const meanAbs = mean(absErrors);
  const medianError = median(errors);
  const meanError = mean(errors);
  const stability = Math.sqrt(
    mean(errors.map((error) => (error - meanError) ** 2)),
  );
  const hitRate =
    absErrors.filter((error) => error <= toleranceCents).length /
    absErrors.length;

  let octaveCorrect: boolean;

  if (typeof options.targetMidi === 'number') {
    // 用每个音高帧最近的 MIDI 音名判断：
    // 大多数帧音名相同、但不在目标八度 → 八度错误；
    // 音名不同 → 是音名/音级错误，不应提示八度。
    const targetMidi = Math.round(options.targetMidi);
    const targetPitchClass = ((targetMidi % 12) + 12) % 12;
    const samePitchClass = voiced.filter(
      (frame) => ((frame.midi % 12) + 12) % 12 === targetPitchClass,
    ).length;
    const sameMidi = voiced.filter((frame) => frame.midi === targetMidi).length;
    const samePitchClassRatio = samePitchClass / voiced.length;
    const sameMidiRatio = sameMidi / voiced.length;
    octaveCorrect = sameMidiRatio >= 0.5 || samePitchClassRatio < 0.7;
  } else {
    // 没有目标 MIDI 时的保守回退：只在整体偏差接近八度倍数时判定
    const meanRawError = mean(rawErrors);
    const octaveOffset = Math.round(meanRawError / 1200);
    const octaveResidual = meanRawError - octaveOffset * 1200;
    octaveCorrect =
      octaveOffset === 0 || Math.abs(octaveResidual) > 200;
  }

  // 用 100¢ 作为准确度的归一化尺度，避免刚好跨过容差时分数断崖式下跌。
  const accuracyScore = clamp(1 - meanAbs / 100, 0, 1);
  const stabilityScore = clamp(1 - stability / 30, 0, 1);
  const toleranceScore = clamp(
    1 - meanAbs / Math.max(1, toleranceCents * 2),
    0,
    1,
  );
  // 稳定度只在音高大致正确时才有意义：
  // 一个完全跑偏但“很稳”的音不应该拿到高分。
  const score = Math.round(
    100 *
      (0.7 * accuracyScore +
        0.15 * toleranceScore +
        0.15 * stabilityScore * accuracyScore),
  );

  let grade: Exclude<ScoreResult['grade'], 'no-voice'>;
  if (meanAbs <= 10 && hitRate >= 0.9) grade = 'excellent';
  else if (meanAbs <= 20 && hitRate >= 0.7) grade = 'good';
  else if (meanAbs <= 35) grade = 'fair';
  else grade = 'off';

  return {
    valid: true,
    grade,
    score,
    meanAbs,
    medianError,
    meanError,
    stability,
    hitRate,
    octaveCorrect,
    voicedRatio,
    toleranceCents,
  };
}

export interface SequenceScoreOptions extends ScoreOptions {
  a4?: number;
}

export function evaluateSequence(
  frames: PitchFrame[],
  notes: ScoreNote[],
  startTime: number,
  options: SequenceScoreOptions = {},
): SequenceScoreResult {
  const a4 = options.a4 ?? 440;
  const duration = totalDuration(notes);
  let cursor = 0;

  const noteResults = notes.map((note) => {
    const start = cursor;
    const end = start + note.duration;
    const grace = Math.min(0.12, note.duration * 0.16);
    const segment = frames.filter(
      (frame) =>
        frame.t >= startTime + start + grace &&
        frame.t <= startTime + end - grace + 0.03,
    );

    const result = evaluateAttempt(segment, midiToHz(note.midi, a4), {
      ...options,
      targetMidi: note.midi,
    });

    cursor = end;
    return { note, start, end, result };
  });

  const validResults = noteResults
    .map((item) => item.result)
    .filter((result): result is ScoreSuccess => result.valid);

  if (!validResults.length) {
    return {
      valid: false,
      grade: 'no-voice',
      noteResults,
      validNotes: 0,
      inTuneNotes: 0,
      totalNotes: notes.length,
      duration,
    };
  }

  const score = Math.round(
    noteResults.reduce(
      (sum, item) => sum + (item.result.valid ? item.result.score : 0),
      0,
    ) / Math.max(1, notes.length),
  );
  const meanAbs = mean(validResults.map((result) => result.meanAbs));
  const hitRate = mean(validResults.map((result) => result.hitRate));
  const tolerance = options.toleranceCents ?? 20;
  const inTuneNotes = validResults.filter(
    (result) => result.meanAbs <= tolerance,
  ).length;

  let grade: Exclude<SequenceScoreResult['grade'], 'no-voice'>;
  if (score >= 90) grade = 'excellent';
  else if (score >= 75) grade = 'good';
  else if (score >= 60) grade = 'fair';
  else grade = 'off';

  return {
    valid: true,
    score,
    grade,
    noteResults,
    validNotes: validResults.length,
    inTuneNotes,
    totalNotes: notes.length,
    meanAbs,
    hitRate,
    duration,
  };
}

export const GRADE_LABELS: Record<ScoreResult['grade'], string> = {
  excellent: '非常准',
  good: '很不错',
  fair: '接近了',
  off: '再找找音',
  'no-voice': '没听到人声',
};
