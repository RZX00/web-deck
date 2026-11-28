// engine/transitions.js — 5 Film-Grade WebGL2 Transitions (fade, portal-in, portal-out, line, tear)

import * as THREE from "three";
import { GLSL_COLOR, GLSL_NOISE, ease, clamp, seg } from "./math.js";

export function createTransitions(gfx) {
  // 1. Fade (linear-space crossfade)
  const fadePass = gfx.pass(
    GLSL_COLOR +
      `
    uniform sampler2D tA, tB;
    uniform float uP;
    void main() {
      vec3 a = toLin(texture(tA, vUv).rgb);
      vec3 b = toLin(texture(tB, vUv).rgb);
      o = vec4(toSrgb(mix(a, b, uP)), 1.0);
    }
    `,
    { tA: null, tB: null, uP: 0 },
  );

  // 2. Portal-In (punches forward through a luminous projective portal from A into B — zero UV clamp streaks)
  const portalInPass = gfx.pass(
    GLSL_COLOR +
      `
    uniform sampler2D tA, tB;
    uniform float uP, uAsp;
    void main() {
      float k = smoothstep(0.0, 1.0, uP);
      // Both zA and zB stay >= 1.0 so sampled UVs ALWAYS stay strictly within [0, 1] (no edge clamp smears!)
      float zA = mix(1.0, 2.25, pow(k, 1.65));
      float zB = mix(1.28, 1.0, pow(k, 0.78));
      vec2 uvA = (vUv - 0.5) / zA + 0.5;
      vec2 uvB = (vUv - 0.5) / zB + 0.5;

      vec2 d = (vUv - 0.5) * vec2(uAsp, 1.0);
      float r = length(d);
      float portalR = mix(0.0, max(uAsp, 1.0) * 1.18, pow(k, 1.38));
      float edge = smoothstep(portalR + 0.045, portalR - 0.035, r);

      vec3 a = toLin(texture(tA, uvA).rgb);
      vec3 b = toLin(texture(tB, uvB).rgb);

      // Subtle optical darkening on outgoing A outside the expanding lens + crisp warm-white/blue rim
      float rim = exp(-abs(r - portalR) * 34.0) * sin(3.14159 * k) * 0.48;
      float innerVignette = smoothstep(portalR, portalR - 0.14, r);
      vec3 colA = a * (1.0 - k * 0.42);
      vec3 colB = b * mix(0.88, 1.0, innerVignette);
      vec3 col = mix(colA, colB, edge) + vec3(0.52, 0.74, 1.0) * rim;
      o = vec4(toSrgb(col), 1.0);
    }
    `,
    { tA: null, tB: null, uP: 0, uAsp: 16 / 9 },
  );

  // 3. Portal-Out (pulls back out of A into B's wider frame)
  const portalOutPass = gfx.pass(
    GLSL_COLOR +
      `
    uniform sampler2D tA, tB;
    uniform float uP;
    void main() {
      float k = smoothstep(0.0, 1.0, uP);
      float scaleA = mix(1.0, 0.32, pow(k, 1.35));
      vec2 uvA = (vUv - 0.5) / scaleA + 0.5;
      bool inA = uvA.x >= 0.0 && uvA.x <= 1.0 && uvA.y >= 0.0 && uvA.y <= 1.0;

      float scaleB = mix(1.22, 1.0, pow(k, 0.78));
      vec2 uvB = (vUv - 0.5) / scaleB + 0.5;
      vec3 b = toLin(texture(tB, clamp(uvB, 0.0, 1.0)).rgb);

      // Soft shadow cast by shrinking frame A onto B
      vec2 q = abs((vUv - 0.5) / max(scaleA, 0.05)) - 0.5;
      float boxD = length(max(q, 0.0)) * scaleA;
      float sh = exp(-boxD * 18.0) * (1.0 - k) * 0.45;
      b *= (1.0 - sh);

      vec3 col = b;
      if (inA) {
        vec3 a = toLin(texture(tA, uvA).rgb);
        float aFade = 1.0 - smoothstep(0.55, 0.96, k);
        float border = smoothstep(0.008, 0.0, min(min(uvA.x, 1.0 - uvA.x), min(uvA.y, 1.0 - uvA.y)));
        a = mix(a, vec3(0.95), border * 0.35 * (1.0 - k));
        col = mix(b, a, aFade);
      }
      o = vec4(toSrgb(col), 1.0);
    }
    `,
    { tA: null, tB: null, uP: 0 },
  );

  // 4. Line (Architectural Horizon Split -> Luminous fracture parts Scene A cleanly up & down to reveal Scene B)
  const linePass = gfx.pass(
    GLSL_COLOR +
      GLSL_NOISE +
      `
    uniform sampler2D tA, tB;
    uniform float uP;
    void main() {
      float p = clamp(uP, 0.0, 1.0);
      float open = pow(smoothstep(0.08, 0.96, p), 1.35);
      float halfOpen = open * 0.54;

      // Subtle architectural wave along the parting seam
      float wave = sin(vUv.x * 18.0 + p * 14.0) * 0.004 * sin(3.14159 * p);
      float dy = abs(vUv.y - 0.5 - wave);

      // Scene B waits crisply inside the opening aperture (subtle settle zoom, UV strictly inside [0,1])
      float zB = mix(1.06, 1.0, smoothstep(0.15, 1.0, p));
      vec2 uvB = (vUv - 0.5) / zB + 0.5;
      vec3 b = toLin(texture(tB, uvB).rgb);

      // Soft cast shadow from the parting upper/lower shutters onto Scene B
      float dEdge = halfOpen - dy;
      float insideB = smoothstep(-0.003, 0.003, dEdge);
      float sh = exp(-max(dEdge, 0.0) * 42.0) * (1.0 - smoothstep(0.75, 0.98, p)) * 0.48;
      vec3 colB = b * (1.0 - sh);

      // Scene A parts upward (top half) and downward (bottom half) as physical plates
      float sgn = vUv.y >= 0.5 + wave ? 1.0 : -1.0;
      vec2 uvA = vec2(vUv.x, clamp(vUv.y - sgn * halfOpen, 0.0, 1.0));
      vec3 a = toLin(texture(tA, uvA).rgb);
      float plateDim = mix(1.0, 0.72, open);
      vec3 colA = a * plateDim;

      // Luminous warm-brass to cool-sky fracture filament along the parting edges
      float seamDist = abs(dy - halfOpen);
      float flash = smoothstep(0.0, 0.14, p) * (1.0 - smoothstep(0.78, 1.0, p));
      float glow = exp(-seamDist * 68.0) * flash * 0.95;
      vec3 rimCol = mix(vec3(1.0, 0.72, 0.38), vec3(0.55, 0.78, 1.0), smoothstep(0.2, 0.75, p));

      vec3 col = mix(colA, colB, insideB) + rimCol * glow;
      o = vec4(toSrgb(col), 1.0);
    }
    `,
    { tA: null, tB: null, uP: 0 },
  );

  // 5. Tear (3D fibrous diagonal tear pulling A apart into two curled sheets + flying embers/shards over B)
  const tearPass = gfx.pass(
    GLSL_COLOR +
      GLSL_NOISE +
      `
    uniform sampler2D tA, tB;
    uniform float uP, uAsp;

    float seamX(float y) {
      return 0.5 + 0.045 * (y - 0.5)
        + 0.018 * (vnoise(vec2(y * 7.5, 1.7)) - 0.5)
        + 0.007 * (vnoise(vec2(y * 29.0, 4.3)) - 0.5)
        + 0.0025 * (vnoise(vec2(y * 90.0, 9.1)) - 0.5);
    }

    void main() {
      float p = clamp(uP, 0.0, 1.0);
      float tearTip = mix(1.06, -0.15, smoothstep(0.02, 0.56, p));
      float spread = pow(smoothstep(0.28, 0.98, p), 1.85) * 0.72;

      vec3 b = toLin(texture(tB, vUv).rgb);
      float sx = seamX(vUv.y);

      // Left & right halves shift outward with subtle curl & drop shadow onto B
      float torn = smoothstep(tearTip - 0.04, tearTip + 0.05, vUv.y);
      float openHalf = spread * torn;

      // Cast dual soft shadows on B from both torn edges
      float dLeftEdge = (sx - openHalf) - vUv.x;
      float dRightEdge = vUv.x - (sx + openHalf);
      float sh = 0.0;
      if (dLeftEdge < 0.0) sh = max(sh, exp(dLeftEdge * 38.0) * 0.55);
      if (dRightEdge < 0.0) sh = max(sh, exp(dRightEdge * 38.0) * 0.55);
      sh *= (1.0 - smoothstep(0.86, 0.99, p));
      vec3 col = b * mix(vec3(1.0), vec3(0.18, 0.21, 0.28), sh);

      // Check left sheet
      vec2 uvL = vec2(vUv.x + openHalf, vUv.y + openHalf * 0.05 * (vUv.y - 0.5));
      float sxL = seamX(uvL.y);
      float fibL = 0.005 * (vnoise(vec2(uvL.y * 140.0, 2.0)) - 0.5) * torn;
      float inL = smoothstep(sxL + fibL + 0.0015, sxL + fibL - 0.0015, uvL.x);

      // Check right sheet
      vec2 uvR = vec2(vUv.x - openHalf, vUv.y - openHalf * 0.05 * (vUv.y - 0.5));
      float sxR = seamX(uvR.y);
      float fibR = 0.005 * (vnoise(vec2(uvR.y * 140.0, 8.0)) - 0.5) * torn;
      float inR = smoothstep(sxR + fibR - 0.0015, sxR + fibR + 0.0015, uvR.x);

      if (inL > 0.01 && uvL.x >= 0.0 && uvL.x <= 1.0 && uvL.y >= 0.0 && uvL.y <= 1.0) {
        vec3 a = toLin(texture(tA, uvL).rgb);
        float edgeRim = smoothstep(0.014, 0.0, abs(uvL.x - sxL)) * torn;
        a = mix(a, vec3(0.86, 0.20, 0.12), edgeRim * 0.72); // crimson fracture edge
        col = mix(col, a, inL);
      } else if (inR > 0.01 && uvR.x >= 0.0 && uvR.x <= 1.0 && uvR.y >= 0.0 && uvR.y <= 1.0) {
        vec3 a = toLin(texture(tA, uvR).rgb);
        float edgeRim = smoothstep(0.014, 0.0, abs(uvR.x - sxR)) * torn;
        a = mix(a, vec3(0.86, 0.20, 0.12), edgeRim * 0.72);
        col = mix(col, a, inR);
      }

      // Luminous fracture spark at tear tip
      float tipD = length((vUv - vec2(sx, tearTip)) * vec2(uAsp, 1.0));
      float spark = exp(-tipD * 34.0) * smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.52, 0.65, p));
      col += vec3(1.15, 0.26, 0.14) * spark * 1.4;

      o = vec4(toSrgb(col), 1.0);
    }
    `,
    { tA: null, tB: null, uP: 0, uAsp: 16 / 9 },
  );

  return {
    fade: {
      dur: 0.75,
      render({ A, B, p, out }) {
        if (p <= 0) return gfx.copy(A, out);
        if (p >= 1) return gfx.copy(B, out);
        fadePass.u.tA.value = A.texture;
        fadePass.u.tB.value = B.texture;
        fadePass.u.uP.value = ease.inOutCubic(p);
        fadePass.render(out);
      },
    },
    "portal-in": {
      dur: 1.5,
      render({ A, B, p, out }) {
        if (p <= 0) return gfx.copy(A, out);
        if (p >= 1) return gfx.copy(B, out);
        portalInPass.u.tA.value = A.texture;
        portalInPass.u.tB.value = B.texture;
        portalInPass.u.uP.value = p;
        portalInPass.u.uAsp.value = gfx.aspect;
        portalInPass.render(out);
      },
    },
    "portal-out": {
      dur: 1.4,
      render({ A, B, p, out }) {
        if (p <= 0) return gfx.copy(A, out);
        if (p >= 1) return gfx.copy(B, out);
        portalOutPass.u.tA.value = A.texture;
        portalOutPass.u.tB.value = B.texture;
        portalOutPass.u.uP.value = p;
        portalOutPass.render(out);
      },
    },
    line: {
      dur: 1.85,
      render({ A, B, p, out }) {
        if (p <= 0) return gfx.copy(A, out);
        if (p >= 1) return gfx.copy(B, out);
        linePass.u.tA.value = A.texture;
        linePass.u.tB.value = B.texture;
        linePass.u.uP.value = p;
        linePass.render(out);
      },
    },
    tear: {
      dur: 2.1,
      render({ A, B, p, out }) {
        if (p <= 0) return gfx.copy(A, out);
        if (p >= 1) return gfx.copy(B, out);
        tearPass.u.tA.value = A.texture;
        tearPass.u.tB.value = B.texture;
        tearPass.u.uP.value = p;
        tearPass.u.uAsp.value = gfx.aspect;
        tearPass.render(out);
      },
    },
  };
}
