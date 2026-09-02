// The hold (M3.3): curved bench around a round table, the live system map
// hologram over it (body positions from sim, radially compressed), pipes and
// the breaker panel on the aft wall, a few crates. Built in the HULL frame
// and turned with ctx.H2I; the hologram lives as a group in interior metres
// and is driven every frame through ctx.animators.
import * as THREE from 'three';
import { GLOW_TEX } from '../../ship3d.js?v=104';
import { ROOMS, HOLD, hullToInterior } from '../hull_frame.js?v=104';
import { placeProps } from '../props.js?v=104';

// ring sector in the hull XZ plane, extruded downward from topY by depth
function ringSector(cx, cz, rIn, rOut, a0, a1, depth, topY) {
  const sh = new THREE.Shape();
  sh.absarc(0, 0, rOut, a0, a1, false);
  sh.absarc(0, 0, rIn, a1, a0, true);
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 40 });
  g.rotateX(Math.PI / 2);          // shape (X, Y, d) -> hull (X, -d, Y): Y becomes Z, the extrusion points down
  g.translate(cx, topY, cz);
  return g;
}

export function buildHold(ctx) {
  const { add, solids, group, animators, FIXED, H2I, hullBox } = ctx;
  const h = ROOMS.hold, tb = HOLD.table, bn = HOLD.bench, ho = HOLD.hologram;
  const H = (g) => g.applyMatrix4(H2I);

  // ---- table: top disc on a pedestal, a square solid under it
  const top = new THREE.CylinderGeometry(tb.radius, tb.radius, tb.thickness, 48);
  top.translate(tb.x, tb.topY - tb.thickness / 2, tb.z);
  add(H(top), 'tableTop', FIXED.tableTop);
  const pedH = tb.topY - tb.thickness - h.floorY;
  const ped = new THREE.CylinderGeometry(tb.pedestalRadius, tb.pedestalRadius * 1.8, pedH, 24);
  ped.translate(tb.x, h.floorY + pedH / 2, tb.z);
  add(H(ped), 'seat', FIXED.seat);
  const tr = tb.radius * 0.8;
  solids.push(hullBox(tb.x - tr, tb.x + tr, h.floorY, tb.topY, tb.z - tr, tb.z + tr, 'table'));

  // ---- bench: seat ring and backrest, solids as one box per arc segment
  const rIn = bn.radius - bn.width / 2, rOut = bn.radius + bn.width / 2;
  add(H(ringSector(tb.x, tb.z, rIn, rOut, bn.arc[0], bn.arc[1], bn.thickness, bn.seatY)), 'bench', FIXED.bench);
  add(H(ringSector(tb.x, tb.z, rOut - bn.backThickness, rOut, bn.arc[0], bn.arc[1], bn.backHeight, bn.seatY + bn.backHeight)), 'bench', FIXED.bench);
  // a skirt under the seat so the bench does not float
  add(H(ringSector(tb.x, tb.z, rIn + 0.05, rOut - 0.05, bn.arc[0], bn.arc[1], bn.seatY - bn.thickness - h.floorY, bn.seatY - bn.thickness)), 'seat', FIXED.seat);
  for (let k = 0; k < bn.segments; k++) {
    const a0 = bn.arc[0] + (bn.arc[1] - bn.arc[0]) * k / bn.segments, a1 = bn.arc[0] + (bn.arc[1] - bn.arc[0]) * (k + 1) / bn.segments;
    const xs = [], zs = [];
    for (const a of [a0, a1, (a0 + a1) / 2]) for (const rr of [rIn, rOut]) { xs.push(tb.x + rr * Math.cos(a)); zs.push(tb.z + rr * Math.sin(a)); }
    solids.push(hullBox(Math.min(...xs), Math.max(...xs), h.floorY, bn.seatY + bn.backHeight, Math.min(...zs), Math.max(...zs), 'bench'));
  }

  // ---- hologram: base disc, orbit rings, one sprite per body and the ship
  const holo = new THREE.Group();
  holo.name = 'hologram';
  const hc = hullToInterior(tb.x, ho.y, tb.z);
  holo.position.set(hc.x, hc.y, hc.z);
  const cyan = new THREE.Color(ho.color);
  const base = new THREE.Mesh(new THREE.CircleGeometry(ho.radius + 0.06, 48),
    new THREE.MeshBasicMaterial({ color: cyan, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.12;
  holo.add(base);
  const ringMat = new THREE.LineBasicMaterial({ color: cyan, transparent: true, opacity: ho.ringOpacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const spriteMat = (color, opacity = 0.9) => new THREE.SpriteMaterial({ map: GLOW_TEX, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const sun = new THREE.Sprite(spriteMat(0xffd9a0));
  sun.scale.setScalar(ho.sunSize);
  holo.add(sun);
  const ship = new THREE.Sprite(spriteMat(0xffb060, 1));
  ship.scale.setScalar(ho.shipSize);
  holo.add(ship);
  const tracked = [];          // { body, sprite } for every body with an orbit (moons ride with their planet, too small here)
  let aMax = 0;
  const bodiesRef = { list: null, sun: null, shipPos: null, ringRadius: () => 0 };
  const radius = (d) => ho.radius * Math.pow(Math.max(d, 1) / aMax, ho.exponent);
  const setup = (sim) => {
    bodiesRef.list = sim.bodies;
    bodiesRef.sun = sim.bodies[0];
    for (const b of sim.bodies) if (b.def && b.def.a && b.def.type !== 'moon') aMax = Math.max(aMax, b.def.a);
    for (const b of sim.bodies) {
      if (!b.def || !b.def.a || b.def.type === 'moon') continue;
      const s = new THREE.Sprite(spriteMat(b.def.c1 || 0x88ccff));
      s.scale.setScalar(ho.planetSize * (b.def.type === 'gas' ? 1.5 : 1));
      holo.add(s);
      tracked.push({ body: b, sprite: s });
      const rr = radius(b.def.a), pts = [];
      for (let i = 0; i < ho.ringSegments; i++) { const a = i / ho.ringSegments * Math.PI * 2; pts.push(rr * Math.cos(a), 0, rr * Math.sin(a)); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      holo.add(new THREE.LineLoop(lg, ringMat));
    }
  };
  const place = (sprite, pos, sunPos) => {
    // the sim's ecliptic is its x-y plane (scene.js toRender maps y to -z); the map is that plane seen from above
    const dx = pos.x - sunPos.x, dy = pos.y - sunPos.y, d = Math.hypot(dx, dy);
    const rr = d > 0 ? radius(d) / d : 0;
    sprite.position.set(-dx * rr, 0.01, dy * rr);
  };
  animators.push(({ sim, t }) => {
    if (!sim) return;
    if (!bodiesRef.list) setup(sim);
    const sp = bodiesRef.sun.pos;
    for (const { body, sprite } of tracked) place(sprite, body.pos, sp);
    place(ship, sim.ship.pos, sp);
    ship.material.opacity = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 5));   // the ship blinks
  });
  group.add(holo);
  ctx.hologram = { group: holo, tracked, ship, sun };

  // ---- aft wall pipes and breaker, crates
  return placeProps(group, HOLD.props, { solids });
}
