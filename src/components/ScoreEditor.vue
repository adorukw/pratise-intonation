<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { formatScoreText, parseScoreText, totalDuration } from '../domain/score';

const props = defineProps<{
  initialText: string;
}>();

const open = defineModel<boolean>('open', { required: true });

const emit = defineEmits<{
  (event: 'apply', text: string): void;
}>();

const draft = ref(props.initialText);

const parsed = computed(() => parseScoreText(draft.value));
const score = computed(() => parsed.value.score);
const duration = computed(() =>
  score.value ? totalDuration(score.value.notes) : 0,
);

watch(open, (value) => {
  document.body.style.overflow = value ? 'hidden' : '';
  if (value) draft.value = props.initialText;
});

onBeforeUnmount(() => {
  document.body.style.overflow = '';
});

function apply(): void {
  if (!parsed.value.score) return;
  emit('apply', formatScoreText(parsed.value.score.notes));
  open.value = false;
}

function insertExample(): void {
  draft.value = [
    'C4 0.7',
    'C4 0.7',
    'G4 0.7',
    'G4 0.7',
    'A4 0.7',
    'A4 0.7',
    'G4 1.2',
  ].join('\n');
}
</script>

<template>
  <Transition name="editor">
    <div v-if="open" class="editor-layer" @click.self="open = false">
      <section
        class="editor-panel"
        role="dialog"
        aria-modal="true"
        aria-label="编辑曲谱"
      >
        <header class="editor-head">
          <div>
            <h2>编辑曲谱</h2>
            <p>每行一个音：音名 + 持续秒数</p>
          </div>
          <button
            type="button"
            class="close-btn"
            aria-label="关闭曲谱编辑器"
            @click="open = false"
          >
            ×
          </button>
        </header>

        <div class="editor-body">
          <div class="syntax-card">
            <code>C4 0.8</code>
            <code>D4 0.8</code>
            <code>C#4 1</code>
            <span>支持 <b>C#4</b>、<b>Bb3</b>，时长单位是秒。</span>
          </div>

          <textarea
            v-model="draft"
            class="score-input"
            spellcheck="false"
            aria-label="曲谱文本"
            placeholder="C4 0.8&#10;D4 0.8&#10;E4 1.2"
          ></textarea>

          <div class="editor-meta">
            <span v-if="score" class="ok">
              {{ score.notes.length }} 个音 · {{ duration.toFixed(1) }} 秒
            </span>
            <span v-else class="bad">
              {{ parsed.error }}
            </span>
            <button type="button" class="text-btn" @click="insertExample">
              插入示例
            </button>
          </div>

          <div v-if="score" class="preview">
            <span
              v-for="(note, index) in score.notes"
              :key="`${note.name}-${index}`"
              class="preview-note"
            >
              <b>{{ note.name }}</b>
              <small>{{ note.duration }}s</small>
            </span>
          </div>
          <div v-else class="preview empty">
            修好格式后，这里会显示音符预览。
          </div>
        </div>

        <footer class="editor-foot">
          <button type="button" class="btn btn-ghost" @click="open = false">
            取消
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="!score"
            @click="apply"
          >
            应用曲谱
          </button>
        </footer>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.editor-layer {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(24, 25, 28, 0.3);
  backdrop-filter: blur(3px);
}

.editor-panel {
  display: flex;
  flex-direction: column;
  width: min(560px, 100%);
  max-height: min(680px, 90dvh);
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: #fff;
  box-shadow: var(--shadow-lg);
}

.editor-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 18px 13px;
  border-bottom: 1px solid var(--border);
}

h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 22px;
  letter-spacing: -0.03em;
}

.editor-head p {
  margin-top: 3px;
  color: var(--muted);
  font-size: 10.5px;
}

.close-btn {
  width: 30px;
  height: 30px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
  color: var(--muted);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.close-btn:hover {
  color: var(--teal);
  border-color: rgba(0, 174, 236, 0.4);
  background: var(--blue-soft);
}

.editor-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 14px 18px;
}

.syntax-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 7px;
  margin-bottom: 10px;
  padding: 8px 10px;
  border: 1px solid rgba(0, 174, 236, 0.14);
  border-radius: 9px;
  background: var(--blue-soft);
  color: var(--muted);
  font-size: 10px;
}

.syntax-card code {
  padding: 2px 5px;
  border: 1px solid rgba(0, 174, 236, 0.16);
  border-radius: 4px;
  background: #fff;
  color: #0077a8;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
}

.syntax-card span {
  flex-basis: 100%;
}

.syntax-card b {
  color: #0077a8;
  font-weight: 600;
}

.score-input {
  width: 100%;
  min-height: 170px;
  resize: vertical;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  outline: none;
  background: #f8fafc;
  color: var(--text);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 1.6;
}

.score-input:focus {
  border-color: rgba(0, 174, 236, 0.55);
  box-shadow: 0 0 0 3px rgba(0, 174, 236, 0.09);
}

.editor-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 7px;
  font-size: 10px;
}

.editor-meta .ok {
  color: #0088bb;
}

.editor-meta .bad {
  color: #d9547c;
}

.text-btn {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--teal);
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}

.text-btn:hover {
  text-decoration: underline;
}

.preview {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 10px;
}

.preview-note {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
  padding: 3px 6px;
  border: 1px solid rgba(0, 174, 236, 0.18);
  border-radius: 5px;
  background: #fff;
  color: #0077a8;
  font-size: 10px;
}

.preview-note small {
  color: var(--muted);
  font-size: 8.5px;
}

.preview.empty {
  padding: 8px 0;
  color: var(--muted);
  font-size: 10px;
}

.editor-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  background: #fff;
}

.editor-enter-active,
.editor-leave-active {
  transition: opacity 160ms ease;
}

.editor-enter-active .editor-panel,
.editor-leave-active .editor-panel {
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.editor-enter-from,
.editor-leave-to {
  opacity: 0;
}

.editor-enter-from .editor-panel,
.editor-leave-to .editor-panel {
  transform: translateY(10px) scale(0.985);
}

@media (max-width: 520px) {
  .editor-layer {
    align-items: flex-end;
    padding: 0;
  }

  .editor-panel {
    width: 100%;
    max-height: 92dvh;
    border-radius: 16px 16px 0 0;
  }

  .score-input {
    min-height: 130px;
  }
}
</style>
