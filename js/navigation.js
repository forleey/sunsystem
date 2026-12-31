import { fmtKm } from './data.js?v=116';

const $ = (id) => document.getElementById(id);
const PORT_LOG = 'starblazer.ports';
const facilities = {
  eclipse: 'Orbital city',
  spindle: 'Ore refinery',
  oracle: 'Observatory',
  chronos: 'Twin cities',
  reliquary: 'Asteroid mine',
  lattice: 'Solar array',
  crescent: 'Relay',
};
const classes = {
  sentinel: 'Patrol ship',
  caravan: 'Ore carrier',
  leviathan: 'Long-haul freighter',
  kite: 'Scout',
  tender: 'Shuttle',
};

export class Navigation {
  constructor({ fleet, ice, sim, stage, inspect, go, back, getFocus, andromeda }) {
    this.stage = stage;
    this.inspect = inspect;
    this.go = go;
    this.back = back;
    this.getFocus = getFocus;
    this.dialog = $('navigation');
    this.tab = 'station';
    this.catalog = {
      station: fleet.objects.filter((o) => o.kind === 'station'),
      body: [
        ...sim.bodies.flatMap((b) => (b === ice?.parent ? [b, ice] : [b])),
        fleet.gate,
        { name: 'Andromeda', pos: andromeda },
      ],
      ship: fleet.objects.filter((o) => o.kind === 'ship'),
    };
    this.sim = sim;
    this.ports = new Set();
    try {
      const visited = JSON.parse(localStorage.getItem(PORT_LOG));
      if (Array.isArray(visited))
        for (const o of this.catalog.station) if (visited.includes(o.name)) this.ports.add(o.name);
    } catch {}
    this.last = {};
    this.tabs = Array.from($('nav-tabs').querySelectorAll('button'));
    for (const b of this.tabs) b.addEventListener('click', () => this.fill(b.dataset.tab));
    $('nav-close').addEventListener('click', () => this.close());
    $('nav-view').addEventListener('click', () => this.close('inspect'));
    $('nav-go').addEventListener('click', () => this.close('go'));
    this.dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.close();
    });
    this.dialog.addEventListener('click', (e) => {
      if (e.target !== this.dialog) return;
      const rect = this.dialog.getBoundingClientRect();
      if (e.clientX > rect.right || e.clientY < rect.top) this.close();
    });
    this.dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const rows = $('routes').children;
        const at = this.catalog[this.tab].indexOf(this.current);
        const i = (at + (e.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length;
        this.choose(i);
        rows[i].focus();
      }
    });
    stage.onResize.push(() => {
      if (this.open) this.reframe();
    });
  }

  get open() {
    return this.dialog.open;
  }

  visit(name) {
    if (this.ports.has(name)) return false;
    this.ports.add(name);
    try {
      localStorage.setItem(PORT_LOG, JSON.stringify([...this.ports]));
    } catch {}
    return true;
  }

  // Offset the optical centre while keeping one full-size renderer and the
  // correct camera aspect. The drawer never covers the selected destination.
  reframe() {
    const { camera } = this.stage;
    const rect = this.dialog.getBoundingClientRect();
    const w = innerWidth,
      h = innerHeight;
    if (rect.top > 0) {
      const shift = rect.height / 2;
      camera.setViewOffset(w, h, 0, shift, w, h);
      this.zoom = Math.max(1, Math.min(w, h) / (h - rect.height));
    } else {
      camera.setViewOffset(w, h, -rect.width / 2, 0, w, h);
      this.zoom = Math.max(1, Math.min(w, h) / (w - rect.width));
    }
  }

  show(selected) {
    if (this.open) return;
    this.previous = this.getFocus();
    this.dialog.showModal();
    this.reframe();
    const name = selected || this.previous;
    const tab = Object.keys(this.catalog).find((k) => this.catalog[k].some((o) => o.name === name));
    if (tab) this.last[tab] = name;
    this.fill(tab || this.tab);
    $('routes').querySelector('[aria-pressed=true]')?.focus();
  }

  describe(o) {
    if (this.tab === 'station')
      return facilities[o.grp.asset] + ' · ' + o.parent.name + (this.ports.has(o.name) ? ' · Visited' : '');
    if (this.tab === 'ship') return classes[o.grp.asset];
    if (o.kind === 'gate') return 'Transit gate · Pluto';
    if (o.kind === 'site') return 'Saturn · B ring';
    if (o.name === 'Andromeda') return 'Galaxy · Interstellar jump';
    if (o.name === 'Sun') return 'Star';
    return o.name === 'Moon'
      ? 'Natural satellite'
      : o.name === 'Pluto'
        ? 'Dwarf planet'
        : o.def.type === 'ice'
          ? 'Ice giant'
          : o.def.type === 'gas'
            ? 'Gas giant'
            : 'Terrestrial planet';
  }

  fill(category) {
    this.tab = category;
    for (const b of this.tabs) b.setAttribute('aria-pressed', String(b.dataset.tab === category));
    const routes = $('routes');
    routes.replaceChildren();
    const list = this.catalog[category];
    for (const [i, o] of list.entries()) {
      const b = document.createElement('button');
      const title = document.createElement('span'),
        summary = document.createElement('small'),
        distance = document.createElement('small');
      b.dataset.name = o.name;
      title.textContent = o.name;
      summary.textContent = this.describe(o);
      title.append(summary);
      const p = this.sim.ship.pos;
      distance.textContent = fmtKm(Math.hypot(o.pos.x - p.x, o.pos.y - p.y, o.pos.z - p.z));
      b.append(title, distance);
      b.addEventListener('click', () => this.choose(i));
      routes.append(b);
    }
    this.choose(
      Math.max(
        0,
        list.findIndex((o) => o.name === this.last[category])
      )
    );
    routes.querySelector('[aria-pressed=true]').scrollIntoView({ block: 'nearest' });
    $('logbook').textContent = this.ports.size + ' of ' + this.catalog.station.length + ' stations visited';
  }

  choose(index) {
    this.current = this.catalog[this.tab][index];
    const { name } = this.current;
    this.last[this.tab] = name;
    for (const b of $('routes').children) b.setAttribute('aria-pressed', String(b.dataset.name === name));
    this.inspect(name, this.zoom);
    const text =
      this.tab === 'station'
        ? 'Approach'
        : this.tab === 'ship'
          ? 'Rendezvous'
          : name === 'Andromeda'
            ? 'Jump'
            : this.current.kind === 'gate'
              ? 'Approach'
              : this.current.kind === 'site'
                ? 'Fly here'
                : 'Enter orbit';
    $('nav-go').textContent = text;
    $('nav-go').setAttribute('aria-label', text + ' · ' + name);
    $('nav-view').setAttribute('aria-label', 'Inspect ' + name);
  }

  close(action = 'cancel') {
    if (!this.open) return;
    this.dialog.close();
    this.stage.camera.clearViewOffset();
    if (action === 'go') this.go(this.current.name);
    else if (action === 'inspect') this.inspect(this.current.name, 1);
    else this.back(this.previous);
    $('main').focus({ preventScroll: true });
  }
}
