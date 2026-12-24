# Web Deck

**English** | [简体中文](./README.zh-CN.md)

An Agent Skill that gives a coding agent a **starter engine, a single-file build, and capture checks** for interactive WebGL2 HTML presentations (`dist/<slug>.html`): beat-by-beat pacing, GLSL post-process addons, procedural + CC0 audio, EN/CJK typography. It was written after studying [*The Last Boring Slide*](https://thelastboringslide.com). It supplies the skeleton and the pipeline; it does **not** make an agent produce scenes of that quality (see [What you get, and what you do not](#what-you-get-and-what-you-do-not)).

<p align="center">
  <img src="./docs/assets/banner.jpg" alt="Web Deck hero banner: warm drafting tabletop with Swiss typography (WEB DECK — Offline WebGL2 Presentations), a charcoal specification card with geometric wireframe diagrams, and a glass display plate split diagonally between a cyanotype 3D terrain grid and a Bayer-dithered coastal horizon" width="100%" />
</p>

[![CI](https://github.com/RZX00/web-deck/actions/workflows/ci.yml/badge.svg)](https://github.com/RZX00/web-deck/actions/workflows/ci.yml)

---

## Inspiration: *The Last Boring Slide*

![Reference benchmark frames from The Last Boring Slide (thelastboringslide.com, @fluxxrider): 01 Scale Breakout chart leaving the slide into open sky; 02 Procedural Fresnel ocean and tactile paper boat; 03 1/I world scaling with a 1.28 km domino towering over a city; 04 Branching Futures with a sunlit bay and interactive split divider](./docs/assets/benchmark-last-boring-slide.jpg)

> **Attribution**: The 4 frames above are captures from the original [*The Last Boring Slide*](https://thelastboringslide.com) created by [@fluxxrider](https://x.com/fluxxrider) (generated via Claude Opus). `web-deck` does not claim authorship of those frames. They show the piece this project studied, **not** output of this skill.

### What you get, and what you do not

One-shot prompts for an HTML deck often degrade into sluggish DOM slides or cluttered UI boxes. `web-deck` gives the agent working parts instead:

- **A deck runtime**: scenes made of timed beats, `→` / click pacing, presenter notes, deep links, transitions (`fade`, `portal-in`, `portal-out`, `line`, `tear`).
- **Shared-camera split (`gfx.drawSplit`)**: two 3D scenes behind one camera with a draggable divider.
- **Four GLSL 300 es post-process addons**: `medium.js` (Paper → ASCII → 1-bit → 16-color Bayer pixels + `uRipple`), `halftone.js`, `blueprint.js`, `dither-ink.js`.
- **EN/CJK typography and audio**: `Intl.Segmenter("zh-CN")` word wrapping, kinsoku line-breaking, a Just-Intonation WebAudio synthesizer, and bundled CC0 foley clips (`6.6 KB`).
- **Build and capture**: one offline HTML file, a contact sheet of every beat, blank-frame and dpr-layout checks, optional MP4 export.

What it does not give:

- **No ready-made scenes.** The engine ships rounded boxes, gears, a few procedural textures and a sky dome. Water, terrain, cities, crowds and characters are not bundled; the agent has to write them per scene. With only the bundled parts, output looks like simple geometry seen through a filter.
- **No judgement of how a frame looks.** The capture checks catch blank frames and dpr layout drift. A frame that breaks the skill's own composition rules still passes.
- **No thesis.** The source piece works because its argument is researched step by step; the skill cannot supply that.

In the author's own trials (2026-11), decks built with this skill came out well below the piece it studied.

### Measured Starter Output (`starter-engine`)

Running `npm install && npm run build && npm run capture` inside `skills/web-deck/resources/starter-engine/` on Windows 11 + Node.js produced:

- **Single-File Bundle (`dist/main.html`)**: **1027.3 KB** total (`741.4 KB` inlined JS/CSS + `211.6 KB` Latin variable font subsets + `6.6 KB` CC0 foley MP3s) — opens directly from `file://` with zero CDN requests.
- **Capture checks (`npm run capture`)**: Renders 7 frames and checks that none is blank and that a `deviceScaleFactor: 2` render of the same physical size matches the 1× one (`HiDPI MAD = 0`, `Errors = 0`). Writes `preview-frames/contact-sheet.png` and `qa-report.json`.

---

## Status & Limitations

- **Status**: Personal open-source project (`starter-engine` v1.0.0); no versioned GitHub Releases or tags yet.
- **Tested Platforms**:
  - **Verified locally**: Windows 11 + Node.js build (`npm run build`) and 7-frame headless Chrome visual QA (`npm run capture`).
  - **Verified in CI**: GitHub Actions syntax checks (`node --check`), starter single-file HTML build on `ubuntu-latest` and `windows-latest`, `SKILL.md` line budget (`<= 100` lines), and `pack_skill.py --check`.
  - **Untested (`TBD`)**: Host skill auto-discovery in live Claude Code, Codex, and Cursor sessions on macOS/Linux, and remote execution of `install.sh` / `install.ps1` end-to-end.
- **Not For**: Conventional static slide decks, or standalone promo/talking-head MP4 editing workflows that do not need an interactive browser deliverable.
- **Dependencies**: Node.js 20+ and npm (`node_modules/` is excluded; run `npm install` in your deck workspace). `npm run capture` requires local Chrome, Edge, or Chromium; `npm run export` requires `ffmpeg`.
- **Data & Network**: Builds, screenshots, and the final HTML run **100% locally offline** with zero external network requests or telemetry. Your topic/brief text only enters the context of whichever AI agent you run.

---

## Install

**Recommended**: Send this single prompt to your coding agent (follows [`docs/install.md`](./docs/install.md)):

```text
Install the web-deck skill for me: https://raw.githubusercontent.com/RZX00/web-deck/main/docs/install.md
```

**One-Line Install Scripts** (copies `skills/web-deck/` into `~/.claude/skills/`, `~/.agents/skills/`, `~/.cursor/skills/`, and `~/.gemini/config/skills/`):

```bash
# macOS / Linux / Git Bash
curl -fsSL https://raw.githubusercontent.com/RZX00/web-deck/main/install.sh | bash
```

```powershell
# Windows PowerShell
irm https://raw.githubusercontent.com/RZX00/web-deck/main/install.ps1 | iex
```

**Manual Copy**: Copy [`skills/web-deck/`](./skills/web-deck) into your agent's skills directory:

| Agent | Personal Skills Directory |
|---|---|
| Claude Code | `~/.claude/skills/web-deck/` |
| Codex / `.agents` standard | `~/.agents/skills/web-deck/` |
| Cursor | `~/.cursor/skills/web-deck/` |
| Antigravity | `~/.gemini/config/skills/web-deck/` |

Start a new session after installing (in Claude Code, run `/reload-skills` if it is your first skill).

<details>
<summary>Claude Code Plugin Marketplace (.claude-plugin included; host load untested)</summary>

```text
/plugin marketplace add RZX00/web-deck
/plugin install web-deck@web-deck
```

</details>

---

## First Run

Prompt your agent with a thesis or research brief:

```text
Use web-deck to build a single-file offline interactive WebGL2 presentation on "Why Good Design Is Subtraction" — start with 3 visual-medium directions and a vertical slice of Act 1.
```

The skill workflow proceeds in gates:

1. **3-Direction Pitch (`Fit / Amplify / Unexpected`)**: Locks the thesis, visual medium transformation arc, topic-native corner counter, and interaction budget (`→` pacing + at most one hero drag/click beat).
2. **Vertical Slice (`starter-engine`)**: Copies `resources/starter-engine/` into a clean workspace, installs dependencies, and builds + captures the first 2–3 beats before scaling out.
3. **Automated QA & Delivery**: Verifies `preview-frames/contact-sheet.png` and `qa-report.json` (`HiDPI MAD = 0`, zero blank frames), then exports `dist/<slug>.html` (and optional MP4 via `npm run export`).

---

## How It Works

```mermaid
flowchart LR
    A[Thesis / Primary Sources] --> B[3-Direction Medium Pitch]
    B --> C[Copy starter-engine]
    C --> D[WebGL2 3D + GLSL Addons + 2D Type + WebAudio/CC0 SFX]
    D --> E[npm run build -> dist/slug.html]
    E --> F[npm run capture -> contact-sheet.png + qa-report.json]
    F --> G[Optional: npm run export -> MP4]
```

Modular GLSL 300 es shader passes live in `skills/web-deck/resources/starter-engine/addons/`:

| Addon | Export Signature | Visual Mechanism |
|---|---|---|
| [`medium.js`](./skills/web-deck/resources/starter-engine/addons/medium.js) | `createMedium(gfx, THREE, { palette })` | Tactile Paper → ASCII → 1-bit → 16-color Bayer pixels + `uRipple` shockwaves |
| [`halftone.js`](./skills/web-deck/resources/starter-engine/addons/halftone.js) | `createHalftone(gfx, THREE, { paperColor, inkA, inkB })` | Risograph duotone / rotated CMYK halftone & misregistration reveal |
| [`blueprint.js`](./skills/web-deck/resources/starter-engine/addons/blueprint.js) | `createBlueprint(gfx, THREE, { bgColor, lineColor, accentColor })` | Sobel edge detection + drafting grid + horizontal scanline reveal |
| [`dither-ink.js`](./skills/web-deck/resources/starter-engine/addons/dither-ink.js) | `createDitherInk(gfx, THREE, { inkColor, paperColor })` | 1-bit stipple / woodcut hatch + organic watercolor wash |

---

## Known Issues

- **Single-HTML Budget vs. CJK Fonts / Photos**: Default inline budget is `2560 KB`. Unsubsetted multi-megabyte CJK fonts or uncompressed PNGs will trip the budget check; see `references/typography-and-audio.md` (`fonttools` subsetting) and `references/visual-mediums.md` (`1600×900` JPEG compression). Without embedded CJK `.woff2` subsets, Chinese copy falls back to OS system fonts.
- **Headless Capture Browser Discovery**: `scripts/lib/chrome.mjs` locates local Chrome, Edge, or Chromium (override via `CHROME_BIN`). Without a browser installed, `npm run build` still emits the HTML deck, but `npm run capture` cannot run.
- **Remote Install Scripts**: `install.sh` and `install.ps1` follow tested patterns from sibling repos, but live curl/irm download execution has not yet been tested end-to-end across fresh OS sandboxes.

---

## Repository Layout

```text
web-deck/
├── skills/web-deck/                    # Core Agent Skill (copy this folder to install)
│   ├── SKILL.md                        # Compact entrypoint & workflow (78 lines)
│   ├── references/                     # On-demand guides: engine-api, visual-mediums, typography-and-audio, evolution
│   └── resources/starter-engine/       # Runnable WebGL2/Three/Shader/Typography/Audio/QA template
│       ├── engine/                     # gfx, typography, audio, overlay, transitions, world3d
│       ├── addons/                     # medium, photo, halftone, blueprint, dither-ink
│       ├── assets/sfx/                 # 4 bundled CC0 foley MP3s (6.6 KB total) + LICENSE-SFX.txt
│       ├── decks/main/                 # Minimal runnable starter deck
│       └── scripts/                    # build.mjs, capture-frames.mjs, export-video.mjs
├── .claude-plugin/                     # Claude Code plugin marketplace manifests
├── .github/workflows/ci.yml            # Ubuntu + Windows starter build & package verification
├── docs/                               # install.md & showcase assets
├── install.sh / install.ps1            # Cross-platform installer scripts
├── tools/pack_skill.py                 # Deterministic packer & checker for web-deck.skill
├── web-deck.skill                      # Packaged archive of skills/web-deck/
├── PROMPT_TEMPLATE.txt                 # One-line Agent install prompt
└── LICENSE                             # MIT License
```

---

## Credits & License

- **Code & Skill**: Licensed under [MIT](./LICENSE).
- **Benchmark Inspiration**: [*The Last Boring Slide*](https://thelastboringslide.com) by [@fluxxrider](https://x.com/fluxxrider) — cited strictly as the design and architectural reference benchmark.
- **Bundled Sound Effects**: The 4 short foley clips under `skills/web-deck/resources/starter-engine/assets/sfx/` (`paper.mp3`, `click.mp3`, `thud.mp3`, `shutter.mp3`, 6.60 KB total) are sourced from Freesound under **CC0 1.0 Universal**; see [`LICENSE-SFX.txt`](./skills/web-deck/resources/starter-engine/assets/sfx/LICENSE-SFX.txt).
