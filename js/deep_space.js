// The nebula is a direction field. Bake the expensive octaves once per GL
// context, then sample that radiance behind the live 3D star catalogue.
import * as THREE from 'three';

const nebula = /* glsl */ `
  varying vec2 vUv;
  uniform highp sampler3D source;
  uniform vec3 pole, centre;
  float noise3(vec3 p) { return texture(source,p*(1./64.)).x; }
  float fractal(vec3 p) {
    mat3 twist = mat3(.00,.80,.60, -.80,.36,-.48, -.60,-.48,.64);
    float f=0.,a=.52;
    for(int i=0;i<7;i++){
      f+=a*noise3(p);
      p=twist*p*2.07+vec3(11.3,7.61,2.7);
      a*=.49;
    }
    return f;
  }
  void main(){
    float phi=(vUv.x-.5)*6.28318530718;
    float lat=(vUv.y-.5)*3.14159265359;
    vec3 d=vec3(cos(phi)*cos(lat),sin(lat),sin(phi)*cos(lat));
    vec3 p=d*3.81+vec3(2.91,1.85,7.2);
    vec3 q=vec3(fractal(p+.89),fractal(p+11.26),fractal(p-4.2))-.5;
    vec3 gas=p*1.32+q*1.35;
    float folds=fractal(gas*2.27+vec3(3.,2.,0.));
    float tide=fractal(gas*1.54+vec3(17.2,1.4,8.));
    float grain=fractal(gas*12.1+q*3.);
    float latG=dot(d,pole)+q.x*.49+.12*(tide-.5);
    float core=pow(max(dot(centre,d),0.),3.);
    float band=exp(-latG*latG*11.);
    float rift=exp(-abs(latG+.062-.18*(folds-.5))*19.);
    float dust=smoothstep(.35,.67,tide+.19*(grain-.5));
    float veil=pow(max(.0,folds-.21),2.7)*4.4;
    float cloud=band*veil*(.17+1.1*dust)*(.62+core*1.95);
    float threads=pow(1.-clamp(abs(tide-.529)*5.4,0.,1.),4.)*(.18+.82*grain);
    float dark=1.-.96*rift;
    vec3 teal=mix(vec3(.022,.094,.145),vec3(.087,.405,.389),smoothstep(-.05,.19,latG));
    vec3 gasColor=mix(teal,vec3(.5,.248,.104),smoothstep(.09,.46,core+.53*q.z));
    vec3 ink=vec3(.0021,.0042,.0083)+vec3(.009,.014,.028)*smoothstep(.23,.91,folds);
    vec3 radiance=gasColor*(cloud+threads*band*.12)*dark;
    radiance+=vec3(.028,.042,.079)*veil*max(0.,1.-band)*grain;
    radiance+=vec3(.29,.41,.63)*pow(grain,5.)*band*.46;
    gl_FragColor=vec4(ink+radiance,1.);
  }`;

function randomSequence(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function bakeClouds(renderer, pole, centre) {
  const random = randomSequence(70518);
  const data = new Uint8Array(64 ** 3);
  for (let i = 0; i < data.length; i++) data[i] = random() * 256;
  const source = new THREE.Data3DTexture(data, 64, 64, 64);
  source.format = THREE.RedFormat;
  source.minFilter = source.magFilter = THREE.LinearFilter;
  source.wrapR = source.wrapT = source.wrapS = THREE.RepeatWrapping;
  source.needsUpdate = true;
  const target = new THREE.WebGLRenderTarget(3072, 1536, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    wrapS: THREE.RepeatWrapping,
  });
  const scene = new THREE.Scene();
  const shader = new THREE.ShaderMaterial({
    uniforms: { source: { value: source }, pole: { value: pole }, centre: { value: centre } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: nebula,
    depthWrite: false,
    depthTest: false,
  });
  const plane = new THREE.PlaneGeometry(2, 2);
  scene.add(new THREE.Mesh(plane, shader));
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(prev);
  source.dispose();
  plane.dispose();
  shader.dispose();
  return target;
}

export function makeSky(scene, renderer) {
  const pole = new THREE.Vector3(-0.72, 0.44, 0.54).normalize();
  const centre = new THREE.Vector3(-0.44, 0.17, -0.9).normalize();
  let field = bakeClouds(renderer, pole, centre);
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { space: { value: field.texture } },
      depthWrite: false,
      depthTest: false,
      vertexShader: /* glsl */ `
      varying vec3 dir;
      void main(){
        dir=vec3((position.x+projectionMatrix[2][0])/projectionMatrix[0][0],(position.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
      fragmentShader: /* glsl */ `
      varying vec3 dir;
      uniform sampler2D space;
      void main(){
        vec3 d=normalize(dir);
        vec2 p=vec2(atan(d.z,d.x)*.1591549431,asin(clamp(d.y,-1.,1.))*.3183098862)+.5;
        gl_FragColor=texture2D(space,p);
      }`,
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    field.dispose();
    field = bakeClouds(renderer, pole, centre);
    sky.material.uniforms.space.value = field.texture;
  });

  const random = randomSequence(331987),
    stars = 44500;
  const positions = new Float32Array(3 * stars),
    photometry = new Float32Array(3 * stars);
  const pos = new THREE.Vector3();
  for (let i = 0; i < stars; i++) {
    const a = 2 * Math.PI * random(),
      y = random() * 2 - 1,
      r = Math.sqrt(1 - y * y);
    pos.set(r * Math.sin(a), y, r * Math.cos(a));
    const cluster = i > 25300;
    if (cluster) pos.addScaledVector(pole, -pos.dot(pole) * 0.935).normalize();
    pos.toArray(positions, i * 3);
    const m = random() ** 11,
      size = (1.05 + m * 2.6) * (cluster ? 0.59 : 1);
    // Temperature, intensity and core diameter in pixels at 1080p.
    photometry.set([random(), (0.075 + random() * 0.17 + m * m * 1.84) * (cluster ? 0.38 : 1), size], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('star', new THREE.BufferAttribute(photometry, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 1 } },
    // Render with opaque geometry after the sky, always at the far plane.
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 star;uniform float scale;varying vec3 tint;varying float spike;
      void main(){
        vec3 d=mat3(viewMatrix)*position;
        gl_Position=projectionMatrix*vec4(d*10.,1.);
        gl_Position.z=gl_Position.w;
        float s=star.z*scale;
        spike=smoothstep(1.5,1.94,star.y);
        gl_PointSize=max(3.,s*(3.5+spike*4.));
        tint=mix(vec3(1.,.61,.36),vec3(.42,.73,1.),star.x)*star.y*min(1.,s);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 tint;varying float spike;
      void main(){
        vec2 p=(gl_PointCoord-.5)*(3.5+spike*4.);
        float r=dot(p,p);
        float intensity=exp(-r*4.2)+exp(-r*1.35)*.15;
        intensity+=spike*.13*exp(-abs(p.x*p.y)*15.-r*.35);
        gl_FragColor=vec4(tint*intensity,1.);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -99;
  const size = new THREE.Vector2();
  points.onBeforeRender = () => {
    material.uniforms.scale.value = renderer.getDrawingBufferSize(size).y / 1080;
  };
  scene.add(points);
  sky.stars = points;
  return sky;
}
