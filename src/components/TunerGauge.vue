<script setup lang="ts">
import { computed } from 'vue';
import {
  centsOff,
  clamp,
  formatCents,
  formatHz,
  midiToName,
  wrapCents,
} from '../domain/notes';
import { solfegeForMidi } from '../domain/solfege';
import type { PitchFrame, PracticeState, TargetNote } from '../domain/types';

const props = defineProps<{
  frame: PitchFrame | null;
  target: TargetNote | null;
  tolerance: number;
  octaveAgnostic: boolean;
  showSolfege: boolean;
  state: PracticeState;
}>();

const hasVoice = computed(() => Boolean(props.frame && props.frame.f0 > 0));
const isPlaying = computed(() => props.state === 'playing');

const deviation = computed<number | null>(() => {
  if (!hasVoice.value || !props.target) return null;
  const raw = centsOff(props.frame!.f0, props.target.hz);
  return props.octaveAgnostic ? wrapCents(raw) : raw;
});

const displayNote = computed(() => {
  if (isPlaying.value && props.target) return props.target.name;
  if (hasVoice.value && props.frame) return midiToName(props.frame.midi);
  return '—';
});

const displayHz = computed(() => {
  if (isPlaying.value && props.target) return formatHz(props.target.hz);
  if (hasVoice.value && props.frame) return formatHz(props.frame.f0);
  return '—';
});

const solfege = computed(() => {
  if (!props.showSolfege) return '';
  if (isPlaying.value && props.target) return solfegeForMidi(props.target.midi);
  if (hasVoice.value && props.frame) return solfegeForMidi(props.frame.midi);
  return '';
});

const centsText = computed(() => {
  if (isPlaying.value) return '参考音';
  if (deviation.value == null) return '—';
  return formatCents(deviation.value);
});

const direction = computed(() => {
  if (isPlaying.value) return '播放中';
  if (deviation.value == null) {
    return props.state === 'result' ? '未检测到' : '等待发声';
  }
  if (Math.abs(deviation.value) <= props.tolerance) return '音准';
  return deviation.value > 0 ? '偏高' : '偏低';
});

const toneClass = computed(() => {
  if (isPlaying.value) return 'playing';
  if (deviation.value == null) return 'idle';
  if (Math.abs(deviation.value) <= props.tolerance) return 'in-tune';
  return deviation.value > 0 ? 'sharp' : 'flat';
});

const needleAngle = computed(() => {
  const value = clamp(deviation.value ?? 0, -50, 50);
  return (value / 50) * 75;
});

const needleStyle = computed(() => ({
  transform: `rotate(${needleAngle.value}deg)`,
  transformOrigin: '160px 160px',
  transformBox: 'view-box' as const,
  transition: 'transform 70ms linear',
}));

interface Tick {
  value: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function point(radius: number, angleDegrees: number) {
  const radians = (angleDegrees * Math.PI) / 180;
  return {
    x: 160 + radius * Math.sin(radians),
    y: 160 - radius * Math.cos(radians),
  };
}

const ticks = computed<Tick[]>(() => {
  const marks: Tick[] = [];
  for (let value = -50; value <= 50; value += 10) {
    const angle = (value / 50) * 75;
    const outer = point(118, angle);
    const inner = point(value % 25 === 0 ? 100 : 108, angle);
    marks.push({
      value,
      x1: outer.x,
      y1: outer.y,
      x2: inner.x,
      y2: inner.y,
    });
  }
  return marks;
});

const arcPath = computed(() => {
  const start = point(118, -75);
  const end = point(118, 75);
  return `M ${start.x} ${start.y} A 118 118 0 0 1 ${end.x} ${end.y}`;
});

const bandPath = computed(() => {
  const toleranceAngle = (clamp(props.tolerance, 0, 50) / 50) * 75;
  const start = point(118, -toleranceAngle);
  const end = point(118, toleranceAngle);
  return `M ${start.x} ${start.y} A 118 118 0 0 1 ${end.x} ${end.y}`;
});

const octaveHint = computed(() => {
  if (!hasVoice.value || !props.target || !props.frame) return '';
  const difference = props.frame.midi - props.target.midi;
  if (difference === 0 || ((difference % 12) + 12) % 12 !== 0) return '';
  const octaves = Math.round(difference / 12);
  if (octaves === 0) return '';
  return octaves > 0
    ? `高了 ${octaves} 个八度`
    : `低了 ${Math.abs(octaves)} 个八度`;
});
</script>

<template>
  <div class="gauge" :class="toneClass">
    <div class="gauge-readout">
      <span class="gauge-eyebrow">{{
        isPlaying ? '参考音' : '当前音高'
      }}</span>
      <div class="note-line">
        <span
          class="detected-note"
          :class="{ idle: !hasVoice && !isPlaying }"
        >
          {{ displayNote }}
        </span>
        <span v-if="solfege" class="solfege-badge">{{ solfege }}</span>
        <span class="detected-hz">{{ displayHz }}</span>
      </div>
      <div class="cents-line">
        <strong>{{ centsText }}</strong>
        <span>{{ direction }}</span>
      </div>
      <div v-if="octaveHint" class="octave-hint">{{ octaveHint }}</div>
    </div>

    <svg class="gauge-svg" viewBox="0 0 320 186" aria-hidden="true">
      <path class="gauge-track" :d="arcPath" />
      <path v-if="target" class="gauge-band" :d="bandPath" />

      <line
        v-for="tick in ticks"
        :key="tick.value"
        class="gauge-tick"
        :class="{ major: tick.value % 25 === 0 }"
        :x1="tick.x1"
        :y1="tick.y1"
        :x2="tick.x2"
        :y2="tick.y2"
      />

      <g class="needle-wrap" :style="needleStyle">
        <line class="needle" x1="160" y1="160" x2="160" y2="58" />
      </g>
      <circle class="needle-cap" cx="160" cy="160" r="8" />
      <circle class="needle-dot" cx="160" cy="58" r="3" />

      <text class="gauge-label" x="30" y="181">偏低</text>
      <text class="gauge-label center" x="160" y="181">0</text>
      <text class="gauge-label" x="290" y="181">偏高</text>
    </svg>
  </div>
</template>

<style scoped>
.gauge {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: 300px;
  padding: 18px 18px 10px;
}

.gauge::before {
  content: '';
  position: absolute;
  inset: 12% 18% 18%;
  border-radius: 999px;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--accent) 16%, transparent),
    transparent 70%
  );
  filter: blur(18px);
  opacity: 0.8;
  pointer-events: none;
  transition: background 220ms ease;
}

.gauge-readout {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: 132px;
}

.gauge-eyebrow {
  color: var(--muted);
  font-size: 12px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.note-line {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-top: 2px;
}

.detected-note {
  font-family: var(--font-display);
  font-size: clamp(52px, 8vw, 76px);
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.04em;
  color: var(--text);
  transition: color 180ms ease, opacity 180ms ease;
}

.detected-note.idle {
  color: var(--muted);
  opacity: 0.42;
}

.detected-hz {
  color: var(--muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.solfege-badge {
  align-self: center;
  padding: 4px 9px;
  border: 1px solid color-mix(in srgb, var(--teal) 30%, var(--border));
  border-radius: 999px;
  background: color-mix(in srgb, var(--teal) 9%, transparent);
  color: var(--teal);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 1;
  white-space: nowrap;
}

.cents-line {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-top: 8px;
  color: var(--accent);
  transition: color 180ms ease;
}

.cents-line strong {
  font-size: 24px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.cents-line span {
  color: var(--muted);
  font-size: 13px;
}

.octave-hint {
  margin-top: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--amber) 14%, transparent);
  color: var(--amber);
  font-size: 11px;
}

.gauge-svg {
  position: relative;
  z-index: 1;
  width: min(100%, 430px);
  margin-top: -8px;
  overflow: visible;
}

.gauge-track {
  fill: none;
  stroke: color-mix(in srgb, var(--border) 70%, transparent);
  stroke-width: 9;
  stroke-linecap: round;
}

.gauge-band {
  fill: none;
  stroke: color-mix(in srgb, var(--teal) 58%, transparent);
  stroke-width: 9;
  stroke-linecap: round;
}

.gauge-tick {
  stroke: color-mix(in srgb, var(--muted) 45%, transparent);
  stroke-width: 1.4;
}

.gauge-tick.major {
  stroke: color-mix(in srgb, var(--text) 46%, transparent);
  stroke-width: 2;
}

.needle-wrap {
  will-change: transform;
}

.needle {
  stroke: var(--accent);
  stroke-width: 3.5;
  stroke-linecap: round;
  filter: drop-shadow(0 0 8px color-mix(in srgb, var(--accent) 60%, transparent));
  transition: stroke 180ms ease;
}

.needle-cap {
  fill: var(--panel);
  stroke: var(--accent);
  stroke-width: 3;
  transition: stroke 180ms ease;
}

.needle-dot {
  fill: var(--accent);
  transition: fill 180ms ease;
}

.gauge-label {
  fill: var(--muted);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-anchor: end;
}

.gauge-label.center {
  text-anchor: middle;
}

.gauge.in-tune {
  --accent: var(--teal);
}

.gauge.sharp {
  --accent: var(--amber);
}

.gauge.flat {
  --accent: var(--blue);
}

.gauge.playing {
  --accent: var(--violet);
}

.gauge.idle {
  --accent: var(--muted);
}
</style>
