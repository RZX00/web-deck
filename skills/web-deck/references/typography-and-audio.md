# EN/CJK Typography, Audio Progression & Rendering Checks

## 1. Semantic Font Stacks & CJK Calibration

| Role (`engine/typography.js`) | Font Preset | Use Case & Typical Sizing |
| :--- | :--- | :--- |
| Monumental headline | `display` / `zhDisplay` | `Unbounded 300` + `Noto Sans SC` / `MiSans` Light (`46–56px` ZH; `leading: 1.30–1.45`; `tracking: +0.01..+0.03`) |
| Rational body / subhead | `text` / `zhText` / `zhMed` | `Geist` VF + `HarmonyOS Sans SC` (`22–28px`; `leading: 1.45–1.55`) |
| Terminal / telemetry / citations | `mono` / `zhMono` | `Geist Mono` + `HarmonyOS Sans SC` (`18–22px`; corner HUD & data cards) |
| Humanistic / handwritten notes | `serif` / `zhSerif` | `Newsreader` + `Noto Serif SC` (`26–54px` for paper artifacts & enduring reflections) |

Built into `engine/typography.js`: automatic `Intl.Segmenter("zh-CN", { granularity: "word" })` for `{ by: "word" }`, `0.22 * size` CJK-Latin spacing, kinsoku line-breaking, and layout diffing in `style()`.

### Subsetting Local CJK Fonts (Optional Single-HTML Diet)
When embedding custom offline Chinese `.woff2` files instead of relying on local system fonts, scan all scene copy strings and subset with Python `fontTools` + `brotli`:
```bash
uv run --with fonttools,brotli python -c "from fontTools.subset import main; main(['<path-to-NotoSansSC-VF.ttf>', '--text-file=used-chars.txt', '--flavor=woff2', '--output-file=assets/fonts/zh-display.woff2'])"
```
Register generated files in `FONT_FILES` (`scripts/build.mjs`) and `FONTS` (`deck.js`).

---

## 2. Procedural Audio Progression (`engine/audio.js`)

All beds and cues lock to **D1 Just Intonation (`F0 = 36.708 Hz * n`)** and route cleanly through `room` (`0.55s`), `hall` (`4.4s`), and a master dynamics compressor. Trigger discrete cues only on integer step/index boundaries inside `updateAudio(state, aud)`, never every animation frame:

- **Physical Paper**: `room` (`0.08`) + light `warm` (`0.14`); subtle `tap` / `chime` accents.
- **Monochrome Terminal**: cut `warm`/`room` beds (`0.0`) for dry focus; pair typed prompt chars with pitch-varied `key` cues and refusal states with `beep` (`880 Hz` square).
- **Multi-Agent Handshake & Pixel World**: trigger harmonic `chip` cues (`1, 9/8, 5/4, 4/3, 3/2, 5/3, 15/8, 2` ratios) on each message ripple, then eighth-note `chip` arpeggios layered gently over `warm` (`0.14`).
- **Tension / Lockout**: `tension` bed, `lock`, `relayOff`, `reject`, `crack`, `sub`.

### Hybrid CC0 Foley Clips (`assets/sfx/` + `audio.loadClip`)
Combine zero-byte harmonic beds with tiny (`< 40 KB` total) bundled CC0 foley clips (`paper.mp3`, `click.mp3`, `thud.mp3`, `shutter.mp3`) for physical weight:
- Load imported MP3/OGG data URLs with `audio.loadClip("paper", sfxPaper, { replacesCue: false })` and trigger via `audio.playClip("paper", { vol: 0.6, rate: 1.0, pan: 0, send: "room" })`.
- When trimming/normalizing new CC0 clips for single-HTML size budgets, keep each clip short (`<= 0.6s`) and mono `22050 Hz` (`32 kbps`):
  ```bash
  ffmpeg -y -i raw.wav -t 0.60 -af "silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5:LRA=11" -ac 1 -ar 22050 -b:a 32k clip.mp3
  ```
- Note: procedural WebAudio fits 0 KB offline interactive HTML; for narrated or social MP4 exports (`npm run export`), mix external voiceover/music tracks directly in `ffmpeg`.

---

## 3. Non-Automatable Rendering Checks

- **HiDPI Scaling (`engine/gfx.js`)**: `gfx.resize()` locks `renderer.setPixelRatio(1)` and passes full physical dimensions to `renderer.setSize(W, H, false)`, avoiding bottom-left `1/dpr` quarter-screen clipping on 150%/200% displays. Verify visually with `deviceScaleFactor: 2` in `capture-frames.mjs`.
- **Portal Transitions (`engine/transitions.js`)**: In `portal-in`, keep both `zA >= 1.0` and `zB >= 1.0` so UV sampling stays inside `[0, 1]` without `CLAMP_TO_EDGE` border streaks.
- **Terrain Grounding**: Anchor hillside buildings cleanly via one height function shared by the terrain and the buildings (write it in the scene; none is bundled) or `-12..-25` foundation extrusions so downhill corners never float.
- **HUD Polarity & Deep-Link Starts**: Dynamically flip `hud.color(state)` when backgrounds shift between light paper, black terminal void, and bright pixel scenes (add a dark rounded scrim behind bottom-right telemetry over busy Bayer dithering). Begin primary beat framing quickly (`beatT = 0`) so `#scene-beat` deep-links never pause on blank screens.
- **HTML CSS Shell Guard**: Retain `[hidden]{display:none!important}` in `scripts/build.mjs` so hidden `.over`/`.notes`/`.help` flex/grid panels never cover `#stage`.
