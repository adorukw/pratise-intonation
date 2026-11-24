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
  gap: 6px;
}

.keyboard-head,
.keyboard-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--muted);
  font-size: 10px;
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
  padding: 2px 0 6px;
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
}

.keyboard {
  position: relative;
  height: 118px;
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
  height: 118px;
  z-index: 1;
  border-right: 1px solid #e1e6eb;
  border-bottom: 1px solid #dfe4e9;
  border-radius: 0 0 6px 6px;
  background: linear-gradient(180deg, #ffffff 0%, #f8fafc 70%, #eef2f6 100%);
  box-shadow:
    inset 0 -6px 8px rgba(24, 25, 28, 0.035),
    0 1px 2px rgba(24, 25, 28, 0.04);
  color: #61666d;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  padding-bottom: 7px;
  transition:
    transform 80ms ease,
    background 160ms ease,
    box-shadow 160ms ease;
}

.piano-key.white:hover {
  background: linear-gradient(180deg, #ffffff 0%, #f2faff 70%, #e6f6ff 100%);
}

.piano-key.white:active {
  transform: translateY(2px);
}

.piano-key.black {
  width: 24px;
  height: 74px;
  z-index: 3;
  border-radius: 0 0 5px 5px;
  background: linear-gradient(180deg, #3a414b 0%, #252a31 55%, #171a1f 100%);
  box-shadow:
    inset 0 -4px 5px rgba(0, 0, 0, 0.45),
    0 2px 4px rgba(24, 25, 28, 0.24);
  transition:
    transform 80ms ease,
    background 160ms ease,
    box-shadow 160ms ease;
}

.piano-key.black:active {
  transform: translateY(2px);
}

.piano-key.target.white {
  background: linear-gradient(180deg, #f0fbff 0%, #d9f5ff 68%, #b9ebff 100%);
  box-shadow:
    inset 0 -6px 8px rgba(0, 174, 236, 0.08),
    0 0 0 2px rgba(0, 174, 236, 0.72),
    0 0 18px rgba(0, 174, 236, 0.2);
  color: #0077a8;
}

.piano-key.target.black {
  background: linear-gradient(180deg, #35c6f2 0%, #00a1d6 65%, #008cbb 100%);
  box-shadow:
    inset 0 -4px 5px rgba(0, 0, 0, 0.16),
    0 0 0 2px rgba(0, 174, 236, 0.55),
    0 0 14px rgba(0, 174, 236, 0.26);
}

.piano-key.in-tune.white {
  box-shadow:
    inset 0 -6px 8px rgba(0, 174, 236, 0.08),
    0 0 0 2px rgba(0, 174, 236, 0.9),
    0 0 24px rgba(0, 174, 236, 0.33);
}

.key-solfege {
  font-size: 8.5px;
  font-weight: 700;
  color: #00a1d6;
  opacity: 0.9;
  pointer-events: none;
}

.key-label {
  font-size: 9px;
  font-weight: 600;
  opacity: 0.72;
  pointer-events: none;
}

.key-dot {
  position: absolute;
  bottom: 25px;
  left: 50%;
  width: 7px;
  height: 7px;
  margin-left: -3.5px;
  border-radius: 50%;
  background: var(--pink);
  box-shadow: 0 0 0 3px rgba(251, 114, 153, 0.16);
  pointer-events: none;
}

.black .key-dot {
  bottom: 10px;
}

.with-solfege .white .key-dot {
  bottom: 36px;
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
  background: var(--pink);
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
