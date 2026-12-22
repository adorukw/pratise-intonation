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
import { parseMidiBuffer } from '../domain/midi';
import { midiToHz, midiToName, midiToTarget } from '../domain/notes';
import { findNoteIndex, makeScaleScore } from '../domain/score';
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
const MIDI_TRANSPOSE_KEY = 'intonation.midiTranspose.v1';
const MAX_HISTORY = 30;
const MAX_TRANSPOSE = 24;

function clampTranspose(value: number): number {
  return Math.min(
    MAX_TRANSPOSE,
    Math.max(-MAX_TRANSPOSE, Math.round(value)),
  );
}

function loadMidiTranspose(title: string): number {
  try {
    const raw = localStorage.getItem(MIDI_TRANSPOSE_KEY);
    if (!raw) return 0;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return 0;
    const value = (parsed as Record<string, unknown>)[title];
    return typeof value === 'number' ? clampTranspose(value) : 0;
  } catch {
    return 0;
  }
}

function saveMidiTranspose(title: string, value: number): void {
  try {
    const raw = localStorage.getItem(MIDI_TRANSPOSE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    const map =
      parsed && typeof parsed === 'object'
        ? (parsed as Record<string, number>)
        : {};
    map[title] = clampTranspose(value);
    localStorage.setItem(MIDI_TRANSPOSE_KEY, JSON.stringify(map));
  } catch {
    // 隐私模式下忽略
  }
}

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
  const sequenceOffset = ref(0);
  const lastStartOffset = ref(0);
  const isPreviewing = ref(false);
  const midiScore = ref<PracticeScore | null>(null);
  const midiTranspose = ref(0);
  const midiError = ref<string | null>(null);
  const midiLoading = ref(false);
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
  let previewTimer = 0;
  let previewStartedAt = 0;
  let previewStartOffset = 0;
  let previewRequestId = 0;

  const scaleScore = computed(() =>
    makeScaleScore(
      settings.value.scaleRootMidi,
      settings.value.scaleType,
      settings.value.scaleDirection,
      60 / settings.value.scaleBpm,
      settings.value.scalePattern,
    ),
  );
  const transposedMidiScore = computed<PracticeScore | null>(() => {
    const score = midiScore.value;
    if (!score || !midiTranspose.value) return score;

    const shift = midiTranspose.value;
    return {
      ...score,
      notes: score.notes.map((note) => ({
        ...note,
        midi: note.midi + shift,
        name: midiToName(note.midi + shift),
      })),
    };
  });
  const activeScore = computed<PracticeScore | null>(() => {
    if (mode.value === 'scale') return scaleScore.value;
    if (mode.value === 'score') return transposedMidiScore.value;
    return null;
  });
  const activeDuration = computed(() =>
    activeScore.value ? activeScore.value.duration : 0,
  );

  const statusLabel = computed(() => {
    if (mode.value === 'free') {
      if (!micReady.value) return '麦克风未连接';
      if (state.value === 'listening') return '连续检测中';
      if (state.value === 'result') return '检测已停止';
      return '准备就绪';
    }
    if (isPreviewing.value) return '播放示例';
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
    if (!activeScore.value && mode.value !== 'score') return;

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
    sequenceStartedAt.value = 0;
    tracker.reset();

    const score = activeScore.value;
    const offset =
      mode.value === 'score' && score
        ? Math.min(sequenceOffset.value, score.duration)
        : 0;
    listeningElapsed.value = offset;
    listeningProgress.value =
      score && score.duration > 0 ? Math.min(1, offset / score.duration) : 0;
    currentNoteIndex.value = score
      ? findNoteIndex(score.notes, offset)
      : -1;
    const note = score?.notes[currentNoteIndex.value];
    target.value = note
      ? midiToTarget(note.midi, settings.value.a4)
      : null;
  }

  watch(
    [
      () => settings.value.scaleRootMidi,
      () => settings.value.scaleType,
      () => settings.value.scaleDirection,
      () => settings.value.scaleBpm,
      () => settings.value.scalePattern,
    ],
    () => {
      if (mode.value === 'scale') syncSequencePreview();
    },
  );

  function loadMidiBuffer(
    buffer: ArrayBuffer,
    title?: string,
  ): boolean {
    midiLoading.value = true;
    const parsed = parseMidiBuffer(buffer, { title });
    midiLoading.value = false;

    if (!parsed.score) {
      midiError.value = parsed.error ?? 'MIDI 解析失败。';
      return false;
    }

    midiError.value = null;
    midiScore.value = parsed.score;
    midiTranspose.value = loadMidiTranspose(parsed.score.title);
    sequenceOffset.value = 0;
    lastStartOffset.value = 0;

    if (mode.value === 'score') {
      cancelSession();
      syncSequencePreview();
    }

    return true;
  }

  function setMidiTranspose(value: number): void {
    if (!midiScore.value) return;
    const next = clampTranspose(value);
    if (next === midiTranspose.value) return;

    cancelSession();
    midiTranspose.value = next;
    saveMidiTranspose(midiScore.value.title, next);
    if (mode.value === 'score') syncSequencePreview();
  }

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

    if (next === 'breath') {
      engine.value?.dispose();
      engine.value = null;
      micReady.value = false;
      error.value = null;
    }
    if (next === 'single' || next === 'free' || next === 'breath') {
      target.value = null;
    } else {
      syncSequencePreview();
    }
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
        const total = score.duration;
        const startAt = Math.min(sequenceOffset.value, total);
        state.value = 'listening';
        // 把音频时间轴整体向前平移，后续仍用绝对曲谱时间计算目标音。
        sequenceStartedAt.value = frame.t - 0.03 - startAt;
        currentNoteIndex.value = findNoteIndex(score.notes, startAt);
        lastVoicedAt = frame.t;
        voicedStreak = 0;
        listeningElapsed.value = startAt;
        listeningProgress.value =
          total > 0 ? Math.min(1, startAt / total) : 0;
        const note = score.notes[currentNoteIndex.value];
        if (note) {
          target.value = midiToTarget(note.midi, settings.value.a4);
        }
      } else if (frame.t - armedAt > 6) {
        finishSequence('no-voice');
      }
      return;
    }

    if (state.value !== 'listening' || !sequenceStartedAt.value) return;

    if (frame.f0 > 0) lastVoicedAt = frame.t;

    const total = score.duration;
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

  async function ensureAudioOutput(): Promise<boolean> {
    if (!engine.value) {
      engine.value = new AudioEngine();
      engine.value.onFrame = handleFrame;
    }

    try {
      await engine.value.initOutput();
      return true;
    } catch (err) {
      error.value =
        err instanceof Error ? err.message : '音频输出初始化失败，请重试。';
      return false;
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
          if (e !== engine.value) return false;
          if (preferredDevice) {
            settings.value.inputDeviceId = '';
            await e.init(undefined);
          } else {
            throw firstError;
          }
        }

        if (e !== engine.value) return false;
        micReady.value = true;
        e.setDetectionEnabled(false);
        devices.value = await e.listInputDevices();
        return true;
      } catch (err) {
        if (!engine.value) return false;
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

  async function startNote(
    midi: number,
    playReference = true,
  ): Promise<void> {
    const requestToken = sessionToken;
    const ready = await ensureAudio();
    if (!ready || requestToken !== sessionToken) return;

    const e = engine.value;
    if (!e) return;

    await e.resume();
    if (requestToken !== sessionToken) return;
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

    state.value = playReference ? 'playing' : 'armed';

    if (playReference) {
      await e.playReferenceAndWait(
        target.value.hz,
        target.value.midi,
        1.45,
        settings.value.referenceVolume,
        settings.value.referenceMode,
      );

      if (token !== sessionToken || !target.value) return;
      state.value = 'armed';
    }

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
    const requestToken = sessionToken;
    const ready = await ensureAudio();
    if (!ready || requestToken !== sessionToken) return;

    const e = engine.value;
    if (!e) return;

    await e.resume();
    if (requestToken !== sessionToken) return;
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
        // A / “再试一次”直接进入等待发声，不再重播参考音。
        await startNote(target.value.midi, false);
      } else {
        await startRandom();
      }
      return;
    }

    if (mode.value === 'score') {
      await startMidiPractice(lastStartOffset.value);
      return;
    }

    if (activeScore.value) {
      await startSequence(activeScore.value, false);
    }
  }

  async function replayReference(): Promise<void> {
    if (mode.value === 'free') return;

    if (mode.value === 'single') {
      if (target.value) {
        await startNote(target.value.midi, true);
      }
      return;
    }

    if (mode.value === 'score') {
      const offset =
        state.value === 'listening'
          ? listeningElapsed.value
          : sequenceOffset.value;
      await startPreview(offset);
      return;
    }

    if (activeScore.value) {
      await startSequence(activeScore.value, true);
    }
  }

  async function startActiveSequence(): Promise<void> {
    if (!activeScore.value) return;
    if (mode.value === 'score') {
      await startMidiPractice(sequenceOffset.value);
      return;
    }
    await startSequence(activeScore.value);
  }

  function clearPreviewTimer(): void {
    if (previewTimer) {
      window.clearInterval(previewTimer);
      previewTimer = 0;
    }
  }

  function updatePreviewPosition(): void {
    const score = runningScore.value;
    const e = engine.value;
    if (state.value !== 'playing' || !score || !e) return;

    const total = score.duration;
    const elapsed = Math.max(0, e.currentTime - previewStartedAt);
    const position = Math.min(total, previewStartOffset + elapsed);
    listeningElapsed.value = position;
    listeningProgress.value =
      total > 0 ? Math.min(1, position / total) : 1;
    currentNoteIndex.value = findNoteIndex(score.notes, position);
    const note = score.notes[currentNoteIndex.value];
    if (note) target.value = midiToTarget(note.midi, settings.value.a4);

    if (isPreviewing.value && position >= total - 0.02) {
      stopPreview(false);
    } else if (!isPreviewing.value && previewStartOffset + elapsed >= total + 0.22) {
      clearPreviewTimer();
      armSequence(score, previewStartOffset, e);
    }
  }

  function stopPreview(keepPosition = true): void {
    previewRequestId++;
    if (!isPreviewing.value) return;

    const total = runningScore.value?.duration ?? 0;
    const position = Math.min(total, listeningElapsed.value);
    clearPreviewTimer();
    isPreviewing.value = false;
    engine.value?.stopReference();
    engine.value?.setDetectionEnabled(false);
    state.value = 'idle';

    const nextOffset = keepPosition ? position : previewStartOffset;
    sequenceOffset.value = nextOffset;
    lastStartOffset.value = nextOffset;
    listeningElapsed.value = nextOffset;
    listeningProgress.value =
      total > 0 ? Math.min(1, nextOffset / total) : 0;

    const score = runningScore.value;
    if (score) {
      currentNoteIndex.value = findNoteIndex(score.notes, nextOffset);
      const note = score.notes[currentNoteIndex.value];
      if (note) target.value = midiToTarget(note.midi, settings.value.a4);
    }
  }

  async function startPreview(offset = 0): Promise<void> {
    const score = activeScore.value;
    if (!score) return;
    cancelSession();
    const requestId = ++previewRequestId;
    const ready = await ensureAudioOutput();
    if (!ready || requestId !== previewRequestId || activeScore.value !== score) return;

    const e = engine.value;
    if (!e) return;
    error.value = null;
    const total = score.duration;
    const startAt = Math.min(
      Math.max(0, offset),
      Math.max(0, total - 0.02),
    );

    runningScore.value = score;
    sequenceResult.value = null;
    result.value = null;
    frames.length = 0;
    currentFrame.value = null;
    sequenceOffset.value = startAt;
    lastStartOffset.value = startAt;
    listeningElapsed.value = startAt;
    listeningProgress.value = total > 0 ? startAt / total : 0;
    currentNoteIndex.value = findNoteIndex(score.notes, startAt);
    const note = score.notes[currentNoteIndex.value];
    target.value = note
      ? midiToTarget(note.midi, settings.value.a4)
      : null;

    isPreviewing.value = true;
    state.value = 'playing';
    await playScore(score, startAt, e);
  }

  // 试听和跟唱前的示范共用同一播放时钟，让卷轴、目标音与声音同步。
  async function playScore(score: PracticeScore, startAt: number, e: AudioEngine): Promise<void> {
    const requestId = ++previewRequestId;
    let instrument = score.kind === 'midi'
      ? settings.value.midiInstrument
      : settings.value.referenceMode;
    if (instrument === 'piano') {
      const loaded = await e.ensureSoundFont();
      if (requestId !== previewRequestId) return;
      if (!loaded) {
        instrument = 'tone';
        error.value = '钢琴音色加载失败，已临时切换为纯音。';
      }
    }
    previewStartOffset = startAt;
    const tones = score.notes.map((item) => ({
      midi: item.midi,
      hz: midiToHz(item.midi, settings.value.a4),
      start: item.start,
      duration: item.duration,
      velocity: item.velocity,
    }));

    e.playSequence(
      tones,
      settings.value.referenceVolume,
      instrument,
      startAt,
    );
    previewStartedAt = e.sequenceStartTime;
    sequenceStartedAt.value = previewStartedAt - startAt;
    previewTimer = window.setInterval(updatePreviewPosition, 80);
  }

  async function startMidiPractice(
    offset = sequenceOffset.value,
  ): Promise<void> {
    previewRequestId++;
    const score = mode.value === 'score' ? activeScore.value : null;
    if (!score) return;
    await startSequence(score, false, offset);
  }

  function seekMidi(value: number): void {
    const score = mode.value === 'score' ? activeScore.value : null;
    if (!score) return;

    if (isPreviewing.value) stopPreview(false);
    if (
      state.value === 'playing' ||
      state.value === 'armed' ||
      state.value === 'listening'
    ) {
      cancelSession();
    }

    const total = score.duration;
    const offset = Math.min(
      Math.max(0, value),
      Math.max(0, total - 0.02),
    );
    sequenceOffset.value = offset;
    lastStartOffset.value = offset;
    listeningElapsed.value = offset;
    listeningProgress.value = total > 0 ? offset / total : 0;
    currentNoteIndex.value = findNoteIndex(score.notes, offset);
    const note = score.notes[currentNoteIndex.value];
    target.value = note
      ? midiToTarget(note.midi, settings.value.a4)
      : null;
    result.value = null;
    sequenceResult.value = null;
    frames.length = 0;
    currentFrame.value = null;
    state.value = 'idle';
  }

  async function startSequence(
    score: PracticeScore,
    playReference = true,
    startOffset = 0,
  ): Promise<void> {
    if (!score.notes.length) return;

    const requestToken = sessionToken;
    const ready = await ensureAudio();
    if (!ready || requestToken !== sessionToken) return;

    const e = engine.value;
    if (!e) return;

    await e.resume();
    if (requestToken !== sessionToken) return;
    e.setDetectionEnabled(true);
    clearPreviewTimer();
    isPreviewing.value = false;

    mode.value = score.kind === 'scale' ? 'scale' : 'score';
    settings.value.practiceMode = mode.value;

    const total = score.duration;
    const safeOffset = Math.min(
      Math.max(0, startOffset),
      Math.max(0, total - 0.02),
    );
    sequenceOffset.value = safeOffset;
    lastStartOffset.value = safeOffset;

    sessionToken++;
    previewRequestId++;
    e.stopReference();
    tracker.reset();
    runningScore.value = score;
    sequenceResult.value = null;
    result.value = null;
    error.value = null;
    currentFrame.value = null;
    listeningElapsed.value = safeOffset;
    listeningProgress.value = total > 0 ? safeOffset / total : 0;
    frames.length = 0;
    currentNoteIndex.value = findNoteIndex(score.notes, safeOffset);
    sequenceStartedAt.value = 0;
    armedAt = 0;
    lastVoicedAt = 0;
    voicedStreak = 0;

    const currentNote = score.notes[currentNoteIndex.value];
    if (currentNote) {
      target.value = midiToTarget(currentNote.midi, settings.value.a4);
    }
    if (playReference) {
      state.value = 'playing';
      await playScore(score, safeOffset, e);
    } else {
      armSequence(score, safeOffset, e);
    }
  }

  function armSequence(score: PracticeScore, safeOffset: number, e: AudioEngine): void {
    state.value = 'armed';
    listeningElapsed.value = safeOffset;
    listeningProgress.value = safeOffset / score.duration;
    sequenceStartedAt.value = 0;
    armedAt = e.currentTime;
    lastVoicedAt = 0;
    voicedStreak = 0;
    currentNoteIndex.value = findNoteIndex(score.notes, safeOffset);
    const nextNote = score.notes[currentNoteIndex.value];
    if (nextNote) {
      target.value = midiToTarget(nextNote.midi, settings.value.a4);
    }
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

    const startPosition = Math.min(
      score.duration,
      Math.max(0, lastStartOffset.value),
    );
    const endPosition =
      state.value === 'listening'
        ? Math.min(
            score.duration,
            Math.max(startPosition, listeningElapsed.value),
          )
        : startPosition;

    // 只评分本次实际覆盖的片段，避免从 30 秒开始练 2 秒却给全曲打分。
    const practicedOriginal = score.notes.filter(
      (note) =>
        note.start < endPosition - 0.01 &&
        note.start + note.duration > startPosition + 0.01,
    );
    const practicedNotes = practicedOriginal.map((note) => ({
      ...note,
      start: Math.max(0, note.start - startPosition),
    }));

    const start =
      state.value === 'listening'
        ? sequenceStartedAt.value + startPosition
        : 0;
    const sequenceFrames = state.value === 'listening' ? frames : [];
    const evaluation = evaluateSequence(
      sequenceFrames,
      practicedNotes,
      start,
      {
        a4: settings.value.a4,
        toleranceCents: settings.value.toleranceCents,
        octaveAgnostic: settings.value.octaveAgnostic,
      },
    );

    sequenceResult.value = evaluation;
    state.value = 'result';
    listeningElapsed.value = endPosition;
    listeningProgress.value = evaluation.valid ? 1 : 0;

    const lastPracticed = practicedOriginal.at(-1);
    if (lastPracticed) {
      const lastIndex = score.notes.indexOf(lastPracticed);
      if (lastIndex >= 0) currentNoteIndex.value = lastIndex;
      target.value = midiToTarget(lastPracticed.midi, settings.value.a4);
    } else {
      currentNoteIndex.value = score.notes.length - 1;
    }

    if (score.kind === 'midi') {
      // 结果页的进度条回到本次开始位置，方便直接重练。
      sequenceOffset.value = startPosition;
      lastStartOffset.value = startPosition;
    }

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
    previewRequestId++;
    clearPreviewTimer();
    isPreviewing.value = false;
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

    if (mode.value === 'score' && activeScore.value) {
      const offset = Math.min(
        sequenceOffset.value,
        activeScore.value.duration,
      );
      currentNoteIndex.value = findNoteIndex(activeScore.value.notes, offset);
      const note = activeScore.value.notes[currentNoteIndex.value];
      target.value = note
        ? midiToTarget(note.midi, settings.value.a4)
        : null;
    } else if (mode.value !== 'single' && activeScore.value) {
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
    previewRequestId++;
    clearPreviewTimer();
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
    ensureAudio,
    refreshDevices,
    changeDevice,
    loadMidiBuffer,
    setMidiTranspose,
    startNote,
    startRandom,
    startFree,
    startSequence,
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
    cancelSession,
    clearError,
    clearHistory,
  };
}
