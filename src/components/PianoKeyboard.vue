<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { isBlackKey, isWhiteKey, midiToName } from '../domain/notes';
import { solfegeForMidi } from '../domain/solfege';

const props = defineProps<{
  lowMidi: number;
  highMidi: number;
  targetMidi: number | null;
  detectedMidi: number | null;
  showSolfege: boolean;
}>();

const emit = defineEmits<{
  (event: 'play', midi: number): void;
}>();

const WHITE_WIDTH = 36;
const BLACK_WIDTH = 24;

interface PianoKey {
  midi: number;
  name: string;
  label: string;
  left: number;
}

const keyboard = computed(() => {
  const start = Math.min(props.lowMidi, props.highMidi);
  const end = Math.max(props.lowMidi, props.highMidi);
  const whites: PianoKey[] = [];
  const blacks: PianoKey[] = [];
  let whiteIndex = 0;

  for (let midi = start; midi <= end; midi++) {
    const name = midiToName(midi);
    const label = midi % 12 === 0 ? name : name.replace(/\d+$/, '');

    if (isWhiteKey(midi)) {
      whites.push({
        midi,
        name,
        label,
        left: whiteIndex * WHITE_WIDTH,
      });
      whiteIndex++;
    } else if (isBlackKey(midi)) {
      blacks.push({
        midi,
        name,
        label,
        left: Math.max(0, whiteIndex * WHITE_WIDTH - BLACK_WIDTH / 2),
      });
    }
  }

  return {
    whites,
    blacks,
    width: Math.max(WHITE_WIDTH, whiteIndex * WHITE_WIDTH),
  };
});

const widthStyle = computed(() => ({ width: `${keyboard.value.width}px` }));
const scrollRef = ref<HTMLDivElement | null>(null);

function scrollToMidi(midi: number | null): void {
  if (midi == null) return;
  const container = scrollRef.value;
  const key = container?.querySelector<HTMLElement>(`[data-midi="${midi}"]`);
  if (!container || !key) return;

  const targetLeft =
    key.offsetLeft - container.clientWidth / 2 + key.offsetWidth / 2;
  container.scrollTo({
    left: Math.max(0, targetLeft),
    behavior: 'smooth',
  });
}

watch(
  () => props.targetMidi,
  async (midi) => {
    await nextTick();
    scrollToMidi(midi);
  },
);

watch(
  () => [props.lowMidi, props.highMidi],
  async () => {
    await nextTick();
    if (scrollRef.value) scrollRef.value.scrollLeft = 0;
  },
);

onMounted(() => {
  scrollToMidi(props.targetMidi);
});

function keyClasses(midi: number) {
  const isTarget = midi === props.targetMidi;
  const isDetected = midi === props.detectedMidi;
  return {
    target: isTarget,
    detected: isDetected,
    'in-tune': isTarget && isDetected,
  };
}
</script>

<template>
  <div class="keyboard-block">
    <div class="keyboard-head">
      <span>点击琴键选择目标音</span>
      <span class="keyboard-range">
        {{ midiToName(Math.min(lowMidi, highMidi)) }} –
        {{ midiToName(Math.max(lowMidi, highMidi)) }}
      </span>
      <span class="scroll-tip">左右滑动查看更多</span>
    </div>

    <div ref="scrollRef" class="keyboard-scroll">
      <div
        class="keyboard"
        :class="{ 'with-solfege': showSolfege }"
        :style="widthStyle"
        :aria-label="`虚拟钢琴，${midiToName(Math.min(lowMidi, highMidi))} 到 ${midiToName(Math.max(lowMidi, highMidi))}`"
      >
        <button
          v-for="key in keyboard.whites"
          :key="key.midi"
          type="button"
          class="piano-key white"
          :class="keyClasses(key.midi)"
          :style="{ left: `${key.left}px` }"
          :data-midi="key.midi"
          :aria-label="`播放 ${key.name} ${solfegeForMidi(key.midi)}`"
          :title="`${key.name} · ${solfegeForMidi(key.midi)}`"
          @pointerdown.prevent="emit('play', key.midi)"
          @keydown.enter.prevent="emit('play', key.midi)"
          @keydown.space.prevent="emit('play', key.midi)"
        >
          <span v-if="showSolfege" class="key-solfege">
            {{ solfegeForMidi(key.midi) }}
          </span>
          <span class="key-label">{{ key.label }}</span>
          <span v-if="key.midi === detectedMidi" class="key-dot"></span>
        </button>

        <button
          v-for="key in keyboard.blacks"
          :key="key.midi"
          type="button"
          class="piano-key black"
          :class="keyClasses(key.midi)"
          :style="{ left: `${key.left}px` }"
          :data-midi="key.midi"
          :aria-label="`播放 ${key.name} ${solfegeForMidi(key.midi)}`"
          :title="`${key.name} · ${solfegeForMidi(key.midi)}`"
          @pointerdown.prevent="emit('play', key.midi)"
          @keydown.enter.prevent="emit('play', key.midi)"
          @keydown.space.prevent="emit('play', key.midi)"
        >
          <span v-if="key.midi === detectedMidi" class="key-dot"></span>
        </button>
      </div>
    </div>

    <div class="keyboard-foot">
      <span class="legend"><i class="legend-dot target"></i>目标音</span>
      <span class="legend"><i class="legend-dot detected"></i>当前检测</span>
      <span class="keyboard-tip">戴耳机练习，避免参考音被麦克风收进去</span>
    </div>
  </div>
</template>

<style scoped>
.keyboard-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.keyboard-head,
.keyboard-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--muted);
  font-size: 11px;
}

.keyboard-head span:first-child {
  color: var(--text-secondary);
}

.keyboard-range {
  font-variant-numeric: tabular-nums;
}

.scroll-tip {
  display: none;
  margin-left: auto;
  color: var(--teal);
  font-size: 9.5px;
  opacity: 0.8;
}

.keyboard-scroll {
  overflow-x: auto;
  overflow-y: hidden;
  padding: 2px 0 10px;
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
}

.keyboard {
  position: relative;
  height: 150px;
  margin: 0 auto;
  user-select: none;
  touch-action: manipulation;
}

.piano-key {
  position: absolute;
  top: 0;
  padding: 0;
  border: 0;
  cursor: pointer;
  font: inherit;
  -webkit-tap-highlight-color: transparent;
}

.piano-key.white {
  width: 36px;
  height: 150px;
  z-index: 1;
  border-right: 1px solid #c4ced8;
  border-radius: 0 0 7px 7px;
  background: linear-gradient(180deg, #f6f9fc 0%, #e8eef4 72%, #d9e2ea 100%);
  box-shadow:
    inset 0 -8px 10px rgba(40, 56, 71, 0.08),
    0 1px 0 rgba(255, 255, 255, 0.8);
  color: #5f7183;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  padding-bottom: 9px;
  transition:
    transform 80ms ease,
    background 160ms ease,
    box-shadow 160ms ease;
}

.piano-key.white:hover {
  background: linear-gradient(180deg, #ffffff 0%, #eef4f9 72%, #e2eaf2 100%);
}

.piano-key.white:active {
  transform: translateY(2px);
}

.piano-key.black {
  width: 24px;
  height: 94px;
  z-index: 3;
  border-radius: 0 0 5px 5px;
  background: linear-gradient(180deg, #26313d 0%, #111820 60%, #0a0e13 100%);
  box-shadow:
    inset 0 -5px 6px rgba(0, 0, 0, 0.55),
    0 3px 5px rgba(0, 0, 0, 0.38);
  transition:
    transform 80ms ease,
    background 160ms ease,
    box-shadow 160ms ease;
}

.piano-key.black:active {
  transform: translateY(2px);
}

.piano-key.target.white {
  background: linear-gradient(180deg, #e8fffb 0%, #c9faf1 68%, #a7f3e8 100%);
  box-shadow:
    inset 0 -8px 10px rgba(13, 148, 136, 0.1),
    0 0 0 2px rgba(45, 212, 191, 0.7),
    0 0 18px rgba(45, 212, 191, 0.3);
  color: #0f766e;
}

.piano-key.target.black {
  background: linear-gradient(180deg, #2dd4bf 0%, #0d9488 70%, #0f766e 100%);
  box-shadow:
    inset 0 -5px 6px rgba(0, 0, 0, 0.2),
    0 0 0 2px rgba(45, 212, 191, 0.55),
    0 0 16px rgba(45, 212, 191, 0.35);
}

.piano-key.in-tune.white {
  box-shadow:
    inset 0 -8px 10px rgba(13, 148, 136, 0.1),
    0 0 0 2px rgba(45, 212, 191, 0.9),
    0 0 26px rgba(45, 212, 191, 0.5);
}

.key-solfege {
  font-size: 9px;
  font-weight: 700;
  color: #0f766e;
  opacity: 0.9;
  pointer-events: none;
}

.key-label {
  font-size: 10px;
  font-weight: 600;
  opacity: 0.75;
  pointer-events: none;
}

.key-dot {
  position: absolute;
  bottom: 30px;
  left: 50%;
  width: 7px;
  height: 7px;
  margin-left: -3.5px;
  border-radius: 50%;
  background: var(--blue);
  box-shadow: 0 0 10px rgba(96, 165, 250, 0.8);
  pointer-events: none;
}

.black .key-dot {
  bottom: 12px;
}

.with-solfege .white .key-dot {
  bottom: 42px;
}

.keyboard-foot {
  flex-wrap: wrap;
  justify-content: flex-start;
}

.legend {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.legend-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.legend-dot.target {
  background: var(--teal);
}

.legend-dot.detected {
  background: var(--blue);
}

.keyboard-tip {
  margin-left: auto;
  opacity: 0.75;
}

@media (max-width: 900px) {
  .keyboard-range {
    display: none;
  }

  .scroll-tip {
    display: inline;
  }
}

@media (max-width: 720px) {
  .keyboard-tip {
    margin-left: 0;
    width: 100%;
  }
}
</style>
