<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { midiToName } from '../domain/notes';
import { totalDuration } from '../domain/score';
import type { PitchFrame, PracticeState, ScoreNote } from '../domain/types';

const props = defineProps<{
  notes: ScoreNote[];
  frames: PitchFrame[];
  startTime: number;
  elapsed: number;
  currentIndex: number;
  tolerance: number;
  state: PracticeState;
  /** 滑动窗口显示的秒数。 */
  windowSeconds?: number;
  /** MIDI 模式使用不同的空状态提示。 */
  midiMode?: boolean;
}>();

const wrap = ref<HTMLDivElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);

const COLORS = {
  blue: '#00aeec',
  blueSoft: 'rgba(0, 174, 236, 0.15)',
  bluePale: '#eefaff',
  pink: '#fb7299',
  muted: '#9499a0',
  grid: 'rgba(148, 153, 160, 0.13)',
  border: 'rgba(148, 153, 160, 0.22)',
  text: '#4b5563',
};

const duration = computed(() => totalDuration(props.notes));
const windowSize = computed(() => props.windowSeconds ?? 16);
const visibleStart = computed(() => {
  if (duration.value <= windowSize.value) return 0;
  const current = Math.max(0, Math.min(duration.value, props.elapsed));
  return Math.max(
    0,
    Math.min(
      duration.value - windowSize.value,
      current - windowSize.value * 0.35,
    ),
  );
});
const visibleEnd = computed(() =>
  Math.min(duration.value, visibleStart.value + windowSize.value),
);
const layout = computed(() =>
  props.notes.map((note, index) => ({
    note,
    index,
    start: note.start,
    end: note.start + note.duration,
  })),
);
const midiBounds = computed(() => {
  if (!props.notes.length) return { min: 55, max: 72 };
  const values = props.notes.map((note) => note.midi);
  const min = Math.min(...values) - 3;
  const max = Math.max(...values) + 3;
  return {
    min: Math.max(24, min),
    max: Math.min(108, Math.max(min + 10, max)),
  };
});

let raf = 0;
let observer: ResizeObserver | null = null;
let width = 0;
let height = 0;
let dpr = 1;

function resize(): void {
  if (!wrap.value || !canvas.value) return;
  const rect = wrap.value.getBoundingClientRect();
  width = Math.max(1, rect.width);
  height = Math.max(1, rect.height);
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.value.width = Math.round(width * dpr);
  canvas.value.height = Math.round(height * dpr);
}

function findLayoutAt(time: number) {
  if (!layout.value.length) return null;
  for (const item of layout.value) {
    if (time < item.end) return item;
  }
  return layout.value[layout.value.length - 1];
}

function draw(): void {
  raf = requestAnimationFrame(draw);
  const element = canvas.value;
  if (!element || !width || !height) return;
  const ctx = element.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const padding = { left: 34, right: 14, top: 18, bottom: 22 };
  const plotWidth = Math.max(1, width - padding.left - padding.right);
  const plotHeight = Math.max(1, height - padding.top - padding.bottom);
  const total = duration.value;

  if (!total || !layout.value.length) {
    ctx.fillStyle = COLORS.muted;
    ctx.font =
      '11px Inter, "PingFang SC", "Microsoft YaHei", ui-sans-serif, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('还没有可练习的音符', padding.left + plotWidth / 2, height / 2);
    return;
  }

  const { min, max } = midiBounds.value;
  const midiToY = (midi: number) =>
    padding.top +
    ((max - midi) / Math.max(1, max - min)) * plotHeight;
  const start = visibleStart.value;
  const end = visibleEnd.value;
  const span = Math.max(0.01, end - start);
  const timeToX = (time: number) =>
    padding.left + ((time - start) / span) * plotWidth;

  ctx.font =
    '9px Inter, "PingFang SC", "Microsoft YaHei", ui-sans-serif, sans-serif';
  ctx.textBaseline = 'middle';

  // 横向音高网格
  for (let midi = Math.ceil(min); midi <= Math.floor(max); midi++) {
    const y = midiToY(midi);
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(padding.left + plotWidth, y);
    ctx.stroke();

    if (midi % 12 === 0) {
      ctx.fillStyle = COLORS.muted;
      ctx.textAlign = 'right';
      ctx.fillText(midiToName(midi), padding.left - 7, y);
    }
  }

  // 时间刻度：跟随当前窗口移动
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const tickStep = span > 24 ? 8 : span > 12 ? 4 : 2;
  const firstTick = Math.ceil(start / tickStep) * tickStep;
  for (let second = firstTick; second <= end + 0.01; second += tickStep) {
    const x = timeToX(second);
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    ctx.moveTo(x, padding.top);
    ctx.lineTo(x, padding.top + plotHeight);
    ctx.stroke();
    ctx.fillStyle = COLORS.muted;
    const label = second >= 60
      ? `${Math.floor(second / 60)}:${String(Math.round(second % 60)).padStart(2, '0')}`
      : `${Math.round(second)}s`;
    ctx.fillText(label, x, padding.top + plotHeight + 7);
  }

  // 目标音符块
  const activeIndex = props.currentIndex;
  for (const item of layout.value) {
    if (item.end < start || item.start > end) continue;
    const x1 = timeToX(Math.max(item.start, start));
    const x2 = timeToX(Math.min(item.end, end));
    const y = midiToY(item.note.midi);
    const w = Math.max(2, x2 - x1 - 2);
    const h = Math.max(10, Math.min(16, plotHeight / Math.max(8, max - min)));

    let fill = COLORS.bluePale;
    let stroke = COLORS.blueSoft;
    let textColor = COLORS.text;

    if (props.state === 'result' || item.index < activeIndex) {
      fill = 'rgba(0, 174, 236, 0.16)';
      stroke = 'rgba(0, 174, 236, 0.35)';
      textColor = '#0077a8';
    }
    if (item.index === activeIndex && props.state !== 'result') {
      fill = COLORS.blue;
      stroke = COLORS.blue;
      textColor = '#fff';
    }

    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x1 + 1, y - h / 2, w, h, 4);
    ctx.fill();
    ctx.stroke();

    if (w >= 15) {
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font =
        '8.5px Inter, "PingFang SC", "Microsoft YaHei", ui-sans-serif, sans-serif';
      ctx.fillText(item.note.name, x1 + 1 + w / 2, y);
    }
  }

  // 用户音高轨迹
  // 从中间片段开始时，音频时间轴起点可能为负数，不能用 > 0 判断。
  const hasStart = props.startTime !== 0;
  let previous: { x: number; y: number; time: number; inTune: boolean } | null =
    null;

  if (hasStart) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(padding.left, padding.top, plotWidth, plotHeight);
    ctx.clip();
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const frame of props.frames) {
      if (frame.f0 <= 0) {
        previous = null;
        continue;
      }

      const relative = frame.t - props.startTime;
      if (relative < 0 || relative > total + 0.2) continue;

      const target = findLayoutAt(relative);
      const midi = frame.midi + frame.cents / 100;
      const x = timeToX(Math.min(total, relative));
      const y = midiToY(midi);
      const inTune = Boolean(
        target &&
          target.note.midi === frame.midi &&
          Math.abs(frame.cents) <= props.tolerance,
      );

      if (
        previous &&
        relative - previous.time < 0.18 &&
        previous.inTune === inTune
      ) {
        ctx.strokeStyle = inTune ? COLORS.blue : COLORS.pink;
        ctx.beginPath();
        ctx.moveTo(previous.x, previous.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      } else if (previous && relative - previous.time < 0.18) {
        ctx.strokeStyle = inTune ? COLORS.blue : COLORS.pink;
        ctx.beginPath();
        ctx.moveTo(previous.x, previous.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }

      previous = { x, y, time: relative, inTune };
    }

    if (previous) {
      const color = previous.inTune ? COLORS.blue : COLORS.pink;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(previous.x, previous.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  // 播放头
  const playTime = Math.min(total, Math.max(0, props.elapsed));
  if (hasStart && playTime >= start && playTime <= end) {
    const playX = timeToX(playTime);
    ctx.strokeStyle = 'rgba(0, 174, 236, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(playX, padding.top);
    ctx.lineTo(playX, padding.top + plotHeight);
    ctx.stroke();
  }

  // 提示文字
  if ((!hasStart || (props.state === 'armed' && !previous)) && (props.midiMode || props.state === 'armed')) {
    ctx.fillStyle = COLORS.muted;
    ctx.font =
      '11px Inter, "PingFang SC", "Microsoft YaHei", ui-sans-serif, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hint = props.midiMode
      ? props.state === 'playing'
        ? '示例播放中，点「开始跟唱」从当前位置进入检测'
        : props.state === 'armed'
          ? '从当前进度开始唱'
          : props.state === 'result'
            ? '练习完成'
            : '拖动进度选择片段，再开始跟唱'
      : props.state === 'playing'
        ? '先听一遍参考，再准备跟唱'
        : props.state === 'armed'
          ? '从第一个音开始唱'
          : props.state === 'result'
            ? '练习完成'
            : '点击开始，先听参考再跟唱';
    const centerX = padding.left + plotWidth / 2;
    const centerY = padding.top + plotHeight / 2;
    const textWidth = ctx.measureText(hint).width;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.strokeStyle = 'rgba(148, 153, 160, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(
      centerX - textWidth / 2 - 9,
      centerY - 10,
      textWidth + 18,
      20,
      10,
    );
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = COLORS.muted;
    ctx.fillText(hint, centerX, centerY);
  }
}

onMounted(() => {
  resize();
  observer = new ResizeObserver(resize);
  if (wrap.value) observer.observe(wrap.value);
  raf = requestAnimationFrame(draw);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  observer?.disconnect();
  observer = null;
});
</script>

<template>
  <div ref="wrap" class="score-track">
    <canvas ref="canvas" class="score-canvas"></canvas>
  </div>
</template>

<style scoped>
.score-track {
  position: relative;
  flex: 1 1 auto;
  width: 100%;
  min-height: 150px;
  height: auto;
  border: 1px solid var(--border);
  border-radius: 12px;
  background:
    linear-gradient(180deg, #fbfdff, #f5f9fc),
    radial-gradient(circle at 50% 0%, rgba(0, 174, 236, 0.04), transparent 60%);
  overflow: hidden;
}

.score-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

@media (max-width: 1023px) {
  .score-track {
    height: 200px;
    flex: 0 0 200px;
  }
}

@media (max-width: 640px) {
  .score-track {
    height: 180px;
    flex-basis: 180px;
  }
}
</style>
