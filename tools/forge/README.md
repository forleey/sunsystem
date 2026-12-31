# Rebuilding the playable models

Run these commands in the repository root. The current sources were built with Blender 5.2.1 in background mode, Node.js 24 and glTF Transform CLI 4.2.1. The web game uses the packed assets directly.

```sh
npm install --prefix /tmp/starblazer-tools @gltf-transform/cli@4.2.1
export GLTF_TRANSFORM=/tmp/starblazer-tools/node_modules/.bin/gltf-transform
BAKE_SAMPLES=14 blender -b --factory-startup -t 5 --python-exit-code 1 -P tools/forge/build.py -- vesper deck berth
node --no-warnings --loader ./tools/three_test_loader.mjs tools/cabin_check.mjs
node --no-warnings --loader ./tools/three_test_loader.mjs tools/void_models_check.mjs
```

Omit the model names after `--` to regenerate the entire set. Use `BAKE_SAMPLES=8` for the default vertex occlusion bake. A lower value is useful when checking shapes. The script starts with an empty scene for each asset. It writes editable Blender scenes and intermediate files under `models_src/void/` and replaces the packed files in `assets/void/` only after compression succeeds.

## Sources

- `mesh.py` contains the palette, mesh construction, per-vertex wear, BVH occlusion bake, Blender transforms and glTF export.
- `vesper.py` builds the 32 m flight hull and incorporates the same bridge geometry the player walks through. Rebuild both `vesper` and `cabin_cockpit` for bridge changes.
- `ships.py` registers Vesper and builds `sentinel`, `caravan`, `leviathan`, `tender`, `kite`, `raider` and `warden`. `hardware.py` supplies pipes, harnesses and drive parts.
- `stations.py` builds `eclipse`, `spindle`, `oracle`, `chronos`, `reliquary`, `lattice` and `crescent`. `industry.py` builds the operating equipment and marks moving parts and exhaust vents.
- `berth.py` makes the shared local docking cradle.
- `pressure.py` reads the metric plan in `js/interior/cabin_layout.js` and builds matching window frames. `fitout.py` creates the pressure shells, panels and room metadata.
- `deck` expands to the full interior. `cabin.py` builds `cabin` (passage, frame and one reversible door leaf). The other files are `cabin_<room>`. `bridge.py`, `living.py`, `operations.py` and `recovery.py` contain the individual builders. See the [deck guide](../../docs/cabin/README.md).
- `gate.py` builds the Nadir gate and its counter-rotating rings around the open transit lane. The refractive field and view of the destination are rendered by `js/nadir.js`.

## Coordinate conventions

The game uses +Y up and −Z forward. Vesper, the ship interior and the docking cradle use metres. Flight multiplies metre coordinates by 0.001. A station's reference radius spans 100 model units. The docking tunnel runs along +Z. The close-range service bay retains its own metric scale at every port.

Meshes are grouped by finish and by moving component. The runtime needs the group names, glTF extras and vertex colours. Keep scene-wide position quantisation so panels stay aligned across material boundaries. Material instances and animated groups belong to the individual craft. The vertex buffers are shared.
