// Plain-node regression for js/perf_probe.js's pure helpers: no THREE, no DOM,
// no three_test_loader needed. Run directly: node tools/battleship_perf_probe_check.mjs
import assert from 'node:assert/strict';
import {
  frameStats, vec2Target, frameBufferInfo, composerStats, withComposerStats,
  fromRenderSwap, quatRotate, weaponOriginPure, shouldAbortWarp, WARP_CANCEL_STATES,
  withErrorCapture, detectFrameMode, rideRaf, rideSync, warmup,
} from '../js/perf_probe.js';

// frameStats -----------------------------------------------------------------
{
  const s = frameStats([16, 17, 16, 100, 16, 16, 16, 16, 16, 16]);
  assert.equal(s.n, 10);
  assert.ok(s.p95 >= 16 && s.p95 <= 100, 'p95 lands within range');
  assert.equal(frameStats([]).n, 0, 'empty sample set does not throw or fake a number');
  assert.equal(frameStats([NaN, Infinity, 5]).n, 1, 'non-finite samples are dropped, not averaged in');
}

// frameBufferInfo / composerStats: duck-typed renderer matching three's own
// WebGLRenderer.getSize/getDrawingBufferSize contract (verified against
// three@0.170.0 source: both call target.set(w,h), drawing buffer chains
// .floor()). If a real renderer ever stops doing that, this still exercises
// the exact call shape frameBufferInfo relies on.
{
  const target = vec2Target();
  const floored = target.set(3.9, 2.2).floor();
  assert.equal(floored.x, 3); assert.equal(floored.y, 2);
  assert.equal(floored, target, 'set/floor mutate and return the same target, matching three.js Vector2 chaining');
  const fakeRenderer = {
    getPixelRatio: () => 1.5,
    getSize: (t) => t.set(1000, 500),
    getDrawingBufferSize: (t) => t.set(1500, 750).floor(),
    info: { render: { calls: 4, triangles: 900, points: 0, lines: 0 }, memory: { geometries: 5, textures: 6 }, programs: [1, 2, 3] },
  };
  const fb = frameBufferInfo(fakeRenderer, 2);
  assert.equal(fb.requestedDpr, 2);
  assert.equal(fb.actualDpr, 1.5);
  assert.equal(fb.cssWidth, 1000); assert.equal(fb.cssHeight, 500);
  assert.equal(fb.bufferWidth, 1500); assert.equal(fb.bufferHeight, 750);
  assert.equal(fb.bufferPixels, 1500 * 750);
  assert.equal(fb.clamped, true, 'requested 2 but renderer is actually at 1.5: the pixel-cap clamp must be visible');
  const fbUnclamped = frameBufferInfo(fakeRenderer, 1.5);
  assert.equal(fbUnclamped.clamped, false);

  const cs = composerStats(fakeRenderer);
  assert.deepEqual(cs, { calls: 4, triangles: 900, points: 0, lines: 0, geometries: 5, textures: 6, programs: 3 });
}

// withComposerStats: simulates three.js's real per-render() autoReset by
// having the fake renderer actually zero render.calls/triangles on each
// internal render() call, the way WebGLRenderer.render() does when
// info.autoReset is true - so this proves the helper accumulates across
// several such calls instead of only reporting the last one.
{
  let autoReset = true;
  const info = {
    autoReset: true,
    render: { calls: 0, triangles: 0, points: 0, lines: 0 },
    memory: { geometries: 2, textures: 3 },
    programs: [1],
    reset() { this.render = { calls: 0, triangles: 0, points: 0, lines: 0 }; },
  };
  const fakeRenderer = {
    info,
    // stands in for one internal renderer.render() call inside composer.render()
    renderOnce(calls, triangles) {
      if (info.autoReset) info.reset();
      info.render.calls += calls; info.render.triangles += triangles;
    },
  };
  const { stats } = withComposerStats(fakeRenderer, () => {
    fakeRenderer.renderOnce(1, 200); // space RenderPass
    fakeRenderer.renderOnce(1, 50);  // interior RenderPass
    fakeRenderer.renderOnce(1, 2);   // a ShaderPass fullscreen quad
    fakeRenderer.renderOnce(1, 2);   // another ShaderPass
  });
  assert.equal(stats.calls, 4, 'total composer stats sum every internal render() call in the frame, not just the last');
  assert.equal(stats.triangles, 254);
  assert.equal(info.autoReset, true, 'autoReset is restored to its previous value afterwards');
}

// fromRenderSwap / quatRotate / weaponOriginPure: mirrors js/ship3d.js's
// fromRender(v,out)=out.set(v.x,-v.z,v.y) and js/combat.js's weaponOrigin.
{
  assert.deepEqual(fromRenderSwap({ x: 1, y: 2, z: 3 }), { x: 1, y: -3, z: 2 });

  // identity attitude: local anchor maps straight through fromRenderSwap
  const identity = { x: 0, y: 0, z: 0, w: 1 };
  const anchor = { x: 0.004, y: 0.001, z: 0.012 };
  assert.deepEqual(quatRotate(anchor, identity), anchor);
  const shipPos = { x: 100, y: 200, z: 300 };
  const originIdentity = weaponOriginPure(shipPos, identity, anchor);
  const expectedIdentity = fromRenderSwap(anchor);
  assert.ok(Math.abs(originIdentity.x - (shipPos.x + expectedIdentity.x)) < 1e-9);
  assert.ok(Math.abs(originIdentity.y - (shipPos.y + expectedIdentity.y)) < 1e-9);
  assert.ok(Math.abs(originIdentity.z - (shipPos.z + expectedIdentity.z)) < 1e-9);

  // 90 degree yaw around render-frame +Y (this file's own quatRotate, cross
  // checked against the same rotation applied by hand): (x,y,z) -> (z,y,-x)
  const halfPi = Math.PI / 4;
  const yaw90 = { x: 0, y: Math.sin(halfPi), z: 0, w: Math.cos(halfPi) };
  const rotated = quatRotate({ x: 1, y: 0, z: 0 }, yaw90);
  assert.ok(Math.abs(rotated.x - 0) < 1e-9);
  assert.ok(Math.abs(rotated.z - (-1)) < 1e-9, 'quatRotate matches the textbook +Y 90deg rotation');
}

// shouldAbortWarp: the exact guard js/main.js runs every frame ("Teleports,
// death/reset and UI actions can cancel a trip without KeyX"). See
// tools/battleship_perf_warp_lifecycle_check.mjs for the live WarpFX side and
// a source-text check that main.js still spells the state list this way.
{
  assert.deepEqual(WARP_CANCEL_STATES, ['charge', 'entry', 'cruise']);
  assert.equal(shouldAbortWarp(null, 'charge'), true);
  assert.equal(shouldAbortWarp(null, 'entry'), true);
  assert.equal(shouldAbortWarp(null, 'cruise'), true);
  assert.equal(shouldAbortWarp(null, 'idle'), false);
  assert.equal(shouldAbortWarp(null, 'exit'), false, 'own exit fade must not be re-aborted');
  assert.equal(shouldAbortWarp(null, 'abort'), false);
  assert.equal(shouldAbortWarp({ onDone: () => {} }, 'cruise'), false, 'a live autopilot must not be cancelled');
}

// withErrorCapture: real global EventTarget/Event (Node >=15), no mocks.
{
  const r1 = await withErrorCapture(() => 42);
  assert.deepEqual(r1, { result: 42, errors: [], ok: true });

  const r2 = await withErrorCapture(() => { throw new Error('boom'); });
  assert.equal(r2.ok, false);
  assert.ok(r2.errors[0].includes('boom'));

  const target = new EventTarget();
  const r3p = withErrorCapture(() => new Promise((res) => setTimeout(res, 5)), { target });
  const ev = Object.assign(new Event('error'), { error: new Error('late') });
  target.dispatchEvent(ev);
  const r3 = await r3p;
  assert.equal(r3.ok, false);
  assert.ok(r3.errors.some((e) => e.includes('late')), 'a real error event raised on target during fn() is captured');

  const r4 = await withErrorCapture(() => 'fine', { target: new EventTarget() });
  assert.equal(r4.ok, true, 'no fake failure when nothing actually errors');
}

// detectFrameMode: injectable clock/raf, exercising both branches for real.
{
  const hiddenMode = await detectFrameMode({ isHidden: () => true });
  assert.equal(hiddenMode, 'sync', 'document.hidden always means sync, matching Heddle offscreen tab behaviour');

  const rafFires = await detectFrameMode({ isHidden: () => false, raf: (cb) => setTimeout(() => cb(performance.now()), 1), timeout: setTimeout, delay: 50 });
  assert.equal(rafFires, 'raf');

  const rafNeverFires = await detectFrameMode({ isHidden: () => false, raf: () => {}, timeout: setTimeout, delay: 20 });
  assert.equal(rafNeverFires, 'sync', 'a rAF that never calls back within the probe window is reported as sync, not hung forever');
}

// rideRaf / rideSync / warmup: fake clocks, no real browser needed.
{
  let fakeT = 0;
  const fakeRaf = (cb) => setTimeout(() => cb(fakeT += 1000 / 60), 0);
  let frameCount = 0;
  const r = await rideRaf({ seconds: 0.05, onFrame: () => { frameCount++; }, raf: fakeRaf });
  assert.equal(r.mode, 'raf');
  assert.ok(r.frames >= 2, 'several frames run inside the fake raf window');
  assert.equal(frameCount, r.frames);
  assert.equal(r.stats.n, r.samples.length);

  let stalls = 0, synced = 0;
  const rs = await rideSync({ seconds: 0.1, onFrame: () => { synced++; }, frameMs: 1000 / 60, stall: () => { stalls++; }, wait: (fn) => setTimeout(fn, 0) });
  assert.equal(rs.mode, 'sync');
  assert.equal(rs.frames, synced);
  assert.equal(stalls, rs.frames, 'every synthetic frame is stalled exactly once, matching the gl.readPixels-per-frame contract');
  assert.equal(rs.stats.p95Coarse, true, 'sync-mode p95 is explicitly flagged coarse (performance.now resolution), never silently treated as precise');

  let warmed = 0;
  await warmup('sync', () => { warmed++; }, { frames: 5, stall: () => {}, wait: (fn) => setTimeout(fn, 0) });
  assert.equal(warmed, 5, 'warmup runs the requested frame count and returns without needing the caller to read stats');
}

console.log('BATTLESHIP_PERF_PROBE PASS: stats, buffer/composer introspection, muzzle-transform math, warp-cancel predicate, error capture, raf/sync/warmup rides');
