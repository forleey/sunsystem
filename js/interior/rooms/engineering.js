// Engineering (M3.4): the drive core with its pulsing ring, the gantry grating
// around it with posts and a handrail, the spark panel on the port wall that
// bursts every 20 to 40 s, and the generator. Built in the HULL frame and
// turned with ctx.H2I; the ring pulse and the sparks run through ctx.animators.
import * as THREE from 'three';
import { GLOW_TEX } from '../../ship3d.js?v=104';
import { SOFT_TERMINATOR } from '../../models.js?v=104';
import { ROOMS, CORE, ENGINEERING, SHELL, hullToInterior } from '../hull_frame.js?v=104';
import { placeProps } from '../props.js?v=104';
import { plain } from '../trim.js?v=104';

export function buildEngineering(ctx) {
  const { add, solids, group, animators, FIXED, H2I, hullBox } = ctx;
  const e = ROOMS.engineering, E = ENGINEERING;
  const H = (g) => g.applyMatrix4(H2I);

  // ---- the core: a dark cylinder, a solid square footprint
  const cyl = new THREE.CylinderGeometry(CORE.radius, CORE.radius, CORE.topY - CORE.floorY, 48);
  cyl.translate(CORE.x, (CORE.topY + CORE.floorY) / 2, CORE.z);
  const coreMat = plain({ color: 0x1a1d20, metalness: 0.3, roughness: 0.6, emissive: 0x0c2a44, emissiveIntensity: 0.25 });
  const core = new THREE.Mesh(H(cyl), coreMat);
  core.name = 'core';
  group.add(core);
  solids.push(hullBox(CORE.x - CORE.radius, CORE.x + CORE.radius, CORE.floorY, CORE.topY, CORE.z - CORE.radius, CORE.z + CORE.radius, 'core'));
  // bands around the core so the cylinder reads as machinery
  for (const y of [CORE.floorY + 0.6, E.ring.y - 0.35, E.ring.y + 0.35, CORE.topY - 0.7]) {
    const band = new THREE.TorusGeometry(CORE.radius + 0.03, 0.05, 8, 64);
    band.rotateX(Math.PI / 2); band.translate(CORE.x, y, CORE.z);
    add(H(band), 'frame', FIXED.frame);
  }

  // ---- the pulsing ring
  const ringGeom = new THREE.TorusGeometry(E.ring.radius, E.ring.tube, 12, 96);
  ringGeom.rotateX(Math.PI / 2); ringGeom.translate(CORE.x, E.ring.y, CORE.z);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x0a1a28, emissive: E.ring.color, emissiveIntensity: 1.2, roughness: 0.4, metalness: 0 });
  ringMat.defines = { [SOFT_TERMINATOR]: '' };
  const ring = new THREE.Mesh(H(ringGeom), ringMat);
  ring.name = 'coreRing';
  group.add(ring);
  animators.push(({ t }) => {
    const k = 0.5 + 0.5 * Math.sin(2 * Math.PI * t / E.ring.pulseSeconds);
    ringMat.emissiveIntensity = 0.5 + 1.8 * k;
    coreMat.emissiveIntensity = 0.15 + 0.3 * k;
  });

  // ---- gantry: annulus grating, posts, handrail with stanchions
  const g = E.gantry;
  const sh = new THREE.Shape();
  sh.absarc(0, 0, g.outer, 0, Math.PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, g.inner, 0, Math.PI * 2, true);
  sh.holes.push(hole);
  const plate = new THREE.ExtrudeGeometry(sh, { depth: g.thickness, bevelEnabled: false, curveSegments: 48 });
  plate.rotateX(Math.PI / 2); plate.translate(CORE.x, g.y, CORE.z);
  add(H(plate), 'platform', FIXED.platform);
  const rp = (g.inner + g.outer) / 2;
  for (let k = 0; k < g.posts; k++) {
    const a = k * Math.PI * 2 / g.posts, x = CORE.x + rp * Math.cos(a), z = CORE.z + rp * Math.sin(a);
    const post = new THREE.CylinderGeometry(g.postRadius, g.postRadius, g.y - g.thickness - e.floorY, 10);
    post.translate(x, (e.floorY + g.y - g.thickness) / 2, z);
    add(H(post), 'ladder', FIXED.ladder);
    solids.push(hullBox(x - g.postRadius, x + g.postRadius, e.floorY, g.y, z - g.postRadius, z + g.postRadius, 'post'));
    const st = new THREE.CylinderGeometry(0.02, 0.02, g.railHeight, 8);
    st.translate(CORE.x + (g.outer - 0.06) * Math.cos(a), g.y + g.railHeight / 2, CORE.z + (g.outer - 0.06) * Math.sin(a));
    add(H(st), 'handrail', FIXED.handrail);
  }
  const rail = new THREE.TorusGeometry(g.outer - 0.06, 0.02, 8, 64);
  rail.rotateX(Math.PI / 2); rail.translate(CORE.x, g.y + g.railHeight, CORE.z);
  add(H(rail), 'handrail', FIXED.handrail);

  // ---- spark panel on the port wall: an open box with a dark board, sparks fly into the room
  const sp = E.sparkPanel, T = SHELL.thickness, xWall = e.x[0] + T;   // inner face of the port wall
  const frame = [];
  const fb = (x0, x1, y0, y1, z0, z1) => { const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); b.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); frame.push(b); };
  const y0 = sp.y - sp.height / 2, y1 = sp.y + sp.height / 2, z0 = sp.z - sp.width / 2, z1 = sp.z + sp.width / 2, d = 0.12;
  fb(xWall, xWall + d, y0, y0 + 0.04, z0, z1); fb(xWall, xWall + d, y1 - 0.04, y1, z0, z1);
  fb(xWall, xWall + d, y0, y1, z0, z0 + 0.04); fb(xWall, xWall + d, y0, y1, z1 - 0.04, z1);
  for (const b of frame) add(H(b), 'frame', FIXED.frame);
  // the open door, hanging on the aft side
  const door = new THREE.BoxGeometry(sp.width, sp.height, 0.02);
  door.translate(sp.width / 2, 0, 0); door.rotateY(-1.25); door.translate(xWall + d, sp.y, z0);
  add(H(door), 'switchBase', FIXED.switchBase);
  // the board with a few lit breakers
  const board = new THREE.BoxGeometry(0.02, sp.height - 0.1, sp.width - 0.1); board.translate(xWall + 0.02, sp.y, sp.z);
  add(H(board), 'switchBase', FIXED.switchBase);
  for (let i = 0; i < 8; i++) {
    const lamp = new THREE.BoxGeometry(0.015, 0.03, 0.03);
    lamp.translate(xWall + 0.04, y0 + 0.15 + (i % 4) * 0.18, z0 + 0.15 + Math.floor(i / 4) * 0.35);
    const m = new THREE.Mesh(H(lamp), new THREE.MeshBasicMaterial({ color: i === 5 ? 0xff3b2a : 0x4cff7a }));
    group.add(m);
  }
  // sparks: a pool of additive sprites, a burst every sp.every seconds
  const origin = hullToInterior(xWall + 0.06, sp.y, sp.z);
  const nrm = new THREE.Vector3(-1, 0, 0);                    // hull +X (into the room) is interior -X
  const sparkMat = new THREE.SpriteMaterial({ map: GLOW_TEX, color: 0xffc27a, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
  const sparks = [];
  for (let i = 0; i < sp.count; i++) {
    const s = new THREE.Sprite(sparkMat.clone());
    s.visible = false;
    group.add(s);
    sparks.push({ sprite: s, vel: new THREE.Vector3(), age: Infinity });
  }
  let seed = 3;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let next = 6 + rnd() * 6;                                    // the first burst comes early, so a visitor sees one
  let last = null;
  const burst = () => {
    for (const k of sparks) {
      k.age = 0;
      k.sprite.visible = true;
      k.sprite.position.set(origin.x, origin.y, origin.z);
      k.vel.set(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5).multiplyScalar(1.6).addScaledVector(nrm, sp.speed * (0.4 + rnd()));
      k.sprite.scale.setScalar(0.05 + rnd() * 0.04);
      k.sprite.material.color.setHex(rnd() < 0.3 ? 0xffffff : 0xffb060);
    }
  };
  animators.push(({ t }) => {
    if (last === null) { last = t; return; }
    const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
    next -= dt;
    if (next <= 0) { burst(); next = sp.every[0] + rnd() * (sp.every[1] - sp.every[0]); }
    for (const k of sparks) {
      if (k.age >= sp.seconds) { if (k.sprite.visible) k.sprite.visible = false; continue; }
      k.age += dt;
      k.vel.y -= 9.81 * 0.5 * dt;
      k.vel.multiplyScalar(1 - 1.5 * dt);
      k.sprite.position.addScaledVector(k.vel, dt);
      const f = 1 - k.age / sp.seconds;
      k.sprite.material.opacity = f;
      k.sprite.scale.setScalar(0.02 + 0.07 * f);
    }
  });
  ctx.sparks = { burst, sparks };

  return placeProps(group, E.props, { solids });
}
