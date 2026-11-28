// scripts/export-video.mjs — Deterministic frame-by-frame PNG pipe -> FFmpeg H.264 MP4 exporter
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawn, execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
import { findChromeExecutable } from "./lib/chrome.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DECK_SLUG = process.env.DECK_SLUG || "main";
const HTML_PATH = path.join(ROOT, "dist", `${DECK_SLUG}.html`);
const FPS = Math.max(1, Number(process.env.EXPORT_FPS || 30));
const WIDTH = Math.max(320, Number(process.env.EXPORT_WIDTH || 1920));
const HEIGHT = Math.max(240, Number(process.env.EXPORT_HEIGHT || 1080));
const CRF = Number(process.env.EXPORT_CRF || 18);
const OUT_MP4 = path.resolve(ROOT, process.env.EXPORT_OUT || path.join("dist", `${DECK_SLUG}.mp4`));
const AUDIO_IN = process.env.EXPORT_AUDIO ? path.resolve(ROOT, process.env.EXPORT_AUDIO) : "";
const HOLD_FALLBACK = Number(process.env.EXPORT_HOLD_FALLBACK || 1.2);
const TRANS_DUR = Number(process.env.EXPORT_TRANS_DUR || 0.85);

if (!fs.existsSync(HTML_PATH)) {
  throw new Error(`Built deck missing: ${HTML_PATH}. Run npm run build first.`);
}
fs.mkdirSync(path.dirname(OUT_MP4), { recursive: true });

const executablePath = findChromeExecutable();
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
  ],
});

const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
const url = `${pathToFileURL(HTML_PATH).href}?headless=1`;
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
await page.waitForFunction(() => window.__DECK && window.__DECK.ready === true, { timeout: 45000 });

const manifest = await page.evaluate(() => window.__DECK.getManifest());

const ffArgs = [
  "-y",
  "-hide_banner",
  "-loglevel",
  "error",
  "-f",
  "image2pipe",
  "-vcodec",
  "png",
  "-framerate",
  String(FPS),
  "-i",
  "-",
];
if (AUDIO_IN) {
  if (!fs.existsSync(AUDIO_IN)) throw new Error(`EXPORT_AUDIO missing: ${AUDIO_IN}`);
  ffArgs.push("-i", AUDIO_IN);
}
ffArgs.push(
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-crf",
  String(CRF),
  "-preset",
  "medium",
  "-movflags",
  "+faststart",
);
if (AUDIO_IN) {
  ffArgs.push("-c:a", "aac", "-b:a", "192k", "-shortest");
}
ffArgs.push(OUT_MP4);

const ff = spawn("ffmpeg", ffArgs, { stdio: ["pipe", "inherit", "inherit"] });

async function writePngFrame(buf) {
  if (!ff.stdin.write(buf)) {
    await new Promise((res) => ff.stdin.once("drain", res));
  }
}

let totalFrames = 0;
for (let sIdx = 0; sIdx < manifest.length; sIdx++) {
  const sc = manifest[sIdx];
  if (sIdx > 0) {
    const prev = manifest[sIdx - 1];
    const tFrames = Math.max(1, Math.round(TRANS_DUR * FPS));
    for (let f = 0; f < tFrames; f++) {
      const p = (f + 0.5) / tFrames;
      await page.evaluate(([a, b, prog]) => window.__DECK.trans(a, b, prog), [prev.id, sc.id, p]);
      await writePngFrame(await page.screenshot({ type: "png" }));
      totalFrames++;
    }
  }
  for (const b of sc.beats) {
    const dur = (b.delay || 0) + (b.dur || 1) + (b.hold > 0 ? b.hold : HOLD_FALLBACK);
    const nFrames = Math.max(1, Math.round(dur * FPS));
    for (let f = 0; f < nFrames; f++) {
      const t = f / FPS;
      await page.evaluate(([id, bi, lt]) => window.__DECK.seek(id, bi, lt, {}), [sc.id, b.index, t]);
      await writePngFrame(await page.screenshot({ type: "png" }));
      totalFrames++;
    }
  }
}

ff.stdin.end();
const exitCode = await new Promise((res) => ff.on("close", res));
await browser.close();
if (exitCode !== 0) {
  throw new Error(`ffmpeg exited with code ${exitCode}`);
}

const probe = execFileSync(
  "ffprobe",
  [
    "-v",
    "error",
    "-show_entries",
    "stream=codec_name,width,height,pix_fmt,avg_frame_rate:format=duration,size",
    "-of",
    "json",
    OUT_MP4,
  ],
  { encoding: "utf8" },
);
const info = JSON.parse(probe);
const st = info.streams?.[0] || {};
const fmt = info.format || {};
console.log(
  `Exported ${OUT_MP4} | ${totalFrames} frames @ ${FPS}fps | ${st.codec_name} ${st.width}x${st.height} ${st.pix_fmt} | ${Number(fmt.duration || 0).toFixed(2)}s (${(Number(fmt.size || 0) / 1024).toFixed(1)} KB)`,
);
