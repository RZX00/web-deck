// scripts/capture-frames.mjs — Multi-timestamp + 2x HiDPI capture + automated visual QA & contact-sheet generator
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { findChromeExecutable } from "./lib/chrome.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DECK_SLUG = process.env.DECK_SLUG || "main";
const HTML_PATH = path.join(ROOT, "dist", `${DECK_SLUG}.html`);
const OUT_DIR = path.join(ROOT, "preview-frames");

if (fs.existsSync(OUT_DIR)) {
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (f.endsWith(".png") || f === "qa-report.json") fs.unlinkSync(path.join(OUT_DIR, f));
  }
}
fs.mkdirSync(OUT_DIR, { recursive: true });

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

const errors = [];
const captured = [];

async function runPass(dpr, passName, captureFn) {
  const page = await browser.newPage({
    viewport: { width: Math.round(1920 / dpr), height: Math.round(1080 / dpr) },
    deviceScaleFactor: dpr,
  });
  page.on("pageerror", (err) => {
    console.error(`[${passName}] PAGEERROR: ${err.stack || err.message}`);
    errors.push(`[${passName}] PAGEERROR: ${err.message}`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      console.error(`[${passName}] CONSOLE_ERROR: ${msg.text()}`);
      errors.push(`[${passName}] CONSOLE_ERROR: ${msg.text()}`);
    }
  });
  const url = `${pathToFileURL(HTML_PATH).href}?headless=1`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForFunction(() => window.__DECK && window.__DECK.ready === true, { timeout: 45000 });
  await captureFn(page);
  await page.close();
}

async function snap(page, name, sceneId, beat1, localT, { allowBlank = false, isHiDPI = false } = {}) {
  await page.evaluate(
    ([id, bi, lt]) => window.__DECK.seek(id, bi, lt, {}),
    [sceneId, beat1, localT],
  );
  await page.waitForTimeout(45);
  const filePath = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: filePath });
  const size = fs.statSync(filePath).size;
  console.log(`  [PNG] ${name}.png (${(size / 1024).toFixed(1)} KB)`);
  captured.push({ name, filePath, sceneId, beat: beat1, allowBlank, isHiDPI });
}

async function snapTrans(page, name, fromId, toId, p) {
  await page.evaluate(([a, b, prog]) => window.__DECK.trans(a, b, prog), [fromId, toId, p]);
  await page.waitForTimeout(45);
  const filePath = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: filePath });
  const size = fs.statSync(filePath).size;
  console.log(`  [TRN] ${name}.png (${(size / 1024).toFixed(1)} KB)`);
  captured.push({ name, filePath, sceneId: `${fromId}->${toId}`, beat: 0, allowBlank: false, isHiDPI: false });
}

let ref1xName = "";
let lastSceneId = "";
let lastBeatIdx = 1;
let lastBeatEndT = 4.0;

await runPass(1, "1x", async (page) => {
  const manifest = await page.evaluate(() => window.__DECK.getManifest());
  console.log(`Loaded deck: ${manifest.length} scene(s), ${manifest.reduce((s, a) => s + a.beats.length, 0)} beats`);

  for (let sIdx = 0; sIdx < manifest.length; sIdx++) {
    const sc = manifest[sIdx];
    for (const b of sc.beats) {
      for (const frac of [0.30, 0.60, 0.92]) {
        const t = b.delay + b.dur * frac;
        const pct = Math.round(frac * 100);
        const name = `s0${sIdx + 1}-${sc.id}-b${b.index}-p${pct}`;
        await snap(page, name, sc.id, b.index, t, { allowBlank: Boolean(b.allowBlank) });
        ref1xName = name;
        lastSceneId = sc.id;
        lastBeatIdx = b.index;
        lastBeatEndT = t;
      }
    }
    if (sIdx > 0) {
      await snapTrans(page, `tr-0${sIdx}-to-0${sIdx + 1}`, manifest[sIdx - 1].id, sc.id, 0.50);
    }
  }
});

const hiDpiName = lastSceneId ? `hidpi-2x-${lastSceneId}-b${lastBeatIdx}` : "";
await runPass(2, "2x-HiDPI", async (page) => {
  if (lastSceneId) {
    await snap(page, hiDpiName, lastSceneId, lastBeatIdx, lastBeatEndT, { isHiDPI: true });
  }
});

// Pure-Chromium Canvas QA Pass + Contact Sheet (zero extra native deps)
const qaPage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await qaPage.goto("about:blank");

const framePayloads = captured.map((c) => ({
  ...c,
  dataUrl: `data:image/png;base64,${fs.readFileSync(c.filePath).toString("base64")}`,
}));

const qa = await qaPage.evaluate(
  async ({ frames, ref1xName, hiDpiName }) => {
    const W = 160;
    const H = 90;
    const ac = document.createElement("canvas");
    ac.width = W;
    ac.height = H;
    const actx = ac.getContext("2d", { willReadFrequently: true });

    const loadImg = (url) =>
      new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = url;
      });

    const analyzed = [];
    const loadedImgs = [];
    const bufMap = new Map();

    for (const f of frames) {
      const im = await loadImg(f.dataUrl);
      loadedImgs.push({ meta: f, im });
      actx.clearRect(0, 0, W, H);
      actx.drawImage(im, 0, 0, W, H);
      const data = actx.getImageData(0, 0, W, H).data;
      bufMap.set(f.name, new Uint8Array(data));

      let sumL = 0;
      let sumL2 = 0;
      let sumRightL = 0;
      let sumRightL2 = 0;
      let rightN = 0;
      const n = W * H;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          sumL += lum;
          sumL2 += lum * lum;
          if (x >= W / 2) {
            sumRightL += lum;
            sumRightL2 += lum * lum;
            rightN++;
          }
        }
      }

      const meanL = sumL / n;
      const stdL = Math.sqrt(Math.max(0, sumL2 / n - meanL * meanL));
      const rightMean = sumRightL / rightN;
      const rightStd = Math.sqrt(Math.max(0, sumRightL2 / rightN - rightMean * rightMean));
      const blankFail = !f.allowBlank && (stdL < 2.2 || meanL < 3.5 || meanL > 252.5);

      analyzed.push({
        name: f.name,
        isHiDPI: f.isHiDPI,
        allowBlank: f.allowBlank,
        meanL: Number(meanL.toFixed(1)),
        stdL: Number(stdL.toFixed(1)),
        rightStd: Number(rightStd.toFixed(1)),
        blankFail,
      });
    }

    let hidpiMad = null;
    let hidpiFail = false;
    if (ref1xName && hiDpiName && bufMap.has(ref1xName) && bufMap.has(hiDpiName)) {
      const a = bufMap.get(ref1xName);
      const b = bufMap.get(hiDpiName);
      let diff = 0;
      for (let i = 0; i < a.length; i += 4) {
        diff += (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
      }
      hidpiMad = Number((diff / (W * H)).toFixed(2));
      if (hidpiMad > 14.0) hidpiFail = true;
    }

    // Build 4-column Contact Sheet PNG via canvas
    const cols = 4;
    const tileW = 460;
    const tileH = 258;
    const headerH = 34;
    const pad = 16;
    const rows = Math.max(1, Math.ceil(loadedImgs.length / cols));
    const sheetW = pad + cols * (tileW + pad);
    const sheetH = 54 + rows * (tileH + headerH + pad) + pad;

    const sc = document.createElement("canvas");
    sc.width = sheetW;
    sc.height = sheetH;
    const sctx = sc.getContext("2d");
    sctx.fillStyle = "#0b0e14";
    sctx.fillRect(0, 0, sheetW, sheetH);

    sctx.fillStyle = "#e6ebf5";
    sctx.font = '600 18px "Geist Mono", Consolas, monospace';
    const anyBlank = analyzed.some((a) => a.blankFail);
    sctx.fillText(
      `CONTACT SHEET (${analyzed.length} frames) | HiDPI MAD=${hidpiMad ?? "n/a"} | QA=${anyBlank || hidpiFail ? "FAIL" : "PASS"}`,
      pad,
      34,
    );

    loadedImgs.forEach(({ im, meta }, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = pad + col * (tileW + pad);
      const y = 54 + row * (tileH + headerH + pad);
      const stats = analyzed[idx];
      const bad = stats.blankFail || (stats.isHiDPI && hidpiFail);

      sctx.fillStyle = "#151a24";
      sctx.fillRect(x, y, tileW, tileH + headerH);
      sctx.drawImage(im, x, y + headerH, tileW, tileH);

      sctx.strokeStyle = bad ? "#ff4d4f" : "#2b3446";
      sctx.lineWidth = bad ? 3 : 1;
      sctx.strokeRect(x, y, tileW, tileH + headerH);

      sctx.fillStyle = bad ? "#ff6b6b" : "#4cd97b";
      sctx.beginPath();
      sctx.arc(x + 14, y + 17, 5, 0, Math.PI * 2);
      sctx.fill();

      sctx.fillStyle = "#dbe3f0";
      sctx.font = '500 13px "Geist Mono", Consolas, monospace';
      sctx.fillText(meta.name, x + 26, y + 22);

      sctx.fillStyle = "#8a97ad";
      sctx.textAlign = "right";
      sctx.fillText(`μ=${stats.meanL} σ=${stats.stdL}`, x + tileW - 10, y + 22);
      sctx.textAlign = "left";
    });

    return {
      analyzed,
      hidpiMad,
      hidpiFail,
      sheetDataUrl: sc.toDataURL("image/png"),
    };
  },
  { frames: framePayloads, ref1xName, hiDpiName },
);

const sheetPath = path.join(OUT_DIR, "contact-sheet.png");
const sheetB64 = qa.sheetDataUrl.replace(/^data:image\/png;base64,/, "");
fs.writeFileSync(sheetPath, Buffer.from(sheetB64, "base64"));

for (const f of qa.analyzed) {
  if (f.blankFail) {
    errors.push(`[QA_BLANK] ${f.name} failed blank-screen check (meanL=${f.meanL}, stdL=${f.stdL})`);
  }
}
if (qa.hidpiFail) {
  errors.push(`[QA_HIDPI] 2x HiDPI mismatch vs 1x reference (${ref1xName} vs ${hiDpiName}, MAD=${qa.hidpiMad} > 14.0)`);
}

const report = {
  deckSlug: DECK_SLUG,
  totalFrames: qa.analyzed.length,
  hidpiMad: qa.hidpiMad,
  passed: errors.length === 0,
  errors,
  frames: qa.analyzed,
};
fs.writeFileSync(path.join(OUT_DIR, "qa-report.json"), JSON.stringify(report, null, 2), "utf8");

await qaPage.close();
await browser.close();

console.log(`Generated ${sheetPath} | HiDPI MAD=${qa.hidpiMad ?? "n/a"} | Errors=${errors.length}`);
if (errors.length) {
  console.error("ERRORS DETECTED:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("ALL FRAMES, 2x HiDPI & VISUAL QA GATES PASSED!");
