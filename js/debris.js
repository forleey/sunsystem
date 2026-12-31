// Fractured ore and ring ice. Distort the entire surface at shared vertex
// positions, then shade separate facets. A field submits one draw per size.
import * as THREE from 'three';
import { finishAlloy } from './models.js?v=116';

const TAU = Math.PI * 2;
export function seeded(i) {
  return () => (i = (Math.imul(1664525, i) + 1013904223) >>> 0) / 4294967296;
}

function fragment(seed, detail, ice) {
  const rng = seeded(seed);
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const cuts = Array.from({ length: 6 }, () => ({
    x: rng() * 2 - 1,
    y: rng() * 2 - 1,
    z: rng() * 2 - 1,
    d: 0.48 + 0.28 * rng(),
    width: 0.03 + 0.19 * rng(),
  }));
  const colour = new Float32Array(p.count * 3);
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      y = p.getY(j),
      z = p.getZ(j);
    const f = Math.sin(x * 4.08 + seed * 0.881 - y * 1.32) * Math.cos(z * 5.2 + y * 2.3 + x * 3.2);
    const g = Math.sin(x * 14.45 + y * 7.2 + z * 10.4 + seed * 0.56) * Math.cos(y * 8.7 + z * 6.6);
    let r = 0.977 + 0.221 * f + 0.117 * g;
    for (const c of cuts) {
      const d = c.x * x + c.y * y + c.z * z;
      r -= Math.min(c.width, Math.max(0, d - c.d));
    }
    const h = 1 + 0.075 * Math.sin(34.2 * y + 3.2 * f);
    p.setXYZ(j, x * r * h, y * r, z * r);
    const value = 0.41 + 0.6 * Math.max(0.01, r - 0.52) + 0.145 * g;
    colour.set(ice ? [value * 0.56, value * 0.85, value] : [value, value * (h - 0.18), value * 0.68], j * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export function rubble(count, seed, detail, ice = false) {
  const m = new THREE.MeshStandardMaterial({
    color: ice ? 0xbadcec : 0x776861,
    metalness: ice ? 0.29 : 0.24,
    roughness: ice ? 0.29 : 0.81,
    emissive: ice ? 0x102638 : 0x050303,
    emissiveIntensity: ice ? 0.32 : 0.18,
    vertexColors: true,
  });
  if (!ice) {
    m.name = 'ore';
    m.emissive.setHex(0);
    finishAlloy(m);
  }
  const rock = new THREE.InstancedMesh(fragment(seed, detail, ice), m, count);
  rock.frustumCulled = false;
  return rock;
}

// Conservative envelopes around the exact instance transforms. Layer
// motion is shared with rendering, and local flight sweeps the whole step
// against each sphere so fast thrust cannot skip the smallest fragments.
class OreField {
  constructor(layers, unitKm) {
    this.unit = unitKm;
    this.matrix = new THREE.Matrix4();
    this.normal = new THREE.Vector3();
    this.step = new THREE.Vector3();
    this.layers = layers.map((mesh) => {
      const bounds = mesh.geometry.boundingSphere;
      const rocks = [];
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, this.matrix);
        const sphere = bounds.clone().applyMatrix4(this.matrix);
        const radius = sphere.radius * unitKm + 0.028;
        rocks.push({ centre: sphere.center, position: new THREE.Vector3(), radius });
      }
      return { mesh, rocks };
    });
  }

  update(field) {
    field.updateMatrix();
    for (const { mesh, rocks } of this.layers) {
      mesh.updateMatrix();
      this.matrix.copy(mesh.matrix);
      if (mesh.parent === field) this.matrix.premultiply(field.matrix);
      for (const rock of rocks) {
        rock.position.copy(rock.centre).applyMatrix4(this.matrix).multiplyScalar(this.unit);
      }
    }
  }

  deflect(point, previous, velocity) {
    const movement = this.step;
    if (previous) movement.subVectors(point, previous);
    else movement.setScalar(0);
    const length = movement.length();
    let hit = false;
    for (const { rocks } of this.layers)
      for (const { position, radius } of rocks) {
        const limit = radius + length;
        const delta = point.distanceToSquared(position);
        if (delta > limit * limit) continue;
        const n = this.normal;
        if (previous && length > 0) {
          n.subVectors(previous, position);
          const b = n.dot(movement),
            c = n.lengthSq() - radius * radius;
          const det = b * b - length * length * c;
          if (b < 0 && c >= 0 && det >= 0) {
            const enter = (-b - Math.sqrt(det)) / (length * length);
            if (enter >= 0 && enter <= 1) {
              n.addScaledVector(movement, enter).normalize();
              point.addScaledVector(n, -(1 - enter) * n.dot(movement));
              velocity?.addScaledVector(n, Math.max(0, -n.dot(velocity)));
              hit = true;
              continue;
            }
          }
        }
        if (delta >= radius * radius) continue;
        n.subVectors(point, position);
        if (delta < 1e-12) n.set(0, 0, 1);
        else n.normalize();
        point.copy(position).addScaledVector(n, radius);
        velocity?.addScaledVector(n, Math.max(0, -n.dot(velocity)));
        hit = true;
      }
    return hit;
  }
}

// A seam runs behind K-7, roughly parallel to the cranes. Keeping the
// forward cone clear gives the mobile clamps and the approach room to move.
export function mineTail(model, unitKm = 1) {
  const field = new THREE.Group();
  field.name = 'Tailings';
  const rng = seeded(6619),
    pose = new THREE.Object3D();
  for (const [count, seed, detail, scale] of [
    [49, 113, 5, 44],
    [233, 191, 2, 19],
    [587, 234, 0, 4],
  ]) {
    const mesh = rubble(count, seed, detail);
    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.58) * 2340;
      const z = -221 - rng() * 1370;
      const y = x * 0.29 + 0.13 * z + (rng() + rng() + rng() - 1.54) * 286;
      const r = scale * (0.2 + 0.95 * rng() ** 2);
      pose.position.set(x, y, z);
      pose.rotation.set(TAU * rng(), TAU * rng(), TAU * rng());
      pose.scale.set(r * (0.77 + 0.9 * rng()), r * (0.54 + 0.53 * rng()), r);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      const k = 0.21 + 0.84 * rng();
      mesh.setColorAt(i, new THREE.Color(k, k * (0.69 + 0.47 * rng()), k * 0.88));
    }
    field.add(mesh);
  }
  // A few crags in the foreground, outside the flight corridor.
  const near = rubble(13, 82, 8);
  const crags = [
    [-184, 57, 85, 34],
    [212, -51, 69, 37],
    [-154, -71, 72, 12],
    [174, 82, -46, 21],
    [-202, -48, 43, 22],
    [156, -19, -118, 27],
    [-187, 29, 94, 8],
    [-138, 37, 77, 6],
    [179, -72, 47, 11],
    [173, -33, 57, 6],
    [-167, -41, 68, 5],
    [190, 56, -21, 8],
    [205, 14, 37, 12],
  ];
  crags.forEach(([x, y, z, r], i) => {
    pose.position.set(x, y, z);
    pose.rotation.set(rng() * TAU, rng() * TAU, rng() * TAU);
    pose.scale.set(r, r * 0.74, r * 0.93);
    pose.updateMatrix();
    near.setMatrixAt(i, pose.matrix);
  });
  near.name = 'Outcrop';
  model.add(field, near);
  const obstacles = new OreField([...field.children, near], unitKm);
  const update = (time, visible) => {
    field.visible = near.visible = visible;
    if (!visible) return;
    field.rotation.z = 0.019 * Math.sin(time * 0.156);
    near.rotation.z = 0.052 * Math.sin(time * 0.107);
    for (const [i, rocks] of field.children.entries()) {
      rocks.position.x = 18 * Math.sin(time * (0.12 + i * 0.032));
      rocks.position.y = 13 * Math.sin(time * (0.13 + i * 0.031));
    }
    obstacles.update(field);
  };
  update.obstacles = obstacles;
  return update;
}
