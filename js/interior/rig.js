// Space renders in kilometres, then the Blender cabin in metres. Only depth
// is cleared between passes, so the actual universe shows through the holes.
import * as THREE from 'three';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { CAMERA } from './config.js?v=116';
import { poses, seats } from './plan.js?v=116';
import { buildDeck } from './deck.js?v=116';
import { Walk } from './walk.js?v=116';
import { InteriorLighting } from './lighting.js?v=116';
import { Sunbeams } from './sunbeams.js?v=116';
import { toRender } from '../scene.js?v=116';

export class InteriorRig {
  constructor({ stage, shipView, sim, getFocus, setFocus, hintEl = null }) {
    Object.assign(this, { stage, shipView, sim, getFocus, setFocus, hintEl });
    this.boarded = false;
    this.mode = 'walk';
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.deck = this.walk = this.lighting = this.ready = null;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      CAMERA.fov,
      window.innerWidth / window.innerHeight,
      CAMERA.near,
      CAMERA.far
    );
    this.pass = new RenderPass(this.scene, this.camera);
    this.pass.clear = false;
    this.pass.clearDepth = true;
    this.tmp = new THREE.Vector3();
    stage.onResize.push((w, h) => {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    });
    this.loading = document.createElement('div');
    this.loading.id = 'cabin-loading';
    this.loading.hidden = true;
    this.loading.setAttribute('role', 'status');
    document.body.append(this.loading);
  }
  showHint(text) {
    if (!this.hintEl) return;
    const room = this.deck?.rooms[this.walk?.roomAt()]?.tag;
    const label = [room, text || 'WASD walk · mouse or IJKL look · V leave'].filter(Boolean).join('  /  ');
    if (this.hintEl.textContent !== label) this.hintEl.textContent = label;
    this.hintEl.classList.toggle('prompt', !!text);
  }
  ensureDeck() {
    if (this.deck) return this.deck;
    this.deck = buildDeck(this.scene);
    this.walk = new Walk({ deck: this.deck, camera: this.camera, hint: (t) => this.showHint(t) });
    this.deck.player = this.walk;
    this.lighting = new InteriorLighting({ scene: this.scene, renderer: this.stage.renderer });
    this.sunbeams = new Sunbeams({ stage: this.stage, camera: this.camera, lighting: this.lighting });
    this.onDeck?.(this.deck);
    return this.deck;
  }
  setPose(name) {
    const seated = Object.hasOwn(seats, name);
    if (!seated && !Object.hasOwn(poses, name)) return false;
    const p = poses[name];
    this.ensureDeck();
    this.mode = 'walk';
    this.deck.reset();
    if (seated) this.walk.poseSeat(name);
    else this.walk.poseStand(p.feet, p.yaw, p.pitch);
    this.walk.updateHint();
    return true;
  }
  applyUrlPose() {
    const q = new URLSearchParams(location.search),
      sun = q.get('sun');
    if (sun) {
      const [alt, az = 0] = sun.split(',').map(Number);
      if (Number.isFinite(alt) && Number.isFinite(az))
        this.setSun((alt * Math.PI) / 180, (az * Math.PI) / 180);
    }
    return this.setPose(q.get('pose') || 'cockpit');
  }
  setManual() {
    this.mode = 'manual';
  }
  setSun(alt, az) {
    const sun = this.sim.bodies[0],
      ship = this.sim.ship;
    const real = toRender(
      new THREE.Vector3(sun.pos.x - ship.pos.x, sun.pos.y - ship.pos.y, sun.pos.z - ship.pos.z),
      new THREE.Vector3()
    ).normalize();
    this.shipView.quat.setFromUnitVectors(
      new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)),
      real
    );
    this.shipView.angVel.set(0, 0, 0);
    this.update(0);
  }
  board({ spawn = true } = {}) {
    if (this.boarded) return false;
    this.ensureDeck();
    this.prev = {
      focus: this.getFocus(),
      fov: this.stage.camera.fov,
      hullVisible: this.shipView.grp.visible,
    };
    if (this.prev.focus !== 'Starship') this.setFocus('Starship');
    this.stage.camera.fov = this.camera.fov;
    this.stage.camera.updateProjectionMatrix();
    // The pressure windows use the same measurements as the exterior glazing.
    // Hide the exterior and its baked copy of the helm during the interior pass.
    this.shipView.grp.visible = false;
    this.stage.insertPassAfterScene(this.pass);
    this.sunbeams.enabled = this.deck.loaded;
    this.stage.composer.insertPass(this.sunbeams, 2);
    document.body.classList.add('boarded');
    this.boarded = true;
    this.mode = 'walk';
    if (spawn) this.setPose('cockpit');
    this.walk.attach(this.stage.renderer.domElement);
    this.showHint(null);
    if (!this.ready) {
      this.loading.textContent = 'Boarding…';
      this.loading.hidden = false;
      this.ready = this.deck
        .load()
        .then((stats) => {
          this.loading.hidden = true;
          this.sunbeams.enabled = true;
          this.update(0);
          this.stage.renderer.compile(this.scene, this.camera);
          return stats;
        })
        .catch((error) => {
          this.loading.textContent = 'Cabin could not load. Press V to return to space.';
          console.error('Cabin load failed', error);
          return { error: String(error) };
        });
    } else this.loading.hidden = this.deck.loaded;
    this.update(0);
    return true;
  }
  leave() {
    if (!this.boarded) return false;
    this.walk.detach();
    this.stage.removePass(this.sunbeams);
    this.stage.removePass(this.pass);
    this.stage.camera.fov = this.prev.fov;
    this.stage.camera.updateProjectionMatrix();
    this.shipView.grp.visible = this.prev.hullVisible;
    document.body.classList.remove('boarded');
    this.boarded = false;
    this.loading.hidden = true;
    if (this.prev.focus) this.setFocus(this.prev.focus);
    return true;
  }
  toggle() {
    return this.boarded ? this.leave() : this.board();
  }
  update(dt = 0, shelter = 0, guided) {
    if (!this.boarded) return;
    this.deck.animate({ dt, reduced: this.motion.matches });
    if (this.deck.loaded && this.mode === 'walk' && dt > 0) this.walk.update(dt, guided);
    this.lighting.update({
      sim: this.sim,
      shipView: this.shipView,
      shelter,
      deck: this.deck,
      eye: this.camera.position,
    });
    this.sunbeams.enabled = this.deck.loaded && this.lighting.sun.visible;
    if (this.roomName !== this.walk.roomAt()) {
      this.roomName = this.walk.roomAt();
      this.showHint(this.walk.prompt());
    }
    const q = this.shipView.quat,
      cam = this.stage.camera;
    this.tmp.copy(this.camera.position).multiplyScalar(0.001).applyQuaternion(q);
    cam.position.copy(this.tmp).add(this.shipView.grp.position);
    cam.quaternion.copy(q).multiply(this.camera.quaternion);
    cam.up.set(0, 1, 0).applyQuaternion(q);
    cam.updateMatrixWorld(true);
  }
}
