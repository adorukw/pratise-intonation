<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue';
import {
  A4_OPTIONS,
  DEFAULT_SETTINGS,
  RANGE_OPTIONS,
  TOLERANCE_OPTIONS,
} from '../domain/settings';
import type { Settings } from '../domain/types';

const open = defineModel<boolean>('open', { required: true });
const settings = defineModel<Settings>('settings', { required: true });

defineProps<{
  devices: MediaDeviceInfo[];
  micReady: boolean;
}>();

const emit = defineEmits<{
  (event: 'device-change', deviceId: string): void;
  (event: 'refresh-devices'): void;
}>();

watch(open, (value) => {
  document.body.style.overflow = value ? 'hidden' : '';
});

onBeforeUnmount(() => {
  document.body.style.overflow = '';
});

function setLow(event: Event): void {
  const lowMidi = Number((event.target as HTMLSelectElement).value);
  settings.value.lowMidi = lowMidi;
  if (settings.value.highMidi < lowMidi) settings.value.highMidi = lowMidi;
}

function setHigh(event: Event): void {
  const highMidi = Number((event.target as HTMLSelectElement).value);
  settings.value.highMidi = highMidi;
  if (settings.value.lowMidi > highMidi) settings.value.lowMidi = highMidi;
}

function onDeviceChange(event: Event): void {
  emit('device-change', (event.target as HTMLSelectElement).value);
}

function resetSettings(): void {
  settings.value = { ...DEFAULT_SETTINGS, inputDeviceId: settings.value.inputDeviceId };
}
</script>

<template>
  <Transition name="drawer">
    <div v-if="open" class="settings-layer" @click.self="open = false">
      <aside class="settings-panel" role="dialog" aria-modal="true" aria-label="设置">
        <header class="settings-head">
          <div>
            <span class="eyebrow">Preferences</span>
            <h2>练习设置</h2>
          </div>
          <button
            type="button"
            class="close-btn"
            aria-label="关闭设置"
            @click="open = false"
          >
            ×
          </button>
        </header>

        <div class="settings-body">
          <section class="setting-group">
            <h3>音高基准</h3>
            <label class="field">
              <span>A4 频率</span>
              <select v-model.number="settings.a4">
                <option v-for="a4 in A4_OPTIONS" :key="a4" :value="a4">
                  {{ a4 }} Hz
                </option>
              </select>
            </label>
            <p class="hint">管弦乐常用 442 Hz；默认 440 Hz。</p>
          </section>

          <section class="setting-group">
            <h3>判定</h3>
            <label class="field">
              <span>容差</span>
              <select v-model.number="settings.toleranceCents">
                <option
                  v-for="tolerance in TOLERANCE_OPTIONS"
                  :key="tolerance"
                  :value="tolerance"
                >
                  ±{{ tolerance }} 音分
                </option>
              </select>
            </label>

            <label class="field volume-field duration-field">
              <span>检测时长</span>
              <input
                v-model.number="settings.evaluationSeconds"
                type="range"
                min="1.5"
                max="8"
                step="0.5"
              />
              <b>{{ settings.evaluationSeconds.toFixed(1) }}s</b>
            </label>
            <p class="hint">
              唱够这个时间后自动评分；评分取最后约 1.5 秒的稳定段，给起音和找音留出时间。
            </p>

            <label class="switch-row">
              <span>
                <strong>允许八度不同</strong>
                <small>音名正确即可，适合男女声音域差异</small>
              </span>
              <input v-model="settings.octaveAgnostic" type="checkbox" />
              <i class="switch" aria-hidden="true"></i>
            </label>
          </section>

          <section class="setting-group">
            <h3>显示</h3>
            <label class="switch-row">
              <span>
                <strong>显示唱名</strong>
                <small>在音名旁显示 do re mi fa sol la xi（固定唱名，C=do）</small>
              </span>
              <input v-model="settings.showSolfege" type="checkbox" />
              <i class="switch" aria-hidden="true"></i>
            </label>
          </section>

          <section class="setting-group">
            <h3>音域与出题</h3>
            <div class="range-row">
              <label class="field">
                <span>最低音</span>
                <select :value="settings.lowMidi" @change="setLow">
                  <option
                    v-for="option in RANGE_OPTIONS"
                    :key="option.midi"
                    :value="option.midi"
                  >
                    {{ option.name }}
                  </option>
                </select>
              </label>
              <label class="field">
                <span>最高音</span>
                <select :value="settings.highMidi" @change="setHigh">
                  <option
                    v-for="option in RANGE_OPTIONS"
                    :key="option.midi"
                    :value="option.midi"
                  >
                    {{ option.name }}
                  </option>
                </select>
              </label>
            </div>
            <p class="hint">随机出题会在这个范围内选音，也决定虚拟琴键的范围。</p>
          </section>

          <section class="setting-group">
            <h3>参考音与输入</h3>
            <label class="field">
              <span>参考音音色</span>
              <select v-model="settings.referenceMode">
                <option value="solfege">唱名（do re mi…）</option>
                <option value="tone">纯音</option>
              </select>
            </label>
            <p class="hint">
              唱名由浏览器实时合成，音高与目标音一致；变化音会借用基础唱名。
            </p>

            <label class="field">
              <span>麦克风</span>
              <select
                :value="settings.inputDeviceId"
                :disabled="!micReady && !devices.length"
                @change="onDeviceChange"
              >
                <option value="">系统默认</option>
                <option
                  v-for="device in devices"
                  :key="device.deviceId"
                  :value="device.deviceId"
                >
                  {{ device.label || '未命名麦克风' }}
                </option>
              </select>
            </label>
            <div class="device-actions">
              <button type="button" class="text-btn" @click="emit('refresh-devices')">
                刷新设备
              </button>
              <span v-if="!micReady" class="hint inline">先开始一次练习以授权麦克风</span>
            </div>

            <label class="field volume-field">
              <span>参考音音量</span>
              <input
                v-model.number="settings.referenceVolume"
                type="range"
                min="0.05"
                max="0.6"
                step="0.01"
              />
              <b>{{ Math.round(settings.referenceVolume * 100) }}%</b>
            </label>
          </section>

          <div class="headphone-note">
            <span aria-hidden="true">🎧</span>
            <p>
              练习时请戴耳机。外放会让麦克风拾取参考音，导致音高判断不准，严重时还会啸叫。
            </p>
          </div>

          <button type="button" class="reset-btn" @click="resetSettings">
            恢复默认设置
          </button>
        </div>
      </aside>
    </div>
  </Transition>
</template>

<style scoped>
.settings-layer {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  justify-content: flex-end;
  background: rgba(3, 6, 9, 0.62);
  backdrop-filter: blur(4px);
}

.settings-panel {
  width: min(430px, 100vw);
  height: 100%;
  overflow-y: auto;
  border-left: 1px solid var(--border);
  background:
    radial-gradient(circle at 100% 0%, rgba(45, 212, 191, 0.08), transparent 35%),
    #0d131a;
  box-shadow: -24px 0 70px rgba(0, 0, 0, 0.45);
}

.settings-head {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 24px 24px 18px;
  border-bottom: 1px solid var(--border);
  background: rgba(13, 19, 26, 0.9);
  backdrop-filter: blur(10px);
}

.eyebrow {
  color: var(--muted);
  font-size: 10px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
}

h2 {
  margin: 5px 0 0;
  font-family: var(--font-display);
  font-size: 27px;
  letter-spacing: -0.03em;
}

.close-btn {
  width: 34px;
  height: 34px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: transparent;
  color: var(--muted);
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  transition: 160ms ease;
}

.close-btn:hover {
  color: var(--text);
  border-color: var(--border-strong);
  background: rgba(255, 255, 255, 0.03);
}

.settings-body {
  padding: 22px 24px 40px;
}

.setting-group {
  padding-bottom: 22px;
  margin-bottom: 22px;
  border-bottom: 1px solid var(--border);
}

.setting-group h3 {
  margin: 0 0 14px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 12px;
  color: var(--muted);
  font-size: 12px;
}

.field select {
  min-width: 140px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #111a23;
  color: var(--text);
  font: inherit;
  outline: none;
}

.field select:focus {
  border-color: var(--teal);
}

.field select:disabled {
  opacity: 0.5;
}

.hint {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.55;
  opacity: 0.8;
}

.hint.inline {
  margin: 0;
}

.switch-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0 2px;
  cursor: pointer;
}

.switch-row span {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.switch-row strong {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
}

.switch-row small {
  color: var(--muted);
  font-size: 10.5px;
  line-height: 1.45;
}

.switch-row input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.switch {
  flex: 0 0 auto;
  position: relative;
  width: 42px;
  height: 24px;
  border-radius: 999px;
  background: #26313d;
  transition: 180ms ease;
}

.switch::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #91a3b5;
  transition: 180ms ease;
}

.switch-row input:focus-visible + .switch {
  outline: 2px solid color-mix(in srgb, var(--teal) 70%, white);
  outline-offset: 3px;
}

.switch-row input:checked + .switch {
  background: color-mix(in srgb, var(--teal) 30%, #26313d);
}

.switch-row input:checked + .switch::after {
  transform: translateX(18px);
  background: var(--teal);
  box-shadow: 0 0 10px rgba(45, 212, 191, 0.5);
}

.range-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.range-row .field {
  align-items: flex-start;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 8px;
}

.range-row .field select {
  width: 100%;
}

.device-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}

.text-btn {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--teal);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.text-btn:hover {
  text-decoration: underline;
}

.volume-field {
  display: grid;
  grid-template-columns: auto 1fr 36px;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
  margin-bottom: 0;
}

.duration-field {
  margin-top: 4px;
  margin-bottom: 5px;
}

.volume-field input[type='range'] {
  width: 100%;
  accent-color: var(--teal);
}

.volume-field b {
  color: var(--text-secondary);
  font-size: 11px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.headphone-note {
  display: flex;
  gap: 10px;
  padding: 13px;
  border: 1px solid color-mix(in srgb, var(--amber) 22%, var(--border));
  border-radius: 12px;
  background: color-mix(in srgb, var(--amber) 7%, transparent);
}

.headphone-note p {
  margin: 0;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.65;
}

.reset-btn {
  width: 100%;
  margin-top: 18px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.reset-btn:hover {
  color: var(--text);
  border-color: var(--border-strong);
}

.drawer-enter-active,
.drawer-leave-active {
  transition: opacity 180ms ease;
}

.drawer-enter-active .settings-panel,
.drawer-leave-active .settings-panel {
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
}

.drawer-enter-from .settings-panel,
.drawer-leave-to .settings-panel {
  transform: translateX(100%);
}

@media (max-width: 520px) {
  .settings-panel {
    width: 100vw;
  }
}
</style>
