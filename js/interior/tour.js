// The preview drives the same walk controller as the keyboard. All moves
// start on the deck and go through the sensor field of a real doorway.
import * as THREE from 'three';
import { point, poses, rooms } from './plan.js?v=116';
import { WALK } from './config.js?v=116';

const stops = Object.keys(rooms);
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const smooth = (t) => t * t * (3 - 2 * t);

function pathFrom(start) {
  const path = [];
  const stop = (pos, yaw, pitch = -0.08, seconds = 0) =>
    path.push({ x: pos.x, z: pos.z, yaw, pitch, seconds });
  const passage = (z, seconds = 0) => stop(point('corridor', [0, 0, z]), Math.PI, -0.08, seconds);
  const first = poses[start].id;
  for (const id of stops.slice(stops.indexOf(first))) {
    const pose = poses[id],
      yaw = (rooms[id].entry[2] * Math.PI) / 2;
    const step = (x, depth, angle = yaw, pitch = -0.095, s = 0) =>
      stop(point(id, [x, 0, -depth]), angle, pitch, s);
    if (id === 'cockpit') {
      const bridge = poses.cockpit_wide;
      stop(bridge.feet, bridge.yaw, bridge.pitch, 2);
      step(-0.84, 1.71, 0.097, -0.106, 1.8);
      step(-0.69, 1.63, 1.52, -0.3, 1.47);
      step(0, 1.63, Math.PI, -0.086);
      step(0, 1.63, Math.PI, -0.086, 0.62);
      passage(-6.27);
    } else if (id === 'corridor') {
      passage(-5.85, 1.57);
    } else {
      const inside = yaw + Math.PI;
      const med = id === 'medical',
        aft = id === 'engineering';
      if (first !== id) {
        passage(rooms[id].entry[1] - (aft ? 1.76 : 0));
        step(0, aft ? -1.76 : -1.44);
        step(0, aft ? -1.76 : -1.44, yaw, -0.095, 0.42);
        step(0, 0.54, yaw, -0.06);
      }
      if (aft) {
        step(0.28, 0.54, pose.yaw, pose.pitch, 2.84);
        step(0.55, 1.25, yaw - 0.67, -0.15, 2.36);
        step(0, 0.93, yaw, -0.04, 2.14);
        continue;
      }
      // First the whole room, then a closer look at its individual fittings.
      stop(pose.feet, pose.yaw, pose.pitch, 1.44);
      if (med) step(0.58, 0.55, yaw + 0.46, -0.204, 0.68);
      const x = med ? 0.58 : 0;
      const [turn, pitch] = {
        sleeping: [-1.22, -0.25],
        galley: [1.26, -0.31],
        wash: [-1.05, -0.29],
        medical: [0.94, -0.17],
        life: [-0.99, -0.04],
        workshop: [0.46, -0.21],
        cargo: [-0.37, 0.19],
        airlock: [1.08, -0.13],
      }[id];
      step(x, 1.46, yaw + turn, pitch, 1.92);
      step(x, 1.46, yaw + turn, pitch, 0.59);
      step(x, 1.46, inside, -0.07);
      if (med) step(0.58, 0.55, inside);
      step(0, 0.55, inside);
      step(0, -1.44, inside);
    }
  }
  return path;
}

export class DeckTour {
  constructor(start, saved) {
    this.start = saved?.start || start;
    this.path = pathFrom(this.start);
    this.index = saved?.index ?? 0;
    this.from = saved?.from;
    this.elapsed = saved?.elapsed ?? 0;
  }

  save() {
    const { start, index, from, elapsed } = this;
    return { start, index, from, elapsed };
  }

  get done() {
    return this.index >= this.path.length;
  }

  drive(walk, dt) {
    if (this.done || !dt) return {};
    const { pos, yaw, pitch } = walk;
    const to = this.path[this.index];
    if (!this.from) {
      const seconds = Math.max(
        to.seconds,
        0.38,
        Math.hypot(to.x - pos.x, to.z - pos.z) * 1.06,
        Math.abs(wrap(to.yaw - yaw)) * 0.82
      );
      this.from = { x: pos.x, z: pos.z, yaw, pitch, seconds };
    }
    const from = this.from;
    this.elapsed += dt;
    const t = smooth(Math.min(1, this.elapsed / from.seconds));
    const dx = THREE.MathUtils.lerp(from.x, to.x, t) - pos.x,
      dz = THREE.MathUtils.lerp(from.z, to.z, t) - pos.z;
    const dyaw = wrap(from.yaw + wrap(to.yaw - from.yaw) * t - yaw);
    const dpitch = THREE.MathUtils.lerp(from.pitch, to.pitch, t) - pitch;
    const s = Math.sin(yaw + dyaw),
      c = Math.cos(yaw + dyaw),
      speed = WALK.speed * dt;
    if (t === 1 && Math.hypot(dx, dz) < 0.025) {
      this.index++;
      this.from = null;
      this.elapsed = 0;
    }
    return { fwd: (-s * dx - c * dz) / speed, side: (c * dx - s * dz) / speed, dyaw, dpitch };
  }
}
