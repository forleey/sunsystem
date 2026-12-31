import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Sim, V3 } from '../js/physics.js';
import { Fleet } from '../js/fleet.js';
import { IceField } from '../js/ice_field.js';
import { Rendezvous } from '../js/rendezvous.js';

const sim = new Sim();
const scene = new THREE.Scene();
const fleet = new Fleet(scene, sim);
const camera = new THREE.PerspectiveCamera();
const ice = new IceField(scene, sim);
const view = { quat: new THREE.Quaternion(), angVel: new THREE.Vector3() };
const flight = new Rendezvous(sim, fleet, view);
ice.place(sim.ship.pos, camera, 0.02, true);
assert(!ice.group.visible && !ice.swarms.length, 'no ice allocation at Earth');
assert(ice.orbit > ice.parent.def.rings[0] && ice.orbit < ice.parent.def.rings[1]);
assert(Math.abs(ice.pos.clone().sub(ice.parent.pos).len() - ice.orbit) < 0.000002);
assert(Math.abs(ice.normal.dot(ice.out)) < 1e-9);
assert(Math.abs(ice.normal.dot(ice.across)) < 1e-9);
const v = new V3();
ice.velAt(sim.time, v);
const point = ice.pos.clone();
sim.step(0.1, false);
ice.tick(sim.time);
const delta = ice.pos.clone().sub(point).scale(10);
assert(delta.sub(v).len() < 0.0003, 'the tether inherits ring motion within 0.3 m/s');
flight.follow(ice);
assert.equal(flight.port, null);
assert.equal(flight.dock(), false);
assert.equal(flight.skimming, true);
assert(Math.abs(flight.range - ice.height) < 1e-9);
for (let j = 0; j < 365; j++) {
  const dt = 1 / 60;
  sim.step(dt, false);
  ice.tick(sim.time);
  flight.update(dt, true);
  assert(flight.local.y >= flight.clearance, 'flight floor protects the hull');
  if (j % 31 === 0) ice.place(sim.ship.pos, camera, dt * 31, true);
}
assert(flight.local.y < ice.height);
assert(flight.range > 1, 'low-altitude thrust works along the plane');
assert(ice.group.visible);
assert.equal(ice.swarms.length, 4);
assert.equal(
  ice.swarms.reduce((total, s) => total + s.mesh.count + s.near.count, 0),
  3318
);
let detailed = 0;
for (const { mesh, near, width, data } of ice.swarms) {
  assert.equal(mesh.count + near.count, data.length / 4, 'every piece is drawn exactly once');
  const { position, coarsePosition, coarseNormal } = near.geometry.attributes;
  assert(
    position.count >= 4500 * 3 && position.count === coarsePosition.count && position.count === coarseNormal.count
  );
  assert(
    position.array.some((v, i) => Math.abs(v - coarsePosition.array[i]) > 0.04),
    'chipped surface'
  );
  assert(near.geometry.attributes.normal.array.every(Number.isFinite));
  const unique = new Set();
  for (const batch of [mesh, near]) {
    const a = batch.instanceMatrix.array;
    for (let i = 12; i < batch.count * 16; i += 16) {
      assert(Math.abs(a[i] - ice.eye.x) < width * 0.501);
      assert(Math.abs(a[i + 2] - ice.eye.z) < width * 0.501);
      unique.add([a[i], a[i + 1], a[i + 2]].join(','));
    }
  }
  assert.equal(unique.size, data.length / 4);
  detailed += near.count;
}
assert(detailed > 0 && detailed < 550, 'only close fragments use the detailed draw');
camera.position.copy(ice.normal).multiplyScalar(2);
ice.place(ice.pos, camera, 0.02, true);
assert(
  ice.swarms.every((s) => s.near.count === 0 && !s.near.visible),
  'distant debris uses only the coarse surface'
);
camera.position.set(0, 0, 0);
ice.place(sim.ship.pos, camera, 0.02, false);
assert(!ice.group.visible);
ice.place(sim.body('Earth').pos, camera, 0.02, true);
assert(!ice.group.visible);
flight.release();
assert(!flight.target && !flight.skimming);
console.log('ICE PASS: orbital velocity, clearance, travel, recycling, lazy allocation and scale culling');
