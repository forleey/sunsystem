// Exercise both legs with the same warp ramp and arrival callbacks as flight.
// Wall time is simulated. GPU and input tests run in WebKit separately.
import assert from 'node:assert/strict';
import { Sim, V3 } from '../js/physics.js';
import { SHIP, G_ACC, ANDROMEDA as A, C_KMS } from '../js/data.js';

const target = new V3(
  Math.cos(A.eclLat) * Math.cos(A.eclLon),
  Math.cos(A.eclLat) * Math.sin(A.eclLon),
  Math.sin(A.eclLat)
).scale(A.dist - 1.45 * A.radius);
for (const relativistic of [false, true]) {
  for (const [fps, g] of [
    [60, 1],
    [30, 1],
    [12, 1],
    [40, 0],
  ]) {
    const sim = new Sim(),
      s = sim.ship;
    sim.relativistic = relativistic;
    sim.gMult = g;
    sim.computeAcc();
    const earth = sim.body('Earth');
    for (const home of [false, true]) {
      let arrived = 0,
        peak = 0,
        wall = 0,
        warp = 1;
      const phases = new Set();
      const trip = (s.autopilot = {
        targetFn: home ? () => earth.pos.clone().add(new V3(SHIP.startOrbitR, 0, 0)) : () => target,
        accel: SHIP.jumpAccelG * G_ACC,
        arriveR: home ? 4000 : 6e16,
        arriveV: home ? 80 : 2e6,
        onDone() {
          arrived++;
          if (home) sim.resetShip();
        },
      });
      const start = sim.time;
      while (s.autopilot && wall < 90) {
        const dt = 1 / fps;
        const proposed = sim.apSuggestedWarp();
        warp = Math.min(proposed, warp + (proposed - warp) * (1 - Math.exp(-6.6 * dt)));
        sim.step(warp * dt);
        peak = Math.max(peak, s.vel.len());
        phases.add(trip.phase);
        wall += dt;
      }
      assert.equal(arrived, 1, 'autopilot settles');
      assert(phases.has('BURN') && phases.has('DECEL'));
      assert.equal(s.lastG, 0);
      assert(Number.isFinite(s.pos.len()));
      if (relativistic) {
        assert(peak <= C_KMS * (1 + 1e-12) && peak > C_KMS * 0.999);
        assert(sim.time - start > (target.len() / C_KMS) * 0.98);
      } else assert(peak > 1e11 && peak < 1.55e11);
      if (home) {
        assert(Math.abs(s.pos.clone().sub(earth.pos).len() - 25000) < 0.6);
        if (g) {
          const lunar = sim.body('Moon').pos.clone().sub(earth.pos).len();
          assert(lunar > 330000 && lunar < 435000);
          assert(earth.pos.len() > 1.4e8 && earth.pos.len() < 1.6e8);
        }
      } else {
        assert(s.pos.clone().sub(target).len() < trip.arriveR);
        assert.equal(s.u.len(), 0);
      }
      console.log(
        home ? 'Home' : 'Outbound',
        relativistic ? 'c' : 'Newton',
        fps + ' Hz',
        'G=' + g,
        wall.toFixed(1) + ' s'
      );
    }
  }
}
// Guard against drift and cancellation in f&g propagation.
for (const turns of [0.25, 1, 2500000.25]) {
  const arc = Sim.keplerPropagate(new V3(1, 0, 0), new V3(0, 1, 0), 1, 2 * Math.PI * turns);
  assert(Math.abs(arc.r.len() - 1) < 1e-10);
  assert(Math.abs(arc.v.len() - 1) < 1e-10);
  assert(Math.abs(arc.r.y - (turns === 1 ? 0 : 1)) < 1e-9);
}
console.log('JUMP PASS: coordinate time, light limit, braking, capture, long-term precision');
