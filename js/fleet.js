// Analytic traffic is cheap at any warp. Meshes only load for visible objects.
import * as THREE from 'three';
import { toRender } from './scene.js?v=116';
import { G0 } from './data.js?v=116';
import { stationActivity } from './industry.js?v=116';
import { GateField } from './nadir.js?v=116';
import { Transfer } from './transit.js?v=116';
import { ServiceBay } from './berth.js?v=116';
import { Craft } from './models.js?v=116';

const TAU = Math.PI * 2;
const FWD = new THREE.Vector3(0, 0, -1);
const ZERO = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const bounds = { sentinel: 0.072, kite: 0.035, caravan: 0.105, leviathan: 0.115, tender: 0.015 };
const shipRadius = (grp) => bounds[grp.asset] * grp.scale.x;
const makeShip = (id, scale = 1) => new Craft(id, 0.001 * scale);

// name, shipyard model, parent, orbit radius, phase, inclination, bounding
// radius in km, rotation rate. The alien habitats use one common axial port.
export const STATIONS = [
  ['Spacedock One', 'eclipse', 'Earth', 17400, 0.49, 0.1, 4.2, 0.022],
  ['Utopia Planitia', 'spindle', 'Mars', 15000, 3.9, 0.3, 2.2, 0.045],
  ['Jove Gateway', 'oracle', 'Jupiter', 450000, 0.4, 0.15, 1737, 0.012],
  ['Cronos Station', 'chronos', 'Saturn', 400000, 2.2, 0.4, 1190, 0.018],
  ['Station K-7', 'reliquary', 'Sun', 4.19e8, 2.6, 0.12, 1190, 0.029],
  ['ISS', 'lattice', 'Earth', 6791, 0, 0.9, 0.32, 0.04],
  ['Lunar Gateway', 'crescent', 'Moon', 3500, 1, 1.2, 0.46, 0.043],
];

export class Fleet {
  constructor(scene, sim, sky) {
    this.sky = sky;
    this.sim = sim;
    this.scene = scene;
    this.objects = [];
    this.byName = new Map();
    this.tmp = new THREE.Vector3();
    this.tmpD = new THREE.Vector3();
    this.orientation = new THREE.Matrix4();
    this.bay = new ServiceBay();
    this.shipPosition = new THREE.Vector3();
    scene.add(this.bay);
    this.epoch = 0;
    const B = (n) => sim.body(n);
    const S = (n) => this.byName.get(n);
    for (const [name, id, parent, radius, phase, inclination, size, rate] of STATIONS) {
      const grp = new Craft(id, size * 0.01);
      this.addOrbiter(name, grp, B(parent), radius, phase, inclination, size, rate);
    }
    this.gate = this.addOrbiter('Nadir', new Craft('nadir', 0.012), B('Pluto'), 15420, 4.12, 0.137, 1.2, 0.042);
    this.gate.kind = 'gate';
    this.gate.charge = 0;
    // ---------- warship patrols: powered impulse circles, visibly moving at warp 1 ----------
    this.addPatrol('USS Defiant', makeShip('sentinel'), B('Earth'), 52000, 260, 0.0, 0.35);
    this.addPatrol('USS Excalibur', makeShip('sentinel'), B('Earth'), 62000, 340, 2.1, -0.5);
    this.addPatrol('USS Reliant', makeShip('sentinel'), B('Jupiter'), 300000, 600, 1.0, 0.3);
    this.addPatrol('USS Grissom', makeShip('kite'), B('Venus'), 30000, 300, 0.5, 0.7);

    // ---------- lanes: ping-pong runs between two anchors (bodies or stations) ----------
    this.addLane('SS Kobayashi Maru', makeShip('caravan'), B('Earth'), B('Mars'), 3.456e6, 0.15, 2e6);
    this.addLane('SS Botany Bay', makeShip('leviathan'), B('Earth'), B('Jupiter'), 1.0368e7, 0.62, 5e6);
    this.addLane('SS Lakul', makeShip('caravan'), B('Mars'), B('Saturn'), 1.728e7, 0.4, 8e6);
    this.addLane('USS Oberth', makeShip('kite'), B('Earth'), B('Moon'), 240, 0.0, 30000);
    // Local tenders travel between the stations and the Moon.
    this.addLane('Shuttle Galileo', makeShip('tender'), S('Spacedock One'), S('ISS'), 90, 0.0, 3000);
    const cop = makeShip('kite');
    cop.scale.setScalar(0.45);
    this.addLane('Shuttle Copernicus', cop, S('Spacedock One'), B('Moon'), 300, 0.5, 40000);

    this.tick(sim.time);
  }

  register(o) {
    o.pos = { x: 0, y: 0, z: 0 };
    o.pos2 = { x: 0, y: 0, z: 0 };
    this.scene.add(o.grp);
    this.objects.push(o);
    this.byName.set(o.name, o);
    return o;
  }

  // circular orbit obeying the parent's real gravity (stations, ISS)
  addOrbiter(name, grp, parent, R, th0, incl, radiusKm, spin) {
    const om = Math.sqrt((G0 * parent.m) / (R * R * R));
    return this.register({
      name,
      grp,
      parent,
      kind: 'station',
      radiusKm,
      spin,
      axis: new THREE.Vector3(),
      attitude: new THREE.Quaternion(),
      label: true,
      state: (t, out) => Fleet.circleState(parent, R, th0 + om * t, incl, out),
      velAt: (t, out) => Fleet.circleVel(parent, R, om, th0 + om * t, incl, out),
    });
  }

  // powered patrol circle (impulse flight, period P seconds of sim time)
  addPatrol(name, grp, parent, R, P, th0, incl) {
    const om = TAU / P;
    return this.register({
      name,
      grp,
      parent,
      kind: 'ship',
      radiusKm: shipRadius(grp),
      label: false,
      state: (t, out) => Fleet.circleState(parent, R, th0 + om * t, incl, out),
      velAt: (t, out) => Fleet.circleVel(parent, R, om, th0 + om * t, incl, out),
    });
  }

  // Elliptical transfer lanes share the reference frame of their anchors.
  addLane(name, grp, a, b, legT, phase, lift) {
    const hub = b.name === 'Moon' || b.parent?.name === 'Earth' ? this.sim.body('Earth') : this.sim.bodies[0];
    const lane = new Transfer(hub, a, b, legT, phase, lift);
    return this.register({
      name,
      grp,
      kind: 'ship',
      radiusKm: shipRadius(grp),
      label: false,
      lane,
      state: (t, out) => lane.state(t, out),
      velAt: (t, out) => lane.velocity(t, out),
    });
  }

  static circleState(parent, R, th, incl, out) {
    const c = Math.cos(th),
      s = Math.sin(th);
    const ci = Math.cos(incl),
      si = Math.sin(incl);
    out.x = parent.pos.x + R * c;
    out.y = parent.pos.y + R * s * ci;
    out.z = parent.pos.z + R * s * si;
  }

  // analytic velocity of a circle path INCLUDING the parent body's own motion
  static circleVel(parent, R, om, th, incl, out) {
    const v = R * om;
    out.x = parent.vel.x - v * Math.sin(th);
    out.y = parent.vel.y + v * Math.cos(th) * Math.cos(incl);
    out.z = parent.vel.z + v * Math.cos(th) * Math.sin(incl);
    return out;
  }

  velOf(o, t, out) {
    if (o.combat) {
      out.x = o.combat.vel.x;
      out.y = o.combat.vel.y;
      out.z = o.combat.vel.z;
      return out;
    }
    o.velAt(t, out);
    return out;
  }

  // detach a combat-spawned object (raiders) from the scene and registry
  remove(o) {
    o.grp.dispose?.();
    this.scene.remove(o.grp);
    const i = this.objects.indexOf(o);
    if (i >= 0) this.objects.splice(i, 1);
    this.byName.delete(o.name);
  }

  // phase 1: advance every object's physics-frame position (run BEFORE the
  // focus position is resolved, or a focused NPC lags its own camera origin).
  // Objects drafted into combat fly free — their agent position wins.
  tick(simT) {
    for (const o of this.objects) {
      if (o.combat) {
        o.pos.x = o.combat.pos.x;
        o.pos.y = o.combat.pos.y;
        o.pos.z = o.combat.pos.z;
      } else o.state(simT, o.pos);
      if (o.attitude) {
        const p = o.parent.pos;
        // The port always faces away from the planet. A modest tilt keeps
        // the orbital horizon visible over the shoulder on approach.
        o.axis.set(o.pos.x - p.x, o.pos.z - p.z, p.y - o.pos.y).normalize();
        o.axis.applyAxisAngle(UP, o === this.gate ? 0.66 : 0.23);
        this.orientation.lookAt(o.axis, ZERO, UP);
        o.attitude.setFromRotationMatrix(this.orientation);
      } else if (!o.combat) {
        // Follow the velocity relative to the moving central body. Set this
        // before a rendezvous can request the craft's local camera bearing.
        const hub = o.parent || o.lane.hub;
        o.velAt(simT, o.pos2);
        const u = o.pos2,
          v = hub.vel;
        this.tmpD.set(u.x - v.x, u.z - v.z, v.y - u.y);
        if (this.tmpD.lengthSq() > 1e-12) {
          this.orientation.lookAt(ZERO, this.tmpD, UP);
          o.grp.quaternion.setFromRotationMatrix(this.orientation);
        }
      }
    }
  }

  // phase 2: render placement relative to the focus
  place(focusPos, simT, dtWall) {
    this.epoch += dtWall;
    let nearestPort = null,
      nearestRange = Infinity;
    for (const o of this.objects) {
      this.tmp.set(o.pos.x - focusPos.x, o.pos.y - focusPos.y, o.pos.z - focusPos.z);
      toRender(this.tmp, o.grp.position);

      if (o.combat) {
        o.grp.quaternion.setFromUnitVectors(FWD, o.combat.faceR);
      } else if (o.attitude) {
        o.grp.quaternion.copy(o.attitude);
      }
      if (o.kind === 'station') {
        const distance = o.grp.position.lengthSq();
        if (distance < nearestRange && distance < (o.radiusKm * 3 + 2) ** 2) {
          nearestRange = distance;
          nearestPort = o;
        }
      }
      // Sub-pixel objects remain on their analytic paths with their labels.
      // Do not submit tens of thousands of invisible triangles to the GPU.
      const inRange = o.grp.position.lengthSq() < (o.radiusKm * 1600) ** 2;
      if (o.spin) o.angle = ((o.angle || 0) + dtWall * o.spin * (1 + 12 * (o.charge || 0))) % TAU;
      if (o.grp.present) o.grp.present(inRange, o.angle || 0);
      if (o === this.gate && o.grp.visible && this.sky) {
        o.field ??= new GateField(o, this.sky);
        o.field.update(this.epoch, o.charge);
      }
      if (o.kind === 'station' && o.grp.visible) {
        const close = o.grp.position.lengthSq() < (o.radiusKm * 20) ** 2;
        if (close && o.activity === undefined) o.activity = stationActivity(o.grp);
        o.activity?.(this.epoch, close);
      }
    }
    const p = this.sim.ship.pos;
    this.shipPosition.set(p.x - focusPos.x, p.z - focusPos.z, focusPos.y - p.y);
    this.bay.place(nearestPort, this.shipPosition, dtWall);
  }
}
