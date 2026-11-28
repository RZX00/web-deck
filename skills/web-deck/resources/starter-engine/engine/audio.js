// engine/audio.js — Procedural Just-Intonation WebAudio Engine (Gt = 36.708 * i)
// Zero external MP3s: generates spatial reverbs, harmonic beds & physical foley in real time.

import { clamp } from "./math.js";

const F0 = 36.708; // D1 Just Intonation fundamental
const harm = (n) => F0 * n;

function makeImpulse(ctx, seconds, decay, bright = 0.5) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, decay);
      const n = Math.random() * 2 - 1;
      lp = lp * (1 - bright) + n * bright;
      data[i] = lp * env;
    }
  }
  return buf;
}

function makeNoiseBuffer(ctx, seconds = 3) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export function createAudio({ headless = false } = {}) {
  let ctx = null;
  let master = null;
  let dry = null;
  let roomSend = null;
  let hallSend = null;
  let noiseBuf = null;
  let muted = false;
  let unlocked = false;
  const beds = {};
  const clips = new Map();
  const pendingClips = new Map();

  function decodeClipData(src) {
    if (!ctx || !src) return null;
    if (typeof src === "string") {
      const idx = src.indexOf(",");
      const b64 = idx >= 0 ? src.slice(idx + 1) : src;
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return ctx.decodeAudioData(bytes.buffer.slice(0));
    }
    if (src instanceof Uint8Array) {
      return ctx.decodeAudioData(src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength));
    }
    if (src instanceof ArrayBuffer) {
      return ctx.decodeAudioData(src.slice(0));
    }
    return null;
  }

  function primeClip(name, entry) {
    if (!ctx || !entry || entry.loading || clips.has(name)) return;
    const dec = decodeClipData(entry.src);
    if (!dec) return;
    entry.loading = true;
    dec
      .then((buffer) => {
        clips.set(name, { buffer, replacesCue: !!entry.replacesCue });
      })
      .catch(() => {});
  }

  function init() {
    if (ctx || headless || typeof window === "undefined") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    noiseBuf = makeNoiseBuffer(ctx, 4);

    // Master limiter / soft saturation bus
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;

    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.72;
    master.connect(comp);
    comp.connect(ctx.destination);

    dry = ctx.createGain();
    dry.gain.value = 0.85;
    dry.connect(master);

    const roomConv = ctx.createConvolver();
    roomConv.buffer = makeImpulse(ctx, 0.55, 2.8, 0.45);
    roomSend = ctx.createGain();
    roomSend.gain.value = 0.25;
    roomSend.connect(roomConv);
    roomConv.connect(master);

    const hallConv = ctx.createConvolver();
    hallConv.buffer = makeImpulse(ctx, 4.4, 2.4, 0.28);
    hallSend = ctx.createGain();
    hallSend.gain.value = 0.42;
    hallSend.connect(hallConv);
    hallConv.connect(master);

    // Continuous harmonic beds
    beds.room = makeNoiseBed(180, 0.6, "bandpass", roomSend);
    beds.sub = makeHarmonicBed([harm(1), harm(2)], "sine", 0.35, dry);
    beds.warm = makeHarmonicBed([harm(3), harm(4), harm(6), harm(9)], "sine", 0.12, hallSend);
    beds.glass = makeHarmonicBed([harm(8), harm(10), harm(12), harm(15)], "sine", 0.07, hallSend);
    beds.tension = makeHarmonicBed([harm(5), harm(5) * 1.05946, harm(11)], "triangle", 0.05, hallSend);
    unlocked = true;
    for (const [name, entry] of pendingClips.entries()) primeClip(name, entry);
  }

  function makeNoiseBed(freq, q, type, dest) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start();
    return { gain: g, filter: f };
  }

  function makeHarmonicBed(freqs, type, baseGain, dest) {
    const g = ctx.createGain();
    g.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1800;
    lp.connect(g);
    g.connect(dest);
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = baseGain / (idx + 1);
      osc.connect(og);
      og.connect(lp);
      osc.start();
    });
    return { gain: g, filter: lp };
  }

  function unlock() {
    if (headless) return;
    if (!ctx) init();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  }

  function setBeds(levels = {}, tau = 0.6) {
    if (!unlocked || !ctx || muted) return;
    const now = ctx.currentTime;
    for (const key of Object.keys(beds)) {
      const target = clamp(levels[key] || 0, 0, 1);
      beds[key].gain.gain.setTargetAtTime(target, now, tau);
    }
  }

  function loadClip(name, src, { replacesCue = false } = {}) {
    if (!name || !src) return;
    const entry = { src, replacesCue: !!replacesCue, loading: false };
    pendingClips.set(name, entry);
    if (ctx && !headless) primeClip(name, entry);
  }

  function playClip(name, { vol = 0.7, rate = 1.0, pan = 0, send = "room" } = {}) {
    if (!unlocked || !ctx || muted) return false;
    const rec = clips.get(name);
    if (!rec?.buffer) return false;
    const src = ctx.createBufferSource();
    src.buffer = rec.buffer;
    src.playbackRate.value = clamp(rate, 0.25, 4.0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(clamp(vol, 0, 1.5), ctx.currentTime);
    let dest = g;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p);
      dest = p;
    }
    src.connect(g);
    dest.connect(dry);
    if (send === "hall") dest.connect(hallSend);
    else if (send !== "dry") dest.connect(roomSend);
    src.start(ctx.currentTime);
    return true;
  }

  function cue(name, vol = 0.5, pitchScale = 1) {
    if (!unlocked || !ctx || muted) return;
    const rec = clips.get(name);
    if (rec?.replacesCue && playClip(name, { vol, rate: pitchScale })) return;
    const now = ctx.currentTime;
    const v = clamp(vol, 0, 1);
    const ps = name === "chip" ? clamp(pitchScale, 0.4, 6.0) : clamp(pitchScale, 0.4, 2.5);

    if (name === "key") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1100 * ps, now);
      osc.frequency.exponentialRampToValueAtTime(300 * ps, now + 0.025);
      g.gain.setValueAtTime(0.11 * v, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
      osc.connect(g);
      g.connect(dry);
      g.connect(roomSend);
      osc.start(now);
      osc.stop(now + 0.032);

      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = "highpass";
      f.frequency.setValueAtTime(1900 * ps, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.06 * v, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
      src.connect(f);
      f.connect(ng);
      ng.connect(dry);
      ng.connect(roomSend);
      src.start(now);
      src.stop(now + 0.026);
    } else if (name === "beep") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(880 * ps, now);
      g.gain.setValueAtTime(0.075 * v, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(g);
      g.connect(dry);
      g.connect(roomSend);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (name === "chip") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(harm(8) * ps, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.055 * v, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(g);
      g.connect(dry);
      osc.start(now);
      osc.stop(now + 0.095);
    } else if (name === "click" || name === "snap") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime((name === "snap" ? 1180 : 640) * ps, now);
      osc.frequency.exponentialRampToValueAtTime(140 * ps, now + 0.045);
      g.gain.setValueAtTime(0.18 * v, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      osc.connect(g);
      g.connect(dry);
      g.connect(roomSend);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (name === "tap") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(920 * ps, now);
      osc.frequency.exponentialRampToValueAtTime(240 * ps, now + 0.032);
      g.gain.setValueAtTime(0.14 * v, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
      osc.connect(g);
      g.connect(dry);
      g.connect(roomSend);
      osc.start(now);
      osc.stop(now + 0.042);

      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.setValueAtTime(2400 * ps, now);
      f.Q.value = 2.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.08 * v, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
      src.connect(f);
      f.connect(ng);
      ng.connect(dry);
      src.start(now);
      src.stop(now + 0.03);
    } else if (name === "baton") {
      [harm(6), harm(9), harm(12)].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = f * ps;
        g.gain.setValueAtTime(0.001, now + idx * 0.055);
        g.gain.linearRampToValueAtTime((0.10 * v) / (idx + 1), now + idx * 0.055 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
        osc.connect(g);
        g.connect(hallSend);
        osc.start(now + idx * 0.055);
        osc.stop(now + 1.45);
      });
    } else if (name === "lock") {
      [1420, 1860].forEach((freq, idx) => {
        const t0 = now + idx * 0.032;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq * ps, t0);
        osc.frequency.exponentialRampToValueAtTime(480 * ps, t0 + 0.024);
        g.gain.setValueAtTime(0.16 * v, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.028);
        osc.connect(g);
        g.connect(dry);
        g.connect(roomSend);
        osc.start(t0);
        osc.stop(t0 + 0.032);
      });
    } else if (name === "relayOff") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(harm(2) * ps, now);
      osc.frequency.exponentialRampToValueAtTime(harm(1) * 0.9, now + 0.35);
      g.gain.setValueAtTime(0.32 * v, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.connect(g);
      g.connect(dry);
      osc.connect(roomSend);
      osc.start(now);
      osc.stop(now + 0.48);

      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.setValueAtTime(220, now + 0.06);
      f.frequency.exponentialRampToValueAtTime(980, now + 0.85);
      f.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now + 0.06);
      ng.gain.linearRampToValueAtTime(0.18 * v, now + 0.25);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      src.connect(f);
      f.connect(ng);
      ng.connect(hallSend);
      src.start(now + 0.06);
      src.stop(now + 1.2);
    } else if (name === "assemble") {
      [harm(4), harm(5), harm(6), harm(8)].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.value = f * ps;
        g.gain.setValueAtTime(0.001, now + idx * 0.08);
        g.gain.linearRampToValueAtTime((0.11 * v) / (1 + idx * 0.35), now + 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
        osc.connect(g);
        g.connect(hallSend);
        osc.start(now + idx * 0.08);
        osc.stop(now + 2.25);
      });
    } else if (name === "reject") {
      [320, 210].forEach((freq, idx) => {
        const t0 = now + idx * 0.055;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq * ps, t0);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.65 * ps, t0 + 0.048);
        g.gain.setValueAtTime(0.14 * v, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
        osc.connect(g);
        g.connect(dry);
        osc.start(t0);
        osc.stop(t0 + 0.06);
      });
    } else if (name === "delete" || name === "crack") {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.setValueAtTime(name === "crack" ? 2800 : 1200, now);
      f.Q.value = name === "crack" ? 3.5 : 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28 * v, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      src.connect(f);
      f.connect(g);
      g.connect(dry);
      g.connect(roomSend);
      src.start(now);
      src.stop(now + 0.16);
    } else if (name === "sub" || name === "gate") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(name === "gate" ? harm(2) : harm(3), now);
      osc.frequency.exponentialRampToValueAtTime(harm(1), now + 0.65);
      g.gain.setValueAtTime(0.45 * v, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      osc.connect(g);
      g.connect(dry);
      g.connect(hallSend);
      osc.start(now);
      osc.stop(now + 1.2);
    } else if (name === "chime" || name === "ping") {
      const freqs = name === "chime" ? [harm(8), harm(10), harm(12)] : [harm(12)];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = f * ps;
        g.gain.setValueAtTime((0.12 * v) / (idx + 1), now + idx * 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
        osc.connect(g);
        g.connect(hallSend);
        osc.start(now + idx * 0.04);
        osc.stop(now + 1.9);
      });
    } else if (name === "tear" || name === "whoosh") {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.setValueAtTime(name === "tear" ? 1800 : 260, now);
      f.frequency.exponentialRampToValueAtTime(name === "tear" ? 420 : 1400, now + 0.85);
      f.Q.value = name === "tear" ? 2.2 : 1.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28 * v, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      src.connect(f);
      f.connect(g);
      g.connect(dry);
      g.connect(hallSend);
      src.start(now);
      src.stop(now + 1.0);
    }
  }

  return {
    unlock,
    setBeds,
    cue,
    loadClip,
    playClip,
    toggleMute() {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.04);
      return muted;
    },
    isMuted: () => muted,
  };
}
