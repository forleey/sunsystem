// Keyboard and pointer-lock walking against the exported cabin collision
// volumes. Coordinates are metres; yaw 0 looks forward along -Z.
//
// step(dt, input) is the seam the self-test drives without DOM events:
//   input = { fwd, side, dyaw, dpitch, use }   (fwd/side in -1..1, angles in rad)
import { keyCode } from '../keys.js?v=116';
import * as THREE from 'three';
import { WALK } from './config.js?v=116';

const HALF = WALK.radius;
const EPS = 1e-4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);
const contains = (b, p) =>
  p.x >= b.min.x &&
  p.x <= b.max.x &&
  p.z >= b.min.z &&
  p.z <= b.max.z &&
  p.y >= b.min.y - EPS &&
  p.y <= b.max.y + EPS;

export class Walk {
  // deck: buildDeck() result; camera: the interior camera; hint(text) shows the prompt line
  constructor({ deck, camera, hint = () => {} }) {
    this.deck = deck;
    this.camera = camera;
    this.hint = hint;
    this.pos = new THREE.Vector3(); // feet
    this.vy = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = false;
    this.state = 'walk'; // walk | seated
    this.seat = null;
    this.eyeOffset = WALK.eye; // blends toward the seated eye
    this.pressed = new Set();
    this.look = { x: 0, y: 0 }; // accumulated pointer movement since the last frame
    this.useQueued = false;
    this.locked = false;
    this.lastHint = null;
    this._box = { min: new THREE.Vector3(), max: new THREE.Vector3() };
    this._onKey = (e) => this.onKey(e);
    this._clear = () => {
      this.pressed.clear();
      this.look.x = this.look.y = 0;
      this.useQueued = this.dragging = false;
    };
    this._onMove = (e) => this.onMove(e);
    this._onDown = (e) => this.onDown(e);
    this._onLock = () => {
      this.locked = document.pointerLockElement === this.canvas;
    };
    this.canvas = null;
    this.stats = { fell: 0, minFeet: Infinity };
    this.spawn();
  }

  spawn() {
    const s = this.deck.spawn;
    this.pos.set(s.x, s.y, s.z);
    this.vy = 0;
    this.yaw = s.yaw;
    this.pitch = 0;
    this.state = 'walk';
    this.seat = null;
    this.eyeOffset = WALK.eye;
    this.applyCamera();
  }

  // ---------- DOM input (only while boarded) ----------
  attach(canvas) {
    this.canvas = canvas;
    window.addEventListener('blur', this._clear);
    window.addEventListener('keydown', this._onKey);
    window.addEventListener('keyup', this._onKey);
    window.addEventListener('pointermove', this._onMove);
    canvas.addEventListener('pointerdown', this._onDown);
    document.addEventListener('pointerlockchange', this._onLock);
  }
  detach() {
    window.removeEventListener('blur', this._clear);
    window.removeEventListener('keydown', this._onKey);
    window.removeEventListener('keyup', this._onKey);
    window.removeEventListener('pointermove', this._onMove);
    if (this.canvas) this.canvas.removeEventListener('pointerdown', this._onDown);
    document.removeEventListener('pointerlockchange', this._onLock);
    if (this.locked) document.exitPointerLock();
    this._clear();
    this.locked = false;
    this.setHint(null);
  }
  onKey(e) {
    if (e.type === 'keyup') {
      this.pressed.delete(keyCode(e));
      return;
    }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const code = keyCode(e);
    if (
      [
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'ShiftLeft',
        'ShiftRight',
      ].includes(code)
    ) {
      this.pressed.add(code);
      e.preventDefault();
    }
    if (['KeyI', 'KeyJ', 'KeyK', 'KeyL'].includes(code)) {
      this.pressed.add(code);
      e.preventDefault();
    }
    if (code === 'KeyE' && !e.repeat) this.useQueued = true;
  }
  onMove(e) {
    if (!this.locked && !this.dragging) return;
    this.look.x += e.movementX;
    this.look.y += e.movementY;
  }
  onDown(e) {
    if (e.button !== 0) return;
    this.dragging = true;
    const p = this.canvas.requestPointerLock?.();
    if (p && p.catch) p.catch(() => {});
    const up = () => {
      this.dragging = false;
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointerup', up);
  }
  // live input from the DOM state, consumed once per frame
  readInput() {
    const k = this.pressed;
    const fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const side =
      (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const inp = {
      fwd,
      side,
      dyaw: -this.look.x * WALK.lookSens,
      dpitch: -this.look.y * WALK.lookSens,
      use: this.useQueued,
    };
    this.look.x = this.look.y = 0;
    this.useQueued = false;
    return inp;
  }
  update(dt, guided) {
    const n = Math.max(1, Math.ceil(Math.min(dt, 0.24) / 0.04));
    const input = guided ?? this.readInput();
    const k = this.pressed;
    input.dyaw += (Number(k.has('KeyJ')) - Number(k.has('KeyL'))) * Math.min(dt, 0.12) * 2.1;
    input.dpitch += (Number(k.has('KeyI')) - Number(k.has('KeyK'))) * Math.min(dt, 0.12) * 1.63;
    for (let i = 0; i < n; i++) {
      this.step(dt / n, input);
      input.dyaw = input.dpitch = 0;
      input.use = false;
    }
  }

  // ---------- one simulation step ----------
  step(dt, input) {
    dt = Math.min(dt, 0.05);
    this.yaw += input.dyaw || 0;
    this.pitch += input.dpitch || 0;
    if (this.state === 'seated') {
      const s = this.seat;
      if (!s.yawFree) this.yaw = clamp(this.yaw, s.yaw0 + s.yaw[0], s.yaw0 + s.yaw[1]);
      this.pitch = clamp(this.pitch, s.pitch[0], s.pitch[1]);
      if (input.use && !this.useControl()) this.stand();
    } else {
      this.pitch = clamp(this.pitch, -WALK.pitchLimit, WALK.pitchLimit);
      this.stepWalk(dt, input);
      if (input.use) this.use();
    }
    this.updateHint();
    this.applyCamera();
  }

  stepWalk(dt, input) {
    const f = clamp(input.fwd || 0, -1, 1),
      s = clamp(input.side || 0, -1, 1);
    const len = Math.hypot(f, s) || 1;
    const sp = WALK.speed / Math.max(1, len);
    // yaw 0 looks along -Z; right is +X
    const dx = (Math.sin(-this.yaw) * f + Math.cos(this.yaw) * s) * sp * dt;
    const dz = (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * sp * dt;
    if (dx) this.moveAxis('x', dx);
    if (dz) this.moveAxis('z', dz);
    // ground: the highest solid top under the footprint within a step below the feet
    const g = this.groundUnder(this.pos, WALK.step + 0.05);
    if (g !== null && this.vy <= 0) {
      this.pos.y = g;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
      this.vy -= WALK.gravity * dt;
      const dy = this.vy * dt;
      this.moveAxis('y', dy);
      if (this.vy < 0 && this.groundUnder(this.pos, 0.02) !== null) {
        this.vy = 0;
        this.grounded = true;
      }
    }
    if (this.pos.y < this.stats.minFeet) this.stats.minFeet = this.pos.y;
  }

  // the capsule as a box around the feet point
  bodyBox(p, out = this._box) {
    out.min.set(p.x - HALF, p.y + 0.02, p.z - HALF);
    out.max.set(p.x + HALF, p.y + WALK.height, p.z + HALF);
    return out;
  }
  overlaps(a, b) {
    return (
      a.min.x < b.max.x &&
      a.max.x > b.min.x &&
      a.min.y < b.max.y &&
      a.max.y > b.min.y &&
      a.min.z < b.max.z &&
      a.max.z > b.min.z
    );
  }
  // move along one axis and push back out of the first solids hit; on a
  // horizontal hit, try the same move raised by the step height
  moveAxis(axis, d) {
    const p = this.pos;
    // solids already touching before the move are not this axis's business:
    // pushing out of them along this axis would fling the player sideways
    // (the ladder foot did exactly that on 02.09.2026)
    let box = this.bodyBox(p);
    const before = new Set();
    for (const s of this.deck.solids) if (this.overlaps(box, s)) before.add(s);
    p[axis] += d;
    box = this.bodyBox(p);
    let hit = null;
    for (const s of this.deck.solids)
      if (!before.has(s) && this.overlaps(box, s)) {
        hit = s;
        break;
      }
    if (!hit) return true;
    if (axis !== 'y' && this.grounded) {
      const rise = hit.max.y - p.y;
      if (rise > 0 && rise <= WALK.step + EPS) {
        const y0 = p.y;
        p.y = hit.max.y + EPS;
        box = this.bodyBox(p);
        let blocked = false;
        for (const s of this.deck.solids)
          if (this.overlaps(box, s)) {
            blocked = true;
            break;
          }
        if (!blocked) return true;
        p.y = y0;
      }
    }
    // push back: the face along the move axis
    for (const s of this.deck.solids) {
      if (before.has(s)) continue;
      box = this.bodyBox(p);
      if (!this.overlaps(box, s)) continue;
      if (axis === 'y') {
        if (d > 0) p.y = s.min.y - WALK.height - EPS;
        else {
          p.y = s.max.y;
          this.vy = 0;
        }
      } else if (d > 0) p[axis] = s.min[axis] - HALF - EPS;
      else p[axis] = s.max[axis] + HALF + EPS;
    }
    return false;
  }
  // highest solid top under the footprint, no more than `drop` below the feet; null if none
  groundUnder(p, drop) {
    let best = null;
    for (const s of this.deck.solids) {
      if (s.max.x <= p.x - HALF || s.min.x >= p.x + HALF || s.max.z <= p.z - HALF || s.min.z >= p.z + HALF)
        continue;
      const top = s.max.y;
      if (top <= p.y + 0.02 && top >= p.y - drop && (best === null || top > best)) best = top;
    }
    return best;
  }

  roomAt(p = this.pos) {
    for (const [k, b] of Object.entries(this.deck.rooms))
      if (contains(b, { x: p.x, y: p.y + 0.5, z: p.z })) return k;
    return null;
  }

  // ---------- prompts and seats ----------
  nearSeat() {
    for (const s of Object.values(this.deck.seats)) {
      if (s.decorative || s.reachedByLadder || (s.room && this.roomAt() !== s.room)) continue;
      const cx = (s.pan.min.x + s.pan.max.x) / 2,
        cz = (s.pan.min.z + s.pan.max.z) / 2;
      if (
        Math.hypot(this.pos.x - cx, this.pos.z - cz) < (s.range ?? WALK.useRange + 0.3) &&
        Math.abs(this.pos.y - s.pan.min.y) < 0.6
      )
        return s;
    }
    return null;
  }
  nearControl() {
    const cp = Math.cos(this.pitch);
    const fx = -Math.sin(this.yaw) * cp,
      fy = Math.sin(this.pitch),
      fz = -Math.cos(this.yaw) * cp;
    let nearest = null,
      distance = Infinity;
    for (const control of this.deck.interactions || []) {
      const p = control.position;
      const dx = p.x - this.pos.x,
        dy = p.y - this.pos.y - this.eyeOffset,
        dz = p.z - this.pos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 1e-4 || d > (control.range ?? WALK.useRange) || d >= distance) continue;
      if ((dx * fx + dy * fy + dz * fz) / d < 0.85) continue;
      nearest = control;
      distance = d;
    }
    return nearest;
  }
  useControl() {
    const control = this.nearControl();
    if (!control) return false;
    control.use();
    return true;
  }
  prompt() {
    const control = this.nearControl();
    if (control) return control.prompt();
    if (this.state === 'seated') return 'E  stand up';
    const s = this.nearSeat();
    if (s) return 'E  sit';
    return null;
  }
  updateHint() {
    const p = this.prompt();
    this.setHint(p);
  }
  setHint(text) {
    if (text === this.lastHint) return;
    this.lastHint = text;
    this.hint(text);
  }
  use() {
    if (this.useControl()) return true;
    const s = this.nearSeat();
    if (s) return this.sit(s.name);
    return false;
  }
  sit(name) {
    const s = this.deck.seats[name];
    if (!s) return false;
    this.state = 'seated';
    this.seat = s;
    this.pos.set(s.eye.x, s.eye.y - WALK.seatedEye, s.eye.z);
    this.eyeOffset = WALK.seatedEye;
    this.yaw = s.yaw0;
    this.pitch = clamp(s.pitch0 ?? this.pitch, s.pitch ? s.pitch[0] : -1, s.pitch ? s.pitch[1] : 1);
    this.vy = 0;
    this.stats['sat_' + name] = true;
    return true;
  }
  stand() {
    const s = this.seat;
    this.seat = null;
    this.eyeOffset = WALK.eye;
    this.state = 'walk';
    if (s.stand) this.pos.set(s.stand.x, s.stand.y, s.stand.z);
    return true;
  }
  // put the player straight into a pose (screenshots, tests)
  poseSeat(name) {
    this.sit(name);
    this.applyCamera();
  }
  poseStand(p, yaw = 0, pitch = 0) {
    this.state = 'walk';
    this.seat = null;
    this.eyeOffset = WALK.eye;
    this.pos.set(p.x, p.y, p.z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.vy = 0;
    this.applyCamera();
  }

  applyCamera() {
    const c = this.camera;
    c.position.set(this.pos.x, this.pos.y + this.eyeOffset, this.pos.z);
    c.up.set(0, 1, 0);
    c.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    c.updateMatrixWorld(true);
  }
}
