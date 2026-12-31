import { keyCode } from './keys.js?v=116';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStage, makeSky } from './scene.js?v=116';
import { Sim, V3 } from './physics.js?v=116';
import { SystemView } from './bodies3d.js?v=116';
import { ShipView } from './ship3d.js?v=116';
import { UI } from './ui.js?v=116';
import { ANDROMEDA, SHIP, G_ACC, G0, fmtKm } from './data.js?v=116';
import { Fleet } from './fleet.js?v=116';
import { Music, renderTest } from './music.js?v=116';
import { armShine } from './shine.js?v=116';
import { initEnvironment } from './models.js?v=116';
import { Combat } from './combat.js?v=116';
import { Sfx } from './sfx.js?v=116';
import { Editor } from './editor.js?v=116';
import { InteriorRig } from './interior/rig.js?v=116';
import { createSelfTests } from './interior/selftest.js?v=116';
import { InteriorSound } from './interior/sound.js?v=116';
import {
  titlePose,
  chasePose,
  frameDistance,
  planetAngle,
  stationAngle,
  galaxyAngle,
  arrivalOffset,
  formationAngle,
} from './framing.js?v=116';
import { Rendezvous } from './rendezvous.js?v=116';
import { destination as tourDestination } from './locations.js?v=116';
import { positionDetail } from './landmarks.js?v=116';
import { Navigation } from './navigation.js?v=116';

const stage = createStage(document.getElementById('app'));
const sky = makeSky(stage.scene, stage.renderer);
initEnvironment(stage.renderer, stage.scene);

const sim = new Sim();
const system = new SystemView(stage.scene, sim, stage.renderer);
const shipView = new ShipView(stage.scene, sim);
const fleet = new Fleet(stage.scene, sim, sky);

// Andromeda center & approach point in the physics (ecliptic) frame
const aDir = new V3(
  Math.cos(ANDROMEDA.eclLat) * Math.cos(ANDROMEDA.eclLon),
  Math.cos(ANDROMEDA.eclLat) * Math.sin(ANDROMEDA.eclLon),
  Math.sin(ANDROMEDA.eclLat)
);
const andromedaPos = aDir.clone().scale(ANDROMEDA.dist);
const andromedaStop = aDir.clone().scale(ANDROMEDA.dist - 1.45 * ANDROMEDA.radius);

const controls = new OrbitControls(stage.camera, stage.renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxDistance = 5.5e19;

const $ = (id) => document.getElementById(id);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const tether = new Rendezvous(sim, fleet, shipView);
const ice = system.ice;
const targetObject = (name) => (name === ice.name ? ice : fleet.byName.get(name));
const home = fleet.byName.get('Spacedock One');
const keys = new Set();
const emptyKeys = new Set();
const reticleEl = $('reticle');
const retV = new THREE.Vector3();
const chaseQuat = new THREE.Quaternion();
const bearing = new THREE.Vector3(),
  jumpAttitude = new THREE.Quaternion();
const jumpMatrix = new THREE.Matrix4(),
  jumpUp = new THREE.Vector3(0, 1, 0),
  origin = new THREE.Vector3();
let mode = 'title',
  orbit = false,
  arrival = 0;
let chaseDist = 0.058,
  chaseEl = 0.325;
let focusName = 'Starship',
  destination = null;
let chaseDragY = null,
  steering = false;
const steerRot = new THREE.Quaternion(),
  steerAxis = new THREE.Vector3();
const canvas = stage.renderer.domElement;

function startArrival() {
  arrival = motion.matches ? 0 : 1;
  shipView.resetMotion();
  chaseQuat.copy(shipView.quat);
}
function stopInput() {
  keys.clear();
  combat.stopInput();
  chaseDragY = null;
  steering = false;
  if (document.pointerLockElement === canvas) document.exitPointerLock?.();
}
function canSteer() {
  return mode !== 'title' && focusName === 'Starship' && !rig.boarded && !orbit && !nav.open && !tether.guided;
}
canvas.addEventListener(
  'wheel',
  (e) => {
    if (!canSteer()) return;
    chaseDist = THREE.MathUtils.clamp(chaseDist * Math.exp(e.deltaY * 0.001), 0.033, 0.217);
  },
  { passive: true }
);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'title' && !rig.boarded) $('main').focus({ preventScroll: true });
  if (!canSteer()) return;
  if (e.button === 2) chaseDragY = e.clientY;
  else if (e.button === 0 && !editor.enabled) {
    combat.slew = false;
    steering = true;
    shipView.angVel.setScalar(0);
    canvas.setPointerCapture?.(e.pointerId);
    canvas.requestPointerLock?.()?.catch?.(() => {});
  }
});
window.addEventListener('pointermove', (e) => {
  if (!canSteer()) return;
  if (steering) {
    shipView.quat.multiply(steerRot.setFromAxisAngle(steerAxis.set(0, 1, 0), -e.movementX * 0.0035));
    shipView.quat.multiply(steerRot.setFromAxisAngle(steerAxis.set(1, 0, 0), -e.movementY * 0.0035)).normalize();
  } else if (chaseDragY !== null) {
    chaseEl = THREE.MathUtils.clamp(chaseEl + (e.clientY - chaseDragY) * 0.004, -0.48, 1.24);
    chaseDragY = e.clientY;
  }
});
function releasePointer() {
  chaseDragY = null;
  steering = false;
  if (!rig.boarded && document.pointerLockElement === canvas) document.exitPointerLock?.();
}
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);

function aimShipAt(body) {
  const ship = sim.ship.pos,
    b = body.pos;
  const out = new THREE.Vector3(ship.x - b.x, ship.z - b.z, b.y - ship.y).normalize();
  shipView.quat.setFromRotationMatrix(
    new THREE.Matrix4().lookAt(out, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))
  );
  chaseQuat.copy(shipView.quat);
}
function bootAttitude() {
  aimShipAt(sim.body('Earth'));
}
let editor; // assigned below; the label-click router checks it at call time
const ui = new UI(
  sim,
  (name, beam) => {
    if (editor && editor.enabled) {
      editor.select(name);
      return;
    } // editor mode: click selects
    if (beam) beamToName(name);
    else applyFocus(name);
  },
  [...fleet.objects.map((o) => o.name), ice.name]
);
editor = new Editor({
  stage,
  system,
  fleet,
  shipView,
  ui,
  stopInput,
  getFocus: () => (orbit ? 'Vesper' : focusName),
  inspect: (name, zoom) => (name === 'Starship' ? orbitShip(true, zoom) : applyFocus(name, false, zoom)),
  back: (name) => (name === 'Vesper' ? orbitShip(true) : applyFocus(name, false)),
});
// ship interior (V boards, Esc leaves): a second scene drawn over the space
// render, see js/interior/rig.js. Owns the space camera while boarded.
const rig = new InteriorRig({
  stage,
  shipView,
  sim,
  getFocus: () => focusName,
  setFocus: (n) => applyFocus(n, false),
  hintEl: document.getElementById('hint'),
});
rig.onDeck = (deck) => {
  for (const door of deck.doors) {
    door.onMotor = (opening, progress) => {
      if (!rig.boarded || !deck.loaded) return;
      const offset = new THREE.Vector3().subVectors(door.spec.center, rig.camera.position);
      const distance = offset.length();
      const pan = offset.normalize().dot(new THREE.Vector3().setFromMatrixColumn(rig.camera.matrixWorld, 0));
      const seconds = door.spec.seconds * Math.abs(opening - progress);
      isnd.hatch(door.spec.id, opening, distance, seconds, pan);
    };
  }
};

const nav = new Navigation({
  fleet,
  ice,
  sim,
  stage,
  andromeda: andromedaPos,
  getFocus: () => (orbit ? 'Vesper' : focusName),
  inspect: (name, zoom) => applyFocus(name, false, zoom),
  back: (name) => (name === 'Vesper' ? orbitShip(true) : applyFocus(name, false)),
  go: (name) => (name === 'Andromeda' ? startAndromedaJump() : beamToName(name)),
});

function focusPos(out) {
  if (focusName === 'Starship') return out.copy(sim.ship.pos);
  if (focusName === 'Andromeda') return out.copy(andromedaPos);
  const object = targetObject(focusName) || sim.body(focusName);
  if (object) return out.copy(object.pos);
  applyFocus('Starship', false);
  return out.copy(sim.ship.pos);
}

function terminateJump() {
  shipView.warp.abort();
  apWarp = 1;
  sim.ship.autopilot = null;
  sim.ship.thrustAcc = sim.ship.throttle = sim.ship.lastG = 0;
  sim.ship.braking = false;
  ui.setWarp(1);
}

function enterOrbit(body, eye) {
  const p = body.pos,
    v = body.vel;
  const speed = Math.sqrt((G0 * sim.gMult * body.m) / eye.length());
  const tangent = new THREE.Vector3().crossVectors(jumpUp, eye).setLength(speed);
  sim.placeShip(p.x + eye.x, p.y - eye.z, p.z + eye.y, v.x + tangent.x, v.y - tangent.z, v.z + tangent.y);
}

function beamToName(name) {
  if (rig.boarded || mode === 'title') return;
  if (name === 'Andromeda') {
    startAndromedaJump();
    return;
  }
  const o = targetObject(name),
    b = sim.body(name);
  if ((!o && !b) || o?.combat) return;
  stopInput();
  combat.suspend();
  terminateJump();
  tether.release();
  destination = name;
  if (o) {
    if (o === ice) ice.align(sim);
    tether.follow(o);
  } else {
    enterOrbit(b, arrivalOffset(b, sim.bodies[0]));
    aimShipAt(b);
  }
  applyFocus('Starship', false);
  startArrival();
  if (!motion.matches) shipView.warp.arrive();
  refreshRoute();
}
function applyFocus(name, announce = true, zoom = 1) {
  if (rig.boarded && name !== 'Starship') {
    ui.setFocusSelect(focusName);
    return;
  }
  const fo = targetObject(name),
    b = sim.body(name);
  if (!fo && !b && name !== 'Andromeda' && name !== 'Starship') return;
  focusName = name;
  orbit = false;
  $('b-inspect').setAttribute('aria-pressed', 'false');
  ui.setFocusSelect(name);
  controls.enabled = name !== 'Starship';
  if (name === 'Starship') {
    chaseQuat.copy(shipView.quat);
  } else {
    const camera = stage.camera;
    const direction = new THREE.Vector3();
    const k = b?.name === 'Sun' ? Math.min(60, ui.state.sizeMult) : ui.state.sizeMult;
    let r, min;
    if (b) {
      r = (b.def.rings?.[1] || b.r) * k;
      min = b.r * k * 1.045;
      planetAngle(b, sim.bodies[0], direction);
    } else if (fo === ice) {
      r = ice.radiusKm;
      min = 0.035;
    } else if (fo) {
      r = fo.radiusKm;
      min = r * (fo.kind === 'station' ? 0.375 : 0.76);
      if (fo.attitude) stationAngle(fo, direction);
      else formationAngle(fo, direction);
    } else {
      r = ANDROMEDA.radius;
      min = r * 0.16;
      galaxyAngle(system, direction);
    }
    controls.minDistance = min;
    controls.maxDistance = Math.max(r * 160, 1);
    camera.up.set(0, 1, 0);
    controls.target.set(0, 0, 0);
    const coverage = name === 'Andromeda' ? 0.991 : b?.def.rings ? 0.94 : fo?.kind === 'ship' ? 0.96 : 0.752;
    camera.position
      .copy(direction)
      .normalize()
      .multiplyScalar(frameDistance(camera, r, coverage) * zoom);
    if (fo === ice) ice.frame(controls, camera, zoom);
    camera.lookAt(controls.target);
    controls.update();
  }
  if (announce && name === 'Starship') ui.toast('Flight camera', 1100);
  refreshRoute();
}
$('s-psize').addEventListener('input', () => {
  const body = sim.body(focusName);
  if (!body) return;
  const scale = body.name === 'Sun' ? Math.min(60, ui.state.sizeMult) : ui.state.sizeMult;
  const radius = body.r * scale;
  const ratio = (radius * 1.045) / controls.minDistance;
  controls.minDistance = radius * 1.045;
  controls.maxDistance *= ratio;
  controls.target.multiplyScalar(ratio);
  stage.camera.position.multiplyScalar(ratio);
  controls.update();
});
function orbitShip(on, zoom = 1) {
  applyFocus('Starship', false);
  orbit = on;
  controls.enabled = orbit;
  $('b-inspect').setAttribute('aria-pressed', String(orbit));
  if (on) {
    const c = stage.camera;
    c.up.set(0, 1, 0);
    c.position.set(0.031, 0.019, 0.034).multiplyScalar(zoom).applyQuaternion(shipView.quat);
    controls.target.set(0, 0, 0);
    controls.minDistance = 0.018;
    controls.maxDistance = 1;
    controls.update();
  }
}

function refreshRoute() {
  if (mode === 'title') return;
  const inspect = focusName !== 'Starship';
  const name = inspect ? focusName : destination;
  const active = tether.port;
  const status = $('destination');
  const hidden = (!name && !orbit) || nav.open;
  if (status.hidden !== hidden) status.hidden = hidden;
  if (status.hidden) return;
  const target = name === 'Andromeda' ? andromedaPos : (targetObject(name) || sim.body(name))?.pos;
  const p = sim.ship.pos;
  const dist = target ? fmtKm(Math.hypot(target.x - p.x, target.y - p.y, target.z - p.z)) : '';
  const action = $('b-action');
  const depart = $('b-depart');
  const abort = tether.phase === 'crossing';
  const canLeave = (tether.phase === 'hold' || abort) && !inspect && !orbit;
  if (depart.dataset.abort !== String(abort)) {
    const key = document.createElement('kbd');
    key.textContent = 'X';
    depart.replaceChildren(abort ? 'Abort ' : 'Depart ', key);
    depart.dataset.abort = String(abort);
  }
  if (depart.hidden === canLeave) depart.hidden = !canLeave;
  if ($('b-back').hidden === (inspect || orbit)) $('b-back').hidden = !inspect && !orbit;
  const state = tether.phase;
  let detail = dist,
    button = '',
    label = name;
  if (inspect) {
    detail = 'Inspection · ' + dist;
    button =
      name === 'Andromeda'
        ? 'Jump'
        : name === ice.name
          ? 'Fly here'
          : fleet.byName.has(name)
            ? 'Approach'
            : 'Enter orbit';
  } else if (orbit) {
    label = 'Vesper';
    detail = 'Drag to orbit · Scroll to zoom';
  } else if (tether.gate) {
    if (state === 'hold') {
      detail = 'Andromeda · ' + dist;
      button = 'Traverse';
    } else
      detail =
        (state === 'crossing' ? 'Entering' : 'Reversing') + ' · ' + Math.floor(tether.progress * 100) + '%';
  } else if (active) {
    detail =
      state === 'hold'
        ? (tether.manoeuvring ? 'Local flight · ' : 'Holding · ') + dist
        : state === 'docked'
          ? 'Docked'
          : (state === 'approach' ? 'Docking' : 'Launching') + ' · ' + Math.floor(tether.progress * 100) + '%';
    if (state === 'hold') button = 'Dock';
    if (state === 'docked') button = 'Launch';
  } else if (tether.skimming) detail = 'Skimming · ' + Math.round(tether.local.y * 1000) + ' m above rings';
  else if (tether.target) detail = (tether.manoeuvring ? 'Local flight · ' : 'In formation · ') + dist;
  if ($('location').textContent !== label) $('location').textContent = label;
  if ($('location-detail').textContent !== detail) $('location-detail').textContent = detail;
  if (action.hidden === !!button) action.hidden = !button;
  if (button && action.dataset.label !== button) {
    action.dataset.label = button;
    action.replaceChildren(button + ' ');
    const key = document.createElement('kbd');
    key.textContent = 'K';
    action.append(key);
  }
  const fullName = button + ' K · ' + label;
  if (button && action.getAttribute('aria-label') !== fullName) action.setAttribute('aria-label', fullName);
}

function depart() {
  stopInput();
  if (tether.crossing) {
    if (tether.launch(motion.matches)) sfx.gate('cancel');
    refreshRoute();
    return;
  }
  terminateJump();
  tether.release();
  destination = null;
  ui.toast('Coasting · Hold Space for full thrust');
  refreshRoute();
}

function routeAction() {
  if (rig.boarded || mode === 'title' || nav.open) return;
  if (focusName !== 'Starship') {
    beamToName(focusName);
    return;
  }
  if (tether.gate && !orbit) {
    stopInput();
    if (tether.traverse(motion.matches)) {
      ui.toast('', 0);
      sfx.gate('enter');
    }
    refreshRoute();
    return;
  }
  if (!tether.port || orbit) return;
  stopInput();
  if (tether.phase === 'docked') {
    tether.launch(motion.matches);
    sfx.latch(false);
  } else tether.dock(motion.matches);
  refreshRoute();
}
function toggleChart() {
  if (nav.open) {
    nav.close();
    return;
  }
  if (mode === 'title' || rig.boarded) return;
  stopInput();
  ui.collapse();
  editor.setEnabled(false);
  nav.show(tether.target?.name || destination);
}
function toggleBoard() {
  stopInput();
  ui.collapse();
  editor.setEnabled(false);
  if (orbit) orbitShip(false);
  rig.toggle();
  $('main').focus({ preventScroll: true });
}
$('b-nav').addEventListener('click', toggleChart);
$('b-inspect').addEventListener('click', () => orbitShip(!orbit));
$('b-back').addEventListener('click', () => applyFocus('Starship', false));
$('b-action').addEventListener('click', routeAction);
$('b-depart').addEventListener('click', depart);
for (const id of ['b-board', 'quick-board', 'leave']) $(id).addEventListener('click', toggleBoard);

// label anchors
const anchors = system.entries.map(({ body, grp }) => ({
  name: body.name,
  getPos: () => body.pos,
  get radius() {
    return body.r * grp.scale.x;
  },
}));
anchors.push({ name: 'Starship', cls: 'ship', getPos: () => sim.ship.pos, radius: 0.016 });
anchors.push({ name: 'Andromeda', getPos: () => andromedaPos, radius: ANDROMEDA.radius });
for (const o of fleet.objects) {
  if (o.label) anchors.push({ name: o.name, cls: 'station', getPos: () => o.pos, radius: o.radiusKm });
}
ui.initLabels(anchors);

// ---------- input ----------
const DIGITS = {
  Digit1: 'Sun',
  Digit2: 'Mercury',
  Digit3: 'Venus',
  Digit4: 'Earth',
  Digit5: 'Mars',
  Digit6: 'Jupiter',
  Digit7: 'Saturn',
  Digit8: 'Uranus',
  Digit9: 'Neptune',
  Digit0: 'Pluto',
};

function arriveAtGalaxy(viaGate = false) {
  stopInput();
  tether.release();
  destination = null;
  terminateJump();
  sim.placeShip(andromedaStop.x, andromedaStop.y, andromedaStop.z, 0, 0, 0);
  aimShipAt({ pos: andromedaPos });
  startArrival();
  if (viaGate) {
    arrival = 0;
    if (!motion.matches) shipView.warp.arrive();
    sfx.gate('exit');
  }
  refreshRoute();
  ui.toast('Andromeda · H to return to Earth');
}

function startAndromedaJump() {
  stopInput();
  combat.suspend();
  terminateJump();
  tether.release();
  destination = null;
  sim.ship.autopilot = {
    targetFn: () => andromedaStop,
    accel: SHIP.jumpAccelG * G_ACC,
    arriveR: 6e16,
    arriveV: 2e6,
    label: '→ ANDROMEDA · 100 000 g',
    onDone: () => {
      shipView.warp.end();
      ui.setWarp(1);
      aimShipAt({ pos: andromedaPos });
      startArrival();
      ui.toast('Andromeda · H to return to Earth');
    },
  };
  if (!motion.matches) shipView.warp.begin({ target: 'Andromeda' });
  ui.toast('Course set for Andromeda · X to abort');
  applyFocus('Starship', false);
}
function startHomeJump() {
  stopInput();
  combat.suspend();
  terminateJump();
  tether.release();
  destination = null;
  const earth = sim.body('Earth');
  sim.ship.autopilot = {
    targetFn: () => earth.pos.clone().add(new V3(SHIP.startOrbitR, 0, 0)),
    accel: SHIP.jumpAccelG * G_ACC,
    arriveR: 4000,
    arriveV: 80,
    label: '→ EARTH · 100 000 g',
    onDone: () => {
      shipView.warp.end();
      sim.resetShip();
      bootAttitude();
      ui.setWarp(1);
      startArrival();
      ui.toast('Back in Earth orbit');
    },
  };
  if (!motion.matches) shipView.warp.begin({ target: 'Earth' });
  ui.toast('Course set for Earth · X to abort');
  applyFocus('Starship', false);
}

window.addEventListener('keydown', (e) => {
  const code = keyCode(e);
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (code === 'Escape') {
    if (nav.open) {
      e.preventDefault();
      nav.close();
      return;
    }
    if (rig.boarded) {
      toggleBoard();
      return;
    }
    if (editor.enabled) {
      e.preventDefault();
      editor.setEnabled(false);
      return;
    }
    if (ui.collapse()) return;
    if (mode !== 'title') showTitle();
    return;
  }
  if (editor.enabled) {
    if (code === 'Backquote' && !e.repeat) editor.setEnabled(false);
    return;
  }
  if (e.target.matches('input,select,textarea')) return;
  if (code === 'KeyM' && !e.repeat) {
    setMusic(!musicWanted());
    return;
  }
  if (mode === 'title') return;
  if (code === 'KeyN' && !rig.boarded && !e.repeat) {
    toggleChart();
    return;
  }
  if (nav.open) return;
  if (code === 'KeyV' && !e.repeat) {
    toggleBoard();
    return;
  }
  if (rig.boarded) return;
  if ((code === 'Space' || code === 'Enter') && e.target.matches('button,a')) return;
  if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  if (code === 'Backquote') {
    editor.toggle();
    return;
  }
  if (code === 'KeyK') {
    routeAction();
    return;
  }
  if (code === 'KeyC') {
    orbitShip(!orbit);
    return;
  }
  if (code === 'KeyF') {
    applyFocus('Starship');
    return;
  }
  if (code === 'Space') {
    if (tether.guided) {
      if (tether.phase === 'docked') routeAction();
      return;
    }
    if (sim.ship.autopilot) terminateJump();
    if (orbit || focusName !== 'Starship') applyFocus('Starship', false);
    if (tether.target && !combat.enabled) tether.pulseJets();
    else {
      tether.release();
      destination = null;
    }
    arrival = 0;
    refreshRoute();
  }
  keys.add(code);
  if (code === 'KeyJ') startAndromedaJump();
  if (code === 'KeyH') startHomeJump();
  if (focusName === 'Starship' && !orbit) {
    if (code === 'KeyG') combat.queueShot();
    if (code === 'KeyR') combat.cycleTarget();
    if (code === 'KeyT') combat.firePlayerTorpedo();
  }
  if (code === 'KeyX') {
    if (tether.crossing) {
      depart();
      return;
    }
    if (tether.guided) {
      if (tether.launch(motion.matches)) refreshRoute();
      return;
    }
    depart();
  }
  if (DIGITS[code]) {
    if (e.shiftKey) beamToName(DIGITS[code]);
    else applyFocus(DIGITS[code]);
  }
});
window.addEventListener('keyup', (e) => keys.delete(keyCode(e)));
window.addEventListener('blur', stopInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopInput();
  last = performance.now();
});

// ---------- ambient music (tracks composed via OpenRouter, synthesized live) ----------
// The wish for music is a stored preference, not the live context state: when a
// browser blocks autoplay the wish is still "on" while nothing sounds yet, and
// the start screen says so with #sndHint instead of lying about the setting.
const MUSIC_KEY = 'starblazer.music';
const musicWanted = () => localStorage.getItem(MUSIC_KEY) !== 'off';
const music = new Music((title) => {
  document.getElementById('v-track').textContent = music.enabled ? title : 'off';
  document.getElementById('b-music').textContent = music.enabled ? 'Pause music' : 'Play music';
  const t = document.getElementById('m-music');
  t.classList.toggle('off', !musicWanted());
  t.querySelector('span').textContent = musicWanted() ? 'Music on' : 'Music off';
  t.setAttribute('aria-pressed', String(musicWanted()));
  updSndHint();
});
function setMusic(on) {
  localStorage.setItem(MUSIC_KEY, on ? 'on' : 'off');
  if (on) {
    music.start();
    watchCtx();
  } else if (music.ctx) {
    music.ctx.suspend();
    music.enabled = false;
  }
  music.onTrackChange(music.title);
}
let ctxWatched = false;
function watchCtx() {
  // the context is born on the first start(), whenever that is
  if (ctxWatched || !music.ctx) return;
  music.ctx.addEventListener('statechange', updSndHint);
  ctxWatched = true;
}
function updSndHint() {
  // pulsing "click for sound" only while the wish is blocked
  const hint = document.getElementById('sndHint');
  hint.hidden = !(musicWanted() && music.ctx && music.ctx.state !== 'running');
}
document.getElementById('m-music').addEventListener('click', () => setMusic(!musicWanted()));
document.getElementById('b-music').addEventListener('click', () => setMusic(!music.enabled));
document.getElementById('b-nexttrack').addEventListener('click', () => music.next());
// the page tries to start music right on load (bottom of this file); browsers
// that distrust the site keep the context suspended, so the very first
// interaction anywhere resumes it (autoplay policy)
const musicKickoff = () => {
  window.removeEventListener('pointerdown', musicKickoff, true);
  window.removeEventListener('keydown', musicKickoff, true);
  if (!musicWanted()) return;
  if (!music.ctx) {
    music.start();
    watchCtx();
  } else if (music.enabled && music.ctx.state !== 'running') music.ctx.resume();
  updSndHint();
};
window.addEventListener('pointerdown', musicKickoff, true);
window.addEventListener('keydown', musicKickoff, true);

// ---------- conflict mode (raider waves, lasers, torpedoes, radar) ----------
// (the R/T keydown bindings above resolve these consts at call time)
const sfx = new Sfx(); // shared: weapons (combat) + engine bed (both modes)
const isnd = new InteriorSound({ sfx });
let wasBoarded = false;
const combat = new Combat({
  scene: stage.scene,
  sim,
  fleet,
  shipView,
  ui,
  music,
  sfx,
  onPlayerDeath: () => {
    tether.release();
    destination = null;
    terminateJump();
    sim.resetShip();
    bootAttitude();
    applyFocus('Starship', false);
    startArrival();
    ui.toast('Hull breached — emergency beam-out to Earth orbit', 4200);
  },
});

// ---------- start screen: STARBLAZER mode select ----------
function showTitle() {
  if (nav.open) nav.close();
  if (rig.boarded) rig.leave();
  if (combat.enabled) combat.setEnabled(false);
  if (wasBoarded) {
    isnd.stop();
    wasBoarded = false;
  }
  sfx.engine(0);
  ui.toast('', 0);
  mode = 'title';
  stopInput();
  ui.collapse();
  editor.setEnabled(false);
  tether.release();
  destination = null;
  terminateJump();
  shipView.warp.transition('idle');
  shipView.resetMotion();
  shipView.grp.visible = true;
  shipView.glow = 0;
  applyFocus('Starship', false);
  document.body.classList.add('title');
  music.setTitleActive(true);
  stage.setPixelRatio(1);
}

function startGame(next, firstWarden = false) {
  mode = next;
  document.body.classList.remove('title');
  music.setTitleActive(false);
  stopInput();
  tether.release();
  destination = null;
  stage.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  sim.resetShip();
  fleet.tick(sim.time);
  ice.tick(sim.time);
  bootAttitude();
  applyFocus('Starship', false);
  $('main').focus({ preventScroll: true });
  if (mode === 'explore') {
    const earth = sim.body('Earth');
    sim.beamShipTo('Earth', earth.r + 2440, -1);
    aimShipAt(earth);
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.07, 0.15, -0.19, 'YXZ'));
    shipView.quat.multiply(turn);
    chaseQuat.copy(shipView.quat);
    shipView.resetMotion();
    rig.board();
    rig.setPose('cockpit_wide');
    return;
  }
  if (mode === 'battle') {
    ui.setWarp(1);
    startArrival();
    combat.setEnabled(true, firstWarden);
  } else {
    destination = home.name;
    tether.follow(home);
    startArrival();
    refreshRoute();
  }
}
$('m-free').addEventListener('click', () => startGame('free'));
$('m-battle').addEventListener('click', () => startGame('battle'));
$('m-explore').addEventListener('click', () => startGame('explore'));

// A pointer release returns Space to the helm. Keyboard users keep focus.
document.addEventListener('click', (e) => {
  if (e.detail > 0 && e.target.closest('button') && !nav.open && !editor.enabled && mode !== 'title') {
    $('main').focus({ preventScroll: true });
  }
});

// ---------- HUD helpers ----------
function hudExtra() {
  let best = null,
    bd = Infinity;
  const s = sim.ship;
  for (const b of sim.bodies) {
    const d = Math.hypot(b.pos.x - s.pos.x, b.pos.y - s.pos.y, b.pos.z - s.pos.z) - b.r;
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  const relSpeed = Math.hypot(s.vel.x - best.vel.x, s.vel.y - best.vel.y, s.vel.z - best.vel.z);
  const aD = Math.hypot(andromedaPos.x - s.pos.x, andromedaPos.y - s.pos.y, andromedaPos.z - s.pos.z);
  const nearest = aD < bd ? 'Andromeda core · ' + fmtKm(aD) : best.name + ' · ' + fmtKm(Math.max(0, bd));
  if (s.autopilot || bd > 1e11) return { nearest };
  if (s.drive) return { nearest, relSpeed: s.drive.relative.len() };
  if (tether.target) return { nearest, relName: tether.target.name, relSpeed: tether.speed };
  return { nearest, relName: best.name, relSpeed };
}

// ---------- main loop ----------
const fPos = new V3();
let last = performance.now();
let apWarp = 1;
let engEnv = 0; // engine-sound envelope: ramps up the longer Space is held, fades on release
let titleT = 0,
  lastHUD = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  try {
    frameBody(now);
  } catch (error) {
    if (!window.__frameErr) {
      window.__frameErr = String(error.stack || error);
      console.error('Frame error', error);
    }
  }
}

function frameBody(now) {
  const dtWall = Math.max(0, Math.min(0.24, (now - last) / 1000));
  last = now;
  const onTitle = mode === 'title';
  const inspecting = orbit || focusName !== 'Starship';
  const hold =
    nav.open ||
    editor.enabled ||
    (tether.crossing && inspecting) ||
    (combat.enabled && (rig.boarded || inspecting));
  if (combat.enabled && !hold) {
    // The pilot can shelter and repair at stations, inspect a target or
    // initiate a jump. A wave resumes in a fresh local frame after travel.
    if (tether.target || sim.ship.autopilot || sim.ship.pos.len() > 1e12) combat.suspend();
    else if (!combat.live) {
      destination = null;
      ui.setWarp(1);
      combat.begin();
      refreshRoute();
    }
  }
  if (document.body.classList.contains('inspecting') !== inspecting)
    document.body.classList.toggle('inspecting', inspecting);
  const jumping = !!sim.ship.autopilot;
  if ($('s-warp').disabled !== (combat.live || jumping)) {
    $('s-warp').disabled = $('s-shipg').disabled = combat.live || jumping;
  }
  if ($('c-rel').disabled !== jumping) {
    $('c-rel').disabled = $('b-reset').disabled = jumping;
  }
  const dt = onTitle || hold ? 0 : dtWall;
  if (sim.ship.autopilot && !hold) {
    const target = sim.apSuggestedWarp() || 1;
    apWarp = Math.min(target, apWarp + (target - apWarp) * (1 - Math.exp(-6.6 * dt)));
    ui.setWarp(Math.max(1, apWarp));
  } else apWarp = ui.state.warp;
  const helm =
    onTitle || hold || tether.guided || rig.boarded || (combat.live && !combat.active) ? emptyKeys : keys;
  if (dt > 0) {
    // Integrate close action in short steps even if the host delivers a
    // late frame. Time-warp propagation has its own astronomical stepper.
    const steps = sim.ship.autopilot || ui.state.warp > 1 ? 1 : Math.ceil(dt * 40);
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      if (tether.guided) shipView.resetMotion();
      else {
        if (!steering) combat.track(h, helm);
        shipView.steer(h, helm, ui.state.shipG);
      }
      sim.step(h * ui.state.warp, !tether.target);
      combat.update(h, helm);
    }
    if (!sim.ship.autopilot && ['charge', 'entry', 'cruise'].includes(shipView.warp.state)) {
      shipView.warp.abort();
    }
  }
  shipView.grp.visible = !rig.boarded && (!combat.live || combat.active);
  fleet.tick(sim.time);
  ice.tick(sim.time);
  if (!onTitle && !hold) {
    const event = tether.update(dt, helm.has('Space'));
    if (tether.manoeuvring && tether.range > 8 * tether.target.radiusKm + 0.15) depart();
    if (event === 'docked') {
      sfx.latch(true);
      combat.repair();
      const first = nav.visit(tether.port.name);
      const count = nav.ports.size;
      ui.toast(
        combat.enabled
          ? 'Docked · Hull restored'
          : first
            ? count === nav.catalog.station.length
              ? 'All stations visited'
              : count + ' of ' + nav.catalog.station.length + ' stations visited'
            : 'Docked at ' + tether.port.name
      );
    }
    if (event === 'hold') ui.toast(tether.gate ? 'Transit cancelled' : 'Clear of the docking port');
    if (event === 'crossed') arriveAtGalaxy(true);
  }
  const camera = stage.camera;
  if (onTitle) {
    if (!motion.matches) titleT += dtWall;
    titlePose(sim, camera, home, shipView, titleT);
  }
  focusPos(fPos);
  // The ship turns to brake, while both the wake and the camera follow
  // the route. Keep the destination in sight throughout the turnover.
  if (sim.ship.autopilot) {
    const p = sim.ship.pos,
      b = sim.ship.autopilot.targetFn();
    bearing.set(p.x - b.x, p.z - b.z, b.y - p.y).normalize();
    jumpAttitude.setFromRotationMatrix(jumpMatrix.lookAt(bearing, origin, jumpUp));
    shipView.warp.grp.quaternion.copy(shipView.quat).invert().multiply(jumpAttitude);
  }
  shipView.place(fPos, onTitle && !motion.matches ? dtWall : dt, tether.shelter);
  const thrust = keys.has('Space') || sim.ship.autopilot;
  engEnv = onTitle ? 0 : Math.max(0, Math.min(1, engEnv + (thrust ? dt / 1.8 : -dt / 1.1)));
  if (wasBoarded && !rig.boarded) isnd.stop();
  wasBoarded = rig.boarded;
  if (!onTitle) {
    isnd.update({
      boarded: rig.boarded,
      eye: rig.camera.position,
      core: rig.deck?.corePos,
    });
    sfx.engine(isnd.hum(sim.ship.throttle, engEnv));
  }

  if (rig.boarded) {
    controls.enabled = false;
    rig.update(dtWall, tether.shelter);
  } else if (!onTitle) {
    if (focusName === 'Starship' && !orbit) {
      controls.enabled = false;
      chaseQuat.slerp(
        sim.ship.autopilot ? jumpAttitude : shipView.quat,
        motion.matches ? 1 : 1 - Math.exp(-8 * dtWall)
      );
      const dock =
        tether.port && tether.guided
          ? THREE.MathUtils.clamp(1 - (tether.range / tether.port.radiusKm) * 0.48, 0, 1)
          : 0;
      chasePose(camera, chaseQuat, chaseDist, chaseEl, arrival ** 3, dock);
      arrival = Math.max(0, arrival - dtWall * 0.69);
    } else {
      controls.enabled = !nav.open;
      controls.update(dtWall);
    }
  }
  camera.updateMatrixWorld(true);
  const realScale = rig.boarded || onTitle || focusName === ice.name || tether.skimming;
  system.update(fPos, camera, realScale ? 1 : ui.state.sizeMult, !onTitle && ui.state.trails, dt);
  fleet.place(fPos, sim.time, onTitle && motion.matches ? 0 : dtWall);
  const field = fleet.gate.field;
  if (field) {
    if (tether.crossing && fleet.gate.charge > 0.06) field.reveal(stage, system, chaseEl);
    else if (field.buffer) field.close();
  }
  combat.place(fPos, camera);
  stage.bloom.strength = ui.state.bloom;
  stage.bloom.enabled = ui.state.bloom > 0.001;
  stage.film.material.uniforms.uTime.value = motion.matches ? 0 : (now * 0.001) % 100;
  const hideUi = onTitle || rig.boarded || nav.open || editor.enabled;
  if (!hideUi) {
    if (now - lastHUD > 100) {
      ui.updateHUD(hudExtra());
      refreshRoute();
      lastHUD = now;
    }
    const clearView =
      orbit ||
      focusName !== 'Starship' ||
      !!tether.target ||
      combat.enabled ||
      jumping ||
      sim.ship.pos.len() > 1e12;
    ui.updateLabels(fPos, camera, focusName, destination, system.entries, clearView);
    combat.hud(camera, fPos);
  }
  stage.composer.render(dtWall);
  if (focusName === 'Starship' && !hideUi && !orbit && !tether.guided && !jumping) {
    retV.set(0, 0, -1).applyQuaternion(shipView.quat).multiplyScalar(1e7).add(shipView.grp.position);
    retV.applyMatrix4(camera.matrixWorldInverse);
    if (retV.z < 0) {
      retV.applyMatrix4(camera.projectionMatrix);
      reticleEl.style.display = 'block';
      reticleEl.style.transform =
        'translate3d(' + (retV.x * 0.5 + 0.5) * innerWidth + 'px,' + (0.5 - retV.y * 0.5) * innerHeight + 'px,0)';
    } else reticleEl.style.display = 'none';
  } else if (reticleEl.style.display !== 'none') reticleEl.style.display = 'none';
}

// ---- visual look: adjustable and persistable as default (localStorage) ----
const LOOK_KEY = 'sunsystem-look-v1';
const LOOK_DEF = {
  bloom: 0.72,
  exposure: 1.18,
  contrast: 1.11,
  saturation: 1.06,
  grain: 0.53,
  vignette: 1.35,
  film: true,
};
const look = { ...LOOK_DEF };
try {
  const restored = JSON.parse(localStorage.getItem(LOOK_KEY));
  for (const key of Object.keys(LOOK_DEF)) {
    if (typeof restored?.[key] === typeof look[key]) look[key] = restored[key];
  }
} catch {}
const filmU = stage.film.material.uniforms;
const LOOK_BIND = [
  [
    'exposure',
    's-exposure',
    'v-exposure',
    (v) => {
      stage.renderer.toneMappingExposure = v;
    },
  ],
  [
    'contrast',
    's-contrast',
    'v-contrast',
    (v) => {
      filmU.uCon.value = v;
    },
  ],
  [
    'saturation',
    's-sat',
    'v-sat',
    (v) => {
      filmU.uSat.value = v;
    },
  ],
  [
    'grain',
    's-grain',
    'v-grain',
    (v) => {
      filmU.uGrain.value = v;
    },
  ],
  [
    'vignette',
    's-vig',
    'v-vig',
    (v) => {
      filmU.uVig.value = v;
    },
  ],
];
function applyLookControl(key, sid, lid, apply) {
  const s = document.getElementById(sid);
  s.value = look[key];
  document.getElementById(lid).textContent = (+look[key]).toFixed(2);
  apply(look[key]);
}
for (const [key, sid, lid, apply] of LOOK_BIND) {
  applyLookControl(key, sid, lid, apply);
  document.getElementById(sid).addEventListener('input', (e) => {
    look[key] = parseFloat(e.target.value);
    document.getElementById(lid).textContent = look[key].toFixed(2);
    apply(look[key]);
  });
}
const filmChk = document.getElementById('c-film');
filmChk.checked = look.film;
stage.film.enabled = look.film;
filmChk.addEventListener('change', () => {
  look.film = filmChk.checked;
  stage.film.enabled = look.film;
  filmChk.blur();
});
// bloom lives in ui.state — seed it from the saved look, track user changes
const sBloom = document.getElementById('s-bloom');
sBloom.value = look.bloom;
sBloom.dispatchEvent(new Event('input'));
sBloom.addEventListener('input', () => {
  look.bloom = parseFloat(sBloom.value);
});
document.getElementById('b-savelook').addEventListener('click', (e) => {
  localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  ui.toast('Look saved — loads as default from now on');
  e.target.blur();
});
document.getElementById('b-resetlook').addEventListener('click', (e) => {
  localStorage.removeItem(LOOK_KEY);
  Object.assign(look, LOOK_DEF);
  for (const [key, sid, lid, apply] of LOOK_BIND) applyLookControl(key, sid, lid, apply);
  sBloom.value = look.bloom;
  sBloom.dispatchEvent(new Event('input'));
  filmChk.checked = look.film;
  stage.film.enabled = look.film;
  ui.toast('Look reset to built-in defaults');
  e.target.blur();
});

// 'Ship -> Earth orbit' re-runs the full cinematic arrival (ui.js resets the
// physics; we add attitude, focus and the fly-in on top)
document.getElementById('b-ship').addEventListener('click', () => {
  combat.suspend();
  tether.release();
  destination = null;
  terminateJump();
  bootAttitude();
  applyFocus('Starship', false);
  startArrival();
});

const tick = (t) => frameBody(t);
const selfTests = createSelfTests({ rig, stage, sim, shipView, system, tick, sound: isnd }); // windowTest, perf (design spec 11)
window.__dbg = {
  nav,
  tether,
  ui,
  get mode() {
    return mode;
  },
  get focus() {
    return focusName;
  },
  stage,
  sim,
  system,
  shipView,
  sky,
  fleet,
  music,
  combat,
  editor,
  keys,
  renderTest,
  applyFocus,
  beamToName,
  interior: { rig, ...selfTests },
  tick,
};

applyFocus('Starship', false);
showTitle();
if (!motion.matches) armShine(document.getElementById('shine'));
// try to start the title theme immediately: browsers that trust the site
// (media engagement / prior visits) allow it; otherwise the context stays
// suspended until the first click/keypress (musicKickoff resumes it) and a
// pulsing hint on the title screen says so.
if (musicWanted()) music.start();
music.onTrackChange(music.title);
watchCtx();
// Enter a place from the tour without running a second viewer in the game.
// Landmark coordinates are the same ones used for the close-up cameras.
function startAtPlace(id) {
  const visit = tourDestination(id, sim, fleet, ice);
  if (!visit) return;
  $('view-tour').href = './preview.html#' + id;
  startGame(visit.mode, visit.enemy === 'warden');
  if (visit.pose) {
    rig.setPose(visit.pose);
    return;
  }
  if (visit.mode === 'battle' || id === 'vesper') return;
  if (id === 'berth') {
    tether.dock(true);
    tether.update(0);
    startArrival();
    arrival = 0;
    refreshRoute();
    return;
  }
  if (id === 'jump') {
    startAndromedaJump();
    return;
  }
  if (id === 'Andromeda') {
    arriveAtGalaxy();
    return;
  }
  const { target, detail } = visit;
  if (detail?.asset === 'vesper') {
    orbitShip(true);
    positionDetail(controls, stage.camera, detail, { grp: { unitKm: 0.001 }, attitude: shipView.quat });
    controls.update();
    return;
  }
  if (!target) return;
  beamToName(target.name);
  if (!detail) return;
  const eye = new THREE.Vector3().fromArray(detail.eye);
  const aim = new THREE.Vector3().fromArray(detail.target);
  const direction = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, aim, jumpUp));
  if (target.kind === 'station') {
    tether.local.copy(eye).multiplyScalar(target.grp.unitKm);
    tether.place();
    shipView.quat.copy(target.attitude).multiply(direction);
  } else {
    // Match the angle above the rings and enter a tangential, circular orbit.
    enterOrbit(target, eye.multiplyScalar(target.r));
    shipView.quat.copy(direction);
  }
  startArrival();
}

const query = new URLSearchParams(location.search);
if (query.has('place')) startAtPlace(query.get('place'));
else if (['free', 'battle'].includes(query.get('mode'))) {
  startGame(query.get('mode'));
  if (query.has('focus')) applyFocus(query.get('focus'), false);
  if (query.has('approach')) beamToName(query.get('approach'));
}
// ?board=1: skip the menu and boot straight into the interior (dev deep link)
if (query.get('board') === '1') {
  startGame('explore');
  rig.applyUrlPose();
  keys.clear();
}

// An inactive WebKit surface can decode a mesh without scheduling another
// animation frame. Draw the completed scene once, without advancing time.
function repaintStill() {
  if (document.hidden) frameBody(last);
}
THREE.DefaultLoadingManager.onLoad = () => queueMicrotask(repaintStill);
frameBody(performance.now());
requestAnimationFrame(frame);
Promise.allSettled([shipView.ready, home.grp.ready, rig.ready]).then(repaintStill);

// Review URLs let the offscreen browser observe complete tests without
// depending on requestAnimationFrame (hidden WebKit throttles that API).
const cabinCheck = new URLSearchParams(location.search).get('check');
const cabinChecks = {
  door: 'doorTest',
  windows: 'windowTest',
  lighting: 'lightingTest',
  perf: 'perf',
  budget: 'budget',
};
if (cabinChecks[cabinCheck]) {
  window.__cabinCheck = { name: cabinCheck, status: 'running' };
  setTimeout(
    () =>
      selfTests[cabinChecks[cabinCheck]]()
        .then((result) => {
          window.__cabinCheck = { name: cabinCheck, status: 'done', result };
        })
        .catch((error) => {
          window.__cabinCheck = { name: cabinCheck, status: 'error', error: String(error) };
        }),
    1200
  );
}
if (cabinCheck === 'flight') {
  window.__flightCheck = { status: 'running' };
  setTimeout(async () => {
    try {
      const { measureFlight } = await import('./flight_probe.js?v=116');
      const requestedDpr = mode === 'title' ? 1 : Math.min(devicePixelRatio, 2);
      const result = await measureFlight({ stage, tick, rig, shipView, fleet, requestedDpr });
      window.__flightCheck = { status: 'done', mode, result };
    } catch (error) {
      window.__flightCheck = { status: 'error', error: String(error) };
    }
  }, 1400);
}
