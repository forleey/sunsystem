import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Sim } from '../js/physics.js';
import { Fleet } from '../js/fleet.js';
import { Rendezvous } from '../js/rendezvous.js';
import { IceField } from '../js/ice_field.js';
import { places, destination } from '../js/locations.js';
import { mineTail } from '../js/debris.js';

const scene = new THREE.Scene(),
  sim = new Sim(),
  fleet = new Fleet(scene, sim);
const ice = new IceField(scene, sim);
const view = { quat: new THREE.Quaternion(), angVel: new THREE.Vector3() };
const pilot = new Rendezvous(sim, fleet, view);
const gate = fleet.gate;
assert.equal(new Set(places.map(([id]) => id)).size, places.length);
for (const [id] of places) {
  const route = destination(id, sim, fleet, ice);
  assert(route?.mode);
  if (route.detail?.asset !== 'vesper' && !['vesper', 'jump', 'berth', 'Andromeda'].includes(id))
    assert(route.target || route.enemy || route.pose, id);
  if (route.detail && route.target?.kind === 'station') {
    pilot.follow(route.target);
    assert(
      new THREE.Vector3().fromArray(route.detail.eye).length() * route.target.grp.unitKm > pilot.clearance,
      id + ' safe start'
    );
    pilot.release();
  }
}
assert(!destination('unknown', sim, fleet, ice));
assert(!pilot.traverse());
pilot.follow(gate);
assert(!pilot.port && !pilot.dock());
for (const angle of [0, 1.9, Math.PI]) {
  pilot.local.set(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(3 * gate.radiusKm);
  pilot.place();
  const start = pilot.local.clone(),
    attitude = view.quat.clone();
  for (const t of [0.24, 1.6, 3.88, 5.66]) {
    assert(pilot.traverse());
    assert(!pilot.traverse());
    pilot.update(t);
    const p = pilot.local.clone();
    assert(pilot.launch());
    pilot.update(0);
    assert(p.distanceTo(pilot.local) < 1e-8, 'continuous cancellation');
    assert.equal(pilot.update(5), 'hold');
    assert(start.distanceTo(pilot.local) < 1e-8 && view.quat.angleTo(attitude) < 1e-6);
    assert.equal(gate.charge, 0);
  }
  assert(pilot.traverse());
  let event,
    frames = 0,
    previous = 0;
  do {
    assert(++frames < 450);
    sim.step(1 / 60, false);
    fleet.tick(sim.time);
    event = pilot.update(1 / 60);
    assert.equal(pilot.shelter, 0);
    assert(gate.charge >= previous && gate.charge <= 1);
    previous = gate.charge;
    if (pilot.range < pilot.clearance) {
      assert.equal(pilot.local.x, 0);
      assert.equal(pilot.local.y, 0);
      assert(pilot.local.z >= 0.02 && view.quat.angleTo(gate.attitude) < 1e-6);
    }
  } while (event !== 'crossed');
  pilot.release();
  assert(!pilot.guided && gate.charge === 0);
  pilot.follow(gate);
}
assert(pilot.traverse(true));
assert.equal(pilot.update(0), 'crossed');
pilot.release();

const mine = fleet.byName.get('Station K-7');
const move = mineTail(new THREE.Group(), mine.grp.unitKm);
const obstacles = (mine.grp.obstacles = move.obstacles);
assert.equal(
  obstacles.layers.reduce((n, l) => n + l.rocks.length, 0),
  882
);
move(0, true);
const block = obstacles.layers.at(-1).rocks[0];
const origin = block.position.clone(),
  p = origin.clone(),
  q = p.clone();
const v = new THREE.Vector3(0, 0, -10);
q.z += block.radius * 1.5;
p.z -= block.radius * 1.5;
assert(obstacles.deflect(p, q, v), 'even a step across the entire rock triggers the guard');
assert(p.z >= origin.z + block.radius - 1e-6);
assert(v.z >= 0);
move(13, true);
assert(block.position.distanceTo(origin) > 1);
pilot.follow(mine);
const hold = pilot.local.clone();
assert(pilot.dock());
let phase;
for (let i = 0; i < 420; i++) {
  move(i / 60, true);
  phase = pilot.update(1 / 60);
  for (const group of obstacles.layers) {
    for (const r of group.rocks)
      assert(pilot.local.distanceTo(r.position) > r.radius, 'clear flight corridor');
  }
  if (phase === 'docked') break;
}
assert.equal(phase, 'docked');
pilot.launch();
pilot.update(4);
assert(hold.distanceTo(pilot.local) < 0.001);
console.log(
  'PASS: ' + places.length + ' tour entries, Nadir crossing and aborts, ore clearance, station approach'
);
