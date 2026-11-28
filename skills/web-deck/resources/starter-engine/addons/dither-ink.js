// addons/dither-ink.js — Woodcut Engraving / 1-Bit Stipple + Watercolor Wash Reveal
// Uniforms: tSrc, uAmount (0..1), uMode (0=Bayer stipple, 1=woodcut hatch), uScale, uWash (0..1), uOrigin, uInk, uPaper.

import { GLSL_COLOR, GLSL_NOISE } from "../engine/math.js";

export function createDitherInk(
  gfx,
  THREE,
  {
    inkColor = [0.085, 0.08, 0.075],
    paperColor = [0.945, 0.925, 0.875],
  } = {},
) {
  const pass = gfx.pass(
    GLSL_COLOR +
      GLSL_NOISE +
      `
    uniform sampler2D tSrc;
    uniform float uAmount, uMode, uScale, uWash;
    uniform vec2 uOrigin;
    uniform vec3 uInk, uPaper;

    float bayer4(ivec2 p) {
      int x = p.x & 3;
      int y = p.y & 3;
      int idx = y * 4 + x;
      float v = 0.0;
      if (idx == 0) v = 0.0;   else if (idx == 1) v = 8.0;  else if (idx == 2) v = 2.0;  else if (idx == 3) v = 10.0;
      else if (idx == 4) v = 12.0; else if (idx == 5) v = 4.0; else if (idx == 6) v = 14.0; else if (idx == 7) v = 6.0;
      else if (idx == 8) v = 3.0;  else if (idx == 9) v = 11.0; else if (idx == 10) v = 1.0; else if (idx == 11) v = 9.0;
      else if (idx == 12) v = 15.0; else if (idx == 13) v = 7.0; else if (idx == 14) v = 13.0; else v = 5.0;
      return (v + 0.5) / 16.0;
    }

    void main() {
      vec3 src = texture(tSrc, vUv).rgb;
      if (uAmount <= 0.001) {
        o = vec4(src, 1.0);
        return;
      }

      vec2 px = vUv * uRes;
      float sc = max(uScale, 1.0);
      float lum = luma(src);

      // Mode 0: 1-bit Bayer stipple
      ivec2 cell = ivec2(floor(px / sc));
      float stipplePaper = step(bayer4(cell), clamp(lum * 1.08, 0.0, 1.0));

      // Mode 1: Woodcut engraving diagonal / cross-hatch strokes
      float p1 = (px.x * 0.78 + px.y * 0.62) / (sc * 3.4);
      float p2 = (px.x * 0.62 - px.y * 0.78) / (sc * 3.4);
      float hatchWave1 = sin(p1 * 6.2831853 + (vnoise(px * 0.02) - 0.5) * 1.4) * 0.5 + 0.5;
      float hatchWave2 = sin(p2 * 6.2831853) * 0.5 + 0.5;
      float woodPaper = step(1.0 - clamp(lum * 1.15, 0.0, 1.0), hatchWave1 * 0.85 + 0.08);
      if (lum < 0.34) {
        woodPaper *= step(0.45, hatchWave2);
      }

      float paperMask = mix(stipplePaper, woodPaper, clamp(uMode, 0.0, 1.0));
      float fiber = (vnoise(px * 0.04) - 0.5) * 0.03;
      vec3 printOut = mix(uInk, uPaper + fiber, paperMask);

      // Noise-perturbed radial watercolor wash revealing full color
      float asp = uRes.x / max(uRes.y, 1.0);
      vec2 dp = (vUv - uOrigin) * vec2(asp, 1.0);
      float dist = length(dp);
      float organicOffset = (fbm2(vUv * 5.5) - 0.5) * 0.24;
      float washFront = clamp(uWash, 0.0, 1.0) * 1.65 - 0.12;
      float colorReveal = 1.0 - smoothstep(washFront - 0.05, washFront + 0.05, dist + organicOffset);
      float wetEdge = exp(-abs((dist + organicOffset) - washFront) * 42.0) * step(0.01, uWash) * (1.0 - smoothstep(0.92, 1.0, uWash));

      vec3 wetTint = mix(printOut, src, 0.55) * 0.88;
      vec3 composed = mix(printOut, src, colorReveal);
      composed = mix(composed, wetTint, wetEdge * 0.45);
      vec3 finalOut = mix(src, composed, clamp(uAmount, 0.0, 1.0));
      o = vec4(clamp(finalOut, 0.0, 1.0), 1.0);
    }
    `,
    {
      tSrc: null,
      uAmount: 1.0,
      uMode: 0.0,
      uScale: 2.0,
      uWash: 0.0,
      uOrigin: new THREE.Vector2(0.5, 0.5),
      uInk: new THREE.Vector3(...inkColor),
      uPaper: new THREE.Vector3(...paperColor),
    },
  );

  return { pass };
}
