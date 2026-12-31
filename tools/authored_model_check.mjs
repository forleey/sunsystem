import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadAuthoredModel, whitewashObject } from '../js/models.js';

// Node has fetch but not the browser's transfer-progress event.
if (!globalThis.ProgressEvent) globalThis.ProgressEvent = class extends Event {
  constructor(type, init) { super(type); Object.assign(this, init); }
};
const vertices = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
const gltf = {
  asset: { version: '2.0' }, scene: 0,
  scenes: [{ nodes: [0, 1] }],
  nodes: [{ mesh: 0, translation: [4, 2, 10] }, { mesh: 0, translation: [-4, 2, 10] }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: {
    baseColorFactor: [0.2, 0.4, 0.6, 1], metallicFactor: 0.95, roughnessFactor: 0.27,
  }, emissiveFactor: [0.1, 0.02, 0] }],
  buffers: [{ byteLength: vertices.byteLength, uri: `data:application/octet-stream;base64,${Buffer.from(vertices.buffer).toString('base64')}` }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: vertices.byteLength }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
};
const url = `data:model/gltf+json;base64,${Buffer.from(JSON.stringify(gltf)).toString('base64')}`;
const first = await loadAuthoredModel(url);
const second = await loadAuthoredModel(url);
const meshes = root => { const result = []; root.traverse(n => { if (n.isMesh) result.push(n); }); return result; };
const a = meshes(first), b = meshes(second);
assert.equal(a.length, 2);
assert.equal(first.scale.x, 0.001);
assert.equal(first.rotation.y, Math.PI);
first.updateMatrixWorld(true);
const p = a[0].getWorldPosition(new THREE.Vector3());
assert.ok(p.distanceTo(new THREE.Vector3(-0.004, 0.002, -0.01)) < 1e-12, 'origin is not recentered');
assert.equal(a[0].material, a[1].material, 'shared materials stay shared within one ship');
assert.notEqual(a[0].material, b[0].material, 'different ships have independent material state');
assert.equal(a[0].material.metalness, 0.95);
assert.equal(a[0].material.roughness, 0.27);
assert.deepEqual(a[0].material.color.toArray(), [0.2, 0.4, 0.6]);
whitewashObject(first);
assert.deepEqual(a[0].material.color.toArray(), [0.2, 0.4, 0.6], 'fleet paint does not erase authored colour');
a[0].material.color.setRGB(1, 0, 0);
assert.deepEqual(b[0].material.color.toArray(), [0.2, 0.4, 0.6]);
const metres = await loadAuthoredModel(url, { scale: 1, yaw: 0 });
assert.equal(metres.scale.x, 1);
assert.equal(metres.rotation.y, 0);
await assert.rejects(loadAuthoredModel('data:model/gltf+json;base64,bm90IGpzb24='), 'asset failure propagates to caller fallback');
console.log('AUTHORED_MODEL PASS: metric origin, orientation, PBR, shared clones, failure');
