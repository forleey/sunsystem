import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Sim, V3 } from '../js/physics.js';
import { ShipView } from '../js/ship3d.js';
import { Fleet } from '../js/fleet.js';
import { Impulse, closestPass } from '../js/impulse.js';
import { Combat } from '../js/combat.js';

// A crossing between samples hits. Visiting one point at different instants
// does not. Include a parallel pass where the relative path has zero length.
const p = (x, y, z = 0) => new V3(x, y, z);
assert.equal(closestPass(p(-1, 0), p(1, 0), p(0, 1), p(0, -1)), 0);
assert(closestPass(p(-1, 0), p(1, 0), p(0, 0), p(0, -1)) > 0.4);
assert.equal(closestPass(p(0, 0), p(1, 0), p(0, 0.12), p(1, 0.12)), 0.12);
for (const hz of [20, 30, 60, 120]) {
  const sim = new Sim(),
    s = sim.ship;
  const dt = 1 / hz;
  const drift = p(27, 39, -1);
  s.vel.copy(drift);
  s.pos.set(0, 0, 0);
  const drive = (s.drive = new Impulse(s));
  s.thrustDir.set(0, 0, 1);
  s.thrustAcc = drive.acceleration;
  for (let j = 0; j < hz * 2; j++) sim.step(dt);
  assert(Math.abs(drive.relative.len() - 2.1) < 1e-9);
  assert(s.pos.z + 2 > 2.85 && s.pos.z + 2 < 2.87);
  s.thrustAcc = 0;
  s.braking = true;
  for (let j = 0; j < hz; j++) sim.step(dt);
  assert.equal(s.braking, false);
  assert(s.vel.clone().sub(drift).len() < 1e-9);
  assert(s.pos.clone().addScaled(drift, -3).len() < 3.83);
}

// Keep DOM, audio output and paint stubs local to this Node process. The
// actual scene objects, controller, ship, projectiles and damage run below.
const noop = () => {};
const ctx = {
  createRadialGradient: () => ({ addColorStop: noop }),
  beginPath: noop,
  arc: noop,
  fill: noop,
  fillRect: noop,
};
const element = () => ({
  style: {},
  classList: { add: noop, remove: noop },
  getContext: () => ctx,
  querySelector: () => ({}),
  addEventListener: noop,
});
globalThis.document = { createElement: element, getElementById: element, body: element() };
const sounds = new Proxy({}, { get: () => noop });
let state = 4255;
Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
const scene = new THREE.Scene(),
  sim = new Sim();
const fleet = new Fleet(scene, sim),
  base = fleet.objects.length;
const view = new ShipView(scene, sim, { modelUrl: null });
const camera = new THREE.PerspectiveCamera();
let deaths = 0;
const c = new Combat({
  sim,
  shipView: view,
  scene,
  fleet,
  sfx: sounds,
  ui: { toast: noop },
  onPlayerDeath() {
    deaths++;
    sim.resetShip();
  },
});
const keys = new Set();
function tick(dt = 1 / 60) {
  c.track(dt, keys);
  view.steer(dt, keys, 0.05);
  sim.step(dt);
  c.update(dt, keys);
  fleet.tick(sim.time);
  c.place(sim.ship.pos, camera);
}
c.setEnabled(true);
for (let j = 0; j < 52; j++) tick();
assert.equal(c.wave, 1);
assert.equal(c.agents.length, 3);
assert(c.reticleHot);
const first = c.lock;
c.cycleTarget();
assert.notEqual(c.lock, first);
assert(c.slew);
keys.add('KeyA');
tick();
keys.clear();
assert(!c.slew, 'manual helm cancels target slewing');
c.lock = first;
c.firePlayerTorpedo();
c.firePlayerTorpedo();
assert.equal(c.torps.length, 1);
assert.equal(c.cdT, 4);
for (let j = 0; j < 100 && c.torps.length; j++) tick();
assert(first.hp < first.maxHp, 'a torpedo intercepts a moving foe');
c.queueShot();
tick();
assert.equal(c.beams.length, 2, 'a tap fires both weapons');
assert(!first.alive && c.kills === 1);
let heavy = false;
for (let i = 0; i < 4600 && c.wave < 4; i++) {
  if (c.lock) {
    if (c.lock.heavy) heavy = true;
    if (!c.reticleHot && !c.slew) c.cycleTarget();
    if (c.reticleHot) {
      if (c.lock.hp > 25) c.firePlayerTorpedo();
      c.queueShot();
    }
  }
  tick(1 / 50);
  assert(c.active && Number.isFinite(c.playerHp));
}
assert(heavy && c.kills === 10 && c.wave === 4, 'three complete waves, including one heavy');
c.repair();
c.invulnT = 0;
c.damage('player', 109);
c.suspend();
assert.equal(c.playerHp, 11);
assert.equal(c.wave, 3, 'resume the interrupted wave');
assert.equal(c.agents.length + c.fx.length + c.torps.length + c.beams.length, 0);
assert.equal(fleet.objects.length, base);
assert.equal(sim.ship.drive, null);
c.repair();
c.begin();
assert.equal(c.playerHp, 120);
for (let j = 0; j < 49; j++) tick();
assert(c.wave === 4 && c.kills === 10);
c.invulnT = 0;
c.damage('player', 125);
assert(!c.active);
for (let j = 0; j < 87; j++) tick();
assert(c.active && c.playerHp === 120 && deaths === 1 && c.kills === 10);
c.setEnabled(false);
assert.equal(fleet.objects.length, base);
assert(!c.live && !c.enabled);
assert(
  scene.children.filter((n) => n.isMesh || n.isSprite).every((n) => !n.visible),
  'no orphaned blasts'
);
view.dispose();
console.log('COMBAT PASS: swept fuse, impulse, steering, waves, torpedo cooldown, launch, respawn, cleanup');
