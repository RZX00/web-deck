// engine/gfx.js — WebGL2 Renderer, FBO Pool + Park, 6-mip Jimenez Bloom & Single-Pass HDR Filmic Post-FX

import * as THREE from "three";
import { GLSL_FS_VS, GLSL_FS_HEADER, GLSL_COLOR, GLSL_NOISE } from "./math.js";

export function createGfx(canvas, { headless = false } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    stencil: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: headless,
  });
  renderer.autoClear = false;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.debug.checkShaderErrors = true;

  const gl = renderer.getContext();
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("EXT_color_buffer_half_float");
  gl.getExtension("OES_texture_float_linear");

  // Full-screen oversized triangle avoids diagonal helper-pixel overdraw
  const fsGeo = new THREE.BufferGeometry();
  fsGeo.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  const fsCam = new THREE.Camera();
  const targets = new Set();

  const gfx = {
    THREE,
    r: renderer,
    gl,
    W: 2,
    H: 2,
    aspect: 16 / 9,
    owner: null,

    target({
      scale = 1,
      w = 0,
      h = 0,
      samples = 0,
      depth = false,
      type = THREE.HalfFloatType,
      filter = THREE.LinearFilter,
      wrap = THREE.ClampToEdgeWrapping,
      mips = false,
    } = {}) {
      const rt = new THREE.WebGLRenderTarget(
        w || Math.max(1, Math.round(gfx.W * scale)),
        h || Math.max(1, Math.round(gfx.H * scale)),
        {
          samples,
          depthBuffer: depth,
          type,
          minFilter: mips ? THREE.LinearMipmapLinearFilter : filter,
          magFilter: filter,
          wrapS: wrap,
          wrapT: wrap,
          generateMipmaps: mips,
        },
      );
      rt._scale = scale;
      rt._fixed = !!w;
      rt._owner = gfx.owner;
      rt._parked = false;
      targets.add(rt);
      return rt;
    },

    target3D(opts = {}) {
      return gfx.target({ depth: true, ...opts });
    },

    free(rt) {
      targets.delete(rt);
      rt.dispose();
    },

    park(owner, isParked) {
      for (const rt of targets) {
        if (rt._owner === owner && !rt._fixed && rt._parked !== isParked) {
          rt._parked = isParked;
          if (isParked) {
            rt.setSize(2, 2);
          } else {
            rt.setSize(
              Math.max(1, Math.round(gfx.W * rt._scale)),
              Math.max(1, Math.round(gfx.H * rt._scale)),
            );
          }
        }
      }
    },

    resize(w, h, cssW = w, cssH = h) {
      gfx.W = Math.max(2, Math.round(w));
      gfx.H = Math.max(2, Math.round(h));
      gfx.aspect = gfx.W / gfx.H;
      renderer.setPixelRatio(1);
      renderer.setSize(gfx.W, gfx.H, false);
      for (const rt of targets) {
        if (!rt._fixed && !rt._parked) {
          rt.setSize(
            Math.max(1, Math.round(gfx.W * rt._scale)),
            Math.max(1, Math.round(gfx.H * rt._scale)),
          );
        }
      }
    },

    pass(fragBody, uniforms = {}, { blending = THREE.NoBlending, defines = {}, transparent = false } = {}) {
      const u = {
        uRes: { value: new THREE.Vector2(gfx.W, gfx.H) },
        uTime: { value: 0 },
      };
      for (const k in uniforms) {
        const val = uniforms[k];
        u[k] = val && typeof val === "object" && "value" in val ? val : { value: val };
      }
      const defStr = Object.entries(defines)
        .map(([k, v]) => `#define ${k} ${v}\n`)
        .join("");
      const material = new THREE.RawShaderMaterial({
        vertexShader: GLSL_FS_VS,
        fragmentShader: GLSL_FS_HEADER + defStr + fragBody,
        uniforms: u,
        glslVersion: THREE.GLSL3,
        depthTest: false,
        depthWrite: false,
        blending,
        transparent,
      });
      const mesh = new THREE.Mesh(fsGeo, material);
      mesh.frustumCulled = false;
      const scene = new THREE.Scene();
      scene.add(mesh);
      scene.matrixWorldAutoUpdate = false;
      return {
        u,
        material,
        render(outTarget = null, clear = false) {
          u.uRes.value.set(outTarget ? outTarget.width : gfx.W, outTarget ? outTarget.height : gfx.H);
          renderer.setRenderTarget(outTarget);
          if (clear) renderer.clear(true, false, false);
          renderer.render(scene, fsCam);
        },
        dispose() {
          material.dispose();
        },
      };
    },

    draw(scene, camera, outTarget = null, { clear = true, color = null, alpha = 1 } = {}) {
      renderer.setRenderTarget(outTarget);
      if (clear) {
        if (color !== null) renderer.setClearColor(color, alpha);
        else renderer.setClearColor(0x000000, 1);
        renderer.clear(true, true, false);
      }
      renderer.render(scene, camera);
    },

    drawSplit(sceneL, sceneR, camera, outTarget = null, splitX = 0.5, { clear = true, color = 0x000000, alpha = 1 } = {}) {
      const W = outTarget ? outTarget.width : gfx.W;
      const H = outTarget ? outTarget.height : gfx.H;
      const cut = Math.max(0, Math.min(W, Math.round(W * splitX)));
      renderer.setRenderTarget(outTarget);
      if (clear) {
        renderer.setClearColor(color, alpha);
        renderer.clear(true, true, false);
      }
      renderer.setScissorTest(true);
      try {
        if (cut > 0 && sceneL) {
          renderer.setScissor(0, 0, cut, H);
          renderer.setViewport(0, 0, W, H);
          renderer.render(sceneL, camera);
        }
        if (cut < W && sceneR) {
          renderer.setScissor(cut, 0, W - cut, H);
          renderer.setViewport(0, 0, W, H);
          renderer.render(sceneR, camera);
        }
      } finally {
        renderer.setScissorTest(false);
        renderer.setScissor(0, 0, W, H);
        renderer.setViewport(0, 0, W, H);
      }
    },

    copy(src, outTarget = null) {
      copyPass.u.tA.value = src?.texture || src;
      copyPass.render(outTarget);
    },
  };

  const copyPass = gfx.pass(`uniform sampler2D tA; void main(){ o = texture(tA, vUv); }`, { tA: null });

  // 6-mip Jimenez Bloom Pyramid
  const MIPS = 6;
  const down = [];
  const up = [];
  for (let i = 0; i < MIPS; i++) {
    const sc = 1 / (2 << i);
    down.push(gfx.target({ scale: sc }));
    up.push(gfx.target({ scale: sc }));
  }

  const downPass = gfx.pass(
    `
    uniform sampler2D tA;
    uniform vec2 uPx;
    uniform float uThr, uFirst;
    vec3 tap(vec2 d){
      vec3 c = texture(tA, vUv + d * uPx).rgb;
      c = min(max(c, 0.0), vec3(400.0));
      if (uFirst > 0.5) {
        float l = max(c.r, max(c.g, c.b));
        float k = max(0.0, l - uThr) / max(l, 1e-4);
        c *= k;
        c /= 1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722)) * 0.14;
      }
      return c;
    }
    void main(){
      vec3 c = tap(vec2(0.0)) * 0.125;
      c += (tap(vec2(-1.0,-1.0)) + tap(vec2(1.0,-1.0)) + tap(vec2(-1.0,1.0)) + tap(vec2(1.0,1.0))) * 0.125;
      c += (tap(vec2(-2.0,0.0)) + tap(vec2(2.0,0.0)) + tap(vec2(0.0,-2.0)) + tap(vec2(0.0,2.0))) * 0.0625;
      c += (tap(vec2(-2.0,-2.0)) + tap(vec2(2.0,-2.0)) + tap(vec2(-2.0,2.0)) + tap(vec2(2.0,2.0))) * 0.03125;
      o = vec4(c, 1.0);
    }
    `,
    { tA: null, uPx: new THREE.Vector2(), uThr: 1, uFirst: 0 },
  );

  const upPass = gfx.pass(
    `
    uniform sampler2D tA, tB;
    uniform vec2 uPx;
    uniform float uR;
    void main(){
      vec3 c = vec3(0.0);
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
          c += w * texture(tA, vUv + vec2(float(x), float(y)) * uPx).rgb;
        }
      }
      o = vec4(texture(tB, vUv).rgb + (c / 16.0) * uR, 1.0);
    }
    `,
    { tA: null, tB: null, uPx: new THREE.Vector2(), uR: 0.85 },
  );

  // Single-pass filmic composite: CA -> Bloom + Halation -> Exposure -> AgX/ACES -> Grade -> Vignette -> Grain -> TPDF Dither
  const postPass = gfx.pass(
    GLSL_COLOR +
      GLSL_NOISE +
      `
    uniform sampler2D tA, tB;
    uniform float uExp, uBloom, uTone, uCon, uSat, uVig, uGrain, uCA, uHal, uFade;
    uniform vec3 uLift, uGain, uFadeC;

    vec3 agx(vec3 v){
      const mat3 M = mat3(
        0.842479062253094, 0.0423282422610123, 0.0423756549057051,
        0.0784335999999992, 0.878468636469772, 0.0784336,
        0.0792237451477643, 0.0791661274605434, 0.879142973793104
      );
      v = M * v;
      v = clamp(log2(max(v, 1e-10)), -12.47393, 4.026069);
      v = (v + 12.47393) / (4.026069 + 12.47393);
      vec3 x2 = v * v, x4 = x2 * x2;
      v = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + 0.4298 * x2 + 0.1191 * v - 0.00232;
      const mat3 I = mat3(
        1.19687900512017, -0.0528968517574562, -0.0529716355144438,
        -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
        -0.0990297440797205, -0.0989611768448433, 1.15107367264116
      );
      return pow(max(I * v, 0.0), vec3(2.2));
    }

    vec3 aces(vec3 x){
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }

    void main(){
      vec2 d = vUv - 0.5;
      vec3 c;
      if (uCA > 0.0) {
        vec2 k = d * dot(d, d) * uCA;
        c = vec3(texture(tA, vUv - k).r, texture(tA, vUv).g, texture(tA, vUv + k).b);
      } else {
        c = texture(tA, vUv).rgb;
      }
      c = max(c, 0.0);
      if (uBloom > 0.0) {
        vec3 b = texture(tB, vUv).rgb;
        c += b * uBloom * vec3(1.0 + uHal * 0.35, 1.0, 1.0 - uHal * 0.35);
      }
      c *= uExp;
      if (uTone > 1.5) c = aces(c);
      else if (uTone > 0.5) c = agx(c);

      c = toSrgb(c);
      c = (c - 0.5) * uCon + 0.5;
      c = mix(vec3(luma(c)), c, uSat);
      c = c * uGain + uLift * (1.0 - c);
      c *= 1.0 - uVig * smoothstep(0.25, 1.05, length(d * vec2(uRes.x / max(uRes.y, 1.0), 1.0) * 1.1));
      c = mix(c, uFadeC, uFade);

      if (uGrain > 0.0) {
        float n = hash13(vec3(gl_FragCoord.xy, fract(uTime * 7.3) * 97.0));
        c += (n - 0.5) * uGrain * (1.0 - abs(luma(c) - 0.5));
      }

      // 1/255 TPDF dithering with pure-white immunity so daylight slides stay #ffffff
      float maxC = max(c.r, max(c.g, c.b));
      if (maxC < 0.9985) {
        float n1 = hash13(vec3(gl_FragCoord.xy, 17.13));
        float n2 = hash13(vec3(gl_FragCoord.xy, 53.79));
        c += (n1 - n2) / 255.0;
      }
      o = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
    `,
    {
      tA: null,
      tB: null,
      uExp: 1,
      uBloom: 0,
      uTone: 1,
      uCon: 1,
      uSat: 1,
      uVig: 0,
      uGrain: 0,
      uCA: 0,
      uHal: 0,
      uFade: 0,
      uLift: new THREE.Vector3(),
      uGain: new THREE.Vector3(1, 1, 1),
      uFadeC: new THREE.Vector3(),
    },
  );

  gfx.post = (srcTarget, outTarget, opts = {}) => {
    const {
      exposure = 1,
      bloom = 0,
      threshold = 1.0,
      radius = 0.85,
      tone = "agx",
      contrast = 1,
      saturation = 1,
      vignette = 0,
      grain = 0,
      ca = 0,
      halation = 0,
      lift = [0, 0, 0],
      gain = [1, 1, 1],
      fade = 0,
      fadeColor = [0, 0, 0],
      time = 0,
    } = opts;

    if (bloom > 0) {
      let cur = srcTarget;
      for (let i = 0; i < MIPS; i++) {
        downPass.u.tA.value = cur.texture;
        downPass.u.uPx.value.set(1 / cur.width, 1 / cur.height);
        downPass.u.uFirst.value = i === 0 ? 1 : 0;
        downPass.u.uThr.value = threshold;
        downPass.render(down[i]);
        cur = down[i];
      }
      let prev = down[MIPS - 1];
      for (let i = MIPS - 2; i >= 0; i--) {
        upPass.u.tA.value = prev.texture;
        upPass.u.tB.value = down[i].texture;
        upPass.u.uPx.value.set(1 / prev.width, 1 / prev.height);
        upPass.u.uR.value = radius;
        upPass.render(up[i]);
        prev = up[i];
      }
    }

    const u = postPass.u;
    u.tA.value = srcTarget.texture;
    u.tB.value = up[0].texture;
    u.uExp.value = exposure;
    u.uBloom.value = (bloom / MIPS) * 1.6;
    u.uTone.value = tone === "aces" ? 2 : tone === "agx" ? 1 : 0;
    u.uCon.value = contrast;
    u.uSat.value = saturation;
    u.uVig.value = vignette;
    u.uGrain.value = grain;
    u.uCA.value = ca;
    u.uHal.value = halation;
    u.uFade.value = fade;
    u.uLift.value.set(lift[0], lift[1], lift[2]);
    u.uGain.value.set(gain[0], gain[1], gain[2]);
    u.uFadeC.value.set(fadeColor[0], fadeColor[1], fadeColor[2]);
    u.uTime.value = time;
    postPass.render(outTarget);
  };

  return gfx;
}
