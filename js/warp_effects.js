// Travel-driven warp in the real space scene, never a replacement sky or camera.
import * as THREE from 'three';

// Each strip is evaluated in the moving travel frame. Thin, fast ion
// streaks sit inside longer, twisting sheets. The envelope fades both
// ends before a strip is recycled on the far side of the ship.
function ionWake(length) {
  const divisions = 18;
  const pos = [],
    indices = [];
  for (let j = 0; j <= divisions; j++) {
    const i = j * 2;
    pos.push(-1, j / divisions, 0, 1, j / divisions, 0);
    if (j) indices.push(i - 2, i - 1, i, i, i - 1, i + 1);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(indices);
  const count = 388,
    data = new Float32Array(4 * count);
  let seed = 539;
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < count; i++)
    data.set([noise(), i * 2.39996323, noise(), i < 74 ? 1 + noise() : noise()], 4 * i);
  geometry.setAttribute('channel', new THREE.InstancedBufferAttribute(data, 4));
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, intensity: { value: 0 }, hull: { value: length } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 channel;
      uniform float clock,hull,intensity;
      varying vec4 beam;
      void main(){
        float silk=step(1.,channel.w);
        float tint=fract(channel.w);
        float speed=mix(.52+.77*tint,.132+.126*tint,silk);
        float t=fract(channel.x+clock*speed);
        float r=mix(.89,5.45,channel.z);
        float len=mix(.82+tint*3.2,14.+tint*12.,silk);
        float z=-23.+(27.+len)*t-position.y*len;
        float a=channel.y+silk*(.23*sin(clock*.62+z*.31+channel.y*2.)+.19*z+clock*.19);
        float width=mix(.009+tint*.023,.24+.38*tint,silk);
        float envelope=sin(position.y*3.14159265);
        vec2 side=vec2(cos(a),sin(a));
        float swell=sin(z*.63+clock*.57+channel.x*6.283);
        float radius=r+silk*(.41+.27*swell);
        vec2 p=side*radius+width*position.x*vec2(-side.y,side.x);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(vec3(p,z)*hull,1.);
        float visible=smoothstep(-23.,-12.,z)*(1.-smoothstep(.8,3.2,z));
        float weight=silk>.5 ? .019+.056*tint : .34+.94*tint*tint*tint;
        beam=vec4(position.x,tint,weight*visible*envelope*intensity,silk);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      varying vec4 beam;
      void main(){
        float d=abs(beam.x);
        float edge=pow(max(0.,1.-d),2.6);
        float filament=exp(-d*43.)*beam.w;
        vec3 ice=mix(vec3(.079,.608,.81),vec3(.47,.21,.78),smoothstep(.24,.71,beam.y));
        ice=mix(ice,vec3(.53,1.,.86),smoothstep(.72,.92,beam.y));
        gl_FragColor=vec4(ice*beam.z*(edge+filament*1.43),1.);
        #include <logdepthbuf_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

export class WarpFX {
  constructor({ parent, lengthKm = 0.032 }) {
    this.grp = new THREE.Group();
    this.grp.name = 'warp-field';
    this.grp.visible = false;
    parent.add(this.grp);
    this.state = 'idle';
    this.drive = 0;
    this.elapsed = 0;
    this.duration = 1;
    this.clock = 0;
    this.length = lengthKm;
    this.target = null;
    this.rings = [];
    const geometry = new THREE.TorusGeometry(lengthKm * 0.42, lengthKm * 0.0015, 4, 64);
    for (let i = 0; i < 3; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0x66ffcc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(geometry, material);
      this.grp.add(ring);
      this.rings.push(ring);
    }
    this.streaks = ionWake(lengthKm);
    this.grp.add(this.streaks);
  }

  get active() {
    return this.state !== 'idle';
  }
  begin({ chargeS = 2.2, target = null } = {}) {
    this.target = target;
    this.grp.quaternion.identity();
    this.drive = 0;
    this.transition('charge', chargeS);
  }
  arrive() {
    this.grp.quaternion.identity();
    this.drive = 0.84;
    this.fadeFrom = this.drive;
    this.transition('exit', 0.91);
  }
  end({ exitS = 1.6 } = {}) {
    if (!this.active) return;
    this.fadeFrom = this.drive;
    this.transition('exit', exitS);
  }
  abort() {
    if (!this.active || this.state === 'abort') return;
    this.fadeFrom = this.drive;
    this.transition('abort', 0.35);
  }
  transition(state, duration = 1) {
    this.state = state;
    this.elapsed = 0;
    this.duration = Math.max(0.001, duration);
    this.grp.visible = state !== 'idle';
    if (state === 'idle') this.drive = 0;
  }
  update(dt) {
    if (!this.active || !Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(dt, 0.24);
    this.elapsed += dt;
    this.clock += dt;
    const t = Math.min(1, this.elapsed / this.duration);
    const smooth = t * t * (3 - 2 * t);
    if (this.state === 'charge') {
      this.drive = smooth * 0.3;
      if (t === 1) this.transition('entry', 0.8);
    } else if (this.state === 'entry') {
      this.drive = 0.3 + smooth * 0.7;
      if (t === 1) this.transition('cruise');
    } else if (this.state === 'cruise') {
      this.drive = 1;
    } else {
      this.drive = this.fadeFrom * (1 - smooth);
      if (t === 1) this.transition('idle');
    }
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      const phase = (this.clock * (0.12 + this.drive * 0.7) + i / 3) % 1;
      ring.position.z = (phase - 0.5) * this.length * 2.5;
      ring.scale.setScalar(0.9 + Math.sin(phase * Math.PI) * this.drive * 0.5);
      ring.material.opacity = this.drive * Math.sin(phase * Math.PI) * (1 - this.drive) * 0.38;
      ring.visible = ring.material.opacity > 0.001;
    }
    const layer = this.streaks.material.uniforms;
    layer.clock.value = this.clock;
    layer.intensity.value = THREE.MathUtils.smoothstep(this.drive, 0.086, 0.962);
    this.streaks.visible = layer.intensity.value > 0;
  }
  dispose() {
    this.grp.removeFromParent();
    this.rings[0].geometry.dispose();
    for (const ring of this.rings) ring.material.dispose();
    this.streaks.geometry.dispose();
    this.streaks.material.dispose();
  }
}
