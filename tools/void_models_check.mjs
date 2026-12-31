import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { rooms } from '../js/interior/plan.js';
import { stationActivity } from '../js/industry.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const ships = ['vesper', 'sentinel', 'kite', 'tender', 'caravan', 'leviathan', 'raider', 'warden'];
const stations = ['eclipse', 'spindle', 'oracle', 'chronos', 'reliquary', 'lattice', 'crescent'];
const sections = Object.keys(rooms).map((id) => (id === 'corridor' ? 'cabin' : 'cabin_' + id));
const unique = new Set();
const blocked = [];
for (const id of [...ships, ...stations, 'berth', ...sections, 'nadir']) {
  const bytes = await readFile(new URL('../assets/void/' + id + '.glb', import.meta.url));
  const { scene } = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ''
  );
  let calls = 0,
    triangles = 0,
    lit = 0;
  scene.traverse((n) => {
    if (!n.isMesh) return;
    const g = n.geometry;
    assert(g.attributes.normal && g.attributes.color && g.attributes.position.array.every(Number.isFinite));
    if (n.material.emissive.getHex()) lit++;
    triangles += g.index.count / 3;
    calls++;
  });
  const maxTriangles = sections.includes(id) ? 65000 : 180000;
  assert(lit > 0 && calls <= 32 && triangles >= 6000 && triangles <= maxTriangles, id);
  assert(
    bytes.length < (sections.includes(id) ? 0.55 : 1.5) * 1024 * 1024,
    id + ' too large for a single dynamic load'
  );
  assert(!unique.has(triangles), 'no duplicate hulls');
  unique.add(triangles);
  const box = new THREE.Box3().setFromObject(scene, true);
  const { x, y, z } = box.getSize(new THREE.Vector3());
  if (id === 'vesper') {
    assert(
      Math.abs(z - 32) < 0.1 && Math.abs(x - 19) < 0.1 && Math.abs(y - 8) < 0.22,
      'metric flight envelope'
    );
  }
  if (id === 'berth') {
    assert(z > 48 && z < 62, 'the service bay is in metres');
    const l = scene.getObjectByName('portJaw'),
      r = scene.getObjectByName('starboardJaw');
    assert(l.children.length && r.children.length && r !== l);
  }
  if (id === 'nadir') {
    // Every moving part turns about Z. Its minimum radius is invariant.
    const point = new THREE.Vector3();
    scene.updateMatrixWorld(true);
    scene.traverse((n) => {
      if (!n.isMesh) return;
      const attr = n.geometry.attributes.position;
      for (let j = 0; j < attr.count; j++) {
        point.fromBufferAttribute(attr, j).applyMatrix4(n.matrixWorld);
        assert(Math.hypot(point.x, point.y) > 26, 'clear passage through the lens');
      }
    });
    assert(scene.getObjectByName('rotor') && scene.getObjectByName('inner'));
  }
  if (stations.includes(id)) {
    // Port and the last approach are free for the whole ship at every rotor angle.
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 0, 89);
    const parts = ['rotor', 'inner', 'orbit', 'mantle']
      .map((name) => scene.getObjectByName(name))
      .filter(Boolean);
    const hit = new Set();
    for (let phase = 0; phase < 8; phase++) {
      for (const part of parts)
        part.rotation[['orbit', 'mantle'].includes(part.name) ? 'y' : 'z'] = (phase * Math.PI) / 4;
      scene.updateMatrixWorld(true);
      for (let i = 0; i <= 8; i++) {
        ray.ray.origin.set(
          i === 0 ? 0 : 5 * Math.sin((i * Math.PI) / 4),
          i === 0 ? 0 : 5 * Math.cos((i * Math.PI) / 4),
          110
        );
        const obstacle = ray.intersectObject(scene, true)[0];
        if (obstacle) hit.add(obstacle.object.name);
      }
    }
    if (hit.size) blocked.push([id, ...hit]);
    const update = stationActivity({ asset: id, model: scene });
    const mine = ['spindle', 'reliquary'].includes(id);
    const city = ['chronos', 'eclipse'].includes(id);
    if (mine || city) {
      const points = scene.getObjectByProperty('isPoints', true);
      assert(points?.isPoints && update, id + ' has working lights');
      update(1);
      const ferries = city ? scene.getObjectByProperty('isInstancedMesh', true) : null;
      const old = ferries?.instanceMatrix.array.slice();
      update(4.1);
      assert.equal(points.material.uniforms.clock.value, 4.1);
      if (city) {
        assert.equal(ferries.count, 16);
        assert.notDeepEqual(old, ferries.instanceMatrix.array);
        assert(ferries.instanceMatrix.array.every(Number.isFinite));
      } else {
        const vents = scene.getObjectByName('body').userData.vents;
        assert.equal(vents.length, 7 * (id === 'spindle' ? 6 : 5));
        assert.equal(points.geometry.attributes.position.count, (118 * vents.length) / 7);
        for (let i = 0; i < 2; i++) {
          const cable = scene.getObjectByName('winch' + i);
          const hook = scene.getObjectByName('winch' + i + 'Cargo');
          const { pulley, drop } = cable.userData;
          assert.equal(hook.userData.winch, cable.name);
          for (let sec = 0; sec < 21; sec += 0.25) {
            update(sec);
            assert(cable.scale.y >= 0.28 - 1e-8 && cable.scale.y <= 1);
            assert(Math.abs(cable.position.y + pulley * cable.scale.y - pulley) < 1e-5);
            assert(Math.abs(hook.position.y + drop * cable.scale.y - drop) < 1e-5);
          }
        }
      }
      update(24, false);
      assert(!points.visible && !ferries?.visible, 'cull subpixel work');
      if (id === 'reliquary') {
        const field = scene.getObjectByName('Tailings'),
          near = scene.getObjectByName('Outcrop');
        assert(!field.visible && !near.visible);
        update(25);
        assert(field.visible && near.visible);
        assert.equal(
          field.children.reduce((n, r) => n + r.count, near.count),
          882
        );
      }
    }
  }
  console.log(
    id,
    calls,
    'draws',
    triangles,
    'triangles',
    [x, y, z].map((v) => +v.toFixed(2))
  );
}
assert.deepEqual(blocked, [], 'flight path to the inner docking collar');
