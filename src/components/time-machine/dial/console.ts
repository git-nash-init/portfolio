import { FRAG, VERT } from "./shader";

export type DialStop = { big: string; label: string };

export type DialCallbacks = {
  /** Fires on every frame the drum moves; pos is a fractional stop index. */
  onChange?: (pos: number) => void;
  /** Fires once the drum has come to rest on a stop. */
  onSettle?: (index: number) => void;
  onGrab?: () => void;
  onRelease?: () => void;
  /**
   * Fires as the drum turns, for sound: "tick" for each tenth of a stop that passes the lens,
   * "detent" when the drum drops into a stop. strength is 0..1 and grows with speed.
   */
  onTick?: (kind: DialTick, strength: number) => void;
};

export type DialTick = "tick" | "detent";

export type DialOptions = {
  /**
   * The dial sits inside a scrolling page: vertical wheel and vertical touch swipes are left
   * to the page, and the canvas keeps whatever cursor the page gives it.
   */
  inline?: boolean;
};

export type DialHandle = {
  layout: (width: number, height: number, dpr: number) => void;
  setIndex: (index: number, animate: boolean) => void;
  nudge: (dir: number) => void;
  target: () => number;
  dispose: () => void;
};

const FONT = '"Arial Narrow", "Helvetica Neue", "Roboto Condensed", Arial, sans-serif';
const CELL_W = 288;
const CELL_H = 112;
const COLS = 7;
const MAX_FLICK = 28; // stops per second
// Touch is calmer than a mouse: a finger is less precise, and a phone's drum is small.
const TOUCH_SLOP = 12; // px a finger may wander before the drum starts to follow it
const TOUCH_PX_PER_STOP = 116; // a finger travels at least this far to move one project
const TOUCH_FLICK_GAIN = 0.62;
const TOUCH_MAX_FLICK = 10; // stops per second: a swipe coasts about three projects at most
const TOUCH_MIN_FLICK = 1.4; // slower than this, letting go just settles on the nearest project

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// ---------------------------------------------------------------- atlas

type SpacedCtx = CanvasRenderingContext2D & { letterSpacing?: string };

/**
 * Draws one line centred on x. A line that is too wide first loses its letter spacing, then is
 * squeezed horizontally (never below minSqueeze), and only then shortened with an ellipsis.
 */
function fitText(ctx: SpacedCtx, text: string, x: number, y: number, maxWidth: number, spacing: number, minSqueeze: number) {
  const canSpace = "letterSpacing" in ctx;
  if (canSpace) ctx.letterSpacing = `${spacing}px`;
  let shown = text;
  let width = ctx.measureText(shown).width;
  if (width > maxWidth && canSpace) {
    ctx.letterSpacing = "0.5px";
    width = ctx.measureText(shown).width;
  }
  while (width * minSqueeze > maxWidth && shown.length > 4) {
    shown = shown.slice(0, -2).trimEnd() + "…";
    width = ctx.measureText(shown).width;
  }
  const squeeze = Math.min(1, maxWidth / Math.max(width, 1));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(squeeze, 1);
  ctx.fillText(shown, 0, 0);
  ctx.restore();
}

function boxBlur(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(src.length);
  const out = new Uint8Array(src.length);
  const win = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += src[row + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / win;
      sum += src[row + Math.min(x + r + 1, w - 1)] - src[row + Math.max(x - r, 0)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / win;
      sum += tmp[Math.min(y + r + 1, h - 1) * w + x] - tmp[Math.max(y - r, 0) * w + x];
    }
  }
  return out;
}

function buildAtlas(stops: DialStop[], scale: number) {
  const rows = Math.max(1, Math.ceil(stops.length / COLS));
  const logicalW = COLS * CELL_W;
  const logicalH = rows * CELL_H;
  const w = Math.round(logicalW * scale);
  const h = Math.round(logicalH * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  stops.forEach((stop, i) => {
    const cx = (i % COLS) * CELL_W + CELL_W / 2;
    const top = Math.floor(i / COLS) * CELL_H;
    ctx.font = `700 60px ${FONT}`;
    fitText(ctx, stop.big, cx, top + 64, CELL_W - 36, 2, 0.6);
    ctx.font = `600 27px ${FONT}`;
    fitText(ctx, stop.label, cx, top + 96, CELL_W - 36, 3.5, 0.5);
  });

  const rgba = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
  // Two box passes approximate a soft gaussian; the shader reads it as the bevel around each glyph.
  const r = Math.max(1, Math.round(1.25 * scale));
  const blurred = boxBlur(boxBlur(alpha, w, h, r), w, h, r);
  const data = new Uint8Array(w * h * 2);
  for (let i = 0; i < alpha.length; i++) {
    data[i * 2] = alpha[i];
    data[i * 2 + 1] = blurred[i];
  }
  return { data, w, h, logicalW, logicalH };
}

// ---------------------------------------------------------------- GL

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn("time machine dial: shader failed", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

type Layout = { w: number; h: number; dpr: number; cx: number; cy: number; hw: number; hh: number; R: number; sp: number; nx: number; scr: number };

function computeLayout(w: number, h: number, dpr: number): Layout {
  const narrow = w < 560;
  const margin = narrow ? 62 : 120;
  const width = clamp(w - 2 * margin, 160, 860);
  const hw = width / 2;
  const R = hw / 0.982;
  return {
    w, h, dpr,
    cx: w / 2,
    cy: h / 2,
    hw,
    hh: Math.min(40, h / 2 - 12),
    R,
    sp: clamp(160 / R, 0.36, 0.8),
    nx: hw + (narrow ? 34 : 38),
    scr: w >= 820 ? 36 : 0,
  };
}

/** Creates the dial on a canvas. Returns null when WebGL2 is not available, so the caller can fall back. */
export function createDial(canvas: HTMLCanvasElement, stops: DialStop[], startIndex: number, cb: DialCallbacks, opts: DialOptions = {}): DialHandle | null {
  const inline = !!opts.inline;
  const setCursor = (c: string) => { if (!inline) canvas.style.cursor = c; };
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn("time machine dial: link failed", gl.getProgramInfoLog(prog));
    return null;
  }

  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const rows = Math.max(1, Math.ceil(stops.length / COLS));
  let scale = (window.devicePixelRatio || 1) > 1.25 ? 2 : 1;
  if (Math.max(COLS * CELL_W, rows * CELL_H) * scale > maxTex) scale = 1;
  if (Math.max(COLS * CELL_W, rows * CELL_H) * scale > maxTex) return null;
  const atlas = buildAtlas(stops, scale);
  if (!atlas) return null;

  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, atlas.w, atlas.h, 0, gl.RG, gl.UNSIGNED_BYTE, atlas.data);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const vao = gl.createVertexArray();
  gl.useProgram(prog);
  const U = (name: string) => gl.getUniformLocation(prog, name);
  const u = {
    w: U("uW"), h: U("uH"), dpr: U("uDpr"), win: U("uWin"), r: U("uR"), sp: U("uSp"), pos: U("uPos"), vel: U("uVel"),
    count: U("uCount"), cols: U("uCols"), atlasSize: U("uAtlasSize"), scr: U("uScr"), n0: U("uN0"), n1: U("uN1"), atlas: U("uAtlas"),
  };

  const count = stops.length;
  const last = count - 1;
  let L = computeLayout(canvas.clientWidth || 320, canvas.clientHeight || 104, 1);
  let pos = clamp(startIndex, 0, last);
  let vel = 0;
  let goal: number | null = null; // animated travel target
  let anchor = pos;
  let travelSpeed = 8.5;
  let restIndex = Math.round(pos);
  // Sound: tickK is the tenth-of-a-stop mark last heard; the detent re-arms once the drum leaves a stop.
  let tickK = Math.floor(pos * 10 + 0.5);
  let detentArmed = false;
  let disposed = false;
  let raf = 0;
  let lastT = 0;
  let dirty = true;

  // pointer state
  let drag: null | { id: number; grabU: number; linear: boolean; x0: number; y0: number; t0: number; moved: number; target: number; samples: { t: number; v: number }[]; isTouch: boolean; live: boolean } = null;
  // wheel / trackpad: behaves like a drag that lets go once the scrolling stops
  let wheel: null | { start: number; target: number } = null;
  let pressBtn = 0; // -1 / +1 while a nudge button is held
  let hoverBtn = 0;
  const btn = [{ press: 0, hover: 0 }, { press: 0, hover: 0 }];

  const angleAt = (x: number) => Math.asin(clamp((x - L.cx) / L.R, -0.97, 0.97));
  const inWindow = (x: number, y: number) => Math.abs(x - L.cx) <= L.hw + 6 && Math.abs(y - L.cy) <= L.hh + 8;
  const hitBtn = (x: number, y: number) => {
    if (Math.abs(y - L.cy) > 30) return 0;
    if (Math.abs(x - (L.cx - L.nx)) <= 24) return -1;
    if (Math.abs(x - (L.cx + L.nx)) <= 24) return 1;
    return 0;
  };
  const shape = (t: number) => (t < 0 ? t * 0.22 : t > last ? last + (t - last) * 0.22 : t);
  /** Finger travel, in px, that moves the drum one stop. */
  const touchStep = () => Math.max(L.sp * L.R, TOUCH_PX_PER_STOP);

  function wake() {
    dirty = true;
    if (!raf && !disposed) {
      lastT = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  function settle(index: number) {
    pos = index;
    vel = 0;
    goal = null;
    restIndex = index;
    tickK = index * 10;
    cb.onChange?.(pos);
    cb.onSettle?.(index);
  }

  /** Reports the marks the drum has passed since the last call. */
  function ticks() {
    if (!cb.onTick) return;
    const speed = Math.abs(vel);
    const k = Math.floor(pos * 10 + 0.5);
    if (k !== tickK) {
      const crossed = Math.max(k, tickK);
      tickK = k;
      // Whole stops are the detent's job.
      if (((crossed % 10) + 10) % 10 !== 0 && pos > -0.05 && pos < last + 0.05) cb.onTick("tick", Math.min(1, 0.25 + speed / 9));
    }
    const stop = Math.round(pos);
    const off = Math.abs(pos - stop);
    if (off > 0.22) detentArmed = true;
    else if (detentArmed && off < 0.07 && stop >= 0 && stop <= last) {
      detentArmed = false;
      cb.onTick("detent", Math.min(1, 0.45 + speed / 7));
    }
  }

  function goTo(index: number, animate: boolean) {
    const target = clamp(Math.round(index), 0, last);
    if (!animate) {
      // An instant jump (reduced motion) still lands with one click.
      if (target !== restIndex) cb.onTick?.("detent", 0.2);
      detentArmed = false;
      settle(target);
      wake();
      return;
    }
    goal = target;
    anchor = pos;
    // Short hops keep the original glide; long jumps speed up so they never take more than ~0.7s.
    travelSpeed = Math.max(8.5, Math.abs(target - pos) / 0.55);
    wake();
  }

  function physics(dt: number): boolean {
    const before = pos;
    let moving = true;
    if (drag || wheel) {
      const target = drag ? drag.target : wheel!.target;
      pos += (target - pos) * (1 - Math.exp(-dt * (drag ? 42 : 26)));
      const inst = (pos - before) / Math.max(dt, 1e-4);
      vel += (inst - vel) * (1 - Math.exp(-dt * 30));
    } else {
      const h = 1 / 240;
      let left = dt;
      while (left > 1e-6) {
        const s = Math.min(h, left);
        left -= s;
        let acc: number;
        if (goal !== null) {
          const d = goal - anchor;
          anchor += clamp(d, -travelSpeed * s, travelSpeed * s);
          acc = -225 * (pos - anchor) - 24 * vel; // ω = 15, ζ = 0.8
        } else if (pos < 0 || pos > last) {
          const X = pos < 0 ? pos : pos - last;
          acc = -1500 * X - 20 * vel;
        } else {
          const X = pos - Math.round(pos);
          const well = Math.exp(-(X * X) / (0.115 * 0.115));
          const speed = Math.abs(vel);
          const slow = 1 - clamp((speed - 2) / 3, 0, 1);
          const damping = 2.2 + 22.8 * well * slow;
          acc = -520 * X * well - (70 * Math.sin(2 * Math.PI * X)) / (2 * Math.PI) - damping * vel;
        }
        vel += acc * s;
        pos += vel * s;
        ticks(); // per substep, so a fast spin cannot jump over a stop unheard
      }
      const rest = goal !== null ? goal : clamp(Math.round(pos), 0, last);
      const arrived = goal === null || Math.abs(anchor - goal) < 1e-6;
      if (arrived && Math.abs(pos - rest) < 0.0012 && Math.abs(vel) < 0.012) {
        settle(rest);
        moving = false;
      }
    }
    if (pos !== before) {
      ticks();
      cb.onChange?.(pos);
    }
    return moving;
  }

  function easeButtons(dt: number): boolean {
    let busy = false;
    for (let i = 0; i < 2; i++) {
      const dir = i === 0 ? -1 : 1;
      const tp = pressBtn === dir ? 1 : 0;
      const th = hoverBtn === dir ? 1 : 0;
      const b = btn[i];
      b.press += (tp - b.press) * (1 - Math.exp(-dt * 38));
      b.hover += (th - b.hover) * (1 - Math.exp(-dt * 16));
      if (Math.abs(tp - b.press) > 0.004 || Math.abs(th - b.hover) > 0.004) busy = true;
      else { b.press = tp; b.hover = th; }
    }
    return busy;
  }

  function draw() {
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.useProgram(prog);
    gl!.bindVertexArray(vao);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, tex);
    gl!.uniform1i(u.atlas, 0);
    gl!.uniform1f(u.w, L.w);
    gl!.uniform1f(u.h, L.h);
    gl!.uniform1f(u.dpr, L.dpr);
    gl!.uniform4f(u.win, L.cx, L.cy, L.hw, L.hh);
    gl!.uniform1f(u.r, L.R);
    gl!.uniform1f(u.sp, L.sp);
    gl!.uniform1f(u.pos, pos);
    gl!.uniform1f(u.vel, vel);
    gl!.uniform1f(u.count, count);
    gl!.uniform1f(u.cols, COLS);
    gl!.uniform2f(u.atlasSize, atlas!.logicalW, atlas!.logicalH);
    gl!.uniform1f(u.scr, L.scr);
    gl!.uniform4f(u.n0, L.cx - L.nx, L.cy, btn[0].press, btn[0].hover);
    gl!.uniform4f(u.n1, L.cx + L.nx, L.cy, btn[1].press, btn[1].hover);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  function frame(t: number) {
    raf = 0;
    if (disposed) return;
    const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 1 / 60;
    lastT = t;
    const atRest = !drag && !wheel && goal === null && vel === 0 && pos === restIndex;
    const moving = atRest ? false : physics(dt);
    const busy = easeButtons(dt);
    if (moving || busy || dirty) {
      dirty = false;
      draw();
    }
    if (moving || busy) raf = requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- input

  const local = (e: PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const { x, y } = local(e);
    const b = hitBtn(x, y);
    canvas.setPointerCapture(e.pointerId);
    if (b) {
      pressBtn = b;
      wake();
      return;
    }
    const isTouch = e.pointerType !== "mouse";
    const linear = isTouch || !inWindow(x, y);
    goal = null;
    wheel = null;
    window.clearTimeout(wheelIdle);
    drag = {
      id: e.pointerId,
      grabU: linear ? pos + x / (L.sp * L.R) : pos + angleAt(x) / L.sp,
      linear,
      x0: x, y0: y, t0: performance.now(), moved: 0,
      target: pos,
      samples: [{ t: performance.now(), v: pos }],
      isTouch,
      // A finger holds the drum still until it has clearly started to slide sideways.
      live: !isTouch,
    };
    setCursor("grabbing");
    if (drag.live) cb.onGrab?.();
    wake();
  }

  function onPointerMove(e: PointerEvent) {
    const { x, y } = local(e);
    if (drag && e.pointerId === drag.id) {
      drag.moved = Math.max(drag.moved, Math.hypot(x - drag.x0, y - drag.y0));
      const now = performance.now();
      if (!drag.live) {
        const dx = Math.abs(x - drag.x0);
        if (dx < TOUCH_SLOP || dx < Math.abs(y - drag.y0)) return;
        // Start following from where the finger is now, so the drum does not jump.
        drag.live = true;
        drag.grabU = drag.target + x / touchStep();
        drag.samples = [{ t: now, v: drag.target }];
        cb.onGrab?.();
      }
      const raw = drag.isTouch ? drag.grabU - x / touchStep() : drag.linear ? drag.grabU - x / (L.sp * L.R) : drag.grabU - angleAt(x) / L.sp;
      drag.target = shape(raw);
      drag.samples.push({ t: now, v: drag.target });
      while (drag.samples.length > 2 && now - drag.samples[0].t > 110) drag.samples.shift();
      wake();
      return;
    }
    if (pressBtn) return;
    const b = hitBtn(x, y);
    if (b !== hoverBtn) { hoverBtn = b; wake(); }
    setCursor(b ? "pointer" : "grab");
  }

  function onPointerUp(e: PointerEvent) {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    const { x, y } = local(e);
    if (pressBtn) {
      const dir = pressBtn;
      pressBtn = 0;
      if (e.type === "pointerup" && hitBtn(x, y) === dir) handle.nudge(dir);
      wake();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    setCursor("grab");
    const now = performance.now();
    const tap = e.type === "pointerup" && now - d.t0 < 500 && (d.isTouch ? !d.live && d.moved < 24 : d.moved < 3);
    if (tap) {
      vel = 0;
      const tapped = inWindow(d.x0, d.y0) ? Math.round(pos + angleAt(d.x0) / L.sp) : Math.round(pos);
      goTo(tapped, true);
    } else {
      const first = d.samples[0];
      const lastS = d.samples[d.samples.length - 1];
      const span = (lastS.t - first.t) / 1000;
      const held = now - lastS.t > 90;
      // A cancelled touch (the page took over to scroll) lets go without a flick.
      const cancelled = e.type !== "pointerup";
      vel = cancelled || held || span < 0.012 ? 0 : clamp((lastS.v - first.v) / span, -MAX_FLICK, MAX_FLICK);
      if (d.isTouch) {
        vel = Math.abs(vel) < TOUCH_MIN_FLICK ? 0 : clamp(vel * TOUCH_FLICK_GAIN, -TOUCH_MAX_FLICK, TOUCH_MAX_FLICK);
      }
      if (pos < 0 || pos > last) vel = 0;
    }
    if (d.live) cb.onRelease?.();
    wake();
  }

  let wheelIdle = 0;
  function endWheel() {
    if (!wheel) return;
    const travel = wheel.target - wheel.start;
    let dest = Math.round(wheel.target);
    // A single wheel notch can be shorter than half a stop: it still moves one project on.
    if (Math.abs(travel) > 0.18 && dest === Math.round(wheel.start)) dest += Math.sign(travel);
    wheel = null;
    goTo(dest, true);
  }
  function onWheel(e: WheelEvent) {
    // Inside a page, an up/down scroll belongs to the page; only a sideways one turns the dial.
    if (inline && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) return;
    e.preventDefault();
    if (drag) return;
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1;
    const px = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
    if (!wheel) wheel = { start: goal !== null ? goal : pos, target: pos };
    goal = null;
    wheel.target = clamp(wheel.target + px / (L.sp * L.R), -0.2, last + 0.2);
    window.clearTimeout(wheelIdle);
    wheelIdle = window.setTimeout(endWheel, 110);
    wake();
  }

  function onLeave() {
    if (hoverBtn) { hoverBtn = 0; wake(); }
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  setCursor("grab");

  const handle: DialHandle = {
    layout(width, height, dpr) {
      L = computeLayout(Math.max(160, width), height, dpr);
      const pw = Math.round(L.w * dpr);
      const ph = Math.round(L.h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      wake();
    },
    setIndex(index, animate) {
      if (drag) return;
      wheel = null;
      goTo(index, animate);
    },
    nudge(dir) {
      if (drag) return;
      wheel = null;
      const from = goal !== null ? goal : Math.round(pos);
      goTo(from + dir, true);
    },
    target() {
      return goal !== null ? goal : clamp(Math.round(pos), 0, last);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(wheelIdle);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      gl.deleteTexture(tex);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteVertexArray(vao);
    },
  };

  return handle;
}
