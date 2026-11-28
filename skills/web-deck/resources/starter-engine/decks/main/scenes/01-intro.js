// decks/main/scenes/01-intro.js — Minimal Starter Scene (Beveled 3D + gfx.drawSplit + Canvas Badge + SFX)
import { createRoundedBoxGeometry } from "../../../engine/world3d.js";

export default {
  id: "intro",
  title: "Web Deck Starter",
  enterWith: "fade",
  hud: {
    page: (st) => `${st.beat + 1} / ${st.beatCount}`,
    label: "STARTER",
    color: (st) => (st.beat === 0 ? "#4c5563" : "#b8c7dc"),
  },
  beats: [
    {
      delay: 0.0,
      dur: 2.8,
      hold: 1.5,
      note: "开场：用触感真实的物理倒角体确立空间锚点，保留左上角宁静标题区。",
    },
    {
      delay: 0.0,
      dur: 3.2,
      hold: 1.8,
      note: "对照：拖拽或观察分屏线，体验同一个三维主体在日光与结构线框媒介之间的切换。",
    },
  ],
  create(ctx) {
    const { gfx, THREE, text, overlay, clamp, ease } = ctx;
    const hdr = gfx.target3D();
    const cam = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 80);

    // Warm daylight scene (left / Beat 1)
    const sceneLight = new THREE.Scene();
    sceneLight.background = new THREE.Color("#ece8df");
    const lAmbient = new THREE.HemisphereLight("#ffffff", "#b8aa96", 1.15);
    const lKey = new THREE.DirectionalLight("#fff4df", 2.2);
    lKey.position.set(4.5, 6.2, 4.0);
    sceneLight.add(lAmbient, lKey);

    const plinthGeo = createRoundedBoxGeometry(2.4, 1.35, 1.6, 4, 0.14);
    const plinthLight = new THREE.Mesh(
      plinthGeo,
      new THREE.MeshStandardMaterial({ color: "#d8cfc1", roughness: 0.48, metalness: 0.06 }),
    );
    const orbGeo = new THREE.SphereGeometry(0.38, 32, 24);
    const orbLight = new THREE.Mesh(
      orbGeo,
      new THREE.MeshStandardMaterial({ color: "#d85a3a", roughness: 0.28, metalness: 0.12 }),
    );
    orbLight.position.set(0.65, 0.96, 0.25);
    sceneLight.add(plinthLight, orbLight);

    // Deep studio slate wireframe scene (right in Beat 2)
    const sceneDark = new THREE.Scene();
    sceneDark.background = new THREE.Color("#0e1726");
    const dAmbient = new THREE.HemisphereLight("#8cb8ff", "#09101d", 1.1);
    const dKey = new THREE.DirectionalLight("#5cd6ff", 2.1);
    dKey.position.set(4.5, 6.2, 4.0);
    sceneDark.add(dAmbient, dKey);

    const plinthDark = new THREE.Mesh(
      plinthGeo,
      new THREE.MeshStandardMaterial({
        color: "#15253d",
        roughness: 0.35,
        metalness: 0.45,
        emissive: "#0d2b45",
        emissiveIntensity: 0.65,
      }),
    );
    const wire = new THREE.LineSegments(
      new THREE.WireframeGeometry(plinthGeo),
      new THREE.LineBasicMaterial({ color: "#5cd6ff", transparent: true, opacity: 0.42 }),
    );
    const orbDark = new THREE.Mesh(
      orbGeo,
      new THREE.MeshStandardMaterial({ color: "#5cd6ff", roughness: 0.2, metalness: 0.5, emissive: "#1a6891" }),
    );
    orbDark.position.copy(orbLight.position);
    sceneDark.add(plinthDark, wire, orbDark);

    // 2D typography & canvas corner badge overlay
    const ov = overlay();
    const title = text("Web Deck", {
      x: 112,
      y: 120,
      size: 64,
      font: "zhDisplay",
      color: "#1a202c",
    });
    const sub = text("单文件离线 WebGL2 交互演说脚手架", {
      x: 114,
      y: 204,
      size: 24,
      font: "zhText",
      color: "#4a5568",
    });
    const badge = ov.addCanvas(280, 44, 252, 272);
    const bctx = badge.ctx;
    bctx.fillStyle = "rgba(26, 32, 44, 0.08)";
    bctx.fillRect(0, 0, 280, 44);
    bctx.fillStyle = "#d85a3a";
    bctx.fillRect(0, 0, 5, 44);
    bctx.fillStyle = "#2d3748";
    bctx.font = '600 15px "Geist Mono", Consolas, monospace';
    bctx.fillText("MEDIUM · SPLIT · AUDIO", 18, 27);
    badge.upload();

    const splitLine = ctx.rect("#ffffff");
    ov.add(title, sub, splitLine);

    let dragSplitX = null;
    let dragging = false;

    return {
      onBeatEnter(beatIdx, audio) {
        if (beatIdx === 0) {
          audio.setBeds({ room: 0.08, warm: 0.14 });
          if (!audio.playClip("paper", { vol: 0.55 })) audio.cue("tap", 0.5);
        } else {
          audio.setBeds({ room: 0.04, warm: 0.18, glass: 0.08 });
          if (!audio.playClip("click", { vol: 0.6 })) audio.cue("click", 0.6);
        }
      },
      onPointerDown(e, view, canvas) {
        if (e.target !== canvas) return false;
        dragging = true;
        dragSplitX = clamp(e.clientX / (window.innerWidth || 1920), 0.12, 0.88);
        return true;
      },
      onPointerMove(e) {
        if (!dragging) return;
        dragSplitX = clamp(e.clientX / (window.innerWidth || 1920), 0.12, 0.88);
      },
      onPointerUp() {
        dragging = false;
      },
      render(st, outTarget) {
        cam.aspect = gfx.aspect;
        cam.updateProjectionMatrix();

        const rotY = 0.52 + st.t * 0.22;
        plinthLight.rotation.y = rotY;
        plinthDark.rotation.y = rotY;
        wire.rotation.y = rotY;

        const rOrb = 0.85;
        orbLight.position.set(Math.cos(rotY) * rOrb, 0.96 + Math.sin(st.t * 1.6) * 0.08, Math.sin(rotY) * rOrb);
        orbDark.position.copy(orbLight.position);

        const push = ease.outCubic(st.p[0]);
        cam.position.set(2.8 - push * 0.35, 2.25, 5.4 - st.p[1] * 0.45);
        cam.lookAt(-0.15, 0.25, 0);

        if (st.beat === 0) {
          gfx.draw(sceneLight, cam, hdr, { clear: true });
          gfx.post(hdr, outTarget, { tone: "agx", exposure: 1.04, vignette: 0.14 });
          splitLine.alpha(0);
          title.style({ color: "#1a202c" });
          title.alpha = clamp(0.2 + st.p[0] * 0.8);
          sub.style({ color: "#4a5568" });
          sub.alpha = clamp(0.15 + st.p[0] * 0.85);
          badge.mat.opacity = clamp(0.15 + st.p[0] * 0.85);
        } else {
          const splitX = dragSplitX ?? 0.32 + ease.inOutCubic(st.p[1]) * 0.34;
          gfx.drawSplit(sceneLight, sceneDark, cam, hdr, splitX, { clear: true });
          gfx.post(hdr, outTarget, { tone: "agx", exposure: 1.05, bloom: 0.12, vignette: 0.16 });
          const dividerPx = splitX * 1920;
          splitLine.set(dividerPx - 1.5, 0, 3, 1080).alpha(0.75);
          const lightSide = dividerPx > 520;
          title.style({ color: lightSide ? "#1a202c" : "#f2f6fc" });
          title.alpha = 1;
          sub.style({ color: lightSide ? "#4a5568" : "#9bb4d4" });
          sub.alpha = 1;
          badge.mat.opacity = 1;
        }
        ov.render(outTarget);
      },
    };
  },
};
