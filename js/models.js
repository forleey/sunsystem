// The shipyard uses +Y up, nose -Z, in metres. Each cached template owns its
// immutable vertex buffers. Moving parts and material overrides belong to an
// instance, including the ones the live editor changes.
import * as THREE from 'three';
import { patinaMap, relief, worn, wetNormal } from './patina.js?v=116';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const SOFT_TERMINATOR = 'SOFT_TERMINATOR';
const assetVersion = new URL(import.meta.url).search;
export const assetUrl = (id) => new URL('../assets/void/' + id + '.glb' + assetVersion, import.meta.url).href;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

function fetchModel(url) {
  if (!cache.has(url)) {
    cache.set(
      url,
      loader
        .loadAsync(url)
        .then((asset) => asset.scene)
        .catch((error) => {
          cache.delete(url);
          throw error;
        })
    );
  }
  return cache.get(url);
}

// A cold strip of sky and a narrow sunward horizon for brushed-metal reflections.
// Only the exterior samples this radiance map. The cabin keeps its own lighting.
export function initEnvironment(renderer, scene) {
  const width = 256,
    height = 128;
  const data = new Uint16Array(width * height * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = ((x + 0.5) * Math.PI * 2) / width,
        v = ((y + 0.5) * Math.PI) / height;
      const dx = Math.sin(v) * Math.cos(u),
        dy = -Math.cos(v),
        dz = Math.sin(v) * Math.sin(u);
      const ice = Math.exp(-((dy + dx * 0.45 - 0.33) ** 2) * 90) * (0.18 + 4.1 * (0.5 + 0.5 * dz));
      const fire = Math.exp(-((dy - dx * 0.35 + 0.46) ** 2) * 123) * (1.06 - dz) * 1.11;
      const spec = Math.max(0, 0.28 * dx + 0.87 * dy - 0.4 * dz) ** 64 * 6.2;
      const k = (y * width + x) * 4;
      data[k] = half(0.033 + ice * 0.26 + fire * 1.7 + spec * 0.76);
      data[k + 1] = half(0.052 + ice * 0.89 + fire * 0.74 + spec);
      data[k + 2] = half(0.077 + ice + fire * 0.51 + spec * 1.04);
      data[k + 3] = half(1);
    }
  const env = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  env.mapping = THREE.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(env).texture;
  scene.environmentIntensity = 0.36;
  env.dispose();
  pmrem.dispose();
}

// Mesh quantization gives all the parts in one model a common, bounded
// position domain. The etching follows the armour even on moving rotor blades.
// Derivatives suppress bands smaller than one pixel before they can shimmer.
const engraved = /* glsl */ `
  vec3 anodizedP = vShellPos * 38.;
  vec3 anodizedN = abs(vShellNormal);
  vec2 plate = anodizedN.z > max(anodizedN.x,anodizedN.y) ? anodizedP.xy :
               (anodizedN.y > anodizedN.x ? anodizedP.xz : anodizedP.zy);
  plate.x += floor(plate.y * .53) * .5;
  plate.y *= .53;
  vec2 footprint = fwidth(plate);
  float visiblePlate = 1. - smoothstep(.16,.63,max(footprint.x,footprint.y));
  vec2 uvPlate = abs(fract(plate)-.5);
  float hairline = smoothstep(.471,.50,max(uvPlate.x,uvPlate.y));
  float stain = fract(sin(dot(floor(plate),vec2(69.29,37.83))) * 1328.4) - .5;
  float veins = sin(plate.y * 62.83 + 1.7 * sin(plate.x * 7.2));
  float fine = 1. - smoothstep(.02,.12,max(footprint.x,footprint.y));
  diffuseColor.rgb *= 1. + visiblePlate*(.22*stain - .32*hairline) + .074*veins*fine;
`;

// In the two cities the glazing has rows of occupied and dark rooms. Define
// floors relative to the local centrifugal direction, including on the halo.
const cityLights = /* glsl */ `
  #if defined(TWIN_CITY) || defined(HALO_CITY)
    vec3 facadeNormal=normalize(vShellNormal);
    #ifdef TWIN_CITY
      vec3 towerAxis=vec3(0.,1.,0.);
      float radial=length(vShellPos.xz);
      float level=vShellPos.y;
      float district=step(.455,radial)*step(radial,.657)*step(.19,abs(level));
    #else
      vec3 towerAxis=normalize(vec3(vShellPos.xy,.00001));
      float level=length(vShellPos.xy);
      float district=step(.693,level)*step(abs(vShellPos.z),.089);
    #endif
    vec3 column=cross(facadeNormal,towerAxis);
    float facade=district*smoothstep(.72,.97,length(column));
    column/=max(length(column),.001);
    vec2 bays=vec2(dot(vShellPos,column)*243.,level*173.);
    vec2 blur=fwidth(bays);
    float sharpness=1.-smoothstep(.29,1.22,max(blur.x,blur.y));
    vec2 room=floor(bays);
    vec2 local=abs(fract(bays)-.5);
    vec2 pane=1.-smoothstep(vec2(.34,.19)-min(blur*.39,.17),vec2(.41,.26)+min(blur*.39,.17),local);
    float glass=pane.x*pane.y;
    float rowSeed=dot(floor(room*vec2(.15,1.)),vec2(14.1751,61.35));
    float occupied=fract(sin(dot(room,vec2(37.15,17.91)))*4382.71);
    float block=fract(sin(rowSeed)*934.24);
    float density=facade*sharpness;
    float glow=glass*smoothstep(.63,.83,occupied)*smoothstep(.08,.64,block);
    vec3 interior=mix(vec3(.24,.82,1.31),vec3(1.56,.79,.31),step(.48,block));
    vec3 windows=interior*(glow*density+.013*facade*(1.-sharpness));
    diffuseColor.rgb*=1.-density*(.60*glass+.26*step(.441,local.y));
  #endif
`;

const industrial = new Set(['vesper', 'sentinel', 'caravan', 'spindle', 'reliquary', 'tender', 'berth']);
const dryFinishes = new Set([
  'glass',
  'linen',
  'hide',
  'black',
  'polymer',
  'canvas',
  'pad',
  'rubber',
  'pool',
  'sprout',
]);

export function finishAlloy(m, cabin = false, asset = '') {
  if (!m.isMeshStandardMaterial || m.userData.finish) return;
  m.userData.finish = true;
  m.userData._washed = true;
  const salvage = industrial.has(asset);
  if (m.emissive.getHex()) {
    if (cabin) {
      // The diffuser itself must not mirror its own point light. Keep a
      // narrow bloom on the strips without washing out the casing.
      m.roughness = 0.82;
      m.color.multiplyScalar(0.12);
      m.emissiveIntensity *= m.name === 'heart' ? 0.312 : 0.51;
    } else m.emissiveIntensity *= salvage ? 0.54 : 0.8;
    if (m.name === 'jade') m.emissive.setRGB(0.009, 0.96, 0.54);
    if (m.name === 'ember') m.emissive.setRGB(1, 0.23, 0.046);
    if (m.name === 'venom') m.emissive.setRGB(1, 0.012, 0.021);
    m.userData.ratedGlow = m.emissiveIntensity;
    return;
  }
  if (asset === 'vesper') {
    m.defines.VESPER = '';
    if (m.name === 'glass') {
      // Glancing angles reflect most of the sky. Head-on, the actual
      // pilot chair, instruments and chart table are visible through it.
      m.transparent = true;
      m.depthWrite = false;
      m.opacity = 0.27;
      m.emissive.setRGB(0.004, 0.045, 0.044);
      m.roughness = 0.17;
    }
  }
  const rock = m.name === 'ore' || m.name === 'slag';
  const grime = rock || ((salvage || cabin) && !dryFinishes.has(m.name));
  if (['glass', 'keel', 'shell', 'bone'].includes(m.name)) {
    if (asset === 'chronos') m.defines.TWIN_CITY = '';
    if (asset === 'eclipse') m.defines.HALO_CITY = '';
  }
  if (m.defines.TWIN_CITY !== undefined || m.defines.HALO_CITY !== undefined)
    m.userData.windowGain = { value: 1 };
  if (rock) m.defines.METEORITE = '';
  if (cabin) m.defines.CABIN = '';
  if (grime) m.defines.WEATHERED = '';
  const stockRoughness = m.roughness;
  m.customProgramCacheKey = () => 'patina-4';
  m.onBeforeCompile = (shader) => {
    const vars = 'varying vec3 vShellPos, vShellNormal;\n';
    shader.vertexShader =
      vars +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vShellPos = position; vShellNormal = normal;'
      );
    if (grime) shader.uniforms.uPatina = { value: (m.patina = patinaMap()) };
    shader.uniforms.uStockRoughness = { value: stockRoughness };
    if (m.userData.windowGain) shader.uniforms.uWindowGain = m.userData.windowGain;
    const reliefCode = 'uniform float uStockRoughness, uWindowGain;\n' + (grime ? relief : '');
    shader.fragmentShader =
      vars +
      reliefCode +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n' + engraved + cityLights + (grime ? worn : '')
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `#include <roughnessmap_fragment>
        #if defined(TWIN_CITY) || defined(HALO_CITY)
          roughnessFactor = mix(roughnessFactor, .114, density*glass);
        #elif defined(WEATHERED) && !defined(METEORITE)
          roughnessFactor = clamp(roughnessFactor - uStockRoughness + .61 - .485*wetness + .31*oxide + .14*(crust.b-.5),.102,.91);
        #else
          roughnessFactor = clamp(roughnessFactor + .085 * stain * visiblePlate + .04 * veins * fine,.145,.95);
        #endif
      `
        )
        .replace(
          '#include <metalnessmap_fragment>',
          /* glsl */ `#include <metalnessmap_fragment>
        #if defined(WEATHERED) && !defined(METEORITE)
          metalnessFactor = mix(metalnessFactor,.17,oxide);
        #endif
      `
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' + (grime ? wetNormal : '')
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `#include <emissivemap_fragment>
        #if defined(TWIN_CITY) || defined(HALO_CITY)
          totalEmissiveRadiance += windows * uWindowGain;
        #endif
        float grazing = pow(1.0 - clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.), 2.8);
        vec3 rimLight = mix(vec3(.14,.48,.59), vec3(.57,1.,.87), clamp(normal.y+.17,0.,1.));
        #ifdef CABIN
          // Broad reflections of the strips in the ceiling and cable trays.
          // Ray directions stay in ship space when the camera turns.
          vec3 bounceDir = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float strip = smoothstep(.61,.97,bounceDir.y) * (.4+.6*abs(bounceDir.z));
          float key = pow(max(0.,1.-abs(bounceDir.x-.72)*1.08),9.) * (.71+.29*bounceDir.y);
          float port = pow(max(0.,1.-abs(bounceDir.x+.76)*1.06),9.);
          vec3 spill = strip*vec3(.42,.56,.55)+key*vec3(.29,.48,.39)+port*vec3(.46,.27,.135);
          totalEmissiveRadiance += diffuseColor.rgb * (vec3(.212,.272,.258)+rimLight*grazing*.74);
          totalEmissiveRadiance += (diffuseColor.rgb+.036)*spill*(1.17-roughnessFactor)*(.25+metalnessFactor);
        #elif defined(VESPER)
          diffuseColor.a += (1. - diffuseColor.a) * grazing;
          vec3 wetEdge = (diffuseColor.rgb+.016)*rimLight*grazing*2.1;
          totalEmissiveRadiance += diffuseColor.rgb*vec3(.17,.215,.24) + wetEdge;
        #elif defined(WEATHERED)
          totalEmissiveRadiance += diffuseColor.rgb*vec3(.055,.086,.102) + (diffuseColor.rgb+.011)*rimLight*grazing*1.78;
        #else
          totalEmissiveRadiance += diffuseColor.rgb * (vec3(.067,.114,.16) + rimLight*grazing*1.91);
        #endif
      `
        );
  };
}

// Older external callers may still invoke this helper on an authored model.
// Its colour is already baked into the vertices, including the running lights.
export function whitewashObject(root) {
  root.traverse((n) => {
    if (n.isMesh && n.material?.color && !n.material.userData._washed) n.material.color.set(0xffffff);
  });
}

export async function loadAuthoredModel(url, { scale = 0.001, yaw = Math.PI, finish = false } = {}) {
  const template = await fetchModel(url);
  const root = template.clone(true);
  const materials = new Map();
  const clone = (material) => {
    if (!materials.has(material)) {
      const copy = material.clone();
      copy.defines = { ...copy.defines, [SOFT_TERMINATOR]: '' };
      copy.userData = { ...copy.userData, _washed: true };
      if (finish) finishAlloy(copy, false, url.split('/').pop().split('.')[0]);
      materials.set(material, copy);
    }
    return materials.get(material);
  };
  root.traverse((node) => {
    if (node.isMesh)
      node.material = Array.isArray(node.material) ? node.material.map(clone) : clone(node.material);
  });
  root.scale.multiplyScalar(scale);
  root.rotation.y = yaw;
  return root;
}

export function releaseModel(root) {
  const materials = new Set();
  root.traverse((n) => {
    if (n.isMesh) for (const m of Array.isArray(n.material) ? n.material : [n.material]) materials.add(m);
  });
  for (const material of materials) material.dispose();
  root.removeFromParent();
}

const drives = [
  ['rotor', 'z', 1.6],
  ['inner', 'z', -2.4],
  ['orbit', 'y', 1.2],
  ['mantle', 'y', -0.85],
];

export class Craft extends THREE.Group {
  constructor(id, unitKm) {
    super();
    this.asset = id;
    this.unitKm = unitKm;
    this.rotors = [];
    this.visible = false;
    this.retryAfter = 0;
  }

  load() {
    if (this.ready || this.disposed || performance.now() < this.retryAfter) return this.ready;
    this.ready = loadAuthoredModel(assetUrl(this.asset), {
      yaw: 0,
      scale: this.unitKm,
      finish: true,
    })
      .then((model) => {
        if (this.disposed) {
          releaseModel(model);
          return false;
        }
        this.model = model;
        this.add(model);
        for (const [name, axis, rate] of drives) {
          const group = model.getObjectByName(name);
          if (group) this.rotors.push({ group, axis, rate });
        }
        return true;
      })
      .catch((error) => {
        console.warn('Could not load ' + this.asset, error);
        this.retryAfter = performance.now() + 5000;
        this.ready = null;
        return false;
      });
    return this.ready;
  }

  present(visible, t) {
    if (visible && !this.model) this.load();
    this.visible = !!(visible && this.model);
    if (this.visible) {
      for (const { group, axis, rate } of this.rotors) group.rotation[axis] = t * rate;
    }
  }

  dispose() {
    this.disposed = true;
    if (this.model) releaseModel(this.model);
    this.rotors.length = 0;
    this.removeFromParent();
  }
}
