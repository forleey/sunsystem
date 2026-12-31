// Shared timing/measurement helpers for the interior self-tests (js/interior/selftest.js).
// Pure functions only at module scope, no THREE and no DOM access here, so this
// file runs straight in plain `node` (same convention as js/ship_contract.js).
// Functions that DO need a live renderer/window take it as an argument instead of
// reaching for a global, so callers can inject fakes in tests and the real thing
// in the browser.

// --- pure stats -------------------------------------------------------------

export function frameStats(samples) {
  const xs = Array.from(samples).filter(Number.isFinite);
  const n = xs.length;
  if (n === 0) return { mean: 0, p95: 0, min: 0, max: 0, n: 0 };
  const sorted = [...xs].sort((a, b) => a - b);
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const p95 = sorted[Math.min(n - 1, Math.floor(n * 0.95))];
  return { mean: +mean.toFixed(2), p95: +p95.toFixed(2), min: +sorted[0].toFixed(2), max: +sorted[n - 1].toFixed(2), n };
}

// --- renderer/composer introspection -----------------------------------------

// three.js WebGLRenderer.getSize/getDrawingBufferSize both call target.set(w,h)
// (getDrawingBufferSize chains .floor() on the result), so this tiny duck-typed
// vector avoids importing THREE.Vector2 just to read two numbers back.
export function vec2Target() {
  return { x: 0, y: 0, set(x, y) { this.x = x; this.y = y; return this; }, floor() { this.x = Math.floor(this.x); this.y = Math.floor(this.y); return this; } };
}

// requestedDpr is what the caller asked for (e.g. window.devicePixelRatio,
// capped at 2 by convention); actualDpr is what the renderer is really using,
// which js/render_budget.js's pixelRatioForBudget() can clamp below that once
// width*height*dpr^2 would exceed MAX_RENDER_PIXELS. Logging both, plus the
// physical buffer size, is the point: a caller cannot infer the real cost from
// the DPR it requested alone.
export function frameBufferInfo(renderer, requestedDpr) {
  const size = renderer.getSize(vec2Target());
  const buf = renderer.getDrawingBufferSize(vec2Target());
  const actualDpr = renderer.getPixelRatio ? renderer.getPixelRatio() : (size.x ? buf.x / size.x : 1);
  return {
    requestedDpr: +Number(requestedDpr).toFixed(3),
    actualDpr: +Number(actualDpr).toFixed(3),
    cssWidth: size.x, cssHeight: size.y,
    bufferWidth: buf.x, bufferHeight: buf.y,
    bufferPixels: buf.x * buf.y,
    clamped: requestedDpr != null && Math.abs(actualDpr - requestedDpr) > 1e-3,
  };
}

// renderer.info accumulates across the whole composer pipeline (space pass +
// interior pass + all postprocessing draws), so this is the "total composer
// stats" for one rendered frame, not just the last pass's contribution.
export function composerStats(renderer) {
  const info = renderer.info;
  return {
    calls: info.render.calls, triangles: info.render.triangles, points: info.render.points, lines: info.render.lines,
    geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : 0,
  };
}

// renderer.info.render.* resets on every internal renderer.render() call when
// autoReset is true (three@0.170.0, WebGLRenderer.render()) - and a single
// EffectComposer.render() makes several of those (the space RenderPass, the
// interior RenderPass, every ShaderPass's fullscreen quad), so reading
// renderer.info right after composer.render() only ever shows the LAST pass.
// This disables autoReset for exactly one measured call so calls/triangles
// accumulate across the whole composer pipeline instead, which is what
// "total composer stats" is supposed to mean, then restores autoReset so
// nothing else in the app is affected.
export function withComposerStats(renderer, fn) {
  const info = renderer.info;
  const prevAutoReset = info.autoReset;
  info.autoReset = false;
  info.reset();
  try {
    const result = fn();
    return {result,stats:composerStats(renderer)};
  } finally {
    info.autoReset = prevAutoReset;
  }
}

// --- pure math mirrors of the live geometry/combat transforms ---------------

// Mirrors js/ship3d.js's fromRender(v, out) = out.set(v.x, -v.z, v.y): render
// frame (x, z, -y ecliptic) back to sim/ecliptic-shaped local offsets. Kept as
// a free function so it can be checked against the live module without THREE.
export function fromRenderSwap(v) { return { x: v.x, y: -v.z, z: v.y }; }

// Standard quaternion (x,y,z,w) rotation of a vector, textbook double cross
// product form; used only to cross-check THREE.Vector3.applyQuaternion in
// Node without importing three, as in ship_contract.js.
export function quatRotate(v, q) {
  const { x: qx, y: qy, z: qz, w: qw } = q;
  const ix = qw * v.x + qy * v.z - qz * v.y;
  const iy = qw * v.y + qz * v.x - qx * v.z;
  const iz = qw * v.z + qx * v.y - qy * v.x;
  const iw = -qx * v.x - qy * v.y - qz * v.z;
  return {
    x: ix * qw + iw * -qx + iy * -qz - iz * -qy,
    y: iy * qw + iw * -qy + iz * -qx - ix * -qz,
    z: iz * qw + iw * -qz + ix * -qy - iy * -qx,
  };
}

// Pure reference for js/combat.js Combat.prototype.weaponOrigin: rotate the
// muzzle anchor's local (render-frame) position by the ship's attitude quat,
// swap back to sim frame, add the ship's simulated position. Anything that
// disagrees with combat.js's live THREE computation for the same inputs is a
// real regression in that transform chain (local km -> quaternion ->
// fromRender -> sim.ship.pos), not a false alarm.
export function weaponOriginPure(shipPos, quat, anchorLocal) {
  const rotated = quatRotate(anchorLocal, quat);
  const local = fromRenderSwap(rotated);
  return { x: shipPos.x + local.x, y: shipPos.y + local.y, z: shipPos.z + local.z };
}

// Mirrors the exact guard in js/main.js's frame body: "teleports, death/reset
// and UI actions can cancel a trip without KeyX" -> if the sim's own autopilot
// has gone away while the visual warp still thinks it's mid-trip, abort it.
// Kept here as a named, testable predicate so a change to the state list in
// main.js (currently ['charge','entry','cruise']) is something this file can
// flag by source-text comparison (see tools/battleship_perf_warp_lifecycle_check.mjs)
// instead of by guessing.
export const WARP_CANCEL_STATES = ['charge', 'entry', 'cruise'];
export function shouldAbortWarp(autopilot, warpState) {
  return !autopilot && WARP_CANCEL_STATES.includes(warpState);
}

// --- error capture ------------------------------------------------------------

// Runs fn() and collects both a synchronous/rejected throw from fn() itself and
// any 'error'/'unhandledrejection' events raised on `target` while it runs (a
// shader compile warning surfaced as a console.error does NOT show up here on
// purpose: only real thrown errors/rejections count, so this never manufactures
// a failure out of noise). target defaults to window in a browser; tests can
// pass any EventTarget-like object (Node's global EventTarget works).
export async function withErrorCapture(fn, { target } = {}) {
  const t = target || (typeof window !== 'undefined' ? window : null);
  const errors = [];
  const onError = (event) => { errors.push(String((event && event.error && event.error.message) || (event && event.message) || event)); };
  const onRejection = (event) => { errors.push('unhandledrejection: ' + String((event && event.reason && event.reason.message) || (event && event.reason))); };
  const canListen = t && typeof t.addEventListener === 'function';
  if (canListen) { t.addEventListener('error', onError); t.addEventListener('unhandledrejection', onRejection); }
  let result, threw = null;
  try { result = await fn(); }
  catch (error) { threw = error; }
  if (canListen) { t.removeEventListener('error', onError); t.removeEventListener('unhandledrejection', onRejection); }
  if (threw) errors.unshift('thrown: ' + String((threw && threw.message) || threw));
  return { result, errors, ok: errors.length === 0 };
}

// --- frame-driving modes --------------------------------------------------

// Heddle's offscreen tab is document.hidden, so requestAnimationFrame never
// fires there (see AGENTS.md's "Traps" note); probing for a real rAF within
// 300ms is the only reliable way to tell the two situations apart at runtime.
export function detectFrameMode({ isHidden = () => (typeof document !== 'undefined' && document.hidden), raf = (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame : null), timeout = (typeof setTimeout !== 'undefined' ? setTimeout : null), delay = 300 } = {}) {
  return new Promise((resolve) => {
    if (isHidden() || !raf || !timeout) { resolve('sync'); return; }
    let hit = false;
    raf(() => { hit = true; resolve('raf'); });
    timeout(() => { if (!hit) resolve('sync'); }, delay);
  });
}

// One "raf" frame = one real requestAnimationFrame callback; dt is the honest
// wall-clock spacing between callbacks (vsync-capped). onFrame(dtSeconds) does
// the actual tick+render and may return a value that goes untouched here; the
// timing wrapped around it is what gets sampled.
export function rideRaf({ seconds, onFrame, raf = (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame : null), now = (typeof performance !== 'undefined' ? () => performance.now() : Date.now) }) {
  if (!raf) return Promise.reject(new Error('rideRaf requires requestAnimationFrame'));
  return new Promise((resolve, reject) => {
    const dts = [];
    let start = null, last = 0, frames = 0;
    const step = (t) => {
      try {
        if (start === null) { start = t; last = t; }
        else dts.push(t - last);
        last = t;
        const dt = frames === 0 ? 0 : dts[dts.length - 1] / 1000;
        onFrame(dt, frames);
        frames++;
        if ((t - start) / 1000 < seconds) raf(step);
        else resolve({ mode: 'raf', frames, samples: dts, stats: frameStats(dts) });
      } catch (error) { reject(error); }
    };
    raf(step);
  });
}

// One "sync" frame = one synthetic 16.7ms tick, forced to actually finish on
// the GPU by `stall()` (a 1x1 gl.readPixels of the default framebuffer; three's
// WebKit gl.finish() returns early). performance.now() is only ~1ms coarse in
// this offscreen mode, so the per-frame p95 is explicitly reported as coarse;
// the mean instead comes from total elapsed / frame count, which stays exact
// even when individual samples round to the same millisecond. Chunked through
// `wait` (setTimeout by default) so a long ride still answers concurrent evals.
export async function rideSync({ seconds, onFrame, frameMs = 1000 / 60, now = (typeof performance !== 'undefined' ? () => performance.now() : Date.now), wait = (typeof setTimeout !== 'undefined' ? (fn) => setTimeout(fn, 0) : (fn) => fn()), stall = () => {}, chunk = 10 }) {
  const frames = Math.max(1, Math.round(seconds * 1000 / frameMs));
  const dts = [];
  let clock = now(), spent = 0;
  for (let i = 0; i < frames; i++) {
    const t0 = now();
    clock += frameMs;
    onFrame(frameMs / 1000, i, clock);
    stall();
    const dt = now() - t0;
    dts.push(dt);
    spent += dt;
    if ((i + 1) % chunk === 0 && i + 1 < frames) await new Promise(wait);
  }
  const stats = frameStats(dts);
  return { mode: 'sync', frames, samples: dts, stats: { ...stats, mean: +(spent / frames).toFixed(2), p95Coarse: true } };
}

export async function ride(mode, opts) { return mode === 'raf' ? rideRaf(opts) : rideSync(opts); }

// Runs a handful of frames and throws the samples away: lets shader/program
// compiles, texture uploads and JIT warm-up happen before a real measurement
// starts, so the first measured frame isn't paying a one-time cost.
export async function warmup(mode, onFrame, { frames = 8, frameMs = 1000 / 60, stall, raf, now, wait } = {}) {
  const seconds = frames * frameMs / 1000;
  if (mode === 'raf') return rideRaf({ seconds, onFrame, raf, now });
  return rideSync({ seconds, onFrame, frameMs, stall, now, wait, chunk: frames + 1 });
}
