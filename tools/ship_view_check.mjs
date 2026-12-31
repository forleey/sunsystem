import assert from 'node:assert/strict';
import * as THREE from 'three';
const { ShipView } = await import('../js/ship3d.js').catch(() => ({}));
assert.equal(typeof ShipView, 'function', 'ship view can load without DOM');
const ship = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), thrustDir: new THREE.Vector3(),
 speed: () => 0, thrustAcc: 0, throttle: 0, braking: false, autopilot: null };
ship.thrustDir.norm = () => ship.thrustDir.normalize();
const scene = new THREE.Scene();
const view = new ShipView(scene, { ship }, { modelUrl: null });
assert.equal((await view.ready).loaded, false);
assert.ok(view.fallback.visible);
for (const name of ['portGun', 'starboardGun', 'torpedo']) {
 assert.equal(view.muzzles[name].parent, view.grp);
 assert.ok(view.muzzles[name].position.length() < 0.03);
}
view.update(new THREE.Vector3(), new THREE.PerspectiveCamera(), 0.05, new Set(['KeyW']), 1);
assert.ok(view.angVel.x < 0);
assert.ok(view.alpha.x < 0);
view.update(new THREE.Vector3(), new THREE.PerspectiveCamera(), 0.05, new Set(), 1);
assert.ok(view.alpha.x > 0, 'release applies opposite torque');
view.warp.begin({ chargeS: 0.1 });
view.update(new THREE.Vector3(), new THREE.PerspectiveCamera(), 0.05, new Set(), 1);
assert.ok(view.warp.active);
view.dispose();
assert.equal(scene.children.length, 0);
const autopilotView = new ShipView(scene, { ship }, { modelUrl: null });
ship.autopilot = {};
ship.thrustDir.set(1, 0, 0);
autopilotView.update(new THREE.Vector3(), new THREE.PerspectiveCamera(), 0.05, new Set(), 1);
assert.ok(autopilotView.alpha.length() > 0.1, 'autopilot attitude change drives RCS torque');
ship.autopilot = null;
autopilotView.dispose();
console.log('SHIP_VIEW PASS: compact fallback, anchors, angular acceleration, warp, disposal');
