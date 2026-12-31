// Subdivide each original triangle in its own barycentric coordinates. When a
// piece grows large on screen the detailed vertices start on the exact coarse
// face, then lift into ridges. Displacement only uses the shared position so
// neighbouring triangles meet even where the facet normals differ.
import * as THREE from 'three';
import { NOISE } from './shaders.js?v=116';

export const DETAIL_AT = 0.018;

function cleave(source, subdivisions, seed) {
  const { position, normal, color } = source.attributes;
  const count = position.count * subdivisions ** 2;
  const base = new Float32Array(3 * count);
  const shape = new Float32Array(3 * count);
  const normals = new Float32Array(3 * count);
  const colors = new Float32Array(3 * count);
  const p = new THREE.Vector3();
  const a = new THREE.Vector3(),
    ab = new THREE.Vector3(),
    ac = new THREE.Vector3();
  const phase = seed * 0.61;
  let index = 0;
  for (let face = 0; face < position.count; face += 3) {
    a.fromBufferAttribute(position, face);
    ab.fromBufferAttribute(position, face + 1).sub(a);
    ac.fromBufferAttribute(position, face + 2).sub(a);
    const emit = (i, j) => {
      const u = i / subdivisions,
        v = j / subdivisions;
      p.copy(a).addScaledVector(ab, u).addScaledVector(ac, v);
      p.toArray(base, index);
      const { x, y, z } = p;
      const bed = Math.sin(4.37 * x + 6.21 * y + 1.53 * z + phase);
      const grain = Math.cos(31.46 * x - 7.23 * y + 12.83 * z) * Math.sin(20.3 * y - 14.88 * x - 6.53 * z);
      const vein = Math.cos(8.63 * z + 4.52 * x + 1.3 * bed + phase);
      const chip = Math.exp(-5.3 * Math.abs(vein + grain * 0.19));
      const lift = 1.021 + 0.059 * bed + 0.037 * grain - 0.124 * chip + 0.04 * Math.abs(vein);
      p.multiplyScalar(lift).toArray(shape, index);
      for (let c = 0; c < 3; c++) {
        const offset = face * 3 + c;
        normals[index + c] = normal.array[offset];
        colors[index + c] =
          color.array[offset] * (1 - u - v) + color.array[offset + 3] * u + color.array[offset + 6] * v;
      }
      index += 3;
    };
    for (let i = 0; i < subdivisions; i++) {
      for (let j = 0; j < subdivisions - i; j++) {
        emit(i, j);
        emit(i + 1, j);
        emit(i, j + 1);
        if (j < subdivisions - i - 1) {
          emit(i + 1, j);
          emit(i + 1, j + 1);
          emit(i, j + 1);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [key, data] of Object.entries({
    position: shape,
    coarsePosition: base,
    coarseNormal: normals,
    color: colors,
  })) {
    g.setAttribute(key, new THREE.BufferAttribute(data, 3));
  }
  g.computeVertexNormals();
  return g;
}

// Fine cracks and diffuse white frost stay attached to each moving face.
// The crevices trap blue light, while polished faces pick up a sharper sky.
const frost = /* glsl */ `
  vec3 crystal = vIceSurface*5.2;
  float stratum = dot(crystal,vec3(.69,1.52,-.39));
  float grains = vnoise(crystal*5.2);
  float ribs = vnoise(crystal*1.87)+.26*grains;
  float ridge = abs(sin(stratum + ribs*2.75 + grainDepth*.46));
  float crack = 1.-smoothstep(.016,.052+min(.08,fwidth(stratum)),ridge);
  float frostLine = exp(-5.*ridge) - .93*crack;
  float snow = smoothstep(.41,.91,ribs*.81+.27*grains);
  float crystalRelief = vIceDetail * (.13 * ribs + .068 * grains + .055*frostLine - .09*crack);
  vec3 powder = mix(vec3(.21,.62,.8),vec3(.95,1.12,1.14),snow);
  diffuseColor.rgb *= mix(vec3(1.),powder*(.67+.53*grains+.6*frostLine-.62*crack),vIceDetail);
`;
function surface(shader) {
  shader.vertexShader =
    'attribute vec3 coarsePosition, coarseNormal; varying vec3 vIceSurface; varying float vIceDetail,grainDepth;\n' +
    shader.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
      #include <beginnormal_vertex>
      float distanceIce=max(.00001,distance(instanceMatrix[3].xyz,uIceEye));
      vIceDetail=smoothstep(${DETAIL_AT},.053,length(instanceMatrix[2].xyz)/distanceIce);
      objectNormal=normalize(mix(coarseNormal,objectNormal,vIceDetail));
      grainDepth=instanceColor.r*47.;
      vIceSurface=position+vec3(instanceColor.r*6.73);`
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
      #include <begin_vertex>
      transformed=mix(coarsePosition,transformed,vIceDetail);`
      );
  shader.fragmentShader =
    NOISE +
    '\nvarying vec3 vIceSurface; varying float vIceDetail,grainDepth;\n' +
    shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + frost)
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.117+.43*snow+.21*crack,vIceDetail);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        vec3 iceDx = dFdx(vViewPosition), iceDy = dFdy(vViewPosition);
        vec3 iceX = cross(iceDy,normal), iceY = cross(normal,iceDx);
        vec3 relief = dFdx(crystalRelief)*iceX+dFdy(crystalRelief)*iceY;
        float plane = dot(iceDx,iceX);
        normal = normalize(normal + sign(plane)*relief*(length(iceDx)+length(iceDy))/max(abs(plane),1.e-15)*.62);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        float edgeIce=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5);
        vec3 blueIce = vec3(.026,.119,.206)*(.14+.79*edgeIce+.37*frostLine);
        totalEmissiveRadiance += vIceDetail*(blueIce+vec3(.083,.137,.153)*(snow*.44+frostLine*.83)*(.47+.91*edgeIce));`
      );
}

export function iceBatch(mesh, detail, seed, eye, width, fade) {
  const near = new THREE.InstancedMesh(
    cleave(mesh.geometry, Math.ceil(15 / (1 + detail)), seed),
    mesh.material.clone(),
    mesh.count
  );
  near.frustumCulled = false;
  near.instanceColor = mesh.instanceColor.clone();
  near.count = 0;
  for (const batch of [mesh, near]) {
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.instanceColor.setUsage(THREE.DynamicDrawUsage);
    batch.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uIceEye: { value: eye },
        uTile: { value: width },
        uFade: fade,
      });
      shader.vertexShader =
        'uniform vec3 uIceEye;uniform float uTile,uFade;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
          vec2 edge=abs(instanceMatrix[3].xz-uIceEye.xz)/uTile;
          transformed*=uFade*(1.-smoothstep(.42,.5,max(edge.x,edge.y)));`
        );
      if (batch === near) surface(shader);
    };
    batch.material.customProgramCacheKey = () => (batch === near ? 'ring-ice-relief' : 'ring-ice');
  }
  return near;
}
