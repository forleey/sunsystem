// M31. Stars occupy a flared disk and a rounder nucleus. Their local
// coordinates are in disk radii to keep the shader inside float range.
import * as THREE from 'three';
import { GALAXY_V, GALAXY_F, logDepth } from './shaders.js?v=116';
import { ANDROMEDA } from './data.js?v=116';

function clusters() {
  let seed = 940;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const spread = () => rnd() + rnd() + rnd() - 1.5;
  const n = 44000;
  const position = new Float32Array(3 * n),
    light = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) {
    const halo = rnd() < 0.17;
    const r = halo ? 0.863 * rnd() ** 2 : 0.064 + 0.832 * rnd() ** 1.16;
    const depth = (halo ? 0.094 : 0.016) * (1.1 - 0.89 * r);
    const a = halo
      ? rnd() * 2 * Math.PI
      : 4.85 * Math.log(r + 0.134) - 0.35 + (i % 2) * Math.PI + spread() * 0.59;
    position.set([r * Math.cos(a), r * Math.sin(a), spread() * depth], 3 * i);
    const bright = rnd() ** 14;
    const power = (0.33 + 3.44 * bright) * (1 - r * 0.83);
    const t = rnd();
    const colour =
      halo || r < 0.24 || t < 0.11
        ? [1, 0.617, 0.289]
        : t < 0.19
          ? [1.12, 0.176, 0.242]
          : t < 0.76
            ? [0.25, 0.68, 1.34]
            : [0.75, 0.87, 1.2];
    light.set([colour[0] * power, colour[1] * power, colour[2] * power, 0.0026 + 0.0045 * bright], 4 * i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('star', new THREE.BufferAttribute(light, 4));
  const shader = new THREE.ShaderMaterial({
    uniforms: { pixels: { value: 690 }, radius: { value: ANDROMEDA.radius } },
    ...logDepth(
      /* glsl */ `
      attribute vec4 star;
      uniform float pixels, radius;
      varying vec3 vFlux;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        float px=pixels*projectionMatrix[1][1]*(radius/max(gl_Position.w,1.e12));
        float diameter=star.w*px;
        vFlux=star.xyz*smoothstep(.38,1.92,diameter);
        gl_PointSize=clamp(diameter,1.,11.);
      }`,
      /* glsl */ `
      varying vec3 vFlux;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        if(d>1.)discard;
        gl_FragColor=vec4(vFlux,exp(-d*9.)*.64+.09*(1.-d));
      }`
    ),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const stars = new THREE.Points(geo, shader);
  const size = new THREE.Vector2();
  stars.onBeforeRender = (renderer) => {
    shader.uniforms.pixels.value = renderer.getDrawingBufferSize(size).y * 0.5;
  };
  return stars;
}

export function makeGalaxy() {
  const group = new THREE.Group();
  const disk = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      ...logDepth(GALAXY_V, GALAXY_F),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
  );
  disk.renderOrder = -6;
  const stars = clusters();
  stars.renderOrder = -5;
  group.add(disk, stars);
  group.rotation.set(-0.95, 0.45, 0.3);
  group.scale.setScalar(ANDROMEDA.radius);
  group.renderOrder = -5;
  return { group, stars };
}
