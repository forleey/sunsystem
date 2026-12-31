// A faint volume of air, lit by the same shadow map as the cabin surfaces.
// The cabin's real depth stops each ray at furniture/walls. Space is untouched.
import * as THREE from 'three';
import { CABIN } from './cabin_layout.js?v=116';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export class Sunbeams extends ShaderPass {
  constructor({stage,camera,lighting}) {
    super({
      uniforms:{
        tDiffuse:{value:null},tDepth:{value:null},tShadow:{value:null},
        inverseProjection:{value:new THREE.Matrix4()},cameraWorld:{value:new THREE.Matrix4()},
        shadowMatrix:{value:new THREE.Matrix4()},eye:{value:new THREE.Vector3()},
        sunDirection:{value:new THREE.Vector3()},sunColor:{value:new THREE.Color()},
        cameraFar:{value:40},strength:{value:0},resolution:{value:new THREE.Vector2()},
      },
      vertexShader:`varying vec2 vUv;
        void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader:/* glsl */`
        #include <packing>
        uniform sampler2D tDiffuse,tDepth,tShadow;
        uniform mat4 inverseProjection,cameraWorld,shadowMatrix;
        uniform vec3 eye,sunDirection,sunColor;
        uniform float cameraFar,strength;
        uniform vec2 resolution;
        varying vec2 vUv;

        bool insideCabin(vec3 p){
          // Only the windowed forward section receives direct light.
          if(p.y<${CABIN.floor}||p.z> -3.9)return false;
          if(p.z< -7.8){
            float width=3.9-max(0.,-p.z-10.5)*(2.04/2.15);
            return p.z> -12.65 && abs(p.x)<width && p.y<2.11;
          }
          return abs(p.x)<5.3 && p.y<1.7;
        }
        float sunlight(vec3 p){
          vec4 q=shadowMatrix*vec4(p,1.0);vec3 s=q.xyz/q.w;
          if(s.z<0.0||s.z>1.0||any(lessThan(s.xy,vec2(0.0)))||any(greaterThan(s.xy,vec2(1.0))))return 0.0;
          float a=unpackRGBAToDepth(texture2D(tShadow,s.xy+vec2(.5,-.5)/2048.0));
          float b=unpackRGBAToDepth(texture2D(tShadow,s.xy+vec2(-.5,.5)/2048.0));
          return .5*(step(s.z-.000015,a)+step(s.z-.000015,b));
        }
        void main(){
          vec4 base=texture2D(tDiffuse,vUv);
          if(strength<.00001){gl_FragColor=base;return;}
          vec4 projected=inverseProjection*vec4(vUv*2.0-1.0,1.0,1.0);
          vec3 viewRay=normalize(projected.xyz/projected.w);
          vec3 ray=normalize(mat3(cameraWorld)*viewRay);
          float depth=texture2D(tDepth,vUv).x;
          // The metre-scale RenderPass writes logarithmic perspective depth.
          float viewDepth=exp2(depth*log2(cameraFar+1.0))-1.0;
          float distance=min(12.0,viewDepth/max(.0001,-viewRay.z));
          float stride=distance/18.0;
          float jitter=fract(sin(dot(floor(vUv*resolution),vec2(12.9898,78.233)))*43758.5453);
          float lit=0.0;
          for(int i=0;i<18;i++){
            float t=(float(i)+jitter)*stride;
            vec3 p=eye+ray*t;
            if(insideCabin(p))lit+=sunlight(p)*stride;
          }
          // Restrained scattering, stronger when looking toward the source.
          float phase=.22+.55*pow(max(0.0,dot(ray,sunDirection)),4.0);
          vec3 scatter=sunColor*(1.0-exp(-lit*.023))*phase*strength;
          gl_FragColor=vec4(base.rgb+scatter,base.a);
        }
      `,
    });
    this.camera=camera;this.lighting=lighting;this.stage=stage;
    this.material.depthTest=false;this.material.depthWrite=false;
    this.material.toneMapped=false;
    // Both buffers alternate roles. Allocate depth once, only on first boarding.
    for(const target of [stage.composer.renderTarget1,stage.composer.renderTarget2]){
      if(target.depthTexture)continue;
      target.dispose();
      target.depthTexture=new THREE.DepthTexture(target.width,target.height,THREE.UnsignedIntType);
    }
  }
  render(renderer,writeBuffer,readBuffer,dt,maskActive){
    const u=this.uniforms,sun=this.lighting.sun,camera=this.camera;
    u.tDepth.value=readBuffer.depthTexture;
    u.tShadow.value=sun.shadow.map?.texture??null;
    u.strength.value=sun.visible&&sun.shadow.map?sun.intensity:0;
    u.sunColor.value.copy(sun.color);
    u.sunDirection.value.copy(sun.position).sub(sun.target.position).normalize();
    u.shadowMatrix.value.copy(sun.shadow.matrix);
    u.inverseProjection.value.copy(camera.projectionMatrixInverse);
    u.cameraWorld.value.copy(camera.matrixWorld);u.eye.value.copy(camera.position);
    u.cameraFar.value=camera.far;u.resolution.value.set(readBuffer.width,readBuffer.height);
    super.render(renderer,writeBuffer,readBuffer,dt,maskActive);
  }
}
