# Installation Guide (For AI Agents)

This guide is for AI agents installing the `web-deck` skill from `RZX00/web-deck`. The installable skill folder lives at `skills/web-deck/` inside the repository and contains `SKILL.md`, `references/`, and the runnable `resources/starter-engine/` template.

## Step 1: Locate Target Skills Directory

Choose the personal skills directory for your host agent (unless the user explicitly requested a project-local install):

| Agent | Personal Skills Directory | Project-Local Directory (if requested) |
|---|---|---|
| Claude Code | `~/.claude/skills/web-deck/` | `<project>/.claude/skills/web-deck/` |
| Codex / `.agents` standard | `~/.agents/skills/web-deck/` | `<project>/.agents/skills/web-deck/` |
| Cursor | `~/.cursor/skills/web-deck/` | `<project>/.cursor/skills/web-deck/` |
| Antigravity | `~/.gemini/config/skills/web-deck/` | `<project>/.gemini/config/skills/web-deck/` |

On Windows, `~` resolves to `%USERPROFILE%` (for example `$HOME` in PowerShell). Ask the user if your host skills path is unclear.

## Step 2: Download Repository to a Temporary Directory

Clone shallowly or download the main branch archive into a temporary directory (`/tmp` on macOS/Linux, `$env:TEMP` on Windows):

- Git: `git clone --depth 1 https://github.com/RZX00/web-deck.git`
- Archive: `https://github.com/RZX00/web-deck/archive/refs/heads/main.zip`

## Step 3: Validate and Copy

1. Verify both `skills/web-deck/SKILL.md` and `skills/web-deck/resources/starter-engine/engine/deck.js` exist inside the downloaded repository. Stop and report if either is missing.
2. If `<skills directory>/web-deck/` already exists, ask the user before overwriting; remove the old folder first if confirmed so stale files do not remain.
3. Copy `skills/web-deck/` to `<skills directory>/web-deck/` (so `<skills directory>/web-deck/SKILL.md` exists).
4. Delete the temporary directory.

**macOS / Linux example (Claude Code personal install)**:

```bash
tmp=$(mktemp -d)
git clone --depth 1 https://github.com/RZX00/web-deck.git "$tmp/repo"
mkdir -p ~/.claude/skills
cp -R "$tmp/repo/skills/web-deck" ~/.claude/skills/web-deck
rm -rf "$tmp"
```

**Windows PowerShell example (Codex / `.agents` personal install)**:

```powershell
$tmp = Join-Path $env:TEMP "web-deck-install"
Invoke-WebRequest https://github.com/RZX00/web-deck/archive/refs/heads/main.zip -OutFile "$tmp.zip"
Expand-Archive "$tmp.zip" -DestinationPath $tmp -Force
New-Item -ItemType Directory -Force "$HOME\.agents\skills" | Out-Null
Copy-Item "$tmp\web-deck-main\skills\web-deck" "$HOME\.agents\skills\web-deck" -Recurse
Remove-Item "$tmp.zip"; Remove-Item $tmp -Recurse
```

## Step 4: Check Local Runtime Prerequisites & Report

Verify what runtime tools are available (do not install global runtimes without asking):

1. `node --version` (Node.js 20+ required for `esbuild` single-file bundling)
2. Local Chrome, Edge, or Chromium (needed only for `npm run capture` automated visual QA; `npm run build` works without a browser)
3. `ffmpeg -version` (optional; needed only for `npm run export` MP4 output)

Tell the user:

> Installed `web-deck` into `<target path>`. Start a new session (or run `/reload-skills` in Claude Code if this is your first skill), then ask:
>
> `Use web-deck to create a single-file offline interactive WebGL2 presentation about "<your topic>".`
