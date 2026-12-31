// Exterior propulsion and attitude-control visuals of the player battleship.
//
// FRAMES. Every anchor arrives in the HULL frame: metres, hull-centred, nose
// +Z, up +Y, starboard +X. That is the frame of js/ship_contract.js and
// of the geometry contract. Inside shipView.grp the units are render
// kilometres and two axes are mirrored, because models.js turns the hull by
// yaw PI, so (x, y, z)_grp = (-x, y, -z)_hull * 0.001. hullToGrp and
// hullDirToGrp are the only two places where that conversion happens; nothing
// below ever writes a mirrored constant by hand.
//
// ONE WORLD. Every primitive here is a child of shipView.grp in the SPACE
// scene, on layer 0. There is no second camera, no render texture, no
// backdrop: the kilometre-scale scene that carries the planets carries the
// plumes, so a burn seen through a cupola window is the same burn the chase
// camera sees. Boarded, the hull occludes them by depth exactly as it should.
//
// SOFT ADDITIVE SHELLS, NOT BLOBS. A plume is a real cone shell whose alpha
// falls with |dot(normal, view)|: the silhouette fades to zero instead of
// ending on an edge, and the shape foreshortens when the ship turns. A dome
// cap is the complement (bright down the axis, gone from the side), so the
// pair covers every viewing angle with no billboard and no screen-space glow.
// The same shader serves the RCS puffs (instanced) and the warp shells.
//
// COST. Fixed pools, no allocation in update(). Engines: 4 draws of ~150
// triangles each plus one sprite. RCS: one instanced draw for the whole pool,
// hidden while nothing burns. No full-screen pass is added anywhere.
import * as THREE from 'three';

export const M_TO_KM = 0.001;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// hull metres -> shipView.grp local kilometres
export function hullToGrp(x, y, z, out) {
  return out.set(-x * M_TO_KM, y * M_TO_KM, -z * M_TO_KM);
}
// hull direction -> grp direction (same 180 deg turn about Y, so torque
// vectors transform identically: no sign table anywhere)
export function hullDirToGrp(x, y, z, out) {
  return out.set(-x, y, -z).normalize();
}

// ---------------------------------------------------------------- primitives

// Revolved open shell around +Z from a profile of {z, r} points. Carries
// position, aNormal (outward) and aT (0 at the first profile point, 1 at the
// last). No caps: a shell is a volume hint, not a solid.
export function revolveShell(profile, radial = 16) {
  const rings = profile.length, cols = radial + 1;      // seam duplicated
  const n = rings * cols;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), tt = new Float32Array(n);
  const pn = [];
  for (let i = 0; i < rings; i++) {
    let dr = 0, dz = 0;
    if (i > 0) { dr += profile[i].r - profile[i - 1].r; dz += profile[i].z - profile[i - 1].z; }
    if (i < rings - 1) { dr += profile[i + 1].r - profile[i].r; dz += profile[i + 1].z - profile[i].z; }
    // outward normal in the (r, z) half plane for a profile walked forward
    const nr = dz, nz = -dr, l = Math.hypot(nr, nz) || 1;
    pn.push({ r: nr / l, z: nz / l });
  }
  for (let i = 0; i < rings; i++) {
    const p = profile[i], nv = pn[i], t = rings > 1 ? i / (rings - 1) : 0;
    for (let j = 0; j < cols; j++) {
      const a = (j / radial) * TAU, c = Math.cos(a), s = Math.sin(a), k = i * cols + j;
      pos[k * 3] = p.r * c; pos[k * 3 + 1] = p.r * s; pos[k * 3 + 2] = p.z;
      nrm[k * 3] = nv.r * c; nrm[k * 3 + 1] = nv.r * s; nrm[k * 3 + 2] = nv.z;
      tt[k] = t;
    }
  }
  const idx = [];
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * cols + j, b = a + 1, c = a + cols + 1, d = a + cols;
    idx.push(a, b, d, b, c, d);                          // outward winding, checked
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aNormal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(tt, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// Truncated cone shell of unit length along +Z: scale.z stretches it and
// three's normalMatrix keeps the normals honest, so the soft edge stays right
// at any throttle.
export function coneShell(r0, r1, radial = 16, rings = 4) {
  const p = [];
  for (let i = 0; i < rings; i++) { const t = i / (rings - 1); p.push({ z: t, r: r0 + (r1 - r0) * t }); }
  return revolveShell(p, radial);
}

// Dome bulging toward +Z: rim of radius r at z = 0, apex at z = depth. aT runs
// 0 at the rim to 1 at the apex.
export function domeCap(r, depth, radial = 20, rings = 4) {
  const p = [];
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1), a = t * Math.PI * 0.5;
    p.push({ z: depth * Math.sin(a), r: r * Math.cos(a) });
  }
  return revolveShell(p, radial);
}

// ---------------------------------------------------------------- materials

const SOFT_DECL = /* glsl */`
  uniform float uEdge, uRim, uHead, uTail, uCurve, uBands, uBandAmp, uPhase, uGain;
  varying vec3 vSoftN;
  varying vec3 vSoftV;
  varying float vSoftT;`;

const SOFT_ALPHA = /* glsl */`
  float nd = abs(dot(normalize(vSoftN), normalize(vSoftV)));
  float shape = mix(pow(nd, uEdge), pow(1.0 - nd, uEdge), uRim);
  float ax = mix(uHead, uTail, pow(clamp(vSoftT, 0.0, 1.0), uCurve));
  float band = 1.0;
  if (uBands > 0.5) {
    float w = 1.0 - clamp(vSoftT, 0.0, 1.0);
    band += uBandAmp * w * w * cos(clamp(vSoftT, 0.0, 1.0) * uBands * 6.2831853 - uPhase);
  }
  diffuseColor.a *= shape * ax * band * uGain;`;

// MeshBasicMaterial carries three's own instancing, log-depth and clipping
// chunks for us; only the alpha model is injected. Never a RawShaderMaterial:
// the renderer runs with logarithmicDepthBuffer and hand-rolled shaders lose
// it silently.
function softMaterial({ color = 0xffffff, edge = 1, rim = 0, side = THREE.FrontSide, instanced = false }) {
  const m = new THREE.MeshBasicMaterial({
    color, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: true, side,
  });
  const u = {
    uEdge: { value: edge }, uRim: { value: rim },
    uHead: { value: 1 }, uTail: { value: 0 }, uCurve: { value: 1 },
    uBands: { value: 0 }, uBandAmp: { value: 0.5 }, uPhase: { value: 0 },
    uGain: { value: 1 },
  };
  m.userData.u = u;
  m.userData.base = new THREE.Color().copy(m.color);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + SOFT_DECL
        + '\nattribute vec3 aNormal;\nattribute float aT;'
        + (instanced ? '\nattribute vec3 aOrigin;\nattribute vec3 aDir;\nattribute float aScale;\nattribute float aBright;\nvarying float vSoftB;' : ''))
      .replace('#include <begin_vertex>', instanced ? /* glsl */`
        vec3 zAx = normalize(aDir);
        vec3 ref = abs(zAx.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 xAx = normalize(cross(ref, zAx));
        vec3 yAx = cross(zAx, xAx);
        mat3 iB = mat3(xAx, yAx, zAx);
        vec3 transformed = aOrigin + iB * (position * aScale);
        vec3 softN = iB * aNormal;
        vSoftB = aBright;
      ` : '#include <begin_vertex>\n vec3 softN = aNormal;')
      .replace('#include <project_vertex>', /* glsl */`
        #include <project_vertex>
        vSoftV = normalize(-mvPosition.xyz);
        #if defined( USE_INSTANCING )
          softN = mat3(instanceMatrix) * softN;
        #endif
        vSoftN = normalize(normalMatrix * softN);
        vSoftT = aT;
      `);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + SOFT_DECL
        + (instanced ? '\nvarying float vSoftB;' : ''))
      .replace('#include <opaque_fragment>', SOFT_ALPHA
        + (instanced ? '\n diffuseColor.a *= vSoftB;' : '')
        + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => (instanced ? 'sbSoftI' : 'sbSoft');
  return m;
}

// convenience: set the whole alpha profile of a soft shell in one call
function shape(mat, { head, tail, curve, gain, bands, bandAmp, edge, rim }) {
  const u = mat.userData.u;
  if (head != null) u.uHead.value = head;
  if (tail != null) u.uTail.value = tail;
  if (curve != null) u.uCurve.value = curve;
  if (gain != null) u.uGain.value = gain;
  if (bands != null) u.uBands.value = bands;
  if (bandAmp != null) u.uBandAmp.value = bandAmp;
  if (edge != null) u.uEdge.value = edge;
  if (rim != null) u.uRim.value = rim;
}
export { softMaterial, shape as shapeSoft };

// ---------------------------------------------------------------- anchors

const vec3of = (v, d) => {
  if (!v) return d;
  if (Array.isArray(v)) return { x: v[0], y: v[1], z: v[2] };
  return { x: v.x ?? d.x, y: v.y ?? d.y, z: v.z ?? d.z };
};

// Converts the shared metric contract once, never guesses legacy hull anchors.
// Directions default to hull axes; frame='render' is useful for isolated tests.
export function resolveAnchors(ship) {
  if (!ship || !ship.engines?.length || !ship.rcs?.length || !ship.muzzles) {
    throw new Error('Complete metric ship contract required for propulsion');
  }
  const s = ship;
  const F = { lengthM: ship.lengthM, halfWidthM: ship.halfWidthM,
    engines: ship.engines, rcs: ship.rcs, retro: [], muzzles: ship.muzzles };
  const mirror = s.frame === 'render' || s.frame === 'grp';
  const toGrp = (p, out) => (mirror ? out.set(p.x * M_TO_KM, p.y * M_TO_KM, p.z * M_TO_KM)
    : hullToGrp(p.x, p.y, p.z, out));
  const dirGrp = (d, out) => (mirror ? out.set(d.x, d.y, d.z).normalize()
    : hullDirToGrp(d.x, d.y, d.z, out));

  const lengthM = s.lengthM || s.length || F.lengthM;
  const halfWidthM = s.halfWidthM || s.halfWidth || F.halfWidthM;
  const engSrc = (Array.isArray(s.engines) && s.engines.length) ? s.engines : F.engines;
  const engines = engSrc.map(e => ({
    pos: toGrp(e, new THREE.Vector3()),
    dir: dirGrp(vec3of(e.dir, { x: 0, y: 0, z: -1 }), new THREE.Vector3()),
    radiusM: e.radius || e.radiusM || Math.max(0.7, lengthM * 0.012),
  }));

  const portList = (src, fb, kind) => ((Array.isArray(src) && src.length) ? src : fb).map(p => {
    const pos = toGrp(p, new THREE.Vector3());
    const gas = dirGrp(vec3of(p.dir, { x: 0, y: 1, z: 0 }), new THREE.Vector3());
    // torque axis in grp space: p x (-gas), normalised. Zero-length (a port
    // that fires straight through the centre of mass) means no attitude
    // authority: it stays in the list for retro use and is skipped for RCS.
    const tq = new THREE.Vector3().crossVectors(pos, gas).multiplyScalar(-1);
    const arm = tq.length();
    if (arm > 1e-9) tq.multiplyScalar(1 / arm);
    return { name: p.name, pair: p.pair, pos, gas, tq, arm, kind, radiusM: p.radius || p.radiusM || Math.max(0.14, lengthM * 0.002) };
  });

  const m = s.muzzles || F.muzzles;
  const muzzles = {};
  for (const key of ['portGun', 'starboardGun', 'torpedo']) {
    muzzles[key] = toGrp(vec3of(m[key], F.muzzles[key]), new THREE.Vector3());
  }

  const rcs = portList(s.rcs, F.rcs, 'rcs');
  const resolved = new Set();
  for (const port of rcs) {
    if (!port.pair || resolved.has(port.name)) continue;
    const mate = rcs.find(p => p.name === port.pair);
    if (!mate || mate.pair !== port.name) throw new Error(`Invalid RCS pair for ${port.name}`);
    const torque = port.tq.clone().multiplyScalar(port.arm).addScaledVector(mate.tq, mate.arm);
    const arm = torque.length();
    if (arm <= 1e-9) throw new Error(`RCS pair ${port.name} has no net torque`);
    torque.multiplyScalar(1 / arm);
    port.tq.copy(torque); mate.tq.copy(torque);
    port.arm = mate.arm = arm;
    resolved.add(port.name); resolved.add(mate.name);
  }

  return {
    lengthM, halfWidthM, lengthKm: lengthM * M_TO_KM,
    engines,
    rcs,
    retro: portList(s.retro, F.retro, 'retro'),
    muzzles,
    source: ship ? 'contract' : 'fallback',
  };
}

// ---------------------------------------------------------------- RCS pool

// One instanced draw for every attitude and retro puff on the ship. The pool
// is fixed; a spawn on a full pool steals the oldest entry rather than
// allocating. Nothing lingers: in vacuum a puff dims and is gone, it never
// billows into a cloud.
const POOL = 44;
const PULSE_LIFE = 0.17;          // s, attitude puff
const RETRO_LIFE = 0.26;          // s, retro puff (longer, softer)

class PulsePool {
  constructor(parent) {
    // gas-puff shell: narrow at the port, opening a little, open at both ends
    const base = coneShell(0.30, 0.78, 12, 3);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.attributes.position = base.attributes.position;
    g.attributes.aNormal = base.attributes.aNormal;
    g.attributes.aT = base.attributes.aT;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e3);
    this._base = base;
    this.aOrigin = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 3), 3);
    this.aDir = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 3), 3);
    this.aScale = new THREE.InstancedBufferAttribute(new Float32Array(POOL), 1);
    this.aBright = new THREE.InstancedBufferAttribute(new Float32Array(POOL), 1);
    for (let i = 0; i < POOL; i++) this.aDir.array[i * 3 + 2] = 1;
    g.setAttribute('aOrigin', this.aOrigin);
    g.setAttribute('aDir', this.aDir);
    g.setAttribute('aScale', this.aScale);
    g.setAttribute('aBright', this.aBright);
    g.instanceCount = POOL;
    this.geometry = g;
    this.material = softMaterial({ color: 0xffffff, edge: 1.05, instanced: true });
    this.material.color.setRGB(1.5, 1.9, 2.9);            // cold hydrazine white-blue
    this.material.userData.base.setRGB(1.5, 1.9, 2.9);
    shape(this.material, { head: 1.0, tail: 0.0, curve: 1.35, gain: 1 });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;                      // pose lives in attributes
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    parent.add(this.mesh);

    this.slots = [];
    for (let i = 0; i < POOL; i++) {
      this.slots.push({
        alive: false, t: 0, life: PULSE_LIFE, born: 0,
        ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 1,
        s0: 0.001, s1: 0.003, peak: 1, speed: 0,
      });
    }
    this._next = 0;
    this._clock = 0;
    this.live = 0;
  }

  // pos/dir in grp space, radiusKm the port bore, peak the brightness 0..~1.4
  spawn(pos, dir, radiusKm, peak, retro) {
    let s = null;
    for (let i = 0; i < POOL; i++) {
      const k = (this._next + i) % POOL;
      if (!this.slots[k].alive) { s = this.slots[k]; this._next = (k + 1) % POOL; break; }
    }
    if (!s) {                                             // full: steal the oldest
      let oldest = this.slots[0];
      for (const c of this.slots) if (c.born < oldest.born) oldest = c;
      s = oldest;
    }
    s.alive = true; s.t = 0; s.born = this._clock;
    s.life = retro ? RETRO_LIFE : PULSE_LIFE;
    s.ox = pos.x; s.oy = pos.y; s.oz = pos.z;
    s.dx = dir.x; s.dy = dir.y; s.dz = dir.z;
    const len = radiusKm * (retro ? 16 : 11);             // puff length at birth
    s.s0 = len * 0.45;
    s.s1 = len * (retro ? 1.5 : 1.9);                     // slight dispersion, no cloud
    s.peak = peak;
    s.speed = radiusKm * (retro ? 42 : 62);               // km/s of the gas front
  }

  update(dt) {
    this._clock += dt;
    const o = this.aOrigin.array, d = this.aDir.array, sc = this.aScale.array, br = this.aBright.array;
    let live = 0;
    for (let i = 0; i < POOL; i++) {
      const s = this.slots[i];
      if (!s.alive) { sc[i] = 0; br[i] = 0; continue; }
      s.t += dt;
      if (s.t >= s.life) { s.alive = false; sc[i] = 0; br[i] = 0; continue; }
      const k = s.t / s.life;
      s.ox += s.dx * s.speed * dt; s.oy += s.dy * s.speed * dt; s.oz += s.dz * s.speed * dt;
      o[i * 3] = s.ox; o[i * 3 + 1] = s.oy; o[i * 3 + 2] = s.oz;
      d[i * 3] = s.dx; d[i * 3 + 1] = s.dy; d[i * 3 + 2] = s.dz;
      sc[i] = s.s0 + (s.s1 - s.s0) * k;
      const rise = k < 0.14 ? k / 0.14 : 1;
      const fall = (1 - k) * (1 - k);
      br[i] = s.peak * rise * fall;
      live++;
    }
    this.live = live;
    this.mesh.visible = live > 0;
    if (live > 0 || this._wasLive) {
      this.aOrigin.needsUpdate = true; this.aDir.needsUpdate = true;
      this.aScale.needsUpdate = true; this.aBright.needsUpdate = true;
    }
    this._wasLive = live > 0;
  }

  tint(color) { this.material.color.copy(this.material.userData.base).multiply(color); }

  dispose() {
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.geometry.dispose(); this._base.dispose(); this.material.dispose();
  }
}

// ---------------------------------------------------------------- engines

// One nozzle: a group whose +Z is the exhaust direction, so everything inside
// is nozzle-local and turns with the hull without a single world-space
// calculation. The bell dome is the incandescent throat, the core is the tight
// white spike just past it, the plume is the long expanding cone with the mach
// diamonds, the flare is a small sprite that gives the bloom pass something
// hot to find. Small on purpose: bloom strength is 0.06 in this project.
class Nozzle {
  constructor(parent, anchor, glowTex) {
    const rKm = anchor.radiusM * M_TO_KM;
    this.rKm = rKm;
    this.grp = new THREE.Group();
    this.grp.position.copy(anchor.pos);
    this.grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), anchor.dir);
    parent.add(this.grp);

    this.bell = new THREE.Mesh(domeCap(rKm * 0.98, rKm * 0.62, 20, 4),
      softMaterial({ color: 0xffffff, edge: 0.85 }));
    this.bell.material.color.setRGB(2.2, 2.5, 3.0);
    this.bell.material.userData.base.setRGB(2.2, 2.5, 3.0);
    shape(this.bell.material, { head: 0.5, tail: 1.0, curve: 0.8, gain: 0 });
    this.bell.position.z = -rKm * 0.18;
    this.bell.renderOrder = 3;
    this.grp.add(this.bell);

    // converging core: brightest thing on the ship, one nozzle radius wide
    this.core = new THREE.Mesh(coneShell(0.92, 0.42, 18, 3),
      softMaterial({ color: 0xffffff, edge: 1.0 }));
    this.core.material.color.setRGB(2.6, 2.8, 3.2);
    this.core.material.userData.base.setRGB(2.6, 2.8, 3.2);
    shape(this.core.material, { head: 1.0, tail: 0.08, curve: 1.1, gain: 0 });
    this.core.scale.set(rKm, rKm, rKm);
    this.core.renderOrder = 3;
    this.grp.add(this.core);

    // plume: expands, banded by shock diamonds that wash out downstream
    this.plume = new THREE.Mesh(coneShell(0.98, 2.35, 22, 5),
      softMaterial({ color: 0xffffff, edge: 1.25 }));
    this.plume.material.color.setRGB(0.85, 1.35, 2.6);
    this.plume.material.userData.base.setRGB(0.85, 1.35, 2.6);
    shape(this.plume.material, { head: 1.0, tail: 0.0, curve: 1.6, gain: 0, bands: 5, bandAmp: 0.55 });
    this.plume.scale.set(rKm, rKm, rKm);
    this.plume.renderOrder = 2;
    this.grp.add(this.plume);

    this.flare = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.flare.material.color.setRGB(1.5, 2.0, 3.4);
    this.flare.material.userData = { base: new THREE.Color(1.5, 2.0, 3.4) };
    this.flare.frustumCulled = false;
    this.flare.position.z = rKm * 0.3;
    this.grp.add(this.flare);

    this.parts = [this.bell, this.core, this.plume];
  }

  // glow 0..1 throttle envelope, drive 0..1 warp boost, mul editor brightness
  update(glow, drive, mul, phase, tint) {
    const r = this.rKm;
    const hot = clamp(glow + drive * 0.85, 0, 1.85);
    const standby = 0.09 + 0.05 * Math.sin(phase * 0.7);

    shape(this.bell.material, { gain: (standby + hot * 0.95) * mul });

    const coreLen = 1.2 + 3.4 * hot;
    this.core.scale.set(r, r, r * coreLen);
    shape(this.core.material, { gain: hot * 1.05 * mul });

    const plumeLen = 2.4 + (12.5 + 20 * drive) * hot;
    this.plume.scale.set(r * (1 + 0.14 * drive), r * (1 + 0.14 * drive), r * plumeLen);
    shape(this.plume.material, {
      gain: hot * 0.78 * mul,
      bands: 4 + 3 * (1 - clamp(hot, 0, 1)),
      bandAmp: 0.62 * (1 - drive * 0.6),
      phase,
    });
    this.plume.material.userData.u.uPhase.value = phase * 5.5;

    const fs = r * (1.7 + 1.3 * hot);
    this.flare.scale.set(fs, fs, 1);
    this.flare.material.opacity = clamp(hot * 0.5, 0, 1) * mul;

    // warp shifts the whole stack from ion blue toward a white overdrive
    const w = clamp(drive, 0, 1);
    for (const p of this.parts) {
      const b = p.material.userData.base, c = p.material.color;
      c.setRGB(
        b.r + (3.1 - b.r) * w * 0.75,
        b.g + (3.1 - b.g) * w * 0.6,
        b.b + (3.6 - b.b) * w * 0.35
      ).multiply(tint);
    }
    const fb = this.flare.material.userData.base;
    this.flare.material.color.copy(fb).multiply(tint);
  }

  dispose() {
    for (const p of this.parts) { p.geometry.dispose(); p.material.dispose(); }
    this.flare.material.dispose();
    if (this.grp.parent) this.grp.parent.remove(this.grp);
  }
}

// ---------------------------------------------------------------- ShipFX

const ALPHA_REF = 9.5;            // rad/s^2 that counts as a full-authority burn
const FIRE_DOT = 0.24;            // a port answers a demand it is this aligned with
const SPAWN_GAP = 0.042;          // s between puffs of one burning port
const RETRO_GAP = 0.055;

export class ShipFX {
  // parent: shipView.grp. anchors: the output of resolveAnchors.
  constructor({ parent, anchors, glowTex }) {
    this.parent = parent;
    this.anchors = anchors;
    this.grp = new THREE.Group();
    this.grp.name = 'ship-fx';
    parent.add(this.grp);

    this.nozzles = anchors.engines.map(e => new Nozzle(this.grp, e, glowTex));
    this.pool = new PulsePool(this.grp);
    this.ports = anchors.rcs.filter(p => p.arm > 1e-9);
    this.retro = anchors.retro;
    for (const p of [...this.ports, ...this.retro]) p._acc = SPAWN_GAP;

    this._tint = new THREE.Color(1, 1, 1);
    this._d = new THREE.Vector3();
    this.drive = 0;                // warp boost, set by ShipView from WarpFX
    this.rcsGain = 1;
  }

  // alpha: commanded angular acceleration in grp-local rad/s^2 (Vector3).
  // Sign convention is the torque axis, so a demand and its damping counterpart
  // pick opposite ports by themselves.
  update({ dt, glow, alpha, braking, brakeLevel = 0, mul = 1, tint = null, phase = 0 }) {
    const t = tint || this._tint;
    for (const n of this.nozzles) n.update(glow, this.drive, mul, phase, t);
    this.pool.tint(t);

    // attitude jets: fired by the demanded angular acceleration, never by the
    // rate. Coasting at the rate cap demands nothing and burns nothing; letting
    // go demands the opposite sign and burns the opposite ports.
    const mag = alpha ? alpha.length() : 0;
    if (mag > ALPHA_REF * 0.02 && this.rcsGain > 0) {
      const inv = 1 / mag;
      const ax = alpha.x * inv, ay = alpha.y * inv, az = alpha.z * inv;
      const level = clamp(mag / ALPHA_REF, 0, 1.35);
      for (const p of this.ports) {
        const align = p.tq.x * ax + p.tq.y * ay + p.tq.z * az;
        if (align <= FIRE_DOT) { p._acc = SPAWN_GAP; continue; }
        p._acc += dt;
        if (p._acc < SPAWN_GAP) continue;
        p._acc = 0;
        const peak = clamp(level * align * 1.5, 0, 1.4) * this.rcsGain;
        this.pool.spawn(p.pos, p.gas, p.radiusM * M_TO_KM, peak, false);
      }
    } else {
      for (const p of this.ports) p._acc = SPAWN_GAP;
    }

    // retro: the main bells stay dark while the sim burns against the velocity
    // with the hull's attitude unchanged, so the deceleration has to come out
    // of forward-facing ports or it is a lie.
    if (braking) {
      const lvl = clamp(0.35 + brakeLevel, 0.35, 1.2);
      for (const p of this.retro) {
        p._acc += dt;
        if (p._acc < RETRO_GAP) continue;
        p._acc = 0;
        this.pool.spawn(p.pos, p.gas, p.radiusM * M_TO_KM, lvl, true);
      }
    } else {
      for (const p of this.retro) p._acc = RETRO_GAP;
    }

    this.pool.update(dt);
  }

  setDrive(v) { this.drive = clamp(v, 0, 1); }

  dispose() {
    for (const n of this.nozzles) n.dispose();
    this.pool.dispose();
    if (this.grp.parent) this.grp.parent.remove(this.grp);
  }
}
