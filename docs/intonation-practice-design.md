# 网页版个人音准练习工具 · 技术方案

> 目标：在浏览器里完成「播放参考音 → 用户演唱 → 实时识别音高 → 与目标音对比 → 给出评分」的闭环。
>
> 文档性质：方案设计（含技术选型、核心算法、数据结构、实现步骤）。
> 适用场景：个人练习、单声部人声、纯前端、本地处理、无需账号与后端。
> 实现状态：仓库中已按本方案完成 Vue 3 版 MVP。

---

## 0. 30 秒结论

- **技术栈**：Vite + Vue 3 + TypeScript + Web Audio API + `pitchy`（音高检测）+ Canvas 2D（可视化）。
- **部署形态**：纯静态站点（GitHub Pages / Vercel / Netlify），PWA 可选；音频只在本地处理。
- **MVP 做法**：`getUserMedia` 获取麦克风 → `AnalyserNode` 取时域数据 → `pitchy` 检测基频 → 转成 MIDI/音分 → 实时显示 + 统计评分。
- **进阶做法**：把检测搬进 `AudioWorklet`，使用自研 YIN 或打包后的检测库，降低主线程抖动与延迟。
- **关键前提**：练习时戴耳机。否则参考音会被麦克风收进去，干扰检测，甚至啸叫。
- **默认判定**：按音级判定（允许低/高八度），可切换为严格八度；容差默认 ±20 音分。

---

## 1. 产品目标与范围

### 1.1 核心使用闭环

1. **出题**：用户点虚拟琴键，或由系统随机选一个目标音（如 E4）。
2. **给参考**：播放该音的参考音 1.2–2 秒，界面显示音名。
3. **演唱**：参考音结束后进入监听，用户唱出该音（建议用「啊」或「哦」持续音）。
4. **实时反馈**：显示当前检测到的音名、频率、相对目标音的音分偏差；音准表指针和音高曲线同步变化。
5. **判定**：持续到设定时长后自动结束（默认 4 秒，可调，或用户手动停止），计算平均偏差、命中率、稳定度并评分。
6. **下一题**：显示结果，进入下一音。

### 1.2 MVP 功能范围

- 四种练习模式：**单音 / 音阶 / MIDI / 自由**。
- 单音模唱：虚拟钢琴键盘选音、随机出题。
- 音阶练习：根音 + 大调/自然小调/五声音阶 + 上行/下行/上下行。
- MIDI 曲谱：读取单旋律 MIDI（内置示例 + 本地导入），支持进度选段、示例播放、跟唱检测、整体移调。
- 自由练习：不需要参考音，持续检测任意演唱；显示当前音名、频率、音分、连续轨迹、最近音符、在调率、音域和稳定度。
- 音阶/MIDI 使用钢琴卷轴式音高轨迹：蓝色目标音块 + 实时演唱曲线 + 播放头；MIDI 使用 16 秒滑动窗口。
- 实时音高显示：当前音名 + 频率 + 音分偏差。
- 唱名提示：目标音、当前音、琴键、结果都显示 do re mi fa sol la xi（固定唱名，C=do）。
- 参考音可选「唱名 / 纯音 / 钢琴」音色；钢琴使用完整 SF2 SoundFont 在浏览器内合成。
- 单音检测时长可调（默认 4 秒，1.5–8 秒），并显示实时计时条。
- 高频操作快捷键：`Space` / `R` / `A` / `N`。
- 桌面端单屏布局，尽量不出现页面滚动条。
- 音准表（指针式）+ 单音音高轨迹。
- 目标音高带（容差范围）可视化。
- 单音评分：平均偏差、命中率、稳定度、等级。
- 音阶/MIDI 评分：整体分数、逐音结果、唱准数量、平均偏差、命中率；MIDI 只评分本次实际练到的片段。
- 设置：A4 基准（440/442）、容差、单音检测时长、音域、麦克风设备、参考音音量、参考音音色、MIDI 示例音色、唱名显示。
- 内置使用指南：工具用法、MIDI 曲谱、评分解读、四周音准路线、声乐基础、七天入门计划、常见问题。
- 本地历史记录（`localStorage`），不联网。
- 桌面 Chrome / Edge / Safari，移动端 Chrome / iOS Safari（需实测）。

### 1.3 后续功能（非 MVP）

- 琶音、音程、随机旋律模唱。
- 录音回放（`MediaRecorder` + IndexedDB）。
- 自适应出题：根据历史薄弱音加权。
- 节拍器、母音/音域对比练习、更多 GM 音色。
- 统计面板：各音准确率热力图、偏高/偏低倾向、练习时长。
- Web MIDI 键盘输入。
- PWA 离线安装、屏幕常亮。
- 更鲁棒的神经网络音高检测（CREPE，WebAssembly/ONNX）。

### 1.4 非目标（第一阶段明确不做）

- 复音识别、和弦听辨。
- 歌曲自动伴奏、歌词对齐、旋律评分。
- 账号、云同步、社交、排行榜。
- 服务端音频分析（延迟高、隐私差、成本高）。

### 1.5 关键指标

| 指标 | 目标 |
| --- | --- |
| 稳态元音检测误差 | 干净环境下 ≤ ±5 音分（理想 ≤ ±3） |
| 端到端显示延迟 | 目标 60–100 ms |
| 界面刷新 | 60 fps；音高轨迹不卡顿 |
| 主线程 CPU | 桌面 < 15%，中端手机 < 30% |
| 首屏体积 | < 300 KB gzip（不含可选钢琴采样） |
| 隐私 | 音频不上传、不记录，除非用户主动录音 |

---

## 2. 技术难点与总体结论

| 难点 | 说明 | 方案 |
| --- | --- | --- |
| 浏览器实时基频检测 | 需要低延迟、抗八度错误、对噪声有一定鲁棒性 | Web Audio + MPM/YIN，单声部假设 |
| 参考音与演唱互相干扰 | 扬声器播放会被麦克风拾取，造成误判/啸叫 | 默认分时播放；强烈建议耳机；关闭系统回声消除 |
| “唱对”如何定义 | 音名对、八度对、偏差多少算准、持续多久 | 音分制 + 容差 + 最短持续时间 + 起音段跳过 |
| 实时可视化 | 每帧更新不能触发 Vue 全量重渲染 | Canvas 2D + `requestAnimationFrame` + ref 缓冲 |
| 跨浏览器/移动端 | 自动播放策略、AudioWorklet 支持、麦克风权限 | 用户手势初始化、特性检测、主线程方案兜底 |
| 人声特性 | 颤音、滑音、起音不稳、换声区 | 中值滤波、跳过起音、统计用中位数/去除离群值 |

**结论**：这是一个**单声部、实时、纯前端音频**问题，不需要后端。难点不在业务，而在音频链路和判定细节。

---

## 3. 技术选型

### 3.1 推荐组合

| 层 | 选择 | 理由 |
| --- | --- | --- |
| 构建 | **Vite** | 启动快、静态产物简单、适合 SPA |
| 框架 | **Vue 3 + TypeScript** | Composition API 适合把音频/状态机封装成 composable；模板写 UI 直观 |
| 样式 | **原生 CSS**（或 Tailwind） | 个人项目减少依赖；CSS 变量足够做蓝白主题和响应式 |
| 状态 | **ref / computed / composable** | Vue 自带响应式，无需额外状态库；设置用 `localStorage` 持久化 |
| 音频 | **Web Audio API** | 浏览器原生、低延迟、无需插件 |
| 音高检测（MVP） | **pitchy**（McLeod Pitch Method，FFT 自相关） | 体积小、精度好、API 简单、适合人声 |
| 音高检测（进阶） | 自研 **YIN** in AudioWorklet | 可控、可优化、无主线程抖动 |
| 可视化 | **Canvas 2D** | 高频重绘性能好；SVG 适合静态指针 |
| 测试 | **Vitest** + **Playwright** | 纯函数单测 + 浏览器端到端 |
| 部署 | 静态托管 + 可选 PWA | 无服务器、HTTPS 即可用麦克风 |

### 3.2 为什么这样选

- **不用 Nuxt / Next.js**：没有 SSR/SEO/后端需求，纯 SPA 更简单，静态部署成本最低。
- **MVP 不上 AudioWorklet**：主线程 `AnalyserNode + pitchy` 半天能跑通，足够验证核心体验；把检测封装成接口，后续无痛替换。
- **不上 Tone.js**：MVP 只需要播放几个参考音，原生 `OscillatorNode + GainNode` 就够；Tone.js 会增加包体和概念负担。以后要做复杂编曲/采样再引入。
- **不上 CREPE**：神经网络检测在噪声下更稳，但模型大、算力高、移动端延迟不可控；先解决 90% 的安静环境练习场景。
- **不做服务端检测**：音频上传会引入延迟、隐私和成本问题，且浏览器端已足够准。

### 3.3 音高算法对比

| 算法 | 原理 | 优点 | 缺点 | 适用 |
| --- | --- | --- | --- | --- |
| 自相关 / ACF | 找波形重复周期 | 简单 | 易八度错误、低音差 | 入门 |
| **MPM**（pitchy） | 归一化自相关 + 清晰度 | 快、准、实现成熟 | 低音需要更长窗口 | **MVP 首选** |
| **YIN** | 差值函数 + 累积均值归一化 | 抗八度错误、人声常用 | 朴素实现计算量大 | Worklet 进阶 |
| CREPE | CNN 分类音高 | 噪声/语音下鲁棒 | 模型大、延迟高 | 后续可选 |

---

## 4. 总体架构

```text
┌──────────────────────────────────────────────────────────────┐
│                         Vue UI 层                            │
│  App.vue · PianoKeyboard · TunerGauge · PitchTrack            │
│  SettingsPanel · ResultCard · HistoryCard                    │
└───────────────▲──────────────────────────────┬───────────────┘
                │ 状态/事件                     │ 用户操作
┌───────────────┴──────────────────────────────▼───────────────┐
│                      应用/领域层                              │
│  usePracticeSession（状态机、计时、评分，composable）          │
│  notes.ts（Hz/MIDI/音名/音分） · scoring.ts · settings.ts      │
│  设置与历史：localStorage                                     │
└───────────────▲──────────────────────────────┬───────────────┘
                │ PitchFrame                    │ play/stop/config
┌───────────────┴──────────────────────────────▼───────────────┐
│                        音频层                                 │
│  AudioEngine：AudioContext、getUserMedia、参考音、监听开关     │
│  ├─ AnalyserNode + pitchy（MVP，主线程）                      │
│  └─ AudioWorklet + YIN（进阶，音频线程）                      │
└───────────────▲──────────────────────────────┬───────────────┘
                │ 麦克风                         │ 参考音
         getUserMedia                     Oscillator → Gain → 输出
```

### 4.1 模块职责

| 模块 | 职责 | 不负责 |
| --- | --- | --- |
| `AudioEngine` | 创建/恢复 AudioContext、申请麦克风、参考音播放、持续输出 `PitchFrame` | 业务判定、UI |
| `PitchDetector` | 输入时域帧，输出 `f0 + clarity` | 平滑、评分 |
| `PitchTracker` | 门限、去野值、八度修正、中值平滑、切音 | 音频设备管理 |
| `PracticeSession` | 状态机（待机/播放/监听/结果）、起音检测、收集帧、调用评分 | 具体音频算法 |
| `notes.ts` | Hz ↔ MIDI ↔ 音名 ↔ 音分 | 状态 |
| `scoring.ts` | 根据帧和目标音计算指标与等级 | UI 文案 |
| UI 组件 | 渲染、交互、设置 | 直接操作音频节点 |

### 4.2 关键设计原则

1. **音频层与 UI 解耦**：UI 只消费 `PitchFrame`，方便从主线程切到 Worklet。
2. **检测与判定解耦**：检测只回答“基频是多少”；判定回答“唱得准不准”。
3. **实时显示与评分使用不同平滑策略**：显示可以平滑，评分尽量保留真实波动。
4. **所有音高统一用“音分”表达偏差**，比 Hz 差更符合音乐直觉。

---

## 5. 音频与音高检测设计

### 5.1 音频图

```text
麦克风 MediaStream
  └─ MediaStreamAudioSourceNode
       └─ BiquadFilter(highpass, 70Hz)     // 去掉低频隆隆声
            ├─ AnalyserNode                 // MVP：主线程读取时域数据
            │    └─（可选）Gain(0) → destination  // 保证部分浏览器持续拉取
            └─ AudioWorkletNode             // 进阶：音频线程检测
                 └─ port.postMessage(PitchFrame)

参考音（独立支路，只在播放时存在）
  Oscillator / PeriodicWave
    └─ GainNode（ADSR 包络）
         └─ destination
```

> **绝对不要**把麦克风直接连到 `destination`，否则会啸叫。
> 如果发现某些浏览器里未连接到输出的 `AnalyserNode` 不刷新数据，可以接一个 `GainNode(gain=0)` 到 `destination` 作为“拉取器”。

### 5.2 采集参数与约束

```ts
const stream = await navigator.mediaDevices.getUserMedia({
  audio: {
    channelCount: 1,
    echoCancellation: false, // 会削弱/扭曲人声，练唱时关闭
    noiseSuppression: false, // 可能把长音“切碎”，默认关闭
    autoGainControl: false,  // 会改变音量包络，关闭
  },
});
```

> 如果环境噪声很大，可以提供一个开关让用户尝试开启 `noiseSuppression`，但默认关闭。
> 不同浏览器对这些约束的支持不一致，可用 `track.getSettings()` 检查实际生效值。

| 参数 | MVP 值 | 说明 |
| --- | --- | --- |
| 采样率 | 设备默认（常见 48 kHz） | 不强制指定，避免设备拒绝 |
| `fftSize` | 2048 | 48 kHz 下约 42.7 ms 窗口；可覆盖到约 70 Hz |
| 低音男声 | 4096 | 85 ms 窗口，延迟增加，但低音更稳 |
| 分析频率 | 40–60 Hz（跟随 rAF，设上限） | 每帧检测一次；高刷屏要节流，避免无谓开销 |
| 检测范围 `fmin` | 65 Hz（C2） | 可按用户音域调整 |
| 检测范围 `fmax` | 1200 Hz（D6） | 人声足够；器乐可调高 |
| 清晰度门限 | ≥ 0.85 | 低于门限视为无声/噪声 |
| RMS 门限 | 约 0.003（-50 dBFS） | 建议启动时校准环境噪声 |
| 中值滤波 | 5 帧 | 约 80 ms；抑制单帧跳变 |
| 评分容差 | ±20 音分 | 可调 ±10 / ±20 / ±35 |
| 检测时长 | 默认 4 s，可调 1.5–8 s | 给找音和稳定留时间；评分取最后约 1.5 s |
| 静音结束 | 0.6 s | 短于这个时间的换气/停顿不结束 |

### 5.3 音高检测实现

#### 方案 A：MVP 使用 `pitchy`

```ts
import { PitchDetector } from 'pitchy';

const analyser = ctx.createAnalyser();
analyser.fftSize = 2048;
const buffer = new Float32Array(analyser.fftSize);
const detector = PitchDetector.forFloat32Array(analyser.fftSize);

function readPitch() {
  analyser.getFloatTimeDomainData(buffer);

  let rms = 0;
  for (let i = 0; i < buffer.length; i++) rms += buffer[i] * buffer[i];
  rms = Math.sqrt(rms / buffer.length);

  let f0 = 0;
  let clarity = 0;
  if (rms > 0.003) {
    [f0, clarity] = detector.findPitch(buffer, ctx.sampleRate);
    if (clarity < 0.85) f0 = 0;
  }

  return { t: ctx.currentTime, f0, clarity, rms };
}
```

`pitchy` 内部是 MPM（McLeod Pitch Method），返回 `[频率, 清晰度]`。清晰度是很好的“是否可信”指标。

#### 方案 B：进阶使用 YIN（AudioWorklet）

YIN 的核心步骤：

1. 对帧 `x` 计算差值函数：
   `d(τ) = Σ (x[j] - x[j+τ])²`
2. 累积均值归一化：
   `d'(τ) = d(τ) / ((1/τ) Σ_{k=1..τ} d(k))`
3. 在 `[τmin, τmax]` 内找第一个低于阈值（如 0.15）的局部极小值。
4. 抛物线插值细化周期，`f0 = sampleRate / τ`。
5. `clarity = 1 - d'(τ)`。

参考实现（可放进 AudioWorklet）：

```ts
function detectYin(
  x: Float32Array,
  sampleRate: number,
  fmin = 65,
  fmax = 1200,
  threshold = 0.15,
): { f0: number; clarity: number } {
  const tauMin = Math.max(2, Math.floor(sampleRate / fmax));
  const tauMax = Math.min(
    Math.floor(sampleRate / fmin),
    Math.floor(x.length / 2),
  );

  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    const n = x.length - tau;
    for (let j = 0; j < n; j++) {
      const delta = x[j] - x[j + tau];
      sum += delta * delta;
    }
    d[tau] = sum;
  }

  const cmnd = new Float32Array(tauMax + 1);
  let running = 0;
  cmnd[0] = 1;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    cmnd[tau] = running === 0 ? 1 : (d[tau] * tau) / running;
  }

  let tau = tauMin;
  while (tau <= tauMax) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) tau++;

      const prev = cmnd[tau - 1] ?? cmnd[tau];
      const next = cmnd[tau + 1] ?? cmnd[tau];
      const denom = prev - 2 * cmnd[tau] + next;
      const shift = denom === 0 ? 0 : (0.5 * (prev - next)) / denom;

      return {
        f0: sampleRate / (tau + shift),
        clarity: 1 - cmnd[tau],
      };
    }
    tau++;
  }

  // 没有低于阈值：退化为全局最小值；清晰度交给调用方判断
  let best = tauMin;
  for (let t = tauMin + 1; t <= tauMax; t++) {
    if (cmnd[t] < cmnd[best]) best = t;
  }
  return {
    f0: sampleRate / best,
    clarity: 1 - cmnd[best],
  };
}
```

> 性能提示：朴素 YIN 是 `O(N·τmax)`。48 kHz、2048 帧、约 90 次/秒时，桌面可用，低端手机可能吃力。优化方式：
> - 先低通到 2 kHz 再 2:1 降采样到 24 kHz；
> - 帧长 1024、hop 256–512；
> - 或用 FFT 计算自相关/差值函数；
> - 或直接使用 `pitchy` 的 FFT 实现。

### 5.4 后处理：从“频率”到“可信的音高”

检测器会输出毛刺、八度跳变和静音噪声，必须做后处理。

```ts
export interface RawPitchFrame {
  t: number;
  f0: number;
  clarity: number;
  rms: number;
}

export class PitchTracker {
  private history: number[] = [];
  private prevF0 = 0;

  update(raw: RawPitchFrame): RawPitchFrame {
    let f0 = raw.f0;

    // 1) 门限：太弱或不可信 → 视为无声
    if (raw.rms < 0.003 || raw.clarity < 0.85) f0 = 0;

    // 2) 八度修正：只有发生明显八度跳变时才修正
    f0 = this.fixOctave(f0);

    // 3) 中值滤波：抑制单帧毛刺，保留颤音的大体形状
    if (f0 > 0) {
      this.history.push(f0);
      if (this.history.length > 5) this.history.shift();
      const sorted = [...this.history].sort((a, b) => a - b);
      f0 = sorted[Math.floor(sorted.length / 2)];
      this.prevF0 = f0;
    } else {
      this.history = [];
    }

    return { ...raw, f0 };
  }

  private fixOctave(f0: number): number {
    if (!f0 || !this.prevF0) return f0;

    const ratio = Math.log2(f0 / this.prevF0);
    if (Math.abs(ratio) < 0.75) return f0; // 小于约 900 音分，不处理

    let best = f0;
    let bestDist = Math.abs(ratio);
    for (const k of [0.5, 2]) {
      const candidate = f0 * k;
      if (candidate < 65 || candidate > 1200) continue;
      const dist = Math.abs(Math.log2(candidate / this.prevF0));
      if (dist < bestDist) {
        best = candidate;
        bestDist = dist;
      }
    }
    return bestDist < 0.25 ? best : f0;
  }
}
```

注意事项：

- **八度修正会有“锁死”风险**：上面的实现适合处理短时跳变，但如果用户真的换了一个八度并持续演唱，修正器可能一直把它拉回旧八度。实际实现应加一个“持续新音高”计数器：连续 N 帧（约 150 ms）都指向新八度时，接受新值并更新 `prevF0`。
- **中值滤波会让颤音变平**，但用于显示和评分可以接受；若想保留颤音，可只对显示层平滑，评分层用原始帧。
- **起音段**（前 100–200 ms）常有滑音/气息，评分时跳过，避免“还没站稳就扣分”。
- **刻意滑音**是练习内容时，应关闭八度修正或提供“自由模式”。

### 5.5 参考音合成

纯音模式不需要采样，用原生振荡器即可：

```ts
export function playReference(
  ctx: AudioContext,
  frequency: number,
  duration = 1.5,
  volume = 0.25,
) {
  const t0 = ctx.currentTime + 0.03;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(frequency, t0);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.02);
  gain.gain.setValueAtTime(volume, t0 + duration - 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);

  return t0 + duration; // 返回结束时间，便于调度监听
}
```

音色建议：

- 纯正弦最干净，但有些人更难判断音高；`triangle` 或带少量谐波的 `PeriodicWave` 更接近乐器。
- 当前已接入钢琴：使用 TimGM6mb SF2 + `spessasynth_lib` AudioWorklet 合成，构建立即加载完整 SoundFont。
- 钢琴音色资源约 5.7MB，单文件构建后 `dist/index.html` 约 9.2MB。
- 参考音要有短促的 attack/release，避免爆音。
- 播放结束后留 150–250 ms 静默再开始监听，减少尾音被麦克风拾取。

#### 唱名提示音（do re mi…）

需求是“提示音本身唱出对应唱名”，而且音高必须准确落在目标音上。普通 `SpeechSynthesis` 只能调抽象的 pitch 参数，无法保证 A4 = 440 Hz，所以不适合直接用来做音准提示。

实现方案是**声源 + 共振峰合成**：

- 用 `sawtooth` 振荡器在目标频率上发声，提供准确的基频与谐波。
- 按唱名的元音设置 3 个并联 `bandpass` 共振峰：
  - do / sol：/o/、/ɔ/
  - re：/e/
  - mi / xi：/i/
  - fa / la：/a/
- 用很短的噪声/低通音头区分辅音：d、r、m、f、s、l、x。
- 额外叠一个很小的基频正弦，保证高音区（尤其是 /i/）也能听出准确音高。
- 参考音结束后仍然留 150–250 ms 静默，再开始监听。

设置中提供三种参考音音色：

| 值 | 听感 | 用途 |
| --- | --- | --- |
| `solfege`（默认） | 合成唱名 do/re/mi… | 想听到唱名提示 |
| `tone` | 原来的纯音/谐波音 | 只想听音高，不要人声感 |
| `piano` | SF2 钢琴 | 想听自然乐器音色 |

MIDI 示例额外使用独立的 `midiInstrument` 设置，默认钢琴，可切换纯音。

限制与后续：

- 变化音（如 C#）目前借用基础唱名的元音，音高仍然准确；界面会显示“升do”。
- 合成唱名不是真人录音，听起来会偏电子。如果追求自然度，可以录制 7 个基础唱名样本，再用 `playbackRate` 或带共振峰保持的变调算法移到目标音；这可以作为后续的“真人唱名”模式。
- 真人样本方案的代价是需要音频资源、跨域/缓存处理，以及变调后的音质取舍。

### 5.6 延迟与性能

端到端延迟大致来自：

| 环节 | 典型耗时 |
| --- | --- |
| 麦克风采集 + 系统缓冲 | 10–30 ms |
| 分析窗口 | 21–43 ms（窗口越长，低音越准） |
| 检测计算 | 1–5 ms |
| 主线程调度 / rAF | 0–16 ms |
| Canvas 绘制 | 1–5 ms |
| **合计** | **约 50–100 ms** |

优化手段：

- 使用 `AudioContext({ latencyHint: 'interactive' })`。
- 可视化用 Canvas + rAF，不在每帧更新响应式状态。
- 音频回调/检测与 UI 渲染分离；进阶用 AudioWorklet。
- 音高消息约 40–60 条/秒即可，不需要每个采样点都发。
- 低音需要长窗口，这是物理限制；不要为了“看起来低延迟”牺牲低音准确率。

---

## 6. 乐理换算与判定规则

### 6.1 Hz / MIDI / 音名 / 音分

```ts
export const NOTE_NAMES = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
] as const;

export function midiToHz(midi: number, a4 = 440): number {
  return a4 * 2 ** ((midi - 69) / 12);
}

export function hzToMidi(hz: number, a4 = 440): number {
  return 69 + 12 * Math.log2(hz / a4);
}

/** 相对目标音的音分偏差：+ 表示偏高，- 表示偏低 */
export function centsOff(hz: number, targetHz: number): number {
  return 1200 * Math.log2(hz / targetHz);
}

export function midiToName(midi: number): string {
  const m = Math.round(midi);
  const name = NOTE_NAMES[((m % 12) + 12) % 12];
  return `${name}${Math.floor(m / 12) - 1}`;
}

/** 把任意音分差折回 [-600, +600)，用于“八度不敏感”判定 */
export function wrapCents(cents: number): number {
  return ((((cents + 600) % 1200) + 1200) % 1200) - 600;
}
```

示例：

- A4 = 440 Hz，MIDI 69。
- 唱到 445 Hz：`1200 * log2(445/440) ≈ +19.6 音分`（偏高约 20¢）。
- 唱到 220 Hz 而目标是 440 Hz：原始偏差 `-1200¢`；按音级折回后为 `0¢`（低八度）。

#### 唱名映射（固定唱名）

默认采用固定唱名，即音名与唱名一一对应，不随调性移动：

| 音名 | C | C# | D | D# | E | F | F# | G | G# | A | A# | B |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 唱名 | do | 升do | re | 升re | mi | fa | 升fa | sol | 升sol | la | 升la | xi |

- 变化音使用“升 + 唱名”，简单直观，适合个人练习。
- 目标音、当前音、虚拟琴键、结果和历史记录都可以显示唱名。
- 设置中提供“显示唱名”开关；关闭后只显示音名。
- 如果以后需要“可动 do”（随调性移动），需要增加“当前调性”设置，再按音级重新映射。

### 6.2 音准的直观刻度

```text
        -50¢        0¢        +50¢
   ──────┼──────────┼──────────┼──────
        C4         C4         C#4
             目标带 ±20¢
        [════════════════]
```

- 1 个半音 = 100 音分。
- ±50 音分是相邻两个半音的中点。
- 一般人耳对 10–20 音分敏感；练习目标可以先定 ±25，进阶到 ±15。
- 严格判定 ±10 音分对初学者可能过于苛刻。

### 6.3 容差预设

| 等级 | 容差 | 适用 |
| --- | --- | --- |
| 入门 | ±35¢ | 刚开始唱、找音阶段 |
| 标准 | ±20¢ | 默认 |
| 严格 | ±10¢ | 有基础、追求精细音准 |

### 6.4 八度策略

- **音级模式（默认）**：只要音名正确，低八度/高八度也算对，但界面提示“低了一个八度”。适合男女声域差异和初学。
- **严格模式**：必须落在目标八度内。适合视唱/音域训练。
- 评分时做八度检测：
  - 实际实现优先比较每帧最近的 MIDI 音名：大多数帧与目标音名相同、但不在目标八度 → 八度错误；
  - 如果音名不同，则属于音级/音名错误，不应提示“八度”；
  - 没有目标 MIDI 时的回退方案：把平均原始偏差除以 1200 并四舍五入，残差绝对值 ≤ 200¢ 才认为是八度错误。
  - 这样可以避免把三全音（±600¢）、六度等错误误判成八度。

### 6.5 起音、颤音与滑音

- **起音**：从无声到有声的前 100–200 ms 常有滑音，评分窗口从“稳定起音”后开始。
- **颤音**：人声颤音约 4–7 Hz、±20–50¢。评分建议用中位数/截尾平均，或者先低通；不要因为颤音判为“不准”。
- **滑音**：如果练习目标是滑音，使用自由模式；单音模唱则应等音高稳定后再计分。
- **换声/破音**：会出现短时八度跳变或失锁，用清晰度门限 + 中值滤波处理。
- **说话/噪音**：清晰度低、基频不稳定，应判为“未检测到稳定人声”。

### 6.6 评分实现

```ts
export interface PitchFrame {
  t: number;
  f0: number;
  clarity: number;
  rms: number;
}

export type Grade = 'excellent' | 'good' | 'fair' | 'off' | 'no-voice';

export interface ScoreOptions {
  toleranceCents?: number; // 默认 ±20¢
  octaveAgnostic?: boolean; // 默认 true
  minVoicedRatio?: number; // 默认 0.3
}

const clamp = (x: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, x));

const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

export function evaluateAttempt(
  frames: PitchFrame[],
  targetHz: number,
  opts: ScoreOptions = {},
) {
  const {
    toleranceCents = 20,
    octaveAgnostic = true,
    minVoicedRatio = 0.3,
  } = opts;

  const voiced = frames.filter((f) => f.f0 > 0 && f.clarity >= 0.85);
  const voicedRatio = frames.length ? voiced.length / frames.length : 0;

  if (voiced.length < 5 || voicedRatio < minVoicedRatio) {
    return { valid: false as const, grade: 'no-voice' as const, voicedRatio };
  }

  const rawErrors = voiced.map((f) => centsOff(f.f0, targetHz));
  const errors = rawErrors.map((e) => (octaveAgnostic ? wrapCents(e) : e));
  const absErrors = errors.map(Math.abs);

  const meanAbs = mean(absErrors);
  const medianError = median(errors);
  const meanError = mean(errors);
  const stability = Math.sqrt(
    mean(errors.map((e) => (e - meanError) ** 2)),
  );
  const hitRate =
    absErrors.filter((e) => e <= toleranceCents).length / absErrors.length;

  const meanRawError = mean(rawErrors);
  const octaveOffset = Math.round(meanRawError / 1200);
  const octaveResidual = meanRawError - octaveOffset * 1200;
  const octaveCorrect =
    octaveOffset === 0 || Math.abs(octaveResidual) > 200;

  // 用 100¢ 归一化，避免刚好跨过容差时分数断崖式下跌
  const accuracyScore = clamp(1 - meanAbs / 100, 0, 1);
  const stabilityScore = clamp(1 - stability / 30, 0, 1);
  const toleranceScore = clamp(
    1 - meanAbs / Math.max(1, toleranceCents * 2),
    0,
    1,
  );
  // 稳定度只在音高大致正确时才有意义，避免“很稳但完全跑调”拿分
  const score = Math.round(
    100 *
      (0.7 * accuracyScore +
        0.15 * toleranceScore +
        0.15 * stabilityScore * accuracyScore),
  );

  let grade: Grade;
  if (meanAbs <= 10 && hitRate >= 0.9) grade = 'excellent';
  else if (meanAbs <= 20 && hitRate >= 0.7) grade = 'good';
  else if (meanAbs <= 35) grade = 'fair';
  else grade = 'off';

  return {
    valid: true as const,
    grade,
    score,
    meanAbs,
    medianError,
    meanError,
    stability,
    hitRate,
    octaveCorrect,
    voicedRatio,
    toleranceCents,
  };
}
```

评分逻辑说明：

- `meanAbs` 用于衡量整体偏差；`medianError` 表示系统性偏高/偏低。
- `hitRate` 表示“有多少时间落在容差内”，比单看平均值更接近练习感受。
- `stability` 衡量长音稳定性；颤音会让它变大，可适当放宽或改用四分位距。
- 准确度用 100¢ 归一化，`toleranceScore` 用容差的两倍做平滑衰减，避免“19¢ 得 71 分、21¢ 得 22 分”的断崖。
- 稳定度与准确度相乘，避免“很稳但完全跑调”仍然拿高分。
- 权重可按体验调整；个人工具不必追求“绝对公平”，只要反馈一致、可进步即可。

### 6.7 起音检测与会话状态机

```text
idle
  └─ 用户按键/点“出题” → playing（播放参考音）
        └─ 参考音结束 + 200ms → armed（等待人声）
              └─ 连续 3 帧清晰有声 → listening（开始计时）
                    ├─ 达到设定时长（默认 4s）或静音 600ms → result（评分）
                    └─ 4.5s 内无人声 → result（未检测到）
result
  └─ 下一题 / 重试 → idle 或 playing
```

实现要点：

- `armed` 阶段也持续检测，但只用于判断起音，不进入评分。
- 起音判定建议：`clarity ≥ 0.85` 且 `rms ≥ 噪声门限` 连续 3 帧。
- 评分窗口：取最后约 1.5 秒的稳定段（至少从起音后 100ms 开始），前面的找音/滑音不计入。
- 检测过程中显示实时计时条，用户能看到还剩多少时间。
- 如果用户拖长音，超过最长时长（如 4s）自动结束，避免无限录制。

自由模式单独使用持续检测状态：

```text
idle
  └─ 点击“开始检测” → listening（持续检测，不自动结束）
        └─ 点击“结束检测” → result（保留本次统计）
              └─ “重新检测” → listening
```

自由模式以最近的等分音作为 0 音分，统计在调率、平均绝对偏差、各音高段内部稳定度、音域和最近 8 个音；不写入评分历史。

### 6.8 音阶与 MIDI 模式

单音模式解决“唱准一个音”，音阶/MIDI 模式解决“连续唱准一串音”。

#### 数据模型

```ts
interface ScoreNote {
  midi: number;
  name: string;      // C4 / C#4
  start: number;     // 相对曲谱开头的秒数
  duration: number;  // 秒
  velocity?: number;
}

interface PracticeScore {
  title: string;
  shortTitle: string;
  kind: 'scale' | 'midi';
  notes: ScoreNote[];
  duration: number;
  bpm?: number;
}
```

#### MIDI 解析

- 前端使用 `@tonejs/midi` 解析 `.mid` / `.midi`，不经过后端。
- 选择音符最多的非鼓轨道，忽略空轨和 lyric 等 meta 事件。
- 目前只支持单旋律；检测到和弦/复音时提示不支持。
- 裁掉开头空白，让第一个音从 0 秒开始。
- 内置曲目通过 Vite `?url` 导入，单文件构建时内联为 data URL。
- 曲库内置《天龙八部之宿敌》《世末歌者》，工具栏下拉切换；选择保存在 `localStorage`。导入的本地 MIDI 作为临时「本地」曲目加入列表。
- MIDI 音符可以包含休止；评分和播放都按绝对 `start` 时间处理。

#### 音阶生成

- 根音：C3–C5。
- 类型：大调、自然小调、五声音阶。
- 方向：上行、下行、上下行。
- 每个音默认 0.8 秒，最后一个音 1.2 秒。
- “上下行”会生成 `C4 … C5 … C4` 的完整往返序列。

#### 练习流程

MIDI 模式把“听示例”和“跟唱检测”分开：

```text
idle（进度条位于选中的起点）
  ├─ 播放示例 → playing（从当前进度播放，播放头随窗口移动）
  │     └─ 点击停止示例 → idle（保留当前进度）
  │     └─ 点击开始跟唱 → 从当前播放位置进入 armed
  └─ 开始跟唱 → armed（等待发声，不自动播放整首参考）
        └─ 连续 3 帧清晰有声 → listening（时间轴整体平移当前进度）
              └─ 手动结束或到达曲谱末尾 → result（只评分练到的片段）
```

- 不强制节拍器：系统以第一个稳定起音作为检测起点，时间轴保留当前进度。
- 示例播放默认使用 SF2 钢琴，可切换纯音；不再为长曲合成唱名。
- 钢琴卷轴使用 16 秒滑动窗口，播放头自动跟随；进度条可拖动选段。
- 跟唱时进度条锁定；结果页回到本次起点，直接重练。

#### 音频合成

- `SequenceTone` 带 `start`，可以表达 MIDI 休止。
- `AudioEngine.playSequence(tones, volume, mode, offset)` 从任意秒数开始调度，截掉已经过去的音符部分。
- `mode: 'piano'` 时使用 `spessasynth_lib` 的 `WorkletSynthesizer`，加载 TimGM6mb SF2，通过 `noteOn/noteOff` 按绝对时间调度。
- AudioWorklet 处理器以 Blob URL 注册，SoundFont 以 Vite `?url` 内联；单文件构建仍可离线运行。
- 钢琴加载失败时自动回退纯音。

#### 逐音评分

对每个音取时间窗口内的音高帧：

```text
单音评分窗口 = [音符开始 + grace, 音符结束 - grace]
grace = min(0.12s, 音符时长 × 0.16)
```

- 每个窗口调用一次单音评分函数 `evaluateAttempt`。
- 整体分数 = 所有音的单音分数之和 / 总音数；没检测到人声的音记 0 分。
- 额外给出“唱准音数”（平均偏差在容差内）和“检测到人声的音数”。
- 逐音结果在结果卡片中以彩色音名块展示，绿色/蓝色为准，粉色为偏差，灰色为没唱到。
- MIDI 只评分本次从起点到停止位置覆盖的音符，避免“练了 2 秒却按整首 4 分钟评分”。

#### 视觉与限制

- 钢琴卷轴横轴是时间，纵轴是 MIDI 音高；目标音块显示音名，演唱曲线叠加在上面。
- 蓝色表示音高在容差内，粉色表示偏差；播放头随练习时间移动。
- MIDI 使用 16 秒滑动窗口，而不是把整首 341 个音压缩到一屏。
- 当前实现是单声部、无伴奏、无歌词的练习；不做多声部、自动伴奏和乐句对齐。
- 暂不支持速度变化、变调、自动分句；进度拖动和示例/检测切换已实现。

---

## 7. 界面与交互设计

### 7.1 主界面草图

```text
┌────────────────────────────────────────────────────────────┐
│  🎤 音准练习            A4=440Hz  容差 ±20¢   [设置]      │
├────────────────────────────────────────────────────────────┤
│                                                            │
│                  目标音：E4  329.63 Hz                     │
│                                                            │
│         低  ┌──────────────────────────┐  高              │
│             │      ◀──  ▲  ──▶          │                 │
│             │   -50¢    0¢    +50¢       │                 │
│             └──────────────────────────┘                   │
│                  当前：E4  -12¢  偏低                      │
│                                                            │
├────────────────────────────────────────────────────────────┤
│  音高轨迹（最近 8 秒）                                     │
│  +50¢ ┤                                                    │
│    0¢ ┤        ╭──────────────────╮   ← 目标带            │
│  -50¢ ┤   ～～～╯                  ╰～～                    │
│       └────────────────────────────────────────            │
├────────────────────────────────────────────────────────────┤
│  [C4][C#4][D4][D#4][E4][F4][F#4][G4][G#4][A4][A#4][B4]   │
│                                                            │
│      [▶ 听参考音]      [● 开始演唱]      [下一个 →]         │
└────────────────────────────────────────────────────────────┘
```

### 7.2 组件拆分

| 组件 | 作用 | 更新频率 |
| --- | --- | --- |
| `TunerGauge` | 指针/刻度显示当前音分偏差 | 30–60 Hz，用 ref 直接改 transform |
| `PitchTrack` | 单音模式：Canvas 音高曲线 + 目标带 | 60 Hz，rAF 重绘 |
| `ScoreTrack` | 音阶/MIDI 模式：滑动窗口、目标音块 + 演唱曲线 + 播放头 | 60 Hz，rAF 重绘 |
| `PianoKeyboard` | 单音模式选音、播放参考音、显示目标 | 交互时 |
| `ResultCard` | 单音评分、平均偏差、命中率、稳定性 | 每次结果 |
| `SequenceResultCard` | 音阶/MIDI 评分、逐音结果 | 每次结果 |
| `GuidePage` | 使用指南、音准训练与声乐基础教程 | 打开时 |
| `SettingsPanel` | A4、容差、音域、设备、音量 | 设置变更 |
| `HistoryCard` | 历史记录与趋势 | 页面打开/结果后 |

### 7.3 实时渲染原则

- **不要**每收到一帧就更新响应式状态。60 帧/秒的 Vue 重渲染同样会拖垮页面。
- 音高数据存入普通数组（不做响应式）的环形缓冲区，Canvas 在 `requestAnimationFrame` 中直接读。
- 文字信息（音名、音分）节流到 10–15 Hz 更新。
- Canvas 按 `devicePixelRatio` 设置实际像素尺寸，避免模糊。
- 页面不可见时暂停 rAF 和检测；恢复时重建缓冲。

### 7.4 反馈文案

| 情况 | 文案 |
| --- | --- |
| `\|e\| ≤ 5¢` | “非常准，保持住” |
| `\|e\| ≤ 容差` | “在范围内，再稳一点” |
| `e > 容差` | “偏高 18 音分，稍微放低一点” |
| `e < -容差` | “偏低 15 音分，稍微抬高一点” |
| 八度不对 | “音名对了，但低了一个八度” |
| 无稳定人声 | “没听到稳定声音，靠近麦克风再试一次” |

> 避免使用“跑调”等打击性词汇，尤其是练习工具。反馈要具体、可操作。

### 7.5 交互细节

- 顶部模式切换：单音 / 音阶 / MIDI / 自由；切换时取消当前练习，保留设置。
- 右上角“指南”打开全屏使用指南，包含工具用法、MIDI 曲谱、评分解读、四周训练路线、声乐基础、七天计划、常见问题。
- 单音：点击琴键立即播放参考音并设为目标音。
- 音阶：选择根音、音阶类型、方向；开始后先播放整段参考，再从第一个音开始跟唱。
- MIDI：自动加载上次选择的内置曲目；工具栏显示曲库下拉、BPM、音符数、总时长、移调 (-24～+24 半音)、导入按钮、进度条和“播放示例/停止示例”。底部主按钮从当前位置开始跟唱，跟唱中变为“结束并评分”。
- 移调会同时作用于播放、目标音、钢琴卷轴和评分，并按曲目标题保存在 localStorage。
- MIDI 示例播放中，底部主按钮显示“开始跟唱”，点击后从当前播放位置直接切到检测。
- 自由：点击开始后持续检测，不播放参考音；以最近的等分音为 0 音分，实时显示音名、音分、轨迹、最近 8 个音、在调率、平均偏差、稳定度和音域。结束检测后保留本次统计。
- 快捷键：
  - `Space`：开始 / 停止 / 结束并评分
  - `R`：重听参考（重新播放参考音）
  - `A`：直接再试一次 / 直接重练当前音阶或 MIDI 片段，不重播参考音；自由模式重新检测
  - `N` 或 `→`：下一题（单音模式）
  - `Esc`：取消监听 / 关闭设置
- 检测过程中显示计时条；单音到达设定时长或停顿 0.6s 后自动评分；自由模式持续检测，直到用户结束。
- 桌面端采用单屏布局：音准表与轨迹左右并排，键盘/序列工具栏和操作栏固定在下方，避免页面滚动。
- 移动端：按钮足够大；组件自动堆叠；监听时用 Wake Lock 保持屏幕常亮（支持时）。
- 首次使用：先显示“戴耳机 + 允许麦克风”的引导，再初始化 AudioContext。
- 视觉风格：Bilibili 式蓝白配色（主色 `#00AEEC`、强调色 `#FB7299`）、白色圆角卡片、轻阴影。

### 7.6 可访问性

- 颜色不是唯一信息：音准同时用文字、指针方向、图标表达。
- 避免纯红/纯绿对比，使用对色盲友好的蓝/粉/橙，并配合文字和方向提示。
- 键盘可完成所有核心操作。
- 结果区域使用 `aria-live="polite"`，但不要每帧播报。
- 遵循 `prefers-reduced-motion`，减少指针动画。

---

## 8. 核心代码骨架

### 8.1 领域类型

```ts
export interface TargetNote {
  midi: number;
  name: string;
  hz: number;
}

export interface PitchFrame {
  t: number;
  f0: number;
  clarity: number;
  rms: number;
  midi?: number;
  cents?: number;
}

export interface Attempt {
  id: string;
  target: TargetNote;
  startedAt: number;
  endedAt: number;
  frames: PitchFrame[];
  result: ReturnType<typeof evaluateAttempt>;
}

export interface Settings {
  a4: number; // 440 / 442 ...
  toleranceCents: number; // 10 / 20 / 35
  octaveAgnostic: boolean;
  rangeLowMidi: number; // 例如 48 (C3)
  rangeHighMidi: number; // 例如 84 (C6)
  inputDeviceId?: string;
  referenceVolume: number; // 0..1
}
```

### 8.2 AudioEngine（MVP）

```ts
import { PitchDetector } from 'pitchy';

export class AudioEngine {
  private ctx!: AudioContext;
  private stream!: MediaStream;
  private analyser!: AnalyserNode;
  private detector!: PitchDetector<Float32Array>;
  private buffer!: Float32Array;
  private raf = 0;
  private tracker = new PitchTracker();

  onFrame?: (frame: PitchFrame) => void;

  async init(deviceId?: string) {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    await this.ctx.resume();

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const source = this.ctx.createMediaStreamSource(this.stream);

    const highpass = this.ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 70;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;

    source.connect(highpass).connect(this.analyser);

    // 某些浏览器需要把 analyser 接入输出图才会持续更新；
    // 用 0 增益避免啸叫。
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    this.analyser.connect(mute).connect(this.ctx.destination);

    this.buffer = new Float32Array(this.analyser.fftSize);
    this.detector = PitchDetector.forFloat32Array(this.analyser.fftSize);

    this.loop();
  }

  private loop = () => {
    this.analyser.getFloatTimeDomainData(this.buffer);

    let rms = 0;
    for (let i = 0; i < this.buffer.length; i++) {
      rms += this.buffer[i] * this.buffer[i];
    }
    rms = Math.sqrt(rms / this.buffer.length);

    let f0 = 0;
    let clarity = 0;
    if (rms > 0.003) {
      [f0, clarity] = this.detector.findPitch(this.buffer, this.ctx.sampleRate);
      if (clarity < 0.85) f0 = 0;
    }

    const frame = this.tracker.update({
      t: this.ctx.currentTime,
      f0,
      clarity,
      rms,
    });

    this.onFrame?.(frame);
    this.raf = requestAnimationFrame(this.loop);
  };

  playReference(hz: number, duration = 1.5, volume = 0.25) {
    return playReference(this.ctx, hz, duration, volume);
  }

  /** 播放参考音，并在结束后留 200ms 静默，再 resolve */
  async playReferenceAndWait(hz: number, duration = 1.5, volume = 0.25) {
    playReference(this.ctx, hz, duration, volume);
    await new Promise((resolve) =>
      setTimeout(resolve, duration * 1000 + 200),
    );
  }

  async dispose() {
    cancelAnimationFrame(this.raf);
    this.stream.getTracks().forEach((t) => t.stop());
    await this.ctx.close();
  }
}
```

### 8.3 练习会话 composable（思路）

实际实现见 `src/composables/usePracticeSession.ts`，核心结构：

```ts
export function usePracticeSession(settings: Ref<Settings>) {
  const state = ref<PracticeState>('idle');
  const target = ref<TargetNote | null>(null);
  const result = ref<ScoreResult | null>(null);
  const currentFrame = ref<PitchFrame | null>(null);

  // 普通数组，故意不做响应式：Canvas 自己按 rAF 读取
  const frames: PitchFrame[] = [];

  function handleFrame(raw: RawPitchFrame) {
    const frame = tracker.update(raw);

    if (state.value === 'armed') {
      // 连续 3 帧清晰有声 → 进入 listening
    } else if (state.value === 'listening') {
      frames.push(frame);
      // 收满设定时长（默认 4s）或静音 0.6s → finishAttempt()
    }
  }

  async function startNote(midi: number) {
    await ensureAudio();
    state.value = 'playing';

    // 参考音结束后再留 200ms 静默，避免尾音进入麦克风
    await engine.value!.playReferenceAndWait(
      target.value!.hz,
      1.45,
      settings.value.referenceVolume,
    );

    state.value = 'armed';
    // 之后的起音检测/收集/评分由 handleFrame 驱动，见第 6.7 节
  }

  return { state, target, result, currentFrame, frames, startNote };
}
```

> 用 `ref` 保存状态机，用普通数组保存高频音高帧；不要每帧更新响应式状态。评分结束后再切到 `result`，避免 UI 在收集阶段频繁重渲染。

### 8.4 数据持久化

```ts
const SETTINGS_KEY = 'intonation.settings.v1';
const HISTORY_KEY = 'intonation.history.v1';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
```

- 使用带版本号的 key，方便以后迁移。
- 历史记录只存评分摘要（音名、分数、平均偏差等），不存全部 50–60 Hz 音高帧，避免 `localStorage` 膨胀。
- 如果要保存录音，用 IndexedDB，并明确告知用户数据只在本机。

---

## 9. 项目结构建议

```text
practise-intonation/
├─ docs/
│  └─ intonation-practice-design.md   # 本文档
├─ public/                           # 可选：图标、进阶 AudioWorklet 资源
│  └─ worklets/
│     └─ pitch-processor.js
├─ src/
│  ├─ audio/
│  │  ├─ AudioEngine.ts              # AudioContext、麦克风、参考音、检测循环
│  │  ├─ SolfegeVoice.ts             # 共振峰合成唱名提示音
│  │  ├─ SolfegeVoice.test.ts
│  │  ├─ PitchTracker.ts             # 门限、八度修正、中值滤波
│  │  └─ PitchTracker.test.ts
│  ├─ composables/
│  │  └─ usePracticeSession.ts       # 状态机、起音检测、评分、历史
│  ├─ domain/
│  │  ├─ notes.ts                    # Hz/MIDI/音名/音分
│  │  ├─ score.ts                    # 音阶生成、绝对时间曲谱模型
│  │  ├─ midi.ts                     # MIDI 解析、单旋律校验、去前导空白
│  │  ├─ solfege.ts                  # 固定唱名 do re mi…
│  │  ├─ scoring.ts                  # 单音/序列评分与等级
│  │  ├─ settings.ts                 # 默认设置与持久化
│  │  ├─ types.ts                    # 领域类型
│  │  ├─ notes.test.ts
│  │  ├─ score.test.ts
│  │  ├─ solfege.test.ts
│  │  └─ scoring.test.ts
│  ├─ components/
│  │  ├─ TunerGauge.vue
│  │  ├─ PitchTrack.vue
│  │  ├─ ScoreTrack.vue              # 钢琴卷轴目标音 + 演唱曲线
│  │  ├─ PianoKeyboard.vue
│  │  ├─ ResultCard.vue
│  │  ├─ SequenceResultCard.vue
│  │  ├─ MIDI 曲谱工具栏（App 内）
│  │  ├─ GuidePage.vue
│  │  ├─ HistoryCard.vue
│  │  └─ SettingsPanel.vue
│  ├─ App.vue
│  ├─ main.ts
│  ├─ style.css
│  └─ env.d.ts
├─ index.html
├─ package.json
├─ tsconfig.json
└─ vite.config.ts
```

---

## 10. 实施计划

### 阶段 0：技术验证（0.5–1 天）

- 新建 Vite + Vue + TS 项目。
- 获取麦克风，接 `AnalyserNode`。
- 用 `pitchy` 在控制台打印频率。
- 用手机/耳机实测延迟和准确度。

**验收**：对着麦克风唱 A4，稳定显示 440 Hz 左右；唱 C4 显示约 261.6 Hz。

### 阶段 1：单音 MVP（2–3 天）

- 音名/频率换算、音分计算。
- 参考音播放 + 监听状态机。
- 指针式音准表 + 实时音分文字。
- 单次评分（平均偏差、命中率、稳定性）。
- 随机出题 + 虚拟琴键。

**验收**：完整走通“出题 → 听参考 → 唱 → 评分 → 下一题”；连续使用 10 分钟不卡顿、不啸叫。

### 阶段 2：体验完善（2–3 天）

- Canvas 音高轨迹 + 目标带。
- 设置页（A4、容差、音域、设备、音量）。
- 本地历史与简单统计。
- 移动端布局、Wake Lock。
- 错误处理（权限拒绝、无设备、AudioContext 挂起）。

**验收**：手机浏览器可用；刷新后设置保留；权限失败有明确引导。

### 阶段 3：稳定性与进阶（2–4 天）

- AudioWorklet + YIN（或打包 pitchy 到 worklet）。
- 低音用 4096 窗口，动态切换。
- 校准环境噪声门限。
- 音程、琶音练习模式。
- PWA、离线缓存。

**验收**：低端手机 CPU 可接受；低音检测稳定；可安装到桌面。

### 阶段 4：长期增强（按需）

- 录音回放、历史趋势图。
- 自适应出题。
- 更多 GM 音色切换。
- Web MIDI 键盘。
- CREPE 可选高精度模式。

---

## 11. 测试方案

### 11.1 单元测试（Vitest）

| 测试 | 内容 |
| --- | --- |
| `notes.test.ts` | MIDI ↔ Hz、音名、音分、八度折回 |
| `score.test.ts` | 音阶生成、绝对开始时间、时长与当前音查找 |
| `midi.test.ts` | 内置 MIDI 解析、音符数、音域、前导空白裁剪 |
| `scoring.test.ts` | 单音评分、序列逐音评分、静音、八度 |
| `PitchTracker.test.ts` | 合成音高、短时八度毛刺、持续换八度 |
| `SolfegeVoice.test.ts` | 唱名音节与辅音配置 |

合成信号示例：

```ts
function sine(freq: number, sampleRate: number, length: number) {
  const x = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    x[i] = 0.5 * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  return x;
}

// 440 Hz 应检测在 ±2 音分内
const { f0 } = detectYin(sine(440, 48000, 2048), 48000);
expect(Math.abs(1200 * Math.log2(f0 / 440))).toBeLessThan(2);
```

建议覆盖：

- 220 / 440 / 880 Hz。
- ±5 / ±20 音分的失谐信号。
- 加性白噪声（SNR 20 dB）。
- 5 Hz、±30¢ 的颤音。
- 从 220 滑到 440 的滑音。
- 静音、削波、直流偏移。

### 11.2 端到端测试（Playwright）

Chrome 可以用假麦克风 + WAV 文件：

```bash
chrome --use-fake-ui-for-media-stream \
       --use-fake-device-for-media-stream \
       --use-file-for-fake-audio-capture=/path/to/a4.wav
```

测试点：

- 点击“开始”后出现监听状态。
- 播放 A4 WAV 时界面显示 A4。
- 评分结果出现。
- 设置修改后持久化。
- 权限拒绝时显示引导。

### 11.3 手工测试矩阵

| 设备/浏览器 | 重点 |
| --- | --- |
| Chrome 桌面 | 基准功能、设备切换 |
| Edge 桌面 | 同上 |
| Safari 桌面 | AudioContext 手势、采样率差异 |
| Android Chrome | 性能、蓝牙耳机延迟 |
| iOS Safari | 权限、AudioWorklet、后台暂停 |
| 有线耳机麦克风 | 参考音串扰 |
| 笔记本内置麦克风 | 噪声、AGC |
| 蓝牙耳机 | 延迟、音质、麦克风切换 |

### 11.4 准确度验收

- 用标准音源（手机调音器 App / 信号发生器）播放 220、440、880 Hz。
- 与参考调音器对比，稳态误差 ≤ ±5 音分。
- 人声长音（5 秒）曲线不应频繁八度跳变。
- 参考音结束后不应残留误判。

---

## 12. 风险与对策

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| 扬声器外放导致参考音被拾取 | 误判、啸叫 | 默认分时；强提示戴耳机；必要时检测参考音结束后再监听 |
| 系统回声消除/降噪扭曲人声 | 音高抖动、长音被切 | `echoCancellation/noiseSuppression/autoGainControl = false`，并提供开关 |
| 八度错误 | 显示低/高八度 | 清晰度门限、中值滤波、八度修正、允许音级判定 |
| 低音窗口不够 | 低音检测不准 | 低音用 4096 窗口；或降采样后检测；限制最低音域 |
| 移动端性能不足 | 掉帧、音频卡顿 | 主线程节流；AudioWorklet；降低检测频率 |
| iOS 限制 | 无声音、无法录音 | 用户手势中 `resume()`；HTTPS；前台使用；实测 |
| 蓝牙耳机延迟 | 监听反馈不同步 | 提示使用有线/低延迟模式；延迟不影响音高准确度但影响体验 |
| 环境噪声 | 误检 | RMS 门限、噪声校准、清晰度过滤、推荐头戴麦克风 |
| 颤音/滑音被误判 | 评分过低 | 跳过起音、中位数/截尾统计、可关闭严格容差 |
| 用户音域与目标不匹配 | 唱不上去 | 音域设置、自动移八度、音级模式 |
| 浏览器后台节流 | 检测暂停 | 提示保持前台；Wake Lock；页面可见性监听 |
| `localStorage` 膨胀 | 页面变慢 | 历史降采样、限制条数、IndexedDB 存大对象 |

---

## 13. 后续扩展方向

1. **练习模式**
   - 单音模唱（已实现）
   - 音阶练习（已实现）
   - MIDI 曲谱导入与示例/检测切换（已实现）
   - 琶音、音程模唱（给根音和冠音）
   - 短旋律回唱（需要更复杂的音符切分与对齐）
   - 长音稳定度训练（只练持续与气息）

2. **评分增强**
   - 音准 + 节奏 + 音色/气息的分离反馈
   - 趋势统计：最近 7 天、各音级热力图
   - 个人基线：与自己的历史比，而不是绝对分数

3. **音频增强**
   - 更多 SoundFont / GM 音色
   - 简单的混响/压缩（注意不要影响检测）
   - 录音回放与 A/B 对比

4. **平台能力**
   - PWA 安装、离线
   - Web MIDI 键盘
   - 屏幕常亮、震动反馈
   - 可选的云端同步（需后端与隐私设计）

5. **算法增强**
   - CREPE/ONNX 高精度模式
   - 噪声环境下的鲁棒检测
   - 自动音域检测（让用户唱几个音，推荐范围）

---

## 14. 参考资源

- MDN Web Audio API：<https://developer.mozilla.org/docs/Web/API/Web_Audio_API>
- MDN AudioWorklet：<https://developer.mozilla.org/docs/Web/API/AudioWorklet>
- MDN `getUserMedia`：<https://developer.mozilla.org/docs/Web/API/MediaDevices/getUserMedia>
- YIN 原始论文：de Cheveigné & Kawahara, *YIN, a fundamental frequency estimator for speech and music*, JASA 2002.
- MPM 原始论文：McLeod & Wyvill, *A Smarter Way to Find Pitch*, ICMC 2005.
- pitchy：<https://github.com/ianprime0509/pitchy>
- CREPE：<https://github.com/marl/crepe>
- Vite：<https://vite.dev/>
- Vue：<https://vuejs.org/>
- Canvas 2D：<https://developer.mozilla.org/docs/Web/API/Canvas_API>

---

## 附录 A：关键决策记录（ADR）

| 编号 | 决策 | 理由 | 可逆性 |
| --- | --- | --- | --- |
| ADR-1 | 纯前端静态站点，无后端 | 隐私、延迟、成本 | 高 |
| ADR-2 | MVP 用主线程 `AnalyserNode + pitchy` | 快速验证，接口隔离后可替换 | 高 |
| ADR-3 | 默认音级判定（八度不敏感） | 适配男女声音域，降低挫败感 | 高（设置可切） |
| ADR-4 | 参考音与演唱分时 | 避免外放串扰 | 中（耳机模式可同时） |
| ADR-5 | 评分基于音分统计，不做“AI 打分” | 可解释、稳定、易调参 | 高 |
| ADR-6 | 音频只在本地处理 | 隐私与合规 | 高 |

## 附录 B：最小启动命令

```bash
npm create vite@latest . -- --template vue-ts
npm install
npm install pitchy
npm run dev
```

> 如果当前目录已有文件，`npm create vite` 会提示是否覆盖，注意不要误删 `READEME.md` 和 `docs/`。
> 仓库中的实际实现使用 Vite 7（避免部分环境下 Vite 8 / Rolldown 原生绑定的兼容问题）。

---

**下一步建议**：先做阶段 0 的技术验证（一个页面 + 一个按钮 + 实时频率显示），确认你的设备/耳机环境下检测足够稳，再投入 UI 和评分逻辑。这样可以最早暴露“麦克风串音、延迟、八度错误”这三个真正影响体验的问题。
