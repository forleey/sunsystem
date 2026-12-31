import assert from 'node:assert/strict';
import * as THREE from 'three';
import { InteriorLighting } from '../js/interior/lighting.js';

const scene = new THREE.Scene(),
  renderer = { shadowMap: {} };
const lighting = new InteriorLighting({ scene, renderer });
const sun = { pos: { x: 0, y: 0, z: 0 }, r: 1 };
const planet = { pos: { x: 100, y: 0, z: 0 }, r: 10 };
const sim = { ship: { pos: { x: 80, y: 0, z: 0 } }, bodies: [sun, planet] };
const shipView = { quat: new THREE.Quaternion() };
lighting.update({ sim, shipView });
assert.equal(scene.environment, null, 'no studio illumination');
assert.ok(
  lighting.ambient.intensity > 0 && lighting.ambient.intensity < lighting.sun.intensity * 0.1,
  'faint ambient preserves sunlight contrast'
);
assert.equal(scene.children.filter((o) => o.isHemisphereLight).length, 0);
assert.equal(lighting.practicals.length, 6);
assert.ok(
  lighting.practicals.every((l) => l.intensity === 0),
  'No light leaks before boarding'
);
const lamp = (room, x, watts) => ({
  room,
  position: new THREE.Vector3(x, 0, 0),
  watts,
  range: 2.8,
  color: new THREE.Color(0xffdefc),
});
const wall = { visible: false, userData: { transmission: 0 } };
const hall = { visible: true, userData: { transmission: 1 } };
const deck = {
  loaded: true,
  zones: new Map([
    ['cockpit', wall],
    ['sleeping', wall],
    ['galley', wall],
    ['corridor', hall],
  ]),
  lamps: [lamp('cockpit', 0, 5), lamp('corridor', 1, 2)],
};
const eye = new THREE.Vector3();
lighting.update({ sim, shipView, deck, eye });
assert(!lighting.sun.visible, 'no sun through a sealed bulkhead');
assert.deepEqual(
  lighting.practicals.map((l) => l.intensity),
  [2, 0, 0, 0, 0, 0]
);
wall.visible = true;
wall.userData.transmission = 0.35;
lighting.update({ sim, shipView, deck, eye });
assert.equal(lighting.practicals[0].intensity, 1.75, 'partly open hatch');
wall.userData.transmission = 1;
lighting.update({ sim, shipView, deck, eye });
assert.equal(lighting.practicals[0].intensity, 5);
assert.equal(lighting.practicals[0].distance, 2.8);
for (let i = 0; i < 7; i++) deck.lamps.push(lamp('corridor', i + 2, 1));
lighting.update({ sim, shipView, deck, eye });
assert.deepEqual(
  lighting.practicals.map((l) => l.position.x),
  [0, 1, 2, 3, 4, 5],
  'only the nearest strong sources'
);
eye.x = 8;
lighting.update({ sim, shipView, deck, eye });
assert.equal(lighting.practicals[0].position.x, 8, 'the light pool follows the viewpoint');
assert.equal(lighting.sun.visible, true, 'dayside sunlight');
assert.deepEqual(lighting.sun.shadow.mapSize.toArray(), [2048, 2048]);
assert.ok(lighting.dir.distanceTo(new THREE.Vector3(-1, 0, 0)) < 1e-10);
shipView.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4);
lighting.update({ sim, shipView });
const expected = new THREE.Vector3(-1, 0, 0).applyQuaternion(shipView.quat.clone().invert());
assert.ok(lighting.dir.distanceTo(expected) < 1e-10, 'Sun follows ship attitude');
sim.ship.pos.x = 120;
lighting.update({ sim, shipView });
assert.equal(lighting.sun.visible, false, 'planet occludes the actual Sun');
assert.equal(lighting.sun.intensity, 0);
sim.ship.pos.y = 30;
lighting.update({ sim, shipView });
assert.ok(lighting.sun.intensity > 0, 'Sun returns outside the planet shadow');
const direct = lighting.sun.intensity;
lighting.update({ sim, shipView, shelter: 0.5 });
assert.equal(lighting.sun.intensity, direct * 0.5);
lighting.update({ sim, shipView, shelter: 1 });
assert.equal(lighting.sunVisibility, 0, 'no solar shafts through the service bay');
console.log('CABIN_LIGHTING PASS: aperture spill, moving light pool, solar attitude, eclipse and recovery');
