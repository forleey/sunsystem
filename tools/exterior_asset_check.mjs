// Exercise the actual player download, including the shared material field
// applied at runtime. The authoring folder is optional on a clean checkout.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { assetUrl, finishAlloy } from '../js/models.js';

const bytes = await readFile(new URL(assetUrl('vesper')));
assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
assert(bytes.length < 1.5 * 1024 * 1024);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const { scene, parser } = await loader.parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  ''
);
assert(parser.json.extensionsRequired.includes('EXT_meshopt_compression'));
const surfaces = new Map();
scene.traverse((n) => {
  if (!n.isMesh) return;
  const m = n.material,
    g = n.geometry;
  assert(m.isMeshStandardMaterial && m.vertexColors);
  const { position, normal, color } = g.attributes;
  assert(position.count === color.count && color.count === normal.count);
  assert(color.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
  assert(new Set(color.array).size > 1, 'baked shading on ' + m.name);
  assert(m.roughness > 0 && m.roughness <= 1 && m.metalness >= 0 && m.metalness <= 1);
  finishAlloy(m, false, 'vesper');
  surfaces.set(m.name, m);
});
const steel = { ...THREE.ShaderLib.standard, uniforms: {} };
surfaces.get('iron').onBeforeCompile(steel);
const coating = steel.uniforms.uPatina.value;
assert.equal(coating.image.width, 512);
assert.equal(coating.image.height, 512);
assert.equal(coating.wrapS, THREE.RepeatWrapping);
for (let i = 0; i < 4; i++) {
  const tones = new Set();
  for (let j = i; j < coating.image.data.length; j += 4) tones.add(coating.image.data[j]);
  assert(tones.size > 90, 'independent erosion, streak, relief and water channels');
}
for (const id of ['keel', 'shell', 'iron', 'oil', 'oxide', 'copper', 'bronze']) {
  const m = surfaces.get(id);
  assert(m?.defines.WEATHERED !== undefined, id + ' receives grime');
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  m.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uPatina.value, coating);
  assert.match(shader.fragmentShader, /diffuseColor.rgb = mix\(skinColor,decay/);
  assert.match(shader.fragmentShader, /roughnessFactor = clamp\(.+wetness/);
  assert.match(shader.fragmentShader, /metalnessFactor = mix\(.+oxide/);
  assert.match(shader.fragmentShader, /normal = normalize\(normal - bump/);
}
assert(!('WEATHERED' in surfaces.get('glass').defines));
assert(surfaces.get('jade').emissiveIntensity > 1);
console.log(
  'EXTERIOR_ASSET PASS: compressed Vesper, baked vertex shading and runtime PBR colour, metal, relief and wetness'
);
