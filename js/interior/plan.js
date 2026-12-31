// The floor plan is in ship metres. Each furnishing file uses the room's
// threshold as the origin, with -Z looking in. Keep exactly axial rotations.
import * as THREE from 'three';
import { CABIN } from './cabin_layout.js?v=116';
import { WALK } from './config.js?v=116';

export const { floor, rooms } = CABIN;
export function point(id, [x, y, z]) {
  const [cx, cz, q] = rooms[id].entry;
  const c = Math.round(Math.cos((q * Math.PI) / 2)),
    s = Math.round(Math.sin((q * Math.PI) / 2));
  return new THREE.Vector3(cx + x * c + z * s, floor + y, cz + z * c - x * s);
}

export function volume(id, [tag, x0, x1, z0, z1, h], bottom = 0) {
  const a = point(id, [x0, bottom, z0]),
    b = point(id, [x1, h, z1]);
  return { tag, min: a.clone().min(b), max: a.clone().max(b) };
}

const span = (id, r) => [
  r.tag,
  -r.width / 2,
  r.width / 2,
  id === 'corridor' ? -r.depth / 2 : -r.depth,
  id === 'corridor' ? r.depth / 2 : 0,
  r.height,
];
export const bounds = Object.fromEntries(
  Object.entries(rooms).map(([id, r]) => [id, volume(id, span(id, r))])
);
export const floors = Object.entries(rooms).map(([id, r]) => {
  const values = span(id, r);
  values[0] += ' deck';
  values[5] = 0;
  return volume(id, values, -0.2);
});
export const thresholds = Object.entries(rooms)
  .filter(([id]) => id !== 'corridor')
  .map(([id, r]) => {
    const [x, z, q] = r.entry;
    return {
      ...CABIN.door,
      id,
      center: { x, y: floor + CABIN.door.height / 2, z },
      slide: q % 2 ? 'z' : 'x',
      sign: q === 1 || q === 2 ? -1 : 1,
      yaw: (q * Math.PI) / 2,
    };
  });
export const ports = CABIN.windows.map(({ room, name, edge: [a, b], height, sill, margin }) => {
  const at = ([x, z]) => point(room, [x, sill + height * 0.5, z]);
  const p = at(a),
    q = at(b);
  const center = p.clone().lerp(q, 0.5);
  const normal = q
    .clone()
    .sub(p)
    .cross(new THREE.Vector3(0, -1, 0))
    .normalize();
  return { name, room, center, normal, radius: Math.min(height, p.distanceTo(q) - 2 * margin) / 2 };
});
const seat = CABIN.pilot,
  [x, , z] = seat.eye;
export const pilot = {
  name: 'pilot',
  room: 'cockpit',
  eye: point('cockpit', seat.eye),
  stand: point('cockpit', [seat.stand[0], 0, seat.stand[1]]),
  pan: volume('cockpit', ['pilot pan', x - 0.34, x + 0.34, z - 0.37, z + 0.37, 0.59], 0.44),
  yaw0: 0,
  yaw: [-1.42, 1.42],
  pitch: [-1.05, 1.19],
};
export const seats = { pilot };
for (const [name, s] of Object.entries(CABIN.seating)) {
  const { room, stand, range } = s;
  const eye = point(room, s.eye),
    direction = point(room, s.lookAt).sub(eye);
  const [x, , z] = s.eye;
  seats[name] = {
    name,
    room,
    eye,
    range,
    stand: point(room, [stand[0], 0, stand[1]]),
    pan: volume(room, [name + ' seat', x - 0.24, x + 0.24, z - 0.24, z + 0.24, 0.69], 0.55),
    yaw0: Math.atan2(-direction.x, -direction.z),
    pitch0: Math.atan2(direction.y, Math.hypot(direction.x, direction.z)),
    yaw: [-1.53, 1.53],
    pitch: [-1.15, 1.13],
  };
}
export const core = point('engineering', CABIN.core);

function makePose(id, [ex, ez], target) {
  const eye = point(id, [ex, WALK.eye, ez]),
    lookAt = point(id, target);
  const d = lookAt.clone().sub(eye);
  return {
    id,
    eye,
    lookAt,
    feet: new THREE.Vector3(eye.x, floor, eye.z),
    yaw: Math.atan2(-d.x, -d.z),
    pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)),
  };
}
export const poses = Object.fromEntries([
  ...Object.entries(rooms).map(([id, r]) => [id, makePose(id, ...r.view)]),
  ...Object.entries(CABIN.views).map(([name, view]) => [name, makePose(...view)]),
]);
