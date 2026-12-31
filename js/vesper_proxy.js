// Lightweight first frame and offline hull. Use one vertex-coloured draw per
// finish and the same centreline, drive sockets and stepped canopy as Vesper.
import * as THREE from 'three';

export function makeProxy(anchors) {
  const group = new THREE.Group();
  group.scale.setScalar(0.001);
  const shell = { positions: [], colours: [], index: [] };
  const lamps = { positions: [], colours: [], index: [] };
  const steel = 0x465963,
    dark = 0x172227,
    bronze = 0x995734;
  const green = [0.026, 2.04, 1.32],
    honey = [2.12, 0.49, 0.082];
  // z, x, y, half beam, half height. Contiguous sections share normals.
  function hull(rows, colour, seg = 12) {
    const glow = Array.isArray(colour);
    const { positions, colours, index } = glow ? lamps : shell;
    const rgb = glow ? colour : new THREE.Color(colour).toArray();
    for (let j = 0; j < rows.length; j++) {
      const [z, x, y, w, h] = rows[j];
      const base = positions.length / 3;
      for (let k = 0; k < seg; k++) {
        const angle = (k * 2 * Math.PI) / seg;
        positions.push(x + w * Math.cos(angle), y + h * Math.sin(angle), z);
        colours.push(...rgb);
        if (!j) continue;
        const a = base + k,
          b = base + ((k + 1) % seg);
        index.push(a - seg, b - seg, a, b - seg, b, a);
      }
    }
  }
  hull(
    [
      [-14.08, 0, -1.11, 0.79, 0.28],
      [-12.76, 0, 0.26, 2.17, 1.87],
      [-10.44, 0, 0.28, 4.15, 2.12],
      [-7.78, 0, 0.23, 5.28, 2.22],
      [6.31, 0, 0.1, 5.61, 2.63],
      [11.6, 0, 0.19, 4.41, 2.36],
      [13.46, 0, 0.14, 2.13, 1.67],
      [13.73, 0, 0.14, 0.12, 0.1],
    ],
    steel,
    16
  );
  hull(
    [
      [-13.01, 0, 0.59, 1.94, 0.77],
      [-10.63, 0, 0.59, 4.06, 0.89],
      [-7.91, 0, 0.59, 4.35, 0.87],
    ],
    0x0e474f,
    12
  );
  hull(
    [
      [-9.78, 0, -2.55, 0.49, 0.49],
      [-1.3, 0, -2.42, 1.72, 1.11],
      [10.81, 0, -1.74, 1.07, 0.74],
    ],
    dark
  );
  for (let i = 0; i < 14; i++) {
    const z = -7.52 + 1.39 * i,
      y = 2.42 + 0.66 * Math.sin(((i + 1) * Math.PI) / 15);
    hull(
      [
        [z - 0.46, 0, y - 0.37, 1.17, 0.39],
        [z, 0, y - 0.33, 1.36, 0.63],
        [z + 0.41, 0, y - 0.33, 1.12, 0.42],
      ],
      i % 3 ? steel : dark
    );
    if (i % 3 === 1)
      hull(
        [
          [z - 0.25, 0, y + 0.29, 0.18, 0.04],
          [z + 0.24, 0, y + 0.29, 0.18, 0.04],
        ],
        green
      );
  }
  for (const engine of anchors.engines) {
    const { x, y, z } = engine.pos.clone().multiplyScalar(1000),
      s = Math.sign(x);
    hull(
      [
        [-16, s * 2.83, -1.27, 0.21, 0.21],
        [-10.7, s * 3.59, -1.35, 1.08, 0.99],
        [-6.86, s * 4.31, -1.43, 1.3, 1.07],
        [-3.64, s * 4.9, -1.26, 0.46, 0.43],
      ],
      dark
    );
    hull(
      [
        [-3.83, s * 4.4, 1.44, 0.26, 0.54],
        [1.68, s * 7.83, 2.38, 0.65, 0.56],
        [7.53, s * 8.96, 2.25, 0.51, 0.48],
        [11.83, s * 9.14, 0.88, 0.09, 0.11],
      ],
      steel
    );
    hull(
      [
        [-3.54, s * 4.7, -1.34, 0.57, 0.47],
        [3.14, s * 7.62, -2.12, 0.64, 0.49],
        [8.8, s * 8.72, -1.29, 0.53, 0.69],
        [12.3, s * 8.61, -0.49, 0.35, 0.22],
      ],
      steel
    );
    for (let j = 0; j < 10; j++) {
      const a = j * 0.61,
        b = (j + 1) * 0.61;
      const coil = (t) => [
        6.84 + 2.38 * Math.sin(t),
        s * (6.7 + 1.2 * Math.cos(t)),
        1.02 - 1.85 * Math.cos(t),
        0.27,
        0.25,
      ];
      hull([coil(a), coil(b)], j % 5 ? green : bronze);
    }
    hull(
      [
        [6.31, s * 5.54, -0.31, 0.71, 0.92],
        [12.63, s * 4.7, y, 1.93, 1.87],
        [z - 0.21, x, y, 1.41, 1.41],
        [z, x, y, 1.32, 1.32],
      ],
      dark,
      16
    );
    hull(
      [
        [z - 0.17, x, y, 1.08, 1.08],
        [z - 0.02, x, y, 0.01, 0.01],
      ],
      green,
      16
    );
  }
  hull(
    [
      [13.37, 0, 0.17, 0.71, 0.89],
      [13.69, 0, 0.17, 0.31, 0.38],
    ],
    honey
  );
  for (const data of [shell, lamps]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(data.colours, 3));
    geo.setIndex(data.index);
    geo.computeVertexNormals();
    const props = { vertexColors: true, side: THREE.DoubleSide };
    const mat =
      data === lamps
        ? new THREE.MeshBasicMaterial(props)
        : new THREE.MeshStandardMaterial({ ...props, metalness: 0.78, roughness: 0.31 });
    group.add(new THREE.Mesh(geo, mat));
  }
  return group;
}
