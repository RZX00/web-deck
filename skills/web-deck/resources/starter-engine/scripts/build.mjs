// scripts/build.mjs — Bundles engine + deck + Three.js + WOFF2 fonts + inline media -> offline HTML
import fs from "node:fs";
import path from "node:path";
import * as esbuild from "esbuild";

const ROOT = path.resolve(import.meta.dirname, "..");
const DECK_SLUG = process.env.DECK_SLUG || "main";
const ENTRY = path.join(ROOT, "decks", DECK_SLUG, "deck.js");
const OUT_HTML = path.join(ROOT, "dist", `${DECK_SLUG}.html`);
const PAGE_TITLE = process.env.DECK_TITLE || "Presentation";
const MAX_HTML_KB = Number(process.env.DECK_MAX_KB || 2560);
const STRICT_BUDGET = process.env.DECK_STRICT_BUDGET === "1";

const FONT_FILES = {
  "unbounded-300.woff2": path.join(ROOT, "node_modules/@fontsource/unbounded/files/unbounded-latin-300-normal.woff2"),
  "unbounded-700.woff2": path.join(ROOT, "node_modules/@fontsource/unbounded/files/unbounded-latin-700-normal.woff2"),
  "geist-latin.woff2": path.join(ROOT, "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"),
  "geist-mono-latin.woff2": path.join(ROOT, "node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2"),
  "newsreader-roman.woff2": path.join(ROOT, "node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2"),
  "newsreader-italic.woff2": path.join(ROOT, "node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2"),
};

const fontsMap = {};
let fontBytes = 0;
for (const [key, fp] of Object.entries(FONT_FILES)) {
  if (!fs.existsSync(fp)) continue;
  const buf = fs.readFileSync(fp);
  fontBytes += buf.length;
  fontsMap[key] = `data:font/woff2;base64,${buf.toString("base64")}`;
}

const built = await esbuild.build({
  entryPoints: [ENTRY],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2022"],
  loader: {
    ".jpg": "dataurl",
    ".png": "dataurl",
    ".webp": "dataurl",
    ".mp3": "dataurl",
    ".ogg": "dataurl",
    ".wav": "dataurl",
  },
  metafile: true,
  write: false,
});

const jsBundle = built.outputFiles[0].text;
let imageBytes = 0;
let audioBytes = 0;
for (const [inpPath, meta] of Object.entries(built.metafile?.inputs || {})) {
  const ext = path.extname(inpPath).toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".webp"].includes(ext)) imageBytes += meta.bytes || 0;
  else if ([".mp3", ".ogg", ".wav"].includes(ext)) audioBytes += meta.bytes || 0;
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${PAGE_TITLE}</title>
<style>
:root{--bg:#0d1016;--panel:rgba(14,16,22,.92);--text:#f2f4f8;--dim:#9ea7b8;--sel:#d85a3a;color-scheme:dark}
html,body{height:100%;margin:0;padding:0;overflow:hidden;background:var(--bg);color:var(--text);font:15px/1.5 "Geist","HarmonyOS Sans SC","Noto Sans SC","PingFang SC","Microsoft YaHei UI",system-ui,sans-serif}
[hidden]{display:none!important}
#stage{position:fixed;inset:0;width:100%;height:100%;display:block;outline:none;touch-action:none;background:#0d1016}
#ui{position:fixed;inset:0;pointer-events:none}
#ui>*{pointer-events:auto}
body.idle{cursor:none}
.vswitch{position:absolute;top:20px;right:24px;display:flex;gap:4px;padding:4px;border-radius:999px;background:rgba(14,17,24,.72);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.12);font-size:12.5px;transition:opacity .3s;z-index:12}
body.idle .vswitch{opacity:0;pointer-events:none}
.vswitch button{all:unset;cursor:pointer;padding:5px 12px;border-radius:999px;color:#9ea7b8;transition:all .18s;letter-spacing:.01em}
.vswitch button:hover{color:#e6ebf3}
.vswitch button[aria-pressed="true"]{background:#f2f5fa;color:#0e1118;font-weight:600}
.notes{position:absolute;left:0;right:0;bottom:0;padding:18px 28px;background:var(--panel);backdrop-filter:blur(10px);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 32px;align-items:start;border-top:1px solid rgba(255,255,255,.08)}
.notes p{margin:0;max-width:74ch;font-size:17px;white-space:pre-line;color:#eef2f8}
.notes .meta{color:var(--dim);font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap;font-size:14px;line-height:1.6}
.over{position:absolute;inset:0;background:rgba(10,12,17,.96);overflow:auto;padding:48px;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:24px;align-content:start}
.over button{all:unset;cursor:pointer;display:grid;gap:10px}
.over .th{aspect-ratio:16/9;background:#161a23;border:1px solid rgba(255,255,255,.12);display:grid;place-items:center;font-family:"Geist Mono",monospace;color:#8fa3be;font-size:16px;outline:2px solid transparent;outline-offset:3px}
.over button:hover .th,.over button[aria-current="true"] .th{outline-color:var(--sel);color:#fff}
.over span{color:var(--dim);font-size:14px}
.help{position:absolute;right:24px;bottom:24px;background:var(--panel);padding:18px 22px;display:grid;grid-template-columns:auto auto;gap:6px 22px;border:1px solid rgba(255,255,255,.08);font-size:14px}
.help b{font-weight:500;color:#fff}.help span{color:var(--dim)}
.toast{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);background:var(--panel);padding:8px 18px;font-size:14px;transition:opacity .35s;border:1px solid rgba(255,255,255,.1)}
.load{position:absolute;inset:0;background:#0d1016;color:#cfd6e4;display:grid;place-content:center;gap:14px;font:14px "Geist Mono","HarmonyOS Sans SC","Microsoft YaHei UI",monospace}
.load p{margin:0;text-align:center;letter-spacing:.04em}
.load div{width:min(280px,64vw);height:3px;background:rgba(255,255,255,.12);border-radius:999px;overflow:hidden}
.load i{display:block;height:100%;width:0;background:#f2f4f8;transition:width .18s}
</style>
</head>
<body>
<canvas id="stage" tabindex="0" aria-label="${PAGE_TITLE}"></canvas>
<div id="ui"></div>
<script>window.__FONTS=${JSON.stringify(fontsMap)};</script>
<script>${jsBundle}</script>
</body>
</html>`;

fs.mkdirSync(path.dirname(OUT_HTML), { recursive: true });
fs.writeFileSync(OUT_HTML, html, "utf8");

const totalKb = Buffer.byteLength(html) / 1024;
const jsKb = Buffer.byteLength(jsBundle) / 1024;
const fontsKb = fontBytes / 1024;
const imgKb = imageBytes / 1024;
const audioKb = audioBytes / 1024;
console.log(
  `Built ${OUT_HTML} | total ${totalKb.toFixed(1)} KB (fonts ${fontsKb.toFixed(1)} KB, img-raw ${imgKb.toFixed(1)} KB, audio-raw ${audioKb.toFixed(1)} KB, js+inlined ${jsKb.toFixed(1)} KB)`,
);

if (totalKb > MAX_HTML_KB) {
  console.warn(`[WARN] HTML bundle (${totalKb.toFixed(1)} KB) exceeds ${MAX_HTML_KB} KB budget`);
  if (STRICT_BUDGET) process.exit(1);
}
