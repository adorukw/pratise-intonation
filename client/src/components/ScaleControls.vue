<script setup lang="ts">
import { computed } from 'vue';
import {
  DIRECTION_LABELS, makeScaleScore, PATTERN_OPTIONS, SCALE_DIRECTION_OPTIONS,
  SCALE_LABELS, SCALE_PATTERNS, SCALE_ROOT_OPTIONS, SCALE_TYPE_OPTIONS, TEMPO_OPTIONS,
} from '../domain/score';
import type { Settings } from '../domain/types';

const settings = defineModel<Settings>({ required: true });
defineProps<{ disabled: boolean }>();

const patterns = computed(() => {
  const { scaleDirection, scaleType } = settings.value;
  return PATTERN_OPTIONS.map(key => {
    const { notes } = makeScaleScore(60, scaleType, scaleDirection, 0.8, key);
    return { key, notes, ...SCALE_PATTERNS[key] };
  });
});
</script>

<template>
  <fieldset class="scale-controls" :disabled="disabled" aria-label="音阶练习设置">
    <div class="patterns" role="group" aria-label="练习音型">
      <button
        v-for="pattern in patterns" :key="pattern.key"
        type="button" :aria-pressed="settings.scalePattern === pattern.key"
        @click="settings.scalePattern = pattern.key"
      >
        <svg viewBox="0 0 80 32" aria-hidden="true">
          <rect
            v-for="(note, i) in pattern.notes" :key="i"
            :x="i * 80 / pattern.notes.length" :y="26 - (note.midi - 60) * 2"
            :width="80 / pattern.notes.length - 1.5" height="4" rx="2"
            fill="currentColor"
          />
        </svg>
        {{ pattern.label }}
      </button>
    </div>
    <div class="fields">
      <div class="key">
        <button type="button" aria-label="降低半音" :disabled="settings.scaleRootMidi <= SCALE_ROOT_OPTIONS[0].midi"
          @click="settings.scaleRootMidi--">−</button>
        <select v-model.number="settings.scaleRootMidi" aria-label="根音">
          <option v-for="root in SCALE_ROOT_OPTIONS" :key="root.midi" :value="root.midi">
            {{ root.name }}
          </option>
        </select>
        <button type="button" aria-label="升高半音" :disabled="settings.scaleRootMidi >= SCALE_ROOT_OPTIONS.at(-1)!.midi"
          @click="settings.scaleRootMidi++">+</button>
      </div>
      <label>音阶
        <select v-model="settings.scaleType">
          <option v-for="type in SCALE_TYPE_OPTIONS" :key="type" :value="type">{{ SCALE_LABELS[type] }}</option>
        </select>
      </label>
      <label>方向
        <select v-model="settings.scaleDirection">
          <option v-for="dir in SCALE_DIRECTION_OPTIONS" :key="dir" :value="dir">{{ DIRECTION_LABELS[dir] }}</option>
        </select>
      </label>
      <label>速度
        <select v-model.number="settings.scaleBpm">
          <option v-for="bpm in TEMPO_OPTIONS" :key="bpm" :value="bpm">{{ bpm }} BPM</option>
        </select>
      </label>
    </div>
    <p><strong>跟练提示</strong>{{ SCALE_PATTERNS[settings.scalePattern].tip }}</p>
  </fieldset>
</template>

<style scoped>
.scale-controls { min-width: 0; flex: none; margin: 0 0 8px; padding: 0; border: 0; font-size: 12px; }
.patterns { display: grid; grid-template-columns: repeat(6, 1fr); gap: 7px; }
button, select { color: var(--text-secondary); background: white; border: 1px solid var(--border); cursor: pointer; border-radius: 8px; }
button:disabled, select:disabled { cursor: default; opacity: .65; }
button:enabled:hover, select:enabled:hover { border-color: var(--teal); }
.patterns button { padding: 6px 2px; font-weight: 600; }
.patterns svg { display: block; width: 62px; height: 25px; margin: 0 auto 3px; color: #8d9ce8; }
.patterns [aria-pressed=true] { background: var(--blue-soft); color: #007ba6; border-color: var(--teal); }
.patterns [aria-pressed=true] svg { color: #00a9e0; }
.fields, label, .key { display: flex; align-items: center; }
.fields { gap: 8px; justify-content: space-between; margin: 12px 0 9px; flex-wrap: wrap; }
label { color: #68727f; gap: 6px; }
select, .key button { height: 32px; padding: 0 6px; }
.key button { width: 32px; font-size: 16px; color: #008cbf; }
.key select { border-radius: 0; font-weight: 600; min-width: 62px; }
.key button:first-child { border-radius: 8px 0 0 8px; border-right: 0; }
.key button:last-child { border-radius: 0 8px 8px 0; border-left: 0; }
p { color: var(--text-secondary); line-height: 1.6; }
strong { margin-right: 8px; color: #007ea9; }
@media (max-width: 610px) {
  .patterns { grid-template-columns: repeat(3, 1fr); }
  .fields { display: grid; grid-template-columns: 1fr 1fr; }
  select { flex: 1; min-width: 0; }
}
</style>
