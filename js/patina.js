// A single, seamless, linear-data field shared by the full fleet. Channels are
// eroded paint, oil runs, small-scale relief and condensation. Triplanar sampling
// keeps all of them attached to the geometry, including moving parts.
import * as THREE from 'three';

let shared;
export function patinaMap() {
  if (shared) return shared;
  const n = 512,
    pixels = new Uint8Array(n * n * 4);
  let state = 104729;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  function layer(out, nx, ny, gain) {
    const rows = new Float32Array(nx * ny);
    for (let i = 0; i < rows.length; i++) rows[i] = (random() - 0.5) * gain;
    for (let y = 0; y < n; y++) {
      const v = (y * ny) / n,
        j = Math.floor(v),
        f = v - j,
        t = f * f * (3 - 2 * f);
      const a = j * nx,
        b = ((j + 1) % ny) * nx;
      for (let x = 0; x < n; x++) {
        const u = (x * nx) / n,
          i = Math.floor(u),
          right = (i + 1) % nx;
        const d = u - i,
          s = d * d * (3 - 2 * d);
        const top = rows[a + i] * (1 - s) + rows[a + right] * s;
        out[y * n + x] += top * (1 - t) + (rows[b + i] * (1 - s) + rows[b + right] * s) * t;
      }
    }
  }
  const field = () => new Float32Array(n * n);
  const rust = field(),
    rain = field(),
    beads = field();
  for (let i = 0; i < 7; i++) {
    layer(rust, 6 << i, 6 << i, 0.56 * 0.77 ** i);
    layer(rain, 8 << i, 2 << i, 0.41 * 0.81 ** i);
  }
  for (let i = 0; i < 3200; i++) {
    const cx = random() * n,
      cy = random() * n,
      rx = 0.57 + 4.9 * random() ** 7,
      ry = rx * (1 + random() ** 8);
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const h = 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2;
        const k = ((y + n) % n) * n + ((x + n) % n);
        if (h > 0) beads[k] = Math.max(beads[k], Math.sqrt(h) * (0.27 + rx * 0.12));
      }
  }
  const byte = (x) => Math.min(255, Math.max(0, Math.round(x * 255)));
  for (let i = 0; i < n * n; i++) {
    const grit = random() - 0.5;
    pixels[4 * i] = byte(0.5 + rust[i] + 0.19 * grit);
    pixels[4 * i + 1] = byte(0.5 + rain[i] * 1.46);
    pixels[4 * i + 2] = byte(0.53 + grit * 0.32 + rust[i] * 0.46 + rain[i] * 0.56);
    pixels[4 * i + 3] = byte(beads[i]);
  }
  shared = new THREE.DataTexture(pixels, n, n);
  shared.name = 'Oxide / moisture';
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping;
  shared.magFilter = THREE.LinearFilter;
  shared.minFilter = THREE.LinearMipmapLinearFilter;
  shared.generateMipmaps = true;
  shared.anisotropy = 4;
  shared.needsUpdate = true;
  return shared;
}

export const relief = /* glsl */ `
uniform sampler2D uPatina;
vec4 coating(vec3 p,vec3 weight) {
  return texture2D(uPatina,p.zy)*weight.x
        +texture2D(uPatina,p.xz)*weight.y
        +texture2D(uPatina,p.xy)*weight.z;
}
`;

export const worn = /* glsl */ `
  vec3 axisWeight = pow(abs(vShellNormal),vec3(6.0));
  axisWeight /= max(.00001,dot(axisWeight,vec3(1.)));
  vec3 texelPosition = vShellPos * 3.38;
  vec4 crust = coating(texelPosition,axisWeight);
  vec4 detailCoat = coating(texelPosition*3.83+.82,axisWeight);
  float deposit = crust.r*.73+detailCoat.r*.27;
  float oil = smoothstep(.23,.68,crust.g*.87 + detailCoat.g*.29);
  float rust = smoothstep(.52,.69,deposit)*(1.-oil*.88);
  float pitting = smoothstep(.61,.75,detailCoat.b)*.54;
  float oxide = clamp(rust + pitting*.58,0.,1.);
  float wetness = clamp(.16+oil*.98-oxide*.7 + crust.a+detailCoat.a,0.,1.);
  float pits = (detailCoat.b-.5)*.21+(crust.b-.5)*.42-oxide*.51;
  float ridge = pits + .41*crust.a + .19*detailCoat.a - hairline*visiblePlate*.14;
  vec3 skinColor = diffuseColor.rgb;
  vec3 decay = mix(vec3(.029,.014,.0065),vec3(.20,.065,.021),detailCoat.g);
  #ifdef METEORITE
    diffuseColor.rgb *= .26 + .87*deposit + .35*detailCoat.b;
    diffuseColor.rgb += vec3(.08,.024,.006)*oxide;
    ridge=pits*3.;
  #else
    #ifdef CABIN
      skinColor *= mix(.85,.55,oil);
    #else
      skinColor *= mix(.56,.22,oil);
    #endif
    skinColor *= .63+crust.b*.67+detailCoat.r*.44;
    diffuseColor.rgb = mix(skinColor,decay,oxide*.72);
  #endif
`;

export const wetNormal = /* glsl */ `
  // Project a gradient of the relief field onto the tangent plane. The
  // footprint gradually removes micro-normal variation below one pixel.
  float extent = length(fwidth(texelPosition));
  float bump = (1.-smoothstep(.008,.045,extent))*.89;
  vec3 nH = normal;
  vec3 dxH = dFdx(-vViewPosition),dyH = dFdy(-vViewPosition);
  float distanceH = max(length(dxH)+length(dyH),1.e-12);
  dxH/=distanceH;
  dyH/=distanceH;
  vec3 tH = cross(dyH,nH),bH = cross(nH,dxH);
  float detH = dot(dxH,tH);
  vec3 slope = (dFdx(ridge)*tH+dFdy(ridge)*bH)*sign(detH)*.0038/max(abs(detH)*extent,.00001);
  vec3 offsetH = slope / (1.+length(slope)*1.75);
  normal = normalize(normal - bump * offsetH);
`;
