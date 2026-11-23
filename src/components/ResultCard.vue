<script setup lang="ts">
import { computed } from 'vue';
import { GRADE_LABELS } from '../domain/scoring';
import { solfegeForMidi } from '../domain/solfege';
import type { ScoreResult, TargetNote } from '../domain/types';

const props = defineProps<{
  result: ScoreResult;
  target: TargetNote | null;
  showSolfege: boolean;
}>();

const targetSolfege = computed(() =>
  props.target ? solfegeForMidi(props.target.midi) : '',
);

const emit = defineEmits<{
  (event: 'retry'): void;
  (event: 'next'): void;
}>();

const gradeLabel = computed(() => {
  if (!props.result.valid) return GRADE_LABELS[props.result.grade];
  if (!props.result.octaveCorrect) return '八度偏了';
  return GRADE_LABELS[props.result.grade];
});
const score = computed(() => (props.result.valid ? props.result.score : 0));

const gradeClass = computed(() => {
  if (props.result.valid && !props.result.octaveCorrect) {
    return props.result.grade === 'excellent' || props.result.grade === 'good'
      ? 'fair'
      : props.result.grade;
  }
  return props.result.grade;
});

const scoreStyle = computed(() => ({
  '--score': `${score.value}%`,
}));

const feedback = computed(() => {
  const result = props.result;
  if (!result.valid) {
    return '没有检测到稳定的长音。靠近麦克风一点，放松喉咙，再试一次。';
  }

  if (!result.octaveCorrect) {
    return '音名已经对了，但八度不在目标上。注意听参考音的高低位置。';
  }

  if (Math.abs(result.meanError) > 6) {
    return result.meanError > 0
      ? `整体偏高约 ${Math.abs(Math.round(result.meanError))} 音分，试着把音往下放一点。`
      : `整体偏低约 ${Math.abs(Math.round(result.meanError))} 音分，试着把音往上抬一点。`;
  }

  if (result.stability > 12) {
    return '音高中心是对的，但长音有些晃动。试着用更稳定的气息托住它。';
  }

  return '音高很稳，继续保持这个感觉。';
});

const metrics = computed(() => {
  const result = props.result;
  if (!result.valid) {
    return [
      {
        label: '有声比例',
        value: `${Math.round(result.voicedRatio * 100)}%`,
      },
      { label: '目标', value: props.target?.name ?? '—' },
      { label: '容差', value: `±${result.toleranceCents}¢` },
    ];
  }

  return [
    {
      label: '平均偏差',
      value: `${result.meanAbs.toFixed(1)}¢`,
    },
    {
      label: '命中率',
      value: `${Math.round(result.hitRate * 100)}%`,
    },
    {
      label: '稳定度',
      value: `±${result.stability.toFixed(1)}¢`,
    },
    {
      label: '八度',
      value: result.octaveCorrect ? '正确' : '偏了八度',
    },
  ];
});

const meanDirection = computed(() => {
  if (!props.result.valid) return '';
  if (props.result.meanError > 2) {
    return `偏高 ${Math.round(props.result.meanError)} 音分`;
  }
  if (props.result.meanError < -2) {
    return `偏低 ${Math.round(Math.abs(props.result.meanError))} 音分`;
  }
  return '整体居中';
});

const targetSummary = computed(() => {
  const parts = [props.target?.name ?? '—'];
  if (props.showSolfege && targetSolfege.value) {
    parts.push(targetSolfege.value);
  }
  if (meanDirection.value) parts.push(meanDirection.value);
  return parts.join(' · ');
});
</script>

<template>
  <article
    class="result-card"
    :class="gradeClass"
    role="status"
    aria-live="polite"
  >
    <div class="result-head">
      <div>
        <span class="eyebrow">本次结果</span>
        <h2>{{ gradeLabel }}</h2>
        <p class="result-target">{{ targetSummary }}</p>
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

    <p class="score-window-note">评分取最后约 1.5 秒的稳定段</p>

    <div class="result-actions">
      <button type="button" class="btn btn-ghost" @click="emit('retry')">
        再试一次
      </button>
      <button type="button" class="btn btn-primary" @click="emit('next')">
        下一题
        <span aria-hidden="true">→</span>
      </button>
    </div>
  </article>
</template>

<style scoped>
.result-card {
  --result-color: var(--teal);
  position: relative;
  overflow: hidden;
  padding: 22px;
  border: 1px solid color-mix(in srgb, var(--result-color) 30%, var(--border));
  border-radius: 22px;
  background:
    radial-gradient(
      circle at 100% 0%,
      color-mix(in srgb, var(--result-color) 14%, transparent),
      transparent 55%
    ),
    linear-gradient(180deg, rgba(21, 30, 41, 0.9), rgba(14, 20, 27, 0.9));
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.22);
  animation: result-in 420ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.result-card.excellent {
  --result-color: var(--teal);
}

.result-card.good {
  --result-color: var(--blue);
}

.result-card.fair {
  --result-color: var(--amber);
}

.result-card.off {
  --result-color: var(--red);
}

.result-card.no-voice {
  --result-color: var(--muted);
}

.result-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.eyebrow {
  color: var(--muted);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

h2 {
  margin: 4px 0 4px;
  font-family: var(--font-display);
  font-size: 30px;
  letter-spacing: -0.03em;
}

.result-target {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}



.score-ring {
  flex: 0 0 auto;
  width: 84px;
  height: 84px;
  padding: 4px;
  border-radius: 50%;
  background: conic-gradient(
    var(--result-color) var(--score),
    rgba(143, 161, 179, 0.13) 0
  );
  box-shadow: 0 0 26px color-mix(in srgb, var(--result-color) 22%, transparent);
}

.score-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: #101821;
}

.score-inner strong {
  font-size: 25px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.score-inner span {
  margin-top: 2px;
  color: var(--muted);
  font-size: 10px;
}

.feedback {
  margin: 18px 0;
  padding: 11px 13px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--result-color) 8%, transparent);
  color: var(--text-secondary);
  font-size: 12.5px;
  line-height: 1.7;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
}

.metric {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: rgba(11, 15, 20, 0.35);
}

.metric dt {
  color: var(--muted);
  font-size: 10px;
}

.metric dd {
  margin: 3px 0 0;
  font-size: 16px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.score-window-note {
  margin: 11px 0 0;
  color: var(--muted);
  font-size: 9.5px;
  opacity: 0.72;
}

.result-actions {
  display: flex;
  gap: 9px;
  margin-top: 18px;
}

.result-actions .btn {
  flex: 1;
}

@keyframes result-in {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
</style>
