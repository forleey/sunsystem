// Props of the ship interior (M3): CC0 photoscans from R2 (models/interior/,
// written by tools/interior_assets.sh), placed from the tables in
// hull_frame.js. An entry is { name, x, y, z, yaw, size, solid? } in the hull
// frame: the prop stands with its bounding-box bottom centre at (x, y, z),
// turned by yaw about Y (hull yaw 0 faces the nose), scaled so its longest
// edge is `size` metres. `solid` adds the placed bounding box to the walk
// solids. Materials are cloned per placement and get the soft terminator.
import * as THREE from 'three';
import { fetchInteriorModel, SOFT_TERMINATOR } from '../models.js?v=104';
import { hullToInterior } from './hull_frame.js?v=104';

const soft = (m) => {
  const c = m.clone();
  c.defines = { ...(c.defines || {}), [SOFT_TERMINATOR]: '' };
  if (c.map) c.map.anisotropy = 4;
  return c;
};

const _box = new THREE.Box3(), _size = new THREE.Vector3();

// Places every entry into group; resolves when all are placed or failed.
// Returns a promise of { placed, failed, triangles }.
export function placeProps(group, entries, { solids = null } = {}) {
  const stats = { placed: 0, failed: 0, triangles: 0 };
  return Promise.all(entries.map((e) => fetchInteriorModel(e.name).then((tpl) => {
    const obj = tpl.clone(true);
    obj.traverse((n) => {
      if (!n.isMesh) return;
      n.material = Array.isArray(n.material) ? n.material.map(soft) : soft(n.material);
      n.castShadow = false; n.receiveShadow = false;
      const idx = n.geometry.index;
      stats.triangles += (idx ? idx.count : n.geometry.attributes.position.count) / 3;
    });
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, e.yaw + Math.PI, 0);      // hull yaw -> interior yaw (the frames differ by a half turn)
    obj.updateMatrixWorld(true);
    _box.setFromObject(obj);
    _box.getSize(_size);
    const s = e.size / Math.max(_size.x, _size.y, _size.z);
    obj.scale.setScalar(s);
    obj.updateMatrixWorld(true);
    _box.setFromObject(obj);
    const p = hullToInterior(e.x, e.y, e.z);
    obj.position.set(p.x - (_box.min.x + _box.max.x) / 2, p.y - _box.min.y, p.z - (_box.min.z + _box.max.z) / 2);
    obj.updateMatrixWorld(true);
    obj.name = `prop:${e.name}`;
    group.add(obj);
    if (solids && e.solid) {
      _box.setFromObject(obj);
      solids.push({
        min: { x: _box.min.x, y: _box.min.y, z: _box.min.z },
        max: { x: _box.max.x, y: _box.max.y, z: _box.max.z },
        tag: `prop:${e.name}`,
      });
    }
    stats.placed++;
  }).catch((err) => {
    stats.failed++;
    console.warn('interior prop failed:', e.name, err && err.message);
  }))).then(() => { stats.triangles = Math.round(stats.triangles); return stats; });
}
