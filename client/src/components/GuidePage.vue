<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';

const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{
  (event: 'start'): void;
}>();

const page = ref<HTMLDivElement | null>(null);

watch(open, async (value) => {
  document.body.style.overflow = value ? 'hidden' : '';
  if (value) {
    await nextTick();
    if (page.value) page.value.scrollTop = 0;
  }
});

onBeforeUnmount(() => {
  document.body.style.overflow = '';
});

function startPractice(): void {
  open.value = false;
  emit('start');
}
</script>

<template>
  <Transition name="guide">
    <div
      v-if="open"
      ref="page"
      class="guide-page"
      role="dialog"
      aria-modal="true"
      aria-label="使用指南与音准训练教程"
    >
      <header class="guide-bar">
        <div class="guide-brand">
          <span class="guide-mark">♪</span>
          <span>
            <strong>Intone 使用指南</strong>
            <small>音准练习 · 声乐基础 · 训练计划</small>
          </span>
        </div>

        <div class="guide-bar-actions">
          <button type="button" class="btn btn-primary" @click="startPractice">
            开始练习
          </button>
          <button
            type="button"
            class="guide-close"
            aria-label="关闭指南"
            @click="open = false"
          >
            ×
          </button>
        </div>
      </header>

      <main class="guide-body">
        <section class="guide-hero">
          <span class="hero-kicker">从听准一个音，到唱稳一段旋律</span>
          <h1>音准不是天赋，是可以慢慢练出来的。</h1>
          <p>
            这份指南分两部分：前半部分告诉你怎么用好这个工具，后半部分是一套可以从零开始的音准与声乐基础训练路线。
            不用一次看完，先读完“快速开始”，然后直接去练 10 分钟。
          </p>
          <div class="hero-tags">
            <span>建议戴耳机</span>
            <span>每天 10–20 分钟</span>
            <span>先求稳，再求准</span>
          </div>
        </section>

        <div class="guide-grid">
          <aside class="guide-toc">
            <strong>目录</strong>
            <a href="#guide-quick">01 快速开始</a>
            <a href="#guide-modes">02 五种练习模式</a>
            <a href="#guide-score">03 MIDI 曲谱</a>
            <a href="#guide-metrics">04 怎么看评分</a>
            <a href="#guide-route">05 四周音准路线</a>
            <a href="#guide-vocal">06 声乐基础</a>
            <a href="#guide-week">07 七天入门计划</a>
            <a href="#guide-faq">08 常见问题</a>
            <a href="#guide-safety">09 练习安全</a>
          </aside>

          <article class="guide-content">
            <section id="guide-quick" class="guide-section">
              <header class="section-head">
                <span class="section-no">01</span>
                <div>
                  <h2>快速开始</h2>
                  <p>练音准可按这四步走。想先放松一下，可直接进「气息」，不用开麦克风。</p>
                </div>
              </header>

              <div class="quick-grid">
                <div class="quick-card">
                  <b>1</b>
                  <h3>戴耳机</h3>
                  <p>参考音从耳机里出来，才不会和你的声音一起被麦克风收进去。</p>
                </div>
                <div class="quick-card">
                  <b>2</b>
                  <h3>允许麦克风</h3>
                  <p>点击开始后浏览器会请求权限。安静房间、麦克风离嘴 15–30 cm 更容易检测。</p>
                </div>
                <div class="quick-card">
                  <b>3</b>
                  <h3>先听一遍</h3>
                  <p>单音/音阶先听参考；MIDI 曲谱可以先播放示例；自由模式直接唱任意舒适的音。</p>
                </div>
                <div class="quick-card">
                  <b>4</b>
                  <h3>看结果，不追满分</h3>
                  <p>先看自己偏高还是偏低、稳不稳，再决定下一遍改什么。一次只改一个点。</p>
                </div>
              </div>

              <div class="callout">
                <strong>练习前检查</strong>
                <ul>
                  <li>耳机已连接，参考音不会外放。</li>
                  <li>麦克风没有被静音，系统输入音量不要拉到 0。</li>
                  <li>肩膀放松，下巴不要抬太高，能自然吸气。</li>
                  <li>不要在刚吃饱、刚剧烈运动或嗓子疼的时候硬练。</li>
                </ul>
              </div>
            </section>

            <section id="guide-modes" class="guide-section">
              <header class="section-head">
                <span class="section-no">02</span>
                <div>
                  <h2>五种练习模式</h2>
                  <p>顶部可以随时切换，切换会取消当前这一遍。</p>
                </div>
              </header>

              <div class="mode-table">
                <div class="mode-row mode-head">
                  <span>模式</span>
                  <span>适合练什么</span>
                  <span>怎么用</span>
                </div>
                <div class="mode-row">
                  <span><b>单音</b></span>
                  <span>听音、找音、稳定长音</span>
                  <span>点琴键或随机出题，听参考音后唱 4 秒左右。</span>
                </div>
                <div class="mode-row">
                  <span><b>音阶</b></span>
                  <span>连续音高、换音、音阶上下行</span>
                  <span>选音型，先试听并调整高低，再点「开始唱音阶」，听完示范再唱。</span>
                </div>
                <div class="mode-row">
                  <span><b>气息</b></span>
                  <span>钢琴带练、按拍换气、基础呼吸</span>
                  <span>先试听「三音开口」，再点「开始跟唱」。数完预备拍唱亮起的字，在粉色格换气。选「基础呼吸」可单独练呼吸。</span>
                </div>
                <div class="mode-row">
                  <span><b>MIDI</b></span>
                  <span>完整歌曲旋律、片段跟唱、滑动钢琴卷轴</span>
                  <span>内置歌曲或导入单旋律 MIDI，拖动进度选段，先播放示例，再开始跟唱。</span>
                </div>
                <div class="mode-row">
                  <span><b>自由</b></span>
                  <span>持续音准、音域和发声稳定度</span>
                  <span>点击开始后一直检测，唱任意音；看实时音名、音分、最近音符和稳定度。</span>
                </div>
              </div>

              <div class="two-col">
                <div class="note-card">
                  <h3>怎么看钢琴带练的谱子</h3>
                  <p>每格上方是音级，中间是要唱的字，下方是拍数。1 = C4 时，1、2、3 对应 C4、D4、E4。听低音数拍，跟着较高的旋律唱。</p>
                </div>
                <div class="note-card">
                  <h3>怎么练老师教的字</h3>
                  <p>在「练声字」填「咪妈」或「mi ma」，每句会从第一个字循环。需要换调时，选择 3 轮或 5 轮，再选每轮升半音或降半音。</p>
                </div>
                <div class="note-card">
                  <h3>音阶模式怎么选</h3>
                  <p>
                    试试<b>三音热身、大调、上下行</b>。以 C4 为根音，就像唱 do re mi re do。也可以全程唱「呜」。
                    按 − 或 + 把整段调到舒服的音高。速度越小，换音越慢。每个音占一拍，最后一个音会留长一点。
                  </p>
                </div>
                <div class="note-card">
                  <h3>MIDI 模式怎么用</h3>
                  <p>
                    内置了两首示例曲。也可以导入自己的<strong>单旋律 MIDI</strong>。
                    拖动进度条选择起点，先点「播放示例」听旋律，再点「开始跟唱」进入检测。
                  </p>
                </div>
              </div>
            </section>

            <section id="guide-score" class="guide-section">
              <header class="section-head">
                <span class="section-no">03</span>
                <div>
                  <h2>MIDI 曲谱</h2>
                  <p>读取单旋律 MIDI，播放示例、选择片段，再跟钢琴卷轴唱。</p>
                </div>
              </header>

              <div class="rule-grid">
                <div>
                  <h3>曲库与内置示例</h3>
                  <p>进入 MIDI 模式会自动加载曲库；用「曲库」下拉列表切换内置曲目，当前选择会保存在本机。</p>
                </div>
                <div>
                  <h3>导入文件</h3>
                  <p>点击「导入 MIDI」选择 <code>.mid</code> 或 <code>.midi</code>，导入后会作为「本地」曲目加入曲库。文件只在浏览器里解析，不会上传。</p>
                </div>
                <div>
                  <h3>调整进度</h3>
                  <p>拖动进度条选择练习起点。播放示例或跟唱检测都会从当前位置开始。</p>
                </div>
                <div>
                  <h3>整体移调</h3>
                  <p>用「移调」可把整首曲子在 -24 到 +24 半音之间调整，播放、目标音和钢琴卷轴会同步变化，并按曲目保存。</p>
                </div>
                <div>
                  <h3>模式限制</h3>
                  <p>目前只支持单旋律。包含和弦、复调或多声部的 MIDI 会提示不支持。</p>
                </div>
              </div>

              <div class="callout soft">
                <strong>先听示例，再切到跟唱</strong>
                <p>
                  听示例时，底部主按钮是「开始跟唱」；点击后会从当前播放位置直接进入检测。
                  想停下来只保留进度，点工具栏里的「停止示例」。
                </p>
              </div>

              <div class="callout soft">
                <strong>滑动钢琴卷轴</strong>
                <p>
                  卷轴只显示当前前后约 16 秒，播放头会自动跟随。先练一小段，熟悉后再拖动进度继续。
                  跟唱时进度条会锁定，结束后可以回到本次起点重练。
                </p>
              </div>

              <div class="callout soft">
                <strong>示例音色</strong>
                <p>
                  MIDI 示例默认使用钢琴 SoundFont，可在设置里切换为纯音；单音/音阶的参考音也可以选唱名、纯音或钢琴。
                  首次播放钢琴会加载一次音色，加载完成后会复用。
                </p>
              </div>
            </section>

            <section id="guide-metrics" class="guide-section">
              <header class="section-head">
                <span class="section-no">04</span>
                <div>
                  <h2>怎么看评分</h2>
                  <p>分数是反馈，不是考试。先看方向，再看稳定性。</p>
                </div>
              </header>

              <div class="metric-cards">
                <div><b>音分（¢）</b><span>100 音分 = 1 个半音。+ 表示偏高，− 表示偏低。</span></div>
                <div><b>平均偏差</b><span>整体离目标有多远。比单看某一帧更有参考价值。</span></div>
                <div><b>命中率</b><span>有多少时间落在容差范围内。容差越严格，越难保持。</span></div>
                <div><b>稳定度</b><span>长音是否晃动。它描述音高变化，不能单独判断气息。</span></div>
                <div><b>八度</b><span>音名对但八度不对时，界面会单独提示。</span></div>
                <div><b>逐音结果</b><span>音阶/MIDI 片段里每个音的颜色，快速找到是哪几个音拖后腿。</span></div>
              </div>

              <div class="tolerance-row">
                <span><b>入门</b> ±35¢</span>
                <span><b>标准</b> ±20¢</span>
                <span><b>严格</b> ±10¢</span>
              </div>

              <p class="body-text">
                建议先用 ±35¢ 或 ±20¢ 练到“能连续唱在范围内”，再切 ±10¢ 做精细控制。
                如果一开始就开最严格，很容易因为几音分的抖动而沮丧，反而练不下去。
              </p>
            </section>

            <section id="guide-route" class="guide-section">
              <header class="section-head">
                <span class="section-no">05</span>
                <div>
                  <h2>四周音准训练路线</h2>
                  <p>每天 15–20 分钟，比周末一次练两小时更有效。</p>
                </div>
              </header>

              <div class="week-list">
                <div class="week-item">
                  <span class="week-no">第 1 周</span>
                  <div>
                    <h3>听准与单音稳定</h3>
                    <p>单音模式，C3–C5 范围，容差 ±35¢。每次练 8–10 个音，每个音唱 3–4 秒。先追求“不飘”，再追求“很准”。</p>
                  </div>
                </div>
                <div class="week-item">
                  <span class="week-no">第 2 周</span>
                  <div>
                    <h3>五声音阶与大小调音阶</h3>
                    <p>先用五声音阶（do re mi sol la）建立连续换音的感觉，再练大调上行。每天 3–5 遍，不要追求速度。</p>
                  </div>
                </div>
                <div class="week-item">
                  <span class="week-no">第 3 周</span>
                  <div>
                    <h3>音程与短旋律</h3>
                    <p>练三度、五度、八度音程；用 MIDI 曲谱选 4–8 个音的短片段。先把每个音唱清楚，再把句子连起来。</p>
                  </div>
                </div>
                <div class="week-item">
                  <span class="week-no">第 4 周</span>
                  <div>
                    <h3>迁移到歌曲片段</h3>
                    <p>导入熟悉歌曲的单旋律 MIDI，选一句旋律反复练。录一遍回放，对比“自己听到的”和“实际唱出的”。</p>
                  </div>
                </div>
              </div>

              <div class="daily-plan">
                <strong>每日 15 分钟模板</strong>
                <ol>
                  <li>2 分钟：放松肩颈，做几次慢吸慢呼。</li>
                  <li>3 分钟：哼鸣或唇颤，找到轻松的声音。</li>
                  <li>5 分钟：单音或音阶，专注一个目标。</li>
                  <li>3 分钟：MIDI 短片段，把音连起来。</li>
                  <li>2 分钟：录一遍回放，记一个问题，明天改。</li>
                </ol>
              </div>
            </section>

            <section id="guide-vocal" class="guide-section">
              <header class="section-head">
                <span class="section-no">06</span>
                <div>
                  <h2>声乐基础：先把声音变“好用”</h2>
                  <p>音准只是声乐的一部分。以下是自学时最值得先建立的几个基础。</p>
                </div>
              </header>

              <div class="vocal-grid">
                <div class="vocal-card">
                  <h3>姿势</h3>
                  <p>双脚站稳，膝盖不锁死；胸口自然打开，肩膀放松；下巴微收，后颈延长。不要挺胸憋气，也不要塌腰。</p>
                </div>
                <div class="vocal-card">
                  <h3>呼吸与支撑</h3>
                  <p>进入「气息 → 基础呼吸」，先放松肩颈，自然呼吸一轮。再试轻轻发「嘘」声，听听声音有没有忽大忽小。最后用舒服的音高哼「嗯」。计时仅供参考，随时可以换气。头晕或不适就停下来，自然呼吸。</p>
                </div>
                <div class="vocal-card">
                  <h3>起音</h3>
                  <p>先用哼鸣找到声带轻松闭合的感觉，再过渡到元音。避免用喉咙“砸”出声音，也不要漏气到听不清音高。</p>
                </div>
                <div class="vocal-card">
                  <h3>元音与共鸣</h3>
                  <p>从 /a/、/e/、/i/、/o/、/u/ 五个元音练长音。保持口腔空间，声音向前向上，不要为了追求“亮”而挤喉咙。</p>
                </div>
                <div class="vocal-card">
                  <h3>换声区</h3>
                  <p>不要用蛮力冲高音。用滑音、警笛音（siren）和八度滑行找到轻混声；换声点附近减小音量，保持气流连续。</p>
                </div>
                <div class="vocal-card">
                  <h3>颤音与动态</h3>
                  <p>颤音是结果，不是用力摇出来的。先练直音稳定，再练渐强渐弱；不要为了“有感情”而压喉或大幅摇晃。</p>
                </div>
              </div>

              <div class="callout">
                <strong>自学声乐最重要的一条</strong>
                <p>
                  任何练习都不应该让你疼、哑、头晕或第二天说不出话。出现这些情况就停下来休息；
                  持续的声音问题请找声乐老师或耳鼻喉科医生，不要靠硬练解决。
                </p>
              </div>
            </section>

            <section id="guide-week" class="guide-section">
              <header class="section-head">
                <span class="section-no">07</span>
                <div>
                  <h2>七天入门计划</h2>
                  <p>每次 10–15 分钟，按自己的音域移调，不要硬唱高音。</p>
                </div>
              </header>

              <div class="plan-table">
                <div class="plan-row plan-head"><span>天</span><span>任务</span><span>目标</span></div>
                <div class="plan-row"><span>1</span><span>单音 C4–G4，每个音 3 秒，容差 ±35¢</span><span>能稳定唱在范围内</span></div>
                <div class="plan-row"><span>2</span><span>单音 A3–C5，随机 10 个音</span><span>减少“找不到音”</span></div>
                <div class="plan-row"><span>3</span><span>五声音阶上行，唱 3 遍</span><span>换音时不停顿</span></div>
                <div class="plan-row"><span>4</span><span>大调音阶上行 + 下行</span><span>上下行音高一致</span></div>
                <div class="plan-row"><span>5</span><span>三度/五度音程，各 5 组</span><span>音程距离感</span></div>
                <div class="plan-row"><span>6</span><span>《小星星》前两句，MIDI 选段</span><span>把音连成句子</span></div>
                <div class="plan-row"><span>7</span><span>录一段 30 秒回放，挑一个问题</span><span>建立自我反馈</span></div>
              </div>
            </section>

            <section id="guide-faq" class="guide-section">
              <header class="section-head">
                <span class="section-no">08</span>
                <div>
                  <h2>常见问题</h2>
                  <p>先排查环境和设置，再怀疑自己。</p>
                </div>
              </header>

              <div class="faq-list">
                <details>
                  <summary>麦克风没有反应 / 一直显示未连接</summary>
                  <p>确认使用 localhost 或 HTTPS 打开；在浏览器地址栏允许麦克风；检查系统输入设备和静音键；关闭占用麦克风的其他录音软件。</p>
                </details>
                <details>
                  <summary>总是偏高或偏低</summary>
                  <p>先看是“整体偏移”还是“上下飘”。整体偏移时先重听参考音。上下飘时可以缩短练习，先试一个轻松的长音。一次只改一个因素。</p>
                </details>
                <details>
                  <summary>检测到的音名差一个八度</summary>
                  <p>男声唱女声目标音时很常见。默认“允许八度不同”会按音级评分；想严格练八度，可以在设置里关闭它。</p>
                </details>
                <details>
                  <summary>参考音被麦克风收进去了</summary>
                  <p>请戴耳机。外放时参考音和你的声音会混在一起，检测会变差，严重时还会啸叫。</p>
                </details>
                <details>
                  <summary>音高线一直跳 / 经常断</summary>
                  <p>可能是环境噪声、麦克风太远、声音太虚或蓝牙耳机延迟。靠近麦克风、换有线耳机、用更实的“啊”声再试。</p>
                </details>
                <details>
                  <summary>分数很低，是不是我不适合唱歌？</summary>
                  <p>不是。分数只反映这一遍的音高和稳定性，不评价音色、乐感或潜力。先把容差放宽，把练习时长缩短，保证每次都能完成。</p>
                </details>
              </div>
            </section>

            <section id="guide-safety" class="guide-section">
              <header class="section-head">
                <span class="section-no">09</span>
                <div>
                  <h2>练习安全与心态</h2>
                  <p>能长期坚持的练习，才是好练习。</p>
                </div>
              </header>

              <div class="safety-list">
                <p>每天 10–20 分钟，比一次练到累更有效；嗓子疲劳时休息，不要靠“再唱一遍”硬撑。</p>
                <p>不要频繁挑战超出自己音域的高音；先把中声区唱稳，再慢慢扩展。</p>
                <p>录音回放会放大问题，但也会让你进步更快。每周留一次录音，别每唱一句都否定自己。</p>
                <p>如果持续沙哑、疼痛、失声，停止练习并寻求专业帮助。这个工具不能替代声乐老师或医疗建议。</p>
              </div>

              <div class="guide-cta">
                <div>
                  <strong>现在去练 10 分钟</strong>
                  <p>先单音，再音阶，最后用 MIDI 曲谱练一句旋律。</p>
                </div>
                <button type="button" class="btn btn-primary" @click="startPractice">
                  回到练习
                </button>
              </div>
            </section>
          </article>
        </div>
      </main>
    </div>
  </Transition>
</template>

<style scoped>
.guide-page {
  position: fixed;
  inset: 0;
  z-index: 70;
  overflow-y: auto;
  background:
    radial-gradient(circle at 8% 0%, rgba(0, 174, 236, 0.08), transparent 28%),
    radial-gradient(circle at 95% 4%, rgba(251, 114, 153, 0.06), transparent 24%),
    #f6f7f8;
  scroll-behavior: smooth;
}

.guide-bar {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 58px;
  padding: 9px max(16px, calc((100vw - 1120px) / 2));
  border-bottom: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(12px);
}

.guide-brand {
  display: flex;
  align-items: center;
  gap: 9px;
}

.guide-mark {
  display: grid;
  place-items: center;
  width: 33px;
  height: 33px;
  border-radius: 9px;
  background: linear-gradient(145deg, #00c3ff, #00a1d6);
  color: #fff;
  font-size: 16px;
  box-shadow: 0 4px 10px rgba(0, 174, 236, 0.22);
}

.guide-brand span:last-child {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.guide-brand strong {
  font-size: 14px;
}

.guide-brand small {
  color: var(--muted);
  font-size: 9px;
}

.guide-bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.guide-close {
  width: 32px;
  height: 32px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
  color: var(--muted);
  font-size: 21px;
  line-height: 1;
  cursor: pointer;
}

.guide-close:hover {
  color: var(--teal);
  border-color: rgba(0, 174, 236, 0.4);
}

.guide-body {
  max-width: 1120px;
  margin: 0 auto;
  padding: 26px 20px 70px;
}

.guide-hero {
  padding: 18px 2px 26px;
}

.hero-kicker {
  color: #0095c3;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.08em;
}

.guide-hero h1 {
  max-width: 760px;
  margin: 7px 0 11px;
  font-family: var(--font-display);
  font-size: clamp(30px, 4.2vw, 46px);
  font-weight: 800;
  line-height: 1.18;
  letter-spacing: -0.045em;
}

.guide-hero p {
  max-width: 760px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.85;
}

.hero-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 15px;
}

.hero-tags span {
  padding: 4px 9px;
  border: 1px solid rgba(0, 174, 236, 0.18);
  border-radius: 999px;
  background: var(--blue-soft);
  color: #0077a8;
  font-size: 9.5px;
}

.guide-grid {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  gap: 34px;
  align-items: start;
}

.guide-toc {
  position: sticky;
  top: 80px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 13px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
  box-shadow: var(--shadow);
}

.guide-toc strong {
  margin-bottom: 6px;
  color: var(--muted);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.12em;
}

.guide-toc a {
  padding: 5px 7px;
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 10.5px;
  text-decoration: none;
}

.guide-toc a:hover {
  background: var(--blue-soft);
  color: #0088bb;
}

.guide-section {
  padding: 0 0 30px;
  margin-bottom: 30px;
  border-bottom: 1px solid var(--border);
  scroll-margin-top: 78px;
}

.guide-section:last-child {
  border-bottom: 0;
}

.section-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 14px;
}

.section-no {
  flex: 0 0 auto;
  color: rgba(0, 174, 236, 0.55);
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 800;
  line-height: 1;
}

.section-head h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 24px;
  letter-spacing: -0.035em;
}

.section-head p {
  margin-top: 3px;
  color: var(--muted);
  font-size: 11px;
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.quick-card {
  padding: 13px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: #fff;
}

.quick-card b {
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  margin-bottom: 8px;
  border-radius: 7px;
  background: var(--blue-soft);
  color: #0088bb;
  font-size: 10px;
}

.quick-card h3 {
  margin: 0 0 5px;
  font-size: 12px;
}

.quick-card p {
  margin: 0;
  color: var(--muted);
  font-size: 10.5px;
  line-height: 1.65;
}

.callout {
  margin-top: 14px;
  padding: 12px 14px;
  border: 1px solid rgba(0, 174, 236, 0.16);
  border-radius: 10px;
  background: var(--blue-soft);
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.7;
}

.callout strong {
  display: block;
  margin-bottom: 4px;
  color: #0077a8;
  font-size: 11.5px;
}

.callout ul,
.daily-plan ol {
  margin: 6px 0 0;
  padding-left: 18px;
}

.callout li,
.daily-plan li {
  margin: 3px 0;
}

.callout.soft {
  border-color: rgba(251, 114, 153, 0.16);
  background: var(--pink-soft);
}

.callout.soft strong {
  color: #d9547c;
}

.callout.soft p {
  margin: 0;
}

.mode-table,
.plan-table {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #fff;
}

.mode-row,
.plan-row {
  display: grid;
  grid-template-columns: 0.7fr 1.4fr 2.2fr;
  gap: 10px;
  padding: 9px 12px;
  border-bottom: 1px solid #f0f2f4;
  color: var(--text-secondary);
  font-size: 10.5px;
  line-height: 1.55;
}

.mode-row:last-child,
.plan-row:last-child {
  border-bottom: 0;
}

.mode-head,
.plan-head {
  background: #f8fafc;
  color: var(--muted);
  font-size: 9.5px;
  font-weight: 500;
}

.mode-row b {
  color: #0077a8;
}

.plan-row {
  grid-template-columns: 44px 2fr 1.2fr;
}

.two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.note-card {
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #fff;
}

.note-card h3 {
  margin: 0 0 5px;
  font-size: 12px;
}

.note-card p {
  margin: 0;
  color: var(--muted);
  font-size: 10.5px;
  line-height: 1.7;
}

code {
  padding: 1px 4px;
  border-radius: 4px;
  background: #f2f4f6;
  color: #0077a8;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.92em;
}

.code-block {
  margin: 0 0 12px;
  padding: 12px 14px;
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #f8fafc;
  color: #0077a8;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  line-height: 1.8;
}

.code-block code {
  padding: 0;
  background: transparent;
}

.rule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.rule-grid > div {
  padding: 11px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #fff;
}

.rule-grid h3 {
  margin: 0 0 4px;
  font-size: 11.5px;
}

.rule-grid p {
  margin: 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.6;
}

.metric-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}

.metric-cards > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #fff;
}

.metric-cards b {
  color: #0077a8;
  font-size: 11px;
}

.metric-cards span {
  color: var(--muted);
  font-size: 10px;
  line-height: 1.55;
}

.tolerance-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin: 12px 0;
}

.tolerance-row span {
  padding: 5px 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: #fff;
  color: var(--muted);
  font-size: 10px;
}

.tolerance-row b {
  color: var(--text-secondary);
  font-weight: 600;
}

.body-text {
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.75;
}

.week-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.week-item {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  gap: 10px;
  padding: 11px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #fff;
}

.week-no {
  color: #0088bb;
  font-size: 10px;
  font-weight: 600;
}

.week-item h3 {
  margin: 0 0 3px;
  font-size: 11.5px;
}

.week-item p {
  margin: 0;
  color: var(--muted);
  font-size: 10.5px;
  line-height: 1.65;
}

.daily-plan {
  margin-top: 11px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #fff;
  color: var(--muted);
  font-size: 10.5px;
  line-height: 1.7;
}

.daily-plan strong {
  color: var(--text-secondary);
  font-size: 11.5px;
}

.vocal-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}

.vocal-card {
  padding: 11px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #fff;
}

.vocal-card h3 {
  margin: 0 0 4px;
  font-size: 11.5px;
  color: #0077a8;
}

.vocal-card p {
  margin: 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.65;
}

.faq-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.faq-list details {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #fff;
}

.faq-list summary {
  cursor: pointer;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 500;
}

.faq-list p {
  margin: 7px 0 0;
  color: var(--muted);
  font-size: 10.5px;
  line-height: 1.7;
}

.safety-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px 14px;
  border: 1px solid rgba(251, 114, 153, 0.16);
  border-radius: 10px;
  background: var(--pink-soft);
  color: var(--text-secondary);
  font-size: 10.5px;
  line-height: 1.7;
}

.guide-cta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 13px;
  padding: 14px;
  border: 1px solid rgba(0, 174, 236, 0.18);
  border-radius: 11px;
  background: var(--blue-soft);
}

.guide-cta strong {
  font-size: 12px;
}

.guide-cta p {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 10.5px;
}

.guide-enter-active,
.guide-leave-active {
  transition: opacity 180ms ease;
}

.guide-enter-from,
.guide-leave-to {
  opacity: 0;
}

@media (max-width: 900px) {
  .guide-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }

  .guide-toc {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 3px;
  }

  .guide-toc strong {
    flex-basis: 100%;
  }

  .guide-toc a {
    padding: 4px 7px;
    background: #f8fafc;
  }

  .quick-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .metric-cards,
  .vocal-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .guide-bar {
    padding: 8px 12px;
  }

  .guide-body {
    padding: 18px 13px 50px;
  }

  .guide-hero h1 {
    font-size: 30px;
  }

  .section-head h2 {
    font-size: 21px;
  }

  .quick-grid,
  .two-col,
  .rule-grid,
  .metric-cards,
  .vocal-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .mode-row,
  .plan-row {
    grid-template-columns: 1fr;
    gap: 3px;
  }

  .mode-head,
  .plan-head {
    display: none;
  }

  .guide-cta {
    align-items: flex-start;
    flex-direction: column;
  }

  .guide-cta .btn {
    width: 100%;
  }
}
</style>
