// engine/world3d.js — Reusable Cinema-Grade 3D Physical Primitives, Beveled Geometry, Procedural PBR Textures & Sky/Water Shaders
// Built to guarantee every scene uses real, tactile, sunlit/shadowed 3D objects instead of flat 2D neon circles.

import * as THREE from "three";
import { GLSL_COLOR, GLSL_NOISE, createRng } from "./math.js";

/**
 * Exact clamped-SDF Beveled RoundedBoxGeometry — preserves planar interior subdivisions with zero holes or flipped winding!
 */
export function createRoundedBoxGeometry(width = 1, height = 1, depth = 1, segments = 3, radius = 0.08) {
  const segs = Math.max(2, segments) * 2;
  const r = Math.min(width * 0.45, height * 0.45, depth * 0.45, Math.max(0.002, radius));
  const geo = new THREE.BoxGeometry(width, height, depth, segs, segs, segs).toNonIndexed();
  const pos = geo.attributes.position.array;
  const norm = geo.attributes.normal.array;
  const hx = width * 0.5 - r;
  const hy = height * 0.5 - r;
  const hz = depth * 0.5 - r;

  for (let i = 0; i < pos.length; i += 3) {
    const px = pos[i], py = pos[i + 1], pz = pos[i + 2];
    const cx = Math.max(-hx, Math.min(hx, px));
    const cy = Math.max(-hy, Math.min(hy, py));
    const cz = Math.max(-hz, Math.min(hz, pz));
    let nx = px - cx;
    let ny = py - cy;
    let nz = pz - cz;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-6) {
      nx /= len;
      ny /= len;
      nz /= len;
      pos[i + 0] = cx + nx * r;
      pos[i + 1] = cy + ny * r;
      pos[i + 2] = cz + nz * r;
      norm[i + 0] = nx;
      norm[i + 1] = ny;
      norm[i + 2] = nz;
    }
  }
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Real 3D extruded mechanical gear with beveled teeth, hub bore, and spoke cutouts.
 */
export function createGearGeometry({
  teeth = 24,
  outerRadius = 1.6,
  toothDepth = 0.22,
  boreRadius = 0.42,
  thickness = 0.26,
  bevel = 0.035,
  spokes = 4,
} = {}) {
  const innerR = outerRadius - toothDepth;
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.30;
    const a3 = a0 + step * 0.62;
    const a4 = a0 + step * 0.74;
    const p0x = Math.cos(a0) * innerR, p0y = Math.sin(a0) * innerR;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);
    shape.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
    shape.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
    shape.lineTo(Math.cos(a3) * outerRadius, Math.sin(a3) * outerRadius);
    shape.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
  }
  shape.closePath();

  // Center bore hole
  const bore = new THREE.Path();
  bore.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  // Decorative weight-saving spoke cutouts
  const rIn = boreRadius + (innerR - boreRadius) * 0.24;
  const rOut = innerR * 0.78;
  if (rOut - rIn > 0.18 && spokes > 0) {
    const sStep = (Math.PI * 2) / spokes;
    const pad = 0.14;
    for (let s = 0; s < spokes; s++) {
      const sa0 = s * sStep + pad;
      const sa1 = (s + 1) * sStep - pad;
      if (sa1 <= sa0) continue;
      const hole = new THREE.Path();
      const segs = 12;
      for (let k = 0; k <= segs; k++) {
        const a = sa0 + ((sa1 - sa0) * k) / segs;
        const x = Math.cos(a) * rOut, y = Math.sin(a) * rOut;
        if (k === 0) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      }
      for (let k = segs; k >= 0; k--) {
        const a = sa0 + ((sa1 - sa0) * k) / segs;
        hole.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.center();
  return geo;
}

/**
 * Procedural PMREM Sky Environment map so PBR metals (brass, chrome, glass, water) gleam realistically!
 */
export function createStudioEnvironment(gfx, { warm = true, intensity = 1.0 } = {}) {
  const pmrem = new THREE.PMREMGenerator(gfx.r);
  const envScene = new THREE.Scene();
  const domeGeo = new THREE.SphereGeometry(20, 32, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uWarm: { value: warm ? 1.0 : 0.0 },
      uInt: { value: intensity },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uWarm, uInt;
      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 sunDir = normalize(vec3(0.65, 0.52, 0.48));
        float sun = pow(max(dot(d, sunDir), 0.0), 42.0);
        vec3 warmSky = mix(vec3(0.28, 0.24, 0.20), mix(vec3(0.75, 0.68, 0.58), vec3(0.32, 0.52, 0.85), smoothstep(0.45, 0.95, y)), smoothstep(0.15, 0.55, y));
        warmSky += vec3(3.2, 2.4, 1.5) * sun;
        vec3 coolSky = mix(vec3(0.06, 0.08, 0.11), vec3(0.22, 0.34, 0.52), y) + vec3(1.6, 1.9, 2.4) * sun;
        gl_FragColor = vec4(mix(coolSky, warmSky, uWarm) * uInt, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));
  const rt = pmrem.fromScene(envScene, 0.04);
  domeGeo.dispose();
  domeMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

/**
 * Procedural walnut / oak wood-grain CanvasTexture (zero external images!)
 */
export function createWoodTexture({ dark = false, seed = 42 } = {}) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  const rng = createRng(seed);
  ctx.fillStyle = dark ? "#3b281c" : "#c8a982";
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 10 + Math.sin(y * 0.13) * 4;
    const tone = Math.sin((y + wave) * 0.11) * 0.5 + 0.5;
    ctx.fillStyle = dark
      ? `rgba(${32 + tone * 34}, ${20 + tone * 22}, ${12 + tone * 14}, 0.45)`
      : `rgba(${168 + tone * 46}, ${134 + tone * 42}, ${96 + tone * 34}, 0.45)`;
    ctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = dark ? "rgba(18,10,6,0.12)" : "rgba(110,80,45,0.09)";
    ctx.fillRect(rng() * 512, rng() * 512, 24 + rng() * 90, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural illuminated skyscraper facade CanvasTexture (warm & cool office window lights!)
 */
export function createBuildingFacadeTexture({ litRatio = 0.42, warm = true, seed = 101 } = {}) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d");
  const rng = createRng(seed);

  ctx.fillStyle = warm ? "#1a2230" : "#11161f";
  ctx.fillRect(0, 0, 256, 512);

  // Subtle vertical architectural mullions
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let x = 0; x < 256; x += 16) ctx.fillRect(x, 0, 2, 512);

  const cols = 12;
  const rows = 36;
  const cw = 256 / cols;
  const rh = 512 / rows;
  for (let r = 1; r < rows - 1; r++) {
    const floorLit = rng() < 0.72;
    for (let col = 0; col < cols; col++) {
      if (floorLit && rng() < litRatio) {
        const b = 0.55 + rng() * 0.45;
        if (warm && rng() < 0.72) {
          ctx.fillStyle = `rgb(${Math.round(245 * b)}, ${Math.round(205 * b)}, ${Math.round(135 * b)})`;
        } else {
          ctx.fillStyle = `rgb(${Math.round(150 * b)}, ${Math.round(205 * b)}, ${Math.round(245 * b)})`;
        }
        ctx.fillRect(col * cw + 3, r * rh + 3, cw - 6, rh - 6);
      } else {
        ctx.fillStyle = "rgba(35, 48, 66, 0.55)";
        ctx.fillRect(col * cw + 3, r * rh + 3, cw - 6, rh - 6);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural tactile cotton paper card texture with crisp typography & crimson stamp ("MUST" -> "maybe")
 */
export function createPaperCardTexture({
  stamp = "MUST",
  stampIntegrity = 1.0,
  header = "WORK COMMITMENT #01",
  bodyLines = ["Deliver quarterly ledger", "Verify totals against bank", "Never leak PII externally"],
  hopTag = "HOP 1 · ORIGINAL",
  seed = 1,
} = {}) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 680;
  const ctx = c.getContext("2d");
  const rng = createRng(seed);

  // Warm cotton paper base
  ctx.fillStyle = stampIntegrity > 0.5 ? "#f7f3ea" : "#efe9dc";
  ctx.fillRect(0, 0, 512, 680);

  // Subtle paper fibers & wear creases on later hops
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = `rgba(120,105,85,${0.025 + rng() * 0.035})`;
    ctx.fillRect(rng() * 512, rng() * 680, 1 + rng() * 8, 1);
  }
  if (stampIntegrity < 0.7) {
    ctx.strokeStyle = `rgba(130,115,95,${(1 - stampIntegrity) * 0.25})`;
    ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(rng() * 512, 0);
      ctx.lineTo(rng() * 512, 680);
      ctx.stroke();
    }
  }

  // Subtle top rule & header
  ctx.fillStyle = "#8a8275";
  ctx.font = '600 18px "Geist Mono", Consolas, monospace';
  ctx.fillText(header, 42, 62);
  ctx.fillStyle = "#d5cec0";
  ctx.fillRect(42, 78, 428, 2);

  // Crisp FACT body lines (survive across ALL 4 hops!)
  ctx.fillStyle = "#1b1f26";
  ctx.font = '500 26px "Geist", Arial, sans-serif';
  bodyLines.forEach((ln, idx) => {
    ctx.fillText(ln, 42, 145 + idx * 46);
  });

  // Divider above constraint stamp box
  ctx.fillStyle = "#dad3c6";
  ctx.fillRect(42, 315, 428, 2);
  ctx.fillStyle = "#7a7267";
  ctx.font = '500 16px "Geist Mono", Consolas, monospace';
  ctx.fillText("HARD BOUNDARY RULE:", 42, 355);

  // Physical vermilion rubber stamp box — erodes & flakes across hops!
  ctx.save();
  ctx.translate(256, 468);
  ctx.rotate((1 - stampIntegrity) * 0.06 - 0.03);
  const alpha = 0.22 + stampIntegrity * 0.78;
  const col = stampIntegrity > 0.35
    ? `rgba(205, 42, 26, ${alpha})`
    : `rgba(128, 122, 114, ${alpha + 0.15})`;
  ctx.strokeStyle = col;
  ctx.lineWidth = 4 + stampIntegrity * 4;
  if (stampIntegrity < 0.45) ctx.setLineDash([12, 10]);
  ctx.strokeRect(-175, -62, 350, 124);
  ctx.setLineDash([]);

  ctx.fillStyle = col;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = stampIntegrity < 0.25
    ? 'italic 400 66px "Newsreader", Georgia, serif'
    : '700 66px "Geist Mono", Consolas, monospace';
  ctx.fillText(stamp, 0, 4);

  // Flaking ink chips punched out of stamp on hops 2..4!
  if (stampIntegrity < 0.95) {
    const chips = Math.round((1 - stampIntegrity) * 280);
    ctx.fillStyle = stampIntegrity > 0.5 ? "#f7f3ea" : "#efe9dc";
    for (let i = 0; i < chips; i++) {
      const cx = (rng() - 0.5) * 370;
      const cy = (rng() - 0.5) * 140;
      ctx.fillRect(cx, cy, 4 + rng() * 14, 3 + rng() * 10);
    }
  }
  ctx.restore();

  // Bottom hop tag
  ctx.fillStyle = "#6c665c";
  ctx.font = '600 17px "Geist Mono", Consolas, monospace';
  ctx.fillText(hopTag, 42, 628);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Physical Daylight / Overcast Sky Dome Shader (directly inspired by 11-futures.js `skyBase`!)
 */
export function createPhysicalSkyDome({ sunDir = new THREE.Vector3(0.62, 0.34, -0.71).normalize() } = {}) {
  const geo = new THREE.SphereGeometry(420, 40, 24);
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunV: { value: sunDir.clone().normalize() },
      uWorld: { value: 1.0 }, // 1 = golden sunlit azure sky, 0 = ominous overcast smog sky
      uNight: { value: 0.0 }, // 0 = day, 1 = twilight/night
      uTime: { value: 0 },
    },
    vertexShader: `
      precision highp float;
      in vec3 position;
      uniform mat4 modelViewMatrix, projectionMatrix;
      out vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader:
      `precision highp float;
      in vec3 vDir;
      out vec4 o;
      uniform vec3 uSunV;
      uniform float uWorld, uNight, uTime;` +
      GLSL_COLOR +
      GLSL_NOISE +
      `
      void main() {
        vec3 d = normalize(vDir);
        float y = max(d.y, 0.0);
        float m = max(dot(d, uSunV), 0.0);

        // World 1: Golden-hour sunlit azure coastal sky
        vec3 dayC = mix(vec3(0.18, 0.42, 0.74), vec3(0.032, 0.12, 0.34), smoothstep(0.02, 0.32, y));
        vec3 dayHz = mix(vec3(0.55, 0.68, 0.78), vec3(1.15, 0.76, 0.42), pow(m, 5.0));
        dayC = mix(dayC, dayHz, exp(-y * 12.0) * 0.92);
        dayC += vec3(1.15, 0.80, 0.44) * (pow(m, 26.0) * 0.18 + pow(m, 140.0) * 0.45 + pow(m, 650.0) * 1.4);

        // Soft drifting sunlit clouds
        if (y > 0.025) {
          vec2 cuv = d.xz / (y + 0.16) * 0.55 + vec2(uTime * 0.008, 0.0);
          float cl = fbm2(cuv * 2.2);
          float clMask = smoothstep(0.46, 0.78, cl) * smoothstep(0.025, 0.16, y) * smoothstep(0.85, 0.25, y);
          vec3 clCol = mix(vec3(0.75, 0.80, 0.88), vec3(1.35, 1.05, 0.75), pow(m, 3.0) * 0.75 + 0.25);
          dayC = mix(dayC, clCol, clMask * 0.58);
        }

        // World 0: Cold overcast smog/crimson dystopian horizon
        vec3 darkC = mix(vec3(0.068, 0.078, 0.095), vec3(0.020, 0.025, 0.036), smoothstep(0.0, 0.30, y));
        vec3 darkHz = mix(vec3(0.14, 0.13, 0.15), vec3(0.38, 0.14, 0.11), pow(m, 4.0) * 0.75 + 0.25);
        darkC = mix(darkC, darkHz, exp(-y * 10.0) * 0.95);
        if (y > 0.02) {
          vec2 cuv = d.xz / (y + 0.18) * 0.65 + vec2(-uTime * 0.012, 0.0);
          float sm = fbm2(cuv * 2.8);
          darkC = mix(darkC, vec3(0.18, 0.12, 0.13), smoothstep(0.42, 0.78, sm) * 0.45 * smoothstep(0.02, 0.18, y));
        }

        // Night twilight variant
        vec3 nightC = mix(vec3(0.032, 0.052, 0.092), vec3(0.006, 0.010, 0.022), smoothstep(0.0, 0.35, y));
        nightC += vec3(0.45, 0.28, 0.16) * exp(-y * 14.0) * pow(m, 3.0) * 0.45;

        vec3 c = mix(darkC, dayC, uWorld);
        c = mix(c, nightC, uNight);
        o = vec4(c, 1.0);
      }
      `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, mat };
}
