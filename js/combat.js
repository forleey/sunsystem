// Local skirmishes. Distances and velocities in km and km/s, all world
// positions in the same moving ecliptic frame as the player and fleet.
import * as THREE from 'three';
import { toRender } from './scene.js?v=116';
import { fmtKm } from './data.js?v=116';
import { Craft } from './models.js?v=116';
import { fromRender } from './ship3d.js?v=116';
import { Sfx } from './sfx.js?v=116';
import { Impulse, closestPass } from './impulse.js?v=116';
import { TORPEDO } from './ship_contract.js?v=116';

const LASER = { range: 3.5, cone: 0.965, cd: 0.265, dmg: 10 };
const TORP = {
  speed: 1.73,
  accel: 5.8,
  relMax: 3.61,
  life: 9,
  cd: TORPEDO.reloadSeconds,
  range: 12,
  dmg: 42,
  dmgPlayer: 13,
};
const RADAR_KM = 9,
  PLAYER_HP = 120;
const FWDZ = new THREE.Vector3(0, 0, 1);
const arrivals = [
  [0.048, 0.021, 2.25],
  [-0.33, 0.11, 4.21],
  [0.39, -0.09, 5.28],
  [-0.6, -0.26, 6.8],
  [0.73, 0.27, 7.1],
  [-0.95, 0.04, 7.7],
];
const write = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};
const move = (p, v, dt) => {
  p.x += v.x * dt;
  p.y += v.y * dt;
  p.z += v.z * dt;
};
const snapshot = (p) => ({ x: p.x, y: p.y, z: p.z });

export class Combat {
  constructor({ scene, sim, fleet, shipView, ui, music, sfx, onPlayerDeath }) {
    Object.assign(this, { scene, sim, fleet, shipView, ui, music, onPlayerDeath });
    this.sfx = sfx || new Sfx();
    this.enabled = false;
    this.live = false;
    this.agents = [];
    this.torps = [];
    this.beams = [];
    this.fx = [];
    this.beamPool = [];
    this.animPool = [];
    this.flashPool = [];
    this.smokePool = [];
    this.debrisPool = [];
    this._v = new THREE.Vector3();
    this._w = new THREE.Vector3();
    this._u = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._p = { x: 0, y: 0, z: 0 };
    const get = (id) => document.getElementById(id);
    this.tgtEl = get('tgt');
    this.tgtTxt = this.tgtEl.querySelector('small');
    this.dmgEl = get('dmg');
    this.retEl = get('reticle');
    this.radarCv = get('radarCv');
    this.radarCtx = this.radarCv.getContext('2d');
    this.flashLight = new THREE.PointLight(0xffb469, 0, 1.2, 2);
    this.flashLight.visible = false;
    scene.add(this.flashLight);
    this.arrow = get('bearing');
    this.salvo = get('b-laser');
    this.missile = get('b-torp');
    this.cycle = get('b-lock');
    this.hpEl = get('h-hp');
    this.waveEl = get('h-wave');
    this.killsEl = get('h-kills');
    this.cycle.addEventListener('click', () => this.cycleTarget());
    this.missile.addEventListener('click', () => this.firePlayerTorpedo());
    this.salvo.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      this.salvo.setPointerCapture?.(event.pointerId);
      this.held = true;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      this.salvo.addEventListener(type, () => {
        this.held = false;
      });
    this.salvo.addEventListener('click', () => this.queueShot());
  }

  get active() {
    return this.live && this.deathT === null;
  }
  queueShot() {
    if (this.active && this.cdL <= 0) this.fireOnce = true;
  }
  stopInput() {
    this.held = false;
    this.fireOnce = false;
    this.slew = false;
  }

  setEnabled(on, firstWarden = false) {
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) {
      this.firstWarden = firstWarden;
      this.kills = 0;
      this.wave = 0;
      this.playerHp = PLAYER_HP;
      this.t = 0;
      this.begin();
      this.sfx.unlock();
      this.sfx.alert();
      if (this.music?.enabled) this.music.armCombat();
    } else {
      this.suspend();
      this.music?.stopCombat();
    }
  }

  begin() {
    if (!this.enabled || this.live) return;
    this.live = true;
    this.flashLight.visible = true;
    exploTex ??= makeExploAtlas();
    smokeTex ??= makePuffTex(0.3);
    flashTex ??= makePuffTex(0.5);
    document.body.classList.add('combat');
    this.sim.ship.drive = new Impulse(this.sim.ship);
    this.deathT = null;
    this.invulnT = 2.2;
    this.waveT = 0.72;
    this.cdL = 0;
    this.cdT = 0;
    this.dmgFlash = 0;
    this.reticleHot = false;
    this._musT = 0;
    this.stopInput();
    this.lock = null;
    this.lastHud = -1;
  }

  suspend() {
    if (!this.live) return;
    this.live = false;
    this.flashLight.visible = false;
    document.body.classList.remove('combat');
    this.sim.ship.drive = null;
    if (this.deathT !== null) this.repair();
    this.stopInput();
    // Re-enter the current wave at a new location. A cleared wave stays clear.
    if (this.agents.some((a) => a.alive)) this.wave = Math.max(0, this.wave - 1);
    for (const a of this.agents) if (a.alive) this.fleet.remove(a.o);
    for (const tp of this.torps) this.scene.remove(tp.mesh);
    for (const b of this.beams) {
      b.mesh.visible = false;
      this.beamPool.push(b.mesh);
    }
    for (const f of this.fx) this._clearFx(f);
    this.agents = [];
    this.torps = [];
    this.beams = [];
    this.fx = [];
    this.lock = null;
    this.retEl.classList.remove('hot');
    this.dmgEl.style.opacity = 0;
    this.tgtEl.style.display = 'none';
    this.arrow.hidden = true;
    this.music?.setCombatLevel(0);
  }

  repair() {
    if (this.enabled) this.playerHp = PLAYER_HP;
  }

  spawnWave() {
    this.wave++;
    const ship = this.sim.ship;
    const heavyWave = this.wave % 3 === 0 || (this.wave === 1 && this.firstWarden);
    const n = Math.min(arrivals.length, 3 + Math.floor((this.wave - 1) / 2));
    const mirror = this.wave % 2 === 0 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const heavy = heavyWave && i === 0;
      const name = (heavy ? 'Warden ' : 'Raider ') + String.fromCharCode(65 + i) + '-' + this.wave;
      const [x, y, d] = arrivals[i];
      this._v
        .set(x * mirror, y, -1)
        .normalize()
        .applyQuaternion(this.shipView.quat);
      fromRender(this._v, this._w);
      const pos = snapshot(ship.pos);
      move(pos, this._w, d);
      const vel = snapshot(ship.vel);
      move(vel, this._w, -0.4);
      const hp = (heavy ? 112 : 41) + Math.min(30, this.wave * 3);
      const grp = new Craft(heavy ? 'warden' : 'raider', heavy ? 0.0039 : 0.0028);
      const o = this.fleet.register({ name, grp, kind: 'ship', radiusKm: heavy ? 0.138 : 0.088, label: false });
      const a = {
        o,
        name,
        pos,
        vel,
        heavy,
        hp,
        maxHp: hp,
        alive: true,
        age: 0,
        faceR: this._v.clone().negate(),
        cLaser: 1.67 + i * 0.61,
        cTorp: heavy ? 2.62 : 6.8 + i * 1.38,
        side: i % 2 ? -mirror : mirror,
        phase: 1.23 * i,
      };
      o.combat = a;
      this.agents.push(a);
    }
    this.ui.toast('Wave ' + this.wave + ' · ' + (heavyWave ? 'Warden inbound' : n + ' raiders'), 2000);
  }

  // R tracks the selected contact. G assists in the forward cone. A pilot's
  // own steering always wins. Turning uses the shortest arc, preserving roll.
  track(dt, keys) {
    if (!this.active || !this.lock || !(this.held || keys.has('KeyG') || this.slew)) return;
    if (
      ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some((k) => keys.has(k))
    ) {
      this.slew = false;
      return;
    }
    const p = this.sim.ship.pos,
      q = this.shipView.quat,
      b = this.lock.pos;
    const nose = this._v.set(0, 0, -1).applyQuaternion(q);
    const to = this._w.set(b.x - p.x, b.z - p.z, p.y - b.y).normalize();
    if (nose.dot(to) < 0.85 && !this.slew) return;
    this._q.setFromUnitVectors(nose, to).multiply(q);
    q.rotateTowards(this._q, dt * (this.slew ? 1.69 : 0.78));
  }

  update(dt, keys) {
    if (!this.live || dt <= 0) return;
    this.t += dt;
    this.cdL -= dt;
    this.cdT -= dt;
    this.invulnT -= dt;
    this.dmgFlash = Math.max(0, this.dmgFlash - 1.67 * dt);
    this.ageEffects(dt);
    if (this.deathT !== null) {
      this.deathT -= dt;
      if (this.deathT <= 0) {
        this.suspend();
        this.onPlayerDeath();
        this.repair();
        this.begin();
      }
      return;
    }

    // Advance every body to the same epoch before testing separations. At
    // Earth's speed, comparing adjacent frames would miss by a kilometre.
    for (const a of this.agents) move(a.pos, a.vel, dt);
    for (const tp of this.torps) this.stepTorp(tp, dt);
    this.torps = this.torps.filter((t) => t.alive);
    this.agents = this.agents.filter((a) => a.alive);
    if (!this.active) return;
    if (!this.agents.length) {
      this.waveT -= dt;
      if (this.waveT <= 0) this.spawnWave();
    }
    for (const a of this.agents) {
      this.stepAgent(a, dt);
      if (!this.active) return;
    }

    if (!this.lock?.alive) {
      this.slew = false;
      this.lock = this.nearestFoe();
      if (this.lock) this.sfx.lock();
    }
    this._musT -= dt;
    if (this._musT <= 0 && this.music?.enabled) {
      this._musT = 0.38;
      this.music.setCombatLevel(
        this.lock ? THREE.MathUtils.clamp(1.2 - this.distToShip(this.lock.pos) * 0.1, 0.1, 1) : 0
      );
    }
    const nose = this._v.set(0, 0, -1).applyQuaternion(this.shipView.quat);
    const s = this.sim.ship;
    this.reticleHot = false;
    if (this.lock) {
      const p = this.lock.pos;
      this._w.set(p.x - s.pos.x, p.z - s.pos.z, s.pos.y - p.y).normalize();
      this.reticleHot = this.distToShip(p) <= LASER.range && nose.dot(this._w) > LASER.cone;
    }
    if ((this.fireOnce || this.held || keys.has('KeyG')) && this.cdL <= 0) {
      this.cdL = LASER.cd;
      const end = this.reticleHot ? jitter(this.lock.pos, 0.018) : snapshot(s.pos);
      if (!this.reticleHot) move(end, fromRender(nose, this._u), LASER.range);
      const v = this.reticleHot ? this.lock.vel : s.vel;
      for (const name of ['portGun', 'starboardGun']) {
        this.beam(this.weaponOrigin(name), end, [0.8, 4.6, 3.8], s.vel, v);
      }
      this.sfx.laser(0.87);
      if (this.reticleHot) {
        this.boom(end, 0.017, 0.21, v);
        this.damage(this.lock, LASER.dmg);
      }
    }
    this.fireOnce = false;
    this.agents = this.agents.filter((a) => a.alive);
  }

  stepAgent(a, dt) {
    const ship = this.sim.ship,
      t = ship.pos,
      p = a.pos;
    a.age += dt;
    const r = this._v.set(t.x - p.x, t.y - p.y, t.z - p.z);
    const d = r.length() || 0.0001;
    r.multiplyScalar(1 / d);
    // Approach on a tangent and pull away before reaching the cockpit.
    // Heavy frigates hold a wider orbit and fire slower, harder salvos.
    const stand = a.heavy ? 2.34 : 1.11 + 0.24 * Math.sin(this.t * 0.77 + a.phase);
    const close = THREE.MathUtils.clamp((d - stand) * 1.37, -1.48, a.heavy ? 1.36 : 2.62);
    const tangent = this._w.set(-r.y, r.x, 0);
    if (tangent.lengthSq() < 0.008) tangent.set(0, -r.z, r.y);
    tangent.normalize();
    const strafing = THREE.MathUtils.smoothstep(a.age, 1.35, 6.1);
    const strafe = (a.heavy ? 0.071 : 0.145) * strafing + 0.043 * Math.sin(this.t * 0.86 + a.phase);
    const rise = this._u.crossVectors(r, tangent).multiplyScalar(0.075 * Math.cos(this.t * 1.65 + a.phase));
    const dv = tangent
      .multiplyScalar(strafe * a.side)
      .add(rise)
      .addScaledVector(r, close);
    dv.x += ship.vel.x - a.vel.x;
    dv.y += ship.vel.y - a.vel.y;
    dv.z += ship.vel.z - a.vel.z;
    dv.clampLength(0, (a.heavy ? 1.2 : 2.18) * dt);
    move(a.vel, dv, 1);
    a.faceR.set(r.x, r.z, -r.y);
    a.cLaser -= dt;
    a.cTorp -= dt;
    if (a.cLaser <= 0 && d < (a.heavy ? 4.12 : 2.92)) {
      a.cLaser = (a.heavy ? 2.38 : 1.89) + Math.random() * 0.95;
      const chance = THREE.MathUtils.clamp(0.8 - d * 0.104 - ship.drive.relative.len() * 0.14, 0.15, 0.8);
      const hit = Math.random() < chance;
      const impact = jitter(t, hit ? 0.006 : 0.181);
      this.beam(p, impact, [5.6, 0.22, 0.115], a.vel, ship.vel);
      this.sfx.laser(0.42 * this.att0(p));
      if (hit && this.invulnT <= 0) {
        this.damage('player', a.heavy ? 11 : 6);
        this.boom(impact, 0.005, 0.24, ship.vel);
      }
    }
    if (a.cTorp <= 0 && d > 0.94 && d < 7.8) {
      a.cTorp = (a.heavy ? 5.7 : 12) + Math.random() * 3;
      this.spawnTorp('foe', p, a.vel, 'player');
    }
  }

  stepTorp(tp, dt) {
    tp.life -= dt;
    const target = tp.target === 'player' ? this.sim.ship : tp.target;
    const tracking = tp.target === 'player' || target.alive;
    if (tp.life <= 0 || !tracking) {
      tp.alive = false;
      this.scene.remove(tp.mesh);
      this.boom(tp.pos, 0.019, 0.39, tp.vel);
      return;
    }
    const p = tp.pos,
      prior = tp.previous;
    const to = this._v.set(prior.x - p.x, prior.y - p.y, prior.z - p.z);
    const speed = Math.min(TORP.relMax, tp.speed + TORP.accel * dt);
    tp.speed = speed;
    const relative = this._w.set(tp.vel.x - target.vel.x, tp.vel.y - target.vel.y, tp.vel.z - target.vel.z);
    const steer = to
      .setLength(speed)
      .sub(relative)
      .clampLength(0, TORP.accel * dt);
    move(tp.vel, steer, 1);
    const next = this._u.copy(p).addScaledVector(tp.vel, dt);
    const fuse = tp.target === 'player' ? 0.027 : target.o.radiusKm * 0.76;
    if (closestPass(p, next, prior, target.pos) < fuse) {
      tp.alive = false;
      this.scene.remove(tp.mesh);
      const player = tp.target === 'player';
      this.boom(target.pos, player ? 0.009 : 0.056, 0.46, target.vel);
      this.sfx.boom(Math.max(0.24, this.att0(target.pos)) * 0.49);
      this.damage(tp.target, player ? TORP.dmgPlayer : TORP.dmg);
      return;
    }
    Object.assign(prior, target.pos);
    Object.assign(p, next);
  }

  weaponOrigin(name) {
    const ship = this.sim.ship;
    const anchor = this.shipView.muzzles[name];
    this._w.copy(anchor.position).applyQuaternion(this.shipView.quat);
    fromRender(this._w, this._v);
    return { x: ship.pos.x + this._v.x, y: ship.pos.y + this._v.y, z: ship.pos.z + this._v.z };
  }

  firePlayerTorpedo() {
    if (!this.active || this.cdT > 0) return;
    if (!this.lock) {
      this.ui.toast('No target locked', 1200);
      return;
    }
    if (this.distToShip(this.lock.pos) > TORP.range) {
      this.ui.toast('Target out of range', 1200);
      return;
    }
    this.cdT = TORP.cd;
    this.spawnTorp('fed', this.weaponOrigin('torpedo'), this.sim.ship.vel, this.lock);
  }

  cycleTarget() {
    if (!this.active) return;
    const p = this.sim.ship.pos;
    const foes = this.agents.filter((a) => a.alive).sort((a, b) => dist2(a.pos, p) - dist2(b.pos, p));
    this.lock = foes.length ? foes[(foes.indexOf(this.lock) + 1) % foes.length] : null;
    this.slew = !!this.lock;
    if (this.lock) {
      this.shipView.angVel.setScalar(0);
      this.sfx.lock();
    }
  }

  spawnTorp(side, origin, velocity, target) {
    const p = target === 'player' ? this.sim.ship.pos : target.pos;
    const delta = this._u.set(p.x - origin.x, p.y - origin.y, p.z - origin.z).normalize();
    const mesh = new THREE.Mesh(torpGeo, side === 'foe' ? torpMatFoe : torpMatFed);
    this.scene.add(mesh);
    const vel = snapshot(velocity);
    move(vel, delta, TORP.speed);
    this.torps.push({
      side,
      target,
      alive: true,
      life: TORP.life,
      speed: TORP.speed,
      mesh,
      pos: snapshot(origin),
      vel,
      previous: snapshot(p),
    });
    this.sfx.torp(Math.max(0.3, this.att0(origin)));
  }

  damage(target, amount) {
    if (target === 'player') {
      if (this.invulnT > 0 || !this.active) return;
      this.playerHp = Math.max(0, this.playerHp - amount);
      this.dmgFlash = Math.min(1, this.dmgFlash + 0.44);
      this.sfx.hit();
      if (this.playerHp === 0) {
        this.boom(this.sim.ship.pos, 0.034, 1.54, this.sim.ship.vel, true);
        this.sfx.boom(0.82, true);
        this.deathT = 1.35;
        this.stopInput();
      }
      return;
    }
    if (!target?.alive) return;
    this.sfx.impact(Math.max(0.28, this.att0(target.pos)) * 0.76);
    target.hp -= amount;
    if (target.hp > 0) return;
    target.alive = false;
    this.boom(target.pos, target.heavy ? 0.169 : 0.103, 1.15, target.vel, true);
    this.sfx.boom(Math.max(0.23, this.att0(target.pos)) * 0.77, true);
    this.kills++;
    this.fleet.remove(target.o);
    if (target === this.lock) {
      this.lock = null;
      this.reticleHot = false;
    }
    if (!this.agents.some((a) => a.alive)) {
      const repair = Math.min(PLAYER_HP - this.playerHp, 18);
      this.ui.toast(
        'Wave ' +
          this.wave +
          ' cleared' +
          (repair ? ' · Hull +' + Math.round((100 * repair) / PLAYER_HP) + '%' : ''),
        2900
      );
      this.playerHp = Math.min(PLAYER_HP, this.playerHp + 18);
      this.waveT = 5.4;
    }
  }

  // Laser flashes and debris inherit local orbital drift. Aging them before
  // a new salvo leaves weapons attached to their muzzles on the firing frame.
  ageEffects(dt) {
    for (const b of this.beams) {
      b.t += dt;
      move(b.a, b.va, dt);
      move(b.b, b.vb, dt);
      if (b.t >= b.dur) {
        b.mesh.visible = false;
        this.beamPool.push(b.mesh);
      }
    }
    this.beams = this.beams.filter((b) => b.t < b.dur);
    for (const f of this.fx) {
      f.t += dt;
      move(f.pos, f.velocity, dt);
      if (f.t >= f.dur) this._clearFx(f);
    }
    this.fx = this.fx.filter((f) => f.t < f.dur);
  }
  // ---------- visuals ----------
  beam(a, b, rgb, va, vb) {
    let mesh = this.beamPool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          transparent: true,
          toneMapped: false,
          blending: THREE.AdditiveBlending,
          depthWrite: false, // glowing energy, not a solid rod
        })
      );
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    }
    mesh.visible = true;
    mesh.material.color.setRGB(rgb[0], rgb[1], rgb[2]);
    this.beams.push({ a: { ...a }, b: { ...b }, va: snapshot(va), vb: snapshot(vb), t: 0, dur: 0.112, mesh });
  }

  boom(pos, r, dur, velocity, big = false) {
    // small laser sparks stay cheap + procedural; big hits get the flipbook
    // fireball instead of the solid core/shell (which would blow out over it)
    let core = null,
      shell = null;
    if (!big) {
      core = new THREE.Mesh(
        boomGeo,
        new THREE.MeshBasicMaterial({
          transparent: true,
          toneMapped: false,
          color: new THREE.Color(9, 7, 4),
        })
      );
      shell = new THREE.Mesh(
        boomGeo,
        new THREE.MeshBasicMaterial({
          transparent: true,
          toneMapped: false,
          color: new THREE.Color(4.5, 1.2, 0.3),
        })
      );
      core.frustumCulled = shell.frustumCulled = false;
      this.scene.add(core);
      this.scene.add(shell);
    }
    // real explosions get the full kit: birth flash + flipbook fireball +
    // light pulse on nearby hulls + shockwave ring + dragged embers, and for
    // warm (hull) blasts also tumbling debris and lingering dark smoke
    let ring = null,
      anim = null,
      flash = null;
    const embers = [],
      smokes = [],
      debris = [];
    if (big) {
      anim = this.animPool.pop();
      if (!anim) {
        const tex = exploTex.clone();
        tex.repeat.set(1 / EXPLO_COLS, 1 / EXPLO_ROWS);
        anim = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: tex,
            transparent: true,
            depthWrite: false,
            toneMapped: false,
            blending: THREE.AdditiveBlending,
          })
        );
        anim.frustumCulled = false;
        this.scene.add(anim);
      }
      anim.visible = true;
      anim.material.color.copy(EXPLO_WARM);
      anim.material.opacity = 1;
      anim.material.rotation = Math.random() * Math.PI * 2; // vary so repeats don't twin
      flash = this.flashPool.pop();
      if (!flash) {
        flash = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: flashTex,
            transparent: true,
            depthWrite: false,
            toneMapped: false,
            blending: THREE.AdditiveBlending,
          })
        );
        flash.frustumCulled = false;
        this.scene.add(flash);
      }
      flash.visible = true;
      flash.material.color.setRGB(3.4, 3.0, 2.5);
      ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          transparent: true,
          toneMapped: false,
          side: THREE.DoubleSide,
          depthWrite: false,
          color: new THREE.Color(7, 3.2, 0.8),
        })
      );
      ring.frustumCulled = false;
      this.scene.add(ring);
      for (let i = 0; i < 22; i++) {
        const em = new THREE.Mesh(
          emberGeo,
          new THREE.MeshBasicMaterial({
            transparent: true,
            toneMapped: false,
            color: new THREE.Color(9, 4.5, 1.2),
          })
        );
        em.frustumCulled = false;
        this.scene.add(em);
        embers.push({ mesh: em, dir: randDir(), sp: r * (0.9 + Math.random() * 2.6) });
      }
      {
        for (let i = 0; i < 3; i++) {
          let spr = this.smokePool.pop();
          if (!spr) {
            spr = new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: smokeTex,
                transparent: true,
                depthWrite: false, // NORMAL blending: dark smoke reads
              })
            );
            spr.frustumCulled = false;
            this.scene.add(spr);
          }
          spr.visible = true;
          spr.material.color.setRGB(0.085, 0.085, 0.098);
          spr.material.opacity = 0;
          smokes.push({
            spr,
            dir: randDir(),
            off: r * (0.15 + Math.random() * 0.5),
            rot0: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 0.7,
            sc: 0.8 + Math.random() * 0.5,
          });
        }
        for (let i = 0; i < 8; i++) {
          let mesh = this.debrisPool.pop();
          if (!mesh) {
            mesh = new THREE.Mesh(debrisGeo, new THREE.MeshBasicMaterial({ color: 0x16181d, transparent: true }));
            mesh.frustumCulled = false;
            this.scene.add(mesh);
          }
          mesh.visible = true;
          mesh.material.opacity = 1;
          debris.push({
            mesh,
            dir: randDir(),
            sp: r * (0.5 + Math.random() * 1.6),
            av: { x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 9, z: (Math.random() - 0.5) * 9 },
            sc: r * (0.012 + Math.random() * 0.02),
          });
        }
      }
    }
    // fire phase = the dur the caller asked for; warm blasts keep smoking longer
    const durAll = big ? dur * 1.9 : dur;
    this.fx.push({
      pos: snapshot(pos),
      velocity: snapshot(velocity),
      t: 0,
      dur: durAll,
      durF: dur,
      r,
      core,
      shell,
      ring,
      embers,
      anim,
      flash,
      smokes,
      debris,
    });
  }

  _clearFx(f) {
    for (const mesh of [f.core, f.shell, f.ring, ...f.embers.map((e) => e.mesh)]) {
      if (!mesh) continue;
      this.scene.remove(mesh);
      mesh.material.dispose();
    }
    // pooled pieces: hide + recycle (sprites keep their texture clones)
    if (f.anim) {
      f.anim.visible = false;
      this.animPool.push(f.anim);
    }
    if (f.flash) {
      f.flash.visible = false;
      this.flashPool.push(f.flash);
    }
    if (f.smokes)
      for (const s of f.smokes) {
        s.spr.visible = false;
        this.smokePool.push(s.spr);
      }
    if (f.debris)
      for (const d of f.debris) {
        d.mesh.visible = false;
        this.debrisPool.push(d.mesh);
      }
  }

  // place combat visuals relative to the focus (floating origin)
  place(fPos, camera) {
    if (!this.live) return;
    this.flashLight.intensity = 0;
    const camP = camera ? camera.position : null;
    for (const tp of this.torps) {
      this._p.x = tp.pos.x - fPos.x;
      this._p.y = tp.pos.y - fPos.y;
      this._p.z = tp.pos.z - fPos.z;
      toRender(this._p, tp.mesh.position);
    }
    for (const b of this.beams) {
      const m = b.mesh;
      this._p.x = b.a.x - fPos.x;
      this._p.y = b.a.y - fPos.y;
      this._p.z = b.a.z - fPos.z;
      toRender(this._p, this._u); // A (render)
      this._p.x = b.b.x - b.a.x;
      this._p.y = b.b.y - b.a.y;
      this._p.z = b.b.z - b.a.z;
      toRender(this._p, this._v); // A->B (render)
      const L = this._v.length() || 1e-6;
      m.position.copy(this._u).addScaledVector(this._v, 0.5);
      // Fade only a grazing pass across the camera.
      let fade = 1;
      if (camP) {
        this._w.copy(this._u).sub(camP);
        const s01 = Math.min(1, Math.max(0, -this._w.dot(this._v) / (L * L)));
        const dNear = this._w.addScaledVector(this._v, s01).length();
        fade = Math.min(1, dNear / 0.022);
      }
      m.quaternion.setFromUnitVectors(FWDZ, this._v.multiplyScalar(1 / L));
      m.scale.set(0.00057, 0.00057, L);
      m.material.opacity = (1 - b.t / b.dur) * fade;
    }
    for (const f of this.fx) {
      const kA = f.t / f.dur; // whole-effect age (incl. smoke tail)
      const kf = Math.min(1, f.t / f.durF); // fire-phase age
      const e = 1 - (1 - kf) * (1 - kf);
      this._p.x = f.pos.x - fPos.x;
      this._p.y = f.pos.y - fPos.y;
      this._p.z = f.pos.z - fPos.z;
      toRender(this._p, this._u); // render-space centre of this fx
      if (f.core) {
        // procedural spark core (small hits only)
        f.core.position.copy(this._u);
        f.shell.position.copy(this._u);
        f.core.scale.setScalar(Math.max(0.00074, f.r * (0.15 + 0.5 * e)));
        f.shell.scale.setScalar(Math.max(0.00082, f.r * (0.2 + 0.8 * e)));
        f.core.material.opacity = Math.pow(1 - kf, 1.6);
        f.shell.material.opacity = (1 - kf) * 0.8;
      }
      if (f.anim) {
        // flipbook fireball, billboarded
        f.anim.position.copy(this._u);
        const fr = Math.min(EXPLO_FRAMES - 1, (kf * EXPLO_FRAMES) | 0);
        f.anim.material.map.offset.set(
          (fr % EXPLO_COLS) / EXPLO_COLS,
          1 - (((fr / EXPLO_COLS) | 0) + 1) / EXPLO_ROWS
        );
        const sc = f.r * (2.2 + 1.1 * e); // fireball swells as it burns
        f.anim.scale.set(sc, sc, 1);
        f.anim.material.opacity = kf >= 1 ? 0 : 1; // atlas carries its own fade
      }
      if (f.flash) {
        // birth flash: bright kernel, gone in ~0.14 durF
        const kFl = Math.min(1, f.t / (f.durF * 0.14));
        f.flash.position.copy(this._u);
        const sc = f.r * (0.7 + 2.0 * kFl);
        f.flash.scale.set(sc, sc, 1);
        f.flash.material.opacity = Math.pow(1 - kFl, 1.8) * 0.85;
      }
      if (f.flash) {
        const power = 3.36 * f.r * f.r * Math.pow(1 - kf, 2.4);
        if (power > this.flashLight.intensity) {
          this.flashLight.position.copy(this._u);
          this.flashLight.intensity = power;
        }
      }
      if (f.ring) {
        // shockwave: fast expand, hard fade, billboard
        f.ring.position.copy(this._u);
        if (camera) f.ring.quaternion.copy(camera.quaternion);
        f.ring.scale.setScalar(Math.max(0.00074, f.r * (0.3 + 3.6 * e)));
        f.ring.material.opacity = Math.pow(1 - kf, 2.2) * 0.85;
      }
      for (const em of f.embers) {
        // sparks: drag bleeds their speed
        const dd = (1 - Math.exp(-1.7 * f.t)) / 1.7;
        const kE = Math.min(1, f.t / (f.durF * 1.3)); // embers outlive the fire a little
        this._p.x = f.pos.x + em.dir.x * em.sp * dd - fPos.x;
        this._p.y = f.pos.y + em.dir.y * em.sp * dd - fPos.y;
        this._p.z = f.pos.z + em.dir.z * em.sp * dd - fPos.z;
        toRender(this._p, em.mesh.position);
        em.mesh.scale.setScalar(Math.max(0.0013, f.r * 0.1 * (1 - kE)));
        em.mesh.material.opacity = 1 - kE;
      }
      for (const s of f.smokes) {
        // dark smoke blooms after the fire peak
        const s0 = f.durF * 0.3;
        if (f.t <= s0) {
          s.spr.material.opacity = 0;
          continue;
        }
        const ks = Math.min(1, (f.t - s0) / (f.dur - s0));
        const drift = s.off * (0.5 + 0.8 * ks);
        this._p.x = f.pos.x + s.dir.x * drift - fPos.x;
        this._p.y = f.pos.y + s.dir.y * drift - fPos.y;
        this._p.z = f.pos.z + s.dir.z * drift - fPos.z;
        toRender(this._p, s.spr.position);
        const sc = f.r * s.sc * (1.3 + 2.6 * ks);
        s.spr.scale.set(sc, sc, 1);
        s.spr.material.rotation = s.rot0 + s.spin * f.t;
        s.spr.material.opacity = 0.58 * (ks < 0.22 ? ks / 0.22 : 1 - (ks - 0.22) / 0.78);
      }
      for (const d of f.debris) {
        // tumbling hull chunks
        const dd = (1 - Math.exp(-0.9 * f.t)) / 0.9;
        this._p.x = f.pos.x + d.dir.x * d.sp * dd - fPos.x;
        this._p.y = f.pos.y + d.dir.y * d.sp * dd - fPos.y;
        this._p.z = f.pos.z + d.dir.z * d.sp * dd - fPos.z;
        toRender(this._p, d.mesh.position);
        d.mesh.rotation.set(d.av.x * f.t, d.av.y * f.t, d.av.z * f.t);
        d.mesh.scale.setScalar(d.sc);
        // fire-lit early, cooling to near-black wreckage
        d.mesh.material.color.setRGB(0.45 * (1 - kf) + 0.06, 0.25 * (1 - kf) + 0.06, 0.12 * (1 - kf) + 0.07);
        d.mesh.material.opacity = kA < 0.7 ? 1 : Math.max(0, 1 - (kA - 0.7) / 0.3);
      }
    }
  }

  hud(camera, fPos) {
    if (!this.live) return;
    if (this.t - this.lastHud > 0.067) {
      const pct = Math.round((this.playerHp / PLAYER_HP) * 100);
      const colour = pct > 50 ? 'var(--acc)' : pct > 25 ? 'var(--acc2)' : '#ff8277';
      if (this.hpEl.style.color !== colour) this.hpEl.style.color = colour;
      write(this.hpEl, pct + '%');
      write(this.killsEl, String(this.kills));
      write(this.waveEl, String(this.wave || '—'));
      const seconds = Math.max(0, Math.ceil(this.cdT));
      write(this.missile.querySelector('kbd'), seconds ? seconds + 's' : 'T');
      if (this.missile.disabled !== (seconds > 0 || !this.lock))
        this.missile.disabled = seconds > 0 || !this.lock;
      if (this.cycle.disabled !== !this.lock) this.cycle.disabled = !this.lock;
      this.salvo.classList.toggle('ready', this.reticleHot);
      this.lastHud = this.t;
    }
    this.dmgEl.style.opacity = (this.dmgFlash * 0.65).toFixed(2);
    this.retEl.classList.toggle('hot', this.reticleHot);
    const b = this.lock;
    let visible = false,
      mark = false;
    if (b?.alive) {
      this._p.x = b.pos.x - fPos.x;
      this._p.y = b.pos.y - fPos.y;
      this._p.z = b.pos.z - fPos.z;
      const v = toRender(this._p, this._v).applyMatrix4(camera.matrixWorldInverse);
      const forward = v.z < 0;
      const x = (v.x * camera.projectionMatrix.elements[0]) / Math.max(0.0001, Math.abs(v.z));
      const y = (-v.y * camera.projectionMatrix.elements[5]) / Math.max(0.0001, Math.abs(v.z));
      const width = innerWidth,
        height = innerHeight;
      visible = forward && Math.abs(x) < 1 - Math.min(0.54, 190 / width) && y > -0.75 && y < 0.64;
      const d = this.distToShip(b.pos),
        hp = Math.ceil((100 * b.hp) / b.maxHp);
      if (visible) {
        const span = THREE.MathUtils.clamp(
          (b.o.radiusKm * height * camera.projectionMatrix.elements[5]) / Math.abs(v.z),
          38,
          Math.min(240, width * 0.48)
        );
        this.tgtEl.style.transform =
          'translate3d(' + (x + 1) * width * 0.5 + 'px,' + (y + 1) * height * 0.5 + 'px,0) translate(-50%,-50%)';
        this.tgtEl.style.width = this.tgtEl.style.height = Math.round(span) + 'px';
        write(this.tgtTxt, b.name + ' · ' + fmtKm(d) + ' · ' + hp + '%');
        this.tgtEl.classList.toggle('hot', this.reticleHot);
      } else {
        // Keep the turn indicator clear of the instrument strip and radar.
        mark = true;
        const a = Math.atan2(y, x);
        const X = width * 0.5 + (width * 0.41 - 10) * Math.cos(a);
        const Y = height * 0.48 + (height * 0.34 - 24) * Math.sin(a);
        this.arrow.style.transform = 'translate3d(' + X + 'px,' + Y + 'px,0) rotate(' + a + 'rad)';
      }
    }
    this.tgtEl.style.display = visible ? 'block' : 'none';
    if (this.arrow.hidden === mark) this.arrow.hidden = !mark;
    this.drawRadar();
  }
  drawRadar() {
    const ctx = this.radarCtx,
      W = this.radarCv.width,
      cx = W / 2,
      cy = W / 2;
    const R = W / 2 - 18,
      k = R / RADAR_KM;
    ctx.clearRect(0, 0, W, W);
    // hull-integrity ring on the rim: full sweep = 100%, depletes clockwise
    const hp = Math.max(0, Math.min(1, this.playerHp / PLAYER_HP));
    const hpCol = hp > 0.5 ? '#89edd5' : hp > 0.25 ? '#ffb35c' : '#ff5c4c';
    const rim = W / 2 - 7;
    ctx.lineCap = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(108,214,193,.12)';
    ctx.beginPath();
    ctx.arc(cx, cy, rim, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = hpCol;
    ctx.beginPath();
    ctx.arc(cx, cy, rim, -Math.PI / 2, -Math.PI / 2 + hp * Math.PI * 2);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // rings + crosshair
    ctx.strokeStyle = 'rgba(108,214,193,.22)';
    ctx.lineWidth = 1.5;
    for (const rr of [3, 6, 9]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rr * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - R, cy);
    ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R);
    ctx.lineTo(cx, cy + R);
    ctx.stroke();
    // sweep
    const ang = (this.t * 1.1) % (Math.PI * 2);
    const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
    grad.addColorStop(0, 'rgba(100,255,209,0)');
    grad.addColorStop(1, 'rgba(100,255,209,.5)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
    ctx.stroke();

    // blips in the ship's nose-up frame
    const s = this.sim.ship;
    this._q.copy(this.shipView.quat).invert();
    const blip = (pos, style, size, ring) => {
      this._p.x = pos.x - s.pos.x;
      this._p.y = pos.y - s.pos.y;
      this._p.z = pos.z - s.pos.z;
      toRender(this._p, this._v).applyQuaternion(this._q);
      let px = this._v.x * k,
        py = this._v.z * k;
      const rr = Math.hypot(px, py);
      let dim = 1;
      if (rr > R) {
        px *= R / rr;
        py *= R / rr;
        dim = 0.35;
      }
      ctx.globalAlpha = dim;
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.arc(cx + px, cy + py, size, 0, Math.PI * 2);
      ctx.fill();
      if (ring) {
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx + px, cy + py, size + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    for (const tp of this.torps) blip(tp.pos, 'rgba(255,170,60,.9)', 2.5, false);
    for (const a of this.agents) {
      blip(a.pos, a.heavy ? '#ffb65c' : '#ff695d', a.heavy ? 7 : 5, a === this.lock);
    }
    // own ship
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx, cy + 4);
    ctx.moveTo(cx - 4, cy + 1);
    ctx.lineTo(cx + 4, cy + 1);
    ctx.stroke();
    // hull % label
    ctx.fillStyle = hpCol;
    ctx.font = 'bold 22px "SF Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HULL ' + Math.round(hp * 100) + '%', cx, W - 26);
  }

  // ---------- helpers ----------
  distToShip(p) {
    const s = this.sim.ship.pos;
    return Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z);
  }

  att0(p) {
    return Math.max(0, 1 - this.distToShip(p) / 13);
  }
  nearestFoe() {
    const p = this.sim.ship.pos;
    let best = null,
      distance = Infinity;
    for (const a of this.agents) {
      const d = dist2(a.pos, p);
      if (a.alive && d < distance) {
        best = a;
        distance = d;
      }
    }
    return best;
  }
}

// shared geometry/materials (HDR colors + toneMapped:false -> bloom lifts them)
const torpGeo = new THREE.SphereGeometry(0.0031, 10, 8);
const torpMatFed = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.4, 0.8), toneMapped: false });
const torpMatFoe = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1.2, 0.5), toneMapped: false });
const beamGeo = new THREE.BoxGeometry(1, 1, 1);
const boomGeo = new THREE.SphereGeometry(1, 18, 12);
const ringGeo = new THREE.RingGeometry(0.82, 1.0, 48);
const emberGeo = new THREE.SphereGeometry(0.05, 6, 5);

// Procedurally rendered explosion kit, no texture files:
//   exploTex: 6x6 radial fireball flipbook (white-hot core cooling through
//     orange to deep red), drawn for additive blending, so no dark smoke
//     frames (black adds nothing); the smoke is its own NORMAL-blended layer.
//   smokeTex/flashTex: soft puffs for the lingering smoke and the birth flash.
// Small laser sparks stay procedural spheres; the kit spins up for r >= 0.5.
const EXPLO_COLS = 6,
  EXPLO_ROWS = 6,
  EXPLO_FRAMES = 36;
const EXPLO_WARM = new THREE.Color(1.35, 1.18, 1.02);

function fireRamp(a) {
  // fire colour by age 0..1: white -> amber -> ember red
  const S = [
    [255, 255, 244],
    [255, 228, 140],
    [255, 158, 54],
    [219, 84, 28],
    [122, 32, 14],
    [54, 16, 8],
  ];
  const x = Math.max(0, Math.min(0.999, a)) * (S.length - 1);
  const i = x | 0,
    f = x - i,
    A = S[i],
    B = S[i + 1];
  return [
    Math.round(A[0] + (B[0] - A[0]) * f),
    Math.round(A[1] + (B[1] - A[1]) * f),
    Math.round(A[2] + (B[2] - A[2]) * f),
  ];
}
function blobGrad(g, x, y, r, c, a) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`);
  gr.addColorStop(0.55, `rgba(${c[0]},${c[1]},${c[2]},${(a * 0.5).toFixed(3)})`);
  gr.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
function makeExploAtlas() {
  const F = 160,
    cv = document.createElement('canvas');
  cv.width = F * EXPLO_COLS;
  cv.height = F * EXPLO_ROWS;
  const g = cv.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  let s = 987654321; // deterministic turbulence: same blob flies coherently across frames
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const blobs = [];
  for (let i = 0; i < 26; i++) {
    const an = rnd() * Math.PI * 2,
      up = rnd() * 2 - 1,
      rr = Math.sqrt(1 - up * up);
    blobs.push({
      x: Math.cos(an) * rr,
      y: up * 0.92,
      fly: 0.2 + rnd() * 0.8,
      sz: 0.14 + rnd() * 0.17,
      ph: rnd() * 0.3,
    });
  }
  for (let n = 0; n < EXPLO_FRAMES; n++) {
    const p = n / (EXPLO_FRAMES - 1);
    const cx = (n % EXPLO_COLS) * F + F / 2,
      cy = ((n / EXPLO_COLS) | 0) * F + F / 2;
    const R = F * 0.47;
    const grow = 1 - Math.pow(1 - Math.min(1, p * 1.18), 2); // fast expand, then coast
    const fade = p < 0.62 ? 1 : Math.pow(1 - (p - 0.62) / 0.38, 1.5);
    const coreR = R * (0.16 + 0.36 * grow) * (1 - p * 0.72); // white-hot heart
    if (coreR > 1) blobGrad(g, cx, cy, coreR, fireRamp(p * 0.5), 0.95 * fade);
    for (const b of blobs) {
      // turbulent shell
      const a = (p - b.ph) / (1 - b.ph);
      if (a <= 0) continue;
      const d = R * b.fly * grow * (0.35 + 0.65 * a);
      const sz = R * b.sz * (0.55 + 0.85 * Math.sin(Math.PI * Math.min(1, a * 1.05))) * (0.55 + 0.45 * grow);
      if (sz < 1) continue;
      blobGrad(g, cx + b.x * d, cy + b.y * d, sz, fireRamp(0.1 + 0.9 * a), (1 - a * a) * fade);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function makePuffTex(core) {
  // soft round puff; core sets the bright plateau width
  const S = 128,
    cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(core, 'rgba(255,255,255,0.82)');
  gr.addColorStop(0.82, 'rgba(255,255,255,0.16)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
let exploTex, smokeTex, flashTex;
const debrisGeo = new THREE.TetrahedronGeometry(1);

function dist2(a, b) {
  const dx = a.x - b.x,
    dy = a.y - b.y,
    dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}
function randDir() {
  const u = Math.random() * 2 - 1,
    th = Math.random() * Math.PI * 2,
    r = Math.sqrt(1 - u * u);
  return { x: r * Math.cos(th), y: r * Math.sin(th), z: u };
}
function jitter(p, m) {
  return {
    x: p.x + (Math.random() - 0.5) * m,
    y: p.y + (Math.random() - 0.5) * m,
    z: p.z + (Math.random() - 0.5) * m,
  };
}
