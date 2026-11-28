// engine/typography.js — S3+ Bilingual (EN + CJK) WebGL2 Instanced Glyph Engine
// Features: semantic font roles, Intl.Segmenter("zh-CN"), 0.22*size Pangu spacing,
// CJK kinsoku line-break, 28-tap Vogel Disk optical blur, premultiplied sRGB/Linear dual-domain.

import * as THREE from "three";
import { clamp, ease, hexToRgb } from "./math.js";

export const FONT_STYLES = {
  display: { family: "Unbounded", weight: 300 },
  displayBold: { family: "Unbounded", weight: 700 },
  text: { family: "Geist", weight: 400 },
  textMed: { family: "Geist", weight: 500 },
  textBold: { family: "Geist", weight: 650 },
  mono: { family: "Geist Mono", weight: 400 },
  monoMed: { family: "Geist Mono", weight: 500 },
  serif: { family: "Newsreader", weight: 400 },
  serifIt: { family: "Newsreader", weight: 400, style: "italic" },
  arial: { family: 'Arial, Helvetica, "Microsoft YaHei", sans-serif', weight: 400, raw: true },
  arialBold: { family: 'Arial, Helvetica, "Microsoft YaHei", sans-serif', weight: 700, raw: true },
  // Built-in CJK semantic presets (Latin uses embedded Geists/Unbounded/Newsreader, CJK uses crisp local sans/serif)
  zhDisplay: { family: '"Unbounded", "Noto Sans SC", "MiSans", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei UI", sans-serif', weight: 300, raw: true },
  zhText: { family: '"Geist", "HarmonyOS Sans SC", "MiSans", "Noto Sans SC", "PingFang SC", "Microsoft YaHei UI", sans-serif', weight: 400, raw: true },
  zhMed: { family: '"Geist", "HarmonyOS Sans SC", "MiSans", "Noto Sans SC", "PingFang SC", "Microsoft YaHei UI", sans-serif', weight: 500, raw: true },
  zhBold: { family: '"Geist", "HarmonyOS Sans SC", "MiSans", "Noto Sans SC", "PingFang SC", "Microsoft YaHei UI", sans-serif', weight: 700, raw: true },
  zhSerif: { family: '"Newsreader", "Noto Serif SC", "Source Han Serif SC", "Songti SC", serif', weight: 400, raw: true },
  zhMono: { family: '"Geist Mono", "HarmonyOS Sans SC", "Noto Sans SC", "Microsoft YaHei UI", monospace', weight: 500, raw: true },
};

export function cssFont(styleKey, size) {
  const s = typeof styleKey === "string" ? FONT_STYLES[styleKey] || FONT_STYLES.text : styleKey;
  const fam = s.raw ? s.family : `"${s.family}", "HarmonyOS Sans SC", "PingFang SC", Arial, sans-serif`;
  return `${s.style || "normal"} ${s.weight} ${size}px ${fam}`;
}

export async function loadFonts(fontManifest = []) {
  const embedded = window.__FONTS || {};
  await Promise.all(
    fontManifest.map(async ([family, filename, desc = {}]) => {
      const src = embedded[filename];
      if (!src) return;
      try {
        const ff = new FontFace(family, `url(${src})`, desc);
        await ff.load();
        document.fonts.add(ff);
      } catch (err) {
        console.warn("[fonts] load failed:", filename, err?.message || err);
      }
    }),
  );
  if (document.fonts?.ready) await document.fonts.ready;
}

const isCJK = (ch) => /[\u3400-\u9FFF\uF900-\uFAFF]/.test(ch);
const isLatinNum = (ch) => /[A-Za-z0-9]/.test(ch);
const NO_START = new Set([..."，。、：；！？》」』”’）】,.!?;:)"]);
const NO_END = new Set([..."《「『“‘（【("]);

const zhSegmenter =
  typeof Intl !== "undefined" && Intl.Segmenter
    ? new Intl.Segmenter("zh-CN", { granularity: "word" })
    : null;

const GLYPH_VS = `
precision highp float;
in vec2 position;
in vec4 iRect, iUv, iT, iF, iC, iX;
uniform mat4 projectionMatrix, modelViewMatrix;
uniform float uFlip;
out vec2 vUv;
out vec4 vC, vF, vClip;
out vec2 vP;
flat out vec4 vCell;

void main() {
  vec2 c = iRect.xy + iRect.zw * 0.5;
  vec2 q = position * iRect.zw * iX.xy * iT.z;
  q.x += -q.y * iF.w;
  float s = sin(iT.w), k = cos(iT.w);
  q = vec2(q.x * k - q.y * s, q.x * s + q.y * k);
  vec2 p = c + q + iT.xy;
  vP = p;
  vUv = iUv.xy + (position + 0.5) * iUv.zw;
  vCell = vec4(iUv.xy, iUv.xy + iUv.zw);
  vC = iC;
  vF = iF;
  vClip = vec4(iX.zw, 0.0, 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, uFlip > 0.5 ? -p.y : p.y, 0.0, 1.0);
}
`;

const GLYPH_FS = `
precision highp float;
in vec2 vUv;
in vec4 vC, vF, vClip;
in vec2 vP;
flat in vec4 vCell;
out vec4 o;
uniform sampler2D tA;
uniform vec2 uPx;
uniform float uAlpha, uLinear, uGain, uPpu;

float sampleGlyph(vec2 u) {
  return any(lessThan(u, vCell.xy)) || any(greaterThan(u, vCell.zw)) ? 0.0 : texture(tA, u).a;
}

void main() {
  if (vF.z > 0.5 && (vP.y < vClip.x || vP.y > vClip.y)) discard;
  float a;
  float b = vF.y * uPpu;
  if (b < 0.4) {
    a = sampleGlyph(vUv);
  } else {
    a = 0.0;
    float w = 0.0;
    for (int i = 0; i < 28; i++) {
      float f = (float(i) + 0.5) / 28.0;
      float r = sqrt(f) * b;
      float th = float(i) * 2.3999632;
      float g = exp(-2.2 * f);
      a += g * sampleGlyph(vUv + vec2(cos(th), sin(th)) * r * uPx);
      w += g;
    }
    a /= w;
  }
  a *= vF.x * uAlpha;
  if (a < 0.001) discard;
  vec3 c = vC.rgb;
  if (uLinear > 0.5) {
    c = mix(c / 12.92, pow(max((c + 0.055) / 1.055, 0.0), vec3(2.4)), step(0.04045, c));
  }
  c *= uGain;
  o = vec4(c * a, a * vC.a);
}
`;

function makeQuadGeometry() {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]), 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return geo;
}

const measureCtx = document.createElement("canvas").getContext("2d");

export function createTextSystem(gfx, view) {
  const blocks = new Set();

  class TextBlock {
    constructor(content, opts = {}) {
      this.o = {
        x: 0,
        y: 0,
        size: 48,
        font: "display",
        color: "#ffffff",
        align: "left",
        valign: "top",
        leading: 1.16,
        tracking: 0,
        maxWidth: 0,
        raster: 1,
        pangu: 0.22,
        ...opts,
      };
      this._alpha = 1;
      this.x = this.o.x;
      this.y = this.o.y;
      this.scale = 1;
      this.rotation = 0;
      this._ppu = 0;
      this._dirty = true;
      this._animFn = null;

      this.mat = new THREE.RawShaderMaterial({
        vertexShader: GLYPH_VS,
        fragmentShader: GLYPH_FS,
        glslVersion: THREE.GLSL3,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          tA: { value: null },
          uPx: { value: new THREE.Vector2(1, 1) },
          uAlpha: { value: 1 },
          uLinear: { value: 0 },
          uGain: { value: 1 },
          uFlip: { value: 0 },
          uPpu: { value: 1 },
        },
      });

      this.canvas = document.createElement("canvas");
      this.tex = new THREE.CanvasTexture(this.canvas);
      this.tex.colorSpace = THREE.NoColorSpace;
      this.tex.generateMipmaps = false;
      this.tex.minFilter = THREE.LinearFilter;
      this.tex.magFilter = THREE.LinearFilter;
      this.tex.premultiplyAlpha = false;
      this.tex.flipY = false;
      this.mat.uniforms.tA.value = this.tex;

      const geo = makeQuadGeometry();

      this.mesh = new THREE.Mesh(geo, this.mat);
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 10;
      this.mesh.userData._sync = () => this._sync();

      blocks.add(this);
      this.set(content);
    }

    get alpha() {
      return this._alpha;
    }

    set alpha(v) {
      this._alpha = clamp(v);
      this.mat.uniforms.uAlpha.value = this._alpha;
      this.mesh.visible = this._alpha > 0.002 && (this.glyphs?.length || 0) > 0;
    }

    in3D(gain = 1) {
      this.mat.uniforms.uLinear.value = 1;
      this.mat.uniforms.uFlip.value = 1;
      this.mat.uniforms.uGain.value = gain;
      return this;
    }

    set(content) {
      if (content === this._raw && typeof content === "string") return this;
      this._raw = content;
      this._layout();
      this._ppu = 0;
      this._raster();
      if (this._animFn) this.animate(this._animFn);
      return this;
    }

    style(patch) {
      let needsLayout = false;
      const layoutKeys = ["size", "font", "align", "valign", "tracking", "leading", "maxWidth", "color", "pangu"];
      for (const k of layoutKeys) {
        if (k in patch && patch[k] !== this.o[k]) {
          needsLayout = true;
          break;
        }
      }
      Object.assign(this.o, patch);
      if ("x" in patch) this.x = patch.x;
      if ("y" in patch) this.y = patch.y;
      if (needsLayout) {
        const cur = this._raw;
        this._raw = null;
        this.set(cur);
      }
      return this;
    }

    _measureLine(chars) {
      const s = this.o;
      let cursor = 0;
      let i = 0;
      while (i < chars.length) {
        let j = i;
        while (j < chars.length && chars[j].font === chars[i].font && chars[j].size === chars[i].size) j++;
        measureCtx.font = cssFont(chars[i].font, chars[i].size);
        let runStr = "";
        let panguAcc = 0;
        for (let k = i; k < j; k++) {
          const ch = chars[k].ch;
          if (k > 0) {
            const prev = chars[k - 1].ch;
            if ((isCJK(prev) && isLatinNum(ch)) || (isLatinNum(prev) && isCJK(ch))) {
              panguAcc += s.pangu * chars[k].size;
            }
          }
          runStr += ch;
          const runW = measureCtx.measureText(runStr).width;
          const chW = measureCtx.measureText(ch).width;
          chars[k].x = cursor + runW - chW + panguAcc + (k - i) * s.tracking * chars[k].size;
          chars[k].w = chW;
        }
        cursor += measureCtx.measureText(runStr).width + panguAcc + (j - i) * s.tracking * chars[i].size;
        i = j;
      }
      return chars.length ? cursor - s.tracking * chars[chars.length - 1].size : 0;
    }

    _layout() {
      const s = this.o;
      const runs = typeof this._raw === "string" ? [{ t: this._raw }] : this._raw || [];
      const allChars = [];
      let ci = 0;
      for (const r of runs) {
        for (const ch of r.t || "") {
          allChars.push({
            ch,
            size: r.size || s.size,
            font: r.font || s.font,
            color: r.color || s.color,
            i: ci++,
          });
        }
      }

      let rawLines = [[]];
      for (const c of allChars) {
        if (c.ch === "\n") rawLines.push([]);
        else rawLines[rawLines.length - 1].push(c);
      }

      // Word-wrapping with CJK kinsoku support
      if (s.maxWidth > 0) {
        const wrapped = [];
        for (const line of rawLines) {
          let cur = [];
          let token = [];
          const flush = () => {
            if (!token.length) return;
            const cand = cur.concat(token);
            if (cur.length && this._measureLine(cand) > s.maxWidth) {
              while (cur.length && cur[cur.length - 1].ch === " ") cur.pop();
              // Kinsoku: don't leave forbidden opening punct at line end
              if (cur.length > 1 && NO_END.has(cur[cur.length - 1].ch)) {
                token.unshift(cur.pop());
              }
              wrapped.push(cur);
              while (token.length && token[0].ch === " ") token.shift();
              cur = token;
            } else {
              cur = cand;
            }
            token = [];
          };
          for (let idx = 0; idx < line.length; idx++) {
            const c = line[idx];
            if (c.ch === " ") {
              flush();
              token = [c];
              flush();
            } else if (isCJK(c.ch)) {
              flush();
              token = [c];
              // Attach following kinsoku no-start punctuation to this CJK char
              while (idx + 1 < line.length && NO_START.has(line[idx + 1].ch)) {
                token.push(line[++idx]);
              }
              flush();
            } else {
              token.push(c);
            }
          }
          flush();
          wrapped.push(cur);
        }
        rawLines = wrapped;
      }

      const lineHeights = rawLines.map(
        (ln) => Math.max(ln.length ? 0 : s.size, ...ln.map((c) => c.size)) * s.leading,
      );
      this.height = lineHeights.reduce((a, b) => a + b, 0);
      this.width = 0;
      this.glyphs = [];
      this.lines = [];

      rawLines.forEach((ln) => {
        const w = this._measureLine(ln);
        ln._w = w;
        this.width = Math.max(this.width, w);
      });

      const yStart =
        s.valign === "middle"
          ? -this.height / 2
          : s.valign === "bottom"
            ? -this.height
            : s.valign === "base"
              ? -lineHeights[0] * 0.5 - s.size * 0.35
              : 0;

      let yAcc = 0;
      let wordIdx = 0;
      let nIdx = 0;

      rawLines.forEach((ln, lineIdx) => {
        const xOff = s.align === "center" ? -ln._w / 2 : s.align === "right" ? -ln._w : 0;
        const lh = lineHeights[lineIdx];
        const maxSz = Math.max(s.size, ...ln.map((c) => c.size));
        const baseY = yStart + yAcc + lh * 0.5 + maxSz * 0.35;
        this.lines.push({ x: xOff, y: yStart + yAcc, w: ln._w, h: lh, base: baseY });

        // Compute semantic word indices (supports both EN space-words & CJK Intl.Segmenter words)
        const lineStr = ln.map((c) => c.ch).join("");
        const charToWord = new Int32Array(ln.length);
        const hasCJK = /[\u3400-\u9FFF]/.test(lineStr);

        if (hasCJK && zhSegmenter) {
          for (const seg of zhSegmenter.segment(lineStr)) {
            const trimmed = seg.segment.trim();
            if (!trimmed) continue;
            const wId = wordIdx++;
            for (let k = seg.index; k < seg.index + seg.segment.length && k < ln.length; k++) {
              charToWord[k] = wId;
            }
          }
        } else {
          let inWord = false;
          for (let k = 0; k < ln.length; k++) {
            if (ln[k].ch === " ") {
              inWord = false;
            } else {
              if (!inWord) {
                wordIdx++;
                inWord = true;
              }
              charToWord[k] = wordIdx - 1;
            }
          }
        }

        ln.forEach((c, j) => {
          if (c.ch === " ") return;
          const rgb = hexToRgb(c.color);
          this.glyphs.push({
            ch: c.ch,
            n: nIdx++,
            ci: c.i,
            line: lineIdx,
            j,
            word: charToWord[j],
            x: xOff + c.x,
            y: baseY,
            w: c.w,
            size: c.size,
            font: c.font,
            rgb,
          });
        });

        yAcc += lh;
      });

      this.wordCount = Math.max(1, wordIdx);
      this.lineCount = Math.max(1, rawLines.length);

      let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
      for (const ln of this.lines) {
        if (ln.w <= 0) continue;
        minX = Math.min(minX, ln.x);
        maxX = Math.max(maxX, ln.x + ln.w);
        minY = Math.min(minY, ln.y);
        maxY = Math.max(maxY, ln.y + ln.h);
      }
      this.box = minX < maxX
        ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
        : { x: 0, y: 0, w: 0, h: 0 };

      const count = this.glyphs.length;
      if (this.mesh.geometry) this.mesh.geometry.dispose();
      const geo = makeQuadGeometry();
      this.mesh.geometry = geo;
      this._aRect = new Float32Array(count * 4);
      this._aUv = new Float32Array(count * 4);
      this._aT = new Float32Array(count * 4);
      this._aF = new Float32Array(count * 4);
      this._aC = new Float32Array(count * 4);
      this._aX = new Float32Array(count * 4);

      for (let i = 0; i < count; i++) {
        const g = this.glyphs[i];
        const o4 = i * 4;
        this._aT[o4 + 2] = 1; // scale
        this._aF[o4 + 0] = 1; // alpha
        this._aC[o4 + 0] = g.rgb[0];
        this._aC[o4 + 1] = g.rgb[1];
        this._aC[o4 + 2] = g.rgb[2];
        this._aC[o4 + 3] = 1;
        this._aX[o4 + 0] = 1;
        this._aX[o4 + 1] = 1;
      }

      geo.setAttribute("iRect", new THREE.InstancedBufferAttribute(this._aRect, 4));
      geo.setAttribute("iUv", new THREE.InstancedBufferAttribute(this._aUv, 4));
      geo.setAttribute("iT", new THREE.InstancedBufferAttribute(this._aT, 4));
      geo.setAttribute("iF", new THREE.InstancedBufferAttribute(this._aF, 4));
      geo.setAttribute("iC", new THREE.InstancedBufferAttribute(this._aC, 4));
      geo.setAttribute("iX", new THREE.InstancedBufferAttribute(this._aX, 4));
      geo.instanceCount = count;
    }

    _raster() {
      const count = this.glyphs.length;
      if (!count) return;
      const ppu = clamp((view.scale || 1) * this.o.raster * 1.35, 1.0, 4.0);
      if (Math.abs(ppu - this._ppu) < 0.08) return;
      this._ppu = ppu;

      // Deduplicate glyphs by font|size|ch
      const unique = new Map();
      for (const g of this.glyphs) {
        const key = `${g.font}|${g.size}|${g.ch}`;
        if (!unique.has(key)) {
          const pad = Math.ceil(g.size * 0.28 + 4);
          const cw = Math.max(8, Math.ceil((g.w + pad * 2) * ppu));
          const ch = Math.max(8, Math.ceil((g.size * 1.4 + pad * 2) * ppu));
          unique.set(key, { key, g, pad, cw, ch, ax: 0, ay: 0 });
        }
      }

      const items = [...unique.values()].sort((a, b) => b.ch - a.ch);
      const maxW = 2048;
      let sx = 2, sy = 2, rowH = 0, usedW = 0;
      for (const it of items) {
        if (sx + it.cw + 2 > maxW) {
          sx = 2;
          sy += rowH + 2;
          rowH = 0;
        }
        it.ax = sx;
        it.ay = sy;
        sx += it.cw + 2;
        usedW = Math.max(usedW, sx);
        rowH = Math.max(rowH, it.ch);
      }
      const atlasW = Math.min(maxW, Math.max(16, usedW + 2));
      const atlasH = Math.min(2048, Math.max(16, sy + rowH + 2));

      const sizeChanged = atlasW !== this.canvas.width || atlasH !== this.canvas.height;
      this.canvas.width = atlasW;
      this.canvas.height = atlasH;
      const ctx = this.canvas.getContext("2d");
      ctx.clearRect(0, 0, atlasW, atlasH);
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";

      for (const it of items) {
        const { g, pad, ax, ay } = it;
        ctx.font = cssFont(g.font, g.size * ppu);
        ctx.fillText(g.ch, ax + pad * ppu, ay + (pad + g.size * 1.0) * ppu);
      }

      if (sizeChanged) {
        this.tex.dispose();
        this.tex = new THREE.CanvasTexture(this.canvas);
        this.tex.colorSpace = THREE.NoColorSpace;
        this.tex.generateMipmaps = false;
        this.tex.minFilter = THREE.LinearFilter;
        this.tex.magFilter = THREE.LinearFilter;
        this.tex.premultiplyAlpha = false;
        this.tex.flipY = false;
        this.mat.uniforms.tA.value = this.tex;
      }
      this.tex.needsUpdate = true;
      this.mat.uniforms.uPx.value.set(1 / atlasW, 1 / atlasH);
      this.mat.uniforms.uPpu.value = ppu;

      const geo = this.mesh.geometry;
      for (let i = 0; i < count; i++) {
        const g = this.glyphs[i];
        const it = unique.get(`${g.font}|${g.size}|${g.ch}`);
        const o4 = i * 4;
        const pad = it.pad;
        const rw = it.cw / ppu;
        const rh = it.ch / ppu;
        this._aRect[o4 + 0] = g.x - pad;
        this._aRect[o4 + 1] = g.y - (pad + g.size * 1.0);
        this._aRect[o4 + 2] = rw;
        this._aRect[o4 + 3] = rh;

        this._aUv[o4 + 0] = it.ax / atlasW;
        this._aUv[o4 + 1] = it.ay / atlasH;
        this._aUv[o4 + 2] = it.cw / atlasW;
        this._aUv[o4 + 3] = it.ch / atlasH;
      }
      geo.attributes.iRect.needsUpdate = true;
      geo.attributes.iUv.needsUpdate = true;
    }

    _sync() {
      this._raster();
      this.mesh.position.set(this.x, this.y, 0);
      this.mesh.scale.set(this.scale, this.scale, 1);
      this.mesh.rotation.z = this.rotation;
      this.mat.uniforms.uAlpha.value = this._alpha;
      this.mesh.visible = this._alpha > 0.002 && this.glyphs.length > 0;
    }

    animate(fn) {
      this._animFn = fn;
      const count = this.glyphs.length;
      if (!count) return this;
      const out = { dx: 0, dy: 0, s: 1, rot: 0, a: 1, blur: 0, clip: 0, skew: 0, sx: 1, sy: 1, c0: -1e6, c1: 1e6, color: null };
      for (let i = 0; i < count; i++) {
        const g = this.glyphs[i];
        out.dx = 0; out.dy = 0; out.s = 1; out.rot = 0; out.a = 1; out.blur = 0;
        out.clip = 0; out.skew = 0; out.sx = 1; out.sy = 1; out.c0 = -1e6; out.c1 = 1e6; out.color = null;
        fn(g, out, this);
        const o4 = i * 4;
        this._aT[o4 + 0] = out.dx;
        this._aT[o4 + 1] = out.dy;
        this._aT[o4 + 2] = out.s;
        this._aT[o4 + 3] = out.rot;
        this._aF[o4 + 0] = clamp(out.a);
        this._aF[o4 + 1] = Math.max(0, out.blur);
        this._aF[o4 + 2] = out.clip ? 1 : 0;
        this._aF[o4 + 3] = out.skew;
        this._aX[o4 + 0] = out.sx;
        this._aX[o4 + 1] = out.sy;
        this._aX[o4 + 2] = out.c0;
        this._aX[o4 + 3] = out.c1;
        const rgb = out.color ? hexToRgb(out.color) : g.rgb;
        this._aC[o4 + 0] = rgb[0];
        this._aC[o4 + 1] = rgb[1];
        this._aC[o4 + 2] = rgb[2];
        this._aC[o4 + 3] = 1;
      }
      const geo = this.mesh.geometry;
      geo.attributes.iT.needsUpdate = true;
      geo.attributes.iF.needsUpdate = true;
      geo.attributes.iX.needsUpdate = true;
      geo.attributes.iC.needsUpdate = true;
      return this;
    }

    /** High-level cinematic text entrance/exit (supports q: 0..1 early evacuation) */
    show(p, { style = "rise", by = "word", stagger = 0.45, dist = 26, blur = 11, q = 0 } = {}) {
      const k = clamp(p);
      const qk = clamp(q);
      const qe = qk > 0 ? ease.inCubic(qk) : 0;
      const qAlpha = 1 - qe;
      this.alpha = k > 0.001 && qk < 0.999 ? 1 : 0;
      const totalUnits =
        by === "line" ? this.lineCount : by === "glyph" ? Math.max(1, this.glyphs.length) : this.wordCount;

      return this.animate((g, out) => {
        const idx = by === "line" ? g.line : by === "glyph" ? g.n : g.word;
        const span = 1 - stagger;
        const t0 = totalUnits > 1 ? (idx / (totalUnits - 1)) * stagger : 0;
        const u = clamp((k - t0) / Math.max(0.001, span));

        if (style === "type") {
          const threshold = (g.n + 0.5) / Math.max(1, this.glyphs.length);
          out.a = k >= threshold ? 1 : 0;
        } else {
          const e = ease.outCubic(u);
          if (style === "blur") {
            out.a = e;
            out.blur = (1 - e) * blur;
            out.dy = (1 - e) * (dist * 0.45);
          } else if (style === "fade") {
            out.a = e;
          } else {
            // "rise" with subtle optical defocus & line clip
            const ln = this.lines[g.line];
            out.a = clamp(u * 1.6);
            out.dy = (1 - e) * dist;
            out.blur = (1 - e) * (blur * 0.45);
            if (ln) {
              out.clip = 1;
              out.c0 = ln.y - g.size * 0.25;
              out.c1 = ln.y + ln.h + g.size * 0.15;
            }
          }
        }
        if (qe > 0) {
          out.a *= qAlpha;
          out.dy -= qe * 18;
          out.blur += qe * 8;
        }
      });
    }

    hide(p, { dist = 16, blur = 8 } = {}) {
      const k = clamp(p);
      const e = ease.inCubic(k);
      this.alpha = 1 - e;
      return this.animate((g, out) => {
        out.a = 1;
        out.dy = -e * dist;
        out.blur = e * blur;
      });
    }

    dispose() {
      blocks.delete(this);
      this.tex.dispose();
      this.mat.dispose();
      this.mesh.geometry.dispose();
    }
  }

  return {
    create(content, opts) {
      return new TextBlock(content, opts);
    },
    refreshAll() {
      for (const b of blocks) b._ppu = 0;
    },
  };
}
