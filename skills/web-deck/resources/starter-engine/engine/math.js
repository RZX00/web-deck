// engine/math.js — Deterministic PRNG, cinematic easing, color helpers & GLSL3 preludes

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a || 1));
export const smoothstep = (t) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
export const smootherstep = (t) => {
  const x = clamp(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

export const ease = {
  linear: (t) => clamp(t),
  inQuad: (t) => { const x = clamp(t); return x * x; },
  outQuad: (t) => { const x = clamp(t); return 1 - (1 - x) * (1 - x); },
  inOutQuad: (t) => { const x = clamp(t); return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; },
  inCubic: (t) => { const x = clamp(t); return x * x * x; },
  outCubic: (t) => { const x = clamp(t); return 1 - Math.pow(1 - x, 3); },
  inOutCubic: (t) => { const x = clamp(t); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
  outQuart: (t) => { const x = clamp(t); return 1 - Math.pow(1 - x, 4); },
  outQuint: (t) => { const x = clamp(t); return 1 - Math.pow(1 - x, 5); },
  inOutQuint: (t) => { const x = clamp(t); return x < 0.5 ? 16 * Math.pow(x, 5) : 1 - Math.pow(-2 * x + 2, 5) / 2; },
  outExpo: (t) => { const x = clamp(t); return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); },
  inOutExpo: (t) => {
    const x = clamp(t);
    if (x <= 0 || x >= 1) return x;
    return x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;
  },
  inOutSine: (t) => -(Math.cos(Math.PI * clamp(t)) - 1) / 2,
  outBack: (t, s = 1.70158) => {
    const x = clamp(t) - 1;
    return 1 + (s + 1) * x * x * x + s * x * x;
  },
  smooth: smoothstep,
  smoother: smootherstep,
};

/** Windowed segment mapping: maps scalar t in [a, b] through curve */
export function seg(t, a, b, curve = smoothstep) {
  return curve(invLerp(a, b, t));
}

/** Deterministic mulberry32 PRNG */
export function createRng(seed = 1337) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parse hex color "#rrggbb" or "#rgb" to [r,g,b] in 0..1 sRGB */
export function hexToRgb(hex) {
  if (Array.isArray(hex)) return hex;
  let h = String(hex || "#ffffff").replace("#", "").trim();
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function srgbToLinScalar(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function hexToLinear(hex) {
  return hexToRgb(hex).map(srgbToLinScalar);
}

export const GLSL_FS_VS = `
precision highp float;
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const GLSL_FS_HEADER = `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 o;
uniform vec2 uRes;
uniform float uTime;
`;

export const GLSL_COLOR = `
float sat(float x){ return clamp(x, 0.0, 1.0); }
vec3 sat3(vec3 x){ return clamp(x, 0.0, 1.0); }
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 toLin(vec3 c){
  return mix(c / 12.92, pow(max((c + 0.055) / 1.055, 0.0), vec3(2.4)), step(0.04045, c));
}
vec3 toSrgb(vec3 c){
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`;

export const GLSL_NOISE = `
float hash12(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3){
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash21(float p){
  vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm2(vec2 p){
  float s = 0.0, a = 0.5;
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  for(int i = 0; i < 5; i++){
    s += a * vnoise(p);
    p = m * p * 2.03 + vec2(13.7, 7.1);
    a *= 0.5;
  }
  return s;
}
mat2 rot2(float a){
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}
`;
