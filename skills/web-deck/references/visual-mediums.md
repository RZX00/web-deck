# Visual Mediums, Hero Photography & Shader Invariants

## 1. Visual Strategy Selection

| Story Demand | Recommended Visual Medium | Native Strengths |
| :--- | :--- | :--- |
| Human stories, software-to-world shift, representation growth | **Medium Ladder** (`addons/medium.js` + `addons/photo.js`) | Tactile paper → monochrome ASCII → 1-bit → 4-color → 16-color dithered pixels + sprites → voxels → decoded photo |
| Pure math, scale explosion, water, cosmos, typography | **Pure Procedural Geometry & Light** (written per scene) | `engine/world3d.js` bundles only rounded boxes, gears, wood / facade / paper-card textures, a studio environment and a sky dome with a cloud layer. Paper folds, dominoes, water and caustics, instanced point crowds and globes are **not** bundled; budget scene code for them |
| Parodying software UI, receipts, clean binary comparison | **2D Orthographic SDF / Split Compare** (`tone: "none"`) | Crisp `#ffffff` backgrounds (`threshold > 0.9985` immune to dithering), analytical SDF frames, `gfx.drawSplit(...)` (`gl.scissor` dual-world split) |

Keep complex vehicles, consumer hardware, architecture, and humans out of close-up primitive modeling; represent them through photography, medium quantization, or distant illuminated silhouettes. Avoid mixing plastic unlit 3D geometry next to photorealistic imagery in the same frame, and avoid wrapping scene copy in semi-transparent rounded UI boxes.

### Exploratory 3-Direction Pitch (Before Vertical Slice)
For open-ended briefs, sketch **3 visually distinct directions** differing in medium and material (not just hue) alongside 1 palette each before writing scene code:
- **A · Fit**: Direct, clearest medium match for the topic (low execution risk).
- **B · Amplify**: Pushes one signature visual mechanism (e.g., full-screen print-to-photo wash or dual-world scissor split).
- **C · Unexpected**: Unconventional material metaphor that turns the thesis physical (e.g., cyanotype blueprint sweep or tactile 1-bit dithering).

### Modular Shader Addons (`addons/`)
All addons wrap `gfx.pass()` in WebGL2 GLSL 300 es and accept an HDR/LDR `tSrc` texture:
| Addon | Export & Signature | Best Use |
| :--- | :--- | :--- |
| [medium.js](../resources/starter-engine/addons/medium.js) | `createMedium(gfx, THREE, { palette })` | Tactile Paper -> ASCII -> 1-bit -> 16-color Bayer pixels + `uRipple[12]` shockwaves |
| [halftone.js](../resources/starter-engine/addons/halftone.js) | `createHalftone(gfx, THREE, { paperColor, inkA, inkB })` | Risograph duotone / rotated CMYK halftone (`uCellPx`, `uMisreg`, `uColorMix`, `uReveal`) |
| [blueprint.js](../resources/starter-engine/addons/blueprint.js) | `createBlueprint(gfx, THREE, { bgColor, lineColor, accentColor })` | Sobel cyanotype edge blueprint + drafting grid + `uScan` left-to-right reveal beam |
| [dither-ink.js](../resources/starter-engine/addons/dither-ink.js) | `createDitherInk(gfx, THREE, { inkColor, paperColor })` | 1-bit stipple (`uMode=0`) or woodcut hatch (`uMode=1`) + organic `uWash` watercolor reveal |

---

## 2. Single Ground-Truth Photo Spec (For Medium Ladders)

Generate **one** cohesive `16:9` photograph containing every landmark in the narrative, then derive ASCII, 1-bit, 4-color, 16-color, voxel, and full-res rungs from that single source:

- **Composition**: Dark foreground subject silhouettes against sunlit ground/sky (survives 1-bit and ASCII thresholding); horizon around `40%–50%` from top; calm upper-left sky corner for headlines; **zero text, logos, or watermarks**.
- **Compression & Pre-Decode**:
  ```bash
  uv run --with pillow python -c "from PIL import Image, ImageOps; im = Image.open('raw.jpg').convert('RGB'); ImageOps.fit(im, (1600, 900), method=Image.Resampling.LANCZOS).save('assets/hero.jpg', 'JPEG', quality=82, optimize=True)"
  ```
  Target `< 300 KB`. Import the bundled JPEG data URL in `deck.js`, run `await img.decode()` inside an async IIFE before calling `bootDeck()`, and pass to `setPhoto(img)`. (Textures sampled in fullscreen `gfx.pass()` keep default `flipY: true`.)

---

## 3. Shader & Sprite Invariants (`addons/medium.js`)

- **Grid-Locked Sampling**: Snap ASCII UVs to `(cellId + 0.5) / asciiDims` and pixel UVs to `(pixId + 0.5) / uPixRes`. Keep sprite textures at `THREE.NearestFilter` with `generateMipmaps = false`.
- **Discrete Cell/Pixel Flips**: Gate state transitions with `step(hash12(id), progress)` so cells flip individually rather than fading uniformly. Finish sweep progress at `p <= 0.88` so end-of-beat frames (`0.92`) hold zero unflipped stragglers.
- **Aspect-Corrected Ripples & Ring Decay**: Evaluate `uRipple[12]` distances at quantized pixel centers (`pixScreenUv`) so square pixels flip whole; decay the bright shockwave ring (`1.0 - smoothstep(0.32, 0.72, rp.z)`) once it passes so settled art stays clean.
- **Curated 16-Color Matching & Calm Headline Zone**: Quantize with luminance-weighted distance (`0.30*dr² + 0.59*dg² + 0.11*db²`) + `4×4` Bayer dithering, attenuating dither amplitude (`skyCalm`) in the upper-left corner when crisp copy sits over bright pixel sky.
- **Non-Overlapping Sprites**: Update the `192×108` sprite canvas at ~`24 Hz` (`Math.floor(t * 24)`) and place moving shuttles, beacons, and Manhattan `2×2` data packets along clear paths outside photo silhouettes.
- **Inverse World Scaling (`1/I`)**: For multi-order-of-magnitude 3D zoom/orbit sequences, keep the hero focal point near the origin and scale surrounding geometry inversely (`1/I`) to prevent floating-point jitter and depth precision collapse.
- **CanvasTexture State-Key Throttling**: Gate dynamic `CanvasTexture` redraws behind a discrete state key (e.g., quantized `Math.floor(t * 24)` or content signature) so settled frames skip redundant GPU texture uploads.

---

## 4. Causal Transitions & Tone Calibration

| Intent | Mechanism / Shader | Tone / Post-FX Preset |
| :--- | :--- | :--- |
| Dive into text/detail or zoom out | `portal-in` / `portal-out` (`zA >= 1.0`, `zB >= 1.0`) | `agx` (daylight) / `aces` (night glow) |
| Paper/UI to terminal stream | `uAscii` grid flip → `uCellKill` blackout → `uReveal` top-down | `none`, `bloom: 0` |
| Messages triggering higher fidelity | Expanding `uRipple` shockwaves across quantized grid | `none`, `uDither: 0.075–0.085` |
| Binary split along one rule | Shared camera + `gl.scissor` left/right worlds + draggable line | `aces`, `bloom: 0.34` |
| Stark editorial / clean white return | Clamped-SDF surfaces, orthographic card, zero bloom | `tone: "none"`, `grain: 0`, `vignette: 0` |
