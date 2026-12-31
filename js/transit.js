// Powered local and interplanetary traffic. Interpolate direction separately
// from radius so a shuttle taking a shortcut never crosses its parent planet.
// All coordinates here are in the ecliptic frame, in kilometres and seconds.
import * as THREE from 'three';

const north = new THREE.Vector3(0, 0, 1);
const clearance = (anchor) => (anchor.radiusKm ? 5.2 * anchor.radiusKm + 0.3 : 3.1 * anchor.r);

export class Transfer {
  constructor(hub, a, b, seconds, phase, lift) {
    Object.assign(this, { hub, a, b, seconds, phase, lift });
    this.start = new THREE.Vector3();
    this.end = new THREE.Vector3();
    this.axis = new THREE.Vector3();
    this.point = new THREE.Vector3();
    this.before = new THREE.Vector3();
    this.after = new THREE.Vector3();
  }

  anchor(body, t, dt, out) {
    if (body.state) {
      // Local spaceports orbit the hub and provide their own ephemeris.
      body.state(t, out);
      return out.sub(this.hub.pos);
    }
    out.copy(body.pos).sub(this.hub.pos);
    if (dt) out.addScaledVector(body.vel, dt).addScaledVector(this.hub.vel, -dt);
    return out;
  }

  relative(time, dt, out) {
    const { hub, a, b, start, end, axis } = this;
    const t = time + dt;
    this.anchor(a, t, dt, start);
    this.anchor(b, t, dt, end);
    const ra = start.length(),
      rb = end.length();
    const sign = ra < rb ? 1 : -1;
    // Park on the side facing the route, clear of the surface and port.
    const r0 = ra + clearance(a) * (a.radiusKm ? 1 : sign);
    const r1 = rb + clearance(b) * (b.radiusKm ? 1 : -sign);
    end.normalize();
    if (a === hub) start.copy(end).applyAxisAngle(north, -0.74);
    else start.normalize();
    const phase = (((time / this.seconds + this.phase) % 2) + dt / this.seconds) * Math.PI;
    const u = (1 - Math.cos(phase)) * 0.5;
    // The return leg bends below the orbital plane. Widen the turn near
    // opposition to avoid a singular heading when the anchors line up.
    const distance = THREE.MathUtils.lerp(r0, r1, u);
    const opposition = Math.max(0, -start.dot(end));
    const bend = Math.min(0.44, this.lift / Math.max(distance, 1)) + 0.92 * opposition ** 2;
    axis.subVectors(end, start);
    const z = axis.z / Math.max(axis.lengthSq(), 1e-8);
    axis.multiplyScalar(-z).add(north);
    if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
    else axis.normalize();
    return out
      .lerpVectors(start, end, u)
      .addScaledVector(axis, Math.sin(phase) * bend)
      .setLength(distance);
  }

  state(t, out) {
    const p = this.relative(t, 0, this.point),
      h = this.hub.pos;
    out.x = h.x + p.x;
    out.y = h.y + p.y;
    out.z = h.z + p.z;
  }

  velocity(t, out) {
    // Differentiate in the small local frame. Advance both endpoints at
    // their own velocities and add the common hub velocity exactly once.
    const step = Math.min(0.2, this.seconds * 1e-5),
      v = this.hub.vel;
    this.relative(t, -step, this.before);
    this.relative(t, step, this.after);
    const d = this.after.sub(this.before).multiplyScalar(0.5 / step);
    out.x = v.x + d.x;
    out.y = v.y + d.y;
    out.z = v.z + d.z;
  }
}
