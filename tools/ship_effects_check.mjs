import assert from 'node:assert/strict';
import * as THREE from 'three';
import { resolveAnchors, ShipFX } from '../js/ship_effects.js';
assert.throws(() => resolveAnchors(), /contract/i, 'missing contract must not resurrect the old 110 m ship');
const anchors = resolveAnchors({ lengthM: 32, halfWidthM: 9.5,
 engines: [{ x: 4, y: 1, z: -14, radius: 0.8, dir: { x: 0, y: 0, z: -1 } }],
 rcs: [{ x: 0, y: 1, z: 10, radius: 0.1, dir: { x: 0, y: 1, z: 0 } },
       { x: 0, y: -1, z: 10, radius: 0.1, dir: { x: 0, y: -1, z: 0 } }],
 muzzles: { portGun: { x: -4, y: 0, z: 12 }, starboardGun: { x: 4, y: 0, z: 12 }, torpedo: { x: 0, y: -1, z: 12 } },
});
assert.deepEqual(anchors.engines[0].pos.toArray(), [-0.004, 0.001, 0.014]);
assert.equal(anchors.retro.length, 0, 'no legacy retro ports outside compact hull');
const parent = new THREE.Group();
const effects = new ShipFX({ parent, anchors, glowTex: null });
const alpha = new THREE.Vector3(8, 0, 0);
effects.update({ dt: 0.05, glow: 0, alpha, braking: false });
assert.ok(effects.pool.live > 0, 'angular acceleration fires RCS');
for (const slot of effects.pool.slots.filter(s => s.alive)) assert.ok(slot.dy < 0, 'gas direction generates commanded positive pitch torque');
alpha.set(0, 0, 0);
for (let i = 0; i < 10; i++) effects.update({ dt: 0.05, glow: 0, alpha, braking: false });
assert.equal(effects.pool.live, 0, 'constant angular velocity without acceleration leaves no sustained jet');
alpha.set(-8, 0, 0);
effects.update({ dt: 0.05, glow: 0, alpha, braking: false });
for (const slot of effects.pool.slots.filter(s => s.alive)) assert.ok(slot.dy > 0, 'deceleration fires opposite ports');
effects.dispose();
assert.equal(parent.children.length, 0);
const { SHIP } = await import('../js/ship_contract.js');
const paired = resolveAnchors(SHIP);
for (const source of SHIP.rcs.filter(p => p.pair)) {
  const port = paired.rcs.find(p => p.name === source.name);
  assert.ok(port, 'RCS identity survives metric conversion');
  assert.ok(Math.abs(port.tq.x) < 1e-8 && Math.abs(port.tq.y) < 1e-8, 'paired roll demand uses combined torque, not individual pitch moment');
}
const pairFx = new ShipFX({ parent, anchors: paired, glowTex: null });
const tips = pairFx.ports.filter(p => p.pair);
assert.equal(tips.length, 4);
for (const port of tips) assert.equal(port._acc, tips[0]._acc, 'paired pulses start synchronously');
pairFx.dispose();
console.log('SHIP_FX PASS: compact anchors, acceleration, damping, paired roll jets, disposal');
