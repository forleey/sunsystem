"""Parametric hard-surface modelling for Starblazer. Run in Blender, see build.py.

All design coordinates use the game's right-handed system, +Y up, nose -Z.
One mesh per moving part and finish. The number of ribs, plates, conduits or
separate light wells therefore has no effect on the number of draw calls.
"""

from collections import defaultdict
from math import sin, cos, pi, tau, sqrt, radians
from pathlib import Path
import math, time
import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "models_src" / "void"
TARGET = ROOT / "assets" / "void"
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
ORIGIN = V((0, 0, 0))
# sRGB base colour, metallic, roughness, emission strength
PALETTE = {
    "iron": ("41494a", 0.78, 0.27, 0),
    "oil": ("222c2e", 0.71, 0.20, 0),
    "oxide": ("804c30", 0.59, 0.44, 0),
    "cobalt": ("273539", 0.73, 0.31, 0),
    "safety": ("d3993b", 0.57, 0.31, 0),
    "ore": ("61524b", 0.23, 0.88, 0),
    "slag": ("353438", 0.30, 0.79, 0),
    "signal": ("da633a", 0.12, 0.4, 1.7),
    "basalt": ("19202a", 0.50, 0.52, 0),
    "keel": ("324351", 0.72, 0.34, 0),
    "shell": ("566573", 0.71, 0.34, 0),
    "bone": ("929c9f", 0.62, 0.39, 0),
    "edge": ("b1bfbd", 0.86, 0.29, 0),
    "bronze": ("b38a5b", 0.78, 0.34, 0),
    "copper": ("935138", 0.67, 0.40, 0),
    "black": ("111719", 0.22, 0.67, 0),
    "glass": ("0b353b", 0.62, 0.15, 0),
    "wine": ("572c40", 0.54, 0.36, 0),
    "veil": ("284c55", 0.61, 0.34, 0),
    "jade": ("2cffd5", 0.22, 0.26, 2.8),
    "glint": ("83fff2", 0.05, 0.20, 5.6),
    "pilot": ("72c9ca", 0.12, 0.4, 0.68),
    "ember": ("ffa962", 0.14, 0.24, 3.7),
    "flare": ("ff5927", 0.21, 0.22, 5.6),
    "venom": ("ff2549", 0.30, 0.31, 3.6),
    "lilac": ("bb95ff", 0.14, 0.29, 3.0),
    "pearl": ("fff1c9", 0.04, 0.29, 3.2),
    "linen": ("888177", 0.05, 0.87, 0),
    "hide": ("492f28", 0.08, 0.62, 0),
    "panel": ("657471", 0.24, 0.54, 0),
    "ceramic": ("b1b2a6", 0.28, 0.45, 0),
}


def linear(rgb):
    return [(int(rgb[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]


def material(name):
    color, met, rough, emit = PALETTE[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = met
    bsdf.inputs["Roughness"].default_value = rough
    rgb = linear(color)
    mat.diffuse_color = (*rgb, 1)
    vcol = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Patina"
    mat.node_tree.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
        bsdf.inputs["Emission Strength"].default_value = emit
    return mat


def vec(p):
    return p if isinstance(p, V) else V(p)


def mix(a, b, t):
    return a + (b - a) * t


def bez(a, b, c, d, n=12):
    a, b, c, d = map(vec, (a, b, c, d))
    return [
        a * (1 - t) ** 3 + b * (3 * t * (1 - t) ** 2) + c * (3 * t * t * (1 - t)) + d * t**3
        for t in (j / n for j in range(n + 1))
    ]


def path(points):
    """Uniform Catmull-Rom through design stations, four samples per span."""
    p = list(map(vec, points))
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        out.extend(bez(b, b + (c - a) / 6, c - (d - b) / 6, c, 4)[:-1])
    return out + [p[-1]]


def value(f, t):
    return f(t) if callable(f) else f


def basis(n):
    n = vec(n).normalized()
    x = n.orthogonal().normalized()
    if abs(n.z) > 0.999:
        x = X.copy()
    elif abs(n.y) > 0.999:
        x = X.copy()
    elif abs(n.x) > 0.999:
        x = Z.copy()
    y = n.cross(x).normalized()
    return y.cross(n), y, n


def angle(a, u=X, v=Y):
    return u * cos(a) + v * sin(a)


def section(sides, exponent):
    def sp(x):
        return math.copysign(abs(x) ** exponent, x)

    return [(sp(cos(tau * j / sides)), sp(sin(tau * j / sides))) for j in range(sides)]


class Model:
    def __init__(self, name, recess=0):
        self.recess = recess
        self.name = name
        self.batches = defaultdict(lambda: ([], [], []))
        self.rigs = {}
        self.vents = []
        self.part = "body"
        self.tone = 1

    def add(self, mat, verts, faces):
        v, f, t = self.batches[self.part, mat]
        base = len(v)
        v.extend(verts)
        t.extend([self.tone] * len(verts))
        f.extend([tuple(i + base for i in face) for face in faces])

    def skin(self, mat, rows, cap=True, loop=False, across=True):
        m, n = len(rows), len(rows[0])
        faces = []
        for i in range(m if loop else m - 1):
            for j in range(n if across else n - 1):
                k = (j + 1) % n
                a = i * n
                b = (i + 1) % m * n
                faces.append((a + j, a + k, b + k, b + j))
        if cap and not loop:
            faces.extend([tuple(reversed(range(n))), tuple(range((m - 1) * n, m * n))])
        self.add(mat, [v for row in rows for v in row], faces)

    def sweep(
        self, mat, points, width, height=None, *, axis=None, sides=10, exp=1, roll=0, cap=True, profile=None
    ):
        """Variable width swept section. Transport the normal on a curved spine."""
        p = list(map(vec, points))
        profile = profile or section(sides, exp)
        rows = []
        last = None
        for i, c in enumerate(p):
            t = i / (len(p) - 1)
            tangent = (p[min(len(p) - 1, i + 1)] - p[max(0, i - 1)]).normalized()
            u = vec(value(axis, t)) if axis is not None else last
            if u is None or abs(tangent.dot(u)) > 0.999:
                u = basis(tangent)[0]
            v = tangent.cross(u).normalized()
            u = v.cross(tangent)
            last = u
            a = value(roll, t)
            du = (u * cos(a) + v * sin(a)) * value(width, t)
            dv = (v * cos(a) - u * sin(a)) * value(height if height is not None else width, t)
            rows.append([c + du * x + dv * y for x, y in profile])
        self.skin(mat, rows, cap)

    def spindle(self, mat, stations, *, sides=16, exp=0.75, axis=X):
        """Cross sections (z, half width, half height, centre y [, centre x])."""
        self.sweep(
            mat,
            [(k[4] if len(k) > 4 else 0, k[3], k[0]) for k in stations],
            lambda t: stations[round(t * (len(stations) - 1))][1],
            lambda t: stations[round(t * (len(stations) - 1))][2],
            axis=axis,
            sides=sides,
            exp=exp,
        )

    def rod(self, mat, a, b, r, sides=8):
        self.sweep(mat, [a, b], r, sides=sides)

    def lens(self, mat, c, r, *, n=Z, depth=None, sides=20, rings=8):
        u, v, n = basis(n)
        c = vec(c)
        depth = depth or r
        # Tiny end circles avoid degenerate triangles at the poles.
        arcs = [pi * (i + 0.015) / (rings + 0.03) - pi / 2 for i in range(rings + 1)]
        self.skin(
            mat,
            [
                [c + n * (depth * sin(a)) + angle(j * tau / sides, u, v) * (r * cos(a)) for j in range(sides)]
                for a in arcs
            ],
        )

    def arc(self, mat, c, r, w, h=None, *, n=Z, start=0, end=tau, seg=64, sides=8, exp=1, offset=0, roll=0):
        """Annular ribbon, width radial, height axial. Offset can be a helix."""
        c = vec(c)
        u, v, n = basis(n)
        loop = abs(end - start - tau) < 1e-6 and not callable(offset)
        profile = section(sides, exp)
        rows = []
        for i in range(seg if loop else seg + 1):
            t = i / seg
            a = mix(start, end, t)
            d = angle(a, u, v)
            o = c + d * value(r, t) + n * value(offset, t)
            # d x (-n) points along the path
            b = value(roll, t)
            dx = (d * cos(b) - n * sin(b)) * value(w, t)
            dy = (-n * cos(b) - d * sin(b)) * value(h if h is not None else w, t)
            rows.append([o + dx * x + dy * y for x, y in profile])
        self.skin(mat, rows, loop=loop)

    def box(self, mat, c, dims, *, x=X, y=Y, bevel=0.06):
        """Clipped corners and a separate bevel on both ends, in a local frame."""
        x = vec(x).normalized()
        y = vec(y).normalized()
        z = x.cross(y).normalized()
        c = vec(c)
        a, b, h = [v / 2 for v in dims]
        g = min(a, b, h) * bevel
        if g <= 0:
            self.skin(
                mat,
                [
                    [c + z * l + x * s * a + y * t * b for s, t in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
                    for l in (-h, h)
                ],
            )
            return

        def row(l, trim):
            u = a - trim
            v = b - trim
            d = g
            return [
                c + z * l + x * s + y * t
                for s, t in (
                    (u, v - d),
                    (u - d, v),
                    (-u + d, v),
                    (-u, v - d),
                    (-u, -v + d),
                    (-u + d, -v),
                    (u - d, -v),
                    (u, -v + d),
                )
            ]

        self.skin(mat, [row(-h, g), row(-h + g, 0), row(h - g, 0), row(h, g)])

    def cable(self, mat, a, b, c, d, r, n=10, sides=7):
        self.sweep(mat, bez(a, b, c, d, n), r, sides=sides)

    def export(self, ao=6, range_ratio=0.09):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        SOURCE.mkdir(exist_ok=True, parents=True)
        TARGET.mkdir(exist_ok=True, parents=True)
        allv = []
        allf = []
        parts = {}
        materials = {}
        objects = []
        start = time.perf_counter()
        for (part, finish), (verts, faces, tone) in self.batches.items():
            if not verts:
                continue
            if part not in parts:
                obj = bpy.data.objects.new(part, None)
                bpy.context.collection.objects.link(obj)
                if part != "dock":
                    obj.location.y = self.recess
                if part == "body" and self.vents:
                    obj["vents"] = self.vents
                if part in self.rigs:
                    for key, val in self.rigs[part].items():
                        obj[key] = val
                parts[part] = obj
            name = f"{part}_{finish}"
            mesh = bpy.data.meshes.new(name)
            points = [V((v[0], -v[2], v[1])) for v in verts]
            mesh.from_pydata(points, [], faces, shade_flat=False)
            mesh.update()
            mesh.set_sharp_from_angle(angle=radians(47))
            ob = bpy.data.objects.new(name, mesh)
            bpy.context.collection.objects.link(ob)
            ob.parent = parts[part]
            if finish not in materials:
                materials[finish] = material(finish)
            mesh.materials.append(materials[finish])
            objects.append((mesh, finish, tone, ob.parent.location.copy()))
            if not PALETTE[finish][3]:
                base = len(allv)
                allf.extend([tuple(j + base for j in f) for f in faces])
                allv.extend(p + ob.parent.location for p in points)
        # Soft local occlusion, sampled in a deterministic hemisphere. It stays
        # attached to the plates on the dark side as well as in direct light.
        extent = max(max(v[i] for v in allv) - min(v[i] for v in allv) for i in range(3))
        rng = extent * range_ratio
        tree = BVHTree.FromPolygons(allv, allf) if ao else None
        dirs = []
        for i in range(ao):
            r = sqrt((i + 0.5) / ao)
            dirs.append((cos(i * 2.399963) * r, sin(i * 2.399963) * r, sqrt(1 - r * r)))
        triangles = 0
        for mesh, finish, tone, translation in objects:
            mesh.calc_loop_triangles()
            triangles += len(mesh.loop_triangles)
            data = []
            rgb = linear(PALETTE[finish][0])
            emit = PALETTE[finish][3] > 0
            for vertex, gain in zip(mesh.vertices, tone):
                occ = 0
                if tree and not emit:
                    n = vertex.normal
                    u = n.orthogonal().normalized()
                    v = n.cross(u)
                    p = vertex.co + translation + n * extent * 0.00006
                    for x, y, z in dirs:
                        q = tree.ray_cast(p, u * x + v * y + n * z, rng)[3]
                        if q is not None:
                            occ += 1 - q / rng
                    occ = min(1, occ / ao)
                gain *= 0.22 + 0.78 * (1 - occ) ** 1.6
                data.extend([min(1, ch * gain) for ch in rgb] + [1.0])
            col = mesh.color_attributes.new(name="Patina", type="BYTE_COLOR", domain="POINT")
            col.data.foreach_set("color", data)
            mesh.color_attributes.active_color = col
        bpy.context.scene.render.engine = "CYCLES"
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / f"{self.name}.blend"), compress=True)
        out = SOURCE / f"{self.name}.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(out),
            export_format="GLB",
            export_yup=True,
            export_vertex_color="ACTIVE",
            export_texcoords=False,
            export_extras=bool(self.rigs or self.vents),
        )
        print(
            "FORGE",
            self.name,
            len(objects),
            "batches",
            triangles,
            "triangles",
            round(extent, 3),
            "size",
            round(time.perf_counter() - start, 2),
            "s",
            flush=True,
        )
