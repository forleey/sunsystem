// Plate printing and CRT phosphors share a single atlas. All faces are real
// depth-tested surfaces on the instrument, including the tilted helm panels.
import * as THREE from 'three';
import { bounds, rooms } from './plan.js?v=116';

const cellWidth = 320,
  cellHeight = 128,
  cols = 6,
  size = 2048;
function paint(g, kind, name, color) {
  const line = (coords, c, width = 2) => {
    g.strokeStyle = c;
    g.lineWidth = width;
    g.beginPath();
    for (let i = 0; i < coords.length; i += 2) g.lineTo(coords[i], coords[i + 1]);
    g.stroke();
  };
  const rect = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const text = (s, x, y, px, c, align = 'left', width = 374) => {
    g.font = 'bold ' + px + 'px ui-monospace, monospace';
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillStyle = c;
    g.fillText(s, x, y, width);
  };
  const ellipse = (x, y, a, b, c, lw = 1.5) => {
    g.strokeStyle = c;
    g.lineWidth = lw;
    g.beginPath();
    g.ellipse(x, y, a, b, 0, 0, 2 * Math.PI);
    g.stroke();
  };
  const ink = '#c2cac1',
    dim = '#3b7068',
    amber = '#ffaf63',
    shadow = '#081819';
  if (kind === 'bay') {
    text(name, 218, 88, 149, '#b2baab', 'center');
    rect(31, 34, 12, 98, color);
    rect(51, 34, 5, 98, color);
    return;
  }
  if (kind === 'legend') {
    text(name, 192, 83, 79, '#cbd4c8', 'center', 355);
    rect(13, 138, 285, 5, color);
    for (let i = 0; i < 3; i++) rect(313 + 20 * i, 134, 13, 13, color);
    return;
  }
  if (kind === 'door') {
    rect(0, 0, 384, 160, '#0e1e1e');
    rect(4, 14, 4, 132, color);
    rect(376, 14, 4, 132, color);
    const [code, ...label] = name.split(/\s+/);
    text(code, 21, 89, 52, color);
    text(label.join(' '), 226, 86, 58, '#e9f8e8', 'center', 263);
    return;
  }
  if (kind === 'number') {
    rect(0, 0, 384, 160, shadow);
    text(name, 192, 89, 136, color, 'center', 355);
    return;
  }
  if (kind === 'stencil' || kind === 'direction') {
    const arrow = kind === 'direction';
    text(name, arrow ? 210 : 192, 88, 99, arrow ? '#928864' : '#979b86', 'center', arrow ? 300 : 361);
    if (arrow) line([7, 113, 30, 39, 53, 113], '#cab572', 13);
    return;
  }
  rect(0, 0, 384, 160, '#031113');
  for (let i = 12; i < 384; i += 16) line([i, 28, i, 145], '#12312d', 1);
  for (let i = 28; i < 146; i += 16) line([6, i, 376, i], '#12312d', 1);
  text(name, 12, 15, 18, color);
  line([11, 27, 373, 27], dim);
  for (let j = 0; j < 6; j++) rect(307 + 11 * j, 10, 8, 8, j < 5 ? color : amber);
  if (kind === 'deck') {
    // Bow left, port above. Keep the compartments and frame labels coupled
    // to the same floor plan used by the door sensors and collision volumes.
    const offset = 195,
      scale = 14.4,
      middle = 92;
    const labels = {
      cockpit: 'BRIDGE',
      corridor: 'PASSAGE',
      sleeping: 'BUNKS',
      galley: 'MESS',
      wash: 'WASH',
      medical: 'MED',
      life: 'AIR',
      workshop: 'ARMS',
      cargo: 'CARGO',
      airlock: 'LOCK',
      engineering: 'DRIVE',
    };
    for (const [id, r] of Object.entries(rooms)) {
      const { min, max } = bounds[id];
      const x = offset + min.z * scale + 2,
        y = middle + min.x * 11 + 2;
      const w = (max.z - min.z) * scale - 4,
        h = (max.x - min.x) * 11 - 4;
      const here = r.code === name.slice(-2);
      if (here) rect(x, y, w, h, '#275454');
      line([x, y, x + w, y, x + w, y + h, x, y + h, x, y], here ? amber : dim, here ? 3 : 1.6);
      const col = here ? amber : r.light;
      if (id === 'corridor') {
        text(r.code + '   ' + labels[id], x + w * 0.5, y + h * 0.53, 15, col, 'center');
      } else {
        text(r.code, x + w * 0.5, y + h * 0.5 - 7, 17, col, 'center');
        text(labels[id], x + w * 0.5, y + h * 0.5 + 9, 13, ink, 'center', w - 6);
      }
    }
  } else if (kind === 'scope' || kind === 'horizon') {
    const cx = 189,
      cy = 88;
    for (const r of [16, 37, 60]) ellipse(cx, cy, r * 1.43, r, dim);
    for (let i = 0; i < 48; i++) {
      const a = (Math.PI * i) / 24,
        r = i % 4 ? 55 : 50;
      const p = (l) => [cx + Math.cos(a) * l * 1.43, cy + Math.sin(a) * l];
      line([...p(r), ...p(60)], i % 4 ? dim : ink);
    }
    if (kind === 'scope') {
      line([cx, cy, cx + 68, cy - 32], color, 2);
      for (let k = 0; k < 5; k++) {
        const x = cx + Math.sin(k * 77) * 54,
          y = cy + Math.cos(k * 1.672) * 33;
        ellipse(x, y, 4, 3, amber, 2);
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const w = i === 2 ? 53 : 26;
        line([cx - w, cy + 14 * (i - 2), cx + w, cy + 14 * (i - 2)], i === 2 ? ink : dim);
      }
      line([cx - 61, cy - 8, cx - 13, cy - 8, cx, cy + 4, cx + 13, cy - 8, cx + 61, cy - 8], amber, 4);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 13; i++)
        rect(cx + side * 108 - (side > 0 ? 0 : 18), 42 + 7 * i, 18, 4, i + side * 2 > 3 ? color : dim);
      line([cx + side * 131, 43, cx + side * 131, 136], dim);
      text(side < 0 ? 'X' : 'Y', cx + side * 151, 83, 24, ink, 'center');
    }
  } else if (kind === 'signal' || kind === 'ecg') {
    for (let j = 0; j < 2; j++) {
      const points = [];
      for (let i = 0; i < 300; i += 2) {
        const t = i % 98;
        const q =
          kind === 'ecg'
            ? Math.exp(-(((t - 49) / 3) ** 2)) * 0.92 -
              Math.exp(-(((t - 54) / 4) ** 2)) * 0.66 +
              Math.exp(-(((t - 70) / 7) ** 2)) * 0.28
            : Math.sin(0.22 * i) * Math.sin(0.039 * i + j) * Math.cos(0.1 * i);
        points.push(10 + i, 59 + j * 58 - 26 * q);
      }
      line(points, j ? amber : color, 2.4);
      text(
        kind === 'ecg' ? (j ? '98' : '68') : j ? 'B' : 'A',
        336,
        60 + j * 57,
        22,
        j ? amber : color,
        'center'
      );
    }
  } else if (kind === 'hazard') {
    text(name, 192, 86, 44, amber, 'center');
    for (let i = 0; i < 19; i++) line([i * 21, 155, i * 21 + 13, 136], amber, 10);
  } else {
    for (let j = 0; j < 7; j++) {
      const val = 48 + Math.round(43 * Math.sin(j * 23 + name.length * 2.41)),
        y = 40 + j * 15;
      text(['GEN', 'MAG', 'FWD', 'AUX', 'SEC', 'RCS', 'SYS'][j], 12, y, 14, ink);
      for (let i = 0; i < 21; i++)
        rect(62 + i * 9, y - 4, 7, 8, i * 4 < val ? (j === 3 ? amber : color) : dim);
      text(String(val).padStart(2, '0'), 263, y, 15, color);
    }
    ellipse(329, 86, 30, 23, dim, 4);
    line([329, 86, 341, 70], amber, 3);
    text('BUS A', 329, 129, 15, ink, 'center');
  }
  for (let y = 0; y < 160; y += 4) rect(0, y, 384, 1, 'rgba(0,0,0,.36)');
}

export class InstrumentAtlas {
  constructor() {
    this.faces = new Map();
    this.textures = 0;
    this.time = { value: 0 };
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    this.g = canvas.getContext('2d');
    this.map = new THREE.CanvasTexture(canvas);
    this.map.name = 'Vesper instrument faces';
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    this.textures = 1;
    this.material = new THREE.MeshBasicMaterial({ map: this.map, alphaTest: 0.32 });
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.sweepTime = this.time;
      shader.vertexShader =
        'attribute float tube; varying float tubeY;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n tubeY=tube;');
      shader.fragmentShader =
        'varying float tubeY; uniform float sweepTime;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        if(tubeY>=0.) {
          float scan=abs(tubeY-fract(sweepTime*.42));
          diffuseColor.rgb *= 1.14+.41*(1.-smoothstep(0.,.084,scan));
        }`
        );
    };
  }
  tile(kind, title, color) {
    const key = [kind, title, color].join('|');
    if (this.faces.has(key)) return this.faces.get(key);
    const k = this.faces.size;
    const x = (k % cols) * cellWidth,
      y = Math.floor(k / cols) * cellHeight;
    if (y + cellHeight > size) throw new Error('Instrument atlas overflow');
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.rect(0, 0, cellWidth, cellHeight);
    g.clip();
    g.scale(cellWidth / 384, cellHeight / 160);
    paint(g, kind, title, color);
    g.restore();
    this.faces.set(key, [x, y]);
    return [x, y];
  }
  add(root, faces) {
    if (!this.g || !faces.length) return;
    const positions = [],
      uv = [],
      tube = [],
      index = [];
    for (const [kind, label, p, w, h, x, y, color] of faces) {
      const [u, v] = this.tile(kind, label, color);
      const first = positions.length / 3;
      for (const [a, b] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        for (let j = 0; j < 3; j++) positions.push(p[j] + (a - 0.5) * w * x[j] + (b - 0.5) * h * y[j]);
        uv.push((u + 3 + a * (cellWidth - 6)) / size, 1 - (v + 3 + (1 - b) * (cellHeight - 6)) / size);
        tube.push(
          ['number', 'door', 'bay', 'legend', 'direction', 'stencil', 'hazard'].includes(kind) ? -1 : b
        );
      }
      index.push(first, first + 1, first + 2, first + 2, first + 3, first);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('tube', new THREE.Float32BufferAttribute(tube, 1));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.name = 'Engraving and instruments';
    root.add(mesh);
    return mesh;
  }
  finish() {
    if (this.map) this.map.needsUpdate = true;
  }
  update(dt) {
    this.time.value += dt;
  }
}
