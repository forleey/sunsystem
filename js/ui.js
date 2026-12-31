// Sliders, HUD, body labels.
import * as THREE from 'three';
import { fmtKm, fmtSpeed, fmtWarp, C_KMS } from './data.js?v=116';
import { toRender } from './scene.js?v=116';

const $ = (id) => document.getElementById(id);
const write = (id, value) => {
  const el = $(id);
  if (el.textContent !== value) el.textContent = value;
};

export class UI {
  constructor(sim, onFocus, extraNames = []) {
    this.sim = sim;
    this.state = { warp: 1, sizeMult: 1, shipG: 0.05, bloom: 0.72, trails: true, labels: true };
    this.onFocus = onFocus;
    this.labelEls = new Map();
    this.tmp = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.taken = [];

    const bindLog = (slider, label, fmt, set) => {
      $(slider).addEventListener('input', (e) => {
        const v = Math.pow(10, parseFloat(e.target.value));
        $(label).textContent = fmt(v);
        set(v);
      });
    };
    bindLog('s-warp', 'v-warp', fmtWarp, (v) => {
      this.state.warp = v;
    });
    bindLog(
      's-psize',
      'v-psize',
      (v) => (v < 1.05 ? '1× (real)' : Math.round(v) + '×'),
      (v) => {
        this.state.sizeMult = v;
      }
    );
    $('s-g').addEventListener('input', (e) => {
      sim.gMult = parseFloat(e.target.value);
      $('v-g').textContent = sim.gMult.toFixed(2) + '×';
    });
    // Cruise limit as a fraction of the speed of light.
    bindLog(
      's-shipg',
      'v-shipg',
      (v) => (v >= 10 ? Math.round(v) : v >= 1 ? v.toFixed(1) : v.toFixed(2)) + ' c',
      (v) => {
        this.state.shipG = v;
      }
    );
    $('s-bloom').addEventListener('input', (e) => {
      this.state.bloom = parseFloat(e.target.value);
      $('v-bloom').textContent = this.state.bloom.toFixed(2);
    });
    $('c-rel').addEventListener('change', (e) => {
      sim.relativistic = e.target.checked;
    });
    $('c-trails').addEventListener('change', (e) => {
      this.state.trails = e.target.checked;
    });
    $('c-labels').addEventListener('change', (e) => {
      this.state.labels = e.target.checked;
      $('labels').hidden = !e.target.checked;
    });
    $('b-reset').addEventListener('click', () => this.resetDefaults());
    $('b-ship').addEventListener('click', () => {
      sim.resetShip();
      this.toast('Ship returned to Earth orbit');
    });
    this.panels = ['settings', 'help'];
    for (const name of this.panels) {
      $(name + 'Head').addEventListener('click', () => {
        const open = $(name).classList.contains('closed');
        this.collapse();
        this.fold(name, !open);
      });
    }

    const sel = $('focus');
    const names = ['Starship', ...sim.bodies.map((b) => b.name), ...extraNames, 'Andromeda'];
    for (const n of names) {
      const o = document.createElement('option');
      o.value = n;
      o.textContent = n;
      sel.appendChild(o);
    }
    sel.value = 'Earth';
    sel.addEventListener('change', (e) => onFocus(e.target.value));
  }

  fold(name, closed) {
    $(name).classList.toggle('closed', closed);
    $(name + 'Head').setAttribute('aria-expanded', String(!closed));
    $(name + 'Body').hidden = closed;
  }

  collapse() {
    let changed = false;
    for (const name of this.panels)
      if (!$(name).classList.contains('closed')) {
        this.fold(name, true);
        changed = true;
      }
    return changed;
  }

  resetDefaults() {
    const set = (id, v, evt = 'input') => {
      $(id).value = v;
      $(id).dispatchEvent(new Event(evt));
    };
    set('s-warp', 0);
    set('s-g', 1);
    set('s-psize', 0);
    set('s-shipg', -1.301);
    $('c-rel').checked = false;
    this.sim.relativistic = false;
    this.toast('Realistic defaults restored');
  }

  setWarp(w) {
    this.state.warp = w;
    $('s-warp').value = Math.log10(Math.max(1, w));
    $('v-warp').textContent = fmtWarp(w);
  }

  setFocusSelect(name) {
    $('focus').value = name;
  }

  toast(msg, ms = 2600) {
    const t = $('toast');
    t.textContent = msg;
    t.style.opacity = 1;
    clearTimeout(this._tt);
    this._tt = setTimeout(() => {
      t.style.opacity = 0;
    }, ms);
  }

  // anchors: [{name, cls, getPos(V3out)}] in physics frame
  initLabels(anchors) {
    for (const a of anchors) this.addLabel(a);
  }

  // dynamic label registration (combat spawns raiders / drafts wingmen)
  addLabel(a) {
    const el = document.createElement('button');
    el.hidden = true;
    el.className = 'lbl' + (a.cls ? ' ' + a.cls : '');
    el.textContent = a.name;
    el.addEventListener('click', (e) => this.onFocus(a.name, e.shiftKey));
    $('labels').appendChild(el);
    this.labelEls.set(a.name, { el, a, w: Math.ceil(a.name.length * 7.4 + 19) });
  }

  removeLabel(name) {
    const rec = this.labelEls.get(name);
    if (!rec) return;
    rec.el.remove();
    this.labelEls.delete(name);
  }

  updateLabels(focusPos, camera, focusName, skip, surfaces, clearView = false) {
    const hidden = !this.state.labels || clearView;
    if ($('labels').hidden !== hidden) $('labels').hidden = hidden;
    if (hidden) return;
    const w = innerWidth,
      h = innerHeight;
    const taken = this.taken;
    taken.length = 0;
    const p0 = camera.position;
    for (const { el, a, w: width } of this.labelEls.values()) {
      const p = a.getPos();
      this.tmp.set(p.x - focusPos.x, p.y - focusPos.y, p.z - focusPos.z);
      const world = toRender(this.tmp, this.tmp);
      const v = this.direction.copy(world).sub(p0);
      const dist = v.length();
      v.normalize();
      world.applyMatrix4(camera.matrixWorldInverse);
      // Unresolved targets have a dedicated list in Navigation.
      const resolved = !a.radius || a.radius * h * camera.projectionMatrix.elements[5] >= dist;
      let show = resolved && a.name !== focusName && a.name !== skip && world.z < 0;
      if (show) {
        // Do not label a destination through the intervening planet.
        for (const { body, grp } of surfaces) {
          if (!grp.visible || body.name === a.name) continue;
          const x = grp.position.x - p0.x,
            y = grp.position.y - p0.y,
            z = grp.position.z - p0.z;
          const along = x * v.x + y * v.y + z * v.z;
          if (along <= 0 || along >= dist) continue;
          const r = body.r * grp.scale.x;
          if (x * x + y * y + z * z - along * along < r * r) {
            show = false;
            break;
          }
        }
      }
      if (show) {
        world.applyMatrix4(camera.projectionMatrix);
        const x = Math.round((world.x * 0.5 + 0.5) * w - width * 0.5),
          y = Math.round((0.5 - world.y * 0.5) * h - 36);
        show =
          x >= 6 &&
          x + width < w - 6 &&
          y > h * 0.14 &&
          y < h - 101 &&
          !taken.some((t) => x + width + 9 > t.x && x < t.end + 9 && Math.abs(y - t.y) < 27);
        if (show) {
          taken.push({ x, end: x + width, y });
          const transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
          if (el.style.transform !== transform) el.style.transform = transform;
        }
      }
      if (el.hidden === show) el.hidden = !show;
    }
  }

  updateHUD(extra) {
    const sim = this.sim,
      ship = sim.ship;
    write('h-warp', fmtWarp(this.state.warp) + (sim.relativistic ? '  ·  c-limit ON' : ''));
    const spd = extra.relSpeed != null ? extra.relSpeed : ship.speed();
    write(
      'h-speed',
      fmtSpeed(spd) +
        (spd > 0.01 * C_KMS && spd < 10 * C_KMS ? ` (${((spd / C_KMS) * 100).toFixed(1)}% c)` : '') +
        (extra.relName ? `  rel ${extra.relName}` : '')
    );
    write('h-throttle', ship.autopilot ? '100% AP' : Math.round(ship.throttle * 100) + '%');
    write(
      'h-acc',
      ship.lastG >= 1000 ? Math.round(ship.lastG).toLocaleString('en-US') + ' g' : ship.lastG.toFixed(1) + ' g'
    );
    write('h-near', extra.nearest);

    const ap = sim.apProgress();
    const apEl = $('ap');
    if (ap) {
      apEl.style.display = 'block';
      $('ap-txt').textContent = `AUTOPILOT ${ap.label} — ${ap.phase || 'ALIGN'} — ${fmtKm(ap.dist)} to go`;
      $('ap-bar').style.width = (ap.frac * 100).toFixed(2) + '%';
    } else {
      apEl.style.display = 'none';
    }
  }
}
