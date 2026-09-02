// The cockpit (M3.1): console with a gauge shelf and toggle rows, overhead
// panel, power box on the port wall, the five-pane window in the fore wall
// and the raked ceiling glass. Built in the HULL frame (x right, y up,
// z nose) and turned into the interior frame with ctx.H2I before it reaches
// the sinks. The four seats come from deck.js (SEATS); deck.js also leaves
// the fore wall open above COCKPIT.sillY and the ceiling open forward of
// COCKPIT.rakeZ, which is what makes the window a real hole.
import * as THREE from 'three';
import { ROOMS, SHELL, COCKPIT } from '../hull_frame.js?v=104';
import { placeProps } from '../props.js?v=104';
import { plain } from '../trim.js?v=104';

const box = (x0, x1, y0, y1, z0, z1) => {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};
const LAMP_COLORS = [0x4cff7a, 0xffb23a, 0xff3b2a, 0x7fc8ff, 0xffffff, 0x4cff7a, 0xffb23a];

export function buildCockpit(ctx) {
  const { add, solids, group, FIXED, glassMat, H2I, hullBox } = ctx;
  const r = ROOMS.cockpit, C = COCKPIT, T = SHELL.thickness, fw = C.frameWidth;
  const zWall = r.z[1] - T;                 // inner face of the fore wall
  const xIn = [r.x[0] + T, r.x[1] - T];     // inner faces of the side walls
  const H = (g) => g.applyMatrix4(H2I);

  // ---- console: shelf block, slope up to the sill, block under the slope; one solid
  const cs = C.console;
  solids.push(hullBox(cs.x[0], cs.x[1], r.floorY, C.sillY, cs.z0, r.z[1], 'console'));
  add(H(box(cs.x[0], cs.x[1], r.floorY, cs.backY, cs.z0, cs.shelfZ1)), 'console', FIXED.console);
  add(H(box(cs.x[0], cs.x[1], r.floorY, cs.backY, cs.shelfZ1, zWall)), 'console', FIXED.console);
  const run = zWall - cs.shelfZ1, rise = C.sillY - cs.backY, len = Math.hypot(run, rise), ang = Math.atan2(rise, run);
  const slope = new THREE.BoxGeometry(cs.x[1] - cs.x[0], cs.thickness, len);
  slope.translate(0, -cs.thickness / 2, 0);            // top face through the local origin
  slope.rotateX(-ang);                                 // +z end (the wall) rises
  slope.translate(0, (cs.backY + C.sillY) / 2, (cs.shelfZ1 + zWall) / 2);
  add(H(slope), 'console', FIXED.console);
  // a point on the slope surface and the frame standing on it
  const surfY = (z) => cs.backY + rise * (z - cs.shelfZ1) / run;
  const onSlope = (x, z) => new THREE.Matrix4().makeTranslation(x, surfY(z), z).multiply(new THREE.Matrix4().makeRotationX(-ang));

  // ---- toggle switches on the slope: base, lever, every third one with a lamp
  const sw = C.switches;
  let n = 0;
  for (const z of sw.rows) {
    for (let i = 0; i < sw.count; i++, n++) {
      const x = sw.x[0] + (sw.x[1] - sw.x[0]) * i / (sw.count - 1);
      const M = onSlope(x, z);
      const base = new THREE.BoxGeometry(sw.base, 0.03, sw.base); base.translate(0, 0.015, 0); base.applyMatrix4(M);
      add(H(base), 'switchBase', FIXED.switchBase);
      const up = ((n * 7) % 3) !== 0;                       // most levers up, some down
      const lever = new THREE.BoxGeometry(0.012, sw.lever, 0.012);
      lever.translate(0, sw.lever / 2, 0);
      lever.rotateX(up ? 0.45 : -0.45);
      lever.translate(0, 0.03, 0);
      lever.applyMatrix4(M);
      add(H(lever), 'lever', FIXED.lever);
      if (i % 3 === 1) {
        const lamp = new THREE.BoxGeometry(0.02, 0.01, 0.02); lamp.translate(sw.base * 0.9, 0.005, 0); lamp.applyMatrix4(M);
        const m = new THREE.Mesh(H(lamp), new THREE.MeshBasicMaterial({ color: LAMP_COLORS[n % LAMP_COLORS.length] }));
        m.material.color.multiplyScalar(1.6);
        group.add(m);
      }
    }
  }

  // ---- overhead panel: a box under the ceiling with a lamp grid on its underside
  const ov = C.overhead;
  add(H(box(ov.x[0], ov.x[1], ov.y - ov.thickness, ov.y, ov.z[0], ov.z[1])), 'console', FIXED.console);
  const [rows, cols] = ov.lamps;
  const lampGeoms = new Map();
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const x = ov.x[0] + 0.15 + (ov.x[1] - ov.x[0] - 0.3) * j / (cols - 1);
    const z = ov.z[0] + 0.25 + (ov.z[1] - ov.z[0] - 0.5) * i / (rows - 1);
    const lit = ((i * cols + j) * 5) % 4 !== 0;
    const color = lit ? LAMP_COLORS[(i * 3 + j) % LAMP_COLORS.length] : 0x141414;
    const g = new THREE.BoxGeometry(0.035, 0.012, 0.035); g.translate(x, ov.y - ov.thickness - 0.006, z);
    if (!lampGeoms.has(color)) lampGeoms.set(color, []);
    lampGeoms.get(color).push(H(g));
  }
  for (const [color, gs] of lampGeoms) {
    const mat = color === 0x141414 ? plain({ color, roughness: 0.4, metalness: 0.2 }) : new THREE.MeshBasicMaterial({ color });
    if (color !== 0x141414) mat.color.multiplyScalar(1.4);
    for (const g of gs) group.add(new THREE.Mesh(g, mat));
  }
  // two switch rows on the overhead's aft edge, levers hanging down
  for (let i = 0; i < 6; i++) {
    const x = ov.x[0] + 0.2 + (ov.x[1] - ov.x[0] - 0.4) * i / 5, z = ov.z[0] + 0.1;
    const base = new THREE.BoxGeometry(sw.base, 0.03, sw.base); base.translate(x, ov.y - ov.thickness - 0.015, z);
    add(H(base), 'switchBase', FIXED.switchBase);
    const lever = new THREE.BoxGeometry(0.012, sw.lever, 0.012); lever.translate(0, -sw.lever / 2, 0); lever.rotateX(i % 2 ? 0.4 : -0.3);
    lever.translate(x, ov.y - ov.thickness - 0.03, z);
    add(H(lever), 'lever', FIXED.lever);
  }

  // ---- window frames: mullions in the fore wall, sill and head bars, the raked ceiling grid
  const bars = [];
  const bar = (x0, x1, y0, y1, z0, z1) => bars.push(box(x0, x1, y0, y1, z0, z1));
  const zf = [zWall, zWall + fw];                                  // frame depth on the inner face of the wall
  for (const mx of C.mullions) bar(mx - fw / 2, mx + fw / 2, C.sillY, r.ceilY, zf[0], zf[1]);
  bar(xIn[0], xIn[1], C.sillY, C.sillY + fw, zf[0], zf[1]);      // sill
  bar(xIn[0], xIn[1], r.ceilY - fw, r.ceilY, zf[0], zf[1]);      // head, meets the ceiling grid
  const yc = [r.ceilY - fw, r.ceilY];
  for (const mx of C.mullions) bar(mx - fw / 2, mx + fw / 2, yc[0], yc[1], C.rakeZ, zWall);
  bar(xIn[0], xIn[1], yc[0], yc[1], C.rakeZ - fw, C.rakeZ);      // cross bar where the ceiling glass starts
  bar(xIn[0], xIn[0] + fw, yc[0], yc[1], C.rakeZ, zWall);        // edge bars along the side walls
  bar(xIn[1] - fw, xIn[1], yc[0], yc[1], C.rakeZ, zWall);
  for (const g of bars) add(H(g), 'frame', FIXED.frame);

  // ---- the glass: fore wall pane in the slab's mid plane, ceiling pane just over the frame bars
  const panes = [];
  const quad = (a, b, c, d) => panes.push(...a, ...b, ...c, ...a, ...c, ...d);
  const zg = r.z[1] - T / 2, yg = r.ceilY + 0.02;
  quad([xIn[0], C.sillY, zg], [xIn[1], C.sillY, zg], [xIn[1], r.ceilY, zg], [xIn[0], r.ceilY, zg]);
  quad([xIn[0], yg, C.rakeZ], [xIn[1], yg, C.rakeZ], [xIn[1], yg, zg], [xIn[0], yg, zg]);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(panes, 3));
  pg.computeVertexNormals();
  ctx.boxUV(pg);
  const glassMesh = new THREE.Mesh(H(pg), glassMat);
  glassMesh.name = 'cockpitPanes';
  glassMesh.renderOrder = 10;
  group.add(glassMesh);

  // ---- props: gauges on the shelf, the power box on the port wall
  return placeProps(group, [
    ...C.gauges.map((g) => ({ ...g, y: cs.backY })),
    C.powerBox,
  ], { solids });
}
