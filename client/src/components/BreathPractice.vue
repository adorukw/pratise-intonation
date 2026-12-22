<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  BREATH_EXERCISES, BREATH_PACES, breathSteps, type BreathExercise,
} from '../domain/breath';

const props = defineProps<{ covered: boolean }>();
const emit = defineEmits<{ running: [active: boolean]; scales: [] }>();
const exercise = ref<BreathExercise>('relax');
const pace = ref(1);
const rounds = ref(3);
const lesson = computed(() => BREATH_EXERCISES[exercise.value]);
const steps = computed(() => breathSteps(BREATH_PACES[pace.value], rounds.value));
const total = computed(() => steps.value.reduce((sum, step) => sum + step.seconds, 0));
const state = ref<'idle' | 'running' | 'paused' | 'done'>('idle');
const running = computed(() => state.value === 'running');
const paused = computed(() => state.value === 'paused');
const done = computed(() => state.value === 'done');
const locked = computed(() => running.value || paused.value);
const index = ref(0);
const elapsed = ref(0);
const step = computed(() => steps.value[index.value]);
const progress = computed(() => Math.min(1, elapsed.value / step.value.seconds));
const expansion = computed(() => {
  if (!running.value) return 0.35;
  if (step.value.phase === 'inhale') return progress.value;
  if (step.value.phase === 'exhale') return 1 - progress.value;
  return 0;
});
const phaseText = computed(() => ({
  ready: ['准备', '放松肩颈，自然呼吸。'],
  inhale: ['轻轻吸气', '用鼻子轻轻吸气，吸到舒服就好。'],
  exhale: [lesson.value.cue, lesson.value.out],
  rest: ['自然呼吸', '照平时的节奏呼吸，放松一下。'],
})[step.value.phase]);
const heading = computed(() => {
  if (done.value) return '练习结束';
  if (paused.value) return '已暂停';
  if (running.value) return phaseText.value[0];
  return '准备好了吗';
});
const cue = computed(() => {
  if (done.value) return lesson.value.check;
  if (paused.value) return '保持自然呼吸，继续时会重新准备。';
  if (running.value) return phaseText.value[1];
  return '坐稳，放松肩颈。圆圈变大时吸气，变小时呼气。';
});

let frame = 0;
let startedAt = 0;
function tick(now: number): void {
  elapsed.value = Math.max(0, (now - startedAt) / 1000);
  if (elapsed.value >= step.value.seconds) {
    startedAt += step.value.seconds * 1000;
    if (index.value + 1 === steps.value.length) {
      state.value = 'done';
      return;
    }
    index.value++;
    elapsed.value = 0;
  }
  frame = requestAnimationFrame(tick);
}

function pause(): void {
  if (!running.value) return;
  cancelAnimationFrame(frame);
  state.value = 'paused';
}

function toggle(): void {
  if (running.value) return pause();
  if (props.covered || document.hidden) return;
  // 暂停后先自然呼吸，再从未完成的这一轮开始。休息阶段算上一轮已完成。
  if (paused.value && step.value.phase !== 'ready') {
    const round = step.value.round + Number(step.value.phase === 'rest');
    index.value = round === 1 ? 0 : steps.value.findIndex(s => s.round === round - 1 && s.phase === 'rest');
  } else {
    index.value = 0;
  }
  elapsed.value = 0;
  state.value = 'running';
  startedAt = performance.now();
  frame = requestAnimationFrame(tick);
}
function reset(): void {
  cancelAnimationFrame(frame);
  state.value = 'idle';
  index.value = 0;
  elapsed.value = 0;
}
watch([exercise, pace, rounds], reset, { flush: 'sync' });
watch(running, active => emit('running', active));
watch(() => props.covered, covered => { if (covered) pause(); });
function onVisibility(): void {
  if (document.hidden) pause();
}
function onKey(event: KeyboardEvent): void {
  if (event.defaultPrevented || props.covered || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.code === 'Escape') reset();
  if (event.code === 'Space' && !(event.target as HTMLElement)?.closest('button, select, input')) {
    event.preventDefault();
    toggle();
  }
}
onMounted(() => {
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  reset();
  emit('running', false);
  document.removeEventListener('visibilitychange', onVisibility);
  window.removeEventListener('keydown', onKey);
});
</script>

<template>
  <main class="layout breath-layout">
    <section class="panel coach">
      <header>
        <div>
          <span class="eyebrow">气息练习</span>
          <h1>{{ lesson.title }}</h1>
        </div>
        <span class="count">{{ locked ? '第 ' + step.round + ' / ' + rounds + ' 轮' : rounds + ' 轮 · ' + total + ' 秒' }}</span>
      </header>

      <div class="visual">
        <svg class="waves" viewBox="0 0 800 200" preserveAspectRatio="none" aria-hidden="true">
          <path v-for="i in 14" :key="i"
            :d="`M-5 ${40+i*6} C175 ${40-i*6} 235 ${240-i*6} 400 100 S660 ${15+i*10} 810 ${116+i*4}`"
            fill="none" :stroke="i > 7 ? '#ada3fa' : '#6acdef'" stroke-width="1" />
        </svg>
        <div class="orb">
          <div class="halo" :style="{ transform: 'scale(' + (0.7 + expansion * 0.3) + ')' }"></div>
          <svg class="dial" viewBox="0 0 240 240" aria-hidden="true">
            <circle cx="120" cy="120" r="115" fill="none" stroke="#d6eaf6" stroke-dasharray="1 5" stroke-width="3" />
            <circle v-if="running" cx="120" cy="120" r="115" fill="none" stroke="#00aee6"
              stroke-width="3" stroke-linecap="round" pathLength="1" :stroke-dasharray="progress + ' 1'" transform="rotate(-90 120 120)" />
          </svg>
          <div class="prompt">
            <span aria-live="polite">{{ heading }}</span>
            <strong v-if="running">{{ Math.ceil(step.seconds - elapsed) }}</strong>
            <small v-else>{{ done ? rounds + ' 轮已结束' : paused ? '自然呼吸' : '跟着圆圈呼吸' }}</small>
          </div>
        </div>
      </div>

      <p class="cue">{{ cue }}</p>
      <div class="rhythm">
        <span :class="{ active: running && step.phase === 'inhale' }">吸气 {{ BREATH_PACES[pace].inhale }} 秒</span>
        <i></i>
        <span :class="{ active: running && step.phase === 'exhale' }">{{ lesson.cue.replace('——', '') }} {{ BREATH_PACES[pace].exhale }} 秒</span>
        <template v-if="rounds > 1"><i></i><span :class="{ active: running && step.phase === 'rest' }">轮间休息 6 秒</span></template>
      </div>
      <div class="actions">
        <button type="button" class="btn btn-primary btn-large" @click="toggle">
          {{ running ? '暂停练习' : paused ? '继续练习' : done ? '再练一次' : '开始练习' }}
        </button>
        <button v-if="locked" type="button" class="btn btn-ghost" @click="reset">结束</button>
        <button v-if="done" type="button" class="btn btn-ghost" @click="emit('scales')">去练音阶 →</button>
      </div>
      <p class="safety">不用吸满或憋气，气不够就提前换气。头晕或不舒服时请停止，恢复自然呼吸。</p>
    </section>

    <aside class="panel options">
      <h2>选择练习</h2>
      <div class="lessons">
        <button v-for="(item, key) in BREATH_EXERCISES" :key="key" type="button"
          :disabled="locked" :aria-pressed="exercise === key" @click="exercise = key">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path v-if="key === 'relax'" d="M3 17C3 7 12 6 21 3c0 11-4 18-16 16m-2 2L15 10" />
            <path v-else-if="key === 'hiss'" d="M2 8h9a3 3 0 1 0-3-3M4 12h15a3 3 0 1 0-3-3M2 16h9a3 3 0 1 1-3 3" />
            <path v-else d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4" />
          </svg>
          <span><b>{{ item.title }}</b><small>{{ item.goal }}</small></span>
          <i></i>
        </button>
      </div>
      <h3>吸气 / 呼气</h3>
      <div class="choices">
        <button v-for="(item, i) in BREATH_PACES" :key="i" type="button"
          :disabled="locked" :aria-pressed="pace === i" @click="pace = i">{{ item.inhale }} / {{ item.exhale }} 秒</button>
      </div>
      <h3>练习轮数</h3>
      <div class="choices">
        <button v-for="n in [1, 3, 5]" :key="n" type="button" :disabled="locked"
          :aria-pressed="rounds === n" @click="rounds = n">{{ n }} 轮</button>
      </div>
      <div class="hint">
        <h3>呼气时怎么做</h3>
        <p>{{ lesson.out }}</p>
        <p>计时只用来提示节奏。这里不开麦克风，也不评分。</p>
      </div>
    </aside>
  </main>
</template>

<style scoped>
.coach, .options { display: flex; flex-direction: column; min-width: 0; padding: 24px; }
.coach { background: linear-gradient(180deg, white, #f6fcff 48%, white 90%); text-align: center; }
header, .rhythm, .actions, .lessons button, .choices { display: flex; align-items: center; }
header { justify-content: space-between; text-align: left; }
h1 { font-size: 26px; margin-top: 3px; }
.count { font-size: 13px; color: #007fa7; background: var(--blue-soft); border-radius: 20px; padding: 6px 14px; font-variant-numeric: tabular-nums; }
.visual { position: relative; flex: 1; display: grid; place-items: center; min-height: 230px; }
.waves { position: absolute; width: calc(100% + 48px); height: 52%; opacity: .34; }
.orb { position: relative; display: grid; place-items: center; width: clamp(210px, 36vh, 360px); max-width: 94%; aspect-ratio: 1; }
.halo, .dial { position: absolute; width: 100%; height: 100%; }
.halo { border-radius: 50%; background: radial-gradient(circle at 40% 22%, #efffff 4%, #c6f5ff 41%, #b9dcff 68%, #c6bfff); box-shadow: 0 12px 42px #62cff740, inset 0 0 20px #ffffffba; }
.prompt { position: relative; display: grid; gap: 7px; color: #134d72; font-size: clamp(19px, 3vh, 25px); font-weight: 600; }
.prompt small { font-size: 13px; font-weight: 400; }
.prompt strong { font-size: 46px; line-height: 1; }
.cue { font-size: 16px; line-height: 1.65; font-weight: 600; }
.rhythm, .actions { justify-content: center; gap: 12px; }
.rhythm { margin: 14px 0 22px; color: #637487; font-size: 13px; }
.rhythm i { height: 1px; width: 26px; background: #c8dbe6; }
.active { color: #00779f; font-weight: 700; }
.actions .btn-primary { min-width: 160px; }
.safety { margin-top: 18px; color: #647384; font-size: 12px; line-height: 1.7; }
.options { overflow: auto; }
h2 { font-size: 18px; }
h3 { font-size: 14px; margin: 21px 0 10px; }
.lessons { display: grid; gap: 9px; margin-top: 16px; }
.options button { background: white; border: 1px solid var(--border); border-radius: 10px; color: var(--text-secondary); cursor: pointer; font-size: 13px; }
.options button:disabled { cursor: default; }
.options button:enabled:hover { border-color: #6ccef2; }
.lessons button { text-align: left; padding: 13px; gap: 12px; }
.lessons svg { width: 24px; height: 24px; color: #5895cb; }
.lessons b { font-size: 14px; }
.lessons small { display: block; margin-top: 4px; font-size: 12px; }
.lessons i { margin-left: auto; height: 14px; width: 14px; border-radius: 50%; border: 1px solid #cedae0; }
.choices { gap: 7px; }
.choices button { flex: 1; min-height: 38px; }
.options [aria-pressed=true] { border-color: var(--teal); background: #eefbff; color: #007aa3; }
[aria-pressed=true] i { background: var(--teal); border: 3px solid white; outline: 1px solid var(--teal); }
.hint { margin-top: 23px; border-top: 1px solid var(--border); }
.hint p { margin-top: 6px; font-size: 13px; color: var(--text-secondary); line-height: 1.7; }
@media (max-width: 1023px) {
  .coach, .options { padding: 18px; }
  .waves { width: calc(100% + 36px); }
  .rhythm { gap: 6px; font-size: 11px; }
  .rhythm i { width: 12px; }
  .cue { font-size: 14px; min-height: 3.3em; }
  .orb { width: min(60vw, 260px); }
  .actions .btn-primary { min-width: 130px; }
}
@media (prefers-reduced-motion: reduce) {
  .halo { transform: scale(.85) !important; }
  .waves { display: none; }
}
</style>
