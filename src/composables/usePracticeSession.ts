import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
  type Ref,
} from 'vue';
import { AudioEngine } from '../audio/AudioEngine';
import { PitchTracker } from '../audio/PitchTracker';
import { summarizeFreePractice } from '../domain/free';
import { midiToHz, midiToTarget } from '../domain/notes';
import {
  findNoteIndex,
  makeScaleScore,
  parseScoreText,
  totalDuration,
} from '../domain/score';
import { evaluateAttempt, evaluateSequence } from '../domain/scoring';
import { solfegeForMidi } from '../domain/solfege';
import type {
  FreePracticeStats,
  HistoryEntry,
  PitchFrame,
  PracticeMode,
  PracticeScore,
  PracticeState,
  RawPitchFrame,
  ScoreResult,
  SequenceScoreResult,
  Settings,
  TargetNote,
} from '../domain/types';

const HISTORY_KEY = 'intonation.history.v1';
const MAX_HISTORY = 30;

function createId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is HistoryEntry =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof (entry as HistoryEntry).targetName === 'string' &&
          typeof (entry as HistoryEntry).score === 'number' &&
          typeof (entry as HistoryEntry).createdAt === 'number',
      )
      .slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

function saveHistory(history: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // 隐私模式或空间不足时忽略
  }
}

export function usePracticeSession(settings: Ref<Settings>) {
  const engine = shallowRef<AudioEngine | null>(null);
  const state = ref<PracticeState>('idle');
  const target = ref<TargetNote | null>(null);
  const currentFrame = ref<PitchFrame | null>(null);
  const result = ref<ScoreResult | null>(null);
  const error = ref<string | null>(null);
  const micReady = ref(false);
  const isInitializing = ref(false);
  const devices = ref<MediaDeviceInfo[]>([]);
  const history = ref<HistoryEntry[]>(loadHistory());
  const sessionCount = ref(0);
  const listeningElapsed = ref(0);
  const listeningProgress = ref(0);
  const mode = ref<PracticeMode>(settings.value.practiceMode);
  const sequenceResult = ref<SequenceScoreResult | null>(null);
  const currentNoteIndex = ref(-1);
  const runningScore = ref<PracticeScore | null>(null);
  const sequenceStartedAt = ref(0);
  const freeElapsed = ref(0);
  const freeStats = ref<FreePracticeStats | null>(null);

  /**
   * 给 Canvas 用的普通数组，故意不做响应式：
   * 每秒 50 帧的数据如果走 Vue 响应式，会带来不必要的开销。
   */
  const frames: PitchFrame[] = [];

  const tracker = new PitchTracker(settings.value.a4);
  let sessionToken = 0;
  let initPromise: Promise<boolean> | null = null;
  let onsetAt = 0;
  let armedAt = 0;
  let lastVoicedAt = 0;
  let voicedStreak = 0;
  let lastUiAt = 0;
  let freeStartedAt = 0;
  let lastFreeStatsAt = 0;

  const scaleScore = computed(() =>
    makeScaleScore(
      settings.value.scaleRootMidi,
      settings.value.scaleType,
      settings.value.scaleDirection,
    ),
  );
  const parsedCustomScore = computed(() =>
    parseScoreText(settings.value.customScoreText),
  );
  const activeScore = computed<PracticeScore | null>(() => {
    if (mode.value === 'scale') return scaleScore.value;
    if (mode.value === 'score') return parsedCustomScore.value.score;
    return null;
  });
  const activeDuration = computed(() =>
    activeScore.value ? totalDuration(activeScore.value.notes) : 0,
  );
  const customScoreError = computed(
    () => parsedCustomScore.value.error,
  );

  const statusLabel = computed(() => {
    if (mode.value === 'free') {
      if (!micReady.value) return '麦克风未连接';
      if (state.value === 'listening') return '连续检测中';
      if (state.value === 'result') return '检测已停止';
      return '准备就绪';
    }
    if (!micReady.value) return '麦克风未连接';
    switch (state.value) {
      case 'playing':
        return '播放参考音';
      case 'armed':
        return '等待你唱';
      case 'listening':
        return '正在识别';
      case 'result':
        return '本次结果';
      default:
        return '准备就绪';
    }
  });

  const averageScore = computed(() => {
    if (!history.value.length) return 0;
    return Math.round(
      history.value.reduce((sum, entry) => sum + entry.score, 0) /
        history.value.length,
    );
  });

  watch(
    () => settings.value.a4,
    (a4) => {
      if (state.value !== 'idle') cancelSession();
      tracker.setA4(a4);
      if (target.value) {
        target.value = midiToTarget(target.value.midi, a4);
      }
    },
  );

  function syncSequencePreview(): void {
    if (mode.value === 'single' || mode.value === 'free') return;

    if (
      state.value !== 'idle' ||
      result.value ||
      sequenceResult.value
    ) {
      cancelSession();
    }

    currentNoteIndex.value = -1;
    runningScore.value = null;
    frames.length = 0;
    currentFrame.value = null;
    listeningElapsed.value = 0;
    listeningProgress.value = 0;
    sequenceStartedAt.value = 0;
    tracker.reset();

    const score = activeScore.value;
    target.value = score?.notes[0]
      ? midiToTarget(score.notes[0].midi, settings.value.a4)
      : null;
  }

  watch(
    [
      () => settings.value.scaleRootMidi,
      () => settings.value.scaleType,
      () => settings.value.scaleDirection,
    ],
    () => {
      if (mode.value === 'scale') syncSequencePreview();
    },
  );

  watch(
    () => settings.value.customScoreText,
    () => {
      if (mode.value === 'score') syncSequencePreview();
    },
  );

  function setMode(next: PracticeMode): void {
    if (next === mode.value) return;

    cancelSession();
    mode.value = next;
    settings.value.practiceMode = next;
    result.value = null;
    sequenceResult.value = null;
    runningScore.value = null;
    currentNoteIndex.value = -1;
    sequenceStartedAt.value = 0;
    currentFrame.value = null;
    freeElapsed.value = 0;
    freeStats.value = null;
    freeStartedAt = 0;
    lastFreeStatsAt = 0;

    if (next === 'single' || next === 'free') {
      target.value = null;
    } else {
      syncSequencePreview();
    }
  }

  function applyCustomScore(text: string): string | null {
    const parsed = parseScoreText(text);
    if (!parsed.score) return parsed.error ?? '曲谱格式不正确。';
    settings.value.customScoreText = text;
    return null;
  }

  function handleFrame(raw: RawPitchFrame): void {
    const frame = tracker.update(raw);
    const active =
      state.value === 'armed' || state.value === 'listening';

    const now = performance.now();
    if (active && now - lastUiAt >= 50) {
      currentFrame.value = frame;

      if (mode.value === 'single' && state.value === 'listening') {
        const targetSeconds = settings.value.evaluationSeconds;
        const elapsed = Math.max(0, frame.t - onsetAt);
        listeningElapsed.value = Math.min(elapsed, targetSeconds);
        listeningProgress.value =
          targetSeconds > 0 ? listeningElapsed.value / targetSeconds : 1;
      }

      lastUiAt = now;
    }

    if (active) {
      frames.push(frame);
      // 普通练习最长几十秒；自由练习可能持续更久，多留一些统计样本。
      const frameLimit = mode.value === 'free' ? 12000 : 4000;
      if (frames.length > frameLimit) frames.shift();
    }

    if (mode.value === 'free') {
      if (state.value === 'listening' && now - lastFreeStatsAt >= 120) {
        freeElapsed.value = Math.max(0, frame.wallT - freeStartedAt);
        freeStats.value = summarizeFreePractice(
          frames,
          settings.value.toleranceCents,
        );
        lastFreeStatsAt = now;
      }
      return;
    }

    if (mode.value !== 'single') {
      handleSequenceFrame(frame);
      return;
    }

    if (state.value === 'armed') {
      if (frame.f0 > 0) {
        voicedStreak++;
      } else {
        voicedStreak = 0;
      }

      if (voicedStreak >= 3) {
        state.value = 'listening';
        onsetAt = frame.t;
        lastVoicedAt = frame.t;
        voicedStreak = 0;
        listeningElapsed.value = 0;
        listeningProgress.value = 0;
      } else if (frame.t - armedAt > 4.5) {
        finishAttempt('no-voice');
        return;
      }
    }

    if (state.value === 'listening') {
      if (frame.f0 > 0) lastVoicedAt = frame.t;

      const elapsed = frame.t - onsetAt;
      const silentFor = frame.t - lastVoicedAt;
      const targetSeconds = settings.value.evaluationSeconds;

      if (elapsed >= targetSeconds) {
        finishAttempt('duration');
      } else if (silentFor > 0.6 && lastVoicedAt - onsetAt > 0.25) {
        finishAttempt('silence');
      }
    }
  }

  function handleSequenceFrame(frame: PitchFrame): void {
    const score = runningScore.value;
    if (!score || !score.notes.length) return;

    if (state.value === 'armed') {
      if (frame.f0 > 0) {
        voicedStreak++;
      } else {
        voicedStreak = 0;
      }

      if (voicedStreak >= 3) {
        state.value = 'listening';
        sequenceStartedAt.value = frame.t - 0.03;
        currentNoteIndex.value = 0;
        lastVoicedAt = frame.t;
        voicedStreak = 0;
        listeningElapsed.value = 0;
        listeningProgress.value = 0;
        target.value = midiToTarget(
          score.notes[0].midi,
          settings.value.a4,
        );
      } else if (frame.t - armedAt > 6) {
        finishSequence('no-voice');
      }
      return;
    }

    if (state.value !== 'listening' || !sequenceStartedAt.value) return;

    if (frame.f0 > 0) lastVoicedAt = frame.t;

    const total = totalDuration(score.notes);
    const elapsed = Math.max(0, frame.t - sequenceStartedAt.value);
    const index = findNoteIndex(score.notes, elapsed);
    if (index !== currentNoteIndex.value) {
      currentNoteIndex.value = index;
      const note = score.notes[index];
      if (note) {
        target.value = midiToTarget(note.midi, settings.value.a4);
      }
    }

    listeningElapsed.value = Math.min(elapsed, total);
    listeningProgress.value =
      total > 0 ? Math.min(1, elapsed / total) : 1;

    if (elapsed >= total + 0.35) {
      finishSequence('duration');
    }
  }

  async function ensureAudio(): Promise<boolean> {
    if (engine.value?.isReady && micReady.value) {
      await engine.value.resume();
      return true;
    }

    if (initPromise) return initPromise;

    initPromise = (async () => {
      isInitializing.value = true;
      error.value = null;

      try {
        if (!engine.value) {
          engine.value = new AudioEngine();
          engine.value.onFrame = handleFrame;
        }

        const e = engine.value;
        const preferredDevice = settings.value.inputDeviceId || undefined;

        try {
          await e.init(preferredDevice);
        } catch (firstError) {
          // 之前保存的设备可能已经不可用，自动回退到默认设备
          if (preferredDevice) {
            settings.value.inputDeviceId = '';
            await e.init(undefined);
          } else {
            throw firstError;
          }
        }

        micReady.value = true;
        e.setDetectionEnabled(false);
        devices.value = await e.listInputDevices();
        return true;
      } catch (err) {
        micReady.value = false;
        error.value =
          err instanceof Error ? err.message : '音频初始化失败，请重试。';
        return false;
      } finally {
        isInitializing.value = false;
        initPromise = null;
      }
    })();

    return initPromise;
  }

  async function refreshDevices(): Promise<void> {
    if (!engine.value?.isReady) return;
    try {
      devices.value = await engine.value.listInputDevices();
    } catch {
      // 忽略枚举失败
    }
  }

  async function changeDevice(deviceId: string): Promise<void> {
    settings.value.inputDeviceId = deviceId;
    if (!engine.value?.isReady) return;

    cancelSession();
    micReady.value = false;
    error.value = null;

    try {
      await engine.value.changeDevice(deviceId || undefined);
      micReady.value = true;
      devices.value = await engine.value.listInputDevices();
    } catch (err) {
      micReady.value = false;
      error.value =
        err instanceof Error ? err.message : '切换麦克风失败，请重试。';
    }
  }

  async function startNote(midi: number): Promise<void> {
    const ready = await ensureAudio();
    if (!ready) return;

    const e = engine.value;
    if (!e) return;

    await e.resume();
    e.setDetectionEnabled(true);
    mode.value = 'single';
    settings.value.practiceMode = 'single';
    runningScore.value = null;
    sequenceResult.value = null;
    currentNoteIndex.value = -1;
    sequenceStartedAt.value = 0;

    const token = ++sessionToken;
    e.stopReference();
    tracker.reset();

    target.value = midiToTarget(midi, settings.value.a4);
    result.value = null;
    error.value = null;
    currentFrame.value = null;
    listeningElapsed.value = 0;
    listeningProgress.value = 0;
    frames.length = 0;
    onsetAt = 0;
    armedAt = 0;
    lastVoicedAt = 0;
    voicedStreak = 0;

    state.value = 'playing';

    await e.playReferenceAndWait(
      target.value.hz,
      target.value.midi,
      1.45,
      settings.value.referenceVolume,
      settings.value.referenceMode,
    );

    if (token !== sessionToken || !target.value) return;

    state.value = 'armed';
    armedAt = e.currentTime;
    lastVoicedAt = 0;
    voicedStreak = 0;
    tracker.reset();
  }

  function randomMidi(): number {
    const low = Math.min(settings.value.lowMidi, settings.value.highMidi);
    const high = Math.max(settings.value.lowMidi, settings.value.highMidi);
    const span = high - low + 1;
    let midi = low + Math.floor(Math.random() * span);

    if (span > 1 && midi === target.value?.midi) {
      midi = low + ((midi - low + 1) % span);
    }
    return midi;
  }

  async function startRandom(): Promise<void> {
    await startNote(randomMidi());
  }

  async function startFree(): Promise<void> {
    const ready = await ensureAudio();
    if (!ready) return;

    const e = engine.value;
    if (!e) return;

    await e.resume();
    sessionToken++;
    e.stopReference();
    tracker.reset();

    mode.value = 'free';
    settings.value.practiceMode = 'free';
    target.value = null;
    result.value = null;
    sequenceResult.value = null;
    runningScore.value = null;
    currentNoteIndex.value = -1;
    sequenceStartedAt.value = 0;
    error.value = null;
    currentFrame.value = null;
    listeningElapsed.value = 0;
    listeningProgress.value = 0;
    frames.length = 0;
    freeElapsed.value = 0;
    freeStats.value = null;
    freeStartedAt = performance.now() / 1000;
    lastFreeStatsAt = 0;
    onsetAt = 0;
    armedAt = 0;
    lastVoicedAt = 0;
    voicedStreak = 0;

    state.value = 'listening';
    e.setDetectionEnabled(true);
  }

  function finishFree(): void {
    if (mode.value !== 'free' || state.value !== 'listening') return;

    sessionToken++;
    engine.value?.stopReference();
    engine.value?.setDetectionEnabled(false);

    freeStats.value = summarizeFreePractice(
      frames,
      settings.value.toleranceCents,
    );
    const lastVoiced = [...frames].reverse().find((frame) => frame.f0 > 0);
    if (lastVoiced) currentFrame.value = lastVoiced;
    if (frames.length) {
      freeElapsed.value = Math.max(
        freeElapsed.value,
        frames[frames.length - 1].wallT - freeStartedAt,
      );
    }

    state.value = 'result';
    tracker.reset();
  }

  async function retry(): Promise<void> {
    if (mode.value === 'free') {
      if (state.value === 'listening') {
        finishFree();
      } else {
        await startFree();
      }
      return;
    }

    if (mode.value === 'single') {
      if (target.value) {
        await startNote(target.value.midi);
      } else {
        await startRandom();
      }
      return;
    }

    if (activeScore.value) {
      await startSequence(activeScore.value);
    }
  }

  async function startActiveSequence(): Promise<void> {
    if (activeScore.value) {
      await startSequence(activeScore.value);
    }
  }

  async function startSequence(score: PracticeScore): Promise<void> {
    if (!score.notes.length) return;

    const ready = await ensureAudio();
    if (!ready) return;

    const e = engine.value;
    if (!e) return;

    await e.resume();
    e.setDetectionEnabled(true);

    mode.value = score.kind === 'scale' ? 'scale' : 'score';
    settings.value.practiceMode = mode.value;

    const token = ++sessionToken;
    e.stopReference();
    tracker.reset();
    runningScore.value = score;
    sequenceResult.value = null;
    result.value = null;
    error.value = null;
    currentFrame.value = null;
    listeningElapsed.value = 0;
    listeningProgress.value = 0;
    frames.length = 0;
    currentNoteIndex.value = 0;
    sequenceStartedAt.value = 0;
    armedAt = 0;
    lastVoicedAt = 0;
    voicedStreak = 0;

    const firstNote = score.notes[0];
    target.value = midiToTarget(firstNote.midi, settings.value.a4);
    state.value = 'playing';

    const tones = score.notes.map((note) => ({
      midi: note.midi,
      hz: midiToHz(note.midi, settings.value.a4),
      duration: note.duration,
    }));

    await e.playSequenceAndWait(
      tones,
      settings.value.referenceVolume,
      settings.value.referenceMode,
    );

    if (token !== sessionToken) return;

    state.value = 'armed';
    armedAt = e.currentTime;
    lastVoicedAt = 0;
    voicedStreak = 0;
    currentNoteIndex.value = 0;
    target.value = midiToTarget(firstNote.midi, settings.value.a4);
    tracker.reset();
  }

  function finishSequence(reason = 'manual'): void {
    if (state.value !== 'listening' && state.value !== 'armed') return;

    const score = runningScore.value;
    if (!score) {
      state.value = 'idle';
      return;
    }

    sessionToken++;
    engine.value?.stopReference();
    engine.value?.setDetectionEnabled(false);

    const start =
      state.value === 'listening' ? sequenceStartedAt.value : 0;
    const sequenceFrames = state.value === 'listening' ? frames : [];
    const total = totalDuration(score.notes);
    const evaluation = evaluateSequence(
      sequenceFrames,
      score.notes,
      start,
      {
        a4: settings.value.a4,
        toleranceCents: settings.value.toleranceCents,
        octaveAgnostic: settings.value.octaveAgnostic,
      },
    );

    sequenceResult.value = evaluation;
    state.value = 'result';
    listeningElapsed.value = total;
    listeningProgress.value = evaluation.valid ? 1 : 0;
    currentNoteIndex.value = score.notes.length - 1;

    const lastVoiced = [...frames]
      .reverse()
      .find((frame) => frame.f0 > 0);
    if (lastVoiced) currentFrame.value = lastVoiced;

    if (evaluation.valid) {
      sessionCount.value++;
      const entry: HistoryEntry = {
        id: createId(),
        targetName: score.shortTitle,
        targetMidi: score.notes[0].midi,
        targetSolfege: '',
        mode: 'sequence',
        score: evaluation.score,
        grade: evaluation.grade,
        meanAbs: evaluation.meanAbs,
        octaveCorrect: true,
        createdAt: Date.now(),
      };
      history.value = [entry, ...history.value].slice(0, MAX_HISTORY);
      saveHistory(history.value);
    }

    tracker.reset();

    if (reason === 'no-voice') {
      currentFrame.value = null;
    }
  }

  function finishAttempt(reason = 'manual'): void {
    if (mode.value === 'free') {
      finishFree();
      return;
    }

    if (mode.value !== 'single') {
      finishSequence(reason);
      return;
    }

    if (state.value !== 'listening' && state.value !== 'armed') return;

    const note = target.value;
    if (!note) {
      state.value = 'idle';
      return;
    }

    sessionToken++;
    engine.value?.stopReference();
    engine.value?.setDetectionEnabled(false);

    // 只取最后 1.5 秒左右的稳定段计分：
    // 给用户留出找音、调整的时间，不让起音阶段的滑音拖累结果。
    const endT = frames.length ? frames[frames.length - 1].t : onsetAt;
    const scoreEnd = lastVoicedAt > 0 ? lastVoicedAt : endT;
    const scoreStart = Math.max(onsetAt + 0.1, scoreEnd - 1.5);
    const scoringFrames = frames.filter(
      (frame) => frame.t >= scoreStart && frame.t <= scoreEnd + 0.05,
    );
    const score = evaluateAttempt(scoringFrames, note.hz, {
      toleranceCents: settings.value.toleranceCents,
      octaveAgnostic: settings.value.octaveAgnostic,
      targetMidi: note.midi,
    });

    result.value = score;
    state.value = 'result';

    const lastVoiced = [...frames].reverse().find((frame) => frame.f0 > 0);
    if (lastVoiced) currentFrame.value = lastVoiced;

    if (score.valid) {
      sessionCount.value++;
      const entry: HistoryEntry = {
        id: createId(),
        targetName: note.name,
        targetMidi: note.midi,
        targetSolfege: solfegeForMidi(note.midi),
        mode: 'single',
        score: score.score,
        grade: score.grade,
        meanAbs: score.meanAbs,
        octaveCorrect: score.octaveCorrect,
        createdAt: Date.now(),
      };
      history.value = [entry, ...history.value].slice(0, MAX_HISTORY);
      saveHistory(history.value);
    }

    tracker.reset();

    if (reason === 'no-voice') {
      currentFrame.value = null;
    }
  }

  function cancelSession(): void {
    sessionToken++;
    engine.value?.stopReference();
    engine.value?.setDetectionEnabled(false);
    state.value = 'idle';
    result.value = null;
    sequenceResult.value = null;
    runningScore.value = null;
    currentFrame.value = null;
    currentNoteIndex.value = -1;
    sequenceStartedAt.value = 0;
    listeningElapsed.value = 0;
    listeningProgress.value = 0;
    frames.length = 0;
    freeElapsed.value = 0;
    freeStats.value = null;
    freeStartedAt = 0;
    lastFreeStatsAt = 0;
    onsetAt = 0;
    armedAt = 0;
    lastVoicedAt = 0;
    voicedStreak = 0;
    tracker.reset();

    if (mode.value !== 'single' && activeScore.value) {
      const firstNote = activeScore.value.notes[0];
      target.value = firstNote
        ? midiToTarget(firstNote.midi, settings.value.a4)
        : null;
    }
  }

  function clearError(): void {
    error.value = null;
  }

  function clearHistory(): void {
    history.value = [];
    saveHistory(history.value);
  }

  if (mode.value === 'scale' || mode.value === 'score') {
    syncSequencePreview();
  }

  onBeforeUnmount(() => {
    sessionToken++;
    engine.value?.dispose();
    engine.value = null;
  });

  return {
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
    freeElapsed,
    freeStats,
    statusLabel,
    averageScore,
    ensureAudio,
    refreshDevices,
    changeDevice,
    startNote,
    startRandom,
    startFree,
    startSequence,
    startActiveSequence,
    retry,
    finishAttempt,
    finishFree,
    finishSequence,
    setMode,
    applyCustomScore,
    cancelSession,
    clearError,
    clearHistory,
  };
}
