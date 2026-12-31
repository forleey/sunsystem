// Session-local finish overrides. Each authored vehicle owns its materials,
// including when two ships use the same source mesh.
const $ = (id) => document.getElementById(id);
const hex = (colour) => '#' + colour.getHexString();
const labelFor = (m) =>
  m.name.replace(/(^|[ _-])(\w)/g, (_, space, next) => (space ? ' ' : '') + next.toUpperCase());
const luminous = (m) => m.userData.ratedGlow !== undefined;

function part(parent, tag, text, style) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (style) el.className = style;
  parent.append(el);
  return el;
}

function palette(root) {
  const materials = new Set();
  root.traverse((node) => {
    if (!node.isMesh) return;
    for (const m of [node.material].flat()) if (m?.userData.finish) materials.add(m);
  });
  // Put the large structural finishes first, with emissive channels last.
  return [...materials].sort((a, b) => Number(luminous(a)) - Number(luminous(b)));
}

export class Editor {
  constructor({ stage, system, shipView, fleet, ui, getFocus, inspect, back, stopInput }) {
    Object.assign(this, { stage, system, shipView, fleet, ui, getFocus, inspect, back, stopInput });
    this.enabled = false;
    this.picker = $('edTarget');
    this.body = $('edBody');
    this.panel = $('editor');
    this.defaults = new WeakMap();
    for (const [name, options] of [
      ['Player', [['Starship', 'Vesper']]],
      ['Stations', fleet.objects.filter((o) => o.kind === 'station').map((o) => [o.name])],
      ['Ships', fleet.objects.filter((o) => o.kind === 'ship').map((o) => [o.name])],
      ['Worlds', [...system.entries.map((e) => [e.body.name]), [fleet.gate.name]]],
    ]) {
      const list = part(this.picker, 'optgroup');
      list.label = name;
      for (const [value, text = value] of options) list.append(new Option(text, value));
    }
    this.picker.addEventListener('change', () => this.select(this.picker.value));
    $('editorToggle').addEventListener('click', () => this.toggle());
    $('edClose').addEventListener('click', () => this.setEnabled(false));
    $('edCopy').addEventListener('click', async () => {
      const text = $('edReadout').value;
      try {
        await navigator.clipboard.writeText(text);
        $('edStatus').textContent = 'Copied';
      } catch {
        $('edReadout').focus();
        $('edReadout').select();
        $('edStatus').textContent = 'Text selected for manual copy';
      }
    });
    this.globalControls();
    stage.onResize.push(() => {
      if (this.enabled) this.frame();
    });
  }

  toggle() {
    this.setEnabled(!this.enabled);
  }

  setEnabled(on) {
    if (on === this.enabled) return;
    this.enabled = on;
    this.stopInput();
    document.body.classList.toggle('editor', on);
    $('editorToggle').setAttribute('aria-expanded', String(on));
    if (on) {
      this.previous = this.getFocus();
      this.ui.collapse();
      this.select(this.previous);
      this.picker.focus({ preventScroll: true });
    } else {
      this.stage.camera.clearViewOffset();
      this.back(this.previous);
      $('main').focus({ preventScroll: true });
    }
  }

  frame() {
    const w = innerWidth,
      h = innerHeight;
    const rect = this.panel.getBoundingClientRect();
    const bottom = rect.top > h * 0.27;
    const left = bottom ? 0 : rect.right,
      below = bottom ? h - rect.top : 0;
    this.stage.camera.setViewOffset(w, h, -left / 2, below / 2, w, h);
    const zoom = Math.min(w, h) / Math.max(1, Math.min(w - left, h - below));
    this.inspect(this.name, zoom);
  }

  async select(name) {
    if (!this.enabled) return;
    this.picker.value = name;
    if (!this.picker.value) this.picker.value = 'Starship';
    this.name = this.picker.value;
    const selection = (this.current = {});
    this.body.replaceChildren();
    this.panel.scrollTop = 0;
    this.frame();
    for (const update of this.sync) update();
    const entry = this.system.entries.find((e) => e.body.name === this.name);
    if (entry) {
      this.worldControls(entry);
    } else {
      const player = this.name === 'Starship';
      const craft = player ? this.shipView : this.fleet.byName.get(this.name).grp;
      if (!craft.model) {
        part(this.body, 'p', 'Loading materials…', 'ed-hint');
        this.readout();
        await (player ? craft.ready : craft.load());
        if (!this.enabled || selection !== this.current) return;
        this.body.replaceChildren();
      }
      if (craft.model) this.materialControls(craft, player);
      else part(this.body, 'p', 'Model unavailable. Choose another object.', 'ed-hint');
    }
    this.readout();
  }

  field(parent, title, tag, key) {
    const row = part(parent, 'div', null, 'ed-row');
    const label = part(row, 'label', title);
    const input = part(row, tag);
    input.id = label.htmlFor = 'ed-' + key;
    return input;
  }

  slider(parent, key, title, source, prop, min, max, step = 0.01, change) {
    const input = this.field(parent, title, 'input', key);
    Object.assign(input, { type: 'range', min, max, step });
    const value = part(input.previousElementSibling, 'b');
    value.setAttribute('aria-hidden', 'true');
    const digits = String(step).split('.')[1]?.length || 0;
    const update = () => {
      input.value = source[prop];
      value.textContent = Number(input.value).toFixed(digits);
    };
    input.oninput = () => {
      source[prop] = input.valueAsNumber;
      change?.();
      update();
      this.readout();
    };
    update();
    return update;
  }

  colour(parent, key, title, colour) {
    const input = this.field(parent, title, 'input', key);
    input.type = 'color';
    input.value = hex(colour);
    input.oninput = () => {
      colour.set(input.value);
      this.readout();
    };
  }

  globalControls() {
    const panel = $('edGlobal');
    this.sync = [];
    for (const [key, title] of [
      ['bloom', 'Bloom'],
      ['exposure', 'Exposure'],
      ['contrast', 'Contrast'],
      ['sat', 'Saturation'],
    ]) {
      const knob = $('s-' + key);
      this.sync.push(
        this.slider(panel, key, title, knob, 'value', knob.min, knob.max, knob.step, () =>
          knob.dispatchEvent(new Event('input'))
        )
      );
    }
    this.slider(panel, 'radius', 'Bloom radius', this.stage.bloom, 'radius', 0, 1);
    this.slider(panel, 'threshold', 'Bloom threshold', this.stage.bloom, 'threshold', 0, 2);
    this.slider(panel, 'sun', 'Sunlight', this.system.light, 'intensity', 0, 6);
  }

  worldControls(entry) {
    const u = entry.mat.uniforms;
    if (entry.isSun) {
      this.slider(this.body, 'surface', 'Photosphere', u.uRadiance, 'value', 0.08, 3);
      this.slider(this.body, 'corona', 'Corona', this.system.coronaMat.uniforms.uRadiance, 'value', 0, 3);
      return;
    }
    const names =
      entry.body.name === 'Earth' ? ['Ocean', 'Land', 'Clouds'] : ['Base tint', 'Shadows', 'Highlights'];
    names.forEach((label, i) => this.colour(this.body, 'tint' + i, label, u['uC' + (i + 1)].value));
    if (entry.veil) this.colour(this.body, 'atmosphere', 'Atmosphere', entry.veil.material.uniforms.uColor.value);
  }

  materialControls(craft, player) {
    const materials = (this.current.materials = palette(craft.model));
    if (!materials.length) return;
    const picker = this.field(this.body, 'Material', 'select', 'material');
    for (const [i, m] of materials.entries()) picker.append(new Option(labelFor(m), i));
    const panel = part(this.body, 'div');
    const show = () => {
      panel.replaceChildren();
      const m = materials[picker.selectedIndex];
      if (!this.defaults.has(m))
        this.defaults.set(m, {
          color: m.color.clone(),
          emissive: m.emissive.clone(),
          emissiveIntensity: m.userData.ratedGlow ?? m.emissiveIntensity,
          roughness: m.roughness,
          metalness: m.metalness,
        });
      this.colour(panel, 'colour', 'Surface colour', m.color);
      this.slider(panel, 'metal', 'Metalness', m, 'metalness', 0, 1);
      this.slider(panel, 'rough', 'Roughness', m, 'roughness', 0, 1);
      this.colour(panel, 'light', 'Light colour', m.emissive);
      const glow = luminous(m);
      this.slider(
        panel,
        'glow',
        'Light intensity',
        glow ? m.userData : m,
        glow ? 'ratedGlow' : 'emissiveIntensity',
        0,
        Math.max(6, this.defaults.get(m).emissiveIntensity * 2),
        0.01,
        () => {
          if (glow) m.emissiveIntensity = m.userData.ratedGlow;
        }
      );
      const reset = part(panel, 'button', 'Reset material');
      reset.onclick = () => {
        const initial = this.defaults.get(m);
        m.setValues(initial);
        if (glow) m.userData.ratedGlow = initial.emissiveIntensity;
        show();
        this.readout();
        panel.querySelector('button').focus({ preventScroll: true });
      };
    };
    picker.onchange = () => {
      show();
      this.readout();
    };
    show();
    if (player) {
      const sv = this.shipView;
      part(this.body, 'h3', 'Vesper', 'ed-sec');
      this.slider(this.body, 'self', 'Drive glow', sv, 'selfGlow', 0, 4, 0.05);
      const fill = { percent: (sv.selfLit.intensity / 0.000093) * 100 };
      this.slider(this.body, 'fill', 'Hull fill (%)', fill, 'percent', 0, 300, 1, () => {
        sv.selfLit.intensity = (fill.percent * 0.000093) / 100;
      });
      this.colour(this.body, 'fillcolour', 'Fill colour', sv.selfLit.color);
      this.slider(this.body, 'exhaust', 'Exhaust', sv, 'exhaustMul', 0, 3, 0.02);
      this.colour(this.body, 'tint', 'Exhaust tint', sv.exhaustColor);
      return;
    }
    const lit = materials.filter((m) => m.userData.windowGain);
    if (lit.length) {
      const first = lit[0].userData.windowGain;
      this.slider(this.body, 'windows', 'City windows', first, 'value', 0, 6, 0.05, () => {
        for (const m of lit) m.userData.windowGain.value = first.value;
      });
    }
    if (craft.rotors.length)
      this.slider(
        this.body,
        'rotation',
        'Rotation (rad/s)',
        this.fleet.byName.get(this.name),
        'spin',
        0,
        0.1,
        0.001
      );
  }

  readout() {
    $('edStatus').textContent = '';
    const data = { object: this.name, settings: {} };
    for (const el of this.panel.querySelectorAll('input'))
      data.settings[el.id.slice(3)] = el.type === 'range' ? el.valueAsNumber : el.value;
    if (this.current.materials) {
      data.materials = this.current.materials.map((m) => ({
        name: m.name,
        colour: hex(m.color),
        light: hex(m.emissive),
        intensity: m.userData.ratedGlow ?? m.emissiveIntensity,
        metalness: m.metalness,
        roughness: m.roughness,
      }));
    }
    $('edReadout').value = JSON.stringify(data, null, 2);
  }
}
