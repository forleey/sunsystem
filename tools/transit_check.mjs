import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Fleet } from '../js/fleet.js';
import { Sim } from '../js/physics.js';
import { arrivalOffset, formationAngle } from '../js/framing.js';

const sim = new Sim(),
  fleet = new Fleet(new THREE.Scene(), sim);
const lanes = fleet.objects.filter((o) => o.lane);
assert.equal(lanes.length, 6);
const p = new THREE.Vector3(),
  q = p.clone(),
  v = p.clone(),
  snapshot = p.clone();
for (const world of sim.bodies) {
  const offset = arrivalOffset(world, sim.bodies[0]);
  assert(offset.length() > (world.def?.rings?.[1] || world.r), world.name);
}
for (const o of fleet.objects.filter((o) => o.kind === 'ship')) {
  assert(Math.abs(formationAngle(o, p).length() - 1) < 1e-9);
  assert(Math.abs(o.grp.quaternion.length() - 1) < 1e-9);
}
for (const o of lanes) {
  const { lane } = o;
  const avoid = new Set([lane.a, lane.b, lane.hub]);
  for (const port of fleet.objects) if (port.kind === 'station' && port.parent === lane.hub) avoid.add(port);
  for (let i = 0; i <= 2048; i++) {
    const t = (lane.seconds * i) / 1024;
    o.state(t, p);
    o.velAt(t, v);
    assert(Number.isFinite(v.length()) && v.length() < 300000);
    for (const body of avoid) {
      if (body.state) body.state(t, q);
      else q.copy(body.pos);
      assert(p.distanceTo(q) > o.radiusKm + (body.r || body.radiusKm), o.name + ' crossed ' + body.name);
    }
    if (i === 0) snapshot.copy(p);
    if (i === 2048 && !lane.a.state && !lane.b.state) {
      assert(snapshot.distanceTo(p) < 1e-4, 'closed lane in the frozen ephemeris');
    }
  }
}
// Compare inherited velocity to the actual change in position as both
// the simulation and the analytic port ephemerides advance.
for (let j = 0; j < 7; j++) {
  const h = 0.01,
    time = sim.time;
  const old = lanes.map((o) => {
    o.state(time, p);
    o.velAt(time, v);
    return { pos: p.clone(), vel: v.clone() };
  });
  sim.step(h, false);
  for (const [i, o] of lanes.entries()) {
    o.state(sim.time, q);
    o.velAt(sim.time, v);
    const velocity = q.sub(old[i].pos).divideScalar(h);
    assert(velocity.distanceTo(old[i].vel.lerp(v, 0.5)) < 0.002, o.name + ' velocity follows geometry');
  }
  sim.step(27.6, false);
}
console.log('TRANSIT PASS: six transfer lanes, safe endpoints, moving velocities and eleven orbits');
