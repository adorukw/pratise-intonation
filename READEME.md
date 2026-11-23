> 这是一个用来练习音准的工具

## 功能

- 点击虚拟琴键或随机出题，播放目标音的参考音
- 参考音支持「唱名」音色：按目标音高合成 do re mi fa sol la xi，也可切换为纯音
- 用麦克风实时检测演唱音高，显示当前音名、频率与音分偏差
- 音准表 + 最近 8 秒音高轨迹 + ±容差目标带
- 唱名提示：do re mi fa sol la xi（固定唱名，C=do），可在设置中关闭
- 检测时长可调（默认 4 秒，1.5–8 秒），并显示实时计时条
- 单次评分：平均偏差、命中率、稳定度、八度（取最后约 1.5 秒的稳定段）
- 设置：A4 基准、容差、检测时长、八度策略、唱名显示、参考音音色、音域、输入设备、参考音音量
- 练习记录保存在本机 `localStorage`，音频不上传

## 技术栈

Vue 3 + TypeScript + Vite + Web Audio API + pitchy（MPM 音高检测）+ Canvas 2D。

## 开发

```bash
npm install
npm run dev      # 开发服务器
npm test         # 领域逻辑单元测试
npm run build    # 类型检查 + 生产构建
npm run preview  # 预览生产构建
```

打开终端提示的地址（默认 `http://localhost:5173`）。麦克风需要 **localhost 或 HTTPS** 才能使用。

建议使用较新的 Chrome / Edge / Safari；需要浏览器支持 Web Audio、`getUserMedia` 和 `color-mix()`。

## 使用

1. 戴上耳机（重要：避免参考音被麦克风拾取）。
2. 允许浏览器使用麦克风。
3. 点击一个琴键，或点「开始练习 / 随机出题」。
4. 听完参考音（默认是唱名，如 la）后，用「啊」或「哦」唱一个稳定的长音。
5. 唱稳后开始计时，默认 4 秒后自动评分；时长可在设置里拉长到 8 秒。
6. 评分取最后约 1.5 秒的稳定段，前面的找音/滑音不会被过度扣分。
7. 目标音、当前音、琴键和结果都会显示唱名；不需要时可在设置里关闭。
8. 如果更喜欢传统提示音，可在设置中把「参考音音色」改为「纯音」。

详细设计见 [`docs/intonation-practice-design.md`](docs/intonation-practice-design.md)。
