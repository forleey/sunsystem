// The public scene IDs link an orbit in the live tour to a playable start.
// Labels may be translated without changing a bookmark.
import { landmarks } from './landmarks.js?v=116';

import { CABIN } from './interior/cabin_layout.js?v=116';

export const cabinPlace = (id) => (id === 'cockpit' ? 'cockpit_wide' : id);
const aboard = Object.entries(CABIN.rooms).map(([id, r]) => [cabinPlace(id), r.label, 'An Bord']);
export const cabins = new Set(aboard.map(([id]) => id));
const detail = (id) => [id, landmarks[id].name, landmarks[id].place];
export const places = [
  ['vesper', 'Vesper', 'Dein Schiff', 0.016, [0.74, 0.6, 1]],
  detail('drives'),
  detail('bow'),
  ...aboard,
  ['eclipse', 'Spacedock One', 'Erdorbit'],
  ['berth', 'Wartungsbucht', 'Spacedock One'],
  ['Earth', 'Erde', 'Sol'],
  ['spindle', 'Utopia Planitia', 'Erzraffinerie · Marsorbit'],
  ['Mars', 'Mars', 'Sol'],
  ['caravan', 'Karawane', 'Erzfrachter', 0.105, [0.82, 0.44, -0.64]],
  ['oracle', 'Jove Gateway', 'Jupiterorbit'],
  ['Jupiter', 'Jupiter', 'Sol'],
  ['sentinel', 'Sentinel', 'Patrouillenschiff', 0.073, [0.71, 0.61, -0.85]],
  ['chronos', 'Cronos Station', 'Orbitalstadt · Saturn'],
  detail('skyline'),
  ['Saturn', 'Saturn', 'Sol'],
  detail('rings'),
  ['ice', 'Eisfeld', 'Ringe · Saturn'],
  ['reliquary', 'Station K-7', 'Mine · Asteroidengürtel'],
  detail('smelter'),
  ['tender', 'Tender', 'Shuttle', 0.014, [0.8, 0.45, -1]],
  ['crescent', 'Lunar Gateway', 'Mondorbit'],
  ['Moon', 'Mond', 'Sol'],
  ['lattice', 'ISS', 'Erdorbit'],
  ['kite', 'Kite', 'Aufklärer', 0.032, [0.24, 0.68, -1]],
  ['Venus', 'Venus', 'Sol'],
  ['raider', 'Raider', 'Jäger', 0.031, [0.6, 0.42, -1]],
  ['Mercury', 'Merkur', 'Sol'],
  ['Sun', 'Sonne', 'Sol'],
  ['leviathan', 'Leviathan', 'Langstreckenschiff', 0.115, [0.75, 0.52, -0.89]],
  ['Uranus', 'Uranus', 'Sol'],
  ['warden', 'Warden', 'Schwerer Jäger', 0.034, [0.54, 0.44, -1]],
  ['Neptune', 'Neptun', 'Sol'],
  ['Pluto', 'Pluto', 'Sol'],
  ['nadir', 'Nadir', 'Transitportal · Pluto'],
  ['jump', 'Sprung nach Andromeda', 'Vesper'],
  ['Andromeda', 'Andromeda', 'Galaxie · M31'],
];

export const enemies = new Set(['raider', 'warden']);

export function destination(id, sim, fleet, ice) {
  if (!places.some(([key]) => key === id)) return null;
  if (cabins.has(id)) return { mode: 'explore', pose: id };
  if (enemies.has(id)) return { mode: 'battle', enemy: id };
  const detail = landmarks[id],
    asset = detail?.asset || id;
  const target = asset === 'ice' ? ice : sim.body(asset) || fleet.objects.find((o) => o.grp.asset === asset);
  return { mode: 'free', target, detail };
}
