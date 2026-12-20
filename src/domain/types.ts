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

export type ReferenceMode = 'solfege' | 'tone' | 'piano';
export type MidiInstrument = 'piano' | 'tone';

export type PracticeMode = 'single' | 'scale' | 'score' | 'free' | 'breath';
export type ScaleType = 'major' | 'minor' | 'harmonicMinor' | 'pentatonic';
export type ScalePattern = 'three' | 'five' | 'triad' | 'skips' | 'octave' | 'full';
export type ScaleDirection = 'up' | 'down' | 'updown';

export interface ScoreNote {
  midi: number;
  /** 规范化后的音名，例如 C4 / C#4 */
  name: string;
  /** 相对曲谱开头的开始秒数 */
  start: number;
  /** 持续秒数 */
  duration: number;
  /** MIDI 力度，0–1；音阶模式可省略 */
  velocity?: number;
}

export interface SequenceTone {
  midi: number;
  hz: number;
  /** 相对曲谱开头的开始秒数 */
  start: number;
  duration: number;
  velocity?: number;
}

export interface PracticeScore {
  title: string;
  /** 历史记录里使用的短名称 */
  shortTitle: string;
  kind: 'scale' | 'midi';
  notes: ScoreNote[];
  /** 总时长，秒 */
  duration: number;
  /** MIDI 曲谱的原始 BPM，仅用于展示 */
  bpm?: number;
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

export interface FreeNoteSample {
  midi: number;
  name: string;
  /** 该音高段的平均音分偏差 */
  cents: number;
  /** 该音高段持续秒数 */
  duration: number;
}

export interface FreePracticeStats {
  totalFrames: number;
  voicedFrames: number;
  /** 落在容差内的有声帧占比，0–1 */
  inTuneRate: number;
  /** 所有有声帧的平均绝对音分偏差 */
  meanAbs: number;
  /** 各音高段音分波动的平均值，越小越稳 */
  stability: number;
  lowMidi: number | null;
  highMidi: number | null;
  /** 最近唱过的音，按时间从早到晚 */
  recentNotes: FreeNoteSample[];
}

export interface Settings {
  a4: number;
  toleranceCents: number;
  evaluationSeconds: number;
  octaveAgnostic: boolean;
  showSolfege: boolean;
  referenceMode: ReferenceMode;
  midiInstrument: MidiInstrument;
  practiceMode: PracticeMode;
  scaleRootMidi: number;
  scaleType: ScaleType;
  scalePattern: ScalePattern;
  scaleBpm: number;
  scaleDirection: ScaleDirection;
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
