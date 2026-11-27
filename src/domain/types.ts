export interface TargetNote {
  midi: number;
  name: string;
  hz: number;
}

export interface RawPitchFrame {
  /** AudioContext 时间，秒 */
  t: number;
  /** performance.now() / 1000，用于 Canvas 时间轴 */
  wallT: number;
  f0: number;
  clarity: number;
  rms: number;
}

export interface PitchFrame extends RawPitchFrame {
  /** 最近的等分音 MIDI 编号；无声时为 0 */
  midi: number;
  /** 相对最近音的音分偏差，范围约 [-50, 50] */
  cents: number;
}

export type PracticeState =
  | 'idle'
  | 'playing'
  | 'armed'
  | 'listening'
  | 'result';

export type Grade = 'excellent' | 'good' | 'fair' | 'off' | 'no-voice';

export interface ScoreFailure {
  valid: false;
  grade: 'no-voice';
  voicedRatio: number;
  toleranceCents: number;
}

export interface ScoreSuccess {
  valid: true;
  grade: Exclude<Grade, 'no-voice'>;
  score: number;
  meanAbs: number;
  medianError: number;
  meanError: number;
  stability: number;
  hitRate: number;
  octaveCorrect: boolean;
  voicedRatio: number;
  toleranceCents: number;
}

export type ScoreResult = ScoreSuccess | ScoreFailure;

export type ReferenceMode = 'solfege' | 'tone';

export type PracticeMode = 'single' | 'scale' | 'score';
export type ScaleType = 'major' | 'minor' | 'pentatonic';
export type ScaleDirection = 'up' | 'down' | 'updown';

export interface ScoreNote {
  midi: number;
  /** 规范化后的音名，例如 C4 / C#4 */
  name: string;
  /** 持续秒数 */
  duration: number;
}

export interface SequenceTone {
  midi: number;
  hz: number;
  duration: number;
}

export interface PracticeScore {
  title: string;
  /** 历史记录里使用的短名称 */
  shortTitle: string;
  kind: 'scale' | 'custom';
  notes: ScoreNote[];
}

export interface SequenceNoteResult {
  note: ScoreNote;
  /** 相对整段开始的秒数 */
  start: number;
  end: number;
  result: ScoreResult;
}

export interface SequenceScoreSuccess {
  valid: true;
  score: number;
  grade: Exclude<Grade, 'no-voice'>;
  noteResults: SequenceNoteResult[];
  validNotes: number;
  inTuneNotes: number;
  totalNotes: number;
  meanAbs: number;
  hitRate: number;
  duration: number;
}

export interface SequenceScoreFailure {
  valid: false;
  grade: 'no-voice';
  noteResults: SequenceNoteResult[];
  validNotes: 0;
  inTuneNotes: 0;
  totalNotes: number;
  duration: number;
}

export type SequenceScoreResult = SequenceScoreSuccess | SequenceScoreFailure;

export interface Settings {
  a4: number;
  toleranceCents: number;
  evaluationSeconds: number;
  octaveAgnostic: boolean;
  showSolfege: boolean;
  referenceMode: ReferenceMode;
  practiceMode: PracticeMode;
  scaleRootMidi: number;
  scaleType: ScaleType;
  scaleDirection: ScaleDirection;
  customScoreText: string;
  lowMidi: number;
  highMidi: number;
  inputDeviceId: string;
  referenceVolume: number;
}

export interface HistoryEntry {
  id: string;
  targetName: string;
  targetMidi: number;
  /** 单音练习时保存唱名；音阶/曲谱练习留空 */
  targetSolfege?: string | null;
  mode?: 'single' | 'sequence';
  score: number;
  grade: Grade;
  meanAbs: number;
  octaveCorrect: boolean;
  createdAt: number;
}
