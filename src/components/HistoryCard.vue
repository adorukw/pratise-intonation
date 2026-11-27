<script setup lang="ts">
import { computed } from 'vue';
import { GRADE_LABELS } from '../domain/scoring';
import { solfegeForMidi } from '../domain/solfege';
import type { HistoryEntry } from '../domain/types';

const props = defineProps<{
  history: HistoryEntry[];
  sessionCount: number;
  averageScore: number;
  showSolfege: boolean;
}>();

const emit = defineEmits<{
  (event: 'clear'): void;
}>();

const bestScore = computed(() =>
  props.history.length
    ? Math.max(...props.history.map((entry) => entry.score))
    : 0,
);

const recent = computed(() => props.history.slice(0, 4));

const timeFormatter = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatTime(timestamp: number): string {
  return timeFormatter.format(new Date(timestamp));
}

function entrySolfege(entry: HistoryEntry): string {
  if (entry.targetSolfege === '') return '';
  return entry.targetSolfege ?? solfegeForMidi(entry.targetMidi);
}
</script>

<template>
  <section class="history-card">
    <header class="card-head">
      <div>
        <h3>练习记录</h3>
      </div>
      <button
        v-if="history.length"
        type="button"
        class="clear-btn"
        @click="emit('clear')"
      >
        清空
      </button>
    </header>

    <div class="stat-row">
      <div class="stat">
        <span>本次</span>
        <strong>{{ sessionCount }}</strong>
        <small>次有效</small>
      </div>
      <div class="stat">
        <span>平均分</span>
        <strong>{{ history.length ? averageScore : '—' }}</strong>
        <small>本地记录</small>
      </div>
      <div class="stat">
        <span>最佳</span>
        <strong>{{ history.length ? bestScore : '—' }}</strong>
        <small>最高分</small>
      </div>
    </div>

    <ul v-if="recent.length" class="history-list">
      <li v-for="entry in recent" :key="entry.id" class="history-item">
        <span class="history-note" :title="entry.targetName">
          {{ entry.targetName }}
          <small
            v-if="showSolfege && entrySolfege(entry)"
            class="history-solfege"
          >
            {{ entrySolfege(entry) }}
          </small>
        </span>
        <span
          class="history-grade"
          :class="entry.octaveCorrect ? entry.grade : 'fair'"
        >
          {{ entry.octaveCorrect ? GRADE_LABELS[entry.grade] : '八度偏了' }}
        </span>
        <span class="history-score">{{ entry.score }}</span>
        <time :datetime="new Date(entry.createdAt).toISOString()">
          {{ formatTime(entry.createdAt) }}
        </time>
      </li>
    </ul>

    <div v-else class="empty-history">
      <p>还没有练习记录。</p>
      <span>完成一次单音模唱后，这里会保存你的分数。</span>
    </div>
  </section>
</template>

<style scoped>
.history-card {
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: #fff;
  box-shadow: var(--shadow);
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.eyebrow {
  color: var(--muted);
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

h3 {
  margin: 3px 0 0;
  font-size: 14px;
  font-weight: 600;
}

.clear-btn {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}

.clear-btn:hover {
  color: var(--pink);
}

.stat-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin: 12px 0;
}

.stat {
  display: flex;
  flex-direction: column;
  padding: 8px;
  border: 1px solid #edf0f2;
  border-radius: 9px;
  background: #f8fafc;
}

.stat span {
  color: var(--muted);
  font-size: 9.5px;
}

.stat strong {
  margin-top: 1px;
  font-size: 18px;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.stat small {
  margin-top: 1px;
  color: var(--muted);
  font-size: 8.5px;
  opacity: 0.7;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.history-item {
  display: grid;
  grid-template-columns: 68px 1fr auto auto;
  align-items: center;
  gap: 8px;
  padding: 6px 2px;
  border-bottom: 1px solid #f0f2f4;
  font-size: 10.5px;
}

.history-item:last-child {
  border-bottom: 0;
}

.history-note {
  display: flex;
  align-items: baseline;
  gap: 4px;
  overflow: hidden;
  font-weight: 600;
  color: var(--text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-solfege {
  color: var(--teal);
  font-size: 9px;
  font-weight: 500;
  opacity: 0.9;
}

.history-grade {
  color: var(--muted);
  font-size: 10px;
}

.history-grade.excellent {
  color: var(--teal);
}

.history-grade.good {
  color: var(--green);
}

.history-grade.fair {
  color: #ff976a;
}

.history-grade.off {
  color: var(--pink);
}

.history-score {
  min-width: 24px;
  text-align: right;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.history-item time {
  color: var(--muted);
  font-size: 9px;
  opacity: 0.7;
}

.empty-history {
  padding: 12px 4px 2px;
}

.empty-history p {
  margin: 0 0 3px;
  color: var(--text-secondary);
  font-size: 12px;
}

.empty-history span {
  color: var(--muted);
  font-size: 10.5px;
  line-height: 1.5;
}
</style>
