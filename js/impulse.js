// In a close engagement the useful speed is relative to the encounter. All
// combatants inherit the same orbital drift. The normal orbital integrator
// resumes as soon as impulse control disengages.
import { G_ACC } from './data.js?v=116';

export class Impulse {
  constructor(ship) {
    this.drift = ship.vel.clone();
    this.relative = ship.vel.clone().set(0, 0, 0);
    this.limit = 2.1;
    this.acceleration = 1.65;
  }

  step(ship, dt) {
    const v = this.relative.copy(ship.vel).sub(this.drift);
    const previous = v.len();
    ship.pos.addScaled(ship.vel, dt * 0.5);
    const brake = ship.braking && !ship.thrustAcc;
    if (brake) {
      const stop = Math.max(0, previous - this.acceleration * 1.44 * dt);
      v.scale(previous ? stop / previous : 0);
      ship.braking = stop > 0;
    } else if (ship.thrustAcc > 0) {
      v.addScaled(ship.thrustDir, this.acceleration * dt);
      const speed = v.len();
      if (speed > this.limit) v.scale(this.limit / speed);
    }
    const speed = v.len();
    ship.lastG = Math.abs(speed - previous) / Math.max(1e-9, dt * G_ACC);
    ship.throttle = ship.thrustAcc || ship.braking ? Math.min(1, speed / this.limit) : 0;
    ship.vel.copy(this.drift).add(v);
    ship.u.copy(ship.vel);
    ship.pos.addScaled(ship.vel, dt * 0.5);
  }
}

// Swept proximity fuse. Compare both paths at the same instant, never a
// projectile's start with the target's end. The closest point may be mid-step.
export function closestPass(start, end, targetStart, targetEnd) {
  const x = targetStart.x - start.x,
    y = targetStart.y - start.y,
    z = targetStart.z - start.z;
  const dx = end.x - start.x - (targetEnd.x - targetStart.x);
  const dy = end.y - start.y - (targetEnd.y - targetStart.y);
  const dz = end.z - start.z - (targetEnd.z - targetStart.z);
  const lengthSq = dx * dx + dy * dy + dz * dz;
  const t = lengthSq ? Math.max(0, Math.min(1, (x * dx + y * dy + z * dz) / lengthSq)) : 0;
  return Math.hypot(x - t * dx, y - t * dy, z - t * dz);
}
