import { useSyncExternalStore } from "react";
import type { DialTick } from "./console";

/**
 * The dial's mechanical sounds. Nothing is downloaded: every click is computed once, in the
 * browser, from filtered noise and a handful of decaying tones, then played back from memory.
 *
 *   tick     a light click for every tenth of a stop that passes the lens
 *   detent   the heavier clack as the drum drops into a project
 *   grab     fingers landing on the drum
 *   release  letting go
 *
 * Browsers only allow sound after the visitor has clicked, tapped or pressed a key on the page.
 */

export type DialSoundName = DialTick | "grab" | "release";

const STORE_KEY = "tm-sound";
const TICK_GAP_MS = 28;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- building blocks

/** Small seeded random generator, so every visitor hears the same set of clicks. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function filter(x: Float32Array, sr: number, kind: "high" | "low", freq: number): Float32Array {
  const w = (TAU * Math.min(freq, sr * 0.45)) / sr;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * 0.707);
  const b1 = kind === "high" ? -(1 + cos) : 1 - cos;
  const b0 = Math.abs(b1) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v;
    y[i] = v;
  }
  return y;
}

/** A burst of noise between two frequencies that dies away in `decay` seconds. */
function burst(len: number, sr: number, rand: () => number, from: number, to: number, decay: number, attack = 0.00008): Float32Array {
  const white = new Float32Array(len);
  for (let i = 0; i < len; i++) white[i] = rand() * 2 - 1;
  const x = filter(filter(white, sr, "high", from), sr, "low", to);
  const rise = Math.max(1, Math.round(attack * sr));
  const k = Math.exp(-1 / (decay * sr));
  let env = 1;
  for (let i = 0; i < len; i++) {
    x[i] *= env * (i < rise ? (i + 1) / rise : 1);
    env *= k;
  }
  return x;
}

/** Ringing tones, each [frequency, decay seconds, weight]: the "metal" in a click. */
function ring(len: number, sr: number, modes: number[][], rand: () => number, attack = 0.00012): Float32Array {
  const x = new Float32Array(len);
  for (const [freq, decay, weight] of modes) {
    const phase = rand() * 0.9;
    const step = (TAU * freq) / sr;
    const k = Math.exp(-1 / (decay * sr));
    let amp = Math.sqrt(weight / decay);
    for (let i = 0; i < len; i++) {
      x[i] += amp * Math.sin(step * i + phase);
      amp *= k;
    }
  }
  const rise = Math.max(2, Math.round(attack * sr));
  for (let i = 0; i < rise && i < len; i++) x[i] *= i / rise;
  return x;
}

/** A low knock whose pitch falls from f0 to f1. */
function thump(len: number, sr: number, f0: number, f1: number, decay: number, attack: number): Float32Array {
  const x = new Float32Array(len);
  const rise = Math.max(2, Math.round(attack * sr));
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    phase += (TAU * (f1 + (f0 - f1) * Math.exp(-t / (decay * 0.7)))) / sr;
    x[i] = Math.sin(phase) * Math.exp(-t / decay) * (i < rise ? 0.5 - 0.5 * Math.cos((Math.PI * i) / rise) : 1);
  }
  return x;
}

/** Adds layers together so that each one carries the given share of the total energy. */
function mix(len: number, layers: [Float32Array, number][]): Float32Array {
  const out = new Float32Array(len);
  for (const [layer, share] of layers) {
    let energy = 1e-20;
    for (let i = 0; i < layer.length; i++) energy += layer[i] * layer[i];
    const gain = Math.sqrt(share / energy);
    for (let i = 0; i < len && i < layer.length; i++) out[i] += layer[i] * gain;
  }
  return out;
}

/** Gives a mono click a little width, fades its tail and sets its loudness (in dB). */
function finish(ctx: AudioContext, x: Float32Array, level: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const n = x.length;
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const d1 = Math.round(0.0009 * sr);
  const d2 = Math.round(0.0023 * sr);
  for (let i = 0; i < n; i++) {
    const side = 0.13 * (i >= d1 ? x[i - d1] : 0) - 0.1 * (i >= d2 ? x[i - d2] : 0);
    left[i] = x[i] + side;
    right[i] = x[i] - side;
  }
  const fade = Math.round(n * 0.5);
  let energy = 1e-20;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const f = i >= n - fade ? 0.5 + 0.5 * Math.cos((Math.PI * (i - (n - fade))) / fade) : 1;
    left[i] *= f;
    right[i] *= f;
    energy += left[i] * left[i] + right[i] * right[i];
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  // Loudness is measured the way broadcast meters do it: energy over a 0.4 second window.
  const now = -0.691 + 10 * Math.log10(energy / (0.4 * sr));
  let gain = Math.pow(10, (level - now) / 20);
  if (peak * gain > 0.88) gain = 0.88 / peak;
  for (let i = 0; i < n; i++) { left[i] *= gain; right[i] *= gain; }
  const buf = ctx.createBuffer(2, n, sr);
  buf.getChannelData(0).set(left);
  buf.getChannelData(1).set(right);
  return buf;
}

// ---------------------------------------------------------------- the four sounds

const DETENT_TONES = [
  [372, 548, 815, 1170, 1630, 2280, 3090, 4260, 5580],
  [398, 605, 880, 1260, 1760, 2440, 3310, 4520, 5900],
  [356, 522, 772, 1105, 1540, 2160, 2930, 4050, 5320],
  [415, 630, 930, 1335, 1850, 2570, 3480, 4720],
];
const DETENT_WEIGHTS = [0.13, 0.13, 0.13, 0.12, 0.12, 0.11, 0.1, 0.09, 0.07];

function makeTick(ctx: AudioContext, v: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const rand = rng(29124 + v * 613);
  const n = Math.round(0.02 * sr);
  const f = 830 + 50 * v + 30 * rand();
  const x = mix(n, [
    [burst(n, sr, rand, 800, 3000, 0.0004), 0.08],
    [burst(n, sr, rand, 900, 2600, 0.003, 0.0002), 0.22],
    [ring(n, sr, [[f, 0.003, 1], [f * 1.31, 0.003, 0.9], [f * 1.74, 0.003, 0.8]], rand), 0.58],
    [ring(n, sr, [[f * 2.4, 0.003, 1]], rand), 0.08],
    [ring(n, sr, [[4300 + 90 * v, 0.003, 1]], rand), 0.04],
  ]);
  return finish(ctx, x, -41.6 + ((v * 5) % 8) * 0.17);
}

function makeDetent(ctx: AudioContext, v: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const rand = rng(54142 + v * 977);
  const n = Math.round(0.14 * sr);
  const modes = DETENT_TONES[v].map((f, i) => [f, 0.012 * Math.pow(400 / f, 0.03) * (0.9 + 0.2 * rand()), DETENT_WEIGHTS[i] * (0.85 + 0.3 * rand())]);
  const x = mix(n, [
    [burst(n, sr, rand, 2000, 8000, 0.0008), 0.05],
    [ring(n, sr, modes, rand), 0.83],
    [thump(n, sr, 190 - v * 8, 118 + v * 9, 0.009, 0.0012), 0.12],
  ]);
  return finish(ctx, x, -23 + [0, -0.6, 0.5, -0.3][v]);
}

function makeGrab(ctx: AudioContext, v: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const rand = rng(25259 + v * 331);
  const n = Math.round(0.1 * sr);
  const x = mix(n, [
    [burst(n, sr, rand, 250, 1800, 0.007, 0.0006), 0.4],
    [burst(n, sr, rand, 1200, 3800, 0.005, 0.0003), 0.17],
    [thump(n, sr, 260 - 12 * v, 170 + 10 * v, 0.007, 0.0008), 0.15],
    [ring(n, sr, [[640 + 45 * v, 0.008, 1], [930 + 50 * v, 0.008, 0.8], [1310 + 60 * v, 0.008, 0.8], [1820 + 70 * v, 0.007, 0.6]], rand, 0.0006), 0.28],
  ]);
  return finish(ctx, x, -32 + [0, -0.6, 0.5][v]);
}

function makeRelease(ctx: AudioContext, v: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const rand = rng(19998 + v * 419);
  const n = Math.round(0.11 * sr);
  const x = mix(n, [
    [burst(n, sr, rand, 900, 3600, 0.0012, 0.0004), 0.12],
    [burst(n, sr, rand, 700, 3200, 0.006, 0.0005), 0.33],
    [ring(n, sr, [[610 + 50 * v, 0.012, 1], [880 + 60 * v, 0.012, 0.8], [1150 + 70 * v, 0.012, 0.9], [1930 + 90 * v, 0.011, 0.8], [2700 + 110 * v, 0.01, 0.6]], rand, 0.0005), 0.47],
    [thump(n, sr, 240, 180, 0.008, 0.001), 0.08],
  ]);
  return finish(ctx, x, -35 + [0, 0.5, -0.6][v]);
}

const RECIPES: Record<DialSoundName, { variants: number; make: (ctx: AudioContext, v: number) => AudioBuffer }> = {
  tick: { variants: 8, make: makeTick },
  detent: { variants: 4, make: makeDetent },
  grab: { variants: 3, make: makeGrab },
  release: { variants: 3, make: makeRelease },
};

// ---------------------------------------------------------------- player

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
let shots: Partial<Record<DialSoundName, AudioBuffer[]>> = {};
const lastVariant: Partial<Record<DialSoundName, number>> = {};
let lastTickAt = 0;
let gestureSeen = false;
let muted = readMuted();
const listeners = new Set<() => void>();

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(STORE_KEY) === "off";
  } catch {
    return false;
  }
}

function allowed(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return gestureSeen || !!ua?.hasBeenActive;
}

/** Creates the audio output on first use. Returns null until the browser allows sound. */
function output(): AudioContext | null {
  if (ctx) return ctx;
  if (!allowed()) return null;
  const AC = window.AudioContext || (window as AudioWindow).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC({ latencyHint: "interactive" });
  } catch {
    try { ctx = new AC(); } catch { return null; }
  }
  bus = ctx.createGain();
  const rumble = ctx.createBiquadFilter();
  rumble.type = "highpass";
  rumble.frequency.value = 30;
  // A limiter, so a fast spin (many clicks on top of each other) never clips.
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -3;
  limit.knee.value = 0;
  limit.ratio.value = 20;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  const makeup = ctx.createGain();
  makeup.gain.value = 0.821;
  bus.connect(rumble).connect(limit).connect(makeup).connect(ctx.destination);

  const built: Partial<Record<DialSoundName, AudioBuffer[]>> = {};
  for (const name of Object.keys(RECIPES) as DialSoundName[]) {
    const { variants, make } = RECIPES[name];
    built[name] = Array.from({ length: variants }, (_, v) => make(ctx!, v));
  }
  shots = built;
  return ctx;
}

function wake() {
  if (muted) return;
  const c = output();
  if (c && c.state === "suspended") c.resume().catch(() => {});
}

function play(name: DialSoundName, gain = 1) {
  if (muted) return;
  const c = output();
  if (!c || !bus) return;
  if (c.state !== "running") {
    c.resume().catch(() => {});
    return;
  }
  const set = shots[name];
  if (!set?.length) return;
  // Never the same take twice in a row, and each one slightly different in pitch and level.
  let v = Math.floor(Math.random() * set.length);
  if (set.length > 1 && v === lastVariant[name]) v = (v + 1 + Math.floor(Math.random() * (set.length - 1))) % set.length;
  lastVariant[name] = v;
  const jitter = (amount: number) => (Math.random() * 2 - 1) * amount;
  const src = c.createBufferSource();
  src.buffer = set[v];
  src.playbackRate.value = 1 + jitter(name === "tick" ? 0.04 : 0.025);
  const g = c.createGain();
  g.gain.value = gain * Math.pow(10, jitter(1.5) / 20);
  src.connect(g).connect(bus);
  src.start();
}

if (typeof window !== "undefined") {
  const onGesture = () => { gestureSeen = true; wake(); };
  for (const type of ["pointerdown", "pointerup", "keydown", "touchend"]) {
    window.addEventListener(type, onGesture, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && ctx?.state === "running") ctx.suspend().catch(() => {});
  });
}

export const dialSound = {
  play,
  /** A mark passing the lens. strength is 0..1 and grows with the drum's speed. */
  tick(kind: DialTick, strength: number) {
    if (kind === "tick") {
      const now = performance.now();
      if (now - lastTickAt < TICK_GAP_MS) return;
      lastTickAt = now;
    }
    play(kind, 0.35 + 0.65 * strength);
  },
  get muted() {
    return muted;
  },
  setMuted(next: boolean) {
    if (next === muted) return;
    muted = next;
    try {
      window.localStorage.setItem(STORE_KEY, next ? "off" : "on");
    } catch { /* private mode: the choice lasts for this visit only */ }
    if (next) ctx?.suspend().catch(() => {});
    else {
      wake();
      // Confirms the switch with a click once the output is running again.
      window.setTimeout(() => play("detent", 0.5), 80);
    }
    listeners.forEach((fn) => fn());
  },
};

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

/** [muted, toggle] for a sound on/off button. */
export function useDialSound(): [boolean, () => void] {
  const value = useSyncExternalStore(subscribe, () => muted, () => false);
  return [value, () => dialSound.setMuted(!muted)];
}
