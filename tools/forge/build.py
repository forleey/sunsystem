"""Run blender -b --factory-startup --python-exit-code 1 -P tools/forge/build.py -- [model ...]"""

import sys, os, subprocess, shutil
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mesh import SOURCE, TARGET
from ships import SHIPS
from stations import STATIONS
from cabin import cabin
from bridge import cockpit
from living import sleeping, galley, wash, medical
from recovery import life, engineering
from operations import airlock, cargo, workshop
from berth import berth
from gate import nadir

CABINS = {"cabin": cabin}
for bay in (cockpit, sleeping, galley, wash, medical, life, workshop, cargo, airlock, engineering):
    CABINS["cabin_" + bay.__name__] = bay
MODELS = {**SHIPS, **STATIONS, **CABINS, "berth": berth, "nadir": nadir}
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
cli = os.environ.get("GLTF_TRANSFORM", shutil.which("gltf-transform"))
if not cli:
    raise SystemExit("Set GLTF_TRANSFORM to the gltf-transform executable")
if "deck" in args:
    args = [k for arg in args for k in (CABINS if arg == "deck" else [arg])]
for name in args or MODELS:
    model = MODELS[name]()
    model.export(ao=int(os.environ.get("BAKE_SAMPLES", "8")))
    compressed = SOURCE / f"{name}.packed.glb"
    subprocess.run(
        [
            cli,
            "meshopt",
            str(SOURCE / f"{name}.glb"),
            str(compressed),
            "--quantization-volume",
            "scene",
            "--quantize-position",
            "16",
            "--quantize-normal",
            "12",
        ],
        check=True,
    )
    compressed.replace(TARGET / f"{name}.glb")
