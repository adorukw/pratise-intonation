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

export interface Settings {
  a4: number;
  toleranceCents: number;
  evaluationSeconds: number;
  octaveAgnostic: boolean;
  showSolfege: boolean;
  referenceMode: ReferenceMode;
  lowMidi: number;
  highMidi: number;
  inputDeviceId: string;
  referenceVolume: number;
}

export interface HistoryEntry {
  id: string;
  targetName: string;
  targetMidi: number;
  score: number;
  grade: Grade;
  meanAbs: number;
  octaveCorrect: boolean;
  createdAt: number;
}
