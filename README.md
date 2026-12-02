# 颜手交响 · FaceBeat Symphony

基于开源创意项目 [Hashem-Al-Ghaili/music-maker](https://github.com/Hashem-Al-Ghaili/music-maker)（String Mirror）的纯浏览器技术底座升级打造——融合 **MediaPipe HandLandmarker 双手识别**、**FaceLandmarker 478 点五官/52 维 ARKit 表情识别** 与 **Web Audio API 零样本物理建模音频合成引擎** 的互动音乐游戏与自由创作工坊。

## 核心能力与玩法

### 1. 🎮 节奏闯关模式（4 首程序化原创编曲）
- **霓虹初遇 (Neon Pulse)** — Lo-Fi · 92 BPM · 入门
- **丝路幻弦 (Silk Road Mirage)** — Maqsum Hijaz · 104 BPM · 进阶（致敬原作乌德琴/卡农琴/西塔琴音色）
- **赛博狂潮 (Cyber Synthwave)** — House · 120 BPM · 挑战
- **街头律动 (Trap Bounce)** — Trap · 132 BPM · 大师

**手势 + 五官六维体感交互**：
- 🤚 **左右手划弦**：食指划过两侧发光驻波琴弦（支持 4 阶傅里叶驻波震动）
- 👄 **张嘴吃音 / 持续合唱**：触发人声合唱或 808 重低音，张嘴幅度实时调制人声共振峰（"oo"→"ah"→"ee"）与 Wah 滤波
- ✨ **挑眉星光**：挑高眉毛击碎眉心坠落的星光风铃音符
- 👁 **眨眼脉冲**：眼部紫光环重合瞬间眨眼，精准触发军鼓/拍手/手鼓
- 🎧 **歪头 DJ 滤镜**：向左/右歪头驱动低通/高通滤波与节拍同步回声
- 🔥 **FEVER 2× 爆发**：能量槽满后举起张开的双手或微笑触发 8 秒双倍狂欢

### 2. 🎹 自由即兴工坊（完整传承 Music Maker + 五官联动）
- 双手捏合拉开凭空创建虚拟琴弦，单手捏住弦身拉弯音、拉端点缩放/删除
- 全部 **24 种纯 Web Audio 合成乐器**（Karplus-Strong 物理拨弦 + 周期波钢琴/风琴 + 提琴体共振 + FM 钟声/钢鼓 + 人声共振峰 + 16 种鼓点）
- **7 种音阶**、**6 种多小节伴奏风格**、分轨开关、**跟随和弦 (Follow Chords)** 与多轨循环录音器
- **五官音乐联动矩阵**：自由开关张嘴人声和弦、挑眉风铃、眨眼鼓点、歪头 DJ 滤波、微笑琶音

### 3. ⌨️ 无摄像头键鼠模拟模式
无摄像头也能完整畅玩（自带实时联动表情的虚拟赛博人脸）：
- `A` / `D` 或鼠标划过琴弦：左右手划弦
- `Space` / `J`：张嘴（按住持续合唱）
- `W` / `I`：挑眉星光
- `S` / `K`：眨眼脉冲
- `←` / `→`（或 `Z` / `C`）：左/右歪头滤波
- `F`：微笑 / 能量满触发 FEVER

## 本地运行方式

在项目目录下启动任意静态 HTTP 服务器（摄像头与 ES Modules 需通过 `localhost` 或 `https` 访问）：

```bash
cd /Users/bytedance/.gemini/antigravity/scratch/facebeat-symphony
python3 -m http.server 8765
```

然后在 Chrome / Edge 中打开：`http://localhost:8765`
