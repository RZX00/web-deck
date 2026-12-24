---
name: web-deck
description: >-
  Builds single-file, offline, interactive WebGL2 HTML keynote presentations and visual
  essays with bespoke GLSL shaders, procedural + CC0 foley audio, EN/CJK typography,
  automated visual QA, and optional MP4 export. Use when the user asks for an interactive
  offline HTML presentation, real-time GLSL shader storytelling deck, or browser keynote
  showcase. Do not use for static slide decks, general web apps, compact inline widgets,
  or pure video-editing pipelines that do not need an interactive WebGL2 HTML deliverable.
---

# Web Deck (Interactive WebGL2 Presentation)

Create single-file offline WebGL2 HTML presentations (`dist/<slug>.html`) where each transition transforms the visual medium itself so the audience feels the argument before reading it.

## Skill Routing (Choose the Right Tool First)

| Deliverable / Need | Best Tool / Pipeline |
| :--- | :--- |
| **Interactive offline HTML keynote** (`→` pacing, drag split, live GLSL shaders) | **This skill (`web-deck`)** |
| **Exportable MP4 launch film / React-driven motion video** | Dedicated video-motion pipelines (e.g., Remotion, motion-graphics CLIs, FFmpeg) |
| **Real studio SFX / voiceover mixing** | Freesound CC0 clips (`ffmpeg` normalized) + bundled `assets/sfx/` |

## 1. Ground & Align (High Freedom)

1. **Primary-Source Research First**: Ground the thesis in authoritative primary papers or verified data before sketching scenes. Cite sources quietly in monospace and label speculative sequences `"illustration"` (`示意`).
2. **Design From First Principles**: Anchor the audience's blind spot in a low-key everyday opener, close with a boomerang callback, and invest craft budget asymmetrically into climax beats—see [visual-mediums.md](./references/visual-mediums.md).
3. **Exploratory 3-Direction Pitch & Lock 4 Decisions**: Offer 3 distinct visual-medium directions (Fit / Amplify / Unexpected) for open briefs, then lock:
   - **One-sentence thesis & title** and **medium transformation arc**.
   - **Topic-native corner counter** (`hud.page(state)`) and **interaction budget** (`→` pacing + at most one pivotal drag/click beat).
4. **Vertical-Slice Gate**: Build and verify the first 2–3 beats before authoring remaining acts.

## 2. Architecture & Visual Craft (Medium Freedom)

Consult the flat references once when planning scenes:
- Mediums, 3-direction pitch, `addons/`, photo specs, and causal shaders: [visual-mediums.md](./references/visual-mediums.md)
- EN/CJK typography, font subsetting, and hybrid WebAudio + CC0 SFX: [typography-and-audio.md](./references/typography-and-audio.md)

Core composition rules:
- **Four-Channel Restraint**: Give new spaces a short entrance `delay` before copy lands, retire headlines early with `q:` before climax visuals, and keep upper-left title pockets calm.
- **Frameless Typography**: Render copy directly onto calm negative space; avoid stacking dark translucent rounded UI cards over WebGL or photographic scenes.
- **Discrete Medium Transitions**: Transform grid cells, halftone screens, blueprint scans, or ink washes via deterministic hashes or expanding waves rather than soft crossfades.
- **Unified Audio**: Combine Just-Intonation harmonic beds with subtle bundled CC0 foley clips (`assets/sfx/`, total `< 40 KB`).

## 3. Scaffold & Build (Low Freedom)

1. Copy [resources/starter-engine/](./resources/starter-engine/) (comes with runnable `decks/main/` and CC0 `assets/sfx/`), run `npm install`, then test-build the starter immediately.
2. **Engine API**: Read [engine-api.md](./references/engine-api.md) before writing a scene; it lists the scene contract, `ctx`, `gfx`, text, audio and script options.
3. **Scene Export Contract & Pacing**: Export `{ id, title, enterWith, hud: { page, label, color }, beats: [{ delay, dur, hold, page, note }], create(ctx) }` (`note` populates the `N`-key presenter drawer).
4. **Use Safe Engine Primitives**:
   - **3D & Split Compare**: Always allocate `const hdr = gfx.target3D()` (with depth buffer) and use `gfx.drawSplit(sceneL, sceneR, camera, outTarget, splitX)` for scissor-isolated splits.
   - **Modular Shader Addons**: Compose `createMedium`, `createHalftone`, `createBlueprint`, or `createDitherInk` over LDR `tSrc` (`gfx.post` -> addon -> `ov.render`).
   - **2D Overlays & Hybrid Audio**: Create canvases via `ov.addCanvas(w, h, x, y)`, call `ov.render(target, true)` when clearing a 2D-only pass, and register imported clips with `audio.loadClip(name, src)`.

## 4. Build, Automated QA & Export (Low Freedom)

```bash
npm run build && npm run capture
# Windows PowerShell 5.1: npm run build; if ($LASTEXITCODE -eq 0) { npm run capture }
```

`build` checks inline bundle budgets (`2560 KB` default); `capture` runs blank-frame and dpr-layout checks (`qa-report.json`; they do not judge composition) and generates `preview-frames/contact-sheet.png`. Inspect `contact-sheet.png` first, zoom into any flagged or hero PNGs, verify live `→` pacing in HTTP preview, and run `npm run export` when an MP4 copy is needed.

## 5. Evolution Rule

Keep `SKILL.md` `<= 100` lines; promote fixes via engine/QA code first, cross-project references second, and local `~/.web-deck/preferences.md` last—see [evolution.md](./references/evolution.md).

<examples>
<example>
<label>Visual Medium Selection — Good vs. Weak</label>
Good: Derive ASCII -> 1-bit -> 16-color pixel world -> decoded hero photo, or cyanotype blueprint -> lit 3D scan, rather than repeating the same unstyled primitives across every act.
Weak: Build complex cars, phones, and human characters out of raw boxes under uniform lighting.
</example>
<example>
<label>Copy & Dual-Source Layering — Good vs. Weak</label>
Good: Keep titles concise and frameless in a calm top-left pocket, route moving sprites along open lanes outside photo silhouettes, and inspect `contact-sheet.png` before shipping.
Weak: Stamp multi-sentence text or floating dark UI boxes over noisy dither or high-motion centers.
</example>
</examples>
