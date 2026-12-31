import * as THREE from 'three';
import { toRender } from '../scene.js?v=116';
import { ports } from './plan.js?v=116';

export class InteriorLighting {
  constructor({ scene, renderer }) {
    this.q = new THREE.Quaternion();
    this.dir = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    // Small reflected fill, then a fixed set of lamps from the actual room.
    // Avoid compiling a new lighting shader every time a bulkhead opens.
    scene.environment = null;
    scene.environmentIntensity = 0;
    this.ambient = new THREE.AmbientLight(0xc1d8d5, 0.33);
    scene.add(this.ambient);
    this.ambient.name = 'Reflected deck light';
    this.sun = new THREE.DirectionalLight(0xffefd2, 0);
    this.sun.name = 'Sun through pressure windows';
    this.sun.target.position.set(0, 0.27, 0);
    this.sun.castShadow = true;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.1, far: 42 });
    this.sun.shadow.bias = -0.000055;
    this.sun.shadow.normalBias = 0.009;
    scene.add(this.sun, this.sun.target);
    this.practicals = Array.from({ length: 6 }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 3, 2);
      scene.add(l);
      return l;
    });
    this.near = [];
  }
  illuminate(deck, eye) {
    const candidates = this.near;
    candidates.length = 0;
    for (const lamp of deck.lamps) {
      const zone = deck.zones.get(lamp.room);
      if (!zone.visible) continue;
      lamp.power = lamp.watts * zone.userData.transmission;
      lamp.score = lamp.power / (1 + lamp.position.distanceToSquared(eye));
      candidates.push(lamp);
    }
    candidates.sort((a, b) => b.score - a.score);
    // Fade the weakest lights at the selection boundary. Both lamps are
    // dark at an exact tie so a change of rank never flashes across a wall.
    const cutoff = candidates[this.practicals.length]?.score ?? 0;
    for (let i = 0; i < this.practicals.length; i++) {
      const light = this.practicals[i],
        lamp = candidates[i];
      if (!lamp) {
        light.intensity = 0;
        continue;
      }
      light.name = lamp.room + ' practical';
      light.color.copy(lamp.color);
      light.position.copy(lamp.position);
      light.intensity =
        lamp.power * (cutoff ? THREE.MathUtils.smoothstep(lamp.score, cutoff, cutoff * 1.16) : 1);
      light.distance = lamp.range;
    }
  }
  update({ sim, shipView, shelter = 0, deck, eye }) {
    if (deck?.loaded) this.illuminate(deck, eye);
    this.q.copy(shipView.quat).invert();
    const ship = sim.ship,
      sun = sim.bodies[0];
    this.tmp.set(sun.pos.x - ship.pos.x, sun.pos.y - ship.pos.y, sun.pos.z - ship.pos.z);
    const sunDistance = this.tmp.length();
    this.tmp.normalize();
    // A planet between the ship and Sun also extinguishes the shafts.
    let eclipsed = false;
    for (const body of sim.bodies) {
      if (body === sun) continue;
      const x = body.pos.x - ship.pos.x,
        y = body.pos.y - ship.pos.y,
        z = body.pos.z - ship.pos.z;
      const along = x * this.tmp.x + y * this.tmp.y + z * this.tmp.z;
      if (along > 0 && along < sunDistance && x * x + y * y + z * z - along * along < body.r * body.r) {
        eclipsed = true;
        break;
      }
    }
    const sd = toRender(this.tmp, this.dir).applyQuaternion(this.q);
    let facing = 0;
    for (const p of ports)
      if (!deck?.loaded || deck.zones.get(p.room).visible) facing = Math.max(facing, sd.dot(p.normal));
    this.sunVisibility = eclipsed ? 0 : (1 - shelter) * THREE.MathUtils.smoothstep(facing, 0.015, 0.23);
    this.sun.intensity = 3.6 * this.sunVisibility;
    this.sun.visible = this.sunVisibility > 0.001;
    this.sun.position.copy(this.sun.target.position).addScaledVector(sd, 20);
  }
}
