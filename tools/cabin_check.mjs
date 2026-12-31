import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { buildDeck } from '../js/interior/deck.js';
import { Walk } from '../js/interior/walk.js';
import { DeckTour } from '../js/interior/tour.js';
import { exerciseDoors, probeWindows } from '../js/interior/selftest.js';
import { poses, point, floor, rooms } from '../js/interior/plan.js';

// Use the browser's loader, unpacked GLB metadata and shipping door matrices.
const requests = new Set();
globalThis.ProgressEvent ??= class extends Event {
  constructor(type, init) {
    super(type);
    Object.assign(this, init);
  }
};
globalThis.fetch = async ({ url }) => {
  const file = new URL(url);
  assert.equal(file.protocol, 'file:');
  assert.match(file.pathname, /\/assets\/void\/cabin(?:_\w+)?\.glb$/);
  requests.add(file.pathname);
  const data = await readFile(file);
  return new Response(data, { headers: { 'Content-Length': data.length } });
};

const deck = buildDeck(new THREE.Scene());
const walk = (deck.player = new Walk({ deck, camera: new THREE.PerspectiveCamera() }));
assert.equal(requests.size, 0, 'No cabin download before boarding');
const first = deck.load();
assert.equal(first, deck.load(), 'Rapid re-entry reuses a pending load');
const stats = await first;
assert.deepEqual(Object.keys(rooms), [
  'cockpit',
  'corridor',
  'sleeping',
  'galley',
  'wash',
  'medical',
  'life',
  'workshop',
  'cargo',
  'airlock',
  'engineering',
]);
assert.equal(requests.size, 11);
assert.equal(deck.doors.length, 10);
assert.equal(deck.zones.size, 11);
assert.equal(new Set(Object.values(rooms).map((r) => r.code)).size, 11);
assert(stats.triangles < 370000 && stats.batches < 250);
const print = new Set();
for (const [id, zone] of deck.zones) {
  const extras = JSON.parse(zone.getObjectByName('body').userData.manifest);
  assert.equal(extras.room, id);
  assert(extras.solids.length && extras.lights.length);
  for (const [kind, label, , w, h, x, y, color] of extras.faces) {
    assert(w > 0 && h > 0);
    assert(Math.abs(new THREE.Vector3(...x).dot(new THREE.Vector3(...y))) < 0.001, 'square panel ' + label);
    print.add([kind, label, color].join('|'));
  }
  for (const [kind, label] of [
    ['bay', rooms[id].code],
    ['legend', rooms[id].tag.toUpperCase()],
  ]) {
    print.add([kind, label, rooms[id].light].join('|'));
  }
}
assert(print.size <= 96, 'All signs fit the single instrument texture');
const hits = probeWindows(deck.group);
assert.equal(hits.length, 7);
for (const p of hits) assert(p.clear, p.name + ' blocked by ' + p.blockedBy);
const clear = () => {
  const body = walk.bodyBox(walk.pos);
  for (const s of deck.solids) assert(!walk.overlaps(body, s), walk.roomAt() + ' inside ' + s.tag);
  assert(walk.groundUnder(walk.pos, 0.12) !== null, 'No floor at ' + walk.pos.toArray());
};
for (const [name, p] of Object.entries(poses)) {
  walk.poseStand(p.feet, p.yaw, p.pitch);
  assert.equal(walk.roomAt(), p.id, name);
  clear();
}
for (const seat of Object.values(deck.seats)) {
  walk.poseStand(seat.stand);
  clear();
  walk.step(0.01, { use: true });
  assert.equal(walk.seat, seat, seat.name + ' sits');
  assert(walk.camera.position.distanceTo(seat.eye) < 1e-6);
  walk.step(0.01, { use: true });
  assert.equal(walk.seat, null);
  assert.equal(walk.roomAt(), seat.room);
  clear();
}

// The base plate is the widest piece of each half-door. Its transformed
// bounding box must track its own collision on all four wall orientations.
deck.reset();
const leaves = deck.group.getObjectByName('hatches_leaf_oil');
assert(leaves?.isInstancedMesh && leaves.count === 20);
const temp = new THREE.Matrix4();
leaves.geometry.computeBoundingBox();
for (const progress of [0, 0.23, 0.5, 0.78, 1]) {
  for (const door of deck.doors) {
    door.progress = progress;
    door.pose();
  }
  deck.syncDoors();
  deck.doors.forEach(({ solids, spec, normal }, i) => {
    for (const [half, s] of solids.entries()) {
      leaves.getMatrixAt(2 * i + half, temp);
      const box = leaves.geometry.boundingBox.clone().applyMatrix4(temp);
      for (const face of ['min', 'max'])
        for (const axis of [normal, spec.slide]) {
          assert(Math.abs(box[face][axis] - s[face][axis]) < 0.012, spec.id + ' misaligned leaf ' + half);
        }
    }
  });
}
deck.reset();
const step = (dt, guided) => {
  deck.animate({ dt, reduced: true });
  walk.update(dt, guided);
};
// Deliberately rush a closed door, then walk through it normally.
const door = deck.doors.find((d) => d.spec.id === 'sleeping');
walk.poseStand(point('sleeping', [0, 0, 0.49]), door.spec.yaw);
for (let i = 0; i < 11; i++) step(1 / 60, { fwd: 1 });
assert(walk.pos.x > door.spec.center.x + 0.35 && door.progress > 0 && door.progress < 0.5);
clear();
const prev = walk.pos.clone(),
  travel = door.progress;
const route = exerciseDoors({ deck, walk, mode: 'walk', update: step });
assert.equal(route.checked.length, 10);
assert(walk.pos.equals(prev) && door.progress === travel, 'Live test restores position and motor');
const rotors = [];
deck.group.traverse((node) => {
  if (node.userData.rate && node.userData.axis?.isVector3) rotors.push(node);
});
assert.equal(rotors.length, 5);
for (const rotor of rotors) {
  const old = rotor.quaternion.clone();
  deck.animate({ dt: 0.03, reduced: true });
  assert(rotor.quaternion.equals(old));
  deck.animate({ dt: 0.03 });
  assert(rotor.quaternion.angleTo(old) > 0.001);
}
// The tour must complete across every threshold with realistic and stalled
// animation frames, including a mid-motion restore of the guide.
for (const dt of [1 / 60, 0.24]) {
  deck.reset();
  const p = poses.cockpit_wide;
  walk.poseStand(p.feet, p.yaw, p.pitch);
  let guide = new DeckTour('cockpit_wide');
  const visited = new Set(),
    crossed = new Set();
  for (let frame = 0; !guide.done && frame < 185 / dt; frame++) {
    if (frame === Math.round(8.76 / dt)) guide = new DeckTour('cockpit_wide', guide.save());
    step(dt, guide.drive(walk, dt));
    visited.add(walk.roomAt());
    for (const d of deck.doors) if (d.open) crossed.add(d.spec.id);
    assert(walk.grounded && Math.abs(walk.pos.y - floor) < 0.002);
    clear();
  }
  assert(guide.done, 'Rundgang blocked at ' + guide.index);
  assert.equal(visited.size, 11);
  assert.equal(crossed.size, 10);
  assert.equal(walk.roomAt(), 'engineering');
}
console.log(
  'CABIN PASS: 11 locations, 10 two-way doors, moving collisions, 3 seats, 7 open windows, 5 rotors and guided walk'
);
