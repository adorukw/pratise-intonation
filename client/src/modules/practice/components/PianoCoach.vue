<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { AudioEngine } from '../audio/AudioEngine';
import { midiToName } from '../domain/notes';
import { SCALE_ROOT_OPTIONS } from '../domain/score';
import { makeVocalRound, splitSyllables, VOCALISES } from '../domain/vocalise';

const props = defineProps<{ covered: boolean; volume: number; a4: number }>();
const emit = defineEmits<{ running: [active: boolean] }>();
const selected = ref(0);
const lesson = computed(() => VOCALISES[selected.value]);
const bpm = ref(lesson.value.bpm);
const root = ref(60);
const words = ref('');
const rounds = ref(3);
const shift = ref(0);
const round = ref(0);
const beat = ref(0);
const preview = ref(false);
const status = ref<'idle' | 'loading' | 'playing' | 'paused' | 'done'>('idle');
const playing = computed(() => status.value === 'playing');
const paused = computed(() => status.value === 'paused');
const locked = computed(() => playing.value || paused.value || status.value === 'loading');
const key = computed(() => root.value + round.value * shift.value);
const score = computed(() => makeVocalRound(lesson.value, key.value, bpm.value, words.value, props.a4));
const cue = computed(() => playing.value
  ? score.value.cues.find(item => beat.value >= item.start && beat.value < item.start + item.beats)
  : undefined);
const beatNumber = computed(() => Math.floor(beat.value) % lesson.value.meter + 1);
const custom = computed(() => splitSyllables(words.value));
const validation = computed(() => {
  if (words.value.trim() && !custom.value.length) return '请输入汉字或拼音，留空可恢复原谱。';
  if (custom.value.some(word => word.length > 6)) return '请用空格隔开拼音，每个音节最多 6 个字母。';
  if (custom.value.length > lesson.value.phrases[0].length) return '字数超过了每句的音符数，请删去多余的字。';
  if (props.volume === 0) return '请在设置中调高参考音音量。';
  return '';
});
const message = ref('');
const headline = computed(() => {
  if (status.value === 'loading') return '准备钢琴…';
  if (paused.value) return '已暂停';
  if (status.value === 'done') return preview.value ? '试听结束' : '练习完成';
  if (!playing.value) return '准备跟唱';
  if (!cue.value) return '预备';
  if (!cue.value.degree) return '换气';
  return cue.value.text;
});
const hint = computed(() => {
  if (paused.value) return '自然呼吸，继续时从本轮预备拍重新开始。';
  if (status.value === 'done' && !preview.value) return lesson.value.review;
  if (!playing.value) return '先听一遍。跟唱时先数预备拍，看到第一个字亮起再开口。';
  if (!cue.value) return '听起音，跟着钢琴数拍，轻轻吸气。';
  if (!cue.value.degree) return '松开声音，轻轻换气。';
  return preview.value ? '听钢琴旋律，看每个字占几拍。' : '跟着亮起的字唱，长音保持到下一格。';
});

const audio = new AudioEngine();
let frame = 0;
let request = 0;
function silence(): void {
  request++;
  cancelAnimationFrame(frame);
  audio.stopReference();
}
function stop(): void {
  silence();
  status.value = 'idle';
  beat.value = 0;
  round.value = 0;
  preview.value = false;
  message.value = '';
}
function pause(): void {
  if (!playing.value && status.value !== 'loading') return;
  silence();
  status.value = 'paused';
}
function playRound(): void {
  beat.value = 0;
  status.value = 'playing';
  audio.playSequence(score.value.tones, props.volume, audio.isPianoReady ? 'piano' : 'tone');
  frame = requestAnimationFrame(tick);
}
function tick(): void {
  const elapsed = audio.currentTime - audio.sequenceStartTime;
  beat.value = Math.max(0, elapsed / score.value.beatSeconds);
  if (beat.value < score.value.beats) {
    frame = requestAnimationFrame(tick);
  } else if (!preview.value && round.value + 1 < rounds.value) {
    round.value++;
    playRound();
  } else {
    silence();
    status.value = 'done';
  }
}
async function start(listenOnly = false): Promise<void> {
  if (props.covered || document.hidden || validation.value || playing.value || status.value === 'loading') return;
  if (!paused.value) {
    round.value = 0;
    preview.value = listenOnly;
  }
  status.value = 'loading';
  message.value = '';
  const id = ++request;
  try {
    await audio.initOutput();
    if (id !== request) return;
    const piano = await audio.ensureSoundFont();
    if (id !== request) return;
    if (!piano) message.value = '钢琴音色加载失败，本次改用纯音提示。';
    playRound();
  } catch {
    if (id !== request) return;
    stop();
    message.value = '音频播放失败，请检查浏览器的声音权限后重试。';
  }
}
function toggle(): void {
  if (playing.value) pause();
  else void start();
}
function onVisibility(): void {
  if (document.hidden) pause();
}
function onKey(event: KeyboardEvent): void {
  if (event.defaultPrevented || props.covered || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'Escape') stop();
  if (event.code === 'Space' && !(event.target as HTMLElement)?.closest('button, select, input')) {
    event.preventDefault();
    toggle();
  }
}
watch(selected, () => { bpm.value = lesson.value.bpm; });
watch([selected, root, shift, rounds, bpm, words], stop);
watch(playing, active => emit('running', active));
watch(() => props.covered, covered => { if (covered) pause(); });
onMounted(() => {
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  silence();
  audio.dispose();
  emit('running', false);
  document.removeEventListener('visibilitychange', onVisibility);
  window.removeEventListener('keydown', onKey);
});
</script>

<template>
  <main class="layout piano-layout">
    <section class="panel classroom">
      <header>
        <div>
          <h1>{{ lesson.name }}</h1>
          <p>{{ lesson.meter }}/4 拍 · {{ bpm }} BPM · 1 = {{ midiToName(key) }}</p>
        </div>
        <span class="round">{{ preview ? '试听 · 1 轮' : '第 ' + (round + 1) + ' / ' + rounds + ' 轮' }}</span>
      </header>
      <div class="lead" :class="{ inhale: cue?.degree === 0 }">
        <div class="pulse" aria-label="节拍">
          <span v-for="n in lesson.meter" :key="n" :class="{ lit: playing && beatNumber === n }">{{ n }}</span>
        </div>
        <div class="now">
          <strong>{{ headline }}</strong>
          <span v-if="cue?.degree">{{ midiToName(cue.midi) }} · {{ cue.beats }} 拍</span>
          <span v-else-if="playing">{{ Math.ceil((cue ? cue.start + cue.beats : lesson.meter) - beat) }} 拍</span>
        </div>
        <p>{{ hint }}</p>
      </div>
      <div class="sheet">
        <div v-for="(line, i) in score.lines" :key="i" class="phrase">
          <div class="line-title">
            <b>第{{ i === 0 ? '一' : '二' }}句</b>
            <span>{{ line[0].start <= beat && beat < line.at(-1)!.start + line.at(-1)!.beats && playing ? (preview ? '听示范' : '跟唱中') : '' }}</span>
          </div>
          <div class="notes">
            <div v-for="item in line" :key="item.start" class="note"
              :class="{ current: item === cue, rest: !item.degree }"
              :style="{ flexGrow: item.beats }">
              <b>{{ item.degree || '∨' }}</b>
              <strong :class="{ latin: item.text.length > 2 }">{{ item.text }}</strong>
              <small>{{ item.beats }} 拍</small>
              <i v-if="item === cue" :style="{ width: (beat - item.start) / item.beats * 100 + '%' }"></i>
            </div>
          </div>
        </div>
      </div>
      <p class="tip">{{ words.trim() ? '每句从第一个自选字开始，按顺序循环。看数字找音高，看拍数控制长短。' : lesson.focus }}</p>
      <p v-if="validation || message" role="status" class="notice">{{ validation || message }}</p>
      <div class="controls">
        <button type="button" class="btn btn-primary btn-large" :disabled="!!validation || status === 'loading'" @click="toggle">
          {{ playing ? '暂停' : paused ? '继续本轮' : status === 'loading' ? '准备中…' : status === 'done' && !preview ? '再练一次' : '开始跟唱' }}
        </button>
        <button v-if="locked" type="button" class="btn btn-ghost" @click="stop">结束</button>
        <button v-else type="button" class="btn btn-ghost" :disabled="!!validation" @click="start(true)">试听一遍</button>
      </div>
    </section>

    <aside class="panel setup">
      <fieldset :disabled="locked">
        <legend>选择练声曲</legend>
        <div class="lessons">
          <button v-for="(item, i) in VOCALISES" :key="item.name" type="button"
            :aria-pressed="selected === i" @click="selected = i">
            <svg viewBox="0 0 76 25" fill="currentColor" aria-hidden="true">
              <rect v-for="(note, n) in item.phrases[0]" :key="n"
                :x="n * 15" :y="23 - note[0] * 4" :width="5 + note[1] * 4" height="4" rx="2"/>
            </svg>
            <b>{{ item.name }}</b><span>{{ item.meter }}/4</span>
          </button>
        </div>
        <label class="tempo">速度 <output>{{ bpm }} BPM</output>
          <input v-model.number="bpm" aria-label="速度" type="range" min="50" max="120" step="1" />
        </label>
        <label>起始调 <select v-model.number="root" aria-label="起始调">
          <option v-for="item in SCALE_ROOT_OPTIONS" :key="item.midi" :value="item.midi">{{ item.name }}</option>
        </select></label>
        <label>练习轮数 <select v-model.number="rounds" aria-label="练习轮数">
          <option v-for="n in [1, 3, 5]" :key="n" :value="n">{{ n }} 轮</option>
        </select></label>
        <label v-if="rounds > 1">每轮移调 <select v-model.number="shift" aria-label="每轮移调">
          <option :value="0">保持原调</option>
          <option :value="1">升半音</option>
          <option :value="-1">降半音</option>
        </select></label>
        <div class="words">
          <label for="vocal-words">练声字</label>
          <button v-if="words" type="button" @click="words = ''">恢复原谱</button>
        </div>
        <input id="vocal-words" v-model="words" type="text" maxlength="36" placeholder="按原谱，或输入「咪妈」"/>
        <p>可填 1–{{ lesson.phrases[0].length }} 个字，每句循环使用。拼音用空格隔开。</p>
      </fieldset>
      <p class="advice">先选舒服的音高。气不够可以提前换气，觉得吃力就暂停休息。</p>
    </aside>
  </main>
</template>

<style scoped>
.classroom, .setup { min-width: 0; min-height: 0; padding: 20px; overflow: auto; }
.classroom { display: flex; flex-direction: column; gap: 14px; }
header, .controls, .pulse, .now, .line-title, label, .lessons button { display: flex; align-items: center; }
header, .line-title, label { justify-content: space-between; }
h1 { font-size: 24px; }
header p, .line-title, small, .setup p { font-size: 12px; color: #617184; }
header p { margin-top: 4px; }
.round { border-radius: 16px; padding: 6px 12px; color: #04759f; background: var(--blue-soft); font-size: 13px; }
.lead { flex: 1; display: grid; align-content: center; gap: 9px; border-radius: 14px; padding: 16px 8px; background: linear-gradient(115deg,#edfbff,#edf6ff 55%,#f4f2ff); text-align: center; }
.pulse, .controls, .now { justify-content: center; gap: 10px; }
.pulse span { background: #fff; color: #66839b; border-radius: 50%; width: 27px; line-height: 27px; font-size: 13px; font-weight: 600; }
.pulse .lit { background: #00a5de; color: white; }
.pulse .lit:first-child { background: #ef618b; }
.now { flex-direction: column; color: #007eaf; height: 80px; gap: 3px; }
.now strong { font-size: clamp(28px, 4.7vh, 44px); line-height: 1.3; }
.now span { font-size: 14px; }
.lead p, .tip, .notice { font-size: 13px; color: #415b74; line-height: 1.6; }
.lead.inhale { background: #fff1f6; }
.inhale .now, .line-title span { color: #bd3763; }
.sheet { display: grid; gap: 12px; }
.line-title { margin-bottom: 6px; }
.notes { display: flex; gap: 5px; }
.note { flex-basis: 0; min-width: 44px; position: relative; display: grid; gap: 2px; justify-items: center; background: #f5f8fb; border-radius: 8px; padding: 7px 0; overflow: hidden; border: 1px solid transparent; }
.note b { color: #347394; font-size: 17px; }
.note strong { font-size: 19px; }
.note .latin { font-size: 13px; align-self: center; }
.note small { font-size: 11px; }
.note.rest { background: var(--pink-soft); color: #ac315a; }
.rest b { color: inherit; }
.current { background: var(--blue-soft); border-color: var(--teal); color: #007daa; }
.rest.current { border-color: var(--pink); }
.note i { position: absolute; bottom: 0; left: 0; height: 4px; background: currentColor; }
.tip, .notice { text-align: center; }
.notice { color: #b23951; }
.controls .btn { min-width: 116px; height: 42px; }
.setup { display: flex; flex-direction: column; gap: 16px; }
fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
legend { font-weight: 600; font-size: 17px; padding: 0; }
.lessons { display: grid; grid-template-columns: repeat(2,1fr); gap: 8px; margin: 12px 0 16px; }
.lessons button { padding: 9px 11px; flex-wrap: wrap; justify-content: space-between; color: var(--text-secondary); background: white; border-radius: 9px; border: 1px solid var(--border); font-size: 13px; cursor: pointer; }
.lessons svg { width: 100%; height: 21px; color: #8291df; margin-bottom: 5px; }
.lessons button span { font-size: 11px; }
.lessons [aria-pressed=true], .lessons button:enabled:hover { background: #edfbff; border-color: var(--teal); color: #007ba5; }
.lessons [aria-pressed=true] svg { color: #00a4de; }
label { flex-wrap: wrap; font-size: 13px; font-weight: 500; margin-top: 10px; gap: 5px; }
select, input[type=text] { color: var(--text-secondary); font-size: 13px; width: 58%; background: white; border: 1px solid var(--border); border-radius: 8px; height: 34px; padding: 0 8px; }
input[type=text], input[type=range] { width: 100%; accent-color: var(--teal); margin: 0; }
.words { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 5px; }
output, .words button { color: #007da6; }
.words button { border: none; background: transparent; cursor: pointer; font-size: 12px; }
:disabled { cursor: default; }
.setup p { margin-top: 5px; line-height: 1.6; }
.setup .advice { margin-top: auto; padding-top: 12px; border-top: 1px solid var(--border); }
@media (min-width: 1024px) and (max-height: 790px) {
  .classroom, .setup { padding: 14px; gap: 9px; }
  .lead { padding: 10px 6px; gap: 4px; }
  .note { padding: 4px 0; }
  .sheet { gap: 8px; }
  .lessons { margin: 8px 0; }
}
@media (max-width: 1023px) {
  .classroom, .setup { padding: 14px; gap: 10px; }
  .lead { padding: 12px 5px; gap: 4px; }
  .lead p { min-height: 3em; }
}
@media (max-width: 540px) {
  h1 { font-size: 21px; }
  .notes { gap: 3px; }
  .note { min-width: 0; flex-basis: 30px; padding: 5px 0; }
  .note strong { font-size: 16px; }
  .note small { font-size: 10px; }
  .note .latin { font-size: 10px; overflow-wrap: anywhere; text-align: center; }
  .tip { text-align: left; }
}
</style>
