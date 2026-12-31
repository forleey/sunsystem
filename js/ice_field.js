// A moving observation point just above Saturn's B ring. Geometry and
// velocities stay local (km) even when the solar system is billions of km
// away from the floating origin. The patch is built on first approach.
import * as THREE from 'three';
import { logDepth } from './shaders.js?v=116';
import { G0 } from './data.js?v=116';
import { iceBatch, DETAIL_AT } from './ice_surface.js?v=116';
import { rubble, seeded } from './debris.js?v=116';

const Z = new THREE.Vector3(0, 0, 1),
  TAU = Math.PI * 2;
const wrap = (x, width) => x - width * Math.floor(x / width + 0.5);

// Resolve the far side of the plane into a band of silt. Each point has
// its own shear and phase. Wrapped points are invisible at the patch edges.
function grains(rng, eye) {
  const n = 74500;
  const xyz = new Float32Array(n * 3),
    grit = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const extent = i < 35800 ? 1.32 : 4.6;
    xyz.set([rng() - 0.5, (rng() + rng() + rng() - 1.5) * 0.012, rng() - 0.5], i * 3);
    grit.set([extent, rng() ** 5, rng()], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  geo.setAttribute('grit', new THREE.BufferAttribute(grit, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uEye: { value: eye }, uTime: { value: 0 }, uVisibility: { value: 0 } },
    transparent: true,
    depthWrite: false,
    ...logDepth(
      /* glsl */ `
      uniform vec3 uEye;
      uniform float uTime,uVisibility;
      attribute vec3 grit;
      varying vec4 vDust;
      void main(){
        vec2 delta=position.xz+vec2(.027+.004*grit.z, .0003*(grit.z-.5))*uTime/grit.x;
        vec2 tile=fract(delta-uEye.xz/grit.x+.5)-.5;
        vec3 pt=vec3(uEye.x+tile.x*grit.x,position.y,uEye.z+tile.y*grit.x);
        vec4 p=modelViewMatrix*vec4(pt,1.);
        gl_Position=projectionMatrix*p;
        float k=grit.y;
        float distanceToEye=length(p.xyz);
        gl_PointSize=clamp((.105+.85*k)*grit.x*projectionMatrix[1].y/max(.11,distanceToEye),1.,9.);
        float glint=pow(max(0.,sin(28.*grit.z+uTime*(.65+grit.z))),39.)*step(.84,k);
        float dim=(1.-smoothstep(.35,.5,length(tile)))*smoothstep(.04,.14,distanceToEye);
        vec3 cold=mix(vec3(.012,.024,.043),vec3(.24,.32,.41),grit.z*grit.z);
        vDust=vec4(cold+vec3(2.65,2.18,1.4)*glint,(.29+.62*k)*dim*uVisibility);
      }`,
      /* glsl */ `
      varying vec4 vDust;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float d=dot(q,q);
        gl_FragColor=vec4(vDust.rgb,vDust.a*(1.-smoothstep(.01,.96,d)));
      }`
    ),
  });
  const dust = new THREE.Points(geo, material);
  dust.frustumCulled = false;
  dust.renderOrder = 1;
  return dust;
}

export class IceField {
  constructor(scene, sim) {
    this.name = 'Saturn ice field';
    this.kind = 'site';
    this.parent = sim.body('Saturn');
    this.pos = this.parent.pos.clone();
    this.radiusKm = 0.32;
    this.height = 0.034;
    this.orbit = 113500;
    // A powered survey pass, moving 29 m/s slower than the ring particles.
    this.omega = (Math.sqrt((G0 * this.parent.m) / this.orbit) - 0.029) / this.orbit;
    this.normal = new THREE.Vector3(0, 1, 0).applyAxisAngle(Z, (-this.parent.def.tilt * Math.PI) / 180);
    this.out = new THREE.Vector3();
    this.across = new THREE.Vector3();
    this.state = new THREE.Matrix4();
    this.attitude = new THREE.Quaternion();
    this.heading = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.079, 0.368, -0.04, 'YXZ'));
    this.group = new THREE.Group();
    this.group.name = 'Ring ice';
    this.group.visible = false;
    this.swarms = [];
    this.clock = 0;
    this.mix = 0;
    this.eye = new THREE.Vector3();
    this.fade = { value: 0 };
    this.inverse = new THREE.Quaternion();
    scene.add(this.group);
    this.align(sim);
  }

  align(sim) {
    const sun = sim.bodies[0].pos,
      p = this.parent.pos;
    this.epoch = sim.time;
    this.start = new THREE.Vector3(sun.x - p.x, sun.z - p.z, p.y - sun.y)
      .projectOnPlane(this.normal)
      .normalize()
      .applyAxisAngle(this.normal, 1.614);
    this.tick(sim.time);
  }

  tick(t) {
    const phi = ((t - this.epoch) * this.omega) % TAU;
    this.out.copy(this.start).applyAxisAngle(this.normal, phi);
    this.across.crossVectors(this.normal, this.out);
    this.attitude.setFromRotationMatrix(this.state.makeBasis(this.across, this.normal, this.out));
    const d = this.out,
      r = this.orbit;
    const p = this.parent.pos;
    this.pos.set(p.x + d.x * r, p.y - d.z * r, p.z + d.y * r);
  }

  velAt(t, out) {
    const v = this.parent.vel,
      a = this.across,
      s = this.orbit * this.omega;
    out.set(v.x + a.x * s, v.y - a.z * s, v.z + a.y * s);
  }

  frame(controls, camera, zoom = 1) {
    controls.minDistance = 0.035;
    controls.maxDistance = 1.2;
    controls.target.set(0, 0.024, 0).applyQuaternion(this.attitude);
    camera.up.copy(this.normal);
    camera.position
      .set(0.002, 0.009, 0.122)
      .multiplyScalar(zoom)
      .applyQuaternion(this.heading)
      .applyQuaternion(this.attitude)
      .add(controls.target);
  }

  build() {
    const rng = seeded(1224);
    this.dust = grains(seeded(3721), this.eye);
    this.group.add(this.dust);
    const pose = new THREE.Object3D();
    // Count, subdivision, patch width (km), maximum grain size (m).
    for (const [count, detail, width, metres] of [
      [108, 4, 0.446, 8.1],
      [640, 2, 0.321, 2.15],
      [1620, 0, 0.258, 0.61],
      [950, 1, 2.65, 7.9],
    ]) {
      const mesh = rubble(count, Math.floor(metres * 81), detail, true);
      const data = new Float32Array(count * 4);
      for (let j = 0; j < count; j++) {
        const r = metres * (0.18 + 0.82 * rng() ** 3) * 0.001;
        const x = (rng() - 0.5) * width,
          z = (rng() - 0.5) * width;
        const y = (rng() + rng() + rng() - 1.5) * 0.007;
        pose.position.set(x, y, z);
        pose.rotation.set(rng() * TAU, rng() * TAU, rng() * TAU);
        pose.scale.set(r * (0.67 + rng() * 0.92), r * (0.35 + rng() * 0.6), r);
        pose.updateMatrix();
        mesh.setMatrixAt(j, pose.matrix);
        data.set([x, z, 0.029 + z * 0.00023 + (rng() - 0.5) * 0.003, (rng() - 0.5) * 0.0004], 4 * j);
        const k = 0.42 + 0.7 * rng();
        mesh.setColorAt(j, new THREE.Color(k, 0.89 * k, 0.96 * k));
      }
      const near = iceBatch(mesh, detail, Math.floor(metres * 81), this.eye, width, this.fade);
      // Keep an immutable source array. Each frame we partition the poses
      // between the two draw calls without allocating new matrices.
      const poses = mesh.instanceMatrix.array.slice(),
        colors = mesh.instanceColor.array.slice();
      this.group.add(mesh, near);
      this.swarms.push({ mesh, near, poses, colors, data, width });
    }
  }

  place(focus, camera, dt, realScale) {
    const p = this.pos;
    this.group.position.set(p.x - focus.x, p.z - focus.z, focus.y - p.y);
    this.eye.copy(camera.position).sub(this.group.position);
    this.mix = realScale ? 1 - THREE.MathUtils.smoothstep(this.eye.lengthSq(), 12.25, 49) : 0;
    this.group.visible = this.mix > 0;
    if (!this.group.visible) return;
    if (!this.swarms.length) this.build();
    this.clock += dt;
    this.group.quaternion.copy(this.attitude);
    this.eye.applyQuaternion(this.inverse.copy(this.attitude).invert());
    this.fade.value = this.mix;
    this.dust.material.uniforms.uTime.value = this.clock;
    this.dust.material.uniforms.uVisibility.value = this.mix;
    const { x, y, z } = this.eye;
    for (const { mesh, near, poses, colors, data, width } of this.swarms) {
      mesh.count = near.count = 0;
      for (let i = 0, j = 0, k = 0; i < data.length; i += 4, j += 16, k += 3) {
        const dx = wrap(data[i] + this.clock * data[i + 2] - x, width);
        const dz = wrap(data[i + 1] + this.clock * data[i + 3] - z, width);
        const dy = poses[j + 13] - y;
        const r2 = poses[j + 8] ** 2 + poses[j + 9] ** 2 + poses[j + 10] ** 2;
        const batch = r2 > (dx * dx + dy * dy + dz * dz) * DETAIL_AT ** 2 ? near : mesh;
        const instance = batch.count++;
        const a = batch.instanceMatrix.array,
          c = batch.instanceColor.array;
        const base = 16 * instance;
        for (let m = 0; m < 12; m++) a[base + m] = poses[j + m];
        a[base + 12] = x + dx;
        a[base + 13] = poses[j + 13];
        a[base + 14] = z + dz;
        a[base + 15] = 1;
        c[instance * 3] = colors[k];
        c[instance * 3 + 1] = colors[k + 1];
        c[instance * 3 + 2] = colors[k + 2];
      }
      for (const batch of [mesh, near]) {
        batch.visible = batch.count > 0;
        if (!batch.visible) continue;
        batch.instanceMatrix.needsUpdate = true;
        batch.instanceColor.needsUpdate = true;
      }
    }
  }
}
