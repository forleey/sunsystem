# STARBLAZER

Fly Vesper, a 32 m survey ship, through a real-scale solar system. Explore seven stations, meet passing ships, skim Saturn's rings or follow the outbound course to Andromeda. An alien gate near Pluto offers a shortcut. Battle mode adds hostile formations and a hull damage model. The game uses native ES modules, local Three.js and WebGL 2.

## Play locally

From this folder run

```sh
python3 tools/live_preview.py
```

- [Play the game](http://127.0.0.1:8871/) or [start the live tour](http://127.0.0.1:8871/preview.html).
- Outside the ship the tour advances every 13 seconds. The [guided walk](http://127.0.0.1:8871/preview.html?tour=on#cockpit_wide) takes the crew route from the bridge to engineering. Pick a location or press **← / →** to stop at a site. Drag or use **WASD** to rotate the camera. Scroll or use **↑ / ↓** to zoom. Aboard, **WASD** moves and **IJKL** looks around. **0** restores the initial view. Changes to loaded models, modules and maps trigger a local reload. The tour restores the camera and whether you paused it.
- The button at the top right enters the game at the current location. Try [the upper city](http://127.0.0.1:8871/preview.html#skyline), [the smelter](http://127.0.0.1:8871/preview.html#smelter) or [the ice field](http://127.0.0.1:8871/preview.html#ice). Direct game links use the same place names, for example [the maintenance bay](http://127.0.0.1:8871/?place=berth).
- At [Nadir](http://127.0.0.1:8871/?place=nadir) press **K** to approach the gate. Press **X** before crossing to turn back. Once through, **H** plots the long way home.
- An ordinary static HTTP server also works. Only the local preview server supplies live updates. Set `PORT` to use another loopback port.

## Controls

| Input | Action |
| --- | --- |
| N | Select a station, world or ship. Inspect it or fly there. |
| K | Fly to the inspected object, dock for repairs, launch or traverse Nadir. |
| Space | Thrust. Near a station, ship or ring, small jets move relative to the target. |
| X | Cancel docking, leave formation or abort a jump. |
| W / S, A / D, Q / E | Pitch, yaw and roll. Hold the left mouse button to steer. |
| C, F | Orbit your ship or return to the flight camera. Drag in orbit and scroll to zoom. |
| 1–9, 0 | Inspect the Sun through Pluto. Hold Shift to enter orbit. |
| V | Board the ship or return to flight. |
| WASD, mouse or IJKL, E aboard | Walk, look around and sit down or stand at the helm, crew desk or mess. All ten internal doors open automatically. |
| J, H | Start the Andromeda jump or return to Earth. |
| R, G, T in battle | Cycle the tracked target, fire lasers and launch a homing torpedo. |
| M, Esc | Toggle music or return through the current view to the main menu. |

**Settings → Edit appearance** pauses flight while you inspect the materials, lighting and motion of a selected object. Reset a single material or copy the settings as JSON. Material edits are local to the session. Save global grading, grain and bloom with **Settings → Save look as default**. The station log is stored in the same browser origin.

## Simulation and rendering

- Positions use kilometres in double precision. A floating origin and logarithmic depth buffer cover nearby docking hardware, planetary orbits and the Andromeda approach. The cabin uses metres with a second, coupled camera.
- Ordinary motion uses N-body velocity Verlet integration. On the longest relativistic jumps, conic propagation advances the bodies without stepping through millions of years. The gravity and relativity options affect the dynamics. The optional visual planet scale is for inspection.
- Ship and station models are authored with [Blender scripts](tools/forge/README.md). Moving elements own separate transforms. Shared geometry, per-instance materials, distance culling and instanced debris limit rendering costs. A procedural sky, local surface maps, ring shadows, illuminated clouds, reflective grime and emissive windows share the same HDR pipeline.
- The [Vesper deck](docs/cabin/README.md) connects ten rooms along one passage. Five bridge windows and two side ports look into space. The station service bay has moving clamps. The sliding doors, ring altitude guard and approach corridor have local clearance logic. Local thrusters at K-7 check the swept flight path against moving ore. Flight in open space does not simulate impacts against every surface or particle.

## Verification

Run from the project root with Node.js 24.

```sh
for check in tools/*_check.mjs
do
  node --no-warnings --loader ./tools/three_test_loader.mjs "$check" || exit 1
done
```

For a GPU measurement load `/?mode=free&check=flight`, `/?place=ice&check=flight` or `/?mode=battle&check=flight`. Inspect `window.__flightCheck`. The result separates submitted work, completed GPU frames with readback, and animation callback timing when visible. The drawing buffer is capped at 1920 × 1080 **pixels in total** and may have a different aspect ratio. The title requests 1× pixel density.

## Packaging

Serve `index.html`, `preview.html`, `flight.css`, `favicon.svg` and the relative `js/`, `fonts/`, `textures/`, `vendor/three/` and `assets/void/` paths together. Keep generated Blender files in `models_src/` outside the web bundle. The deployment target for an explicitly requested release is Cloudflare Pages. The live preview server is local development tooling.

## Credits

The game uses [Three.js](vendor/three/LICENSE) and its bundled add-ons, including the meshopt decoder. The display face is Orbitron. Solar System Scope provides the [solar, planetary, cloud, night-side, Moon and ring maps](https://www.solarsystemscope.com/textures/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The shaders layer procedural colour, light, terrain and atmosphere over those maps.

## Historical asset credits

These credits document the former asset library. The playable ships, stations, service bay and cabin now come from `tools/forge/`.

| In-sim | Asset | Author / Source | License |
| --- | --- | --- | --- |
| Player ship | Valkyrie, [Babylon.js Space Pirates](https://github.com/BabylonJS/SpacePirates) | Babylon.js contributors | Apache-2.0 |
| Warships (Defiant, Excalibur, Reliant) | Raider, [Babylon.js Space Pirates](https://github.com/BabylonJS/SpacePirates) | Babylon.js contributors | Apache-2.0 |
| Freighters (Kobayashi Maru, Lakul) | carrier01, [Spaceships](https://opengameart.org/content/spaceships-6) | Viktor Hahn | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Hauler (Botany Bay) | carrier03, [More Spaceships](https://opengameart.org/content/more-spaceships) | Viktor Hahn | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Scouts (Grissom, Oberth, Copernicus) | frigate01, [Spaceships](https://opengameart.org/content/spaceships-6) | Viktor Hahn | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| ISS | ISS (D), [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | NASA | Public domain |
| Lunar Gateway | Gateway Core, [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | NASA | Public domain |
| Shuttle Galileo | [Space Shuttle Discovery scan](https://3d.si.edu/object/3d/orbiter-space-shuttle-ov-103-discovery:d8c636ce-4ebc-11ea-b77f-2e728ce88125) | Smithsonian Institution | CC0 |

NASA/Smithsonian usage does not imply endorsement.
