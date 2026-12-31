// All cameras use the same unit system as the bodies and the orbital traffic.
import * as THREE from 'three';

const up = new THREE.Vector3(0, 1, 0);
// Sightlines in port coordinates. At 420 km altitude a head-on camera
// at the ISS would have nothing behind the panels but cloud cover.
const lookFrom = {
  lattice: [1.17, 0.93, 0.48],
  nadir: [0.219, 0.112, 1],
  eclipse: [0.39, 0.17, 1],
  spindle: [0.26, 0.23, 1],
  oracle: [0.32, -0.06, 1],
  chronos: [0.34, 0.28, 1],
  reliquary: [0.57, 0.31, 1],
  crescent: [0.32, 0.21, 1],
};
export function stationAngle(station, out) {
  return out
    .fromArray(lookFrom[station.grp.asset] || [0.31, 0.16, 1])
    .normalize()
    .applyQuaternion(station.attitude);
}

export function galaxyAngle(system, out) {
  return out.set(-0.26, 0.85, 0.608).normalize().applyQuaternion(system.andromedaGrp.quaternion);
}

export function planetAngle(body, sun, out = new THREE.Vector3()) {
  if (body === sun) return out.set(0.1, 0.24, 1).normalize();
  const light = new THREE.Vector3(
    sun.pos.x - body.pos.x,
    sun.pos.z - body.pos.z,
    body.pos.y - sun.pos.y
  ).normalize();
  const side = new THREE.Vector3().crossVectors(up, light).normalize();
  const rise = body.def?.rings ? 0.42 : 0.17;
  return out
    .copy(side)
    .addScaledVector(light, body.name === 'Earth' ? -0.19 : 0.047)
    .addScaledVector(up, rise)
    .normalize();
}

export function frameDistance(camera, radius, cover = 0.73) {
  const angle = THREE.MathUtils.degToRad(camera.fov) * 0.5;
  return radius / Math.sin(Math.atan(Math.tan(angle) * Math.min(camera.aspect, 1) * cover));
}

// The title and flight share one real station. Derive the orbit offset from
// the desired sightlines instead of moving a backdrop or posing a second ship.
const forward = new THREE.Vector3(0, 0, -1);
const cameraRay = new THREE.Vector3(),
  stationRay = new THREE.Vector3();
const planet = new THREE.Vector3(),
  offset = new THREE.Vector3();
const camRot = new THREE.Quaternion(),
  local = new THREE.Quaternion(),
  euler = new THREE.Euler();
const skyNormal = new THREE.Vector3(0, 1, 0);

export function titlePose(sim, camera, station, shipView, time) {
  const aspect = camera.aspect;
  const narrow = aspect < 0.91;
  const t = Math.sin(time * 0.093);
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  const earth = station.parent,
    s = station.pos;
  planet.set(earth.pos.x - s.x, earth.pos.z - s.z, s.y - earth.pos.y).normalize();
  const earthX = narrow ? 1.08 : 0.89,
    earthY = narrow ? 0.27 : 0.215;
  cameraRay.set((2 * earthX - 1) * tan * aspect, (1 - 2 * earthY) * tan, -1).normalize();
  local.copy(station.attitude).invert();
  stationRay.copy(planet).applyQuaternion(local);
  camRot.setFromUnitVectors(cameraRay, stationRay);
  camera.quaternion.copy(station.attitude).multiply(camRot);
  camera.quaternion.premultiply(camRot.setFromAxisAngle(planet, 0.32 + 0.028 * t));
  camera.up.copy(skyNormal).applyQuaternion(camera.quaternion);
  const stationX = narrow ? 0.284 : 0.555;
  const stationY = narrow ? 0.344 : 0.223;
  stationRay.set((2 * stationX - 1) * tan * aspect, (1 - 2 * stationY) * tan, -1);
  stationRay.applyQuaternion(camera.quaternion).multiplyScalar(-station.radiusKm * (narrow ? 9.36 : 6.32));
  sim.ship.pos.set(s.x + stationRay.x, s.y - stationRay.z, s.z + stationRay.y);
  const shipX = narrow ? 0.56 : 0.678,
    shipY = narrow ? 0.503 : 0.601;
  const distance = 0.0526 * Math.max(1, (narrow ? 0.89 : 1.34) / aspect) * (1 + 0.025 * t);
  offset.set((2 * shipX - 1) * tan * aspect, (1 - 2 * shipY) * tan, -1).multiplyScalar(distance);
  camera.position.copy(offset).applyQuaternion(camera.quaternion).negate();
  local.setFromUnitVectors(forward, offset.normalize());
  euler.set(0.44 + 0.037 * t, 0.928 + 0.065 * Math.sin(time * 0.17), -0.164 + 0.046 * t, 'ZXY');
  shipView.quat.copy(camera.quaternion).multiply(local).multiply(camRot.setFromEuler(euler));
  shipView.grp.position.set(0, 0, 0);
}

export function chasePose(camera, q, distance, elevation, arrival, dock = 0) {
  // Leave the sight line clear over the drive housings. The vertical offset
  // settles toward the axis as the ship sinks into the docking collar.
  const nearPort = THREE.MathUtils.smoothstep(dock, 0.08, 0.83);
  const lift = THREE.MathUtils.lerp(0.194, 0.086, nearPort) + arrival * 0.018;
  const d =
    THREE.MathUtils.lerp(distance, 0.051, nearPort) * (1 + arrival * 0.72) * Math.max(1, 0.89 / camera.aspect);
  elevation = THREE.MathUtils.lerp(elevation, Math.min(0.235, 0.012 / d), nearPort);
  camera.position.set(0, Math.sin(elevation), Math.cos(elevation)).multiplyScalar(d).applyQuaternion(q);
  camera.up.copy(skyNormal).applyQuaternion(q);
  camera.quaternion.copy(q).multiply(camRot.setFromAxisAngle(localX, lift - elevation));
}
const localX = new THREE.Vector3(1, 0, 0);

// Radius, phase from the sub-solar point and latitude above the ecliptic.
// The view is a real circular orbit. Pick a different limb and polar angle
// for each world so the most characteristic terrain is in the light.
const entries = {
  Mercury: [3.55, 68, -21],
  Venus: [2.86, -99, 19],
  Earth: [3.01, 108, 12],
  Moon: [3.32, -78, -11],
  Mars: [3.1, 80, 17],
  Jupiter: [3.21, -82, 24],
  Saturn: [6.21, 108, 8],
  Uranus: [4.98, -66, -36],
  Neptune: [3.51, 71, 37],
  Pluto: [3.34, 104, 18],
};

export function arrivalOffset(body, sun) {
  if (body === sun) return new THREE.Vector3(0.37, 0.12, 0.85).setLength(body.r * 3.86);
  const [distance, angle, tilt] = entries[body.name];
  const dir = new THREE.Vector3(sun.pos.x - body.pos.x, sun.pos.z - body.pos.z, body.pos.y - sun.pos.y);
  dir.applyAxisAngle(up, (angle * Math.PI) / 180);
  dir.y = Math.hypot(dir.x, dir.z) * Math.tan((tilt * Math.PI) / 180);
  return dir.setLength(body.r * distance);
}

const hullViews = {
  tender: [-1, 0.17, 0.86],
  caravan: [1, 0.54, -0.73],
  leviathan: [-0.96, 0.38, 0.74],
  sentinel: [0.86, 0.68, -0.78],
  kite: [-0.47, 1, -0.62],
};

// Both inspection and formation use the resolved local axes of the ship.
export function formationAngle(ship, out) {
  const id = ship.grp.asset;
  out
    .fromArray(hullViews[id] || [1, 0.63, 1])
    .normalize()
    .applyQuaternion(ship.grp.quaternion);
  if (id === 'sentinel') {
    const view =
      ship.parent.name === 'Jupiter'
        ? [-1, 0.41, -0.79]
        : ship.name === 'USS Defiant'
          ? [1, 0.52, 0.43]
          : [-0.85, -0.52, -1];
    return out.fromArray(view).normalize().applyQuaternion(ship.grp.quaternion);
  }
  if (id === 'caravan' && ship.lane.b.name === 'Saturn') {
    return out.set(-1, 0.25, 0.83).normalize().applyQuaternion(ship.grp.quaternion);
  }
  if (ship.parent) {
    const p = ship.parent.pos,
      q = ship.pos;
    const radial = new THREE.Vector3(q.x - p.x, q.z - p.z, p.y - q.y).normalize();
    const side = new THREE.Vector3().crossVectors(up, radial).normalize();
    const sign = out.dot(side) < 0 ? -1 : 1;
    // The planet peeks over one wing rather than being hidden by the hull.
    out
      .copy(radial)
      .addScaledVector(side, sign * 0.44)
      .addScaledVector(up, 0.24)
      .normalize();
  }
  return out;
}
