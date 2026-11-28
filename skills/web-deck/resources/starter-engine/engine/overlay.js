// engine/overlay.js — 1920x1080 Logical Stage, SDF SelectBox & Presenter Chrome UI

import * as THREE from "three";
import { clamp, ease, hexToRgb } from "./math.js";

export function createView() {
  const cam = new THREE.OrthographicCamera(0, 1920, 0, 1080, -10, 10);
  const view = {
    x0: 0,
    y0: 0,
    w: 1920,
    h: 1080,
    x1: 1920,
    y1: 1080,
    scale: 1,
    cam,
    resize(pxW, pxH) {
      const sc = Math.min(pxW / 1920, pxH / 1080);
      view.scale = sc;
      view.w = pxW / sc;
      view.h = pxH / sc;
      view.x0 = (1920 - view.w) / 2;
      view.y0 = (1080 - view.h) / 2;
      view.x1 = view.x0 + view.w;
      view.y1 = view.y0 + view.h;
      cam.left = view.x0;
      cam.right = view.x1;
      cam.top = view.y0;
      cam.bottom = view.y1;
      cam.updateProjectionMatrix();
    },
    toClip(x, y) {
      return [((x - view.x0) / view.w) * 2 - 1, 1 - ((y - view.y0) / view.h) * 2];
    },
    fromClip(nx, ny) {
      return [view.x0 + (nx * 0.5 + 0.5) * view.w, view.y0 + (0.5 - ny * 0.5) * view.h];
    },
  };
  return view;
}

export class Overlay {
  constructor(gfx, view) {
    this.gfx = gfx;
    this.view = view;
    this.scene = new THREE.Scene();
  }
  add(...items) {
    for (const item of items) this.scene.add(item.mesh || item);
    return items[0];
  }
  addCanvas(w, h, x = w * 0.5, y = h * 0.5, { renderOrder = 10, opacity = 1 } = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, 0);
    mesh.renderOrder = renderOrder;
    this.scene.add(mesh);
    return {
      canvas,
      ctx,
      tex,
      mat,
      mesh,
      upload() {
        tex.needsUpdate = true;
      },
    };
  }
  render(outTarget = null, clear = false) {
    for (const child of this.scene.children) {
      if (child.userData && child.userData._sync) child.userData._sync();
    }
    const r = this.gfx.r;
    r.setRenderTarget(outTarget);
    if (clear) {
      r.setClearColor(0x000000, 1);
      r.clear(true, true, false);
    }
    r.render(this.scene, this.view.cam);
  }
}

const SELECT_VS = `
precision highp float;
in vec3 position;
uniform mat4 projectionMatrix;
uniform vec4 uRect;
uniform float uRot, uPad;
out vec2 vP;
void main() {
  vec2 h = uRect.zw * 0.5 + uPad;
  vec2 q = position.xy * 2.0 * h;
  vP = q;
  float s = sin(uRot), k = cos(uRot);
  vec2 p = uRect.xy + uRect.zw * 0.5 + vec2(q.x * k - q.y * s, q.x * s + q.y * k);
  gl_Position = projectionMatrix * vec4(p, 0.0, 1.0);
}
`;

const SELECT_FS = `
precision highp float;
in vec2 vP;
out vec4 o;
uniform vec4 uRect;
uniform vec3 uC;
uniform float uA, uS, uLine, uKnob, uFill, uPx, uGlow, uDash, uT;

float sdBox(vec2 p, vec2 b) {
  vec2 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

void main() {
  vec2 h = uRect.zw * 0.5;
  float px = uPx;
  float d = abs(sdBox(vP, h));
  float line = smoothstep(uLine * 0.5 + px, uLine * 0.5 - px * 0.2, d);
  if (uDash > 0.0) {
    vec2 q = abs(vP) - h;
    float s = abs(q.x) < abs(q.y) ? vP.x : vP.y;
    line *= smoothstep(0.45, 0.55, abs(fract((s + uT * 30.0) / uDash) - 0.5) * 2.0);
  }
  vec4 c = vec4(uC, 1.0) * line;
  float fill = sdBox(vP, h) < 0.0 ? uFill : 0.0;
  c = max(c, vec4(uC * fill, fill));

  float best = 1e5;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      best = min(best, length(vP - vec2(float(x), float(y)) * h));
    }
  }
  float ky = -h.y - uS * 3.4;
  float kd = length(vP - vec2(0.0, ky));
  float stem = (abs(vP.x) < uLine * 0.5 && vP.y < -h.y && vP.y > ky) ? uKnob : 0.0;
  c = mix(c, vec4(uC, 1.0), stem * 0.9);
  best = min(best, mix(1e5, kd, step(0.5, uKnob)));

  float disc = smoothstep(uS + px, uS - px * 0.2, best);
  float inner = smoothstep(uS - uLine * 1.1 + px, uS - uLine * 1.1 - px * 0.2, best);
  c = mix(c, vec4(uC, 1.0), disc);
  c = mix(c, vec4(1.0), inner);

  float g = uGlow * exp(-min(d, best) * 0.06);
  c.rgb += uC * g;
  c.a = max(c.a, g * 0.5);
  o = c * uA;
}
`;

export class SelectBox {
  constructor({ color = "#2b5cff", handle = 8.5, line = 2.4, knob = true, glow = 0, fill = 0 } = {}) {
    this.mat = new THREE.RawShaderMaterial({
      vertexShader: SELECT_VS,
      fragmentShader: SELECT_FS,
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uRect: { value: new THREE.Vector4() },
        uC: { value: new THREE.Vector3(...hexToRgb(color)) },
        uA: { value: 0 },
        uS: { value: handle },
        uLine: { value: line },
        uKnob: { value: knob ? 1 : 0 },
        uFill: { value: fill },
        uPad: { value: 88 },
        uRot: { value: 0 },
        uPx: { value: 0.75 },
        uGlow: { value: glow },
        uDash: { value: 0 },
        uT: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 100;
    this.base = { handle, line };
    this.set(0, 0, 10, 10);
    this.alpha(0);
  }
  set(x, y, w, h, rot = 0) {
    const u = this.mat.uniforms;
    u.uRect.value.set(x, y, w, h);
    u.uRot.value = rot;
    u.uPad.value = 60 + this.base.handle * 6;
    return this;
  }
  alpha(a) {
    this.mat.uniforms.uA.value = clamp(a);
    this.mesh.visible = a > 0.002;
    return this;
  }
  size(s) {
    this.mat.uniforms.uS.value = this.base.handle * s;
    this.mat.uniforms.uLine.value = this.base.line * Math.max(0.4, s);
    return this;
  }
  color(hex) {
    this.mat.uniforms.uC.value.set(...hexToRgb(hex));
    return this;
  }
  glow(v) {
    this.mat.uniforms.uGlow.value = v;
    return this;
  }
  fill(v) {
    this.mat.uniforms.uFill.value = v;
    return this;
  }
  knob(v) {
    this.mat.uniforms.uKnob.value = v ? 1 : 0;
    return this;
  }
  dash(v, t = 0) {
    this.mat.uniforms.uDash.value = v;
    this.mat.uniforms.uT.value = t;
    return this;
  }
  appear(t) {
    const k = clamp(t);
    const s = ease.outBack(k, 2.0);
    return this.alpha(clamp(k * 3)).size(Math.max(0.01, s));
  }
  around(tb, pad = 20) {
    const b = tb.box;
    return this.set(tb.x + b.x - pad, tb.y + b.y - pad * 0.65, b.w + pad * 2, b.h + pad * 1.3);
  }
}

export function createSolidRect(color = "#ffffff") {
  const mat = new THREE.RawShaderMaterial({
    vertexShader: `
      precision highp float;
      in vec3 position;
      uniform mat4 projectionMatrix;
      uniform vec4 uRect;
      uniform float uRot;
      out vec2 vLocal;
      void main() {
        vec2 q = position.xy * uRect.zw;
        vLocal = position.xy + 0.5;
        float s = sin(uRot), k = cos(uRot);
        vec2 p = uRect.xy + uRect.zw * 0.5 + vec2(q.x * k - q.y * s, q.x * s + q.y * k);
        gl_Position = projectionMatrix * vec4(p, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      in vec2 vLocal;
      out vec4 o;
      uniform vec3 uC;
      uniform float uA, uRadius;
      uniform vec2 uSize;
      void main() {
        float a = uA;
        if (uRadius > 0.0) {
          vec2 p = (vLocal - 0.5) * uSize;
          vec2 b = uSize * 0.5 - vec2(uRadius);
          vec2 q = abs(p) - b;
          float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
          a *= smoothstep(1.0, -1.0, d);
        }
        if (a < 0.001) discard;
        o = vec4(uC * a, a);
      }
    `,
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      uRect: { value: new THREE.Vector4(0, 0, 10, 10) },
      uSize: { value: new THREE.Vector2(10, 10) },
      uC: { value: new THREE.Vector3(...hexToRgb(color)) },
      uA: { value: 1 },
      uRot: { value: 0 },
      uRadius: { value: 0 },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    mat,
    set(x, y, w, h, rot = 0, radius = 0) {
      mat.uniforms.uRect.value.set(x, y, w, h);
      mat.uniforms.uSize.value.set(w, h);
      mat.uniforms.uRot.value = rot;
      mat.uniforms.uRadius.value = radius;
      return this;
    },
    color(hex) {
      mat.uniforms.uC.value.set(...hexToRgb(hex));
      return this;
    },
    alpha(a) {
      mat.uniforms.uA.value = clamp(a);
      mesh.visible = a > 0.002;
      return this;
    },
  };
}
