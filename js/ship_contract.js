// Exterior flight dimensions and attachment points, in hull metres.
// The renderer rotates this legacy +Z flight frame into the shared -Z model frame.
export const M_TO_KM = .001;

export const ENGINES = [
  { name: 'mainPort', x: -4.6, y: -0.45, z: -16.0, dir: [0, 0, -1], up: [0, 1, 0], radius: 1.05, throat: 0.42, length: 2.0 },
  { name: 'mainStbd', x: 4.6, y: -0.45, z: -16.0, dir: [0, 0, -1], up: [0, 1, 0], radius: 1.05, throat: 0.42, length: 2.0 },
];
export const RCS = [
  { name: 'foreDorsal', x: 0, y: 2.66, z: 11.6, dir: [0, 1, 0], axis: 'pitch', sign: 1, radius: 0.08 },
  { name: 'foreVentral', x: 0, y: -2.34, z: 11.6, dir: [0, -1, 0], axis: 'pitch', sign: -1, radius: 0.08 },
  { name: 'foreYawPort', x: -4.54, y: -1.23, z: 11.6, dir: [-1, 0, 0], axis: 'yaw', sign: 1, radius: 0.08 },
  { name: 'foreYawStbd', x: 4.54, y: -1.23, z: 11.6, dir: [1, 0, 0], axis: 'yaw', sign: -1, radius: 0.08 },
  { name: 'aftDorsalPort', x: -4.6, y: 1.53, z: -13.8, dir: [0, 1, 0], axis: 'pitch', sign: -1, radius: 0.08 },
  { name: 'aftDorsalStbd', x: 4.6, y: 1.53, z: -13.8, dir: [0, 1, 0], axis: 'pitch', sign: -1, radius: 0.08 },
  { name: 'aftVentralPort', x: -4.6, y: -2.43, z: -13.8, dir: [0, -1, 0], axis: 'pitch', sign: 1, radius: 0.08 },
  { name: 'aftVentralStbd', x: 4.6, y: -2.43, z: -13.8, dir: [0, -1, 0], axis: 'pitch', sign: 1, radius: 0.08 },
  { name: 'aftYawPort', x: -6.6, y: -0.5, z: -13.8, dir: [-1, 0, 0], axis: 'yaw', sign: -1, radius: 0.08 },
  { name: 'aftYawStbd', x: 6.6, y: -0.5, z: -13.8, dir: [1, 0, 0], axis: 'yaw', sign: 1, radius: 0.08 },
  { name: 'tipPortUp', x: -8.6, y: 0.07, z: -11.0, dir: [0, 1, 0], axis: 'roll', sign: 1, pair: 'tipStbdDown', radius: 0.07 },
  { name: 'tipPortDown', x: -8.6, y: -1.15, z: -11.0, dir: [0, -1, 0], axis: 'roll', sign: -1, pair: 'tipStbdUp', radius: 0.07 },
  { name: 'tipStbdUp', x: 8.6, y: 0.07, z: -11.0, dir: [0, 1, 0], axis: 'roll', sign: -1, pair: 'tipPortDown', radius: 0.07 },
  { name: 'tipStbdDown', x: 8.6, y: -1.15, z: -11.0, dir: [0, -1, 0], axis: 'roll', sign: 1, pair: 'tipPortUp', radius: 0.07 },
];
// Weapons. The anchor is the muzzle; `length` runs aft to the breech.
export const GUNS = [
  { name: 'portGun', kind: 'laser', x: -2.83, y: -1.27, z: 16.0, dir: [0, 0, 1], radius: 0.18, length: 3.6, chargeSeconds: 0.35 },
  { name: 'starboardGun', kind: 'laser', x: 2.83, y: -1.27, z: 16.0, dir: [0, 0, 1], radius: 0.18, length: 3.6, chargeSeconds: 0.35 },
];
export const TORPEDO = { name: 'torpedo', kind: 'torpedo', x: 0, y: -2.55, z: 9.8, dir: [0, 0, 1], bore: 0.55, radius: 0.34, length: 5.4, tubes: 1, reloadSeconds: 4.0 };
// landing gear: `y` is the bay pivot with the leg retracted, `stroke` how far
// the wheel travels down when it deploys (a deployed wheel reaches below
// SHIP.y[0], which is the airframe with the gear up)
export const GEAR = [
  { name: 'nose', x: 0, y: -1.35, z: 6.6, stroke: 1.3, wheelRadius: 0.26, bayDepth: 0.85 },
  { name: 'mainPort', x: -3.6, y: -2.2, z: -8.6, stroke: 1.3, wheelRadius: 0.32, bayDepth: 0.95 },
  { name: 'mainStbd', x: 3.6, y: -2.2, z: -8.6, stroke: 1.3, wheelRadius: 0.32, bayDepth: 0.95 },
];
const muzzle = (w) => ({ x: w.x, y: w.y, z: w.z });
export const SHIP = {
  name: 'battleship',
  klass: 'light battle ship',
  lengthM: 32.0, beamM: 19.0, heightM: 8.0, halfWidthM: 9.5,
  z: [-16.0, 16.0],          // aft thrust plane .. nose tip
  x: [-9.5, 9.5],            // full beam including the stub wings
  y: [-3.6, 4.4],            // ventral fairing .. communications mast, gear up
  noseAxis: '+Z',
  engines: ENGINES,
  rcs: RCS,
  guns: GUNS,
  torpedo: TORPEDO,
  gear: GEAR,
  // derived, for callers that want three points and no list walking
  muzzles: { portGun: muzzle(GUNS[0]), starboardGun: muzzle(GUNS[1]), torpedo: muzzle(TORPEDO) },
};
