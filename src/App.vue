<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import GuidePage from './components/GuidePage.vue';
import HistoryCard from './components/HistoryCard.vue';
import PianoKeyboard from './components/PianoKeyboard.vue';
import PitchTrack from './components/PitchTrack.vue';
import ResultCard from './components/ResultCard.vue';
import ScoreEditor from './components/ScoreEditor.vue';
import ScoreTrack from './components/ScoreTrack.vue';
import SequenceResultCard from './components/SequenceResultCard.vue';
import SettingsPanel from './components/SettingsPanel.vue';
import TunerGauge from './components/TunerGauge.vue';
import { usePracticeSession } from './composables/usePracticeSession';
import { formatHz } from './domain/notes';
import {
  DIRECTION_LABELS,
  SCALE_DIRECTION_OPTIONS,
  SCALE_LABELS,
  SCALE_ROOT_OPTIONS,
  SCALE_TYPE_OPTIONS,
} from './domain/score';
import { loadSettings, saveSettings } from './domain/settings';
import { solfegeForMidi } from './domain/solfege';
import type { PracticeMode } from './domain/types';

const settings = ref(loadSettings());
const showSettings = ref(false);
const showScoreEditor = ref(false);
const showGuide = ref(false);

const {
  state,
  mode,
  target,
  currentFrame,
  result,
  sequenceResult,
  activeScore,
  activeDuration,
  customScoreError,
  currentNoteIndex,
  sequenceStartedAt,
  error,
  micReady,
  isInitializing,
  devices,
  history,
  sessionCount,
  frames,
  listeningElapsed,
  listeningProgress,
  statusLabel,
  averageScore,
  startNote,
  startRandom,
  startActiveSequence,
  retry,
  finishAttempt,
  finishSequence,
  setMode,
  applyCustomScore,
  cancelSession,
  changeDevice,
  refreshDevices,
  clearError,
  clearHistory,
} = usePracticeSession(settings);

const modeOptions: { value: PracticeMode; label: string }[] = [
  { value: 'single', label: '单音' },
  { value: 'scale', label: '音阶' },
  { value: 'score', label: '曲谱' },
];

const isSequence = computed(() => mode.value !== 'single');
const isSequenceRunning = computed(
  () =>
    state.value === 'playing' ||
    state.value === 'armed' ||
    state.value === 'listening',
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

const targetEyebrow = computed(() => {
  if (mode.value === 'scale') return '音阶练习';
  if (mode.value === 'score') return '曲谱练习';
  return '目标音';
});

const sequenceSubtitle = computed(() => {
  if (!isSequence.value) return '';
  if (mode.value === 'score' && customScoreError.value) {
    return customScoreError.value;
  }

  const score = activeScore.value;
  if (!score) return '还没有可练习的音符';

  const count = score.notes.length;
  if (
    state.value === 'listening' ||
    state.value === 'result'
  ) {
    return `${score.title} · 第 ${Math.max(1, currentNoteIndex.value + 1)}/${count} 音`;
  }
  return `${score.title} · ${count} 个音`;
});

const targetSubtitle = computed(() =>
  isSequence.value ? sequenceSubtitle.value : targetHint.value,
);

const primaryLabel = computed(() => {
  if (isInitializing.value) return '正在连接麦克风…';

  if (isSequence.value) {
    switch (state.value) {
      case 'playing':
        return '停止';
      case 'armed':
        return '取消等待';
      case 'listening':
        return '结束并评分';
      case 'result':
        return '再练一次';
      default:
        if (!activeScore.value) return '曲谱无效';
        return mode.value === 'scale' ? '开始唱音阶' : '开始唱曲谱';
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
        return mode.value === 'scale'
          ? '选好音阶后点击开始，先听参考再跟唱。'
          : '编辑好曲谱后点击开始，先听参考再跟唱。';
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

function openScoreEditor(): void {
  if (isSequenceRunning.value) return;
  showScoreEditor.value = true;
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

function handleApplyScore(text: string): void {
  const error = applyCustomScore(text);
  if (!error) showScoreEditor.value = false;
}

function handleClearHistory(): void {
  if (window.confirm('清空本机的练习记录？')) {
    clearHistory();
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (showGuide.value) {
    if (event.code === 'Escape') showGuide.value = false;
    return;
  }

  if (event.code === 'Escape') {
    if (showScoreEditor.value) {
      showScoreEditor.value = false;
    } else if (showSettings.value) {
      showSettings.value = false;
    } else if (showStopButton.value) {
      cancelSession();
    }
    return;
  }

  if (showScoreEditor.value || showSettings.value || event.repeat) return;

  const element = event.target as HTMLElement | null;
  const tag = element?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  // 高频操作：R 重听参考、A 再试一次、N / → 下一题（单音模式）
  if (event.code === 'KeyR') {
    event.preventDefault();
    if (mode.value === 'single' ? target.value : activeScore.value) {
      void retry();
    }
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
    state.value === 'armed' || state.value === 'listening';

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

watch(state, () => {
  void syncWakeLock();
});

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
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
        <span class="status-pill" :class="statusTone">
          <i class="status-dot"></i>
          {{ statusLabel }}
        </span>
        <span class="headphone-pill">🎧 戴耳机</span>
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

    <main class="layout">
      <section class="practice-panel panel">
        <div class="panel-head">
          <div class="target-block">
            <span class="eyebrow">{{ targetEyebrow }}</span>
            <div class="target-line">
              <h1 :class="{ placeholder: !target }">
                {{ target?.name ?? '♪' }}
              </h1>
              <span
                v-if="settings.showSolfege && targetSolfege"
                class="target-solfege"
              >
                {{ targetSolfege }}
              </span>
              <span class="target-hz">
                {{
                  target
                    ? formatHz(target.hz)
                    : isSequence
                      ? '准备曲谱'
                      : '选一个音开始'
                }}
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
                @click="retry"
              >
                重听参考
                <kbd>R</kbd>
              </button>
            </template>

            <template v-else>
              <button
                v-if="mode === 'score'"
                type="button"
                class="btn btn-ghost"
                :disabled="isSequenceRunning"
                @click="openScoreEditor"
              >
                编辑曲谱
              </button>
              <button
                v-if="activeScore"
                type="button"
                class="btn btn-ghost"
                :disabled="isInitializing"
                @click="retry"
              >
                重听参考
                <kbd>R</kbd>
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

        <div class="stage">
          <div class="stage-gauge">
            <TunerGauge
              :frame="currentFrame"
              :target="target"
              :tolerance="settings.toleranceCents"
              :octave-agnostic="settings.octaveAgnostic"
              :show-solfege="settings.showSolfege"
              :state="state"
            />
          </div>

          <div class="stage-track">
            <div class="track-head">
              <span class="section-label">
                {{ isSequence ? '曲谱轨迹' : '音高轨迹' }}
              </span>
              <span class="track-legend">
                <i></i>
                {{
                  isSequence
                    ? '蓝色准确 · 粉色偏差'
                    : `蓝色区域为 ±${settings.toleranceCents}¢ 目标带`
                }}
              </span>
            </div>

            <PitchTrack
              v-if="mode === 'single'"
              :frames="frames"
              :target-hz="targetHz"
              :tolerance="settings.toleranceCents"
              :octave-agnostic="settings.octaveAgnostic"
              :state="state"
            />
            <ScoreTrack
              v-else
              :notes="activeScore?.notes ?? []"
              :frames="frames"
              :start-time="sequenceStartedAt"
              :elapsed="listeningElapsed"
              :current-index="currentNoteIndex"
              :tolerance="settings.toleranceCents"
              :state="state"
            />

            <div class="timer-slot">
              <div
                v-if="state === 'armed' || state === 'listening'"
                class="listen-timer"
                :class="{ waiting: state === 'armed' }"
              >
                <span class="listen-label">
                  {{ state === 'listening' ? '检测中' : '等待发声' }}
                </span>
                <div class="listen-track" aria-hidden="true">
                  <i :style="{ width: `${timerPercent}%` }"></i>
                </div>
                <span class="listen-time">
                  {{
                    state === 'listening'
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

        <div v-else class="sequence-toolbar">
          <template v-if="mode === 'scale'">
            <label class="seq-field">
              <span>根音</span>
              <select
                v-model.number="settings.scaleRootMidi"
                :disabled="isSequenceRunning"
              >
                <option
                  v-for="option in SCALE_ROOT_OPTIONS"
                  :key="option.midi"
                  :value="option.midi"
                >
                  {{ option.name }}
                </option>
              </select>
            </label>

            <label class="seq-field">
              <span>音阶</span>
              <select
                v-model="settings.scaleType"
                :disabled="isSequenceRunning"
              >
                <option
                  v-for="type in SCALE_TYPE_OPTIONS"
                  :key="type"
                  :value="type"
                >
                  {{ SCALE_LABELS[type] }}
                </option>
              </select>
            </label>

            <label class="seq-field">
              <span>方向</span>
              <select
                v-model="settings.scaleDirection"
                :disabled="isSequenceRunning"
              >
                <option
                  v-for="direction in SCALE_DIRECTION_OPTIONS"
                  :key="direction"
                  :value="direction"
                >
                  {{ DIRECTION_LABELS[direction] }}
                </option>
              </select>
            </label>

            <span class="seq-summary">
              {{ activeScore?.title ?? '音阶' }}
              <b>
                {{ activeScore?.notes.length ?? 0 }} 音 ·
                {{ activeDuration.toFixed(1) }}s
              </b>
            </span>
          </template>

          <template v-else>
            <span class="seq-summary">
              {{ activeScore?.title ?? '曲谱格式待修正' }}
              <b v-if="activeScore">
                {{ activeScore.notes.length }} 音 ·
                {{ activeDuration.toFixed(1) }}s
              </b>
            </span>

            <span class="seq-notes" v-if="activeScore">
              {{ activeScore.notes.slice(0, 10).map((note) => note.name).join(' ') }}
              <em v-if="activeScore.notes.length > 10">…</em>
            </span>

            <span v-if="customScoreError" class="seq-error">
              {{ customScoreError }}
            </span>
          </template>
        </div>

        <div class="control-bar">
          <button
            v-if="micReady || isSequence"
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

          <span v-if="mode === 'single'" class="shortcut-hint">
            <kbd>Space</kbd> 开始 / 停止
            <span>·</span>
            <kbd>R</kbd> 重听
            <span>·</span>
            <kbd>A</kbd> 再试
            <span>·</span>
            <kbd>N</kbd> 下一题
          </span>
          <span v-else class="shortcut-hint">
            <kbd>Space</kbd> 开始 / 停止
            <span>·</span>
            <kbd>R</kbd> 重听
            <span>·</span>
            <kbd>A</kbd> 重练
          </span>
        </div>
      </section>

      <aside class="sidebar">
        <div v-if="!micReady" class="welcome-card panel">
          <span class="welcome-icon" aria-hidden="true">🎧</span>
          <span class="eyebrow">开始之前</span>
          <h2>先戴耳机，再开始</h2>
          <p>
            这个工具会播放参考音，同时用麦克风听你唱。外放会让两者混在一起，所以请使用耳机。
          </p>
          <ol class="welcome-steps">
            <li><b>1</b><span>戴上耳机</span></li>
            <li><b>2</b><span>允许麦克风</span></li>
            <li><b>3</b><span>跟着参考音唱长音</span></li>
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
                : mode === 'scale'
                  ? '开始唱音阶'
                  : mode === 'score'
                    ? '开始唱曲谱'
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
          @edit="openScoreEditor"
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

          <div v-if="mode === 'single'" class="live-tips">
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

    <ScoreEditor
      v-model:open="showScoreEditor"
      :initial-text="settings.customScoreText"
      @apply="handleApplyScore"
    />
  </div>
</template>
