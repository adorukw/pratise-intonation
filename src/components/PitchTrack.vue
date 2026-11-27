<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { centsOff, clamp, wrapCents } from '../domain/notes';
import type { PitchFrame, PracticeState } from '../domain/types';

const props = defineProps<{
  frames: PitchFrame[];
  targetHz: number | null;
  tolerance: number;
  octaveAgnostic: boolean;
  state: PracticeState;
  /** 自由练习没有固定目标音，以最近的等分音作为 0 音分。 */
  freeMode?: boolean;
}>();

const wrap = ref<HTMLDivElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);

const WINDOW_SECONDS = 8;
const COLORS = {
  teal: '#00aeec',
  amber: '#fb7299',
  blue: '#7c8cf8',
  muted: '#9499a0',
  grid: 'rgba(148, 153, 160, 0.16)',
  border: 'rgba(148, 153, 160, 0.24)',
};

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

function draw(): void {
  raf = requestAnimationFrame(draw);
  const element = canvas.value;
  if (!element || !width || !height) return;

  const ctx = element.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const padding = { left: 42, right: 14, top: 20, bottom: 24 };
  const plotWidth = Math.max(1, width - padding.left - padding.right);
  const plotHeight = Math.max(1, height - padding.top - padding.bottom);

  const centsToY = (cents: number) =>
    padding.top + ((100 - cents) / 200) * plotHeight;

  // 网格
  ctx.save();
  ctx.lineWidth = 1;
  ctx.font =
    '10px Inter, "PingFang SC", "Microsoft YaHei", ui-sans-serif, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (const cents of [100, 50, 0, -50, -100]) {
    const y = centsToY(cents);
    ctx.strokeStyle = cents === 0 ? COLORS.border : COLORS.grid;
    ctx.setLineDash(cents === 0 ? [4, 5] : []);
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(padding.left + plotWidth, y);
    ctx.stroke();

    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`${cents > 0 ? '+' : ''}${cents}`, padding.left - 8, y);
  }
  ctx.setLineDash([]);

  // 时间刻度
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let second = 0; second <= WINDOW_SECONDS; second += 2) {
    const x =
      padding.left + plotWidth - (second / WINDOW_SECONDS) * plotWidth;
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    ctx.moveTo(x, padding.top);
    ctx.lineTo(x, padding.top + plotHeight);
    ctx.stroke();

    const label =
      second === 0 ? '现在' : second === WINDOW_SECONDS ? `${second}s 前` : `-${second}s`;
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(label, x, padding.top + plotHeight + 8);
  }

  // 目标带 / 自由练习的音准带
  if (props.targetHz || props.freeMode) {
    const tolerance = clamp(props.tolerance, 0, 50);
    const top = centsToY(tolerance);
    const bottom = centsToY(-tolerance);

    ctx.fillStyle = 'rgba(0, 174, 236, 0.08)';
    ctx.fillRect(padding.left, top, plotWidth, bottom - top);

    ctx.strokeStyle = 'rgba(0, 174, 236, 0.42)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(padding.left, top);
    ctx.lineTo(padding.left + plotWidth, top);
    ctx.moveTo(padding.left, bottom);
    ctx.lineTo(padding.left + plotWidth, bottom);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(0, 143, 189, 0.86)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    const bandLabel = props.freeMode ? '音准带' : '目标带';
    ctx.fillText(
      `${bandLabel} ±${tolerance}¢`,
      padding.left + 8,
      top - 4,
    );
  }

  // 音高曲线
  // 出结果后冻结时间轴，方便回看本次曲线，而不是让它继续向左滚走。
  const lastFrameTime = props.frames.length
    ? props.frames[props.frames.length - 1].wallT
    : 0;
  const now =
    props.state === 'result' && lastFrameTime
      ? lastFrameTime
      : performance.now() / 1000;
  const cutoff = now - WINDOW_SECONDS - 0.5;
  let hasVoicedFrame = false;
  let previous: { x: number; y: number; time: number; cents: number } | null =
    null;

  ctx.save();
  ctx.beginPath();
  ctx.rect(padding.left, padding.top, plotWidth, plotHeight);
  ctx.clip();
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (const frame of props.frames) {
    if (frame.wallT < cutoff) continue;

    if (frame.f0 <= 0) {
      previous = null;
      continue;
    }

    hasVoicedFrame = true;
    const rawCents = props.targetHz
      ? centsOff(frame.f0, props.targetHz)
      : frame.cents;
    const displayCents = props.octaveAgnostic
      ? wrapCents(rawCents)
      : clamp(rawCents, -100, 100);
    const x =
      padding.left +
      plotWidth -
      ((now - frame.wallT) / WINDOW_SECONDS) * plotWidth;
    const y = centsToY(clamp(displayCents, -100, 100));

    if (previous && frame.wallT - previous.time < 0.28) {
      ctx.strokeStyle =
        Math.abs(displayCents) <= props.tolerance
          ? COLORS.teal
          : displayCents > 0
            ? COLORS.amber
            : COLORS.blue;
      ctx.beginPath();
      ctx.moveTo(previous.x, previous.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }

    previous = { x, y, time: frame.wallT, cents: displayCents };
  }

  if (previous) {
    const inTune = Math.abs(previous.cents) <= props.tolerance;
    const color = inTune
      ? COLORS.teal
      : previous.cents > 0
        ? COLORS.amber
        : COLORS.blue;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(previous.x, previous.y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  ctx.restore();

  // 空状态提示
  if (!hasVoicedFrame) {
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font =
      '12px Inter, "PingFang SC", "Microsoft YaHei", ui-sans-serif, sans-serif';
    const text = props.freeMode
      ? props.state === 'result'
        ? '这次没有检测到声音，重新开始试试'
        : props.state === 'listening'
          ? '唱一个音，连续音高曲线会出现在这里'
          : '开始检测后，这里会显示你的连续音高轨迹'
      : props.state === 'playing'
        ? '参考音播放中，准备好后唱一个长音'
        : props.state === 'result'
          ? '这次没有采集到稳定的音高，再试一次吧'
          : props.state === 'armed' || props.state === 'listening'
            ? '唱一个稳定的长音，曲线会出现在这里'
            : '开始练习后，这里会显示你的音高轨迹';
    ctx.fillText(text, padding.left + plotWidth / 2, padding.top + plotHeight / 2);
  }

  // 当前时间线
  ctx.strokeStyle = 'rgba(24, 25, 28, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding.left + plotWidth, padding.top);
  ctx.lineTo(padding.left + plotWidth, padding.top + plotHeight);
  ctx.stroke();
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
  <div ref="wrap" class="pitch-track">
    <canvas ref="canvas" class="pitch-canvas"></canvas>
  </div>
</template>

<style scoped>
.pitch-track {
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

.pitch-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

@media (max-width: 1023px) {
  .pitch-track {
    height: 200px;
    flex: 0 0 200px;
  }
}

@media (max-width: 640px) {
  .pitch-track {
    height: 180px;
    flex-basis: 180px;
  }
}
</style>
