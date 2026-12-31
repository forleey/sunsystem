// Live location viewer. Same materials, geometry, moving parts, planet shaders,
// cabin rig and post-processing as flight. Only the camera is different.
import { keyCode } from './keys.js?v=116';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStage, makeSky, toRender } from './scene.js?v=116';
import { ANDROMEDA } from './data.js?v=116';
import { Sim } from './physics.js?v=116';
import { SystemView } from './bodies3d.js?v=116';
import { ShipView } from './ship3d.js?v=116';
import { Craft, initEnvironment } from './models.js?v=116';
import { Fleet } from './fleet.js?v=116';
import { DeckTour } from './interior/tour.js?v=116';
import { InteriorRig } from './interior/rig.js?v=116';
import { CABIN } from './interior/cabin_layout.js?v=116';
import { places, cabins, enemies, cabinPlace } from './locations.js?v=116';
import { landmarks, positionDetail } from './landmarks.js?v=116';
import { Rendezvous } from './rendezvous.js?v=116';
import { planetAngle, frameDistance, stationAngle, galaxyAngle } from './framing.js?v=116';

const get = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const pick = get('places');
for (const [label, filter] of [
  [
    'Vesper und Innenräume',
    ([id, , category]) => id === 'vesper' || category === 'An Bord' || category === 'Vesper',
  ],
  [
    'Stationen und Städte',
    ([id, , category, size]) =>
      category !== 'Sol' &&
      category !== 'An Bord' &&
      !size &&
      !['drives', 'bow', 'rings', 'Andromeda', 'jump', 'ice', 'nadir'].includes(id),
  ],
  [
    'Sonnensystem und Galaxien',
    ([id, , category]) =>
      category === 'Sol' || id === 'rings' || id === 'ice' || id === 'nadir' || id === 'Andromeda',
  ],
  ['Andere Schiffe', ([id, , , size]) => size && id !== 'vesper'],
]) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const [id, name] of places.filter(filter)) group.append(new Option(name, id));
  pick.append(group);
}
const settings = new URLSearchParams(location.search);
let saved;
try {
  saved = JSON.parse(sessionStorage.getItem('starblazerPreview') || 'null');
} catch {}
const stage = createStage(get('scene')),
  { renderer, scene, camera } = stage;
const sky = makeSky(scene, renderer);
const sim = new Sim(),
  system = new SystemView(scene, sim, renderer),
  fleet = new Fleet(scene, sim, sky);
const galaxy = { pos: sim.bodies[0].pos.clone() };
const shipView = new ShipView(scene, sim);
const tether = new Rendezvous(sim, fleet, shipView);
const rig = new InteriorRig({ stage, shipView, sim, getFocus: () => 'Starship', setFocus: () => {} });
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !reduce.matches;
controls.enablePan = false;
controls.autoRotateSpeed = 0.48;
controls.dampingFactor = 0.078;
controls.zoomSpeed = 0.65;
renderer.toneMappingExposure = 1.18;
for (const [k, v] of Object.entries({ uVig: 1.35, uCon: 1.11, uSat: 1.06, uGrain: 0.53 }))
  stage.film.uniforms[k].value = v;
initEnvironment(renderer, scene);
const craft = new Map();
const empty = new Set(),
  forward = new THREE.Vector3(),
  lookAt = new THREE.Matrix4();
let index,
  focus,
  station,
  model,
  turn,
  elapsed = 0,
  tour,
  dt0 = 0,
  stamp = 0;
let guide = null;
let manual = false,
  resizeScale = 1,
  inTransit = false;
function scaleToViewport() {
  return Math.min(camera.aspect, 1);
}
const up = new THREE.Vector3(0, 1, 0),
  origin = new THREE.Vector3();
function save() {
  try {
    sessionStorage.setItem(
      'starblazerPreview',
      JSON.stringify({
        id: places[index][0],
        tour,
        tourQuery: settings.get('tour'),
        turn,
        manual,
        pos: camera.position.toArray(),
        when: Date.now(),
        elapsed,
        deck: CABIN.revision,
        guide: guide?.save(),
        seat: rig.boarded ? rig.walk.seat?.name : null,
        pose: rig.boarded ? [rig.walk.pos.toArray(), rig.walk.yaw, rig.walk.pitch] : null,
      })
    );
  } catch {}
}
function tourLabel(aboard) {
  const vehicle = aboard && !reduce.matches ? 'Rundgang' : 'Rundflug';
  const button = get('tour');
  button.setAttribute('aria-pressed', String(tour));
  button.textContent = tour ? 'Pause' : vehicle;
  button.setAttribute(
    'aria-label',
    tour ? 'Pause für den ' + vehicle : vehicle + (guide ? ' fortsetzen' : ' starten')
  );
}
function setTour(active) {
  tour = active;
  tourLabel(rig.boarded);
  if (active) {
    elapsed = 0;
    turn = !reduce.matches;
    if (rig.boarded && !reduce.matches && !guide) {
      const id = places[index][0];
      rig.setPose(id);
      guide = new DeckTour(id);
    }
  }
}
function stop() {
  guide = null;
  turn = false;
  if (tour) setTour(false);
  else tourLabel(rig.boarded);
}
function toggleTour() {
  if (tour) turn = false;
  setTour(!tour);
  save();
}
function show(which, restore = false) {
  // Consume residual orbit damping on the outgoing camera. Carrying a drag
  // into another location can move an indoor or close-up pose on its own.
  if (controls.enabled && index !== undefined) {
    controls.autoRotate = controls.enableDamping = false;
    controls.update();
  }
  controls.enableDamping = !reduce.matches;
  if (rig.boarded) rig.leave();
  if (tether.target) {
    tether.release();
    sim.resetShip();
    shipView.resetMotion();
  }
  if (inTransit) {
    shipView.warp.transition('idle');
    shipView.resetMotion();
    sim.resetShip();
  }
  manual = false;
  resizeScale = scaleToViewport();
  if (model) model.visible = false;
  index = (which + places.length) % places.length;
  const [id, name, category, size, angle] = places[index];
  inTransit = id === 'jump';
  const closeup = landmarks[id];
  const asset = closeup?.asset || id;
  const aboard = cabins.has(id);
  const resume = restore && saved.deck === CABIN.revision ? saved.guide : null;
  guide = aboard && !reduce.matches && (tour || resume) ? new DeckTour(id, resume) : null;
  tourLabel(aboard);
  const launch = get('enter');
  launch.href = './?place=' + encodeURIComponent(id);
  const action = aboard
    ? 'Einsteigen'
    : enemies.has(id)
      ? 'Kampf starten'
      : id === 'jump'
        ? 'Sprung starten'
        : 'Hier spielen';
  launch.textContent = action;
  launch.setAttribute('aria-label', action + ' · ' + name);
  pick.value = id;
  get('place').textContent = name;
  get('meta').textContent = category;
  get('full-hint').textContent = aboard
    ? 'WASD gehen · IJKL oder ziehen zum Umsehen · E sitzen'
    : 'Drehen mit WASD oder durch Ziehen · Zoomen mit ↑ ↓ oder Mausrad';
  get('short-hint').textContent = aboard
    ? 'Ziehen zum Umsehen'
    : 'Ziehen zum Drehen · Mit zwei Fingern zoomen';
  get('error').hidden = true;
  elapsed = 0;
  turn = tour && !reduce.matches;
  model = null;
  station = fleet.objects.find((o) => o.grp.asset === asset && o.kind !== 'ship');
  const body = sim.body(asset);
  focus = station || body || sim.ship;
  controls.enabled = !aboard;
  controls.autoRotate = false;
  controls.target.set(0, 0, 0);
  camera.up.set(0, 1, 0);
  camera.fov = 42;
  camera.near = aboard ? 0.00008 : 0.00024;
  camera.updateProjectionMatrix();
  shipView.grp.position.set(0, 0, 0);
  shipView.grp.visible = asset === 'vesper' || aboard || inTransit;
  shipView.quat.identity();
  const direction = new THREE.Vector3();
  let radius = size;
  let ready;
  if (inTransit) {
    ready = shipView.ready;
    radius = 0.016;
    direction.copy(system.andromedaPos).normalize().negate();
    shipView.quat.setFromRotationMatrix(lookAt.lookAt(direction, origin, up));
    shipView.warp.transition('cruise');
    shipView.warp.update(0.001);
    camera.fov = 55;
    camera.updateProjectionMatrix();
  } else if (id === 'berth') {
    camera.fov = 54;
    camera.updateProjectionMatrix();
    const home = fleet.byName.get('Spacedock One');
    tether.follow(home);
    tether.dock(true);
    tether.update(0);
    shipView.grp.visible = true;
    direction.set(-0.13, 0.29, 1).applyQuaternion(home.attitude);
    radius = 0.016;
    ready = Promise.all([home.grp.load(), fleet.bay.load(), shipView.ready]).then((items) =>
      items.every((i) => i && i.loaded !== false)
    );
  } else if (id === 'ice') {
    system.ice.align(sim);
    tether.follow(system.ice);
    shipView.grp.visible = true;
    ready = shipView.ready;
    radius = 0.016;
    camera.fov = 55;
    camera.updateProjectionMatrix();
    direction.set(0, 0.12, 1).applyQuaternion(shipView.quat);
  } else if (aboard) {
    const b = sim.body('Earth').pos,
      p = sim.ship.pos;
    toRender({ x: b.x - p.x, y: b.y - p.y, z: b.z - p.z }, forward).normalize();
    shipView.quat.setFromRotationMatrix(lookAt.lookAt(origin, forward, up));
    rig.board();
    rig.setPose(id);
    // Keep the cursor available for the location selector.
    rig.walk.detach();
    ready = rig.ready;
  } else if (id === 'Andromeda') {
    focus = galaxy;
    radius = ANDROMEDA.radius;
    galaxyAngle(system, direction);
  } else if (station) {
    radius = station.radiusKm;
    stationAngle(station, direction);
    ready = station.grp.load();
  } else if (body) {
    radius = body.def?.rings?.[1] || body.r;
    planetAngle(body, sim.bodies[0], direction);
  } else {
    direction.fromArray(angle || [1, 0.5, 1]);
    radius = size || 0.016;
    if (asset !== 'vesper') {
      if (!craft.has(id)) {
        const c = new Craft(id, 0.001);
        craft.set(id, c);
        scene.add(c);
      }
      model = craft.get(id);
      ready = model.load();
    } else ready = shipView.ready;
  }
  if (ready)
    ready.then((result) => {
      if (document.hidden && pick.value === id) draw(performance.now(), true);
      if (pick.value === id && (result === false || result?.loaded === false || result?.error)) {
        get('error').textContent = 'Modell konnte nicht geladen werden.';
        get('error').hidden = false;
      }
    });
  if (!aboard) {
    controls.minDistance = body ? body.r * 1.055 : radius * (station ? 0.38 : 0.74);
    controls.maxDistance = radius * 30;
    camera.position
      .copy(direction)
      .normalize()
      .multiplyScalar(
        frameDistance(
          camera,
          radius,
          size || focus === galaxy
            ? 0.981
            : id === 'Saturn'
              ? 0.94
              : station
                ? id === 'nadir'
                  ? 0.797
                  : 0.785
                : 0.73
        )
      );
    if (id === 'berth') {
      camera.position
        .copy(direction)
        .normalize()
        .multiplyScalar(0.041 * Math.max(1, 0.8 / camera.aspect));
      controls.minDistance = 0.021;
      controls.maxDistance = 0.122;
    }
    if (id === 'ice') {
      camera.up.copy(system.ice.normal);
      controls.target.set(0, 0.004, 0).applyQuaternion(shipView.quat);
      camera.position
        .set(0.014, 0.011, 0.058)
        .multiplyScalar(Math.max(1, 0.81 / camera.aspect))
        .applyQuaternion(shipView.quat)
        .add(controls.target);
    }
    if (inTransit) {
      controls.target.set(0, 0.009, 0).applyQuaternion(shipView.quat);
      camera.position
        .set(0.002, 0.003, 0.057)
        .multiplyScalar(Math.max(1, 0.8 / camera.aspect))
        .applyQuaternion(shipView.quat)
        .add(controls.target);
    }
    if (closeup) positionDetail(controls, camera, closeup, station, body);
    controls.autoRotateSpeed = closeup ? 0.18 : id === 'lattice' ? -0.16 : 0.38;
    if (restore && saved.pos) camera.position.fromArray(saved.pos);
    controls.update();
  } else if (restore && saved.pose && saved.deck === CABIN.revision) {
    const [p, yaw, pitch] = saved.pose;
    rig.walk.poseStand(new THREE.Vector3().fromArray(p), yaw, pitch);
    if (saved.seat && Object.hasOwn(rig.deck.seats, saved.seat)) {
      rig.walk.poseSeat(saved.seat);
      rig.walk.yaw = yaw;
      rig.walk.pitch = pitch;
      rig.walk.applyCamera();
    }
    for (const door of rig.deck.doors) {
      if (door.occupied(rig.walk.pos)) {
        door.progress = 1;
        door.target = 1;
        door.pose();
      }
    }
    rig.deck.syncDoors();
  }
  if (restore) {
    manual = !!saved.manual;
    turn = saved.turn;
    elapsed = saved.elapsed || 0;
  }
  history.replaceState(null, '', '#' + id);
  save();
}
const start =
  location.hash === '#main'
    ? saved?.id || 'vesper'
    : location.hash.slice(1) || settings.get('place') || 'vesper';
const restore =
  saved?.id === start &&
  (saved.tourQuery ?? null) === settings.get('tour') &&
  Date.now() - saved.when < 60000 &&
  !settings.has('reset');
setTour(
  restore
    ? saved.tour
    : !reduce.matches && (settings.get('tour') === 'on' || (settings.get('tour') !== 'off' && !location.hash))
);
show(
  Math.max(
    0,
    places.findIndex((p) => p[0] === start)
  ),
  restore
);
function change(delta) {
  stop();
  show(index + delta);
}
get('enter').addEventListener('click', () => {
  stop();
  save();
});
get('prev').onclick = () => change(-1);
get('next').onclick = () => change(1);
pick.onchange = () => {
  stop();
  show(places.findIndex((p) => p[0] === pick.value));
};
window.addEventListener('hashchange', () => {
  const i = places.findIndex((p) => p[0] === location.hash.slice(1));
  if (i >= 0 && i !== index) {
    stop();
    show(i);
  }
});
pick.onpointerdown = stop;
get('tour').onclick = toggleTour;
controls.addEventListener('start', () => {
  manual = true;
  stop();
});
stage.onResize.push(() => {
  if (!manual && !rig.boarded)
    camera.position
      .sub(controls.target)
      .multiplyScalar(resizeScale / scaleToViewport())
      .add(controls.target);
  resizeScale = scaleToViewport();
});
const canvas = renderer.domElement;
let drag;
canvas.addEventListener('pointerdown', (e) => {
  stop();
  get('main').focus({ preventScroll: true });
  if (rig.boarded) {
    drag = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (rig.boarded && drag) {
    rig.walk.yaw -= (e.clientX - drag[0]) * 0.004;
    rig.walk.pitch = Math.max(-1.5, Math.min(1.5, rig.walk.pitch - (e.clientY - drag[1]) * 0.004));
    rig.walk.applyCamera();
    drag = [e.clientX, e.clientY];
  }
});
canvas.addEventListener('lostpointercapture', () => {
  drag = null;
});

// Operate the camera without a pointer. Orbit about the local up vector,
// including in Saturn's inclined ring plane. Keep the same limits as a drag.
const orbitOffset = new THREE.Vector3();
const vertical = new THREE.Quaternion();
const polar = new THREE.Spherical();
function moveCamera(code) {
  if (code === 'Digit0') {
    stop();
    show(index);
    return true;
  }
  if (rig.boarded) {
    if (!/^Key[IJKL]$/.test(code)) return false;
    stop();
    const walk = rig.walk;
    walk.yaw += code === 'KeyJ' ? 0.095 : code === 'KeyL' ? -0.095 : 0;
    const dy = code === 'KeyI' ? 0.078 : code === 'KeyK' ? -0.078 : 0;
    walk.pitch = THREE.MathUtils.clamp(walk.pitch + dy, -1.5, 1.5);
    walk.applyCamera();
    return true;
  }
  if (!/^Key[WASD]$/.test(code) && !['ArrowUp', 'ArrowDown'].includes(code)) return false;
  manual = true;
  stop();
  controls.autoRotate = false;
  vertical.setFromUnitVectors(camera.up, up);
  orbitOffset.copy(camera.position).sub(controls.target).applyQuaternion(vertical);
  polar.setFromVector3(orbitOffset);
  if (code === 'ArrowUp') polar.radius /= 1.125;
  if (code === 'ArrowDown') polar.radius *= 1.125;
  if (code === 'KeyA') polar.theta -= 0.095;
  if (code === 'KeyD') polar.theta += 0.095;
  if (code === 'KeyW') polar.phi -= 0.078;
  if (code === 'KeyS') polar.phi += 0.078;
  polar.makeSafe();
  camera.position.setFromSpherical(polar).applyQuaternion(vertical.invert()).add(controls.target);
  controls.update();
  return true;
}
window.addEventListener('keydown', (e) => {
  const code = keyCode(e);
  if (e.target === pick || e.altKey || e.metaKey || e.ctrlKey) return;
  if (moveCamera(code)) {
    e.preventDefault();
    return;
  }
  if (code === 'ArrowRight' || code === 'ArrowLeft') {
    e.preventDefault();
    change(code === 'ArrowRight' ? 1 : -1);
  }
  if (code === 'Space' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    toggleTour();
  }
  if (rig.boarded && /^Key[WASDE]$/.test(code)) {
    stop();
    rig.walk.onKey(e);
  }
});
window.addEventListener('keyup', (e) => {
  if (rig.boarded) rig.walk.onKey(e);
});
window.addEventListener('blur', () => rig.walk?.pressed.clear());
window.addEventListener('beforepreview', save);
window.addEventListener('pagehide', save);
reduce.addEventListener('change', () => {
  if (reduce.matches) stop();
  else tourLabel(rig.boarded);
});
function draw(now, once = false) {
  if (!once) requestAnimationFrame(draw);
  const dt = dt0 ? Math.max(0, Math.min(0.24, (now - dt0) / 1000)) : 0;
  dt0 = now;
  if (document.hidden && !once) return;
  elapsed += dt;
  if (tour && (guide ? guide.done : elapsed > 13)) show(index + 1);
  sim.step(dt, !tether.target && !inTransit);
  fleet.tick(sim.time);
  system.ice.tick(sim.time);
  tether.update(dt);
  if (inTransit) {
    // Sample the final leg from 9.1 to 2.3 galaxy radii out. The floating
    // origin stays on Vesper while the field and destination approach it.
    const leg = reduce.matches ? 0.65 : THREE.MathUtils.smoothstep(elapsed, 0, 13);
    const f = 1 - ((9.1 - 6.8 * leg) * ANDROMEDA.radius) / ANDROMEDA.dist;
    const p = system.andromedaPos;
    sim.ship.pos.set(p.x, -p.z, p.y).scale(f).add(sim.bodies[0].pos);
  }
  if (focus === galaxy) {
    const p = system.andromedaPos;
    galaxy.pos.set(p.x, -p.z, p.y).add(sim.bodies[0].pos);
  }
  fleet.place(focus.pos, sim.time, reduce.matches ? 0 : dt);
  model?.present(true, reduce.matches ? 0 : sim.time);
  if (rig.boarded) {
    const input = tour && guide && rig.deck.loaded ? guide.drive(rig.walk, dt) : undefined;
    rig.update(dt, 0, input);
    const hint = get('full-hint'),
      prompt = rig.walk.prompt();
    const help =
      rig.walk.state === 'seated'
        ? 'IJKL oder ziehen zum Umsehen · E aufstehen'
        : 'WASD gehen · IJKL oder ziehen zum Umsehen' + (prompt ? ' · E sitzen' : '');
    if (hint.textContent !== help) hint.textContent = help;
    // Walk through a hatch without resetting the camera. The label and
    // launch link must follow the actual room, including on a live reload.
    const room = rig.walk.roomAt(),
      here = cabinPlace(room);
    if (room && here !== places[index][0] && cabins.has(here)) {
      index = places.findIndex(([id]) => id === here);
      pick.value = here;
      const name = places[index][1];
      get('place').textContent = name;
      get('enter').href = './?place=' + encodeURIComponent(here);
      get('enter').setAttribute('aria-label', 'Einsteigen · ' + name);
      history.replaceState(null, '', '#' + here);
    }
  } else {
    if (inTransit) shipView.place(focus.pos, reduce.matches ? 0 : dt);
    else if (tether.target) shipView.place(focus.pos, dt, tether.shelter);
    else if (shipView.grp.visible) shipView.update(focus.pos, camera, dt, empty, 0.05);
    controls.autoRotate = turn && !tether.target && !inTransit;
    controls.update(dt);
  }
  system.update(focus.pos, camera, 1, false, reduce.matches ? 0 : dt);
  stage.film.uniforms.uTime.value = reduce.matches ? 0 : now * 0.001;
  stage.composer.render(dt);
  if (now - stamp > 1200) {
    stamp = now;
    save();
  }
}
window.__preview = {
  stage,
  sim,
  system,
  fleet,
  rig,
  shipView,
  get current() {
    return places[index][0];
  },
};
THREE.DefaultLoadingManager.onLoad = () =>
  queueMicrotask(() => {
    if (document.hidden) draw(dt0, true);
  });
draw(performance.now(), true);
requestAnimationFrame(draw);
