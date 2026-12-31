// Camera positions in native model coordinates. Local offsets are applied
// before kilometre scaling, so the same close-ups work in orbit and the tour.
import * as THREE from 'three';

export const landmarks = {
  bow: {
    name: 'Bugfenster',
    place: 'Vesper',
    asset: 'vesper',
    target: [0.31, 0.51, -11.71],
    eye: [4.14, 1.55, -18.18],
  },
  drives: {
    name: 'Antriebsdeck',
    place: 'Vesper',
    asset: 'vesper',
    target: [4.51, 0.61, 8.72],
    eye: [11.62, 5.6, 17.08],
  },
  skyline: {
    name: 'Oberstadt',
    place: 'Cronos Station',
    asset: 'chronos',
    target: [13, 38, 30],
    eye: [78, 50, 94],
  },
  smelter: {
    name: 'Schmelzwerk',
    place: 'Station K-7',
    asset: 'reliquary',
    target: [1, 53, -14],
    eye: [56, 76, 81],
  },
  rings: {
    name: 'Ringebene',
    place: 'Saturn',
    asset: 'Saturn',
    target: [1.08, -0.48, 0.11],
    eye: [1.82, -0.48, 2.15],
  },
};

export function positionDetail(controls, camera, detail, station, body) {
  const unit = station?.grp.unitKm || body?.r || 0.001;
  const orientation = station?.attitude || new THREE.Quaternion();
  const at = (point) =>
    new THREE.Vector3().fromArray(point).multiplyScalar(unit).applyQuaternion(orientation);
  const target = at(detail.target);
  const offset = at(detail.eye).sub(target);
  const radius = offset.length();
  controls.target.copy(target);
  controls.minDistance = radius * (body?.name === 'Saturn' ? 0.68 : 0.165);
  controls.maxDistance = radius * 5;
  camera.position.copy(target).addScaledVector(offset, Math.max(1, 0.82 / camera.aspect));
}
