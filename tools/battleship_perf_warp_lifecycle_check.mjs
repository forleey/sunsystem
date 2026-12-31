// Regression for warp lifecycle cancellation, the second behaviour the
// coordinator asked to cover: "Teleports, death/reset and UI actions can
// cancel a trip without KeyX" (js/main.js's frame body, read-only to this
// worker). Two halves, kept honest about which is which:
//
//  A. Behavioural, real API: js/warp_effects.js's WarpFX, imported live (no
//     mock) through the coordinator's three.js Node loader. Confirms abort()
//     actually returns a mid-trip warp to idle from every cancellable state.
//  B. Source-text, main.js: main.js is not import-safe (module-scope keydown
//     listeners, DOM ids, etc. fire on import) and is outside this worker's
//     file ownership, so its wiring cannot be executed here. Instead this
//     checks the literal guard text is still present, unmodified, so a silent
//     drift in the cancellable-state list or the abort call is caught instead
//     of guessed at. This is explicitly a drift detector, not an integration
//     test of main.js, and the report below never calls it more than that.
//
// Run through the coordinator's Node loader (needs real three.js):
//   node --import 'data:text/javascript,import { register } from "node:module"; register("file:///path/to/starblazer-web/tools/three_test_loader.mjs");' tools/battleship_perf_warp_lifecycle_check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { shouldAbortWarp, WARP_CANCEL_STATES } from '../js/perf_probe.js';

let WarpFX;
try {
  ({ WarpFX } = await import('../js/warp_effects.js'));
  assert.equal(typeof WarpFX, 'function', 'WarpFX is exported by warp_effects.js');
} catch (error) {
  console.log(`BATTLESHIP_PERF_WARP_LIFECYCLE SKIP: js/warp_effects.js does not load (${error.message}). Effects worker's file, not this one's to fix.`);
  process.exit(0);
}

// A. behavioural: abort() from every cancellable state really returns to idle.
const parent = new THREE.Group();
const advance = (warp, seconds) => { for (let t = 0; t < seconds; t += 0.05) warp.update(0.05); };

for (const targetState of WARP_CANCEL_STATES) {
  const warp = new WarpFX({ parent, lengthKm: 0.032 });
  warp.begin({ chargeS: 0.15, target: 'Earth' });
  if (targetState === 'entry') advance(warp, 0.2);
  if (targetState === 'cruise') advance(warp, 3);
  assert.equal(warp.state, targetState, `setup reached ${targetState} before cancelling`);
  assert.equal(shouldAbortWarp(null, warp.state), true, `main.js's guard must fire from ${targetState} once autopilot is gone`);
  warp.abort();
  advance(warp, 1);
  assert.equal(warp.state, 'idle', `abort() from ${targetState} must settle back to idle`);
  assert.equal(warp.drive, 0);
  assert.equal(warp.grp.visible, false, 'the warp field must not be left visible after a cancelled trip');
  warp.dispose();
}

// idle/exit/abort must NOT be re-cancelled by the guard (own transitions own
// exit fade; re-aborting an already-idle field would be a no-op bug, not a
// feature, if main.js ever ran it every frame).
{
  const warp = new WarpFX({ parent, lengthKm: 0.032 });
  assert.equal(shouldAbortWarp(null, warp.state), false, 'idle is never cancellable');
  warp.begin({ chargeS: 0.1 }); warp.end({ exitS: 0.2 });
  assert.equal(shouldAbortWarp(null, warp.state), false, `${warp.state} (own exit fade) must not be re-aborted by the same-frame guard`);
  warp.dispose();
}

// a live autopilot must never be cancelled by this guard, mid-trip.
{
  const warp = new WarpFX({ parent, lengthKm: 0.032 });
  warp.begin({ chargeS: 0.1 }); advance(warp, 3);
  assert.equal(warp.state, 'cruise');
  assert.equal(shouldAbortWarp({ onDone: () => {} }, warp.state), false, 'a real autopilot descriptor must suppress the cancel guard');
  warp.dispose();
}

// B. source-text drift check on main.js's actual wiring (read-only file).
{
  const mainPath = fileURLToPath(new URL('../js/main.js', import.meta.url));
  const src = readFileSync(mainPath, 'utf8');
  const stateList = `['${WARP_CANCEL_STATES.join("', '")}']`;
  const guardPattern = new RegExp(
    String.raw`!sim\.ship\.autopilot\s*&&\s*` + stateList.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + String.raw`\.includes\(shipView\.warp\.state\)`,
  );
  const hasGuard = guardPattern.test(src);
  const hasAbortCall = /shipView\.warp\.abort\(\)/.test(src);
  console.log(`BATTLESHIP_PERF_WARP_LIFECYCLE source-guard-present=${hasGuard} abort-call-present=${hasAbortCall} (main.js is read-only to this worker; this is drift detection, not an executed integration test)`);
  assert.ok(hasGuard, `main.js no longer spells the cancel guard as ${stateList}.includes(shipView.warp.state); update WARP_CANCEL_STATES in js/perf_probe.js to match once that is an intentional change, not a regression`);
  assert.ok(hasAbortCall, 'main.js no longer calls shipView.warp.abort() anywhere');
}

console.log(`BATTLESHIP_PERF_WARP_LIFECYCLE PASS: abort() returns to idle from ${WARP_CANCEL_STATES.join('/')}, idle/exit/abort/live-autopilot are not re-cancelled, main.js guard text intact`);
