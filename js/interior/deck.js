import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl, finishAlloy } from '../models.js?v=116';
import { CABIN } from './cabin_layout.js?v=116';
import { bounds, core, floor, floors, seats, point, poses, rooms, thresholds, volume } from './plan.js?v=116';
import { SlidingDoor } from './door.js?v=116';
import { InstrumentAtlas } from './instruments.js?v=116';

// The room code travels with the left leaf and the name with the right.
// On the reverse, both identify the passage. One dynamic batch for the deck.
function doorLettering(atlas, root, doors) {
  const faces = [],
    bindings = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const door of doors) {
    const { id, width, yaw } = door.spec;
    const x = new THREE.Vector3(1, 0, 0).applyAxisAngle(up, yaw);
    for (const face of [-1, 1]) {
      const destination = rooms[face > 0 ? id : 'corridor'];
      for (const side of [-1, 1]) {
        const anchor = point(id, [face * side * (width * 0.25 + 0.037), 1.736, face * 0.087]);
        const right = x.clone().multiplyScalar(face);
        const number = side === -1;
        faces.push([
          number ? 'bay' : 'legend',
          number ? destination.code : destination.tag.toUpperCase(),
          anchor.toArray(),
          number ? 0.262 : 0.349,
          number ? 0.172 : 0.121,
          right.toArray(),
          up.toArray(),
          destination.light,
        ]);
        bindings.push({ door, axis: right.multiplyScalar(side) });
      }
    }
  }
  const mesh = atlas.add(root, faces);
  if (!mesh) return;
  mesh.name = 'Pressure hatch markings';
  const attr = mesh.geometry.attributes.position;
  attr.setUsage(THREE.DynamicDrawUsage);
  const initial = attr.array.slice();
  mesh.frustumCulled = false;
  return () => {
    for (let i = 0; i < bindings.length; i++) {
      const { door, axis } = bindings[i];
      for (let j = 4 * i; j < 4 * i + 4; j++) {
        attr.setX(j, initial[3 * j] + axis.x * door.shift);
        attr.setZ(j, initial[3 * j + 2] + axis.z * door.shift);
      }
    }
    attr.needsUpdate = true;
  };
}

// The same double-faced leaf opens both ways, mirrored with a half turn.
// Keep each quantised mesh's original matrix after translation in metres.
function doorInstances(model, parent, doors, atlas) {
  const root = new THREE.Group();
  root.name = 'Pressure doors';
  parent.add(root);
  model.updateMatrixWorld(true);
  const entries = doors.map(({ spec: s }) =>
    new THREE.Matrix4().makeRotationY(s.yaw).setPosition(s.center.x, floor, s.center.z)
  );
  const temp = new THREE.Matrix4(),
    shift = new THREE.Matrix4(),
    flip = new THREE.Matrix4().makeRotationY(Math.PI);
  const batches = [];
  for (const part of ['portal', 'leaf']) {
    const template = model.getObjectByName(part);
    if (!template?.children.length) throw new Error('Missing hatch geometry ' + part);
    const moving = part === 'leaf';
    template.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const instance = new THREE.InstancedMesh(mesh.geometry, mesh.material, doors.length * (moving ? 2 : 1));
      instance.name = 'hatches_' + mesh.name;
      instance.frustumCulled = false;
      instance.castShadow = instance.receiveShadow = true;
      if (moving) instance.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      batches.push({ instance, moving, local: mesh.matrixWorld.clone() });
      root.add(instance);
    });
    template.removeFromParent();
  }
  const lettering = doorLettering(atlas, root, doors);
  let last;
  // Once a room is sealed, draw only its own frame and pair of leaves.
  return (only, moved) => {
    if (last === only && !moved) return;
    const first = only ? doors.indexOf(only) : 0,
      count = only ? 1 : doors.length;
    for (const { instance, moving, local } of batches) {
      if (last === only && !moving) continue;
      instance.count = count * (moving ? 2 : 1);
      for (let i = 0; i < count; i++) {
        const entry = entries[i + first];
        if (!moving) {
          instance.setMatrixAt(i, temp.copy(entry).multiply(local));
        } else {
          shift.makeTranslation(-doors[i + first].shift, 0, 0);
          instance.setMatrixAt(2 * i, temp.copy(entry).multiply(shift).multiply(local));
          instance.setMatrixAt(2 * i + 1, temp.copy(entry).multiply(flip).multiply(shift).multiply(local));
        }
      }
      instance.instanceMatrix.needsUpdate = true;
      instance.boundingSphere = null;
    }
    lettering?.();
    last = only;
  };
}

export function buildDeck(scene) {
  const group = new THREE.Group();
  group.name = 'Vesper';
  scene.add(group);
  const doors = thresholds.map((s) => new SlidingDoor(s));
  const spawn = poses.cockpit;
  const zones = new Map(),
    materials = new Set(),
    lamps = [],
    rotors = [];
  const entrances = new Map(doors.map((door) => [door.spec.id, door]));
  const aperture = (id) => (id === 'corridor' ? 1 : entrances.get(id).shift / CABIN.door.travel);
  let moveLeaves = null,
    pending = null,
    atlas = null;
  const deck = {
    group,
    doors,
    zones,
    lamps,
    rooms: bounds,
    spawn: { ...spawn.feet, yaw: spawn.yaw },
    seats,
    solids: [...floors, ...doors.flatMap((d) => d.solids)],
    interactions: [],
    loaded: false,
    error: null,
    player: null,
    corePos: core,
    triangles: 0,
    materials: 0,
    drawBatches: 0,
    textures: 0,
    syncDoors() {
      moveLeaves?.(null, true);
    },
    reset() {
      for (const door of doors) door.reset();
      deck.syncDoors();
    },
    animate({ dt, reduced = false }) {
      const player = deck.player;
      let changed = false;
      for (const door of doors) if (door.update(dt, player?.pos)) changed = true;

      const current = player?.roomAt() || 'corridor';
      // A closed door also stops light from the adjoining room. The
      // opening fraction is continuous from either side of the threshold.
      const passage = aperture(current);
      moveLeaves?.(passage > 0 ? null : entrances.get(current), changed);
      for (const [id, zone] of zones) {
        const exposure = id === current ? 1 : aperture(id) * passage;
        zone.userData.transmission = exposure;
        zone.visible = exposure > 0;
      }
      if (!reduced)
        for (const rotor of rotors) rotor.rotateOnAxis(rotor.userData.axis, dt * rotor.userData.rate);
      atlas?.update(reduced ? 0 : dt);
    },
  };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  deck.load = (onProgress = () => {}) => {
    if (pending) return pending;
    atlas = new InstrumentAtlas();
    // A room is a separately packed asset. Fetch on boarding only. No pop-in
    // when a second hatch opens, and no draw calls behind closed bulkheads.
    const loadRoom = async (id) => {
      const file = id === 'corridor' ? 'cabin' : 'cabin_' + id;
      const { scene: model } = await loader.loadAsync(assetUrl(file), (e) => onProgress(e.loaded, e.total));
      const info = JSON.parse(model.getObjectByName('body').userData.manifest);
      if (info.version !== CABIN.revision || info.room !== id) throw new Error('Wrong deck section ' + id);
      model.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        deck.triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
        deck.drawBatches++;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          m.defines = { ...m.defines, SOFT_TERMINATOR: '' };
          finishAlloy(m, true);
          materials.add(m);
        }
      });
      if (id === 'corridor') moveLeaves = doorInstances(model, group, doors, atlas);
      for (const item of info.solids) deck.solids.push(volume(id, item));
      for (const [p, color, watts, range] of info.lights) {
        lamps.push({ room: id, position: point(id, p), color: new THREE.Color(color), watts, range });
      }
      // The pivot is a parent, not the quantised mesh's own origin.
      const moving = [];
      model.traverse((n) => {
        if (n.userData.rate) moving.push(n);
      });
      for (const part of moving) {
        const pivot = new THREE.Group();
        pivot.position.fromArray(part.userData.pivot);
        pivot.userData.rate = part.userData.rate;
        pivot.userData.axis = new THREE.Vector3().fromArray(part.userData.axis);
        part.parent.add(pivot);
        pivot.add(part);
        part.position.sub(pivot.position);
        rotors.push(pivot);
      }
      // Exit signs face into the rooms. They stay visible even when the
      // passage is culled behind a closed door.
      if (id === 'corridor') {
        const signs = new THREE.Group();
        signs.position.y = floor;
        group.add(signs);
        atlas.add(
          signs,
          info.faces.filter((f) => f[0] === 'door')
        );
        atlas.add(
          model,
          info.faces.filter((f) => f[0] !== 'door')
        );
      } else atlas.add(model, info.faces);
      model.name = id;
      model.position.copy(point(id, [0, 0, 0]));
      model.rotation.y = rooms[id].entry[2] * Math.PI * 0.5;
      zones.set(id, model);
      group.add(model);
    };
    pending = Promise.all(Object.keys(rooms).map(loadRoom))
      .then(() => {
        atlas.finish();
        group.updateMatrixWorld(true);
        deck.materials = materials.size;
        deck.textures = atlas.textures;
        deck.loaded = true;
        deck.animate({ dt: 0 });
        return {
          triangles: deck.triangles,
          batches: deck.drawBatches,
          materials: deck.materials,
          textures: deck.textures,
        };
      })
      .catch((error) => {
        deck.error = error;
        throw error;
      });
    return pending;
  };
  return deck;
}
