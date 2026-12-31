import * as THREE from 'three';
import { floor, point, ports, rooms } from './plan.js?v=116';

// Waypoints in room space. Exercise the gaps beside the table and stretcher,
// the shower step, both coolant consoles and the real standing point at the helm.
const routes = {
  cockpit: [
    [0, 1.84],
    [0.91, 1.84],
    [0.91, 2.55],
  ],
  sleeping: [[0, 2.73]],
  galley: [
    [0, 1.26],
    [-0.556, 1.26],
    [-0.556, 2.18],
  ],
  wash: [
    [0, 1.33],
    [-0.83, 1.33],
    [-0.83, 2.65],
  ],
  medical: [
    [0, 0.55],
    [0.59, 0.55],
    [0.59, 2.16],
  ],
  life: [[0, 2.04]],
  workshop: [[0, 2.09]],
  cargo: [[0, 2.68]],
  airlock: [[0, 2.32]],
  engineering: [
    [0, 1.327],
    [1.935, 1.327],
    [1.935, 2.58],
  ],
};

// Called with the actual Walk input and door controllers, both in WebKit
// and in the offline regression. No teleporting through the threshold.
export function exerciseDoors(rig) {
  const { deck, walk } = rig,
    dt = 1 / 60,
    checked = [];
  const verify = (ok, label) => {
    if (!ok) throw new Error(label);
  };
  const step = (moving = false) => {
    walk.pressed.clear();
    if (moving) walk.pressed.add('KeyW');
    rig.update(dt);
    if (walk.state === 'seated') return;
    const box = walk.bodyBox(walk.pos);
    for (const d of deck.doors) {
      for (const s of d.solids) verify(!walk.overlaps(box, s), s.tag + ' touched the player');
    }
    verify(walk.roomAt() && walk.pos.y >= floor - 0.002, 'Left the pressure hull');
  };
  const wait = (s) => {
    for (let i = 0; i < Math.ceil(s / dt); i++) step();
  };
  const go = ({ x, z }) => {
    for (let i = 0; i < 420; i++) {
      const dx = x - walk.pos.x,
        dz = z - walk.pos.z;
      if (Math.hypot(dx, dz) < 0.022) return;
      walk.yaw = Math.atan2(-dx, -dz);
      step(true);
    }
    throw new Error(
      'Route to ' + [x, z] + ' blocked at ' + [walk.pos.x, walk.pos.z].map((v) => v.toFixed(3))
    );
  };
  const visible = () =>
    Array.from(deck.zones)
      .filter(([, zone]) => zone.visible)
      .map(([id]) => id);
  verify(deck.player === walk && deck.doors.length === Object.keys(rooms).length - 1, 'Disconnected doors');
  const saved = {
    mode: rig.mode,
    pos: walk.pos.clone(),
    look: { ...walk.look },
    pressed: new Set(walk.pressed),
    stats: { ...walk.stats },
  };
  const props = ['yaw', 'pitch', 'state', 'seat', 'eyeOffset', 'vy', 'grounded', 'useQueued'];
  for (const key of props) saved[key] = walk[key];
  const motors = deck.doors.map(({ progress, target, clearTime, onMotor }) => ({
    progress,
    target,
    clearTime,
    onMotor,
  }));
  try {
    rig.mode = 'walk';
    walk.useQueued = false;
    walk.look.x = walk.look.y = 0;
    for (const d of deck.doors) d.onMotor = null;
    deck.reset();
    walk.poseStand(point('corridor', [0, 0, -6.4]));
    go(point('corridor', [0, 0, 6.4]));
    verify(
      deck.doors.every((d) => d.progress === 0),
      'Doors opened while passing down the centreline'
    );
    for (const door of deck.doors) {
      const { id, delay } = door.spec,
        route = routes[id];
      const at = ([x, d]) => point(id, [x, 0, -d]);
      const approach = at([0, -1.44]),
        threshold = at([0, 0]);
      go(approach);
      wait(0.1);
      verify(door.progress === 0 && visible().length === 1, id + ' should start closed');
      verify(
        door.solids.every((s) => deck.solids.includes(s)),
        id + ' missing collisions'
      );
      go(threshold);
      wait(delay + 0.7);
      verify(
        door.open && visible().includes(id) && visible().includes('corridor'),
        id + ' occupied threshold'
      );
      for (const p of route) go(at(p));
      wait(delay + 0.76);
      verify(
        walk.roomAt() === id && !door.progress && visible().length === 1 && visible()[0] === id,
        id + ' close from inside'
      );
      if (id === 'wash') verify(walk.pos.y > floor + 0.08, 'Shower step');
      const seatName = { cockpit: 'pilot', sleeping: 'desk', galley: 'mess' }[id];
      if (seatName) {
        const seat = deck.seats[seatName];
        if (seatName === 'mess') go(at([-0.556, 1.414]));
        go(seat.stand);
        walk.useQueued = true;
        step();
        verify(walk.state === 'seated' && walk.seat === seat, 'Sit at ' + seatName);
        walk.useQueued = true;
        step();
        verify(walk.state === 'walk' && walk.roomAt() === id, 'Stand at ' + seatName);
      }
      const back = route.slice(0, -1).reverse();
      for (const p of back) go(at(p));
      if (id === 'engineering') {
        for (const [x, z] of route.slice(1)) go(at([-x, z]));
        for (const [x, z] of back) go(at([-x, z]));
      }
      go(threshold);
      wait(0.46);
      verify(door.open, id + ' open from inside');
      go(approach);
      wait(delay - 0.23);
      verify(door.open && walk.roomAt() === 'corridor', id + ' delay');
      wait(0.33);
      verify(!door.target && door.progress > 0 && door.progress < 1, id + ' closing');
      go(at([0, -0.875]));
      verify(door.target === 1 && door.progress > 0, id + ' reverse in motion');
      wait(0.68);
      verify(door.open, id + ' re-open');
      go(approach);
      wait(delay + 0.76);
      verify(
        !door.progress && visible().length === 1 && visible()[0] === 'corridor',
        id + ' close from passage'
      );
      checked.push(id);
    }
    return { pass: true, checked, collisionFree: true, bothSides: true, reversal: true, helm: true };
  } finally {
    for (const key of props) walk[key] = saved[key];
    walk.pos.copy(saved.pos);
    Object.assign(walk.look, saved.look);
    walk.pressed.clear();
    for (const key of saved.pressed) walk.pressed.add(key);
    walk.stats = saved.stats;
    deck.doors.forEach((d, i) => {
      Object.assign(d, motors[i]);
      d.pose();
    });
    deck.syncDoors();
    rig.mode = saved.mode;
    walk.applyCamera();
    walk.updateHint();
    rig.update(0);
  }
}

export function probeWindows(group) {
  group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  ray.far = 2;
  return ports.map((p) => {
    const up = new THREE.Vector3(0, 1, 0),
      side = new THREE.Vector3().crossVectors(up, p.normal);
    const start = p.center.clone().addScaledVector(p.normal, -0.28);
    for (const [a, b] of [
      [0, 0],
      [0.78, 0],
      [-0.78, 0],
      [0, 0.78],
      [0, -0.78],
    ]) {
      ray.set(
        start
          .clone()
          .addScaledVector(side, a * p.radius)
          .addScaledVector(up, b * p.radius),
        p.normal
      );
      const hit = ray.intersectObject(group, true)[0];
      if (hit) return { name: p.name, clear: false, blockedBy: hit.object.name };
    }
    return { name: p.name, clear: true };
  });
}

export function createSelfTests({ rig, stage, shipView, tick }) {
  const ready = async () => {
    if (!rig.boarded) rig.board();
    await rig.ready;
    if (!rig.deck.loaded) throw rig.deck.error;
  };
  async function doorTest() {
    await ready();
    return exerciseDoors(rig);
  }
  async function windowTest() {
    await ready();
    rig.update(0);
    const ports = probeWindows(rig.deck.group);
    const expected = rig.camera.position
      .clone()
      .multiplyScalar(0.001)
      .applyQuaternion(shipView.quat)
      .add(shipView.grp.position);
    const poseError = stage.camera.position.distanceTo(expected);
    const quaternionError =
      1 - Math.abs(stage.camera.quaternion.dot(shipView.quat.clone().multiply(rig.camera.quaternion)));
    const pass =
      ports.every((p) => p.clear) &&
      poseError < 1e-8 &&
      quaternionError < 1e-8 &&
      stage.composer.passes[1] === rig.pass &&
      rig.pass.clearDepth &&
      !rig.pass.clear &&
      rig.scene.background === null;
    return {
      pass,
      ports,
      poseError,
      quaternionError,
      realSpaceScene: stage.composer.passes[0].scene === stage.scene,
      rooms: Object.keys(rig.deck.rooms),
    };
  }
  async function budget() {
    await ready();
    const maps = new Set();
    const visibleRooms = [],
      visible = { triangles: 0, batches: 0 };
    for (const [id, part] of rig.deck.zones) if (part.visible) visibleRooms.push(id);
    rig.deck.group.traverseVisible((mesh) => {
      if (!mesh.isMesh) return;
      visible.batches++;
      visible.triangles +=
        ((mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) *
          (mesh.isInstancedMesh ? mesh.count : 1)) /
        3;
    });
    let coated = 0;
    rig.deck.group.traverse((o) => {
      if (o.isMesh && o.material.defines?.WEATHERED !== undefined) {
        coated++;
        if (o.material.patina) maps.add(o.material.patina);
      }
    });
    return {
      rooms: Object.keys(rig.deck.rooms),
      visibleRooms,
      visible,
      triangles: rig.deck.triangles,
      drawBatches: rig.deck.drawBatches,
      materials: rig.deck.materials,
      assetTextures: rig.deck.textures,
      coated,
      sharedPatinaMap: maps.size === 1 && !!maps.values().next().value?.isDataTexture,
      pointLights: rig.scene.children.filter((n) => n.isPointLight).length,
      lights: rig.scene.children.filter((n) => n.isLight).length,
    };
  }
  async function lightingTest() {
    await ready();
    rig.update(0);
    tick(performance.now());
    const sun = rig.lighting.sun,
      shadow = sun.shadow;
    if (!sun.visible) return { pass: false, error: 'Use a sunlit attitude for the shadow comparison' };
    rig.deck.group.updateMatrixWorld(true);
    const direction = sun.position.clone().sub(sun.target.position).normalize();
    const ray = new THREE.Raycaster(),
      pixel = new Uint8Array(4),
      samples = [];
    // Compare the rendered Sun depth with actual mesh intersections, in the
    // clear central air volume. This verifies the map used by the light shafts.
    const casters = [];
    rig.deck.group.traverseVisible((o) => {
      if (o.isMesh && o.castShadow) casters.push(o);
    });
    for (const x of [-1.4, 0, 1.4])
      for (const y of [0.11, 0.68, 1.34])
        for (const z of [-8.94, -9.64, -10.65, -11.55]) {
          const point = new THREE.Vector3(x, y, z),
            p = point.clone().applyMatrix4(shadow.matrix);
          if (p.x <= 0 || p.x >= 1 || p.y <= 0 || p.y >= 1) continue;
          stage.renderer.readRenderTargetPixels(
            shadow.map,
            Math.floor(p.x * shadow.mapSize.x),
            Math.floor(p.y * shadow.mapSize.y),
            1,
            1,
            pixel
          );
          const depth = pixel[0] / 256 + pixel[1] / 65536 + pixel[2] / 16777216 + pixel[3] / (255 * 16777216);
          const gpuLit = p.z <= depth + 0.0001;
          ray.set(point, direction);
          ray.near = 0.01;
          ray.far = shadow.camera.far;
          const meshLit = ray.intersectObjects(casters, false).length === 0;
          samples.push({ point: [x, y, z], gpuLit, meshLit });
        }
    const matches = samples.filter((p) => p.gpuLit === p.meshLit).length;
    const lit = samples.filter((p) => p.meshLit).length,
      blocked = samples.length - lit;
    const localLights = rig.lighting.practicals.filter((l) => l.intensity > 0);
    const litByRoom =
      localLights.length > 0 &&
      localLights.every((l) =>
        rig.deck.lamps.some(
          (source) =>
            rig.deck.zones.get(source.room).visible &&
            source.position.equals(l.position) &&
            source.watts >= l.intensity
        )
      );
    const depthBuffers = [stage.composer.renderTarget1, stage.composer.renderTarget2].every(
      (t) => t.depthTexture?.isDepthTexture
    );
    const ambient = rig.lighting.ambient.intensity;
    const faintFill =
      ambient > 0 && ambient < sun.intensity * 0.1 && rig.lighting.ambient.parent === rig.scene;
    const pass =
      matches / samples.length >= 0.95 &&
      lit > 0 &&
      blocked > 0 &&
      depthBuffers &&
      litByRoom &&
      rig.scene.environment === null &&
      stage.composer.passes[2] === rig.sunbeams &&
      faintFill;
    return {
      pass,
      samples: samples.length,
      matches,
      lit,
      blocked,
      mismatches: samples.filter((p) => p.gpuLit !== p.meshLit),
      shadowSize: shadow.mapSize.toArray(),
      litByRoom,
      depthBuffers,
      ambient,
      faintFill,
    };
  }
  async function perf(frames = 45) {
    await ready();
    const gl = stage.renderer.getContext(),
      sample = new Uint8Array(4),
      times = [];
    for (let i = 0; i < frames + 6; i++) {
      const start = performance.now();
      tick(start);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample);
      if (i >= 6) times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    return {
      mode: document.hidden
        ? 'synchronous GPU-completed frames (hidden WebKit)'
        : 'synchronous GPU-completed frames',
      frames,
      meanMs: +mean.toFixed(2),
      p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(2),
      equivalentFps: +(1000 / mean).toFixed(1),
      width: gl.drawingBufferWidth,
      height: gl.drawingBufferHeight,
    };
  }
  return { doorTest, windowTest, lightingTest, budget, perf };
}
