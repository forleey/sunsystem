import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Walk } from '../js/interior/walk.js';
import { WALK } from '../js/interior/config.js?v=110';

let used = 0;
const control = {
  position: { x: 0, y: WALK.eye, z: -1 },
  range: 1.5,
  prompt: () => 'E  close armour',
  use: () => { used++; },
};
const deck = {
  spawn: { x: 0, y: 0, z: 0, yaw: 0 },
  solids: [], rooms: {}, seats: {},
  ladder: { foot: { x: 10, y: 0, z: 10 } },
  interactions: [control],
};
const walk = new Walk({ deck, camera: new THREE.PerspectiveCamera() });
assert.equal(walk.prompt(), 'E  close armour', 'looking at reachable control shows its prompt');
assert.equal(walk.use(), true, 'use consumes control interaction');
assert.equal(used, 1);
walk.yaw = Math.PI;
assert.equal(walk.prompt(), null, 'control behind player does not steal E');
assert.equal(walk.use(), false);
assert.equal(used, 1);
walk.yaw = 0;
control.position.z = -3;
assert.equal(walk.prompt(), null, 'out-of-reach control cannot be used');
control.position.z = -1;

walk.state = 'seated';
walk.seat = { yawFree: true, pitch: [-1, 1] };
assert.equal(walk.prompt(), 'E  close armour', 'seated operator can reach control');
walk.step(0, { use: true });
assert.equal(used, 2);
assert.equal(walk.state, 'seated', 'using control does not leave seat');
walk.yaw = Math.PI;
assert.equal(walk.prompt(), 'E  stand up', 'looking away preserves ladder exit prompt');
let stood = false;
walk.stand = () => { stood = true; };
walk.step(0, { use: true });
assert.ok(stood, 'looking away preserves normal E action');
walk.state = 'walk';
delete deck.interactions;
assert.equal(walk.prompt(), null, 'old decks without controls remain supported');
console.log('WALK_INTERACTION PASS: reach, gaze, seated use, exit and legacy decks');

for (const code of ['KeyE', 'e', '']) {
  walk.onKey({ type: 'keydown', key: 'e', code, repeat: false, target: { tagName: 'BODY' } });
  assert.ok(walk.readInput().use, `E works with keyboard code ${code || '(absent)'}`);
}
