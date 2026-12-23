import { solfegeForMidi } from '../domain/solfege';

interface VowelFormants {
  f1: number;
  f2: number;
  f3: number;
}

type Consonant = 'd' | 'r' | 'm' | 'f' | 's' | 'l' | 'x';

interface VoiceProfile {
  syllable: string;
  vowel: VowelFormants;
  consonant: Consonant;
}

const VOWELS: Record<string, VowelFormants> = {
  do: { f1: 500, f2: 850, f3: 2500 },
  re: { f1: 500, f2: 1500, f3: 2500 },
  mi: { f1: 300, f2: 2300, f3: 3000 },
  fa: { f1: 800, f2: 1200, f3: 2800 },
  sol: { f1: 550, f2: 900, f3: 2600 },
  la: { f1: 800, f2: 1200, f3: 2800 },
  xi: { f1: 300, f2: 2300, f3: 3000 },
};

const CONSONANTS: Record<string, Consonant> = {
  do: 'd',
  re: 'r',
  mi: 'm',
  fa: 'f',
  sol: 's',
  la: 'l',
  xi: 'x',
};

interface ConsonantTiming {
  /** 元音开始时间，相对于音头 */
  offset: number;
  noise?: {
    filter: BiquadFilterType;
    frequency: number;
    q: number;
    duration: number;
    level: number;
  };
  nasal?: {
    duration: number;
    level: number;
  };
}

const CONSONANT_TIMING: Record<Consonant, ConsonantTiming> = {
  d: {
    offset: 0.02,
    noise: {
      filter: 'lowpass',
      frequency: 1100,
      q: 0.7,
      duration: 0.02,
      level: 0.34,
    },
  },
  r: {
    offset: 0.055,
    nasal: { duration: 0.09, level: 0.2 },
  },
  m: {
    offset: 0.078,
    nasal: { duration: 0.12, level: 0.28 },
  },
  f: {
    offset: 0.075,
    noise: {
      filter: 'highpass',
      frequency: 1800,
      q: 0.7,
      duration: 0.11,
      level: 0.22,
    },
  },
  s: {
    offset: 0.095,
    noise: {
      filter: 'bandpass',
      frequency: 6200,
      q: 1.2,
      duration: 0.13,
      level: 0.2,
    },
  },
  l: {
    offset: 0.04,
    nasal: { duration: 0.065, level: 0.16 },
  },
  x: {
    offset: 0.09,
    noise: {
      filter: 'bandpass',
      frequency: 4500,
      q: 1.4,
      duration: 0.12,
      level: 0.18,
    },
  },
};

export function getVoiceProfile(midi: number): VoiceProfile {
  const syllable = solfegeForMidi(midi);
  // 升do / 升re 等变化音暂时借用基础唱名的元音，音高仍然准确。
  const base = syllable.replace(/^升/, '');
  return {
    syllable,
    vowel: VOWELS[base] ?? VOWELS.do,
    consonant: CONSONANTS[base] ?? 'd',
  };
}

const noiseCache = new WeakMap<AudioContext, AudioBuffer>();

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = noiseCache.get(ctx);
  if (cached) return cached;

  const length = Math.ceil(ctx.sampleRate * 0.25);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    channel[i] = Math.random() * 2 - 1;
  }
  noiseCache.set(ctx, buffer);
  return buffer;
}

export interface SolfegeVoiceHandle {
  endTime: number;
  stop: (at?: number) => void;
}

/**
 * 用“声源 + 共振峰”合成一个可辨认的唱名音节。
 * 元音基频严格等于目标音高；辅音只是短促的音色提示。
 */
export function playSolfegeVoice(
  ctx: AudioContext,
  midi: number,
  hz: number,
  startAt: number,
  duration: number,
  volume: number,
  destination: AudioNode = ctx.destination,
): SolfegeVoiceHandle {
  const profile = getVoiceProfile(midi);
  const timing = CONSONANT_TIMING[profile.consonant];
  const endAt = startAt + duration;
  const vowelStart = startAt + timing.offset;

  const source = ctx.createOscillator();
  source.type = 'sawtooth';
  source.frequency.setValueAtTime(hz, startAt);

  // 单独加一点基频正弦，保证高音区也能听出准确音高
  const fundamental = ctx.createOscillator();
  fundamental.type = 'sine';
  fundamental.frequency.setValueAtTime(hz, startAt);
  const fundamentalGain = ctx.createGain();
  fundamentalGain.gain.value = 0.18;
  fundamental.connect(fundamentalGain);

  const voiceBus = ctx.createGain();
  // 共振峰滤波器会吃掉很多能量，这里补回来，让它和原来的纯音音量接近
  voiceBus.gain.value = 3.8;

  const toneLowpass = ctx.createBiquadFilter();
  toneLowpass.type = 'lowpass';
  toneLowpass.frequency.value = 5200;
  toneLowpass.Q.value = 0.6;

  const master = ctx.createGain();
  voiceBus.connect(toneLowpass).connect(master).connect(destination);
  fundamentalGain.connect(master);

  const formants = [
    { frequency: profile.vowel.f1, gain: 1, q: 10 },
    { frequency: profile.vowel.f2, gain: 0.55, q: 12 },
    { frequency: profile.vowel.f3, gain: 0.3, q: 14 },
  ];

  for (const formant of formants) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = formant.frequency;
    filter.Q.value = formant.q;

    const gain = ctx.createGain();
    gain.gain.value = formant.gain;

    source.connect(filter).connect(gain).connect(voiceBus);
  }

  master.gain.setValueAtTime(0.0001, startAt);
  master.gain.setValueAtTime(0.0001, vowelStart);
  master.gain.exponentialRampToValueAtTime(
    Math.max(0.0001, volume),
    vowelStart + 0.04,
  );
  master.gain.setValueAtTime(
    Math.max(0.0001, volume),
    Math.max(vowelStart + 0.05, endAt - 0.14),
  );
  master.gain.exponentialRampToValueAtTime(0.0001, endAt);

  let noiseSource: AudioBufferSourceNode | null = null;
  let noiseGain: GainNode | null = null;

  if (timing.noise) {
    noiseSource = ctx.createBufferSource();
    noiseSource.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = timing.noise.filter;
    filter.frequency.value = timing.noise.frequency;
    filter.Q.value = timing.noise.q;

    noiseGain = ctx.createGain();
    const peak = Math.max(0.0001, volume * timing.noise.level);
    noiseGain.gain.setValueAtTime(0.0001, startAt);
    noiseGain.gain.exponentialRampToValueAtTime(peak, startAt + 0.008);
    noiseGain.gain.exponentialRampToValueAtTime(
      0.0001,
      startAt + timing.noise.duration,
    );

    noiseSource.connect(filter).connect(noiseGain).connect(destination);
    noiseSource.start(startAt);
    noiseSource.stop(startAt + timing.noise.duration + 0.03);
  }

  let nasalGain: GainNode | null = null;

  if (timing.nasal) {
    const nasalFilter = ctx.createBiquadFilter();
    nasalFilter.type = 'lowpass';
    nasalFilter.frequency.value = 500;
    nasalFilter.Q.value = 0.7;

    nasalGain = ctx.createGain();
    const peak = Math.max(0.0001, volume * timing.nasal.level);
    nasalGain.gain.setValueAtTime(0.0001, startAt);
    nasalGain.gain.exponentialRampToValueAtTime(peak, startAt + 0.018);
    nasalGain.gain.setValueAtTime(
      peak,
      startAt + timing.nasal.duration * 0.55,
    );
    nasalGain.gain.exponentialRampToValueAtTime(
      0.0001,
      startAt + timing.nasal.duration,
    );

    source.connect(nasalFilter).connect(nasalGain).connect(destination);
  }

  source.start(startAt);
  source.stop(endAt + 0.05);
  fundamental.start(startAt);
  fundamental.stop(endAt + 0.05);

  let stopped = false;

  const stop = (at = ctx.currentTime): void => {
    if (stopped) return;
    stopped = true;

    const stopAt = Math.max(at, startAt + 0.005);
    const params = [
      master.gain,
      fundamentalGain.gain,
      noiseGain?.gain,
      nasalGain?.gain,
    ];

    for (const param of params) {
      if (!param) continue;
      try {
        param.cancelScheduledValues(stopAt);
        param.setTargetAtTime(0.0001, stopAt, 0.018);
      } catch {
        // 节点可能已经结束
      }
    }

    try {
      source.stop(stopAt + 0.09);
    } catch {
      // 已经停止
    }
    try {
      fundamental.stop(stopAt + 0.09);
    } catch {
      // 已经停止
    }
    try {
      noiseSource?.stop(stopAt + 0.09);
    } catch {
      // 已经停止
    }
  };

  return { endTime: endAt, stop };
}
