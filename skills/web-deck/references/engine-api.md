# Starter Engine API (what a scene can call)

Everything below is read from `resources/starter-engine/`. If this file and the code disagree, the code wins; fix this file.

## 1. Deck entry (`decks/<slug>/deck.js`)

`bootDeck({ canvas, uiRoot, title, fonts, scenes, headless, variants })` returns the deck and is exposed as `window.__DECK` outside headless mode.

| Where | Name | Meaning |
| :--- | :--- | :--- |
| URL | `?headless=1` | No UI chrome; used by `capture` and `export` |
| URL | `?variant=b` | Start on variant B when `variants: true` |
| URL | `#<sceneId>-<beat>` | Deep link, beat is 1-based |
| Keys | `→` `Space` `PageDown` `Enter` / `←` `Backspace` `PageUp` | Next / previous beat |
| Keys | `N` `O` `H` or `?` `M` `V` `Esc` | Notes, overview, help, mute, variant, close panels |
| Pointer | click or tap on the canvas | Next beat; the left 18% of the width goes back |
| Debug | `__DECK.seek(sceneId, beat1Based, localBeatTime, extra)` | Jump to a moment; `extra` is passed to the scene's `setDebugState` |
| Debug | `__DECK.trans(fromId, toId, p, name)` | Render a transition at progress `p` |

## 2. Scene contract

```js
export default {
  id, title,
  enterWith,            // "fade" | "portal-in" | "portal-out" | "line" | "tear"
  hud: { page: (st) => string, label: string, color: (st) => hex },
  beats: [{ delay, dur, hold, note, page?, allowBlank? }],
  create(ctx) { return { render(st, outTarget), /* optional hooks below */ }; },
};
```

Optional hooks on the object returned by `create`: `onBeatEnter(beatIdx, audio)`, `updateAudio(st, audio)`, `onPointerDown(e, view, canvas)` (return `true` to capture the pointer so the click does not advance), `onPointerMove(e, view, canvas)`, `onPointerUp(e, view, canvas)`, `setDebugState(extra)`.

`st` passed to `render`: `sceneIndex`, `sceneId`, `beat` (0-based), `beatCount`, `beatT` (seconds in this beat), `t` (seconds in this scene), `p[i]` (0..1 progress of beat `i`: 1 for past beats, 0 for future ones), `at(i)` (seconds elapsed in beat `i`), `exit`, `variant`.

## 3. `ctx` passed to `create`

| Name | Use |
| :--- | :--- |
| `gfx` | Renderer wrapper, section 4 |
| `THREE` | The bundled `three` module |
| `overlay()` | New 2D overlay in a 1920×1080 design space, origin top-left; section 5 |
| `text(content, opts)` | Text block for an overlay; section 5 |
| `rect(hex)` | Solid rectangle: `.set(x, y, w, h, rot, radius)`, `.color(hex)`, `.alpha(a)`; add it to an overlay |
| `SelectBox` | Selection-frame class: `.set`, `.around(textBlock, pad)`, `.appear(t)`, `.color`, `.dash`, `.glow`, `.fill`, `.knob` |
| `audio` | Section 6 |
| `ease` | `linear`, `inQuad`, `outQuad`, `inOutQuad`, `inCubic`, `outCubic`, `inOutCubic`, `outQuart`, `outQuint`, `inOutQuint`, `outExpo`, `inOutExpo`, `inOutSine`, `outBack`; every one clamps its input |
| `clamp(v, lo, hi)`, `seg(t, a, b, curve)` | Clamp; remap `t` from `[a, b]` to 0..1 through a curve |

## 4. `gfx`

| Call | Notes |
| :--- | :--- |
| `gfx.W`, `gfx.H`, `gfx.aspect`, `gfx.r` | Physical size, aspect, the `WebGLRenderer` |
| `gfx.target({ scale, w, h, depth, type, filter, wrap, mips })` | Render target; default half-float, linear, clamped. Fixed `w`/`h` do not follow resize |
| `gfx.target3D(opts)` | Same with a depth buffer; use it for anything drawn with a 3D camera |
| `gfx.draw(scene, camera, target, { clear, color, alpha })` | Render a `THREE.Scene` |
| `gfx.drawSplit(sceneL, sceneR, camera, target, splitX, opts)` | Two scenes, one camera, scissor split at `splitX` (0..1) |
| `gfx.pass(fragBody, uniforms, opts)` | Fullscreen GLSL 300 es pass. `vUv`, `o`, `uRes`, `uTime` are predeclared. Returns `{ u, material, render(target, clear) }`; set values through `pass.u.<name>.value`. Depth test and depth write are off by default |
| `gfx.post(src, out, opts)` | Final grade. `opts`: `exposure`, `bloom`, `threshold`, `radius`, `tone` (`"agx"`, `"aces"`, `"none"`), `contrast`, `saturation`, `vignette`, `grain`, `ca`, `halation`, `lift`, `gain`, `fade`, `fadeColor`, `time` |
| `gfx.copy(src, out)` | Blit |

Scenes render linear HDR into their own target and finish with `gfx.post(hdr, outTarget, …)`, then `ov.render(outTarget)`.

Addons (`addons/*.js`) each return `{ pass }`. Wiring: `gfx.post(hdr, ldr, …)` → `addon.pass.u.tSrc.value = ldr.texture` → set the addon's uniforms → `addon.pass.render(outTarget)` → `ov.render(outTarget)`. Uniform names are listed in the comment at the top of each addon file.

## 5. Overlay and text

`ov.add(...items)`, `ov.addCanvas(w, h, x, y, { renderOrder, opacity })` (returns `{ canvas, ctx, tex, mat, mesh, upload() }`; call `upload()` after drawing), `ov.render(outTarget, clear)`.

`text(content, opts)`: `content` is a string or runs `[{ t, size?, font?, color? }]`; `\n` breaks lines. `opts`: `x`, `y`, `size`, `font`, `color`, `align`, `valign`, `leading`, `tracking`, `maxWidth`, `pangu`. Font keys: `display`, `displayBold`, `text`, `textMed`, `textBold`, `mono`, `monoMed`, `serif`, `serifIt`, and the CJK stacks `zhDisplay`, `zhText`, `zhMed`, `zhBold`, `zhSerif`, `zhMono`.

| Method | Use |
| :--- | :--- |
| `.show(p, { style, by, stagger, dist, blur, q })` | Entrance driven by `p` 0..1. `style`: `"rise"`, `"blur"`, `"fade"`, `"type"`. `by`: `"word"`, `"line"`, `"glyph"`. `q` 0..1 retires the block early |
| `.hide(p, { dist, blur })` | Exit driven by `p` |
| `.set(content)`, `.style(patch)`, `.alpha = a` | Change copy, options, opacity |
| `.animate((glyph, out, block) => …)` | Per-glyph control: write `out.dx`, `dy`, `s`, `rot`, `a`, `blur`, `color` |
| `.in3D(gain)` | Use the block inside a linear HDR 3D scene |

CJK glyphs come from the viewer's system fonts unless a subset is embedded (see `typography-and-audio.md`), so CJK text renders differently across machines.

## 6. Audio

`audio.setBeds({ room, sub, warm, glass, tension }, tau)` sets bed levels; unknown keys are ignored. `audio.cue(name, vol, pitchScale)` with names `key`, `beep`, `chip`, `click`, `snap`, `tap`, `baton`, `lock`, `relayOff`, `assemble`, `reject`, `delete`, `crack`, `sub`, `gate`, `chime`, `ping`, `tear`, `whoosh`. `audio.loadClip(name, dataUrl, { replacesCue })`, `audio.playClip(name, { vol, rate, pan, send })` (returns `false` when the clip is missing). Audio stays silent until the first user gesture.

## 7. `engine/world3d.js`

`createRoundedBoxGeometry`, `createGearGeometry`, `createStudioEnvironment`, `createWoodTexture`, `createBuildingFacadeTexture`, `createPaperCardTexture`, `createPhysicalSkyDome` (sun, gradient, cloud layer). Nothing else is bundled: water, terrain, cities, crowds, globes and characters must be written per scene.

## 8. Scripts and environment variables

| Script | Variables |
| :--- | :--- |
| `build` | `DECK_SLUG` (default `main`), `DECK_TITLE` (default `Presentation`; set it), `DECK_MAX_KB` (2560), `DECK_STRICT_BUDGET=1` |
| `capture` | `DECK_SLUG`, `CHROME_BIN` |
| `export` | `EXPORT_FPS`, `EXPORT_WIDTH`, `EXPORT_HEIGHT`, `EXPORT_CRF`, `EXPORT_OUT`, `EXPORT_AUDIO`, `EXPORT_HOLD_FALLBACK`, `EXPORT_TRANS_DUR` |

`capture` and `export` launch Chrome with software rendering (SwiftShader). Heavy fragment shaders render slowly there; a 16.5 s deck took 3 min 49 s to export on the test machine.
