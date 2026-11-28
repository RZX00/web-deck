# 安装说明（供 Agent 执行）

本文件供 Agent 在用户要求安装 `web-deck` 时执行。技能正文在仓库的 `skills/web-deck/` 目录，内含提示词、参考文档以及可运行的 `resources/starter-engine/` 引擎模板。

## Step 1: 确定目标技能目录

按当前宿主选择用户级技能目录（除非用户明确要求装在项目内）：

| Agent | 个人技能目录 | 项目内技能目录（仅当用户要求时） |
|---|---|---|
| Claude Code | `~/.claude/skills/web-deck/` | `<project>/.claude/skills/web-deck/` |
| Codex / 通用 `.agents` Agent | `~/.agents/skills/web-deck/` | `<project>/.agents/skills/web-deck/` |
| Cursor | `~/.cursor/skills/web-deck/` | `<project>/.cursor/skills/web-deck/` |
| Antigravity | `~/.gemini/config/skills/web-deck/` | `<project>/.gemini/skills/web-deck/` |

Windows 上 `~` 指用户主目录（如 `$env:USERPROFILE`）。如果不确定当前宿主的目录，先问用户。

## Step 2: 下载仓库到临时目录

从本文件的 raw 地址推导压缩包地址或直接浅克隆：

- Git：`git clone --depth 1 https://github.com/RZX00/web-deck.git`
- Archive：`https://github.com/RZX00/web-deck/archive/refs/heads/main.zip`

解压或克隆到系统临时目录（macOS/Linux 用 `/tmp`，Windows PowerShell 用 `$env:TEMP`）。

## Step 3: 校验并复制

1. 确认下载目录里同时存在 `skills/web-deck/SKILL.md` 和 `skills/web-deck/resources/starter-engine/engine/deck.js`。缺任一个文件就停下并报错。
2. 如果目标路径已存在 `web-deck/`，先向用户确认是否覆盖；同意后先删除旧目录，再复制新目录，避免旧文件残留。
3. 把 `skills/web-deck/` 整个复制到 Step 1 选定的目标路径（使 `<技能目录>/web-deck/SKILL.md` 存在）。
4. 删除临时目录。

**macOS / Linux 示例（安装到 Claude Code）**：

```bash
tmp=$(mktemp -d)
git clone --depth 1 https://github.com/RZX00/web-deck.git "$tmp/repo"
mkdir -p ~/.claude/skills
cp -R "$tmp/repo/skills/web-deck" ~/.claude/skills/web-deck
rm -rf "$tmp"
```

**Windows PowerShell 示例（安装到 Codex / .agents）**：

```powershell
$tmp = Join-Path $env:TEMP "web-deck-install"
Invoke-WebRequest https://github.com/RZX00/web-deck/archive/refs/heads/main.zip -OutFile "$tmp.zip"
Expand-Archive "$tmp.zip" -DestinationPath $tmp -Force
New-Item -ItemType Directory -Force "$HOME\.agents\skills" | Out-Null
Copy-Item "$tmp\web-deck-main\skills\web-deck" "$HOME\.agents\skills\web-deck" -Recurse
Remove-Item "$tmp.zip"; Remove-Item $tmp -Recurse
```

## Step 4: 检查运行环境并告知用户如何开始

检查以下环境是否已存在（本技能不含 Node.js 与浏览器，不要未经允许自动安装全局软件）：

1. `node --version`（构建与 `esbuild` 打包需要 Node.js 20+）
2. 本机 Chrome / Edge / Chromium（`npm run capture` 自动化视觉质检需要无头浏览器；若只是构建单文件 HTML，可只跑 `npm run build`）
3. `ffmpeg -version`（可选，仅在运行 `npm run export` 导出 MP4 视频时需要）

告诉用户：

> 已将 `web-deck` 安装到 `<目标路径>`。新开一个会话（Claude Code 首次装技能请先运行 `/reload-skills`），然后对我说：
>
> `用 web-deck，围绕「<你的主题>」做一份可交互、单文件离线的 WebGL2 演示文稿。`
