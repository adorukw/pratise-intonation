# SoundFont 钢琴音色实现原理

以下前端路径相对于 `client/`。本文说明 Intone 当前如何加载 `src/assets/soundfonts/TimGM6mb.sf2`，并在浏览器里播放钢琴音色。

相关文件：

- `src/modules/practice/audio/AudioEngine.ts`
- `src/modules/practice/composables/usePracticeSession.ts`
- `src/modules/practice/domain/types.ts`
- `src/modules/practice/domain/settings.ts`
- `src/modules/practice/components/SettingsPanel.vue`
- `src/assets/soundfonts/TimGM6mb.sf2`
- `vite.config.ts`

---

## 1. 先理解 SoundFont

### 1.1 SoundFont 不是音频文件

`.sf2` 不是 MP3/WAV 那种“一整段音频”。

它更像一个采样乐器库，里面包含：

- 采样音频数据（PCM）
- 预设（Preset）
- 乐器（Instrument）
- 音区（Zone）
- 键位/力度映射
- 循环点、根音、音高修正
- 包络、滤波器、音量等合成参数

可以简单理解为：

```text
SoundFont
  └─ Preset（例如 Piano 1）
       └─ Instrument（例如 Piano 1）
            └─ Zone（不同键位范围/力度范围）
                 └─ Sample（真实钢琴录音）
                 └─ Generator（根音、循环、音量、包络、滤波等参数）
```

浏览器不能直接 `<audio src="TimGM6mb.sf2">`。  
必须由 SoundFont 解析器和合成器读取这些数据，再实时生成音频。

### 1.2 TimGM6mb 里的钢琴

根据当前文件解析结果：

| 项目 | 数值 |
| --- | --- |
| 文件大小 | 约 5.8MB |
| 格式 | SoundFont 2（SF2） |
| 预设数 | 136 |
| 总采样数 | 520 |
| 钢琴预设 | Bank 0 / Program 0：Piano 1 |
| 钢琴独立采样 | 9 个 |
| 钢琴采样数据 | 约 0.6MB |

虽然整个文件是 5.8MB，但播放钢琴时，合成器只会使用钢琴预设对应的采样和参数；其他 GM 音色暂时不用。

当前应用完整加载整个 SF2，而不是只提取钢琴。这样以后要加弦乐、长笛等 GM 音色时，可以直接切换 Program。

---`

## 2. 浏览器端整体架构

```text
Vite 构建
  ├─ TimGM6mb.sf2 通过 ?url 内联成 data URL
  └─ spessasynth_processor.min.js 通过 ?raw 内联成字符串

页面运行
  ├─ AudioContext
  ├─ AudioWorklet.addModule(blob URL)
  ├─ WorkletSynthesizer
  ├─ SoundBankManager.addSoundBank(sf2)
  ├─ programChange(0, 0) 选择钢琴
  └─ noteOn / noteOff 播放音符
```

核心是把“解析 SF2”和“音频合成”放到 AudioWorklet 里：

- 主线程只负责调度 MIDI 事件
- AudioWorklet 在音频线程里完成采样播放、变调、包络和混音
- 避免主线程卡顿影响声音

---

## 3. 构建阶段：SF2 和 Worklet 如何进入单 HTML

### 3.1 引入 SF2

`src/modules/practice/audio/AudioEngine.ts`：

```ts
import soundFontUrl from '../../../assets/soundfonts/TimGM6mb.sf2?url';
```

Vite 会把 `.sf2` 转换成资源 URL。

当前 `vite.config.ts` 中：

```ts
build: {
  target: 'es2020',
  cssCodeSplit: false,
  assetsInlineLimit: 100000000,
}
```

`assetsInlineLimit` 很大，所以 5.8MB 的 SF2 会以 base64 data URL 的形式内联进 JS，再由 `vite-plugin-singlefile` 最终合进单个 `dist/index.html`。

### 3.2 引入 AudioWorklet 处理器

```ts
import workletProcessorSource from
  'spessasynth_lib/dist/spessasynth_processor.min.js?raw';
```

`?raw` 会把处理器源码作为字符串导入。

由于 `AudioWorklet.addModule()` 需要一个 URL，代码运行时用 Blob 创建临时模块：

```ts
const blob = new Blob([workletProcessorSource], {
  type: 'application/javascript',
});
const url = URL.createObjectURL(blob);

await ctx.audioWorklet.addModule(url);
URL.revokeObjectURL(url);
```

这样不需要额外的 `.js` 文件，仍然可以保持单 HTML。

### 3.3 构建体积

当前构建结果：

```text
dist/index.html  约 9.26MB
gzip             约 6.18MB
```

体积主要来自：

- SF2 文件：约 5.8MB
- SF2 base64 膨胀
- Worklet 处理器：约 820KB
- 应用代码和 MIDI 资源

---

## 4. 运行时加载流程

入口是 `AudioEngine.ensureSoundFont()`：

```ts
async ensureSoundFont(): Promise<boolean> {
  if (this.soundFontSynth) return true;
  if (this.soundFontPromise) return this.soundFontPromise;

  this.soundFontPromise = (async () => {
    try {
      await this.initOutput();
      const ctx = this.ctx;
      if (!ctx) return false;
      if (!ctx.audioWorklet) {
        throw new Error('当前浏览器不支持 AudioWorklet');
      }

      // 1. 注册 AudioWorklet 处理器
      if (!this.workletModuleLoaded) {
        const blob = new Blob([workletProcessorSource], {
          type: 'application/javascript',
        });
        const url = URL.createObjectURL(blob);
        try {
          await ctx.audioWorklet.addModule(url);
        } finally {
          URL.revokeObjectURL(url);
        }
        this.workletModuleLoaded = true;
      }

      // 2. 读取内联的 SF2
      const response = await fetch(soundFontUrl);
      if (!response.ok) throw new Error('SoundFont 加载失败');
      const soundFont = await response.arrayBuffer();

      // 3. 创建合成器
      const synth = new WorkletSynthesizer(ctx);

      // 4. 创建主音量节点
      const gain = ctx.createGain();
      gain.gain.value = 0.6;
      synth.connect(gain);
      gain.connect(ctx.destination);

      // 5. 把 SF2 交给合成器
      await synth.soundBankManager.addSoundBank(soundFont, 'gm');
      await synth.isReady;

      // 6. 选择 Bank 0 / Program 0：钢琴
      synth.programChange(0, 0);

      this.soundFontSynth = synth;
      this.soundFontGain = gain;
      return true;
    } catch (error) {
      console.warn('SoundFont piano unavailable:', error);
      this.soundFontPromise = null;
      return false;
    }
  })();

  return this.soundFontPromise;
}
```

要点：

1. **按需加载**：只有真正选择钢琴并播放时才加载。
2. **Promise 缓存**：并发调用不会重复加载。
3. **Worklet 只注册一次**：`workletModuleLoaded` 防止重复 `addModule`。
4. **加载失败自动回退**：返回 `false`，调用方切换到纯音。
5. **只创建一个合成器**：避免多个 `WorkletSynthesizer` 同时占用资源。

---

## 5. 选择钢琴音色

`programChange(0, 0)` 表示：

```text
MIDI Channel 0
Bank 0
Program 0 → Piano 1
```

TimGM6mb 中的 Piano 1 对应真实的钢琴采样区。

后续如果要做“弦乐 / 长笛”等音色，可以继续使用同一个合成器，只需要发送不同的 Program Change，例如：

```ts
synth.programChange(0, 48); // Strings Ensemble
```

当前版本只使用了 Program 0。

---

## 6. 钢琴音符如何播放

`spessasynth_lib` 内部会根据 MIDI 音符和控制参数完成：

- 根据 MIDI 音高查找对应采样区
- 处理根音和音高修正
- 用合适的播放速率进行变调
- 按力度选择音量/采样层
- 处理循环点、包络、滤波器
- 混合到 AudioWorklet 输出

我们不需要手动处理这些细节，只需要发送 MIDI 事件：

```ts
synth.noteOn(0, midi, velocity, { time: when });
synth.noteOff(0, midi, { time: when + duration + 0.02 });
```

- `0`：MIDI 通道
- `midi`：MIDI 音高，例如 C4 = 60
- `velocity`：1–127
- `{ time }`：AudioContext 时间轴上的绝对秒数

因此可以提前调度整段旋律，而不需要每一帧手动播放。

---

## 7. 单音参考音

调用链：

```text
startNote()
  └─ playReferenceAndWait()
       ├─ ensureSoundFont()
       └─ playReference(..., mode: 'piano')
            └─ playPianoTone()
                 ├─ noteOn(...)
                 └─ noteOff(...)
```

### 7.1 先加载

```ts
async playReferenceAndWait(...) {
  let effectiveMode = mode;
  if (mode === 'piano' && !(await this.ensureSoundFont())) {
    effectiveMode = 'tone';
  }
  this.playReference(hz, midi, duration, volume, effectiveMode);
  // 等待参考音结束
}
```

如果 SoundFont 加载失败，会自动降级为纯音。

### 7.2 调度单个钢琴音

```ts
private playPianoTone(
  midi: number,
  when: number,
  duration: number,
  velocity: number,
): number {
  const synth = this.soundFontSynth;
  if (!synth || !this.ctx) return 0;

  const safeDuration = Math.max(0.05, duration);
  const midiVelocity = Math.min(
    127,
    Math.max(1, Math.round(velocity * 127)),
  );
  const delay = Math.max(0, (when - this.ctx.currentTime) * 1000);
  const token = this.pianoToken;

  const startTimer = window.setTimeout(() => {
    this.pianoTimers.delete(startTimer);
    if (token !== this.pianoToken) return;
    synth.noteOn(0, midi, midiVelocity);

    const offTimer = window.setTimeout(() => {
      this.pianoTimers.delete(offTimer);
      if (token === this.pianoToken) synth.noteOff(0, midi);
    }, safeDuration * 1000);
    this.pianoTimers.add(offTimer);
  }, delay);

  this.pianoTimers.add(startTimer);
  return when + safeDuration;
}
```

### 7.3 主音量

```ts
private setPianoVolume(volume: number): void {
  if (!this.soundFontGain || !this.ctx) return;
  const gain = Math.min(1.2, Math.max(0.02, volume * 2.4));
  this.soundFontGain.gain.setTargetAtTime(
    gain,
    this.ctx.currentTime,
    0.015,
  );
}
```

`referenceVolume` 设置会映射到这个 GainNode。音符力度和整体音量是两层控制：

```text
每音 velocity → 合成器内部音量
referenceVolume → 钢琴总线 GainNode
```

---

## 8. 音阶 / 序列播放

音阶和 MIDI 示例都使用 `SequenceTone[]`：

```ts
interface SequenceTone {
  midi: number;
  hz: number;
  start: number;
  duration: number;
  velocity?: number;
}
```

钢琴分支在 `AudioEngine.playSequence()` 中：

```ts
if (mode === 'piano' && this.soundFontSynth) {
  const synth = this.soundFontSynth;
  let active = true;
  this.setPianoVolume(volume);
  this.clearPianoTimers();

  this.sequenceStop = () => {
    active = false;
    this.clearPianoTimers();
    synth.stopAll(true);
  };

  for (const tone of tones) {
    const noteEnd = tone.start + tone.duration;
    if (noteEnd <= offset) continue;

    const playFrom = Math.max(tone.start, offset);
    const playDuration = noteEnd - playFrom;
    if (playDuration <= 0.02) continue;

    const when = startAt + (playFrom - offset);
    const delay = Math.max(0, (when - ctx.currentTime) * 1000);
    const midiVelocity = Math.round(
      Math.min(1, Math.max(0.35, 0.35 + (tone.velocity ?? 0.8) * 0.65)) *
        127,
    );

    const startTimer = window.setTimeout(() => {
      this.pianoTimers.delete(startTimer);
      if (!active) return;

      synth.noteOn(0, tone.midi, midiVelocity);

      const offTimer = window.setTimeout(() => {
        this.pianoTimers.delete(offTimer);
        if (active) synth.noteOff(0, tone.midi);
      }, Math.max(40, playDuration * 1000));
      this.pianoTimers.add(offTimer);
    }, delay);
    this.pianoTimers.add(startTimer);
  }
}
```

这里有几个关键点：

- `tone.start` 是相对曲谱开头的绝对时间
- `offset` 支持从中间进度开始播放
- 已经结束的音符直接跳过
- 跨过起点仍在播放的音符，会从 offset 处开始截断播放
- 每个音符由主线程定时器在临近开始时发送 `noteOn`
- 停止时清空所有 timer，并调用 `stopAll(true)`

### 8.0 为什么不能一次性调度整首

`spessasynth_core` 的 `processMessage()` 会把 `options.time > currentTime` 的 MIDI 事件放进内部 `eventQueue`：

```ts
if (time > this.currentTime) {
  this.eventQueue.push({ message, channelOffset, time });
  this.eventQueue.sort((e1, e2) => e1.time - e2.time);
}
```

`stopAll(true)` 只停止当前正在发声的 voice，**不会清空 eventQueue**。

所以如果一开始就把整首 4 分钟的 576 个 `noteOn` 全部提前塞进 worklet：

- 按 R 重新播放时，旧队列中的未来 noteOn 仍会继续触发
- 切换页面时，旧队列也不会消失
- 结果就是旧曲和新曲叠加，听起来像多个音频同时播放

当前实现改为主线程定时器逐个触发，停止时 `clearPianoTimers()` 可以彻底取消后续音符，从根本上避免这个问题。

### 8.1 音阶参考音

音阶模式仍然走原来的流程：

```text
startSequence()
  └─ playSequenceAndWait()
       ├─ ensureSoundFont()
       └─ playSequence(..., mode: 'piano')
```

所以音阶参考音也会使用钢琴音色。

### 8.2 MIDI 示例播放

MIDI 模式有独立的音色设置：

```ts
let midiInstrument = settings.value.midiInstrument;

if (midiInstrument === 'piano') {
  const loaded = await e.ensureSoundFont();
  if (!loaded) {
    midiInstrument = 'tone';
    error.value = '钢琴音色加载失败，已临时切换为纯音。';
  }
}

e.playSequence(
  tones,
  settings.value.referenceVolume,
  midiInstrument,
  startAt,
);
```

默认 `midiInstrument = 'piano'`，所以 MIDI 示例默认就是钢琴。

如果用户不想加载钢琴，可以在设置中切到「纯音」。

---

## 9. 停止和释放

### 停止

```ts
this.sequenceStop = () => {
  active = false;
  this.clearPianoTimers();
  synth.stopAll(true);
};
```

停止分三层：

1. `clearPianoTimers()` 取消所有尚未开始的音符
2. `stopAll(true)` 立即结束当前正在发声的音符
3. `pianoToken++` 让已经排队的回调失效

`stopReference()` 会调用当前停止函数，因此以下操作都会停止钢琴：

- 重新播放
- 取消练习
- 停止 MIDI 示例
- 切换曲目
- 离开页面

### 销毁

```ts
this.soundFontSynth?.destroy();
this.soundFontSynth = null;
this.soundFontGain?.disconnect();
this.soundFontGain = null;
this.soundFontPromise = null;
this.workletModuleLoaded = false;
```

最后关闭 AudioContext。

---

## 10. 单 HTML 下的完整数据流

```text
src/assets/soundfonts/TimGM6mb.sf2
        │
        │ Vite ?url + assetsInlineLimit
        ▼
base64 data URL
        │
        │ fetch(dataUrl).arrayBuffer()
        ▼
ArrayBuffer
        │
        │ soundBankManager.addSoundBank()
        ▼
WorkletSynthesizer
        │
        │ programChange(0, 0)
        ▼
Piano 1
        │
        │ noteOn / noteOff
        ▼
AudioWorklet 音频线程
        │
        ▼
GainNode → AudioContext.destination → 耳机/扬声器
```

---

## 11. 为什么需要 AudioWorklet

SoundFont 合成需要：

- 实时读取采样
- 变调
- 循环
- 包络
- 滤波
- 多音符混合

这些操作如果放在主线程，会和 Vue 渲染、Canvas 重绘、麦克风检测抢 CPU，容易产生爆音和卡顿。

AudioWorklet 运行在独立音频线程，主线程只发送 MIDI 事件：

```text
主线程：noteOn / noteOff 消息
音频线程：采样播放、变调、包络、混音
```

当前项目仍然在主线程做麦克风音高检测，但钢琴输出已经在 AudioWorklet 里。

---

## 12. 浏览器要求

- 需要 Web Audio API
- 需要 `AudioWorklet`
- 需要安全上下文：`localhost` 或 HTTPS
- 首次播放需要用户手势，浏览器才允许启动 AudioContext
- 不支持 AudioWorklet 的浏览器会自动回退纯音

---

## 13. 当前限制

1. **只使用钢琴 Program 0**
   - SF2 已完整加载
   - 后续可以发送其他 Program Change 添加 GM 音色

2. **单 HTML 体积较大**
   - 约 9.26MB
   - gzip 约 6.18MB
   - 这是完整 SF2 内联的代价

3. **首次加载会有一点等待**
   - 需要解析 SF2 和初始化 AudioWorklet
   - 加载完成后会复用

4. **SoundFont 授权**
   - `TimGM6mb.sf2` 为 GPL-2
   - 如果公开分发项目，需要确认整体许可证兼容性

5. **暂时没有做音色切换界面**
   - 当前只在设置中提供钢琴/纯音选择
   - 后续可以扩展成 GM 音色列表

---

## 14. 后续可扩展方向

- 在 MIDI 工具栏直接选择钢琴、弦乐、长笛等 Program
- 读取 SF2 预设列表并显示中文/英文名称
- 为不同音色保存独立音量
- 使用 `decodedSampleBudget` 限制大 SoundFont 的内存占用
- 支持多个 MIDI 通道和打击乐通道
- 把音高检测也迁移到 AudioWorklet
- 使用 Worker 版合成器进一步降低主线程压力

---

## 15. 一句话总结

当前实现不是“播放一个钢琴音频文件”，而是：

> 浏览器加载完整 SF2 采样库，AudioWorklet 中的 `WorkletSynthesizer` 根据 MIDI 音符实时选择钢琴采样、变调、加包络并混合输出；主线程只负责选择音色和调度 `noteOn/noteOff`。
