// addons/blueprint.js — Architectural Cyanotype Blueprint + Sobel Edge + Drafting Scanline Pass
// Uniforms: tSrc, uAmount (0..1), uScan (-0.1..1.1), uEdgeGain (default 2.6), uGridPx, uBg, uLine, uAccent.

import { GLSL_COLOR, GLSL_NOISE } from "../engine/math.js";

export function createBlueprint(
  gfx,
  THREE,
  {
    bgColor = [0.045, 0.155, 0.315],
    lineColor = [0.82, 0.93, 1.0],
    accentColor = [0.36, 0.86, 1.0],
    gridPx = 48.0,
  } = {},
) {
  const pass = gfx.pass(
    GLSL_COLOR +
      GLSL_NOISE +
      `
    uniform sampler2D tSrc;
    uniform float uAmount, uScan, uEdgeGain, uGridPx;
    uniform vec3 uBg, uLine, uAccent;

    float sampleLum(vec2 uv) {
      return luma(texture(tSrc, clamp(uv, 0.001, 0.999)).rgb);
    }

    void main() {
      vec3 src = texture(tSrc, vUv).rgb;
      if (uAmount <= 0.001) {
        o = vec4(src, 1.0);
        return;
      }

      vec2 px = vUv * uRes;
      vec2 stepUv = 1.35 / max(uRes, vec2(1.0));

      float tl = sampleLum(vUv + vec2(-stepUv.x,  stepUv.y));
      float tc = sampleLum(vUv + vec2(     0.0,   stepUv.y));
      float tr = sampleLum(vUv + vec2( stepUv.x,  stepUv.y));
      float ml = sampleLum(vUv + vec2(-stepUv.x,  0.0));
      float mr = sampleLum(vUv + vec2( stepUv.x,  0.0));
      float bl = sampleLum(vUv + vec2(-stepUv.x, -stepUv.y));
      float bc = sampleLum(vUv + vec2(     0.0,  -stepUv.y));
      float br = sampleLum(vUv + vec2( stepUv.x, -stepUv.y));

      float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
      float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
      float edge = clamp(length(vec2(gx, gy)) * uEdgeGain, 0.0, 1.0);

      // Architectural major/minor grid + subtle cyanotype paper texture
      float gStep = max(uGridPx, 12.0);
      vec2 gp = mod(px, gStep);
      float minorLine = (gp.x < 1.0 || gp.y < 1.0) ? 1.0 : 0.0;
      vec2 majorGp = mod(px, gStep * 4.0);
      float majorLine = (majorGp.x < 1.4 || majorGp.y < 1.4) ? 1.0 : 0.0;

      float paperTex = (vnoise(px * 0.015) - 0.5) * 0.035;
      vec3 bp = uBg + vec3(paperTex * 0.5, paperTex * 0.7, paperTex);
      bp = mix(bp, uAccent * 0.45, minorLine * 0.22);
      bp = mix(bp, uAccent * 0.72, majorLine * 0.36);

      // Subtle internal tone fill + crisp drafting edge lines
      float srcLum = luma(src);
      bp += uAccent * (srcLum * 0.14);
      bp = mix(bp, uLine, smoothstep(0.14, 0.65, edge) * 0.94);

      // Left-to-right architectural reveal scanline
      float dScan = vUv.x - uScan;
      float litMask = 1.0 - smoothstep(-0.012, 0.012, dScan);
      float beam = exp(-abs(dScan) * 140.0);
      vec3 composed = mix(bp, src, litMask) + uAccent * beam * 0.85;
      vec3 finalOut = mix(src, composed, clamp(uAmount, 0.0, 1.0));
      o = vec4(clamp(finalOut, 0.0, 1.0), 1.0);
    }
    `,
    {
      tSrc: null,
      uAmount: 1.0,
      uScan: -0.1,
      uEdgeGain: 2.6,
      uGridPx: gridPx,
      uBg: new THREE.Vector3(...bgColor),
      uLine: new THREE.Vector3(...lineColor),
      uAccent: new THREE.Vector3(...accentColor),
    },
  );

  return { pass };
}
