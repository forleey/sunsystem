# Vesper deck

Start on the [bridge](http://127.0.0.1:8871/?place=cockpit_wide), in the [passage](http://127.0.0.1:8871/?place=corridor) or take the [guided walk](http://127.0.0.1:8871/preview.html?tour=on#cockpit_wide). In flight, **V** boards or returns outside. **WASD** moves, the mouse or **IJKL** turns, and **E** sits or stands at a nearby seat. In the preview, **Pause** holds the current view and movement takes over from the guide. With reduced motion enabled the tour uses stationary poses.

## Layout

Bridge 01 is forward. Passage 00 runs aft to engineering 10, past four pairs of doors. The deck terminals on the bridge and at the crew desk show the same plan. The ten internal doors have two sliding leaves each. The outer pressure seal in the airlock stays locked in flight.

| Port | Starboard |
| --- | --- |
| 02 Quarters, two bunks and a desk | 03 Galley and mess |
| 04 Shower, basin and toilet | 05 Medical bay |
| 06 Life support and hydroponics | 07 Workshop and armoury |
| 08 Cargo and overhead hoist | 09 Airlock and suit storage |

## Runtime

- Ship coordinates use metres, +Y up and −Z forward. Each room starts at its threshold. The entry in `js/interior/cabin_layout.js` gives X, Z and a rotation in quarter turns. Passage coordinates start at its centre. `plan.js` converts local furnishings, seats, viewpoints and door positions to ship coordinates.
- The [Blender build](../../tools/forge/README.md) generates eleven packed interior files. Every body carries a manifest of collision boxes, light sockets and display surfaces. Load these files once on boarding. The flight model has the same cockpit behind the tinted bow glass.
- The cabin pass clears depth and draws over the kilometre-scale flight scene. The cameras share the pilot’s orientation and position at the corresponding scales. All seven window openings show the actual simulation.
- Approach within 1.13 m of a doorway to open it. The 1.31 m release zone, 1.18 s delay and occupied-threshold check prevent closing on a person. Each leaf travels 0.748 m in 0.57 s. Both the rendered instances and their collision boxes follow the same curve. A closing door reverses when approached.
- The visibility of adjacent rooms and the light spilling through the door track the opening. The interior uses six local light sources, a shared instrument atlas, a common surface coating and baked ambient occlusion. The Sun follows ship attitude, eclipses and shelter at berth. Surfaces and light shafts share the same 2048 × 2048 shadow map.

## Checks

```sh
node --no-warnings --loader ./tools/three_test_loader.mjs tools/cabin_check.mjs
node --no-warnings --loader ./tools/three_test_loader.mjs tools/walk_interaction_check.mjs
node --no-warnings --loader ./tools/three_test_loader.mjs tools/cabin_lighting_check.mjs
```

Load `/?board=1&pose=cockpit&check=windows` and inspect `window.__cabinCheck`. The camera also accepts room IDs and the seats `pilot`, `mess` and `desk`. Use `&sun=14,12` for a second solar angle.

| Check | Observation |
| --- | --- |
| windows | Five probes per window, camera coupling and render order |
| door | All ten return routes, seats, clearance, delayed closing and reversal |
| lighting | GPU shadow comparison against 36 geometry samples |
| budget | Packed geometry, active rooms, instances and coating texture |
| perf | GPU-completed frame time with synchronous pixel readback |
