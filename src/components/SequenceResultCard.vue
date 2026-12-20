<script setup lang="ts">
import { computed } from 'vue';
import { GRADE_LABELS } from '../domain/scoring';
import { solfegeForMidi } from '../domain/solfege';
import type {
  PracticeMode,
  SequenceNoteResult,
  SequenceScoreResult,
} from '../domain/types';

const props = defineProps<{
  result: SequenceScoreResult;
  title: string;
  mode: Extract<PracticeMode, 'scale' | 'score'>;
  showSolfege: boolean;
}>();

const emit = defineEmits<{
  (event: 'retry'): void;
}>();

const gradeLabel = computed(() => {
  if (!props.result.valid) return '没听到完整人声';
  return GRADE_LABELS[props.result.grade];
});

const score = computed(() => (props.result.valid ? props.result.score : 0));
const scoreStyle = computed(() => ({ '--score': `${score.value}%` }));

const feedback = computed(() => {
  const result = props.result;
  if (!result.valid) {
    return '没有检测到稳定的演唱。靠近麦克风一点，从第一个音开始跟着蓝色目标唱。';
  }

  const missed = result.totalNotes - result.validNotes;
  if (missed > 0) {
    return `有 ${missed} 个音没有唱到。先听一遍参考，再跟着轨迹完整唱一次。`;
  }

  if (props.mode === 'scale') {
    const notes = result.noteResults;
    const hardest = notes.reduce((worst, item) =>
      item.result.valid && worst.result.valid && item.result.meanAbs > worst.result.meanAbs
        ? item : worst,
    );
    const detail = hardest.result;
    if (detail.valid && detail.meanAbs > detail.toleranceCents) {
      const position = notes.indexOf(hardest) + 1;
      const direction = Math.abs(detail.medianError) <= detail.toleranceCents
        ? '音高有波动'
        : detail.medianError > 0 ? '偏高' : '偏低';
      const advice = position === 1
        ? '先听清起音，用「嗯」轻轻哼准，再接后面的音。'
        : `下次重点听 ${notes[position - 2].note.name} 到 ${hardest.note.name}，用「呜」慢慢连起来。`;
      return `第 ${position} 个音 ${hardest.note.name} ${direction}。${advice}`;
    }
  }

  if (result.score >= 90) {
    return '整段音高都很稳定，继续挑战更难的音阶或曲谱吧。';
  }
  if (result.score >= 75) {
    return '整体不错，个别音的起音还可以再稳一点。';
  }
  return '先放慢速度，把每个音唱准，再连起来练。';
});

const metrics = computed(() => {
  const result = props.result;
  return [
    {
      label: '唱准',
      value: result.valid
        ? `${result.inTuneNotes}/${result.totalNotes}`
        : `0/${result.totalNotes}`,
    },
    {
      label: '平均偏差',
      value: result.valid ? `${result.meanAbs.toFixed(1)}¢` : '—',
    },
    {
      label: '命中率',
      value: result.valid
        ? `${Math.round(result.hitRate * 100)}%`
        : '—',
    },
    { label: '总时长', value: `${result.duration.toFixed(1)}s` },
  ];
});

function chipClass(item: SequenceNoteResult): string {
  if (!item.result.valid) return 'miss';
  return item.result.grade;
}

function chipTitle(item: SequenceNoteResult): string {
  const solfege = props.showSolfege
    ? ` · ${solfegeForMidi(item.note.midi)}`
    : '';
  const detail = item.result.valid
    ? ` · ${item.result.meanAbs.toFixed(1)}¢`
    : ' · 未检测到';
  return `${item.note.name}${solfege}${detail}`;
}
</script>

<template>
  <article
    class="sequence-result"
    :class="result.valid ? result.grade : 'no-voice'"
    role="status"
    aria-live="polite"
  >
    <div class="result-head">
      <div class="title-block">
        <span class="eyebrow">
          {{ mode === 'scale' ? '音阶结果' : '曲谱结果' }}
        </span>
        <h2>{{ title }}</h2>
        <p>{{ gradeLabel }}</p>
      </div>

      <div class="score-ring" :style="scoreStyle">
        <div class="score-inner">
          <strong v-if="result.valid">{{ result.score }}</strong>
          <strong v-else>—</strong>
          <span>分</span>
        </div>
      </div>
    </div>

    <p class="feedback">{{ feedback }}</p>

    <dl class="metric-grid">
      <div v-for="metric in metrics" :key="metric.label" class="metric">
        <dt>{{ metric.label }}</dt>
        <dd>{{ metric.value }}</dd>
      </div>
    </dl>

    <div class="note-strip-wrap">
      <span class="strip-label">逐音结果</span>
      <div class="note-strip">
        <span
          v-for="(item, index) in result.noteResults"
          :key="`${item.note.name}-${index}`"
          class="note-chip"
          :class="chipClass(item)"
          :title="chipTitle(item)"
        >
          {{ item.note.name }}
        </span>
      </div>
    </div>

    <div class="result-actions">
      <button type="button" class="btn btn-primary" @click="emit('retry')">
        再练一次
        <kbd>A</kbd>
      </button>
    </div>
  </article>
</template>

<style scoped>
.sequence-result {
  --result-color: var(--teal);
  position: relative;
  overflow: hidden;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: #fff;
  box-shadow: var(--shadow);
  animation: result-in 360ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.sequence-result::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--result-color), var(--pink));
}

.sequence-result.excellent {
  --result-color: var(--teal);
}

.sequence-result.good {
  --result-color: var(--green);
}

.sequence-result.fair {
  --result-color: #ff976a;
}

.sequence-result.off {
  --result-color: var(--pink);
}

.sequence-result.no-voice {
  --result-color: var(--muted);
}

.result-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.title-block {
  min-width: 0;
}

.eyebrow {
  color: var(--muted);
  font-size: 9px;
  letter-spacing: 0.14em;
}

h2 {
  margin: 3px 0 3px;
  overflow: hidden;
  font-family: var(--font-display);
  font-size: 20px;
  letter-spacing: -0.03em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.title-block p {
  color: var(--muted);
  font-size: 11px;
}

.score-ring {
  flex: 0 0 auto;
  width: 70px;
  height: 70px;
  padding: 4px;
  border-radius: 50%;
  background: conic-gradient(var(--result-color) var(--score), #eef1f4 0);
}

.score-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: #fff;
}

.score-inner strong {
  font-size: 21px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.score-inner span {
  margin-top: 1px;
  color: var(--muted);
  font-size: 9px;
}

.feedback {
  margin: 11px 0;
  padding: 8px 10px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--result-color) 7%, #f8fafc);
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.55;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin: 0;
}

.metric {
  padding: 7px 9px;
  border: 1px solid #edf0f2;
  border-radius: 9px;
  background: #f8fafc;
}

.metric dt {
  color: var(--muted);
  font-size: 9px;
}

.metric dd {
  margin: 1px 0 0;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.note-strip-wrap {
  margin-top: 9px;
}

.strip-label {
  display: block;
  margin-bottom: 4px;
  color: var(--muted);
  font-size: 9px;
}

.note-strip {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}

.note-strip::-webkit-scrollbar {
  display: none;
}

.note-chip {
  flex: 0 0 auto;
  padding: 3px 6px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: #f8fafc;
  color: var(--text-secondary);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
}

.note-chip.excellent {
  border-color: rgba(0, 174, 236, 0.25);
  background: var(--blue-soft);
  color: #0077a8;
}

.note-chip.good {
  border-color: rgba(47, 179, 68, 0.25);
  background: #eefaf0;
  color: #238636;
}

.note-chip.fair {
  border-color: rgba(255, 151, 106, 0.28);
  background: #fff5ef;
  color: #d97706;
}

.note-chip.off {
  border-color: rgba(251, 114, 153, 0.28);
  background: var(--pink-soft);
  color: #d9547c;
}

.note-chip.miss {
  border-color: var(--border);
  background: #f6f7f8;
  color: var(--muted);
  opacity: 0.7;
}

.result-actions {
  display: flex;
  gap: 7px;
  margin-top: 11px;
}

.result-actions .btn {
  flex: 1;
  min-height: 34px;
  font-size: 11.5px;
}

@keyframes result-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.99);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
</style>
