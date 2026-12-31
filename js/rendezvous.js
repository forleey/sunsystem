// Position-hold, a two-stage approach and positive clearance through the iris.
// Aircraft axes are Three world axes, ephemeris positions and speeds use the
// ecliptic frame. All displacements here are in km.
import * as THREE from 'three';
import { formationAngle } from './framing.js?v=116';
import { V3 } from './physics.js?v=116';
import { berthDistance } from './berth.js?v=116';
import { G_ACC } from './data.js?v=116';

const UP = new THREE.Vector3(0, 1, 0);
const ORIGIN = new THREE.Vector3();
const OUT = new THREE.Vector3(0, 0, 1);
const seconds = { approach: 6.4, launch: 3.85 };
const easing = (x) => x * x * x * (10 + x * (6 * x - 15));

export class Rendezvous {
  constructor(sim, fleet, view) {
    this.sim = sim;
    this.fleet = fleet;
    this.view = view;
    this.velocity = new V3();
    this.local = new THREE.Vector3();
    this.offset = new THREE.Vector3();
    this.look = new THREE.Matrix4();
    this.start = new THREE.Vector3();
    this.previous = new THREE.Vector3();
    this.facing = new THREE.Quaternion();
    this.turn = new THREE.Quaternion();
    this.approachArc = new THREE.Quaternion();
    this.drift = new THREE.Vector3();
    this.command = new THREE.Vector3();
    this.beforeBurn = new THREE.Vector3();
    this.radial = new THREE.Vector3();
    this.worldVelocity = new THREE.Vector3();
    this.release();
  }

  release() {
    if (this.gate) this.gate.charge = 0;
    this.target = null;
    this.phase = 'free';
    this.speed = 0;
    this.progress = 0;
    this.resetJets();
  }

  get port() {
    return this.target?.kind === 'station' ? this.target : null;
  }
  get gate() {
    return this.target?.kind === 'gate' ? this.target : null;
  }
  get crossing() {
    return this.phase === 'crossing' || this.phase === 'retreat';
  }
  get guided() {
    return this.crossing || this.phase === 'approach' || this.phase === 'launch' || this.phase === 'docked';
  }
  get range() {
    return this.offset.length();
  }
  get skimming() {
    return this.target?.kind === 'site';
  }
  get clearance() {
    if (this.skimming) return 0.022;
    if (this.gate) return 1.24 * this.gate.radiusKm + 0.038;
    return this.target.radiusKm * 1.12 + (this.port ? 0.056 : 0.029);
  }
  get manoeuvring() {
    return this.phase === 'hold' && (this.speed > 0.00001 || this.burn > 0);
  }
  get shelter() {
    if (!this.port || !this.guided) return 0;
    const r = this.port.radiusKm;
    return 1 - THREE.MathUtils.smoothstep(this.range - this.berth, 0.018, 0.043 + 0.17 * r);
  }

  // Hold relative to a moving object. The base velocity is carried into a burn.
  follow(object) {
    this.resetJets();
    this.target = object;
    this.phase = 'hold';
    this.speed = 0;
    this.progress = 0;
    const r = object.radiusKm;
    if (this.port) {
      if (object.grp.asset === 'lattice') this.local.set(3.03, 2.34, 1.58);
      else this.local.set(1.49, -0.34, 3.84);
      this.local.multiplyScalar(r);
    } else if (object.kind === 'gate') {
      this.local.set(0.36, 0.19, 3.24).multiplyScalar(r);
    } else if (this.skimming) {
      this.local.set(0, object.height, 0);
    } else {
      const range = object.grp.asset === 'tender' ? 0.056 : r * 3.47 + 0.03;
      formationAngle(object, this.local).multiplyScalar(range);
    }
    this.place();
    if (this.skimming) this.view.quat.copy(object.attitude).multiply(object.heading);
    else this.view.quat.setFromRotationMatrix(this.look.lookAt(this.offset, ORIGIN, UP));
    this.view.angVel.setScalar(0);
  }

  resetJets() {
    this.drift.setScalar(0);
    this.burn = this.pulse = this.acceleration = 0;
  }

  // Keep the small thrusters in the moving object's frame. Full interplanetary
  // thrust would cross a shuttle in a fraction of one frame. A short tap is
  // latched so even a press and release between two frames fires the jets.
  pulseJets() {
    if (this.target && this.phase === 'hold') this.pulse = 0.105;
  }

  manoeuvre(dt, thrust) {
    if (dt <= 0) return;
    const scale = this.target.radiusKm + 0.015;
    const max = 0.88 * scale;
    const normal = this.radial.copy(this.skimming ? UP : this.local).normalize();
    const v = this.command.set(0, 0, -1).applyQuaternion(this.view.quat);
    if (this.target.attitude) v.applyQuaternion(this.turn.copy(this.target.attitude).invert());
    this.burn = thrust || this.pulse > 0 ? 1 : 0;
    this.pulse = Math.max(0, this.pulse - dt);
    v.multiplyScalar(max * this.burn);
    // A proximity governor only removes the inward component. The pilot
    // can still slide along the perimeter or accelerate away at any angle.
    const gap = Math.max(0, (this.skimming ? this.local.y : this.local.length()) - this.clearance);
    const inbound = Math.max(0, -v.dot(normal) - gap * 1.46);
    v.addScaledVector(normal, inbound);
    const old = this.drift.length();
    this.beforeBurn.copy(this.local);
    const k = this.burn ? 3.76 : 5.1;
    const decay = Math.exp(-k * dt);
    const coast = (1 - decay) / k;
    this.local.addScaledVector(this.drift, coast).addScaledVector(v, dt - coast);
    this.drift.lerp(v, 1 - decay);
    if (this.skimming ? this.local.y < this.clearance : this.local.lengthSq() < this.clearance ** 2) {
      if (this.skimming) this.local.y = this.clearance;
      else this.local.setLength(this.clearance);
      this.drift.addScaledVector(normal, Math.max(0, -this.drift.dot(normal)));
    }
    this.port?.grp.obstacles?.deflect(this.local, this.beforeBurn, this.drift);
    if (this.drift.length() < max * 0.0003) this.drift.setScalar(0);
    this.acceleration = Math.abs(old - this.drift.length()) / dt;
  }

  get berth() {
    // For the smallest port even the prow must stop before the pressure seal.
    return berthDistance(this.port);
  }

  alignEntry() {
    this.resetJets();
    this.facing.copy(this.target.attitude).invert().multiply(this.view.quat);
    this.start.copy(this.local);
    this.approachArc.setFromUnitVectors(OUT, this.radial.copy(this.start).normalize());
    this.view.angVel.setScalar(0);
  }

  dock(short = false) {
    if (!this.port || this.phase !== 'hold') return false;
    this.alignEntry();
    this.phase = 'approach';
    this.progress = short ? 1 : 0;
    return true;
  }

  traverse(short = false) {
    if (!this.gate || this.phase !== 'hold') return false;
    this.alignEntry();
    this.phase = 'crossing';
    this.progress = short ? 1 : 0;
    return true;
  }

  throughGate(dt) {
    const inbound = this.phase === 'crossing';
    const f = (this.progress = THREE.MathUtils.clamp(this.progress + (inbound ? dt / 5.75 : -dt / 3.6), 0, 1));
    // Reach the axis before crossing the tips of the two counter-rotors.
    const lock = easing(Math.min(1, f / 0.34));
    const travel = THREE.MathUtils.smoothstep(f, 0.34, 1);
    this.gate.charge = THREE.MathUtils.smoothstep(f, 0.06, 0.96);
    this.turn.identity().slerp(this.approachArc, 1 - lock);
    this.local
      .copy(OUT)
      .applyQuaternion(this.turn)
      .multiplyScalar(THREE.MathUtils.lerp(this.start.length(), 0.021, travel));
    this.view.quat.copy(this.gate.attitude).multiply(this.turn.identity().slerp(this.facing, 1 - lock));
    if (f === 1 && inbound) return 'crossed';
    if (f === 0 && !inbound) return (this.phase = 'hold');
  }

  launch(short = false) {
    if (this.phase === 'crossing') {
      this.phase = 'retreat';
      if (short) this.progress = 0;
      return true;
    }
    if (!this.port || (this.phase !== 'docked' && this.phase !== 'approach')) return false;
    // Retrace the protected corridor, even if the pilot aborts before
    // alignment. Never jump to the berth or leave a ship in the doors.
    this.progress = short ? 1 : 1 - this.progress;
    this.phase = 'launch';
    return true;
  }

  corridor(f) {
    const lock = easing(Math.min(f / 0.38, 1));
    const travel = easing(Math.max(0, (f - 0.26) / 0.74));
    const radius = this.port.radiusKm;
    // A fixed last few metres on both small facilities and planet-sized rings.
    // Exponential easing keeps the throat leg readable at either scale.
    const length = 2.63 * radius - this.berth;
    const gap = 0.12 * Math.expm1((1 - travel) * Math.log1p(length / 0.12));
    // Coming from the far side, take the shorter arc around the hull before
    // entering the axial corridor. Reversing this curve also handles aborts.
    this.turn.identity().slerp(this.approachArc, 1 - lock);
    this.local
      .copy(OUT)
      .applyQuaternion(this.turn)
      .multiplyScalar(THREE.MathUtils.lerp(this.start.length(), this.berth + gap, lock));
    if (lock < 1) this.port.grp.obstacles?.deflect(this.local);
    this.view.quat.copy(this.port.attitude);
    if (lock < 1) this.view.quat.multiply(this.turn.identity().slerp(this.facing, 1 - lock));
  }

  update(dt, thrust = false) {
    if (!this.target) return;
    let event;
    this.previous.copy(this.local);
    if (this.crossing) {
      event = this.throughGate(dt);
    } else if (this.phase === 'approach' || this.phase === 'launch') {
      const inbound = this.phase === 'approach';
      const f = (this.progress = Math.min(1, this.progress + dt / seconds[this.phase]));
      this.corridor(inbound ? f : 1 - f);
      if (f === 1) event = this.phase = inbound ? 'docked' : 'hold';
    } else if (this.phase === 'docked') {
      this.view.quat.copy(this.port.attitude);
    } else if (this.phase === 'hold' && (thrust || this.burn || this.pulse || this.drift.lengthSq())) {
      const n = Math.max(1, Math.ceil(dt * 60));
      for (let i = 0; i < n; i++) this.manoeuvre(dt / n, thrust);
    }
    if (this.phase === 'hold' && this.port?.grp.obstacles)
      this.port.grp.obstacles.deflect(this.local, null, this.drift);
    this.speed =
      dt > 0 && this.guided && !event ? this.previous.distanceTo(this.local) / dt : this.drift.length();
    this.place();
    return event;
  }

  place() {
    const t = this.target;
    this.offset.copy(this.local);
    if (t.attitude) this.offset.applyQuaternion(t.attitude);
    const v = this.fleet.velOf(t, this.sim.time, this.velocity);
    const u = this.worldVelocity.copy(this.drift);
    if (t.attitude) u.applyQuaternion(t.attitude);
    const o = this.offset;
    this.sim.placeShip(t.pos.x + o.x, t.pos.y - o.z, t.pos.z + o.y, v.x + u.x, v.y - u.z, v.z + u.y);
    const s = this.sim.ship;
    s.lastG = 0;
    if (this.crossing) {
      s.throttle = this.gate.charge * 0.67;
      s.braking = this.phase === 'retreat';
      s.thrustAcc = this.gate.charge * 0.001;
    } else if (this.phase === 'approach' || this.phase === 'launch') {
      s.throttle = Math.sin(this.progress * Math.PI) * 0.36;
      s.braking = this.phase === 'launch';
    } else if (this.manoeuvring) {
      s.lastG = this.acceleration / G_ACC;
      s.throttle = Math.min(1, this.speed / (0.88 * (t.radiusKm + 0.015)));
      s.braking = !this.burn;
      s.thrustAcc = this.burn ? this.acceleration || 1e-8 : 0;
    }
  }
}
