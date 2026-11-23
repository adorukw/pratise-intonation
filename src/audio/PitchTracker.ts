import { hzToMidi } from '../domain/notes';
import type { PitchFrame, RawPitchFrame } from '../domain/types';

const MEDIAN_WINDOW = 5;
const OCTAVE_ACCEPT_FRAMES = 8;
const MIN_F0 = 55;
const MAX_F0 = 1600;

/**
 * 对原始检测结果做门限、八度修正和中值滤波。
 * 检测器只负责给出频率，这里负责让它“可用”。
 */
export class PitchTracker {
  private a4: number;
  private history: number[] = [];
  private previousF0 = 0;
  private octaveCandidate = 0;
  private octaveCandidateFrames = 0;
  private octaveAccepted = false;

  constructor(a4 = 440) {
    this.a4 = a4;
  }

  setA4(a4: number): void {
    this.a4 = a4;
  }

  reset(): void {
    this.history = [];
    this.previousF0 = 0;
    this.octaveCandidate = 0;
    this.octaveCandidateFrames = 0;
    this.octaveAccepted = false;
  }

  update(raw: RawPitchFrame): PitchFrame {
    let f0 = raw.f0;
    this.octaveAccepted = false;

    // 1) 门限：太弱或不可信 → 视为无声
    if (
      !Number.isFinite(f0) ||
      f0 < MIN_F0 ||
      f0 > MAX_F0 ||
      raw.rms < 0.0025 ||
      raw.clarity < 0.85
    ) {
      f0 = 0;
    }

    if (f0 <= 0) {
      this.reset();
      return { ...raw, f0: 0, midi: 0, cents: 0 };
    }

    // 2) 八度修正：只处理短时跳变，持续的新八度会被接受
    f0 = this.fixOctave(f0);

    // 3) 中值滤波：抑制单帧毛刺，同时保留音高的整体形状
    // 真正换了八度时清空旧历史，避免中值滤波把新八度又拉回去
    if (this.octaveAccepted) this.history = [];
    this.history.push(f0);
    if (this.history.length > MEDIAN_WINDOW) this.history.shift();
    const sorted = [...this.history].sort((a, b) => a - b);
    f0 = sorted[Math.floor(sorted.length / 2)];

    this.previousF0 = f0;

    const midiFloat = hzToMidi(f0, this.a4);
    const midi = Math.round(midiFloat);
    const cents = (midiFloat - midi) * 100;

    return { ...raw, f0, midi, cents };
  }

  private fixOctave(f0: number): number {
    if (!this.previousF0) {
      return f0;
    }

    const ratio = Math.log2(f0 / this.previousF0);

    // 小于约 900 音分，不视为八度跳变
    if (Math.abs(ratio) < 0.75) {
      this.octaveCandidate = 0;
      this.octaveCandidateFrames = 0;
      return f0;
    }

    // 原始值持续停留在“新八度”时，最终接受它，避免锁死在旧八度
    if (
      this.octaveCandidate > 0 &&
      Math.abs(Math.log2(f0 / this.octaveCandidate)) < 0.06
    ) {
      this.octaveCandidateFrames++;
    } else {
      this.octaveCandidate = f0;
      this.octaveCandidateFrames = 1;
    }

    if (this.octaveCandidateFrames >= OCTAVE_ACCEPT_FRAMES) {
      this.previousF0 = f0;
      this.octaveCandidate = 0;
      this.octaveCandidateFrames = 0;
      this.octaveAccepted = true;
      return f0;
    }

    let best = f0;
    let bestDistance = Math.abs(ratio);

    for (const multiplier of [0.5, 2]) {
      const candidate = f0 * multiplier;
      if (candidate < MIN_F0 || candidate > MAX_F0) continue;
      const distance = Math.abs(Math.log2(candidate / this.previousF0));
      if (distance < bestDistance) {
        best = candidate;
        bestDistance = distance;
      }
    }

    return bestDistance < 0.25 ? best : f0;
  }
}
