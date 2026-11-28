# Web Deck

[English](./README.md) | **简体中文**

把爆火的 [*The Last Boring Slide*](https://thelastboringslide.com)（“The Last AI PowerPoint”）拆解沉淀为任何 AI Agent 都能复用的技能包：根据主题或一手资料，一次产出**单文件、离线可交互的 WebGL2 HTML 演示文稿**（`dist/<slug>.html`）与自动化 `2×` HiDPI 视觉质检图。

<p align="center">
  <img src="./docs/assets/banner.jpg" alt="Web Deck 头图：浅米色制图桌面上，左上角是 WEB DECK 与副标题及红色套准十字，左下角放着带有线框几何与时间轴波形的深灰技术规格卡，右侧玻璃展示板斜向分割成左侧蓝晒 3D 地形线框网格与右侧日光海岸 16 色抖动像素图" width="100%" />
</p>

[![CI](https://github.com/RZX00/web-deck/actions/workflows/ci.yml/badge.svg)](https://github.com/RZX00/web-deck/actions/workflows/ci.yml)

---

## 拆解标杆：*The Last Boring Slide*

![《The Last Boring Slide》原片 4 帧实拍标杆（thelastboringslide.com，@fluxxrider）：01 破框高塔；02 程序化海水与纸船光照；03 1/I 逆向缩放的 1.28 km 多米诺巨碑；04 共享相机双世界海湾对比](./docs/assets/benchmark-last-boring-slide.jpg)

> **出处说明**：以上 4 帧截图取自 [@fluxxrider](https://x.com/fluxxrider) 用 Claude Opus 创作的现象级单文件作品 [*The Last Boring Slide*](https://thelastboringslide.com)。本仓库不冒充原作作者，而是将其视作**逆向拆解的视觉与工程标杆**。

直接给大模型一句提示词写单文件 HTML 往往会退化成卡顿的 DOM 堆叠或混乱浮层框。`web-deck` 把原作背后的创作纪律封装成了可复用的工程骨架与质检门禁：

- **破框尺度与逆向缩放（`1/I`）**：在跨越数个数量级的 3D 镜头中保持焦点在原点附近、反向缩放周围世界，避免浮点抖动与深度崩溃（对应上图 `01`、`03`）。
- **物理光照与共享相机 `gl.scissor` 分屏（`gfx.drawSplit`）**：同一相机视角下在左右两个平行 3D 世界间实时拖拽对照（对应上图 `04`）。
- **模块化 GLSL 300 es 着色器插件**：内置 `medium.js`（纸面 → ASCII → 1-bit → 16 色 Bayer 抖动像素 + `uRipple` 扩散波）、`halftone.js`、`blueprint.js` 与 `dither-ink.js`。
- **无框中英排版与纯律程序化音效**：使用 `Intl.Segmenter("zh-CN")` 分词与禁则断行，把文字直接落入干净负空间；声音采用 D1 纯律合成器与捆绑 CC0 拟音（`6.6 KB`）。

### 起始模板实测数据（`starter-engine`）

在 Windows 11 + Node.js 下进入 `skills/web-deck/resources/starter-engine/` 运行 `npm install && npm run build && npm run capture`：

- **单文件产物（`dist/main.html`）**：总大小 **1027.3 KB**（内联 JS/CSS `741.4 KB` + 拉丁可变字体子集 `211.6 KB` + CC0 拟音 MP3 `6.6 KB`），离线 `file://` 直接打开，零外部网络请求。
- **自动化视觉质检（`npm run capture`）**：覆盖 7 个关键拍点与 `2× HiDPI` 缩放检查，`HiDPI MAD = 0`、`Errors = 0`，输出 `preview-frames/contact-sheet.png` 与 `qa-report.json`。

---

## 状态与限制

- **状态**：个人开源项目（`starter-engine` v1.0.0），尚未发布带版本号的 Release 与 Tag。
- **验证范围**：
  - **已本机实测**：Windows 11 + Node.js 完整单文件构建与 7 帧无头 Chrome 视觉质检。
  - **已由 CI 实测**：GitHub Actions 在 `ubuntu-latest` 与 `windows-latest` 上的全量 JS/MJS 语法检查、起始工程构建、`SKILL.md` 行数守卫（`<= 100` 行）及 `pack_skill.py --check`。
  - **未实测〔待核〕**：Claude Code / Codex / Cursor 在 macOS 与 Linux 下的自动触发，以及 `install.sh` / `install.ps1` 的远端在线拉取执行。
- **不适合**：传统静态汇报型 PPT，或不需要交互式浏览器产物、只做口播剪辑的纯视频导出需求。
- **依赖**：Node.js 20+ 与 npm（仓库不附带 `node_modules`，首次需运行 `npm install`）；`npm run capture` 依赖本机 Chrome / Edge / Chromium；`npm run export` 导出 MP4 需本机已装 `ffmpeg`。
- **数据去向**：构建、截图与单文件展示 **100% 本地离线完成**，零遥测、零联网请求。

---

## 安装

**推荐**：把下面这句发给你的 Agent，它会按 [`docs/install.md`](./docs/install.md) 完成安装并检查依赖：

```text
Install the web-deck skill for me: https://raw.githubusercontent.com/RZX00/web-deck/main/docs/install.md
```

**一键脚本安装**（将 `skills/web-deck/` 安装至 `~/.claude/skills/`、`~/.agents/skills/`、`~/.cursor/skills/` 与 `~/.gemini/config/skills/`）：

```bash
# macOS / Linux / Git Bash
curl -fsSL https://raw.githubusercontent.com/RZX00/web-deck/main/install.sh | bash
```

```powershell
# Windows PowerShell
irm https://raw.githubusercontent.com/RZX00/web-deck/main/install.ps1 | iex
```

**手动复制**：将 [`skills/web-deck/`](./skills/web-deck) 整个目录复制到对应 Agent 的技能文件夹（完成后 `<技能目录>/web-deck/SKILL.md` 应存在）：

| Agent | 个人技能目录 |
|---|---|
| Claude Code | `~/.claude/skills/web-deck/` |
| Codex / `.agents` 规范 Agent | `~/.agents/skills/web-deck/` |
| Cursor | `~/.cursor/skills/web-deck/` |
| Antigravity | `~/.gemini/config/skills/web-deck/` |

<details>
<summary>Claude Code 插件市场安装（.claude-plugin 已配置，待实测）</summary>

```text
/plugin marketplace add RZX00/web-deck
/plugin install web-deck@web-deck
```

</details>

---

## 第一次使用

对 Agent 说：

```text
用 web-deck，围绕「为什么好设计是做减法」做一个可交互、单文件离线的 WebGL2 演示文稿，先给 3 个方向提案并完成第一幕垂直切片。
```

---

## 工作原理

```mermaid
flowchart LR
    A[主题 / 一手资料] --> B[3 方向媒介提案]
    B --> C[拷贝 starter-engine]
    C --> D[WebGL2 3D + GLSL Addons + 2D 排版 + WebAudio/CC0 SFX]
    D --> E[npm run build -> dist/slug.html]
    E --> F[npm run capture -> contact-sheet.png + qa-report.json]
    F --> G[可选: npm run export -> MP4]
```

| 插件模块 | 导出接口 | 视觉机制 |
|---|---|---|
| [`medium.js`](./skills/web-deck/resources/starter-engine/addons/medium.js) | `createMedium(gfx, THREE, { palette })` | 纸面 → ASCII → 1-bit → 16 色 Bayer 像素 + `uRipple` 扩散波 |
| [`halftone.js`](./skills/web-deck/resources/starter-engine/addons/halftone.js) | `createHalftone(gfx, THREE, { paperColor, inkA, inkB })` | Risograph 双色 / CMYK 网点印刷与错位套印 |
| [`blueprint.js`](./skills/web-deck/resources/starter-engine/addons/blueprint.js) | `createBlueprint(gfx, THREE, { bgColor, lineColor, accentColor })` | Sobel 边缘检测 + 制图网格 + 扫描显影光束 |
| [`dither-ink.js`](./skills/web-deck/resources/starter-engine/addons/dither-ink.js) | `createDitherInk(gfx, THREE, { inkColor, paperColor })` | 1-bit 点刻 / 木刻排线 + 水彩扩散转场 |

---

## 已知问题

- **单文件体积与中文字体/大图冲突**：默认打包预算上限为 `2560 KB`；直接内嵌未裁剪的大体积中文字体或大图会超限，需使用 `references/typography-and-audio.md`（`fonttools` 按用字子集化）与 `references/visual-mediums.md`（`1600×900` JPEG 压缩）流程；未嵌中文字体时回退系统字体。
- **无头截图依赖本机浏览器**：`scripts/lib/chrome.mjs` 会查找本机 Chrome、Edge 或 Chromium（可通过 `CHROME_PATH` 环境变量覆盖）。无浏览器时 `npm run build` 仍可成功，但无法跑 `npm run capture`。

---

## 致谢与许可证

- **代码与技能**：基于 [MIT](./LICENSE) 协议开源。
- **灵感与设计标杆**：[*The Last Boring Slide*](https://thelastboringslide.com)（[@fluxxrider](https://x.com/fluxxrider)）。
- **捆绑拟音**：`skills/web-deck/resources/starter-engine/assets/sfx/` 下 4 个片段（共 6.60 KB）均来自 Freesound **CC0 1.0 Universal** 授权，详情见 [`LICENSE-SFX.txt`](./skills/web-deck/resources/starter-engine/assets/sfx/LICENSE-SFX.txt)。
