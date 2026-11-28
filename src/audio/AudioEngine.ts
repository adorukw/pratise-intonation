import { PitchDetector } from 'pitchy';
import { WorkletSynthesizer } from 'spessasynth_lib';
import type {
  RawPitchFrame,
  ReferenceMode,
  SequenceTone,
} from '../domain/types';
import { playSolfegeVoice } from './SolfegeVoice';
import soundFontUrl from '../../assets/soundfonts/TimGM6mb.sf2?url';
import workletProcessorSource from 'spessasynth_lib/dist/spessasynth_processor.min.js?raw';

interface VoiceStopHandle {
  stop: (at?: number) => void;
}

function scheduleTone(
  ctx: AudioContext,
  hz: number,
  startAt: number,
  duration: number,
  volume: number,
  destination: AudioNode,
): VoiceStopHandle {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  const endAt = startAt + Math.max(0.12, duration);
  const peak = Math.max(0.0001, volume);

  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(hz, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.02);
  gain.gain.setValueAtTime(peak, Math.max(startAt + 0.03, endAt - 0.06));
  gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

  oscillator.connect(gain).connect(destination);
  oscillator.start(startAt);
  oscillator.stop(endAt + 0.03);

  return {
    stop: (at = ctx.currentTime) => {
      const stopAt = Math.max(at, startAt + 0.005);
      try {
        gain.gain.cancelScheduledValues(stopAt);
        gain.gain.setTargetAtTime(0.0001, stopAt, 0.015);
      } catch {
        // 已经结束
      }
      try {
        oscillator.stop(stopAt + 0.06);
      } catch {
        // 已经停止
      }
    },
  };
}

const FFT_SIZE = 2048;
const DETECT_INTERVAL_MS = 18;

type AudioContextConstructor = new (
  contextOptions?: AudioContextOptions,
) => AudioContext;

function getAudioContextConstructor(): AudioContextConstructor {
  const win = window as typeof window & {
    webkitAudioContext?: AudioContextConstructor;
  };
  const Constructor = window.AudioContext ?? win.webkitAudioContext;
  if (!Constructor) {
    throw new Error('当前浏览器不支持 Web Audio API');
  }
  return Constructor;
}

function describeMediaError(error: unknown): string {
  if (!(error instanceof DOMException)) {
    return error instanceof Error ? error.message : '麦克风初始化失败';
  }

  switch (error.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return '麦克风权限被拒绝。请在浏览器地址栏的权限设置里允许麦克风。';
    case 'NotFoundError':
      return '没有找到可用的麦克风。请连接麦克风后重试。';
    case 'NotReadableError':
      return '麦克风被其他应用占用了。关闭其他录音应用后再试。';
    case 'OverconstrainedError':
      return '当前麦克风不支持所选参数，请换一个输入设备。';
    default:
      return `麦克风初始化失败：${error.message}`;
  }
}

/**
 * 负责 AudioContext、麦克风、参考音和音高检测循环。
 * 检测使用 AnalyserNode + pitchy（MPM），后续可以无痛替换成 AudioWorklet。
 */
export class AudioEngine {
  onFrame: ((frame: RawPitchFrame) => void) | null = null;

  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private mute: GainNode | null = null;
  private detector: PitchDetector<Float32Array> | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private raf = 0;
  private lastDetectAt = 0;
  private detectionEnabled = true;
  private referenceOscillator: OscillatorNode | null = null;
  private referenceGain: GainNode | null = null;
  private solfegeStop: (() => void) | null = null;
  private sequenceStop: (() => void) | null = null;
  private soundFontSynth: WorkletSynthesizer | null = null;
  private soundFontGain: GainNode | null = null;
  private soundFontPromise: Promise<boolean> | null = null;
  private workletModuleLoaded = false;
  /**
   * SF2 序列不使用 worklet 的远未来事件队列。
   * 主线程只把即将发生的 noteOn/noteOff 放进定时器，
   * 这样停止时可以彻底取消后续音符，避免旧曲继续播放。
   */
  private pianoTimers = new Set<number>();
  private pianoToken = 0;

  get isPianoReady(): boolean {
    return Boolean(this.soundFontSynth);
  }

  get isReady(): boolean {
    return Boolean(this.ctx && this.stream && this.analyser);
  }

  get currentTime(): number {
    return this.ctx?.currentTime ?? 0;
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  /** 只初始化输出，用于播放 MIDI 示例，不请求麦克风权限。 */
  async initOutput(): Promise<void> {
    if (!this.ctx) {
      const Constructor = getAudioContextConstructor();
      this.ctx = new Constructor({ latencyHint: 'interactive' });
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  async init(deviceId?: string): Promise<void> {
    await this.initOutput();
    await this.openStream(deviceId);
    this.startLoop();
  }

  /**
   * 按需加载 SF2 钢琴音色。
   * 单文件构建中，SoundFont 和 AudioWorklet 处理器都会内联到页面里。
   */
  async ensureSoundFont(): Promise<boolean> {
    if (this.soundFontSynth) return true;
    if (this.soundFontPromise) return this.soundFontPromise;

    this.soundFontPromise = (async () => {
      try {
        await this.initOutput();
        const ctx = this.ctx;
        if (!ctx) return false;
        if (!ctx.audioWorklet) {
          throw new Error('当前浏览器不支持 AudioWorklet，无法加载钢琴音色');
        }

        if (!this.workletModuleLoaded) {
          const blob = new Blob([workletProcessorSource], {
            type: 'application/javascript',
          });
          const url = URL.createObjectURL(blob);
          try {
            await ctx.audioWorklet.addModule(url);
          } finally {
            URL.revokeObjectURL(url);
          }
          this.workletModuleLoaded = true;
        }

        const response = await fetch(soundFontUrl);
        if (!response.ok) {
          throw new Error('SoundFont 加载失败');
        }
        const soundFont = await response.arrayBuffer();

        const synth = new WorkletSynthesizer(ctx);
        const gain = ctx.createGain();
        gain.gain.value = 0.6;
        synth.connect(gain);
        gain.connect(ctx.destination);

        await synth.soundBankManager.addSoundBank(soundFont, 'gm');
        await synth.isReady;
        synth.programChange(0, 0);
        this.soundFontSynth = synth;
        this.soundFontGain = gain;
        return true;
      } catch (error) {
        console.warn('SoundFont piano unavailable:', error);
        this.soundFontPromise = null;
        return false;
      }
    })();

    return this.soundFontPromise;
  }

  private clearPianoTimers(): void {
    for (const timer of this.pianoTimers) {
      window.clearTimeout(timer);
    }
    this.pianoTimers.clear();
  }

  private setPianoVolume(volume: number): void {
    if (!this.soundFontGain || !this.ctx) return;
    const gain = Math.min(1.2, Math.max(0.02, volume * 2.4));
    this.soundFontGain.gain.setTargetAtTime(
      gain,
      this.ctx.currentTime,
      0.015,
    );
  }

  private playPianoTone(
    midi: number,
    when: number,
    duration: number,
    velocity: number,
  ): number {
    const synth = this.soundFontSynth;
    if (!synth || !this.ctx) return 0;
    const safeDuration = Math.max(0.05, duration);
    const midiVelocity = Math.min(
      127,
      Math.max(1, Math.round(velocity * 127)),
    );
    const delay = Math.max(0, (when - this.ctx.currentTime) * 1000);
    const token = this.pianoToken;

    const startTimer = window.setTimeout(() => {
      this.pianoTimers.delete(startTimer);
      if (token !== this.pianoToken) return;
      synth.noteOn(0, midi, midiVelocity);
      const offTimer = window.setTimeout(() => {
        this.pianoTimers.delete(offTimer);
        if (token === this.pianoToken) synth.noteOff(0, midi);
      }, safeDuration * 1000);
      this.pianoTimers.add(offTimer);
    }, delay);
    this.pianoTimers.add(startTimer);

    return when + safeDuration;
  }

  async resume(): Promise<void> {
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  /** 待机时暂停检测，节省主线程和电量。 */
  setDetectionEnabled(enabled: boolean): void {
    this.detectionEnabled = enabled;
  }

  async changeDevice(deviceId?: string): Promise<void> {
    if (!this.ctx) {
      await this.init(deviceId);
      return;
    }
    await this.openStream(deviceId);
    this.startLoop();
  }

  async listInputDevices(): Promise<MediaDeviceInfo[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((device) => device.kind === 'audioinput');
  }

  playReference(
    hz: number,
    midi: number,
    duration = 1.5,
    volume = 0.25,
    mode: ReferenceMode = 'solfege',
  ): number {
    if (!this.ctx) return 0;

    this.stopReference();

    const ctx = this.ctx;
    const startAt = ctx.currentTime + 0.035;

    if (mode === 'piano' && this.soundFontSynth) {
      this.setPianoVolume(volume);
      this.sequenceStop = () => {
        this.clearPianoTimers();
        this.soundFontSynth?.stopAll(true);
      };
      return this.playPianoTone(midi, startAt, duration, 0.85);
    }

    if (mode === 'solfege') {
      try {
        const handle = playSolfegeVoice(
          ctx,
          midi,
          hz,
          startAt,
          duration,
          volume,
        );
        this.solfegeStop = handle.stop;
        return handle.endTime;
      } catch {
        // 如果共振峰合成在当前浏览器失败，退回到纯音
      }
    }

    const endAt = startAt + duration;

    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    // 带少量谐波的音色，比纯正弦更容易判断音高
    const real = new Float32Array([0, 0, 0, 0, 0, 0]);
    const imag = new Float32Array([0, 1, 0.52, 0.26, 0.14, 0.08]);
    oscillator.setPeriodicWave(ctx.createPeriodicWave(real, imag));
    oscillator.frequency.setValueAtTime(hz, startAt);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, volume),
      startAt + 0.025,
    );
    gain.gain.setValueAtTime(
      Math.max(0.0001, volume),
      Math.max(startAt + 0.03, endAt - 0.09),
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(startAt);
    oscillator.stop(endAt + 0.04);

    this.referenceOscillator = oscillator;
    this.referenceGain = gain;

    oscillator.onended = () => {
      if (this.referenceOscillator === oscillator) {
        this.referenceOscillator = null;
        this.referenceGain = null;
      }
    };

    return endAt;
  }

  async playReferenceAndWait(
    hz: number,
    midi: number,
    duration = 1.5,
    volume = 0.25,
    mode: ReferenceMode = 'solfege',
  ): Promise<void> {
    let effectiveMode = mode;
    if (mode === 'piano' && !(await this.ensureSoundFont())) {
      effectiveMode = 'tone';
    }
    this.playReference(hz, midi, duration, volume, effectiveMode);
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, duration * 1000 + 220);
    });
  }

  playSequence(
    tones: SequenceTone[],
    volume = 0.25,
    mode: ReferenceMode = 'solfege',
    offset = 0,
  ): number {
    if (!this.ctx || !tones.length) return 0;

    this.stopReference();
    const ctx = this.ctx;
    const startAt = ctx.currentTime + 0.04;
    const stops: VoiceStopHandle[] = [];
    let endAt = startAt;

    if (mode === 'piano' && this.soundFontSynth) {
      const synth = this.soundFontSynth;
      let active = true;
      this.setPianoVolume(volume);
      this.clearPianoTimers();

      // 不要把整首曲子的 noteOn 全部塞进 worklet 事件队列：
      // stopAll 只能停当前发声，无法清掉远未来的 noteOn，会造成旧曲继续播放。
      // 因此这里用主线程定时器逐个触发，停止时可以全部取消。
      this.sequenceStop = () => {
        active = false;
        this.clearPianoTimers();
        synth.stopAll(true);
      };

      for (const tone of tones) {
        const noteEnd = tone.start + tone.duration;
        if (noteEnd <= offset) continue;
        const playFrom = Math.max(tone.start, offset);
        const playDuration = noteEnd - playFrom;
        if (playDuration <= 0.02) continue;

        const when = startAt + (playFrom - offset);
        const velocity = Math.min(
          1,
          Math.max(0.35, 0.35 + (tone.velocity ?? 0.8) * 0.65),
        );
        const midiVelocity = Math.min(
          127,
          Math.max(1, Math.round(velocity * 127)),
        );
        const delay = Math.max(0, (when - ctx.currentTime) * 1000);

        const startTimer = window.setTimeout(() => {
          this.pianoTimers.delete(startTimer);
          if (!active) return;
          synth.noteOn(0, tone.midi, midiVelocity);
          const offTimer = window.setTimeout(() => {
            this.pianoTimers.delete(offTimer);
            if (active) synth.noteOff(0, tone.midi);
          }, Math.max(40, playDuration * 1000));
          this.pianoTimers.add(offTimer);
        }, delay);
        this.pianoTimers.add(startTimer);
        endAt = Math.max(endAt, when + playDuration);
      }

      return endAt;
    }

    for (const tone of tones) {
      const noteStart = tone.start;
      const noteEnd = tone.start + tone.duration;
      if (noteEnd <= offset) continue;

      // 从中间开始播放时，截掉已经过去的部分。
      const playFrom = Math.max(noteStart, offset);
      const playDuration = noteEnd - playFrom;
      if (playDuration <= 0.02) continue;

      const when = startAt + (playFrom - offset);
      const duration = Math.max(0.12, playDuration * 0.92);
      endAt = Math.max(endAt, when + playDuration);

      if (mode === 'solfege') {
        try {
          stops.push(
            playSolfegeVoice(
              ctx,
              tone.midi,
              tone.hz,
              when,
              duration,
              volume,
            ),
          );
          continue;
        } catch {
          // 合成失败时退回纯音
        }
      }

      stops.push(
        scheduleTone(ctx, tone.hz, when, duration, volume, ctx.destination),
      );
    }

    this.sequenceStop = () => {
      for (const handle of stops) handle.stop();
    };
    return endAt;
  }

  async playSequenceAndWait(
    tones: SequenceTone[],
    volume = 0.25,
    mode: ReferenceMode = 'solfege',
    offset = 0,
  ): Promise<void> {
    let effectiveMode = mode;
    if (mode === 'piano' && !(await this.ensureSoundFont())) {
      effectiveMode = 'tone';
    }
    const total = tones.reduce(
      (max, tone) => Math.max(max, tone.start + tone.duration),
      0,
    );
    const remaining = Math.max(0, total - offset);
    this.playSequence(tones, volume, effectiveMode, offset);
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, remaining * 1000 + 260);
    });
  }

  stopReference(): void {
    if (this.sequenceStop) {
      this.sequenceStop();
      this.sequenceStop = null;
    }
    this.pianoToken++;
    this.clearPianoTimers();

    if (this.solfegeStop) {
      this.solfegeStop();
      this.solfegeStop = null;
    }

    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.referenceGain) {
      try {
        this.referenceGain.gain.cancelScheduledValues(now);
        this.referenceGain.gain.setValueAtTime(
          Math.max(0.0001, this.referenceGain.gain.value),
          now,
        );
        this.referenceGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      } catch {
        // 节点可能已经结束
      }
    }

    if (this.referenceOscillator) {
      try {
        this.referenceOscillator.stop(now + 0.05);
      } catch {
        // 已经停止
      }
      this.referenceOscillator = null;
    }

    this.referenceGain = null;
  }

  dispose(): void {
    this.stopReference();
    this.clearPianoTimers();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.source?.disconnect();
    this.source = null;
    this.highpass?.disconnect();
    this.highpass = null;
    this.analyser?.disconnect();
    this.analyser = null;
    this.mute?.disconnect();
    this.mute = null;
    this.soundFontSynth?.destroy();
    this.soundFontSynth = null;
    this.soundFontGain?.disconnect();
    this.soundFontGain = null;
    this.soundFontPromise = null;
    this.workletModuleLoaded = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private async openStream(deviceId?: string): Promise<void> {
    if (!this.ctx) {
      throw new Error('AudioContext 尚未初始化');
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('当前页面无法访问麦克风，请使用 HTTPS 或 localhost。');
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          channelCount: { ideal: 1 },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch (error) {
      throw new Error(describeMediaError(error));
    }

    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = stream;

    if (!this.analyser) {
      this.highpass = this.ctx.createBiquadFilter();
      this.highpass.type = 'highpass';
      this.highpass.frequency.value = 70;
      this.highpass.Q.value = 0.7;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = FFT_SIZE;
      this.analyser.smoothingTimeConstant = 0;

      this.mute = this.ctx.createGain();
      this.mute.gain.value = 0;

      this.highpass.connect(this.analyser);
      // 一些浏览器需要节点连到 destination 才会持续拉取数据；
      // 用 0 增益避免麦克风声音被播放出来。
      this.analyser.connect(this.mute).connect(this.ctx.destination);

      this.buffer = new Float32Array(FFT_SIZE);
      this.detector = PitchDetector.forFloat32Array(FFT_SIZE);
      this.detector.clarityThreshold = 0.85;
      this.detector.minVolumeAbsolute = 0.0025;
    }

    this.source?.disconnect();
    this.source = this.ctx.createMediaStreamSource(stream);
    this.source.connect(this.highpass!);
  }

  private startLoop(): void {
    if (this.raf) return;
    this.lastDetectAt = 0;

    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);

      if (!this.detectionEnabled) return;
      if (now - this.lastDetectAt < DETECT_INTERVAL_MS) return;
      this.lastDetectAt = now;
      this.detect();
    };

    this.raf = requestAnimationFrame(loop);
  }

  private detect(): void {
    const ctx = this.ctx;
    const analyser = this.analyser;
    const detector = this.detector;
    const buffer = this.buffer;

    if (!ctx || !analyser || !detector || !buffer) return;

    analyser.getFloatTimeDomainData(buffer);

    let sum = 0;
    for (let i = 0; i < buffer.length; i++) {
      sum += buffer[i] * buffer[i];
    }
    const rms = Math.sqrt(sum / buffer.length);

    let f0 = 0;
    let clarity = 0;

    if (rms > 0.0025) {
      try {
        [f0, clarity] = detector.findPitch(buffer, ctx.sampleRate);
      } catch {
        f0 = 0;
        clarity = 0;
      }

      if (
        !Number.isFinite(f0) ||
        f0 < 55 ||
        f0 > 1600 ||
        !Number.isFinite(clarity)
      ) {
        f0 = 0;
      }
    }

    this.onFrame?.({
      t: ctx.currentTime,
      wallT: performance.now() / 1000,
      f0,
      clarity,
      rms,
    });
  }
}
