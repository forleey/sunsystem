// GLSL chunks. All meshes are positioned camera-relative (floating origin), so
// world-space here means "render space": km, focus object at origin.

// three only auto-injects the logarithmic depth buffer into built-in materials;
// custom shaders must carry the chunks themselves or their projective depth
// (useless at near 1e-3 / far 2e20) z-fights everything, flickering on planets
export function logDepth(vertexShader, fragmentShader) {
  return {
    vertexShader:
      '#include <common>\n#include <logdepthbuf_pars_vertex>\n' +
      vertexShader.replace(/\}\s*$/, '\n#include <logdepthbuf_vertex>\n}'),
    fragmentShader:
      '#include <common>\n#include <logdepthbuf_pars_fragment>\n' +
      fragmentShader.replace(/\}\s*$/, '\n#include <logdepthbuf_fragment>\n}'),
  };
}

export const NOISE = /* glsl */ `
vec3 hash3(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));
  return fract(sin(p)*43758.5453123); }
float hash1(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453123); }
float vnoise(vec3 p){
  vec3 i=floor(p), f=fract(p); vec3 u=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash1(i+vec3(0,0,0)),hash1(i+vec3(1,0,0)),u.x),
                 mix(hash1(i+vec3(0,1,0)),hash1(i+vec3(1,1,0)),u.x),u.y),
             mix(mix(hash1(i+vec3(0,0,1)),hash1(i+vec3(1,0,1)),u.x),
                 mix(hash1(i+vec3(0,1,1)),hash1(i+vec3(1,1,1)),u.x),u.y),u.z);
}
float fbm(vec3 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*vnoise(p); p=p*2.07+vec3(13.7); a*=0.5; } return v; }
float ridged(vec3 p){ float v=0.0,a=0.5; for(int i=0;i<4;i++){ v+=a*(1.0-abs(2.0*vnoise(p)-1.0)); p=p*2.13+vec3(7.3); a*=0.5; } return v; }
`;

export const SUN_V = /* glsl */ `
varying vec3 vN,vP,vV;
varying vec2 vUv;
void main(){
  vN=normalMatrix*normal; vP=normal; vUv=uv;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  vV=-mv.xyz;
  gl_Position=projectionMatrix*mv;
}
`;
export const SUN_F =
  NOISE +
  /* glsl */ `
varying vec3 vN,vP,vV;
varying vec2 vUv;
uniform sampler2D uDayMap;
uniform float uTime,uRadiance;
void main(){
  vec3 p=normalize(vP);
  float t=uTime*.011;
  float cells=fbm(p*19. + vec3(t,-t,t*.23));
  float turbulence=ridged(p*27.+cells*1.8-t);
  vec2 uvSun=vUv+vec2(turbulence-.5,cells-.5)*.014;
  float flux=texture2D(uDayMap,uvSun).g;
  float convection=smoothstep(.15,.85,flux*.91+cells*1.05+turbulence*.57-.60);
  vec3 c=mix(vec3(.63,.026,.002),vec3(1.77,.36,.041),convection);
  c+=vec3(1.12,.69,.27)*pow(convection,4.);
  float limb=clamp(dot(normalize(vN),normalize(vV)),0.,1.);
  c*=.33+.62*sqrt(limb);
  c+=vec3(1.3,.41,.08)*exp(-limb*13.);
  gl_FragColor=vec4(c*uRadiance,1.);
}`;

// Face the current camera in view space. No one-frame lag on a rapid turn.
export const CORONA_V = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=uv*2.-1.;
  vec4 origin=modelViewMatrix*vec4(0.,0.,0.,1.);
  float size=length(modelMatrix[0].xyz);
  #ifdef GLARE
    size=max(size*2.17,length(origin.xyz)*.131);
  #endif
  origin.xy+=position.xy*size;
  gl_Position=projectionMatrix*origin;
}`;
export const CORONA_F =
  NOISE +
  /* glsl */ `
varying vec2 vUv;
uniform float uTime,uRadiance;
void main(){
  float r=length(vUv)*2.8;
  if(r>2.8 || r<.92)discard;
  float dist=max(0.,r-1.);
  vec2 normal2=vUv/max(.0001,length(vUv));
  float t=uTime*.024;
  float loops=fbm(vec3(normal2*13.,dist*3.2+t));
  float wisps=ridged(vec3(normal2*52.+loops*1.8,dist*.96+t));
  float corona=pow(loops,2.)*(.22+wisps*1.6)*exp(-dist*(5.6-loops*3.23));
  float flare=smoothstep(.45,.83,loops)*pow(wisps,2.)*exp(-dist*5.73);
  vec3 c=vec3(1.,.30,.047)*corona+vec3(3.6,1.17,.14)*flare;
  c+=vec3(2.1,.61,.11)*exp(-dist*38.);
  gl_FragColor=vec4(c*uRadiance*(1.-smoothstep(2.1,2.8,r)),1.);
}`;

export const GLARE_F = /* glsl */ `
varying vec2 vUv;
void main(){
  float r=length(vUv);
  float core=exp(-r*r*149.)*3.26;
  float needle=(exp(-abs(vUv.y)*87.)+.6*exp(-abs(vUv.x)*78.))*exp(-r*4.3);
  float halo=exp(-r*5.)*.66;
  vec3 c=vec3(1.,.97,.88)*core+vec3(1.,.63,.28)*halo+vec3(1.,.85,.61)*needle;
  gl_FragColor=vec4(c*(1.-smoothstep(.7,1.,r)),1.);
}`;

export const PLANET_V = /* glsl */ `
varying vec2 vUv;
varying vec3 vN,vView,vP,vLocal;
void main(){
  vUv=uv;
  vN=normalize((normalMatrix*normal)*mat3(viewMatrix));
  // In units of the equatorial radius, before perspective. Normals use
  // the inverse transpose so that flattened gas giants light correctly.
  vP=mat3(modelMatrix)*position/length(modelMatrix[0].xyz);
  vLocal=normal;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  vView=(-mv.xyz)*mat3(viewMatrix);
  gl_Position=projectionMatrix*mv;
}`;
const RING_FIELD = /* glsl */ `
uniform sampler2D uRingMap;
uniform vec2 uRingRadii;
uniform vec3 uPole;
uniform float uFlatten;
vec4 ringAt(float r){
  float a=(r-uRingRadii.x)/(uRingRadii.y-uRingRadii.x);
  #ifdef DUST_RINGS
    // Narrow charcoal bands separated by almost transparent dust. Integrate
    // each ring over the pixel footprint to avoid a flickering one-pixel line.
    float blur=clamp(fwidth(a)*.64,.0004,.16);
    vec4 centers=vec4(.31,.535,.727,.976);
    vec4 w=vec4(.0018,.003,.0017,.0055);
    vec4 lines=1.-smoothstep(max(w-blur,vec4(0.)),w+blur,abs(a-centers));
    float grains=dot(lines,min(vec4(.83),1.62*w/blur));
    float base=.023+.034*exp(-44.*abs(a-.81))+.047*exp(-14.*abs(a-.272));
    vec4 s=vec4(.38,.51,.49,min(.93,grains+base));
  #else
    vec4 s=texture2D(uRingMap,vec2(clamp(a,0.,1.),.5));
  #endif
  s.a*=smoothstep(.002,.025,a)*(1.-smoothstep(.976,1.,a));
  return s;
}
`;
export const PLANET_F =
  NOISE +
  /* glsl */ `
varying vec2 vUv;
varying vec3 vN,vView,vP,vLocal;
uniform vec3 uC1,uC2,uC3,uSunDir;
uniform float uTime,uSeed;
#ifndef TYPE_DWARF
uniform sampler2D uDayMap;
#endif
#ifdef TYPE_EARTH
uniform sampler2D uNightMap,uCloudMap;
#endif
#ifdef HAS_RINGS
` +
  RING_FIELD +
  /* glsl */ `
#endif

float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 terrain(vec3 n, float elevation, float strength){
  vec3 x=dFdx(vP), y=dFdy(vP);
  vec3 t=cross(y,n), b=cross(n,x);
  float det=dot(x,t);
  vec3 slope=(dFdx(elevation)*t+dFdy(elevation)*b)*sign(det)/max(abs(det),1.e-11);
  slope*=strength;
  return normalize(n-slope/(1.+length(slope)*2.75));
}
void main(){
  vec3 n=normalize(vN),sd=normalize(uSunDir),vd=normalize(vView);
  vec3 p=normalize(vLocal);
  float sun=dot(n,sd), mu=clamp(dot(n,vd),0.,1.);
  float day=smoothstep(-.085,.22,sun);
  float edge=pow(max(0.,1.-mu),3.4);
  vec3 color=vec3(0.),glow=vec3(0.);
  vec2 st=vUv;
  float t=uTime*.000014;
  #if defined(TYPE_GAS) || defined(TYPE_ICE) || defined(TYPE_VENUS)
    float flow=vnoise(p*vec3(26.,85.,26.)+vec3(t*17.+uSeed,0.,0.))-.5;
    st.x+=t*(.25+sin(p.y*23.)*.14)+flow*.0025;
    st.y+=flow*.00119;
  #endif
  #ifndef TYPE_DWARF
    vec3 albedo=texture2D(uDayMap,st).rgb;
    float lum=luma(albedo);
  #endif
  #ifdef TYPE_EARTH
    float water=smoothstep(.007,.065,albedo.b-max(albedo.r,albedo.g)*.93);
    vec2 cloudsUV=st+vec2(.024+t,.0);
    float cloud=smoothstep(.006,.84,texture2D(uCloudMap,cloudsUV).r);
    float shadow=texture2D(uCloudMap,cloudsUV+vec2(.0015,.001)).r;
    vec3 earth=albedo*vec3(.73,.99,1.09);
    earth=mix(earth,albedo*.46+uC1+.014*uC2,water*.77);
    earth+=uC2*(1.-water)*.078;
    earth*=1.-.61*shadow;
    earth=mix(earth,vec3(.48,.65,.73)+uC3*.42,cloud*.94);
    n=terrain(n,lum*.21*(1.-water)+.24*cloud,.0013);
    vec3 halfVector=normalize(sd+vd+vec3(1.e-7));
    float reflection=pow(clamp(dot(n,halfVector),0.,1.),86.);
    glow+=vec3(1.,.79,.59)*reflection*day*water*(1.-cloud)*(.047+.109*shadow);
    vec3 lamps=texture2D(uNightMap,st).rgb;
    float light=max(0.,lamps.r-.006);
    glow+=vec3(1.,.45,.132)*light*2.76*(1.-day)*(1.-cloud*.75);
    glow+=vec3(.019,.10,.14)*(.2+cloud)*edge;
    glow+=vec3(.63,.20,.061)*exp(-abs(sun)*14.)*cloud*.35;
    color=earth;
  #elif defined(TYPE_GAS)
    float thread=sin(p.y*399.+flow*3.+t*93.);
    float grain=vnoise(p*vec3(96.,410.,96.)+uSeed);
    float pigment=mix(.86,1.03,grain)+thread*.04;
    color=albedo*mix(vec3(1.),uC1,.29)*pigment;
    color=mix(color,mix(uC2,uC3,smoothstep(.092,.62,lum)),.115);
    color=mix(vec3(luma(color)),color,1.41);
  #elif defined(TYPE_ICE)
    float haze=smoothstep(.22,1.,abs(p.y));
    vec3 ice=mix(uC1,uC2,smoothstep(.25,.88,p.y*.5+.5));
    color=mix(albedo,ice,.24)*(1.-.17*haze)+.082*haze*uC3;
    // Zonal winds curl wisps around the limb and drive longer streaks across
    // the tilted pole. Noise is sampled on the sphere, without a longitude seam.
    vec3 winds=p*vec3(6.,63.,6.)+vec3(t*61.,flow*.69,uSeed);
    float shoals=vnoise(winds)*.77+.23*vnoise(winds*3.15);
    float jets=sin(217.*p.y+4.8*shoals+2.1*flow);
    color*=.82+.32*shoals+.058*jets;
    color+=uC3*.156*smoothstep(.73,.91,shoals+.032*jets);
    #ifdef STORM_EYE
      vec3 pole=normalize(vec3(-1.,-.175,-.136));
      vec3 side=normalize(cross(vec3(0.,1.,0.),pole));
      vec3 axis=cross(pole,side);
      vec2 storm=vec2(dot(p,side),dot(p,axis))*vec2(4.07,8.65);
      float r=length(storm);
      if(dot(p,pole)>0. && r<2.3){
        float bend=1.5*exp(-r*r*.3)+uTime*.003;
        vec2 swirl=mat2(cos(bend),sin(bend),-sin(bend),cos(bend))*storm;
        float gust=vnoise(vec3(swirl*6.9,flow*.5))+.33*vnoise(vec3(swirl*18.,t*12.));
        float edge=r+.21*(gust-.54)+.07*swirl.y;
        float curl=exp(-4.7*abs(edge-1.1));
        vec3 iris=color*.132+vec3(.003,.003,.009);
        color=mix(iris,color,smoothstep(.52,1.04,edge));
        color+=vec3(.31,.56,.82)*curl*smoothstep(.45,1.,gust+.32*swirl.y);
      }
      float streak=smoothstep(.69,.875,shoals+.09*jets);
      color+=vec3(.2,.35,.62)*streak;
    #else
      float latitude=abs(p.y);
      color*=.75+.16*sin(latitude*38.+shoals*.71)+.12*shoals;
      color+=uC3*.092*exp(-130.*abs(latitude-.61+flow*.009));
    #endif
  #elif defined(TYPE_VENUS)
    float f=fbm(p*6.+vec3(uSeed,0.,0.));
    color=albedo*(.61+f*.51);
    color=mix(color,mix(uC2,uC3,f),.19)*(.67+.28*uC1);
  #elif defined(TYPE_DWARF)
    float rock=fbm(p*4.+uSeed);
    float cut=ridged(p*18.+rock*1.84);
    float frost=smoothstep(.42,.67,rock+.31*p.y-.28*(cut-.5));
    color=mix(uC2,mix(uC1,uC3,cut),frost)*(.64+cut*.54);
    n=terrain(n,rock+cut*.37,.008);
    glow+=vec3(.175,.037,.012)*smoothstep(.35,.72,cut)*pow(max(0.,1.-abs(rock-.454)*81.),2.)*(1.-frost);
  #else
    n=terrain(n,lum,.0051);
    vec3 sediment=mix(uC2,uC3,smoothstep(.03,.64,lum));
    color=mix(albedo,sediment,.17)*(.91+.24*uC1);
    #ifdef TYPE_MOON
      color*=vec3(.93,.985,1.06)*.86;
    #else
      color*=.86;
    #endif
  #endif
  #if defined(TYPE_EARTH) || defined(TYPE_GAS) || defined(TYPE_ICE)
    // Discontinuous ribbons, anchored magnetically at the high latitudes.
    if(abs(p.y)>.72 && sun<.32){
      float wave=sin(15.*p.x+9.*p.z+uTime*.054);
      float aurora=abs(abs(p.y)-.903+.022*wave+.022*sin(p.z*23.-p.x*8.));
      float curtains=vnoise(vec3(p.x*141.,p.z*182.,uTime*.077));
      vec3 auroral=mix(vec3(.006,.39,.18),vec3(.081,.068,.43),smoothstep(.004,.071,aurora));
      glow+=auroral*(.13+curtains*.55)*exp(-aurora*46.)*(1.-day);
    }
  #endif
  float lambert=max(dot(n,sd),0.);
  float lit=pow(lambert,.96)*1.07;
  #ifdef HAS_RINGS
    float height=dot(sd,uPole);
    float hit=-dot(vP,uPole)/(abs(height)<.0001?.0001:height);
    vec3 intersection=vP+sd*hit;
    float cover=ringAt(length(intersection)).a;
    lit*=1.-step(.0001,hit)*cover*.91;
  #endif
  vec3 indirect=vec3(.006,.011,.019)+edge*vec3(.028,.071,.104);
  vec3 result=color*(lit*vec3(1.,.984,.952)+indirect)+glow;
  gl_FragColor=vec4(max(result,vec3(0.)),1.);
}
`;

export const ATMO_F = /* glsl */ `
varying vec3 vN,vView;
uniform vec3 uColor,uSunDir;
uniform float uHeight;
void main(){
  vec3 n=normalize(vN),vd=normalize(vView);
  float mu=clamp(dot(n,vd),0.,1.);
  float impact=(1.+uHeight)*sqrt(max(0.,1.-mu*mu));
  float altitude=(impact-1.)/uHeight;
  float sun=dot(n,uSunDir);
  float light=smoothstep(-.18,.72,sun);
  float inner=exp(min(0.,altitude)*.92);
  float outer=exp(-max(0.,altitude)*5.2);
  float density=inner*outer;
  float scatter=pow(max(0.,1.-mu),2.81)*.42*outer;
  float twist=1.-smoothstep(.83,.99,altitude);
  float twilight=exp(-abs(sun+.006)*10.5);
  vec3 horizon=mix(uColor,vec3(.98,.30,.096),twilight*.49);
  vec3 energy=horizon*(density*(.096+1.4*light)+scatter*(.13+.85*light));
  energy+=vec3(.38,.51,.6)*density*density*light;
  gl_FragColor=vec4(energy*twist,1.);
}`;

export const RING_V = /* glsl */ `
varying vec3 vP,vView;
void main(){
  vP=mat3(modelMatrix)*position/length(modelMatrix[0].xyz);
  vec4 mv=modelViewMatrix*vec4(position,1.);
  vView=-mv.xyz*mat3(viewMatrix);
  gl_Position=projectionMatrix*mv;
}`;
export const RING_F =
  RING_FIELD +
  /* glsl */ `
uniform vec3 uSunDir;
uniform float uResolved;
varying vec3 vP,vView;
void main(){
  vec4 grains=ringAt(length(vP));
  if(grains.a<.005)discard;
  vec3 viewer=normalize(vView);
  vec3 sun=normalize(uSunDir);
  float grazing=abs(dot(viewer,uPole));
  float lit=abs(dot(uPole,sun));
  float back=step(0.,dot(viewer,uPole)*dot(sun,uPole));
  vec3 d=normalize(sun+uPole*dot(sun,uPole)*(1./uFlatten-1.));
  float ray=max(0.,-dot(vP,d));
  float shadow=smoothstep(.972,1.036,length(vP+ray*d));
  vec3 dust=mix(vec3(.026,.016,.011),grains.rgb,min(1.,grains.a*2.));
  vec3 ice=dust*(.42+.58*back)*(1.2+3.1*sqrt(lit));
  ice+=vec3(.073,.058,.039)*(1.-grazing);
  ice*=mix(vec3(.018,.033,.076),vec3(1.),shadow);
  float opacity=1.-pow(max(.001,1.-grains.a),1./max(.16,grazing));
  #ifdef DUST_RINGS
    ice=vec3(.32,.53,.59)*(.19+.93*grains.a)*mix(.14,1.,shadow);
  #endif
  // Near the survey track the particles resolve into separate grains.
  // Suppress the razor-sharp horizon of a zero-thickness billboard here.
  opacity*=mix(1.,.24*smoothstep(.001,.039,grazing),uResolved);
  ice=mix(ice,ice*vec3(.18,.33,.43),uResolved);
  opacity*=smoothstep(.12,1.1,length(vView));
  gl_FragColor=vec4(ice,opacity);
}`;

export const GALAXY_V = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }
`;
// Dust leads the blue arms, breaking through the glow of the warm disk.
// Twisting coordinates instead of sampling atan directly avoids a seam.
export const GALAXY_F = /* glsl */ `
varying vec2 vUv;
float hash2(vec2 p) {
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float noise2(vec2 p){
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(hash2(i),hash2(i+vec2(1.,0.)),u.x),
             mix(hash2(i+vec2(0.,1.)),hash2(i+vec2(1.)),u.x),u.y);
}
float storm(vec2 p){
  float value=0.,amp=.52;
  for(int j=0;j<5;j++){
    value+=amp*noise2(p);
    amp*=.52;
    p=mat2(1.59,1.34,-1.34,1.59)*p+7.29;
  }
  return value-.515;
}
void main(){
  vec2 p=vUv;
  float r=length(p);
  if(r>1.)discard;
  float face=smoothstep(.025,.175,r);
  float fade=1.-smoothstep(.48,1.,r);
  float theta=-4.85*log(.134+r)+.35;
  vec2 spun=mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*p;
  float filaments=storm(spun*vec2(11.,21.));
  float clumps=storm(p*54.+filaments);
  float grains=storm(spun*vec2(128.,62.));
  float phase=spun.y/(r+.015)+.41*filaments+.147*clumps;
  float arms=exp(-7.8*phase*phase);
  float knots=clamp(.46+filaments+clumps*1.25+grains*.92,.03,1.76);
  float d=phase+.285*sign(spun.x)+.066*grains;
  float lane=exp(-55.*d*d)*smoothstep(-.41,.22,grains+clumps+filaments*.3);
  float filament=abs(sin(14.1*phase+clumps*1.52+grains*2.98));
  float dust=clamp(.062+lane+(.62*arms+.19)*smoothstep(.14,.81,filament)*smoothstep(-.25,.233,filaments-grains+.2*clumps),0.,.968);
  float mass=smoothstep(.026,.16,r)*fade;
  vec3 colour=vec3(2.78,1.68,.778)*exp(-r*24.)+vec3(.516,.239,.112)*exp(-r*6.6);
  colour+=vec3(.24,.191,.226)*exp(-r*3.4)*knots;
  vec3 ice=mix(vec3(.842,.62,.32),vec3(.184,.526,.77),smoothstep(.15,.51,r));
  vec3 gas=mix(ice,vec3(.673,.086,.166),smoothstep(.279,.51,clumps+grains*.4));
  float branch=exp(-35.*(d+.358)*(d+.358))*.48;
  colour+=mass*(arms+branch)*knots*knots*gas*(.49+knots*.21);
  colour*=max(vec3(.012),1.-dust*face*vec3(.83,.982,1.));
  float alpha=clamp(.28+exp(-r*3.)+face*(dust*.48+arms*.58),0.,1.)*fade;
  gl_FragColor=vec4(colour,alpha);
}`;
