<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import PianoCoach from '../modules/practice/components/PianoCoach.vue';
import BreathPractice from '../modules/practice/components/BreathPractice.vue';
import ScaleControls from '../modules/practice/components/ScaleControls.vue';
import GuidePage from '../modules/practice/components/GuidePage.vue';
import HistoryCard from '../modules/practice/components/HistoryCard.vue';
import PianoKeyboard from '../modules/practice/components/PianoKeyboard.vue';
import PitchTrack from '../modules/practice/components/PitchTrack.vue';
import ResultCard from '../modules/practice/components/ResultCard.vue';
import ScoreTrack from '../modules/practice/components/ScoreTrack.vue';
import SequenceResultCard from '../modules/practice/components/SequenceResultCard.vue';
import SettingsPanel from '../modules/practice/components/SettingsPanel.vue';
import TunerGauge from '../modules/practice/components/TunerGauge.vue';
import { usePracticeSession } from '../modules/practice/composables/usePracticeSession';
import {
  formatCents,
  formatHz,
  midiToName,
  midiToTarget,
} from '../modules/practice/domain/notes';
import { loadSettings, saveSettings } from '../modules/practice/domain/settings';
import { solfegeForMidi } from '../modules/practice/domain/solfege';
import type { PracticeMode, TargetNote } from '../modules/practice/domain/types';
import tianlongMidiUrl from '../assets/midi/tianlong-babu.mid?url';
import shimoMidiUrl from '../assets/midi/shimo-gezhe.mid?url';

interface MidiLibraryEntry {
  id: string;
  title: string;
  url: string;
}

const MIDI_LIBRARY: MidiLibraryEntry[] = [
  {
    id: 'tianlong',
    title: '天龙八部之宿敌',
    url: tianlongMidiUrl,
  },
  {
    id: 'shimo',
    title: '世末歌者',
    url: shimoMidiUrl,
  },
];
const MIDI_SELECTION_KEY = 'intonation.midiSong.v1';
const TRANSPOSE_OPTIONS = Array.from({ length: 49 }, (_, index) => index - 24);

const settings = ref(loadSettings());
const showSettings = ref(false);
const showGuide = ref(false);
const selectedMidiId = ref(
  (() => {
    try {
      const saved = localStorage.getItem(MIDI_SELECTION_KEY);
      return MIDI_LIBRARY.some((entry) => entry.id === saved)
        ? saved!
        : MIDI_LIBRARY[0].id;
    } catch {
      return MIDI_LIBRARY[0].id;
    }
  })(),
);
const localMidi = ref<{ title: string; buffer: ArrayBuffer } | null>(null);

const {
  state,
  mode,
  target,
  currentFrame,
  result,
  sequenceResult,
  activeScore,
  activeDuration,
  currentNoteIndex,
  sequenceStartedAt,
  sequenceOffset,
  lastStartOffset,
  isPreviewing,
  midiScore,
  midiTranspose,
  midiError,
  midiLoading,
  error,
  micReady,
  isInitializing,
  devices,
  history,
  sessionCount,
  frames,
  listeningElapsed,
  listeningProgress,
  freeElapsed,
  freeStats,
  statusLabel,
  averageScore,
  startNote,
  startRandom,
  startFree,
  startActiveSequence,
  startPreview,
  stopPreview,
  startMidiPractice,
  seekMidi,
  replayReference,
  retry,
  finishAttempt,
  finishFree,
  finishSequence,
  setMode,
  loadMidiBuffer,
  setMidiTranspose,
  cancelSession,
  changeDevice,
  refreshDevices,
  clearError,
  clearHistory,
} = usePracticeSession(settings);

const modeOptions: { value: PracticeMode; label: string }[] = [
  { value: 'single', label: '单音' },
  { value: 'scale', label: '音阶' },
  { value: 'score', label: 'MIDI' },
  { value: 'free', label: '自由' },
  { value: 'breath', label: '气息' },
];

const breathing = ref(false);
const pianoCoach = ref(true);
const isBreath = computed(() => mode.value === 'breath');
const isFree = computed(() => mode.value === 'free');
const isMidi = computed(() => mode.value === 'score');
const isSequence = computed(
  () => mode.value === 'scale' || mode.value === 'score',
);
const midiReady = computed(
  () => isMidi.value && Boolean(activeScore.value),
);
const midiPosition = computed(() => {
  if (
    state.value === 'playing' ||
    state.value === 'armed' ||
    state.value === 'listening'
  ) {
    return listeningElapsed.value;
  }
  return sequenceOffset.value;
});
const midiProgress = computed(() =>
  activeDuration.value
    ? Math.min(1, Math.max(0, midiPosition.value / activeDuration.value))
    : 0,
);
const isSequenceRunning = computed(
  () =>
    isSequence.value &&
    (state.value === 'playing' ||
      state.value === 'armed' ||
      state.value === 'listening'),
);
const scoreTrackElapsed = computed(() =>
  isMidi.value && state.value !== 'result'
    ? midiPosition.value
    : listeningElapsed.value,
);

watch(
  settings,
  (value) => {
    saveSettings(value);
  },
  { deep: true },
);

const targetHz = computed(() => target.value?.hz ?? null);
const targetMidi = computed(() => target.value?.midi ?? null);
const detectedMidi = computed(() =>
  currentFrame.value && currentFrame.value.f0 > 0
    ? currentFrame.value.midi
    : null,
);

const targetSolfege = computed(() =>
  target.value ? solfegeForMidi(target.value.midi) : '',
);

const freeTarget = computed<TargetNote | null>(() => {
  if (
    !isFree.value ||
    !currentFrame.value ||
    currentFrame.value.f0 <= 0
  ) {
    return null;
  }
  return midiToTarget(currentFrame.value.midi, settings.value.a4);
});

const tunerTarget = computed(() =>
  isFree.value ? freeTarget.value : target.value,
);

const headerNote = computed(() => {
  if (isFree.value) return freeTarget.value?.name ?? '—';
  return target.value?.name ?? '♪';
});

const headerHasNote = computed(() =>
  isFree.value ? Boolean(freeTarget.value) : Boolean(target.value),
);

const headerSolfege = computed(() => {
  if (!settings.value.showSolfege) return '';
  if (isFree.value) {
    return freeTarget.value ? solfegeForMidi(freeTarget.value.midi) : '';
  }
  return targetSolfege.value;
});

const headerHz = computed(() => {
  if (isFree.value) {
    return currentFrame.value && currentFrame.value.f0 > 0
      ? formatHz(currentFrame.value.f0)
      : '等待发声';
  }
  if (target.value) return formatHz(target.value.hz);
  return isSequence.value ? '准备曲谱' : '选一个音开始';
});

const freeMetrics = computed(() => {
  const stats = freeStats.value;
  if (!stats || !stats.voicedFrames) {
    return [
      { label: '在调率', value: '—' },
      { label: '平均偏差', value: '—' },
      { label: '稳定度', value: '—' },
      { label: '音域', value: '—' },
    ];
  }

  const range =
    stats.lowMidi != null && stats.highMidi != null
      ? stats.lowMidi === stats.highMidi
        ? midiToName(stats.lowMidi)
        : `${midiToName(stats.lowMidi)}–${midiToName(stats.highMidi)}`
      : '—';

  return [
    { label: '在调率', value: `${Math.round(stats.inTuneRate * 100)}%` },
    { label: '平均偏差', value: `${stats.meanAbs.toFixed(1)}¢` },
    { label: '稳定度', value: `±${stats.stability.toFixed(1)}¢` },
    { label: '音域', value: range },
  ];
});

function freeNoteTone(cents: number): 'in-tune' | 'sharp' | 'flat' {
  if (Math.abs(cents) <= settings.value.toleranceCents) return 'in-tune';
  return cents > 0 ? 'sharp' : 'flat';
}

const targetEyebrow = computed(() => {
  if (isFree.value) return '自由检测';
  if (mode.value === 'scale') return '音阶练习';
  if (mode.value === 'score') return 'MIDI 曲谱';
  return '目标音';
});

const sequenceSubtitle = computed(() => {
  if (!isSequence.value) return '';
  if (mode.value === 'score') {
    if (midiLoading.value) return '正在解析 MIDI…';
    if (midiError.value) return midiError.value;
  }

  const score = activeScore.value;
  if (!score) {
    return mode.value === 'score' ? '还没有可练习的 MIDI' : '还没有可练习的音符';
  }

  const count = score.notes.length;
  if (state.value === 'listening' || state.value === 'result') {
    return `${score.title} · 第 ${Math.max(1, currentNoteIndex.value + 1)}/${count} 音`;
  }
  if (isPreviewing.value) {
    return `${score.title} · 示例播放中`;
  }
  return `${score.title} · ${count} 个音 · ${formatDuration(score.duration)}`;
});

const targetSubtitle = computed(() => {
  if (isFree.value) {
    if (!micReady.value) return '先授权麦克风，再唱任意舒适的音。';
    if (state.value === 'listening') {
      return '持续唱任意音，实时查看音名、音分和稳定度。';
    }
    if (state.value === 'result') {
      return '检测已停止，看看这次的范围、在调率和稳定度。';
    }
    return '不需要参考音，点击开始检测即可自由练习。';
  }
  return isSequence.value ? sequenceSubtitle.value : targetHint.value;
});

const primaryLabel = computed(() => {
  if (isInitializing.value) return '正在连接麦克风…';

  if (isFree.value) {
    switch (state.value) {
      case 'listening':
        return '结束检测';
      case 'result':
        return '重新检测';
      default:
        return '开始检测';
    }
  }

  if (isMidi.value) {
    switch (state.value) {
      case 'playing':
        return isPreviewing.value ? '开始跟唱' : '停止';
      case 'armed':
        return '取消等待';
      case 'listening':
        return '结束并评分';
      case 'result':
        return '重新跟唱';
      default:
        if (!midiReady.value) {
          return midiLoading.value ? '正在加载 MIDI…' : 'MIDI 未加载';
        }
        return '开始跟唱';
    }
  }

  if (isSequence.value) {
    switch (state.value) {
      case 'playing':
        return isPreviewing.value ? '停止试听' : '停止';
      case 'armed':
        return '取消等待';
      case 'listening':
        return '结束并评分';
      case 'result':
        return '再练一次';
      default:
        if (!activeScore.value) return '曲谱无效';
        return '开始唱音阶';
    }
  }

  switch (state.value) {
    case 'playing':
      return '停止';
    case 'armed':
      return '取消等待';
    case 'listening':
      return '结束并评分';
    case 'result':
      return '下一题';
    default:
      return target.value ? '开始练习' : '随机开始';
  }
});

const showStopButton = computed(
  () =>
    state.value === 'playing' ||
    state.value === 'armed' ||
    state.value === 'listening',
);

const liveMessage = computed(() => {
  if (isFree.value) {
    switch (state.value) {
      case 'listening':
        return '持续唱任意舒适的音。蓝色表示与最近音高相符，粉色偏高，靛蓝偏低。';
      case 'result':
        return '检测已停止。可以看看这次唱过的音、在调率和稳定度，再重新开始。';
      default:
        return '点击开始检测，唱任意音，实时检查你的音准和声音稳定性。';
    }
  }

  if (isMidi.value) {
    switch (state.value) {
      case 'playing':
        return isPreviewing.value
          ? '正在播放示例音。拖动进度条可以选择片段，再点开始跟唱。'
          : '参考音播放中，准备从当前进度开始跟唱。';
      case 'armed':
        return '从当前进度开始唱，跟着滑动窗口里的蓝色目标音走。';
      case 'listening':
        return '跟着轨迹唱，蓝色表示准确，粉色表示有偏差。';
      case 'result':
        return '看看逐音结果，再拖动进度选择片段重练。';
      default:
        return midiReady.value
          ? '拖动进度选择起点，先试听示例，再开始跟唱。'
          : midiLoading.value
            ? '正在加载内置 MIDI 曲谱…'
            : '还没有加载可用的 MIDI 曲谱。';
    }
  }

  if (isSequence.value) {
    switch (state.value) {
      case 'playing':
        return '先听一遍参考旋律，结束后从第一个音开始跟唱。';
      case 'armed':
        return '从第一个音开始唱，跟着蓝色目标音走。';
      case 'listening':
        return '跟着轨迹唱，蓝色表示准确，粉色表示有偏差。';
      case 'result':
        return '看看逐音结果，再跟着轨迹练一次。';
      default:
        return '选好音阶后点击开始，先听参考再跟唱。';
    }
  }

  switch (state.value) {
    case 'playing':
      return '先听准参考音的音高，结束后就可以开始唱。';
    case 'armed':
      return '现在唱出目标音，唱稳后开始计时。';
    case 'listening':
      return '保持住，正在收集音高；计时结束后会给出结果。';
    case 'result':
      return '看看这次的偏差和稳定性，再继续下一题。';
    default:
      return '点击琴键选一个音，或直接开始随机练习。';
  }
});

const level = computed(() => {
  if (!currentFrame.value || state.value === 'idle') return 0;
  return Math.min(1, currentFrame.value.rms * 14);
});

const statusTone = computed(() => {
  if (isPreviewing.value) return 'online';
  if (!micReady.value) return 'offline';
  if (state.value === 'listening') return 'listening';
  if (state.value === 'result') return 'result';
  return 'online';
});

const targetHint = computed(() => {
  if (target.value) {
    const solfege =
      settings.value.showSolfege && targetSolfege.value
        ? ` ${targetSolfege.value}（${target.value.name}）`
        : '';
    return `用「啊」或「哦」唱出${solfege || '这个音'}，唱到计时结束`;
  }
  if (!micReady.value) {
    return '先戴上耳机，再开始练习；外放会干扰麦克风。';
  }
  return '点击下方琴键，或直接开始随机练习';
});

const timerPercent = computed(() =>
  Math.min(100, Math.max(0, listeningProgress.value * 100)),
);

async function primaryAction(): Promise<void> {
  if (isInitializing.value) return;

  if (isFree.value) {
    if (state.value === 'listening') {
      finishFree();
    } else {
      await startFree();
    }
    return;
  }

  if (isMidi.value) {
    if (!midiReady.value) return;

    if (isPreviewing.value) {
      // 从示例播放直接切到跟唱检测，起点取当前播放位置。
      await startMidiPractice(listeningElapsed.value);
      return;
    }

    switch (state.value) {
      case 'playing':
      case 'armed':
        cancelSession();
        break;
      case 'listening':
        finishSequence('manual');
        break;
      case 'result':
        await startMidiPractice(lastStartOffset.value);
        break;
      default:
        await startMidiPractice(sequenceOffset.value);
    }
    return;
  }

  if (isSequence.value) {
    switch (state.value) {
      case 'playing':
      case 'armed':
        cancelSession();
        break;
      case 'listening':
        finishSequence('manual');
        break;
      case 'result':
        // 结果页的“再练一次”直接等待发声；需要听参考时按 R。
        await retry();
        break;
      default:
        await startActiveSequence();
    }
    return;
  }

  switch (state.value) {
    case 'playing':
    case 'armed':
      cancelSession();
      break;
    case 'listening':
      finishAttempt('manual');
      break;
    case 'result':
      await startRandom();
      break;
    default:
      if (target.value) {
        await startNote(target.value.midi);
      } else {
        await startRandom();
      }
  }
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = String(total % 60).padStart(2, '0');
  return `${minutes}:${rest}`;
}

function saveMidiSelection(id: string): void {
  try {
    localStorage.setItem(MIDI_SELECTION_KEY, id);
  } catch {
    // 隐私模式下忽略
  }
}

function handleMidiFile(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  const title = file.name.replace(/\.(mid|midi)$/i, '') || 'MIDI 曲谱';
  file
    .arrayBuffer()
    .then((buffer) => {
      const ok = loadMidiBuffer(buffer, title);
      if (!ok) {
        error.value = midiError.value ?? 'MIDI 解析失败。';
        return;
      }
      localMidi.value = { title, buffer };
      selectedMidiId.value = 'local';
      saveMidiSelection('local');
    })
    .catch(() => {
      error.value = '读取 MIDI 文件失败。';
    });
}

function handleSeek(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value);
  seekMidi(value);
}

function handleTranspose(event: Event): void {
  const value = Number((event.target as HTMLSelectElement).value);
  setMidiTranspose(value);
}

async function loadLibraryMidi(entry: MidiLibraryEntry): Promise<void> {
  try {
    const response = await fetch(entry.url);
    if (!response.ok) throw new Error('fetch failed');
    const buffer = await response.arrayBuffer();
    const ok = loadMidiBuffer(buffer, entry.title);
    if (!ok) {
      error.value = midiError.value ?? '内置 MIDI 解析失败。';
      return;
    }
    selectedMidiId.value = entry.id;
    saveMidiSelection(entry.id);
  } catch {
    error.value = `「${entry.title}」MIDI 加载失败。`;
  }
}

async function handleMidiSelect(): Promise<void> {
  if (selectedMidiId.value === 'local') {
    if (!localMidi.value) return;
    const ok = loadMidiBuffer(
      localMidi.value.buffer,
      localMidi.value.title,
    );
    if (!ok) {
      error.value = midiError.value ?? '本地 MIDI 解析失败。';
    }
    return;
  }

  const entry = MIDI_LIBRARY.find(
    (item) => item.id === selectedMidiId.value,
  );
  if (entry) await loadLibraryMidi(entry);
}

async function loadBuiltinMidi(): Promise<void> {
  const entry =
    MIDI_LIBRARY.find((item) => item.id === selectedMidiId.value) ??
    MIDI_LIBRARY[0];
  await loadLibraryMidi(entry);
}

function openGuide(): void {
  if (
    state.value === 'playing' ||
    state.value === 'armed' ||
    state.value === 'listening'
  ) {
    cancelSession();
  }
  showGuide.value = true;
}

function handleClearHistory(): void {
  if (window.confirm('清空本机的练习记录？')) {
    clearHistory();
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (showGuide.value) {
    if (event.code === 'Escape') {
      event.preventDefault();
      showGuide.value = false;
    }
    return;
  }

  if (event.code === 'Escape') {
    if (showSettings.value) {
      event.preventDefault();
      showSettings.value = false;
    } else if (showStopButton.value) {
      cancelSession();
    }
    return;
  }

  if (isBreath.value || showSettings.value || event.repeat) return;

  const element = event.target as HTMLElement | null;
  const tag = element?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  // 高频操作：R 重听参考；A 直接重试，不重播参考音；N / → 下一题（单音模式）
  if (event.code === 'KeyR') {
    event.preventDefault();
    void replayReference();
    return;
  }

  if (event.code === 'KeyA') {
    event.preventDefault();
    void retry();
    return;
  }

  if (event.code === 'KeyN' || event.code === 'ArrowRight') {
    event.preventDefault();
    if (mode.value === 'single') void startRandom();
    return;
  }

  // 按钮自己会处理空格/回车；避免和全局快捷键重复触发
  if (element?.closest('button')) return;

  if (event.code === 'Space') {
    event.preventDefault();
    void primaryAction();
  }
}

let wakeLock: WakeLockSentinel | null = null;

async function syncWakeLock(): Promise<void> {
  const shouldHold =
    breathing.value || state.value === 'armed' || state.value === 'listening';

  if (shouldHold && !wakeLock) {
    const navigatorWithWakeLock = navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<WakeLockSentinel>;
      };
    };
    try {
      wakeLock =
        (await navigatorWithWakeLock.wakeLock?.request('screen')) ?? null;
    } catch {
      wakeLock = null;
    }
  } else if (!shouldHold && wakeLock) {
    await wakeLock.release().catch(() => undefined);
    wakeLock = null;
  }
}

watch([state, breathing], () => {
  void syncWakeLock();
});

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
  void loadBuiltinMidi();
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  void wakeLock?.release().catch(() => undefined);
});
</script>

<template>
  <div class="app-shell">
    <div class="ambient ambient-a" aria-hidden="true"></div>
    <div class="ambient ambient-b" aria-hidden="true"></div>

    <header class="topbar">
      <a class="brand" href="./" aria-label="Intone 首页">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <rect
              x="3.2"
              y="7.2"
              width="17.6"
              height="12.8"
              rx="3.2"
              stroke="currentColor"
              stroke-width="1.7"
            />
            <path
              d="M8.1 7 5.7 3.6M15.9 7l2.4-3.4"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
            />
            <circle cx="8.5" cy="12.2" r="1.15" fill="currentColor" />
            <circle cx="15.5" cy="12.2" r="1.15" fill="currentColor" />
            <path
              d="M9 16c1.7 1.05 4.3 1.05 6 0"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
        </span>
        <span>
          <strong>Intone</strong>
          <small>音准练习</small>
        </span>
      </a>

      <nav class="mode-tabs" aria-label="练习模式">
        <button
          v-for="option in modeOptions"
          :key="option.value"
          type="button"
          class="mode-tab"
          :class="{ active: mode === option.value }"
          :aria-pressed="mode === option.value"
          @click="setMode(option.value)"
        >
          {{ option.label }}
        </button>
      </nav>

      <div class="top-actions">
        <span v-if="isBreath" class="status-pill online"><i class="status-dot"></i>无需麦克风</span>
        <span v-else class="status-pill" :class="statusTone">
          <i class="status-dot"></i>
          {{ statusLabel }}
        </span>
        <span v-if="!isBreath" class="headphone-pill">🎧 戴耳机</span>
        <button
          type="button"
          class="btn btn-ghost guide-btn"
          aria-label="打开使用指南"
          @click="openGuide"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linejoin="round"
            />
            <path
              d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19M8 7h7M8 10.5h5"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
          <span>指南</span>
        </button>
        <button
          type="button"
          class="btn btn-icon"
          aria-label="打开设置"
          @click="showSettings = true"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"
              stroke="currentColor"
              stroke-width="1.7"
            />
            <path
              d="M19.4 13.5a7.7 7.7 0 0 0 .05-1.2 7.7 7.7 0 0 0-.05-1.2l2-1.55-2-3.46-2.36.95a7.7 7.7 0 0 0-2.05-1.18L14.6 3h-4l-.4 2.86a7.7 7.7 0 0 0-2.05 1.18l-2.36-.95-2 3.46 2 1.55A7.7 7.7 0 0 0 5.75 12c0 .4.02.8.05 1.2l-2 1.55 2 3.46 2.36-.95c.62.5 1.31.9 2.05 1.18L10.6 21h4l.4-2.86a7.7 7.7 0 0 0 2.05-1.18l2.36.95 2-3.46-2-1.55Z"
              stroke="currentColor"
              stroke-width="1.3"
              stroke-linejoin="round"
            />
          </svg>
        </button>
      </div>
    </header>

    <nav v-if="isBreath" class="breath-switch" aria-label="气息练习类型">
      <button type="button" :aria-pressed="pianoCoach" @click="pianoCoach = true">钢琴带练</button>
      <button type="button" :aria-pressed="!pianoCoach" @click="pianoCoach = false">基础呼吸</button>
    </nav>
    <PianoCoach
      v-if="isBreath && pianoCoach"
      :covered="showGuide || showSettings"
      :volume="settings.referenceVolume"
      :a4="settings.a4"
      @running="breathing = $event"
    />
    <BreathPractice
      v-else-if="isBreath"
      :covered="showGuide || showSettings"
      @running="breathing = $event"
      @scales="setMode('scale')"
    />
    <main v-else class="layout">
      <section class="practice-panel panel" :class="{ 'scale-panel': mode === 'scale' }">
        <div class="panel-head">
          <div class="target-block">
            <span class="eyebrow">{{ targetEyebrow }}</span>
            <div class="target-line">
              <h1 :class="{ placeholder: !headerHasNote }">
                {{ headerNote }}
              </h1>
              <span
                v-if="settings.showSolfege && headerSolfege"
                class="target-solfege"
              >
                {{ headerSolfege }}
              </span>
              <span class="target-hz">
                {{ headerHz }}
              </span>
            </div>
            <p class="target-sub">{{ targetSubtitle }}</p>
          </div>

          <div class="target-actions">
            <template v-if="mode === 'single'">
              <button
                type="button"
                class="btn"
                :class="micReady ? 'btn-ghost' : 'btn-primary'"
                :disabled="isInitializing"
                @click="startRandom"
              >
                {{ micReady ? '随机出题' : '开始练习' }}
                <kbd>N</kbd>
              </button>
              <button
                v-if="target"
                type="button"
                class="btn btn-ghost"
                :disabled="isInitializing"
                @click="replayReference"
              >
                重听参考
                <kbd>R</kbd>
              </button>
            </template>

            <template v-else-if="isFree">
              <button
                v-if="state === 'listening'"
                type="button"
                class="btn btn-ghost"
                @click="finishFree"
              >
                结束检测
              </button>
              <button
                v-else
                type="button"
                class="btn btn-ghost"
                :disabled="isInitializing"
                @click="startFree"
              >
                {{ state === 'result' ? '重新检测' : '开始检测' }}
              </button>
            </template>

            <template v-else-if="!isMidi">
              <button
                v-if="activeScore"
                type="button"
                class="btn btn-ghost"
                :disabled="isInitializing || (isSequenceRunning && !isPreviewing)"
                @click="isPreviewing ? stopPreview(false) : startPreview()"
              >
                {{ isPreviewing ? '停止试听' : '试听音阶' }}
              </button>
            </template>
          </div>
        </div>

        <div v-if="error" class="error-banner" role="alert">
          <span>{{ error }}</span>
          <button type="button" aria-label="关闭提示" @click="clearError">
            ×
          </button>
        </div>

        <ScaleControls
          v-if="mode === 'scale'"
          v-model="settings"
          :disabled="isSequenceRunning || isInitializing"
        />

        <div class="stage">
          <div class="stage-gauge">
            <TunerGauge
              :frame="currentFrame"
              :target="tunerTarget"
              :tolerance="settings.toleranceCents"
              :octave-agnostic="settings.octaveAgnostic"
              :show-solfege="settings.showSolfege"
              :state="state"
            />
          </div>

          <div class="stage-track">
            <div class="track-head">
              <span class="section-label">
                {{
                  isFree
                    ? '连续音高'
                    : isMidi
                      ? 'MIDI 钢琴卷轴'
                      : isSequence
                        ? '曲谱轨迹'
                        : '音高轨迹'
                }}
              </span>
              <span class="track-legend">
                <i></i>
                {{
                  isFree
                    ? '蓝色准确 · 粉色偏高 · 靛蓝偏低'
                    : isMidi
                      ? '滑动窗口 · 蓝色准确 · 粉色偏差'
                      : isSequence
                        ? '蓝色准确 · 粉色偏差'
                        : `蓝色区域为 ±${settings.toleranceCents}¢ 目标带`
                }}
              </span>
            </div>

            <PitchTrack
              v-if="mode === 'single' || isFree"
              :frames="frames"
              :target-hz="isFree ? null : targetHz"
              :free-mode="isFree"
              :tolerance="settings.toleranceCents"
              :octave-agnostic="settings.octaveAgnostic"
              :state="state"
            />
            <ScoreTrack
              v-else
              :notes="activeScore?.notes ?? []"
              :frames="frames"
              :start-time="sequenceStartedAt"
              :elapsed="scoreTrackElapsed"
              :current-index="currentNoteIndex"
              :tolerance="settings.toleranceCents"
              :state="state"
              :window-seconds="16"
              :midi-mode="isMidi"
            />

            <div class="timer-slot">
              <div
                v-if="isMidi"
                class="listen-timer"
                :class="{ waiting: state === 'idle' || state === 'result' }"
              >
                <span class="listen-label">
                  {{
                    isPreviewing
                      ? '示例播放'
                      : state === 'playing'
                        ? '听参考音'
                        : state === 'armed'
                          ? '等待发声'
                          : state === 'listening'
                            ? '跟唱检测'
                            : state === 'result'
                              ? '评分完成'
                              : 'MIDI 曲谱'
                  }}
                </span>
                <div class="listen-track" aria-hidden="true">
                  <i
                    :style="{
                      width: `${state === 'result' ? 100 : midiProgress * 100}%`,
                    }"
                  ></i>
                </div>
                <span class="listen-time">
                  {{
                    state === 'result'
                      ? `本次 ${formatDuration(sequenceResult?.duration ?? activeDuration)}`
                      : `${formatDuration(midiPosition)} / ${formatDuration(activeDuration)}`
                  }}
                </span>
              </div>
              <div
                v-else-if="isFree"
                class="listen-timer free-timer"
                :class="{ waiting: state !== 'listening' }"
              >
                <span class="listen-label">
                  {{
                    state === 'listening'
                      ? '连续检测中'
                      : state === 'result'
                        ? '检测结束'
                        : '自由练习'
                  }}
                </span>
                <div class="listen-track" aria-hidden="true">
                  <i :style="{ width: state === 'listening' ? '100%' : '0%' }"></i>
                </div>
                <span class="listen-time">
                  {{
                    state === 'listening'
                      ? `${freeElapsed.toFixed(1)}s`
                      : state === 'result'
                        ? `共 ${freeElapsed.toFixed(1)}s`
                        : '准备开始'
                  }}
                </span>
              </div>
              <div
                v-else-if="state === 'armed' || state === 'listening' || (isSequence && state === 'playing')"
                class="listen-timer"
                :class="{ waiting: state === 'armed' }"
              >
                <span class="listen-label">
                  {{ state === 'listening' ? '检测中' : state === 'playing' ? '听参考音' : '等待发声' }}
                </span>
                <div class="listen-track" aria-hidden="true">
                  <i :style="{ width: `${timerPercent}%` }"></i>
                </div>
                <span class="listen-time">
                  {{
                    state === 'listening' || state === 'playing'
                      ? isSequence
                        ? `${listeningElapsed.toFixed(1)} / ${activeDuration.toFixed(1)}s`
                        : `${listeningElapsed.toFixed(1)} / ${settings.evaluationSeconds.toFixed(1)}s`
                      : isSequence
                        ? `从第一个音开始 · ${activeDuration.toFixed(1)}s`
                        : `唱稳后计时 · ${settings.evaluationSeconds.toFixed(1)}s`
                  }}
                </span>
              </div>
              <div v-else class="listen-timer waiting idle-timer">
                <span class="listen-label">
                  {{
                    state === 'playing'
                      ? '听参考音'
                      : state === 'result'
                        ? '评分完成'
                        : isSequence
                          ? '曲谱时长'
                          : '检测时长'
                  }}
                </span>
                <div class="listen-track" aria-hidden="true">
                  <i style="width: 0"></i>
                </div>
                <span class="listen-time">
                  {{
                    isSequence
                      ? `${activeDuration.toFixed(1)}s`
                      : `${settings.evaluationSeconds.toFixed(1)}s`
                  }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <PianoKeyboard
          v-if="mode === 'single'"
          :low-midi="settings.lowMidi"
          :high-midi="settings.highMidi"
          :target-midi="targetMidi"
          :detected-midi="detectedMidi"
          :show-solfege="settings.showSolfege"
          @play="startNote"
        />

        <div v-else-if="isFree" class="free-toolbar">
          <div class="free-recent">
            <div class="free-toolbar-head">
              <span class="section-label">最近音符</span>
              <span class="free-toolbar-hint">音分相对最近等分音</span>
            </div>
            <div
              v-if="freeStats && freeStats.recentNotes.length"
              class="free-note-list"
            >
              <span
                v-for="(note, index) in freeStats.recentNotes"
                :key="`${note.midi}-${index}`"
                class="free-note-chip"
                :class="freeNoteTone(note.cents)"
                :title="`持续 ${note.duration.toFixed(1)} 秒`"
              >
                <b>{{ note.name }}</b>
                <small>{{ formatCents(note.cents) }}</small>
              </span>
            </div>
            <span v-else class="free-empty">
              开始检测后，这里会记录最近唱过的音
            </span>
          </div>

          <div class="free-metrics">
            <div
              v-for="metric in freeMetrics"
              :key="metric.label"
              class="free-metric"
            >
              <span>{{ metric.label }}</span>
              <b>{{ metric.value }}</b>
            </div>
          </div>
        </div>

        <div v-else-if="isMidi" class="sequence-toolbar">
            <div class="midi-toolbar">
              <div class="midi-song-row">
                <label class="midi-song-picker">
                  <span>曲库</span>
                  <select
                    v-model="selectedMidiId"
                    :disabled="isInitializing"
                    aria-label="选择 MIDI 曲谱"
                    @change="handleMidiSelect"
                  >
                    <option
                      v-for="entry in MIDI_LIBRARY"
                      :key="entry.id"
                      :value="entry.id"
                    >
                      {{ entry.title }}
                    </option>
                    <option v-if="localMidi" value="local">
                      本地：{{ localMidi.title }}
                    </option>
                  </select>
                </label>

                <span class="seq-summary midi-summary">
                  {{ activeScore ? `${activeScore.bpm ?? '—'} BPM` : 'MIDI 曲谱' }}
                  <b v-if="activeScore">
                    {{ activeScore.notes.length }} 音 ·
                    {{ formatDuration(activeDuration) }}
                  </b>
                </span>

                <label class="midi-transpose">
                  <span>移调</span>
                  <select
                    :value="midiTranspose"
                    :disabled="!midiReady"
                    aria-label="MIDI 整体移调"
                    @change="handleTranspose"
                  >
                    <option
                      v-for="value in TRANSPOSE_OPTIONS"
                      :key="value"
                      :value="value"
                    >
                      {{ value > 0 ? `+${value}` : value }} 半音
                    </option>
                  </select>
                </label>

                <label class="midi-import-btn">
                  导入 MIDI
                  <input
                    type="file"
                    accept=".mid,.midi,audio/midi"
                    @change="handleMidiFile"
                  />
                </label>

                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  :disabled="!midiReady || isInitializing"
                  @click="
                    isPreviewing
                      ? stopPreview(true)
                      : startPreview(
                          state === 'listening'
                            ? listeningElapsed
                            : sequenceOffset,
                        )
                  "
                >
                  {{ isPreviewing ? '停止示例' : '播放示例' }}
                </button>
              </div>

              <div class="midi-progress-row">
                <input
                  class="midi-progress"
                  type="range"
                  min="0"
                  :max="Math.max(0.01, activeDuration)"
                  step="0.1"
                  :value="midiPosition"
                  :disabled="!midiReady || state === 'listening' || state === 'armed'"
                  aria-label="MIDI 曲谱进度"
                  @input="handleSeek"
                />
                <span class="midi-time">
                  {{ formatDuration(midiPosition) }} /
                  {{ formatDuration(activeDuration) }}
                </span>
              </div>

              <div v-if="midiLoading" class="midi-note">
                正在解析内置 MIDI…
              </div>
              <div v-else-if="midiError" class="seq-error">
                {{ midiError }}
              </div>
              <div v-else class="midi-note">
                拖动进度选择起点；先听示例，或直接开始跟唱。
              </div>
            </div>
        </div>

        <div class="control-bar">
          <button
            v-if="micReady || isSequence || isFree"
            type="button"
            class="btn btn-primary btn-large"
            :disabled="isInitializing || (isSequence && !activeScore)"
            @click="primaryAction"
          >
            <span
              class="button-pulse"
              :class="{ active: state === 'listening' }"
              aria-hidden="true"
            ></span>
            {{ primaryLabel }}
            <kbd v-if="state === 'result' && mode === 'single'">N</kbd>
          </button>
          <span v-else class="control-placeholder">
            🎧 戴好耳机，点击上方「开始练习」
          </span>

          <span v-if="isFree" class="shortcut-hint">
            <kbd>Space</kbd> 开始 / 停止
            <span>·</span>
            <kbd>A</kbd> 重新检测
          </span>
          <span v-else-if="mode === 'single'" class="shortcut-hint">
            <kbd>Space</kbd> 开始 / 停止
            <span>·</span>
            <kbd>R</kbd> 重听参考
            <span>·</span>
            <kbd>A</kbd> 直接再试
            <span>·</span>
            <kbd>N</kbd> 下一题
          </span>
          <span v-else class="shortcut-hint">
            <kbd>Space</kbd> 开始 / 停止
            <span>·</span>
            <kbd>R</kbd> 重听参考
            <span>·</span>
            <kbd>A</kbd> 直接重练
          </span>
        </div>
      </section>

      <aside class="sidebar">
        <div v-if="mode === 'scale' && (state === 'idle' || isPreviewing)" class="welcome-card panel">
          <span class="eyebrow">音阶入门</span>
          <h2>先找舒服的音高</h2>
          <p>从「三音热身」和「上下行」开始。可以只唱「呜」，不用记住音名。</p>
          <ol class="welcome-steps">
            <li><b>1</b><span>点「试听音阶」，先听一遍。</span></li>
            <li><b>2</b><span>太高按 −，太低按 +，每次调整半音。</span></li>
            <li><b>3</b><span>戴上耳机，点「开始唱音阶」。等示范结束，看到「等待发声」再唱。</span></li>
          </ol>
          <p>跟不上时把速度调到 60 BPM。换音顺畅后，再试「五音连唱」或「三和弦」。</p>
          <p class="privacy-note">试听不需要麦克风，跟唱时才检测音高。</p>
        </div>
        <div v-else-if="!micReady && !isPreviewing" class="welcome-card panel">
          <span class="welcome-icon" aria-hidden="true">🎧</span>
          <span class="eyebrow">开始之前</span>
          <h2>
            {{
              isFree
                ? '先戴耳机，再自由唱'
                : isMidi
                  ? '先戴耳机，再跟唱'
                  : '先戴耳机，再开始'
            }}
          </h2>
          <p v-if="isFree">
            自由练习不需要参考音。戴上耳机可以减少环境噪声，然后唱任意舒适的音，实时查看音准。
          </p>
          <p v-else-if="isMidi">
            先播放示例音熟悉旋律，再拖动进度选择起点，跟着钢琴卷轴开始跟唱。
          </p>
          <p v-else>
            这个工具会播放参考音，同时用麦克风听你唱。外放会让两者混在一起，所以请使用耳机。
          </p>
          <ol class="welcome-steps">
            <li><b>1</b><span>戴上耳机</span></li>
            <li><b>2</b><span>允许麦克风</span></li>
            <li>
              <b>3</b>
              <span>
                {{
                  isFree
                    ? '唱任意音，实时看音准'
                    : isMidi
                      ? '从当前进度开始跟唱'
                      : '跟着参考音唱长音'
                }}
              </span>
            </li>
          </ol>
          <button
            type="button"
            class="btn btn-primary welcome-btn"
            :disabled="isInitializing || (isSequence && !activeScore)"
            @click="primaryAction"
          >
            {{
              isInitializing
                ? '正在请求麦克风…'
                : isFree
                  ? '开始自由检测'
                  : isMidi
                    ? midiLoading
                      ? '正在加载 MIDI…'
                      : '开始跟唱'
                    : '开始练习'
            }}
          </button>
          <button type="button" class="guide-link" @click="openGuide">
            第一次使用？看使用指南
          </button>
          <p class="privacy-note">音频只在你的浏览器里处理，不会上传。</p>
        </div>

        <ResultCard
          v-else-if="mode === 'single' && result"
          :result="result"
          :target="target"
          :show-solfege="settings.showSolfege"
          @retry="retry"
          @next="startRandom"
        />

        <SequenceResultCard
          v-else-if="isSequence && sequenceResult"
          :result="sequenceResult"
          :title="activeScore?.title ?? '练习结果'"
          :mode="mode === 'scale' ? 'scale' : 'score'"
          :show-solfege="settings.showSolfege"
          @retry="retry"
        />

        <div v-else class="live-card panel">
          <div class="live-head">
            <span class="eyebrow">练习状态</span>
            <span class="live-state" :class="statusTone">
              <i></i>{{ statusLabel }}
            </span>
          </div>
          <p class="live-message">{{ liveMessage }}</p>

          <div class="level-meter" aria-hidden="true">
            <span>输入电平</span>
            <div class="level-track">
              <i :style="{ width: `${level * 100}%` }"></i>
            </div>
          </div>

          <div v-if="isFree" class="live-tips">
            <span>· 唱任意舒适的音，不需要跟着参考音</span>
            <span>· 音分显示的是离最近等分音的距离</span>
            <span>· 看「在调率」和「稳定度」检查发声</span>
            <span>· 从低到高滑唱，可以看到自己的音域</span>
            <span>· 自由模式不写入评分记录</span>
          </div>
          <div v-else-if="isMidi" class="live-tips">
            <span>· 先播放示例熟悉旋律，再开始跟唱</span>
            <span>· 拖动进度可选择练习片段</span>
            <span>· 蓝色表示准确，粉色表示有偏差</span>
            <span>· R 播放示例，A 直接重练</span>
          </div>
          <div v-else-if="mode === 'single'" class="live-tips">
            <span>· 唱「啊」或「哦」更容易检测</span>
            <span>· 不要跟着参考音一起外放</span>
            <span>· 音不准没关系，先稳住长音</span>
          </div>
          <div v-else class="live-tips">
            <span>· 先完整听一遍参考，再开始跟唱</span>
            <span>· 蓝色表示准确，粉色表示有偏差</span>
            <span>· 先连贯唱完，再追求每个音都准</span>
          </div>
        </div>

        <HistoryCard
          :history="history"
          :session-count="sessionCount"
          :average-score="averageScore"
          :show-solfege="settings.showSolfege"
          @clear="handleClearHistory"
        />

        <p class="local-note">
          <span aria-hidden="true">⌁</span>
          所有检测与记录均在本机完成
        </p>
      </aside>
    </main>

    <GuidePage v-model:open="showGuide" />

    <SettingsPanel
      v-model:open="showSettings"
      v-model:settings="settings"
      :devices="devices"
      :mic-ready="micReady"
      @device-change="changeDevice"
      @refresh-devices="refreshDevices"
    />
  </div>
</template>
