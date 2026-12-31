// Nadir bends the same directional nebula texture used by the rest of the
// game. The caustic follows the line of sight. The disc belongs to the gate.
import * as THREE from 'three';
import { ANDROMEDA } from './data.js?v=116';
import { logDepth, NOISE } from './shaders.js?v=116';
import { seeded } from './debris.js?v=116';

const LENS_VERTEX = /* glsl */ `
varying vec3 vRay,vAxis;
varying vec2 vOffset,vPole;
varying float vInclination;
void main(){
  vec3 origin=modelViewMatrix[3].xyz;
  float scale=length(modelViewMatrix[0].xyz);
  vec3 p=origin+vec3(position.xy*scale,0.);
  vec3 axis=normalize(mat3(modelViewMatrix)*vec3(.27,.97,.205));
  vPole=normalize(axis.xy+vec2(1.e-5));
  vInclination=abs(dot(axis,normalize(origin)));
  vOffset=position.xy;
  vRay=p*mat3(viewMatrix);
  vAxis=origin*mat3(viewMatrix);
  gl_Position=projectionMatrix*vec4(p,1.);
}`;

const LENS_FRAGMENT =
  NOISE +
  /* glsl */ `
uniform sampler2D skyMap,terminus;
uniform vec2 canvasSize;
uniform float time,charge;
varying vec3 vRay,vAxis;
varying vec2 vOffset,vPole;
varying float vInclination;

vec3 bentSky(vec3 d){
  vec2 p=vec2(atan(d.z,d.x)*.1591549431,asin(clamp(d.y,-1.,1.))*.3183098862)+.5;
  return texture2D(skyMap,p).rgb;
}
float plasma(vec2 q,float r){
  vec2 plane=q/max(length(q),.0002);
  float phase=1.84/max(r,.24)-time*.34/(r+.27);
  vec2 tangent=vec2(plane.x*cos(phase)-plane.y*sin(phase),dot(plane,vec2(sin(phase),cos(phase))));
  float curl=vnoise(vec3(tangent*4.,r*36.));
  float dust=vnoise(vec3(tangent*13.,r*93.+curl*1.52));
  return .18+curl*.68+dust*dust*.73;
}
void main(){
  float r=length(vOffset);
  if(r>1.)discard;
  float horizon=.277+.039*charge;
  vec3 ray=normalize(vRay),axis=normalize(vAxis);
  float along=dot(axis,ray);
  vec3 bend=normalize(ray-axis*along+vec3(.000001));
  float pull=.136*(1.-r*r)/max(.043,r-horizon*.901);
  float turn=acos(clamp(along,-1.,1.))-pull;
  vec3 direction=axis*cos(turn)+bend*sin(turn);
  vec3 sky=bentSky(direction);
  float edge=abs(r-horizon);
  float ring=exp(-edge*301.)*2.97+exp(-edge*68.)*.52;
  float aura=exp(-edge*13.)*.153;
  vec3 colour=sky*(.58+1.81*exp(-edge*7.));
  colour+=vec3(.183,.064,.39)*aura;
  colour*=smoothstep(horizon-.005,horizon+.004,r);
  vec2 uv=vec2(dot(vOffset,vec2(vPole.y,-vPole.x)),dot(vOffset,vPole));
  // The receding half crosses the top of the horizon, the near side cuts
  // in front. This is an artistic deflection profile in screen coordinates.
  float tilt=clamp(vInclination,.11,.86);
  float wrap=exp(-pow(abs(uv.x)/(horizon*1.36),2.6));
  float spread=horizon*(.86-.64*tilt)*wrap;
  vec2 top=vec2(uv.x,(uv.y-spread)/tilt);
  vec2 bottom=vec2(uv.x,(uv.y+spread*.69)/tilt);
  vec2 q=uv.y>0.?top:bottom;
  float d=length(q);
  float f=plasma(q,d);
  float inner=horizon*(.96+.14*max(sign(uv.y),0.));
  float width=max(.004,min(.06,fwidth(d)));
  float band=smoothstep(inner-width,inner+width,d)*(1.-smoothstep(.34,.716,d));
  band*=smoothstep(-.01,.06,uv.y>0.?top.y:-bottom.y);
  float ripple=sin(d*153.+f*5.)*.5+.5;
  float heat=band*pow(f,1.75)*(.38+.82*ripple)*(.94-.69*uv.x);
  float line=4.08*exp(-abs(d-inner-.023)*76.)*band;
  float spark=ring*.57+heat*.46+line*.36+exp(-abs(r-.3)*139.)*.16;
  spark*=.57+.74*smoothstep(-.41,.27,uv.x);
  spark*=.78+charge*.31;
  vec3 plasmaLight=mix(vec3(1.72,.217,.056),vec3(.22,1.16,1.52),charge);
  colour+=plasmaLight*spark+vec3(.87,.53,.22)*pow(max(0.,spark),1.7)*.15;
  colour+=vec3(.54,.153,.92)*(aura+.063*band);
  colour+=charge*charge*vec3(.08,.32,.37)*exp(-edge*14.);
  if(charge>.21&&r<horizon){
    // Unfold the actual destination inside the aperture. The last few
    // frames use its arrival projection at full resolution.
    float open=smoothstep(.21,.98,charge);
    vec2 address=(gl_FragCoord.xy/canvasSize-.5)*mix(4.,1.,pow(open,.39))+.5;
    vec3 target=texture2D(terminus,clamp(address,.001,.999)).rgb;
    float extent=max(abs(address.x-.5),abs(address.y-.5));
    float edgeFade=mix(1.-smoothstep(.42,.5,extent),1.,open);
    colour+=target*open*edgeFade*(1.-smoothstep(horizon-.05,horizon,r));
  }
  gl_FragColor=vec4(colour,1.-smoothstep(.57,.99,r));
}`;

const WAKE_VERTEX = /* glsl */ `
uniform float time,charge;
attribute vec3 seed;
varying vec3 vColour;
void main(){
  float t=fract(seed.x+(.011+seed.y*.008)*time);
  float r=mix(.201,.818,t*t);
  float theta=position.x-time*(.078+.024*seed.z)/(r+.091)+9.*r;
  float z=position.y*(r-.11)*.47;
  float a=.27;
  vec3 v=vec3(cos(theta)*r,sin(theta)*r*.32+z,sin(theta)*r*.95);
  v.xy=mat2(cos(a),-sin(a),sin(a),cos(a))*v.xy;
  v.z-=charge*pow(t,4.)*1.24;
  vec4 p=modelViewMatrix*vec4(v,1.);
  gl_Position=projectionMatrix*p;
  float hot=pow(seed.z,10.);
  float gain=.14+hot*1.6;
  vColour=mix(vec3(1.,.27,.12),vec3(.33,.39,1.),t)*gain*smoothstep(0.,.25,t)*(1.-smoothstep(.76,1.,t));
  vColour+=charge*vec3(.24,.97,.77)*gain;
  gl_PointSize=clamp((.95+hot*3.27)*projectionMatrix[1][1]*length(modelViewMatrix[0].xyz)/max(.00001,-p.z),1.,7.);
}`;
const WAKE_FRAGMENT = /* glsl */ `
varying vec3 vColour;
void main(){
  float d=length(gl_PointCoord-.5);
  gl_FragColor=vec4(vColour,1.-smoothstep(.12,.5,d));
}`;

export class GateField {
  constructor(gate, sky) {
    this.sky = sky;
    this.uniforms = {
      skyMap: sky.material.uniforms.space,
      time: { value: 0 },
      charge: { value: 0 },
      canvasSize: { value: new THREE.Vector2() },
      terminus: { value: null },
    };
    const material = (v, f, blending) =>
      new THREE.ShaderMaterial({
        ...logDepth(v, f),
        uniforms: this.uniforms,
        depthWrite: false,
        transparent: true,
        blending,
      });
    const lens = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      material(LENS_VERTEX, LENS_FRAGMENT, THREE.NormalBlending)
    );
    lens.scale.setScalar(gate.radiusKm * 0.789);
    // Compose over transparent planet rims and sun glare but under drive FX.
    lens.renderOrder = 1;
    lens.frustumCulled = false;
    const count = 8600,
      rand = seeded(4003);
    const geometry = new THREE.BufferGeometry();
    const coords = new Float32Array(count * 3),
      seeds = new Float32Array(count * 3);
    for (let j = 0; j < count; j++) {
      coords[j * 3] = rand() * Math.PI * 2;
      coords[j * 3 + 1] = rand() + rand() - 1;
      seeds.set([rand(), rand(), rand()], 3 * j);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(coords, 3));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));
    const wake = new THREE.Points(geometry, material(WAKE_VERTEX, WAKE_FRAGMENT, THREE.AdditiveBlending));
    wake.frustumCulled = false;
    wake.renderOrder = -3;
    wake.scale.setScalar(gate.radiusKm);
    gate.grp.add(lens, wake);
  }

  // Camera and galaxy stay fixed relative to each other during the transit.
  // Draw the destination once per crossing and release its HDR buffer on exit.
  reveal(stage, system, elevation) {
    const renderer = stage.renderer;
    const size = renderer.getDrawingBufferSize(this.uniforms.canvasSize.value);
    if (this.buffer?.width === size.x && this.buffer.height === size.y) return;
    this.close();
    const scene = new THREE.Scene(),
      camera = stage.camera.clone();
    camera.clearViewOffset();
    const direction = system.andromedaPos.clone().normalize();
    camera.position.setScalar(0);
    camera.up.set(0, 1, 0);
    camera.lookAt(direction);
    camera.rotateX(0.194 - elevation);
    const galaxy = system.andromedaGrp.clone();
    galaxy.position.copy(direction).multiplyScalar(1.45 * ANDROMEDA.radius);
    galaxy.children.forEach((child, i) => {
      child.visible = true;
      child.onBeforeRender = system.andromedaGrp.children[i].onBeforeRender;
    });
    scene.add(this.sky.clone(), this.sky.stars.clone(), galaxy);
    const previous = renderer.getRenderTarget();
    this.buffer = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
    try {
      renderer.setRenderTarget(this.buffer);
      renderer.render(scene, camera);
      this.uniforms.terminus.value = this.buffer.texture;
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  close() {
    this.buffer?.dispose();
    this.buffer = null;
    this.uniforms.terminus.value = null;
  }

  update(time, charge) {
    this.uniforms.time.value = time;
    this.uniforms.charge.value = charge;
  }
}
