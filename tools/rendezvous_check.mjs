import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Sim } from '../js/physics.js';
import { Fleet } from '../js/fleet.js';
import { Rendezvous } from '../js/rendezvous.js';
import { keyCode } from '../js/keys.js';

for (const [code, key, expected] of [
  ['KeyY', 'z', 'KeyY'],
  ['k', 'k', 'KeyK'],
  ['', 'v', 'KeyV'],
  ['Unidentified', 'N', 'KeyN'],
  [' ', ' ', 'Space'],
  ['Digit0', '0', 'Digit0'],
  ['7', '7', 'Digit7'],
  ['', 'Escape', 'Escape'],
  ['', 'ArrowUp', 'ArrowUp'],
  ['', 'Shift', 'ShiftLeft'],
  ['', '`', 'Backquote'],
])
  assert.equal(keyCode({ code, key }), expected);
const sim = new Sim();
const fleet = new Fleet(new THREE.Scene(), sim);
const view = { quat: new THREE.Quaternion(), angVel: new THREE.Vector3() };
const route = new Rendezvous(sim, fleet, view);
const pos = new THREE.Vector3();
const tick = (dt) => {
  sim.step(dt, false);
  fleet.tick(sim.time);
  return route.update(dt);
};
const checkPose = (port) => {
  const p = sim.ship.pos,
    t = port.pos;
  pos.set(p.x - t.x, p.z - t.z, t.y - p.y);
  assert(pos.distanceTo(route.offset) < 0.000002, port.name + ' follows the moving port within 2 mm');
  assert(Math.abs(route.local.length() - route.range) < 1e-8);
  if (route.local.z < port.radiusKm * 1.22) {
    assert(route.local.x === 0 && route.local.y === 0);
    assert(view.quat.angleTo(port.attitude) < 1e-6, 'aligned to the exact docking axis');
    assert(route.local.z >= route.berth - 1e-8);
  }
};
assert.equal(route.dock(), false);
let ports = 0;
for (const object of fleet.objects) {
  route.follow(object);
  if (object.kind !== 'station') {
    assert(!route.port && !route.dock());
    tick(0.02);
    assert(route.range > object.radiusKm);
    continue;
  }
  ports++;
  const hold = route.local.clone();
  assert(route.dock());
  assert(!route.dock());
  let n = 0,
    events = [];
  while (route.phase === 'approach') {
    assert(n++ < 500);
    const event = tick(n % 2 ? 0.019 : 0.033);
    if (event) events.push(event);
    checkPose(object);
  }
  assert.deepEqual(events, ['docked']);
  assert.equal(route.phase, 'docked');
  tick(20);
  checkPose(object);
  assert.equal(route.speed, 0);
  assert(route.launch());
  assert(!route.launch());
  assert.equal(tick(5), 'hold');
  assert(hold.distanceTo(route.local) < 1e-8);
  for (const at of [0.05, 1.18, 4.4, 5.8]) {
    route.dock();
    tick(at);
    const before = route.local.clone();
    route.launch();
    tick(0);
    assert(route.local.distanceTo(before) < 1e-9, 'abort continuous at ' + at);
    assert.equal(tick(5), 'hold');
    assert(hold.distanceTo(route.local) < 1e-8);
  }
  assert(route.dock(true));
  assert.equal(tick(0), 'docked');
  checkPose(object);
  assert.equal(route.shelter, 1);
  assert(route.launch(true));
  assert.equal(tick(0), 'hold');
  checkPose(object);
  assert.equal(route.shelter, 0);
  // A continuous inward command brakes outside the station. A release
  // settles in this frame, including for the small near-Earth station.
  route.pulseJets();
  tick(0.12);
  assert(route.speed > 0 && route.range < hold.length());
  for (let j = 0; j < 350; j++) {
    route.update(1 / 30, true);
    assert(route.range >= route.clearance - 1e-9);
  }
  assert(route.range < route.clearance * 1.01);
  route.update(2);
  assert.equal(route.speed, 0);
  for (const x of [0, -0.42, 0.58]) {
    route.local.set(x, 0, -1.7).multiplyScalar(object.radiusKm);
    route.place();
    const behind = route.local.clone();
    assert(route.dock());
    assert.equal(route.shelter, 0);
    while (route.phase === 'approach') {
      tick(0.02);
      if (route.range < route.clearance) assert(route.local.z > 0 && route.local.x === 0 && route.local.y === 0);
    }
    assert.equal(route.phase, 'docked');
    route.launch();
    tick(5);
    assert(route.local.distanceTo(behind) < 1e-8, 'safe return to original bearing');
  }
  route.release();
  assert(!route.guided && !route.target);
}
assert.equal(ports, 7);
console.log(
  'RENDEZVOUS PASS: controls, moving ports, protected axis, cancellation, launch and reduced motion at all seven stations'
);
