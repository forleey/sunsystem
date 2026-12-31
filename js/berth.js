// Stations span four orders of magnitude. Only their pressure galleries scale
// with the host. The last 56 metres are a standard Vesper maintenance bay.
import * as THREE from 'three';
import { Craft } from './models.js?v=116';
import { SHIP } from './ship_contract.js?v=116';

export const berthDistance = (port) => 0.237 * port.radiusKm + SHIP.lengthM * 0.0005;

export class ServiceBay extends Craft {
  constructor() {
    super('berth', 0.001);
    this.offset = new THREE.Vector3();
    this.port = null;
    this.latch = 0;
    this.sides = [];
  }

  place(port, ship, dt) {
    if (this.port !== port) {
      this.port = port;
      this.latch = 0;
    }
    if (!port) {
      this.visible = false;
      return;
    }
    this.quaternion.copy(port.attitude);
    this.position.copy(port.grp.position).addScaledVector(port.axis, berthDistance(port));
    this.present(this.position.lengthSq() < 4, 0);
    if (!this.visible) return;
    if (!this.sides.length) this.sides = ['portJaw', 'starboardJaw'].map((n) => this.model.getObjectByName(n));
    // Both sleeves retract before the intake fins pass the stops.
    const d = this.position.distanceTo(ship);
    const limit = 1 - THREE.MathUtils.smoothstep(d, 0.00003, 0.00085);
    this.latch = Math.min(limit, this.latch + dt * 1.9);
    const open = 1.61 * (1 - this.latch * this.latch * (3 - 2 * this.latch));
    this.sides[0].position.x = -open;
    this.sides[1].position.x = open;
  }
}
