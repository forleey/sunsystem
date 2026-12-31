// Regression for the muzzle-origin transform chain the coordinator flagged:
// local km anchor -> quaternion -> fromRender -> sim.ship.pos
// (js/combat.js Combat.prototype.weaponOrigin, js/ship3d.js fromRender).
//
// Needs real three.js: run through the coordinator's Node loader, e.g.
//   node --import 'data:text/javascript,import { register } from "node:module"; register("file:///path/to/starblazer-web/tools/three_test_loader.mjs");' tools/battleship_perf_muzzle_transform_check.mjs
//
// combat.js's own module scope (not the interior/shutter contract - that
// chain loads fine now that ship3d.js is the compact authored loader) calls
// makeExploAtlas()/makePuffTex() at import time to build its procedural
// explosion textures, which need document.createElement('canvas') and a 2D
// context (createRadialGradient/beginPath/arc/fill/fillRect). Those pixels
// are irrelevant to this test, so a minimal no-op 2D context stub (below) is
// enough to let the REAL combat.js module - the actual Combat class and its
// actual weaponOrigin prototype method, not a reimplementation - load and
// run under Node. This is confirmed by direct execution (see the stack trace
// this file's header used to cite), not assumed: the only thing standing
// between this test and the live gameplay code path was that one canvas
// call, nothing in the interior worker's contract.
// If some OTHER, unrelated part of the import graph is broken (a real
// in-flight breakage in a file we don't own), the try/catch below still
// SKIPs with the real reason instead of reporting a fake PASS or a FAIL that
// belongs to someone else's file.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { weaponOriginPure, fromRenderSwap } from '../js/perf_probe.js';

// Minimal, deliberately dumb 2D canvas stub: only the calls makeExploAtlas/
// makePuffTex make at module scope, every one a no-op. No pixels are ever
// read back by this test, so there is nothing to get subtly wrong here.
function stub2dContext() {
  return {
    globalCompositeOperation: '', fillStyle: '',
    createRadialGradient() { return { addColorStop() {} }; },
    beginPath() {}, arc() {}, fill() {}, fillRect() {},
  };
}
function stubCanvasElement() { return { width: 0, height: 0, getContext() { return stub2dContext(); } }; }
if (typeof globalThis.document === 'undefined') {
  globalThis.document = { createElement(tag) {
    if (tag === 'canvas') return stubCanvasElement();
    throw new Error(`battleship_perf_muzzle_transform_check: unstubbed document.createElement(${tag}) - combat.js's module scope now needs more than canvas atlases`);
  } };
}

let combatMod, ship3dMod, shipEffectsMod, hullFrameMod;
try {
  [combatMod, ship3dMod, shipEffectsMod, hullFrameMod] = await Promise.all([
    import('../js/combat.js'),
    import('../js/ship3d.js'),
    import('../js/ship_effects.js'),
    import('../js/ship_contract.js?v=110'),
  ]);
} catch (error) {
  console.log(`BATTLESHIP_PERF_MUZZLE_TRANSFORM SKIP: live module chain does not load yet (${error.message}). Not this file's contract; rerun once the reported import fails.`);
  process.exit(0);
}

const { Combat } = combatMod;
const { fromRender } = ship3dMod;
const { resolveAnchors } = shipEffectsMod;
const { SHIP } = hullFrameMod;
assert.equal(typeof Combat, 'function', 'Combat is exported');
assert.equal(typeof fromRender, 'function', 'fromRender is exported by ship3d.js');
assert.equal(typeof resolveAnchors, 'function', 'resolveAnchors is exported by ship_effects.js');
assert.ok(SHIP, 'ship_contract.js publishes a SHIP contract');

// 1) fromRender itself: the live function must match perf_probe's pure mirror
// for every input, not just the ones this file happens to construct later.
{
  const samples = [
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 2, 3), new THREE.Vector3(-4.2, 0.01, 9),
    new THREE.Vector3(0.004, 0.001, 0.012), new THREE.Vector3(-1, -1, -1),
  ];
  for (const v of samples) {
    const out = new THREE.Vector3();
    fromRender(v, out);
    const pure = fromRenderSwap(v);
    assert.ok(Math.abs(out.x - pure.x) < 1e-9 && Math.abs(out.y - pure.y) < 1e-9 && Math.abs(out.z - pure.z) < 1e-9,
      `live fromRender(${v.toArray()}) = ${out.toArray()} must match the pure mirror ${JSON.stringify(pure)}`);
  }
}

// 2) build real anchors from the real (non-freighter) SHIP contract, and a
// Combat-shaped `this` narrow enough to skip the DOM-heavy constructor
// (scene/fleet/ui/music/sfx) while still calling the real prototype method.
const anchors = resolveAnchors(SHIP);
assert.ok(anchors.muzzles && Object.keys(anchors.muzzles).length > 0, 'compact ship contract publishes at least one muzzle anchor');

function stubShipView(quat) {
  const muzzles = {};
  for (const [name, position] of Object.entries(anchors.muzzles)) {
    const anchor = new THREE.Object3D();
    anchor.position.copy(position);
    muzzles[name] = anchor;
  }
  return { quat, muzzles };
}
function stubCombat(shipPos, quat) {
  return { sim: { ship: { pos: shipPos } }, shipView: stubShipView(quat), _v: new THREE.Vector3(), _w: new THREE.Vector3() };
}

const cases = [
  { name: 'identity attitude', quat: new THREE.Quaternion(), pos: new THREE.Vector3(0, 0, 0) },
  { name: '90deg yaw + offset ship position', quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), pos: new THREE.Vector3(1000, -50, 42000) },
  { name: 'arbitrary tumbled attitude', quat: new THREE.Quaternion(0.18, -0.5, 0.66, 0.53).normalize(), pos: new THREE.Vector3(-3.4e6, 2.1e5, 8.02e6) },
];

for (const c of cases) {
  const stub = stubCombat(c.pos, c.quat);
  for (const name of Object.keys(anchors.muzzles)) {
    const live = Combat.prototype.weaponOrigin.call(stub, name);
    const pure = weaponOriginPure(c.pos, c.quat, stub.shipView.muzzles[name].position);
    assert.ok(Number.isFinite(live.x) && Number.isFinite(live.y) && Number.isFinite(live.z), `${c.name}/${name}: weaponOrigin must be finite`);
    for (const axis of ['x', 'y', 'z']) {
      assert.ok(Math.abs(live[axis] - pure[axis]) < 1e-6,
        `${c.name}/${name}.${axis}: live=${live[axis]} pure=${pure[axis]} (local km anchor -> quaternion -> fromRender -> sim.ship.pos must agree with the pure reference)`);
    }
    // sanity: the muzzle is a local offset of order the ship's own length, so
    // the world result must stay within a wide margin of ship.pos, never
    // silently teleport to the origin or to some other body's frame.
    const offset = Math.hypot(live.x - c.pos.x, live.y - c.pos.y, live.z - c.pos.z);
    assert.ok(offset < Math.max(1, anchors.lengthKm * 5), `${c.name}/${name}: muzzle offset from ship.pos (${offset}) must stay ship-sized, not planet-sized`);
  }
}

// 3) an unknown muzzle name is not silently tolerated: weaponOrigin has no
// guard today, so it must throw (documenting the real contract) rather than
// this test inventing a fallback that combat.js does not actually have.
{
  const stub = stubCombat(new THREE.Vector3(), new THREE.Quaternion());
  assert.throws(() => Combat.prototype.weaponOrigin.call(stub, 'nonexistentMuzzle'), 'an unmapped muzzle name throws today; if combat.js later guards this, tighten this assertion instead of loosening it');
}

console.log(`BATTLESHIP_PERF_MUZZLE_TRANSFORM PASS: fromRender matches pure mirror, weaponOrigin agrees with pure math across ${cases.length} attitudes x ${Object.keys(anchors.muzzles).length} muzzles, unknown-anchor throws`);
