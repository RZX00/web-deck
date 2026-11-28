// engine/deck.js — Deck / Scene / Beat State Machine, HUD, Presenter UI & ?headless Bus

import * as THREE from "three";
import { createGfx } from "./gfx.js";
import { createView, Overlay, SelectBox, createSolidRect } from "./overlay.js";
import { createTextSystem, loadFonts } from "./typography.js";
import { createTransitions } from "./transitions.js";
import { createAudio } from "./audio.js";
import { clamp, ease, seg } from "./math.js";

export async function bootDeck({
  canvas,
  uiRoot,
  title = "Presentation",
  fonts = [],
  scenes = [],
  headless = false,
  variants = false,
  variantLabels = {
    a: "方案 A",
    b: "方案 B",
    toastA: "已切换至方案 A",
    toastB: "已切换至方案 B",
  },
}) {
  document.title = title;

  // Minimal dark architectural loading indicator
  const loadEl = document.createElement("div");
  loadEl.className = "load";
  loadEl.innerHTML = `<p>正在准备演说舞台…</p><div><i style="width:12%"></i></div>`;
  uiRoot.appendChild(loadEl);
  const bar = loadEl.querySelector("i");

  await loadFonts(fonts);
  bar.style.width = "38%";

  const gfx = createGfx(canvas, { headless });
  const view = createView();
  const textSys = createTextSystem(gfx, view);
  const transitions = createTransitions(gfx);
  const audio = createAudio({ headless });

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = window.innerWidth || 1920;
    const cssH = window.innerHeight || 1080;
    gfx.resize(Math.round(cssW * dpr), Math.round(cssH * dpr), cssW, cssH);
    view.resize(gfx.W, gfx.H);
    textSys.refreshAll();
  };
  resize();
  window.addEventListener("resize", resize);

  // Shared compositor targets for transitions + HUD
  const rtA = gfx.target({ type: THREE.UnsignedByteType });
  const rtB = gfx.target({ type: THREE.UnsignedByteType });

  // HUD overlay (corner telemetry counter + subtle label)
  const hudOverlay = new Overlay(gfx, view);
  const hudText = textSys.create("1", {
    x: 1864,
    y: 1038,
    size: 20,
    font: "zhMono",
    color: "#7f7f7f",
    align: "right",
    valign: "bottom",
    tracking: 0.0,
  });
  const hudLabel = textSys.create("", {
    x: 1864,
    y: 1008,
    size: 13,
    font: "zhMono",
    color: "#7f7f7f",
    align: "right",
    valign: "bottom",
    tracking: 0.04,
  });
  hudOverlay.add(hudText, hudLabel);

  // Instantiate all scenes
  const instances = [];
  for (let i = 0; i < scenes.length; i++) {
    const def = scenes[i];
    gfx.owner = def.id;
    const ctx = {
      gfx,
      view,
      THREE,
      audio,
      overlay: () => new Overlay(gfx, view),
      text: (s, o) => textSys.create(s, o),
      SelectBox,
      rect: createSolidRect,
      seg,
      ease,
      clamp,
    };
    const inst = def.create(ctx);
    instances.push({ def, inst });
    gfx.park(def.id, true);
    bar.style.width = `${Math.round(40 + ((i + 1) / scenes.length) * 52)}%`;
  }
  gfx.owner = null;

  // Optional dual-variant state ("a" | "b")
  let variant =
    typeof window !== "undefined" &&
    new URLSearchParams(location.search).get("variant")?.toLowerCase() === "b"
      ? "b"
      : "a";

  // Build state helper for a given scene/beat/time
  function buildState(sceneIdx, beatIdx, beatT, sceneT, exit = 0) {
    const def = scenes[sceneIdx];
    const beats = def.beats;
    const p = beats.map((b, idx) => {
      if (idx < beatIdx) return 1;
      if (idx > beatIdx) return 0;
      const delay = b.delay || 0;
      const dur = Math.max(0.01, b.dur || 1);
      return clamp((beatT - delay) / dur);
    });
    const at = (idx) => {
      if (idx < beatIdx) return (beats[idx].delay || 0) + (beats[idx].dur || 1) + (beats[idx].hold || 0);
      if (idx > beatIdx) return 0;
      return beatT;
    };
    return {
      sceneIndex: sceneIdx,
      sceneId: def.id,
      beat: beatIdx,
      beatCount: beats.length,
      beatT,
      t: sceneT,
      p,
      at,
      exit,
      variant,
    };
  }

  // Warmup pass so shaders compile before first click
  for (let i = 0; i < instances.length; i++) {
    gfx.park(scenes[i].id, false);
    const st = buildState(i, 0, 0.5, 0.5, 0);
    instances[i].inst.render(st, rtA);
    gfx.park(scenes[i].id, true);
  }
  bar.style.width = "100%";

  // Live deck state
  let curScene = 0;
  let curBeat = 0;
  let beatT = 0;
  let sceneT = 0;
  let activeTrans = null; // { fromIdx, fromBeat, fromBeatT, fromSceneT, toIdx, type, t, dur }
  let lastCueKey = "";
  let showNotes = false;
  let showOverview = false;
  let showHelp = false;

  function parseHash() {
    const h = (location.hash || "").replace(/^#/, "").trim();
    if (!h) return null;
    const m = /^([a-z0-9_-]+?)(?:-(\d+))?$/i.exec(h);
    if (!m) return null;
    const sIdx = scenes.findIndex((s) => s.id === m[1]);
    if (sIdx < 0) return null;
    const bIdx = m[2] ? clamp(parseInt(m[2], 10) - 1, 0, scenes[sIdx].beats.length - 1) : 0;
    return { sIdx, bIdx };
  }

  function syncHash() {
    if (headless) return;
    const target = `#${scenes[curScene].id}-${curBeat + 1}`;
    if (location.hash !== target) {
      history.replaceState(null, "", target);
    }
  }

  function enterScene(sIdx, bIdx = 0, useTrans = true, transOverride = null) {
    if (sIdx < 0 || sIdx >= scenes.length) return;
    const prevIdx = curScene;
    const prevBeat = curBeat;
    const prevBeatT = beatT;
    const prevSceneT = sceneT;

    gfx.park(scenes[sIdx].id, false);
    if (useTrans && prevIdx !== sIdx) {
      const tName = transOverride || (sIdx === prevIdx + 1 ? scenes[sIdx].enterWith || "fade" : "fade");
      const tr = transitions[tName] || transitions.fade;
      activeTrans = {
        fromIdx: prevIdx,
        fromBeat: prevBeat,
        fromBeatT: prevBeatT,
        fromSceneT: prevSceneT,
        toIdx: sIdx,
        tr,
        tName,
        t: 0,
        dur: tr.dur,
      };
      if (tName === "tear") audio.cue("tear", 0.7);
      else if (tName === "line" || tName === "portal-in") audio.cue("whoosh", 0.45);
    } else {
      if (prevIdx !== sIdx) gfx.park(scenes[prevIdx].id, true);
      activeTrans = null;
    }

    curScene = sIdx;
    curBeat = clamp(bIdx, 0, scenes[sIdx].beats.length - 1);
    beatT = 0;
    sceneT = 0;
    lastCueKey = "";
    syncHash();
    updateUI();
  }

  function nextStep() {
    audio.unlock();
    if (activeTrans) {
      // Snap transition if user clicks rapidly
      gfx.park(scenes[activeTrans.fromIdx].id, true);
      activeTrans = null;
      return;
    }
    const def = scenes[curScene];
    if (curBeat + 1 < def.beats.length) {
      curBeat++;
      beatT = 0;
      syncHash();
      updateUI();
    } else if (curScene + 1 < scenes.length) {
      enterScene(curScene + 1, 0, true);
    }
  }

  function prevStep() {
    audio.unlock();
    if (activeTrans) {
      gfx.park(scenes[activeTrans.fromIdx].id, true);
      activeTrans = null;
    }
    if (curBeat > 0) {
      curBeat--;
      const b = scenes[curScene].beats[curBeat];
      beatT = (b.delay || 0) + (b.dur || 1);
      syncHash();
      updateUI();
    } else if (curScene > 0) {
      const prevS = curScene - 1;
      const lastB = scenes[prevS].beats.length - 1;
      enterScene(prevS, lastB, true, "fade");
      const b = scenes[prevS].beats[lastB];
      beatT = (b.delay || 0) + (b.dur || 1);
    }
  }

  // Discreet top-right A/B bookend variant toggle pill (hidden in ?headless mode and auto-idle)
  let vSwitchEl = null;
  let vBtnA = null;
  let vBtnB = null;
  if (!headless && variants) {
    vSwitchEl = document.createElement("div");
    vSwitchEl.className = "vswitch";
    vSwitchEl.setAttribute("role", "group");
    vSwitchEl.setAttribute("aria-label", "首尾方案切换");
    vBtnA = document.createElement("button");
    vBtnA.type = "button";
    vBtnA.textContent = variantLabels.a || "方案 A";
    vBtnB = document.createElement("button");
    vBtnB.type = "button";
    vBtnB.textContent = variantLabels.b || "方案 B";
    vSwitchEl.append(vBtnA, vBtnB);
    uiRoot.appendChild(vSwitchEl);

    vBtnA.addEventListener("pointerdown", (e) => e.stopPropagation());
    vBtnB.addEventListener("pointerdown", (e) => e.stopPropagation());
    vBtnA.addEventListener("click", (e) => {
      e.stopPropagation();
      setVariant("a", true);
    });
    vBtnB.addEventListener("click", (e) => {
      e.stopPropagation();
      setVariant("b", true);
    });
  }

  function syncVariantUI() {
    if (!vBtnA || !vBtnB) return;
    vBtnA.setAttribute("aria-pressed", variant === "a" ? "true" : "false");
    vBtnB.setAttribute("aria-pressed", variant === "b" ? "true" : "false");
  }

  function setVariant(v, notify = false) {
    const next = String(v).toLowerCase() === "b" ? "b" : "a";
    if (next === variant) return variant;
    variant = next;
    syncVariantUI();
    if (!headless && typeof history !== "undefined") {
      const u = new URL(location.href);
      u.searchParams.set("variant", variant);
      history.replaceState(null, "", `${u.pathname}${u.search}${location.hash || ""}`);
    }
    if (notify) {
      toast(
        variant === "a"
          ? variantLabels.toastA || `已切换至 ${variantLabels.a || "方案 A"}`
          : variantLabels.toastB || `已切换至 ${variantLabels.b || "方案 B"}`,
      );
    }
    return variant;
  }
  syncVariantUI();

  // Presenter Chrome DOM
  const notesEl = document.createElement("div");
  notesEl.className = "notes";
  notesEl.hidden = true;
  uiRoot.appendChild(notesEl);

  const overEl = document.createElement("div");
  overEl.className = "over";
  overEl.hidden = true;
  uiRoot.appendChild(overEl);

  const helpEl = document.createElement("div");
  helpEl.className = "help";
  helpEl.hidden = true;
  helpEl.innerHTML = `
    <b>→ / Space / 点击</b><span>下一拍</span>
    <b>← / Backspace</b><span>上一拍</span>
    ${variants ? "<b>V</b><span>切换首尾方案 A / B</span>" : ""}
    <b>N</b><span>显隐演讲备注</span>
    <b>O</b><span>全片幕览跳转</span>
    <b>M</b><span>静音 / 开启声场</span>
    <b>?</b><span>键位说明</span>
  `;
  uiRoot.appendChild(helpEl);

  const toastEl = document.createElement("div");
  toastEl.className = "toast";
  toastEl.style.opacity = "0";
  toastEl.style.pointerEvents = "none";
  uiRoot.appendChild(toastEl);

  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.style.opacity = "0"), 1800);
  }

  function buildOverview() {
    overEl.innerHTML = "";
    scenes.forEach((sc, idx) => {
      const btn = document.createElement("button");
      btn.setAttribute("aria-current", idx === curScene ? "true" : "false");
      btn.innerHTML = `<div class="th"><span>0${idx + 1} · ${sc.id}</span></div><span>${sc.title} (${sc.beats.length} beats)</span>`;
      btn.addEventListener("click", () => {
        showOverview = false;
        overEl.hidden = true;
        enterScene(idx, 0, true, "fade");
      });
      overEl.appendChild(btn);
    });
  }

  function updateUI() {
    const sc = scenes[curScene];
    const b = sc.beats[curBeat];
    notesEl.hidden = !showNotes;
    if (showNotes) {
      notesEl.innerHTML = `
        <p>${b.note || ""}</p>
        <div class="meta">${sc.title}${variants ? ` · 方案 ${variant.toUpperCase()}` : ""}<br>第 ${curScene + 1}/${scenes.length} 幕 · 第 ${curBeat + 1}/${sc.beats.length} 拍<br>${b.page || ""}</div>
      `;
    }
    overEl.hidden = !showOverview;
    if (showOverview) buildOverview();
    helpEl.hidden = !showHelp;
  }

  // Idle cursor auto-hide (2200ms)
  let idleTimer = null;
  const wakeCursor = () => {
    document.body.classList.remove("idle");
    clearTimeout(idleTimer);
    if (!headless) {
      idleTimer = setTimeout(() => document.body.classList.add("idle"), 2200);
    }
  };
  window.addEventListener("pointermove", wakeCursor);
  wakeCursor();

  // Keyboard & Pointer controls
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown" || e.key === "Enter") {
      e.preventDefault();
      nextStep();
    } else if (e.key === "ArrowLeft" || e.key === "Backspace" || e.key === "PageUp") {
      e.preventDefault();
      prevStep();
    } else if (variants && (e.key === "v" || e.key === "V")) {
      setVariant(variant === "a" ? "b" : "a", true);
      updateUI();
    } else if (e.key === "n" || e.key === "N") {
      showNotes = !showNotes;
      updateUI();
    } else if (e.key === "o" || e.key === "O") {
      showOverview = !showOverview;
      updateUI();
    } else if (e.key === "?" || e.key === "h" || e.key === "H") {
      showHelp = !showHelp;
      updateUI();
    } else if (e.key === "m" || e.key === "M") {
      audio.unlock();
      const m = audio.toggleMute();
      toast(m ? "已静音" : "声场已开启");
    } else if (e.key === "Escape") {
      showOverview = false;
      showHelp = false;
      updateUI();
    }
  });

  let pointerDownX = 0;
  let pointerMoved = false;
  let sceneCapturedPointer = false;

  canvas.addEventListener("pointerdown", (e) => {
    audio.unlock();
    pointerDownX = e.clientX;
    pointerMoved = false;
    const active = instances[curScene].inst;
    sceneCapturedPointer = Boolean(active.onPointerDown?.(e, view, canvas));
  });

  window.addEventListener("pointermove", (e) => {
    if (Math.abs(e.clientX - pointerDownX) > 6) pointerMoved = true;
    const active = instances[curScene].inst;
    active.onPointerMove?.(e, view, canvas);
  });

  window.addEventListener("pointerup", (e) => {
    const active = instances[curScene].inst;
    active.onPointerUp?.(e, view, canvas);
    if (!sceneCapturedPointer && !pointerMoved && e.target === canvas) {
      if (e.clientX < window.innerWidth * 0.18) prevStep();
      else nextStep();
    }
    sceneCapturedPointer = false;
  });

  window.addEventListener("hashchange", () => {
    const parsed = parseHash();
    if (parsed && (parsed.sIdx !== curScene || parsed.bIdx !== curBeat)) {
      enterScene(parsed.sIdx, parsed.bIdx, false);
    }
  });

  // Render HUD on top of final screen
  function renderHud(state) {
    const sc = scenes[state.sceneIndex];
    const b = sc.beats[state.beat];
    const hud = sc.hud || {};
    const col = typeof hud.color === "function" ? hud.color(state) : hud.color || "#7f7f7f";
    const font = typeof hud.font === "function" ? hud.font(state) : hud.font || "zhMono";
    const alpha = typeof hud.alpha === "function" ? hud.alpha(state) : hud.alpha ?? 0.82;
    const label = typeof hud.label === "function" ? hud.label(state) : hud.label || "";
    const page = typeof hud.page === "function" ? hud.page(state) : b.page || "";

    hudText.style({ color: col, font });
    hudText.set(page);
    hudText.alpha = page ? alpha : 0;

    hudLabel.style({ color: col });
    hudLabel.set(label);
    hudLabel.alpha = label ? alpha * 0.55 : 0;

    hudOverlay.render(null);
  }

  function renderFrame() {
    if (activeTrans) {
      const stA = buildState(
        activeTrans.fromIdx,
        activeTrans.fromBeat,
        activeTrans.fromBeatT,
        activeTrans.fromSceneT,
        clamp(activeTrans.t / activeTrans.dur),
      );
      const stB = buildState(activeTrans.toIdx, curBeat, beatT, sceneT, 0);
      instances[activeTrans.fromIdx].inst.render(stA, rtA);
      instances[activeTrans.toIdx].inst.render(stB, rtB);
      activeTrans.tr.render({ A: rtA, B: rtB, p: clamp(activeTrans.t / activeTrans.dur), out: null });
      renderHud(activeTrans.t / activeTrans.dur < 0.5 ? stA : stB);
    } else {
      const st = buildState(curScene, curBeat, beatT, sceneT, 0);
      instances[curScene].inst.render(st, null);
      renderHud(st);

      const cueKey = `${curScene}:${curBeat}`;
      if (cueKey !== lastCueKey) {
        lastCueKey = cueKey;
        instances[curScene].inst.onBeatEnter?.(curBeat, audio);
      }
      instances[curScene].inst.updateAudio?.(st, audio);
    }
  }

  // Initial route
  const initial = parseHash();
  enterScene(initial ? initial.sIdx : 0, initial ? initial.bIdx : 0, false);

  loadEl.remove();

  // Expose deterministic headless control bus
  window.__DECK = {
    getManifest() {
      return scenes.map((sc) => ({
        id: sc.id,
        title: sc.title,
        enterWith: sc.enterWith || "fade",
        beats: sc.beats.map((b, idx) => ({
          index: idx + 1,
          delay: b.delay || 0,
          dur: b.dur || 1,
          hold: b.hold || 0,
          page: b.page || "",
          note: b.note || "",
          allowBlank: Boolean(b.allowBlank),
        })),
      }));
    },
    setVariant(v) {
      return setVariant(v, false);
    },
    getVariant() {
      return variant;
    },
    seek(sceneId, beat1Based = 1, localBeatTime = null, extra = {}) {
      const sIdx = typeof sceneId === "number" ? sceneId : scenes.findIndex((s) => s.id === sceneId);
      if (sIdx < 0) throw new Error(`Unknown scene: ${sceneId}`);
      if (extra && extra.variant) setVariant(extra.variant, false);
      for (let i = 0; i < scenes.length; i++) gfx.park(scenes[i].id, i !== sIdx);
      activeTrans = null;
      curScene = sIdx;
      curBeat = clamp(beat1Based - 1, 0, scenes[sIdx].beats.length - 1);
      const b = scenes[sIdx].beats[curBeat];
      beatT = localBeatTime !== null ? localBeatTime : (b.delay || 0) + (b.dur || 1) + 0.35;
      sceneT = beatT + curBeat * 4;
      if (extra && instances[sIdx].inst.setDebugState) {
        instances[sIdx].inst.setDebugState(extra);
      }
      renderFrame();
    },
    trans(fromId, toId, p = 0.5, transName = null) {
      const fIdx = scenes.findIndex((s) => s.id === fromId);
      const tIdx = scenes.findIndex((s) => s.id === toId);
      if (fIdx < 0 || tIdx < 0) throw new Error(`Invalid transition ${fromId} -> ${toId}`);
      for (let i = 0; i < scenes.length; i++) gfx.park(scenes[i].id, i !== fIdx && i !== tIdx);
      const lastB = scenes[fIdx].beats.length - 1;
      const bA = scenes[fIdx].beats[lastB];
      const bB = scenes[tIdx].beats[0];
      const stA = buildState(fIdx, lastB, (bA.delay || 0) + (bA.dur || 1) + 0.5, 10, p);
      const stB = buildState(tIdx, 0, 0.25, 0.25, 0);
      instances[fIdx].inst.render(stA, rtA);
      instances[tIdx].inst.render(stB, rtB);
      const tr = transitions[transName || scenes[tIdx].enterWith || "fade"] || transitions.fade;
      tr.render({ A: rtA, B: rtB, p: clamp(p), out: null });
      renderHud(p < 0.5 ? stA : stB);
    },
    ready: true,
  };

  if (headless) {
    renderFrame();
    return window.__DECK;
  }

  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (activeTrans) {
      activeTrans.t += dt;
      if (activeTrans.t >= activeTrans.dur) {
        gfx.park(scenes[activeTrans.fromIdx].id, true);
        activeTrans = null;
      }
    } else {
      beatT += dt;
      sceneT += dt;
    }
    renderFrame();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  return window.__DECK;
}
