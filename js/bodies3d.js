import { IceField } from './ice_field.js?v=116';
// The surface, ring and atmosphere share a pole, equatorial radius and Sun.
// Positions are relative to the current focus. Planet radii are in kilometres.
import * as THREE from 'three';
import { toRender } from './scene.js?v=116';
import { makeGalaxy } from './galaxy.js?v=116';
import { ANDROMEDA } from './data.js?v=116';
import {
  SUN_V,
  SUN_F,
  CORONA_V,
  CORONA_F,
  GLARE_F,
  PLANET_V,
  PLANET_F,
  ATMO_F,
  RING_V,
  RING_F,
  logDepth,
} from './shaders.js?v=116';

const texLoader = new THREE.TextureLoader();
const assetVersion = new URL(import.meta.url).search;
const ATMO = {
  Earth: [0x46bbeb, 0.047],
  Venus: [0xffba61, 0.059],
  Mars: [0xf08053, 0.032],
  Jupiter: [0xfdb680, 0.023],
  Saturn: [0xffcf91, 0.024],
  Uranus: [0x70f8e5, 0.029],
  Neptune: [0x678dff, 0.034],
  Pluto: [0x7aaaff, 0.023],
};
const SHAPE = { Jupiter: 0.935, Saturn: 0.902, Uranus: 0.977, Neptune: 0.983 };

function texture(file, repeat = true, ready, fail) {
  const t = texLoader.load('./textures/' + file + assetVersion, ready, undefined, fail);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function surfaceMaps(entry) {
  const name = entry.body.name;
  const u = entry.mat.uniforms;
  if (name !== 'Pluto') {
    const suffix = name === 'Earth' ? 'earth_daymap' : name === 'Venus' ? 'venus_atmosphere' : name.toLowerCase();
    u.uDayMap.value = texture('2k_' + suffix + '.jpg');
  }
  if (name === 'Earth') {
    u.uNightMap.value = texture('2k_earth_nightmap.jpg');
    u.uCloudMap.value = texture('2k_earth_clouds.jpg');
  }
  if (name === 'Saturn') u.uRingMap.value = texture('8k_saturn_ring_alpha.png', false);
  entry.mapped = true;
}

// Do not replace a working map until the high-resolution image has decoded.
// Stagger the two large uploads and only request them in close orbit.
function highOrbitDetail(entry) {
  entry.detailed = true;
  const u = entry.mat.uniforms;
  const load = (slot, suffix, next) => {
    const request = texture(
      '8k_earth_' + suffix + '.jpg',
      true,
      (large) => {
        const small = slot.value;
        slot.value = large;
        small.dispose();
        if (next) next();
      },
      () => request.dispose()
    );
  };
  load(u.uDayMap, 'daymap', () => load(u.uCloudMap, 'clouds'));
}

export class SystemView {
  constructor(scene, sim, renderer) {
    this.scene = scene;
    this.sim = sim;
    this.renderer = renderer;
    this.ice = new IceField(scene, sim);
    this.entries = [];
    this.tmp = new THREE.Vector3();
    this.tmp2 = new THREE.Vector3();
    this.globe = new THREE.SphereGeometry(1, 208, 124);
    this.disc = new THREE.SphereGeometry(1, 52, 32);
    const sun = sim.bodies[0];
    const sunGrp = new THREE.Group();
    this.sunMat = new THREE.ShaderMaterial({
      ...logDepth(SUN_V, SUN_F),
      uniforms: { uTime: { value: 0 }, uRadiance: { value: 1 }, uDayMap: { value: null } },
    });
    const sunMesh = new THREE.Mesh(this.globe, this.sunMat);
    sunMesh.scale.setScalar(sun.r);
    sunGrp.add(sunMesh);
    this.coronaMat = new THREE.ShaderMaterial({
      ...logDepth(CORONA_V, CORONA_F),
      uniforms: { uTime: { value: 0 }, uRadiance: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const corona = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), this.coronaMat);
    corona.scale.setScalar(sun.r);
    sunGrp.add(corona);
    const glare = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        ...logDepth(CORONA_V, GLARE_F),
        defines: { GLARE: 1 },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    glare.scale.setScalar(sun.r);
    glare.frustumCulled = false;
    sunGrp.add(glare);
    this.light = new THREE.PointLight(0xffe6c7, 1.17, 0, 0);
    sunGrp.add(this.light);
    scene.add(sunGrp, new THREE.AmbientLight(0x607a85, 0.094));
    this.entries.push({ body: sun, grp: sunGrp, mesh: sunMesh, mat: this.sunMat, isSun: true, spin: 2.13e6 });
    for (const b of sim.bodies.slice(1)) this.addPlanet(b);
    this.makeTrails();
    this.makeAndromeda();
  }

  addPlanet(b) {
    const d = b.def,
      grp = new THREE.Group(),
      tilt = new THREE.Group();
    tilt.rotation.z = (-(d.tilt || 0) * Math.PI) / 180;
    tilt.scale.setScalar(b.r);
    grp.add(tilt);
    const def = b.name === 'Pluto' ? 'dwarf' : d.type;
    const uniforms = {
      uC1: { value: new THREE.Color(d.c1) },
      uC2: { value: new THREE.Color(d.c2) },
      uC3: { value: new THREE.Color(d.c3) },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uTime: { value: 0 },
      uSeed: { value: (Math.abs(d.a) % 712) / 712 + 0.1 },
      uDayMap: { value: null },
      uNightMap: { value: null },
      uCloudMap: { value: null },
    };
    const flatten = SHAPE[b.name] || 1,
      defines = { ['TYPE_' + def.toUpperCase()]: 1 };
    if (b.name === 'Neptune') defines.STORM_EYE = 1;
    if (b.name === 'Uranus') defines.DUST_RINGS = 1;
    if (d.rings) {
      const [ri, ro] = d.rings.map((r) => r / b.r);
      defines.HAS_RINGS = 1;
      const shared = {
        uSunDir: uniforms.uSunDir,
        uRingMap: { value: null },
        uResolved: { value: 0 },
        uRingRadii: { value: new THREE.Vector2(ri, ro) },
        uFlatten: { value: flatten },
        uPole: { value: new THREE.Vector3(0, 1, 0).applyQuaternion(tilt.quaternion) },
      };
      Object.assign(uniforms, shared);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(ri, ro, 256),
        new THREE.ShaderMaterial({
          ...logDepth(RING_V, RING_F),
          uniforms: shared,
          transparent: true,
          defines: defines.DUST_RINGS ? { DUST_RINGS: 1 } : {},

          depthWrite: false,
          side: THREE.DoubleSide,
          forceSinglePass: true,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      tilt.add(ring);
    }
    const mat = new THREE.ShaderMaterial({ ...logDepth(PLANET_V, PLANET_F), uniforms, defines });
    const mesh = new THREE.Mesh(this.globe, mat);
    mesh.scale.y = flatten;
    tilt.add(mesh);
    const atmosphere = ATMO[b.name];
    let veil;
    if (atmosphere) {
      const [color, height] = atmosphere;
      veil = new THREE.Mesh(
        this.globe,
        new THREE.ShaderMaterial({
          ...logDepth(PLANET_V, ATMO_F),
          uniforms: {
            uColor: { value: new THREE.Color(color) },
            uSunDir: uniforms.uSunDir,
            uHeight: { value: height },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      veil.scale.copy(mesh.scale).multiplyScalar(1 + height);
      tilt.add(veil);
    }
    this.scene.add(grp);
    this.entries.push({ body: b, grp, mesh, mat, veil, spin: d.day || 86400 });
  }

  makeTrails() {
    this.trails = [];
    for (const b of this.sim.bodies.slice(1)) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(541 * 3), 3));
      const mat = new THREE.LineBasicMaterial({
        color: b.name === 'Moon' ? 0x557788 : 0x3a6f96,
        transparent: true,
        opacity: 0.55,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      this.scene.add(line);
      this.trails.push({ body: b, line, geo });
    }
  }

  makeAndromeda() {
    const A = ANDROMEDA;
    const dir = new THREE.Vector3(
      Math.cos(A.eclLat) * Math.cos(A.eclLon),
      Math.sin(A.eclLat),
      -Math.cos(A.eclLat) * Math.sin(A.eclLon)
    );
    this.andromedaPos = dir.clone().multiplyScalar(A.dist); // render-frame ecliptic-mapped, heliocentric
    const { group, stars } = makeGalaxy();
    this.andromedaGrp = group;
    this.starClusters = stars;
    this.scene.add(group);
  }

  // focusPos: physics V3 of the focused object; everything renders relative to it.
  update(focusPos, camera, sizeMult, trailsOn, dtWall) {
    const sim = this.sim,
      t = sim.time;
    this.sunMat.uniforms.uTime.value = t % 1e5;
    this.coronaMat.uniforms.uTime.value = t % 1e5;
    const sun = sim.bodies[0];

    this.ice.place(focusPos, camera, dtWall, sizeMult === 1);
    for (const e of this.entries) {
      const b = e.body;
      this.tmp2.set(b.pos.x - focusPos.x, b.pos.y - focusPos.y, b.pos.z - focusPos.z);
      toRender(this.tmp2, e.grp.position);
      // Enlarging distant planets must never swallow a nearby ship or port.
      // An inspected globe has its own matching orbit distance and zoom limits.
      const radii = e.grp.position.distanceTo(camera.position) / b.r;
      const requested = e.isSun ? Math.min(sizeMult, 60) : sizeMult;
      const s = e.grp.position.lengthSq() === 0 ? requested : Math.min(requested, Math.max(1, radii / 8));
      const distance = radii / s;
      e.grp.visible = e.isSun || distance < 3000;
      if (!e.grp.visible) continue;
      if (b === this.ice.parent) e.mat.uniforms.uResolved.value = this.ice.mix;
      if (!e.mapped) surfaceMaps(e);
      if (
        !e.detailed &&
        b.name === 'Earth' &&
        distance < 2.65 &&
        this.renderer?.capabilities.maxTextureSize >= 8192
      ) {
        highOrbitDetail(e);
      }
      e.mesh.geometry = distance < 16 ? this.globe : this.disc;
      if (e.veil) e.veil.geometry = e.mesh.geometry;
      e.grp.scale.setScalar(s);
      e.mesh.rotation.y = ((t % Math.abs(e.spin)) / e.spin) * Math.PI * 2;
      if (!e.isSun) {
        this.tmp2.set(sun.pos.x - b.pos.x, sun.pos.y - b.pos.y, sun.pos.z - b.pos.z);
        toRender(this.tmp2, e.mat.uniforms.uSunDir.value).normalize();
        e.mat.uniforms.uTime.value = t % 1e6;
      }
    }

    const earth = sim.body('Earth');
    for (const tr of this.trails) {
      tr.line.visible = trailsOn;
      if (!trailsOn) continue;
      const b = tr.body,
        parent = b.name === 'Moon' ? earth : sun;
      const arr = tr.geo.attributes.position.array;
      const pts = b.trail;
      let n = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        this.tmp2.set(
          p.x + parent.pos.x - focusPos.x,
          p.y + parent.pos.y - focusPos.y,
          p.z + parent.pos.z - focusPos.z
        );
        toRender(this.tmp2, this.tmp);
        arr[n++] = this.tmp.x;
        arr[n++] = this.tmp.y;
        arr[n++] = this.tmp.z;
      }
      this.tmp2.set(b.pos.x - focusPos.x, b.pos.y - focusPos.y, b.pos.z - focusPos.z);
      toRender(this.tmp2, this.tmp);
      arr[n++] = this.tmp.x;
      arr[n++] = this.tmp.y;
      arr[n++] = this.tmp.z;
      tr.geo.setDrawRange(0, pts.length + 1);
      tr.geo.attributes.position.needsUpdate = true;
    }

    // Andromeda is fixed in space (heliocentric); shift by focus only.
    this.tmp2.set(sun.pos.x - focusPos.x, sun.pos.y - focusPos.y, sun.pos.z - focusPos.z);
    toRender(this.tmp2, this.tmp);
    this.andromedaGrp.position.copy(this.tmp).add(this.andromedaPos);
    this.starClusters.visible = this.andromedaGrp.position.distanceTo(camera.position) < 13 * ANDROMEDA.radius;
  }
}
