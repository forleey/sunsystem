#!/bin/sh
# Copy only the pinned browser runtime and add-ons used by the simulator.
set -eu
cd "$(dirname "$0")/.."
root=${1:-/tmp/starblazer-checks/node_modules/three}
node -e 'if (require(process.argv[1]).version !== "0.170.0") throw Error("Expected three 0.170.0")' "$root/package.json"
mkdir -p vendor/three
cp "$root"/LICENSE "$root"/build/three.module.min.js vendor/three/
for path in controls/OrbitControls environments/RoomEnvironment loaders/GLTFLoader libs/meshopt_decoder.module utils/BufferGeometryUtils \
    postprocessing/EffectComposer postprocessing/MaskPass postprocessing/Pass postprocessing/RenderPass \
    postprocessing/OutputPass postprocessing/ShaderPass postprocessing/UnrealBloomPass \
    shaders/CopyShader shaders/LuminosityHighPassShader shaders/FXAAShader shaders/OutputShader
do
    mkdir -p "vendor/three/$(dirname "$path")"
    cp "$root/examples/jsm/$path.js" "vendor/three/$path.js"
done
