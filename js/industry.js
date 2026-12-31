// Work lights, transit and furnace exhaust in station-local coordinates.
// All vehicles in a lane share a draw. Particles have independent birth
// times, but their trajectories are evaluated in one vertex pass.
import * as THREE from 'three';
import { mineTail } from './debris.js?v=116';

const TAU = Math.PI * 2;
const sizes = new THREE.Vector2();
const vertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float clock, pixels;
  attribute vec3 flow, dye;
  attribute vec4 properties;
  varying vec3 light;
  varying float soft;
  void main(){
    vec3 p = position;
    float size = properties.z;
    light = dye;
    soft = properties.w;
    #ifdef TRANSIT
      float a = p.y + properties.x * clock;
      float r = p.x;
      #ifdef DUAL
        p = vec3(r*cos(a), p.z, r*sin(a)-10.);
      #else
        p = vec3(r*cos(a), r*sin(a), p.z);
      #endif
      light *= .86+.14*sin(properties.y+clock*1.7);
    #else
      float age = fract(properties.x*clock + properties.y);
      p += flow*age;
      p.xz += vec2(sin(properties.y*53.+age*7.),cos(properties.y*91.+age*8.))*age*1.3;
      light *= (1.-age)*(1.-age)*smoothstep(.0,.041,age);
      if(soft>.5)size *= .28+1.72*age;
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    float scale=length(modelViewMatrix[0].xyz)*pixels*projectionMatrix[1][1]/max(.00001,gl_Position.w);
    float width=size*scale;
    light *= smoothstep(.14,1.47,width);
    gl_PointSize=clamp(width,1.4,135.);
    #include <logdepthbuf_vertex>
  }`;
const fragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec3 light;
  varying float soft;
  void main(){
    vec2 uv = gl_PointCoord*2.-1.;
    float d=dot(uv,uv);
    if(d>1.)discard;
    float core=exp(-3.55*d);
    float halo=exp(-1.65*d);
    float alpha=mix(core*.88+halo*.12,core*core,soft)*(1.-smoothstep(.39,1.,d));
    gl_FragColor=vec4(light*alpha,alpha);
    #include <logdepthbuf_fragment>
  }`;

function lights(data, defines) {
  const g = new THREE.BufferGeometry();
  const attrs = [
    ['position', 3],
    ['flow', 3],
    ['dye', 3],
    ['properties', 4],
  ];
  for (const [index, [name, width]] of attrs.entries()) {
    const values = data.flatMap((item) => item[index]);
    g.setAttribute(name, new THREE.Float32BufferAttribute(values, width));
  }
  const m = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    defines,
    uniforms: { clock: { value: 0 }, pixels: { value: 610 } },
    transparent: true,
    premultipliedAlpha: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => {
    m.uniforms.pixels.value = renderer.getDrawingBufferSize(sizes).y * 0.5;
  };
  return points;
}

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function furnace(body) {
  const data = [],
    rng = random(38952);
  const v = body.userData.vents;
  for (let i = 0; i < v.length; i += 7) {
    const [x, y, z, nx, ny, nz, r] = v.slice(i, i + 7);
    for (let j = 0; j < 118; j++) {
      const mist = j < 36,
        a = TAU * rng(),
        width = r * Math.sqrt(rng());
      const h = mist ? r * (6 + 9 * rng()) : r * (2 + 9 * rng());
      const spread = mist ? h * 0.18 : h * 0.26;
      const heat = mist ? 0.087 : 0.9 + 2.9 * rng();
      data.push([
        [x + width * Math.cos(a), y, z + width * Math.sin(a)],
        [h * nx + spread * Math.cos(a) + h * 0.142, ny * h, h * nz + spread * Math.sin(a)],
        [heat, heat * (0.28 + rng() * 0.32), heat * (mist ? 0.32 : 0.054)],
        [0.23 + rng() * 0.47, rng(), mist ? r * 5.38 : r * (0.31 + 0.61 * rng()), mist ? 1 : 0],
      ]);
    }
  }
  return lights(data, {});
}

// A pressure car between twin sponsons, with separate lit roof and doors.
// The different face colours and small windows still read at a few pixels.
function tramGeometry() {
  const pos = [],
    color = [];
  function strip(x, y, z, w, h, d, col) {
    const box = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const p = box.attributes.position,
      n = box.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const tone = 0.69 + n.getY(i) * 0.28 + n.getX(i) * 0.12;
      pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      color.push(col[0] * tone, col[1] * tone, col[2] * tone);
    }
    box.dispose();
  }
  strip(0, 0, 0, 0.71, 0.47, 2.7, [0.2, 0.31, 0.37]);
  strip(0, 0.203, -0.12, 0.64, 0.23, 2.22, [0.67, 0.77, 0.73]);
  strip(0, 0.057, -1.36, 0.61, 0.14, 0.07, [1.6, 2.3, 2.75]);
  for (const s of [-1, 1]) {
    strip(s * 0.421, -0.11, 0.39, 0.19, 0.23, 2.39, [0.21, 0.18, 0.15]);
    strip(s * 0.421, -0.11, 1.59, 0.153, 0.16, 0.08, [3.8, 0.81, 0.16]);
    for (let j = 0; j < 5; j++) strip(s * 0.36, 0.072, -0.83 + j * 0.38, 0.038, 0.105, 0.23, [1.4, 1.36, 0.87]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

function transit(model, dual) {
  const data = [],
    routes = [],
    rng = random(471);
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? -1 : 1,
      row = Math.floor(i * 0.5);
    const r = dual ? 67.2 + row * 6.44 : 82.4 + row * 6.35;
    const h = side * (dual ? 26.8 + row * 4.46 : 7.9 + row * 3.6);
    const speed = (0.068 + 0.038 * row) * (row === 1 ? -side : side);
    for (let j = 0; j < 20; j++) {
      const a = ((rng() * 0.83 + j) * TAU) / 20;
      const warm = rng() > 0.61;
      const col = warm ? [3.3, 1.42, 0.44] : [0.68, 2, 2.6];
      const freq = rng() * 24;
      for (let k = 0; k < 5; k++) {
        const f = 1 / (1 + k * 2.36);
        data.push([
          [r, a - k * Math.sign(speed) * 0.005, h],
          [0, 0, 0],
          col.map((c) => c * f),
          [speed, freq, k ? 0.72 : 1.24, 0],
        ]);
      }
    }
    if (row === 1) {
      for (let j = 0; j < 8; j++)
        routes.push({ r: r + 2.2, h: h + side * 1.4, phase: (j * TAU) / 8 + side * 0.14, speed: speed * 0.81 });
    }
  }
  const points = lights(data, dual ? { TRANSIT: '', DUAL: '' } : { TRANSIT: '' });
  const ferries = new THREE.InstancedMesh(
    tramGeometry(),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
    routes.length
  );
  ferries.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ferries.frustumCulled = false;
  model.add(points, ferries);
  const pose = new THREE.Object3D();
  return (t, visible = true) => {
    points.visible = ferries.visible = visible;
    if (!visible) return;
    points.material.uniforms.clock.value = t;
    for (const [i, { r, h, phase, speed }] of routes.entries()) {
      const a = phase + t * speed;
      if (dual) {
        pose.position.set(r * Math.cos(a), h, r * Math.sin(a) - 10);
        pose.rotation.set(0, (speed > 0 ? Math.PI : 0) - a, 0);
      } else {
        pose.position.set(r * Math.cos(a), r * Math.sin(a), h);
        pose.rotation.set(Math.PI / 2, speed > 0 ? 0 : Math.PI, a, 'ZXY');
      }
      pose.updateMatrix();
      ferries.setMatrixAt(i, pose.matrix);
    }
    ferries.instanceMatrix.needsUpdate = true;
  };
}

export function stationActivity(craft) {
  const model = craft.model;
  if (craft.asset === 'chronos' || craft.asset === 'eclipse') return transit(model, craft.asset === 'chronos');
  const body = model.getObjectByName('body');
  if (!body?.userData.vents) return null;
  const plumes = furnace(body);
  body.add(plumes);
  const belt = craft.asset === 'reliquary' ? mineTail(model, craft.unitKm) : null;
  if (belt) craft.obstacles = belt.obstacles;
  const winches = [];
  model.traverse((cargo) => {
    if (!cargo.userData.winch) return;
    const rope = model.getObjectByName(cargo.userData.winch);
    winches.push({ rope, cargo, ...rope.userData });
  });
  return (t, visible = true) => {
    belt?.(t, visible);
    plumes.visible = visible;
    if (!visible) return;
    plumes.material.uniforms.clock.value = t;
    for (const [i, { rope, cargo, pulley, drop }] of winches.entries()) {
      const lift = 0.72 * THREE.MathUtils.smoothstep(Math.sin(t * (0.48 + i * 0.07) + i * 2.9), -0.86, 0.8);
      rope.position.y = pulley * lift;
      rope.scale.y = 1 - lift;
      cargo.position.y = drop * lift;
    }
  };
}
