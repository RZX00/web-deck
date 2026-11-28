// addons/halftone.js — Rotated CMYK / Risograph Duotone Halftone Print Shader + Wave Reveal
// Uniforms: tSrc, uAmount (0..1), uCellPx (default 8), uColorMix (0=duotone Riso, 1=CMYK),
// uMisreg (pixel offset), uReveal (0..1 wipe from print to full-color source), uPaper, uInkA, uInkB.

import { GLSL_COLOR, GLSL_NOISE } from "../engine/math.js";

export function createHalftone(
  gfx,
  THREE,
  {
    paperColor = [0.955, 0.935, 0.885],
    inkA = [0.11, 0.14, 0.22],
    inkB = [0.84, 0.25, 0.18],
  } = {},
) {
  const pass = gfx.pass(
    GLSL_COLOR +
      GLSL_NOISE +
      `
    uniform sampler2D tSrc;
    uniform float uAmount, uCellPx, uColorMix, uMisreg, uReveal;
    uniform vec3 uPaper, uInkA, uInkB;

    float screenDot(vec2 px, float angleRad, float cov, float cell) {
      vec2 rp = rot2(angleRad) * (px / max(cell, 2.0));
      vec2 f = fract(rp) - 0.5;
      float d = length(f);
      float r = sqrt(clamp(cov, 0.0, 1.0)) * 0.62;
      return smoothstep(r + 0.08, r - 0.08, d);
    }

    void main() {
      vec3 src = texture(tSrc, vUv).rgb;
      if (uAmount <= 0.001) {
        o = vec4(src, 1.0);
        return;
      }

      vec2 px = vUv * uRes;
      float cell = max(uCellPx, 3.0);

      // Risograph misregistration offset in pixels
      vec2 misUv = uMisreg / max(uRes, vec2(1.0));
      vec3 srcShift = texture(tSrc, clamp(vUv + vec2(misUv.x, -misUv.y * 0.6), 0.001, 0.999)).rgb;

      // 1) Duotone Risograph print
      float lumA = clamp(1.0 - luma(src), 0.0, 1.0);
      float lumB = clamp(srcShift.r - 0.55 * luma(srcShift) + 0.22, 0.0, 1.0);
      float dotA = screenDot(px, 0.7854, pow(lumA, 0.92), cell);
      float dotB = screenDot(px + vec2(uMisreg * 0.7, -uMisreg * 0.5), 0.2618, lumB * 0.85, cell * 0.95);
      vec3 duo = uPaper;
      duo = mix(duo, uInkB, dotB * 0.72);
      duo = mix(duo, uInkA, dotA * 0.92);

      // 2) Full CMYK 4-angle process halftone
      float k = clamp(1.0 - max(src.r, max(src.g, src.b)), 0.0, 1.0);
      float invK = max(1.0 - k, 0.001);
      float c = clamp((1.0 - src.r - k) / invK, 0.0, 1.0);
      float m = clamp((1.0 - src.g - k) / invK, 0.0, 1.0);
      float y = clamp((1.0 - src.b - k) / invK, 0.0, 1.0);
      float dC = screenDot(px + vec2(uMisreg * 0.35, 0.0), 0.2618, c, cell);
      float dM = screenDot(px - vec2(0.0, uMisreg * 0.35), 1.3090, m, cell);
      float dY = screenDot(px, 0.0, y, cell);
      float dK = screenDot(px, 0.7854, k, cell);
      vec3 cmyk = uPaper * (1.0 - vec3(0.76 * dC, 0.82 * dM, 0.78 * dY));
      cmyk = mix(cmyk, uPaper * 0.08, dK * 0.88);

      vec3 printed = mix(duo, cmyk, clamp(uColorMix, 0.0, 1.0));
      float paperGrain = (hash12(px * 0.5 + 11.3) - 0.5) * 0.025;
      printed = clamp(printed + paperGrain, 0.0, 1.0);

      // Discrete cell wave reveal from halftone print back to full-color scene
      vec2 cellId = floor(px / cell);
      float wave = vUv.x * 0.72 + (1.0 - vUv.y) * 0.18 + hash12(cellId) * 0.14;
      float rev = smoothstep(wave - 0.03, wave + 0.03, uReveal * 1.15 - 0.05);
      vec3 styled = mix(printed, src, rev);
      vec3 finalOut = mix(src, styled, clamp(uAmount, 0.0, 1.0));
      o = vec4(clamp(finalOut, 0.0, 1.0), 1.0);
    }
    `,
    {
      tSrc: null,
      uAmount: 1.0,
      uCellPx: 8.0,
      uColorMix: 0.35,
      uMisreg: 1.5,
      uReveal: 0.0,
      uPaper: new THREE.Vector3(...paperColor),
      uInkA: new THREE.Vector3(...inkA),
      uInkB: new THREE.Vector3(...inkB),
    },
  );

  return { pass };
}
