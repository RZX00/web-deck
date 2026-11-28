// addons/medium.js — Unified WebGL2 Medium Ladder Shader (Paper -> ASCII -> 1-bit/4-green/16-color Pixels + Sprites)
// All transitions happen at discrete grid cell boundaries via deterministic hashing and ripple shockwaves.

import { GLSL_COLOR, GLSL_NOISE } from "../engine/math.js";

const ASCII_CHARS = " .:-=+*#%@";
const CELL_PX = 64;

function buildGlyphAtlas(THREE) {
  const count = ASCII_CHARS.length;
  const c = document.createElement("canvas");
  c.width = CELL_PX * count;
  c.height = CELL_PX;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(CELL_PX * 0.80)}px "Geist Mono", "Consolas", "Courier New", monospace`;

  for (let i = 0; i < count; i++) {
    const ch = ASCII_CHARS[i];
    if (ch === " ") continue;
    ctx.fillText(ch, i * CELL_PX + CELL_PX * 0.5, CELL_PX * 0.52);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

function normalizePalette(THREE, palette) {
  if (!Array.isArray(palette) || palette.length !== 16) return null;
  return palette.map((c) => (c?.isVector3 ? c : new THREE.Vector3(c[0], c[1], c[2])));
}

export function createMedium(gfx, THREE, { palette } = {}) {
  const glyphTex = buildGlyphAtlas(THREE);

  // Default 16-color palette (sRGB values); override via options.palette
  const DEFAULT_PALETTE16 = [
    new THREE.Vector3(0.055, 0.075, 0.115), // 0: deep slate shadow (silhouettes)
    new THREE.Vector3(0.145, 0.175, 0.225), // 1: cool dark shadow
    new THREE.Vector3(0.115, 0.245, 0.345), // 2: deep ocean blue
    new THREE.Vector3(0.225, 0.435, 0.545), // 3: mid sea teal
    new THREE.Vector3(0.415, 0.655, 0.785), // 4: bright shallow water / sky mid
    new THREE.Vector3(0.745, 0.855, 0.925), // 5: soft morning sky
    new THREE.Vector3(0.955, 0.945, 0.915), // 6: sunlit highlight / white wall / car
    new THREE.Vector3(0.865, 0.815, 0.715), // 7: warm sunlit sand
    new THREE.Vector3(0.685, 0.605, 0.485), // 8: shaded sand / wood mid
    new THREE.Vector3(0.475, 0.395, 0.305), // 9: boardwalk dark wood
    new THREE.Vector3(0.325, 0.275, 0.235), // 10: asphalt / boardwalk shadow
    new THREE.Vector3(0.935, 0.775, 0.465), // 11: golden sun reflection
    new THREE.Vector3(0.825, 0.455, 0.285), // 12: warm roof / terracotta accent
    new THREE.Vector3(0.245, 0.535, 0.415), // 13: coastal grass / sage
    new THREE.Vector3(0.575, 0.655, 0.695), // 14: cool cloud / misty horizon
    new THREE.Vector3(0.985, 0.895, 0.425), // 15: sticky-note / beacon gold
  ];
  const palette16 = normalizePalette(THREE, palette) || DEFAULT_PALETTE16;

  const emptyRipples = Array.from({ length: 12 }, () => new THREE.Vector4(0.5, 0.5, -1.0, 0.0));

  const pass = gfx.pass(
    GLSL_COLOR +
      GLSL_NOISE +
      `
    uniform sampler2D tSrc, tGlyph, tSprites;
    uniform float uAscii, uCell, uInkMix, uReveal, uPixel, uPalette, uDither, uCellKill, uSpriteMix;
    uniform float uCharCount;
    uniform vec2 uPixRes;
    uniform vec3 uInk, uBg;
    uniform vec4 uArtRect;
    uniform vec4 uRipple[12];
    uniform vec3 uPal16[16];

    float bayer4(ivec2 p) {
      int x = p.x & 3;
      int y = p.y & 3;
      int idx = y * 4 + x;
      float v = 0.0;
      if (idx == 0) v = 0.0;   else if (idx == 1) v = 8.0;  else if (idx == 2) v = 2.0;  else if (idx == 3) v = 10.0;
      else if (idx == 4) v = 12.0; else if (idx == 5) v = 4.0; else if (idx == 6) v = 14.0; else if (idx == 7) v = 6.0;
      else if (idx == 8) v = 3.0;  else if (idx == 9) v = 11.0; else if (idx == 10) v = 1.0; else if (idx == 11) v = 9.0;
      else if (idx == 12) v = 15.0; else if (idx == 13) v = 7.0; else if (idx == 14) v = 13.0; else v = 5.0;
      return (v + 0.5) / 16.0 - 0.5;
    }

    vec3 quantize16(vec3 c) {
      vec3 best = uPal16[0];
      float bestD = 1e6;
      for (int i = 0; i < 16; i++) {
        vec3 d = c - uPal16[i];
        // Perceptually weighted squared distance
        float dist = d.r * d.r * 0.30 + d.g * d.g * 0.59 + d.b * d.b * 0.11;
        if (dist < bestD) {
          bestD = dist;
          best = uPal16[i];
        }
      }
      return best;
    }

    vec3 quantizePalette(vec3 c, float palMode) {
      if (palMode < 0.5) {
        // 1-bit crisp phosphor
        float bw = step(0.47, luma(c));
        return mix(vec3(0.03, 0.045, 0.038), vec3(0.76, 0.96, 0.78), bw);
      } else if (palMode < 1.5) {
        // GameBoy 4-shade greens
        float L = clamp(luma(c), 0.0, 0.999);
        float q = floor(L * 4.0);
        if (q < 0.5) return vec3(0.059, 0.220, 0.059);
        if (q < 1.5) return vec3(0.188, 0.384, 0.188);
        if (q < 2.5) return vec3(0.545, 0.675, 0.059);
        return vec3(0.608, 0.737, 0.059);
      } else {
        return quantize16(c);
      }
    }

    void main() {
      // Normalized inside uArtRect (x0, y0 bottom, w, h)
      vec2 artUv = (vUv - uArtRect.xy) / max(uArtRect.zw, vec2(0.0001));
      if (artUv.x < 0.0 || artUv.x > 1.0 || artUv.y < 0.0 || artUv.y > 1.0) {
        o = vec4(uBg, 1.0);
        return;
      }

      // Continuous paper / raw input
      vec3 rawCol = texture(tSrc, artUv).rgb;

      // Pixel grid snapping (hard pixel edges)
      vec2 pixId = floor(artUv * uPixRes);
      vec2 pixUv = (pixId + 0.5) / uPixRes;
      vec2 pixScreenUv = uArtRect.xy + pixUv * uArtRect.zw;

      // Aspect-corrected ripple shockwaves evaluated per pixel block so whole pixels flip cleanly!
      float asp = uRes.x / max(uRes.y, 1.0);
      float rippleWake = 0.0;
      float rippleRing = 0.0;
      for (int i = 0; i < 12; i++) {
        vec4 rp = uRipple[i];
        if (rp.z > 0.0 && rp.w > 0.001) {
          vec2 delta = (pixScreenUv - rp.xy) * vec2(asp, 1.0);
          float d = length(delta);
          float inside = step(d, rp.z) * rp.w;
          rippleWake = max(rippleWake, inside);
          // Ring highlight shines brightly while sweeping [0..0.55], then cleanly dissolves
          float ringDecay = 1.0 - smoothstep(0.32, 0.72, rp.z);
          float ring = exp(-pow((d - rp.z) / 0.013, 2.0)) * rp.w * ringDecay;
          rippleRing = max(rippleRing, ring);
        }
      }

      float pixProgress = clamp(max(uPixel, rippleWake), 0.0, 1.0);
      float hPix = hash12(pixId + 7.13);
      float isPixel = step(0.001, pixProgress) * step(hPix * 0.22, pixProgress);

      // ASCII grid snapped to logical 1080p pixels inside uArtRect
      vec2 rectLogicalPx = max(uArtRect.zw * vec2(1920.0, 1080.0), vec2(1.0));
      vec2 asciiDims = max(floor(rectLogicalPx / max(uCell, 4.0)), vec2(1.0));
      vec2 cellId = floor(artUv * asciiDims);
      vec2 cellUv = (cellId + 0.5) / asciiDims;
      vec2 inCell = fract(artUv * asciiDims);

      float hCell = hash12(cellId + 3.17);
      float isAscii = step(0.001, uAscii) * step(hCell * 0.98, uAscii);

      // Compute ASCII cell value
      vec3 asciiSrc = texture(tSrc, cellUv).rgb;
      float lum = luma(asciiSrc);
      float mappedLum = clamp((lum - 0.04) / 0.90, 0.0, 1.0);
      float charIdx = clamp(floor(mappedLum * (uCharCount - 0.001)), 0.0, uCharCount - 1.0);
      vec2 glyphUv = vec2((charIdx + clamp(inCell.x, 0.02, 0.98)) / uCharCount, clamp(inCell.y, 0.02, 0.98));
      float glyphAlpha = texture(tGlyph, glyphUv).a;
      // Sharp crisp glyph stroke with minimal threshold
      glyphAlpha = smoothstep(0.28, 0.62, glyphAlpha);

      vec3 inkRgb = mix(uInk, max(asciiSrc, vec3(0.05)), uInkMix);
      // Top-to-bottom streaming reveal inside ASCII rect
      float rowTop = 1.0 - (cellId.y + 0.5) / asciiDims.y;
      float rowJitter = (hash12(vec2(cellId.y, 9.1)) - 0.5) * 0.012;
      float revealed = step(rowTop + rowJitter, uReveal);
      float scanHead = step(abs(rowTop - uReveal), 1.4 / asciiDims.y) * step(0.005, uReveal) * step(uReveal, 0.995);

      float killed = step(0.001, uCellKill) * step(hash12(cellId + 21.7) * 0.98, uCellKill);
      vec3 asciiOut = mix(uBg, inkRgb, glyphAlpha * revealed) * (1.0 - killed);
      asciiOut += uInk * (scanHead * 0.42 * (1.0 - killed));

      // Compute Pixel-mode color (quantized + Bayer 4x4 dither + nearest-neighbor sprites)
      vec3 pixSample = texture(tSrc, pixUv).rgb;
      vec3 pixBoost = clamp((pixSample - 0.03) / 0.94, 0.0, 1.0);
      // Quiet the upper-left headline sky pocket from heavy Bayer checker noise when fullscreen pixel art plays
      float skyCalm = smoothstep(0.55, 0.18, pixUv.x) * smoothstep(0.68, 0.92, pixUv.y) * uSpriteMix;
      float ditherOffset = bayer4(ivec2(pixId)) * uDither * (1.0 - skyCalm * 0.75);
      vec3 pixQuant = quantizePalette(clamp(pixBoost + ditherOffset, 0.0, 1.0), uPalette);

      if (uSpriteMix > 0.001) {
        vec4 sp = texture(tSprites, pixUv);
        pixQuant = mix(pixQuant, sp.rgb, sp.a * uSpriteMix);
      }

      // Combine stages cleanly: Paper -> ASCII -> Pixel (discrete per-cell / per-pixel flips)
      vec3 baseOut = mix(rawCol, asciiOut, isAscii);
      vec3 finalOut = mix(baseOut, pixQuant, isPixel);

      // Subtle glowing shockwave edge where ripples convert ASCII -> pixels
      finalOut += vec3(0.45, 0.95, 0.72) * rippleRing * (1.0 - uPixel) * 0.55;

      // Very light 1/255 TPDF dither (skip near pure black / white)
      float maxC = max(finalOut.r, max(finalOut.g, finalOut.b));
      if (maxC > 0.02 && maxC < 0.995) {
        float n1 = hash13(vec3(gl_FragCoord.xy, 17.13));
        float n2 = hash13(vec3(gl_FragCoord.xy, 53.79));
        finalOut += (n1 - n2) / 255.0;
      }

      o = vec4(clamp(finalOut, 0.0, 1.0), 1.0);
    }
    `,
    {
      tSrc: null,
      tGlyph: glyphTex,
      tSprites: glyphTex,
      uAscii: 0,
      uCell: 16,
      uInkMix: 0,
      uReveal: 1,
      uPixel: 0,
      uPalette: 0,
      uDither: 0.08,
      uCellKill: 0,
      uSpriteMix: 0,
      uCharCount: ASCII_CHARS.length,
      uPixRes: new THREE.Vector2(192, 108),
      uInk: new THREE.Vector3(0.624, 0.902, 0.627), // #9fe6a0
      uBg: new THREE.Vector3(0.024, 0.032, 0.042),
      uArtRect: new THREE.Vector4(0, 0, 1, 1),
      uRipple: emptyRipples,
      uPal16: palette16,
    },
  );

  return { pass, glyphTex, emptyRipples };
}
