# Web Deck

让 Agent 根据主题或研究资料，一次产出**单文件、离线可交互的 WebGL2 HTML 演示文稿**（`dist/<slug>.html`）与自动化视觉质检图。

<p align="center">
  <img src="./docs/assets/banner.jpg" alt="Web Deck 头图：浅米色制图桌面上，左上角是 WEB DECK 与副标题及红色套准十字，左下角放着带有线框几何与时间轴波形的深灰技术规格卡，右侧玻璃展示板斜向分割成左侧蓝晒 3D 地形线框网格与右侧日光海岸 16 色抖动像素图" width="100%" />
</p>

[![CI](https://github.com/RZX00/web-deck/actions/workflows/ci.yml/badge.svg)](https://github.com/RZX00/web-deck/actions/workflows/ci.yml)

## 实际效果

![Web Deck 四种视觉媒介实拍对比：01 程序化 3D 齿轮与暖色纸面光照；02 GPU 实例化轨道网格与地球地平线；03 gl.scissor 共享相机双世界拖拽对比；04 16 色 Bayer 抖动像素转换与中文字体排版](./docs/assets/showcase-compare.jpg)

上图展示了基于同一套引擎内核跑出的四类视觉媒介（实时 WebGL2 无头渲染截图，非后期合成效果图）：

- **程序化 3D 与纸面物理光影**（左上）：`world3d.js` 倒角齿轮与地面刻度，用纯几何与物理打光表达状态锁死与机械咬合。
- **百万级实例化网络与地球尺度**（右上）：GPU 实例化轨迹线配合深度雾与大气边缘光。
- **共享相机双世界 `gl.scissor` 分屏对比**（左下）：左右两套平行 3D 场景共享同一相机视角，观众可拖动中间分隔线实时对照。
- **16 色 Bayer 抖动像素媒介阶梯 + 中文排版**（右下）：`addons/medium.js` 将底层图片量化为 16 色像素画，并在左上角保留低噪点天空区放置中文标题（`Intl.Segmenter` 分词、禁则断行与中英混排间距）。

`skills/web-deck/resources/starter-engine/` 内置了一个可立即构建的最小起始文稿（`decks/main/`，1 场景 2 节拍 + `gl.scissor` 分屏演示 + 4 个 CC0 音效）：

- **产物大小（实测）**：在 Windows 11、Node.js 下执行 `npm install && npm run build`，741 KB 内联脚本与样式 + 211.6 KB 拉丁字体子集 + 6.6 KB CC0 音效打包为单文件 `dist/main.html`，总大小 **1027.3 KB**（约 1.0 MB，完全离线打开，不依赖 CDN）。
- **自动化视觉质检（实测）**：执行 `npm run capture` 在 7 帧关键拍点与 `2× HiDPI` 缩放下运行黑屏/白屏与左右区域方差检测，`HiDPI MAD = 0`、`Errors = 0`，输出 `preview-frames/contact-sheet.png` 与 `qa-report.json`。

## 状态与限制

- **状态**：引擎 `web-deck-starter` 版本 `1.0.0`，个人开源项目；尚未发布正式 release 与 tag。
- **能用在哪**：标准 Agent Skills 目录结构。**已实测**在 Windows 11 + Node.js（ESBuild / Three.js / 无头 Chrome 截图质检）上跑通完整构建与 7 帧视觉质检；**未实测〔待核〕**：Claude Code / Codex / Cursor 在 macOS 与 Linux 下的自动触发与 `install.sh` / `install.ps1` 远端拉取路径，首次推送后由 CI 在 `ubuntu-latest` 和 `windows-latest` 上自动验证语法检查与单文件构建。
- **不适合**：
  - 静态 PPT / 文档型普通幻灯片（请直接用 Markdown 或常规幻灯片工具）；
  - 重点需要真人口播剪辑、片头配乐或逐帧批量模板导出的**纯宣传视频**（请使用 Remotion、Motion Graphics 工具或 FFmpeg）；
  - 没有 WebGL2 显卡加速支持的极简嵌入式浏览器环境。
- **依赖**：Node.js 20+ 与 npm（仓库不带 `node_modules`，首次需在工作区跑 `npm install`）；`npm run capture` 自动化截图需本机已安装 Chrome、Edge 或 Chromium；`npm run export` 导出 MP4 视频需本机有 `ffmpeg`。
- **数据去向**：构建、截图质检与单文件运行**100% 在本地离线完成**，默认打包产物零外网请求，不收集遥测数据。你交给 Agent 处理的文稿主题与素材仅进入你所用模型的上下文。

## 安装

**推荐**：把下面这句话发给你的 Agent，它会按 [`docs/install.md`](./docs/install.md) 安装到对应位置并检查本地依赖：

```text
帮我安装 Web Deck：https://raw.githubusercontent.com/RZX00/web-deck/main/docs/install.md
```

**一键脚本安装**（将 `skills/web-deck/` 复制到 `~/.claude/skills/`、`~/.agents/skills/`、`~/.cursor/skills/` 与 `~/.gemini/config/skills/`）：

```bash
# macOS / Linux / Git Bash
curl -fsSL https://raw.githubusercontent.com/RZX00/web-deck/main/install.sh | bash
```

```powershell
# Windows PowerShell
irm https://raw.githubusercontent.com/RZX00/web-deck/main/install.ps1 | iex
```

**手动安装**：将本仓库中的 [`skills/web-deck/`](./skills/web-deck) 整个文件夹复制到对应 Agent 的技能目录：

| Agent | 个人技能目录 |
|---|---|
| Claude Code | `~/.claude/skills/web-deck/` |
| Codex / `.agents` 规范 Agent | `~/.agents/skills/web-deck/` |
| Cursor | `~/.cursor/skills/web-deck/` |
| Antigravity | `~/.gemini/config/skills/web-deck/` |

复制完成后，`SKILL.md` 应位于 `<技能目录>/web-deck/SKILL.md`。Claude Code 首次装技能需运行 `/reload-skills`。

<details>
<summary>Claude Code 插件市场安装（.claude-plugin 已配置，待实测）</summary>

```text
/plugin marketplace add RZX00/web-deck
/plugin install web-deck@web-deck
```

</details>

## 第一次使用

对 Agent 说：

```text
用 web-deck，围绕「为什么好设计是做减法」做一个可交互、单文件离线的 WebGL2 演示文稿，包含 3 个方向提案和第一幕垂直切片。
```

Agent 会按技能工作流依次交付：

1. **三方向提案（Fit / Amplify / Unexpected）**：锁定一句话主旨、视觉媒介演变弧线、主题原生角标计数与交互预算（默认 `→` 翻拍 + 最多一个核心拖拽/点击高潮）。
2. **垂直切片工作区**：把 `resources/starter-engine/` 复制到你的新项目目录并安装依赖，先做出前 2–3 个节拍跑通 `npm run build` 和 `npm run capture`。
3. **质检与交付物**：通过 `contact-sheet.png` 与 `qa-report.json` 确认无白屏、无遮挡、无字号挤压后，扩写其余幕并产出最终单文件 `dist/<slug>.html`（需视频备份时再跑 `npm run export`）。

## 工作原理

```mermaid
flowchart LR
    A[主题 / 一手资料] --> B[3 方向媒介提案]
    B --> C[拷贝 starter-engine]
    C --> D[WebGL2 3D + GLSL Addons + 2D 排版 + WebAudio/CC0 SFX]
    D --> E[npm run build → 单文件 dist/slug.html]
    E --> F[npm run capture → contact-sheet.png + qa-report.json]
    F --> G[可选：npm run export → MP4]
```

技能采用渐进式结构（`SKILL.md` 控制在 100 行以内，参考文档按需读取），核心可组合的 GLSL 300 es 着色器模块放在 `skills/web-deck/resources/starter-engine/addons/`：

| 模块 | 导出接口 | 适用视觉机制 |
|---|---|---|
| [`medium.js`](./skills/web-deck/resources/starter-engine/addons/medium.js) | `createMedium(gfx, THREE, { palette })` | 纸面 → ASCII 字符流 → 1-bit → 16 色 Bayer 抖动像素 + `uRipple` 扩散波 |
| [`halftone.js`](./skills/web-deck/resources/starter-engine/addons/halftone.js) | `createHalftone(gfx, THREE, { paperColor, inkA, inkB })` | Risograph 双色 / CMYK 网点印刷与错位套印揭晓 |
| [`blueprint.js`](./skills/web-deck/resources/starter-engine/addons/blueprint.js) | `createBlueprint(gfx, THREE, { bgColor, lineColor, accentColor })` | Sobel 边缘提取 + 制图网格 + 横向扫描显影光束 |
| [`dither-ink.js`](./skills/web-deck/resources/starter-engine/addons/dither-ink.js) | `createDitherInk(gfx, THREE, { inkColor, paperColor })` | 1-bit 点刻（stipple）/ 木刻排线 + 水彩扩散转场 |

## 已知问题

- **单文件体积与中文字体/大图冲突**：默认内联体积上限为 `2560 KB`。直接塞入未经裁剪的数 MB 中文字体文件或高分辨率 PNG 会超出预算。`references/typography-and-audio.md` 与 `references/visual-mediums.md` 提供了 `fonttools` 按字表子集化和 `Pillow` JPEG `1600×900` 压缩命令；未嵌入中文字体时，中文显示依赖打开机器的系统字体（如思源黑体 / 微软雅黑 / 苹方）。
- **无头截图依赖本机浏览器**：`scripts/lib/chrome.mjs` 通过 `playwright-core` 查找本机已安装的 Chrome、Edge 或 Chromium（可通过 `CHROME_PATH` 环境变量指定）。不装浏览器不影响 `npm run build` 生成单文件 HTML，但无法自动生成 `contact-sheet.png`。
- **Shell 与环境提示**：`install.sh` 与 `install.ps1` 按标准结构编写，尚未在 macOS / Linux / 全新 Windows 沙盒逐一在线下载实测。

## 仓库内容

```text
web-deck/
├── skills/web-deck/                    # Agent 技能本体（安装时复制此目录）
│   ├── SKILL.md                        # 核心入口与工作流（<= 100 行）
│   ├── references/                     # 按需加载：视觉媒介、排版与音效、迭代规范
│   └── resources/starter-engine/       # 可运行的三维/着色器/排版/音效/QA 引擎模板
│       ├── engine/                     # gfx (WebGL2/Three), typography, audio, overlay, transitions
│       ├── addons/                     # medium, photo, halftone, blueprint, dither-ink
│       ├── assets/sfx/                 # 4 个捆绑 CC0 拟音 MP3（共 6.6 KB）+ LICENSE-SFX.txt
│       ├── decks/main/                 # 最小可运行示例文稿
│       └── scripts/                    # build.mjs, capture-frames.mjs, export-video.mjs
├── .claude-plugin/                     # Claude Code 插件清单
├── .github/workflows/ci.yml            # 跨平台语法检查、starter 构建与打包校验
├── docs/                               # install.md 与演示图资源
├── install.sh / install.ps1            # macOS/Linux 与 Windows 一键安装脚本
├── tools/pack_skill.py                 # 确定性打包与校验 web-deck.skill
├── web-deck.skill                      # skills/web-deck/ 的标准压缩归档
├── PROMPT_TEMPLATE.txt                 # 发给 Agent 的一句话安装指令
└── LICENSE                             # MIT License
```

## 许可证

代码、技能文档与引擎模板采用 [MIT](./LICENSE) 协议开源。

`skills/web-deck/resources/starter-engine/assets/sfx/` 下附带的 4 个拟音片段（`paper.mp3`、`click.mp3`、`thud.mp3`、`shutter.mp3`，合计 6.60 KB）来自 Freesound，均采用 **CC0 1.0 Universal** 协议，原作者与来源记录见 [`LICENSE-SFX.txt`](./skills/web-deck/resources/starter-engine/assets/sfx/LICENSE-SFX.txt)。
