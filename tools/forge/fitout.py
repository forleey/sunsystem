"""Metre-scale fittings for the Vesper. The bottom of each door is (0,0,0).
All obstructions, instrument faces and light sockets travel with their mesh.
"""

from mesh import *
from pressure import *
from hardware import pipe, cable_loom, damper
import json

PALETTE.update(
    {
        "slate": ("516267", 0.54, 0.33, 0),
        "enamel": ("9ca69d", 0.39, 0.36, 0),
        "tar": ("20282b", 0.42, 0.32, 0),
        "rubber": ("212220", 0.08, 0.75, 0),
        "canvas": ("636354", 0.04, 0.83, 0),
        "pad": ("40737a", 0.08, 0.55, 0),
        "pool": ("235158", 0.45, 0.115, 0),
        "sprout": ("6e984a", 0.03, 0.53, 0),
        "gel": ("69c473", 0.1, 0.27, 0.56),
        "milk": ("b3f7eb", 0.15, 0.34, 2.42),
        "warm": ("ffc680", 0.14, 0.29, 2.55),
        "heart": ("27ffb1", 0.21, 0.31, 3.86),
    }
)


def triple(v):
    return [round(x, 5) for x in v]


class Bay(Model):
    def __init__(self, key):
        super().__init__("cabin" if key == "corridor" else "cabin_" + key)
        self.key = key
        room = ROOMS[key]
        self.w, self.d, self.h = room["width"] * 0.5, room["depth"], room["height"]
        self.glow = room["light"]
        self.boxes, self.lights, self.plates = [], [], []

    def solid(self, name, left, right, front, rear, h=2.3, diagonal=None):
        # Conservative steps on sloping facets. Keep a free route past the console.
        if diagonal:
            a, b = diagonal
            k = max(1, math.ceil(abs((a - b).x) / 0.12)) if abs((a - b).z) > 0.001 else 1
            for j in range(k):
                p, q = mix(a, b, j / k), mix(a, b, (j + 1) / k)
                self.solid(
                    name,
                    min(p.x, q.x) - 0.17,
                    max(p.x, q.x) + 0.17,
                    min(p.z, q.z) - 0.17,
                    max(p.z, q.z) + 0.17,
                )
            return
        assert right > left and rear > front, (name, left, right, front, rear)
        self.boxes.append([name, *[round(v, 4) for v in [left, right, front, rear, h]]])

    def block(self, tag, x, z, w, d, h=2.3):
        self.solid(tag, x - w / 2, x + w / 2, z - d / 2, z + d / 2, h)

    def lamp(self, p, power=1, radius=3.1, color=None):
        self.lights.append([triple(p), color or self.glow, power, radius])

    def mark(self, kind, text, p, w, h, x=X, y=Y, color=None):
        self.plates.append([kind, text, triple(p), w, h, triple(x), triple(y), color or self.glow])

    def export(self, ao=8, range_ratio=0.09):
        # No second table of hand-entered positions to go stale after moving a prop.
        data = dict(
            version=PLAN["revision"], room=self.key, solids=self.boxes, lights=self.lights, faces=self.plates
        )
        self.rigs["body"] = {"manifest": json.dumps(data, separators=(",", ":"))}
        super().export(ao, range_ratio=min(0.22, 1.27 / max(self.d, self.w * 2)))


def panel(m, c, w, h, mat="slate", *, x=X, y=Y, inset=0.056, cut=0.077, bolts=True):
    """Removable wall panel with captive fasteners. c is its front face."""
    p = vec(c)
    n = x.cross(y)
    plate(m, mat, p - n * inset * 0.5, w, h, inset, cut, 0.012, x=x, y=y)
    if bolts:
        for a in (-1, 1):
            for b in (-1, 1):
                pt = p + x * (w * 0.5 - 0.063) * a + y * (h * 0.5 - 0.065) * b
                m.rod("oil", pt - n * 0.003, pt + n * 0.009, 0.018, 6)


def fixture(m, p, w, mat="milk", x=X, y=Y, guards=True):
    """A protected fluorescent tube on an enamel reflector."""
    c = vec(p)
    n = x.cross(y)
    plate(m, "oil", c - n * 0.053, w + 0.19, 0.198, 0.103, 0.042, x=x, y=y)
    m.box("enamel", c - n * 0.012, (w + 0.044, 0.119, 0.039), x=x, y=y, bevel=0.28)
    m.rod(mat, c - x * w * 0.5 + n * 0.018, c + x * w * 0.5 + n * 0.018, 0.038, 9)
    for s in (-1, 1):
        q = c + x * (w / 2 + 0.026) * s
        m.box("iron", q, (0.075, 0.176, 0.149), x=x, y=y, bevel=0.29)
        if guards:
            m.rod(
                "iron",
                c - x * 0.5 * w + y * 0.048 * s + n * 0.063,
                c + x * 0.5 * w + y * 0.048 * s + n * 0.063,
                0.009,
                5,
            )
            for j in range(3):
                t = c + x * (w * (j + 0.52) / 6) * s
                m.rod("iron", t - y * 0.077 + n * 0.066, t + y * 0.077 + n * 0.066, 0.009, 5)


def grille(m, p, w, h, count=7, *, x=X, y=Y, mat="iron"):
    c = vec(p)
    n = x.cross(y)
    plate(m, "black", c - n * 0.015, w, h, 0.037, 0.048, x=x, y=y)
    for i in range(count):
        z = c + y * (h * 0.84 * ((i + 0.5) / count - 0.5))
        m.box(mat, z + n * 0.012, (w - 0.072, h * 0.47 / count, 0.055), x=x, y=y, bevel=0)


def screen(m, p, w, h, title, kind="telemetry", x=X, y=Y, color=None):
    c = vec(p)
    n = x.cross(y)
    plate(m, "oil", c - n * 0.061, w + 0.123, h + 0.131, 0.128, 0.062, 0.017, x=x, y=y)
    plate(m, "bronze", c + n * 0.003, w + 0.047, h + 0.05, 0.016, 0.021, x=x, y=y)
    plate(m, "black", c + n * 0.013, w + 0.031, h + 0.038, 0.019, 0.016, x=x, y=y)
    m.mark(kind, title, c + n * 0.024, w, h, x, y, color)
    for i in range(3):
        m.rod(
            "pilot" if i else "warm",
            c - y * (h * 0.5 + 0.048) + x * (0.037 * i - w * 0.42),
            c - y * (h * 0.5 + 0.048) + x * (0.037 * i - w * 0.42) + n * 0.01,
            0.008,
            6,
        )


def bank(m, p, w, h, cols=6, rows=3, *, x=X, y=Y):
    c = vec(p)
    n = x.cross(y)
    plate(m, "black", c, w, h, 0.042, 0.043, x=x, y=y)
    for i in range(cols):
        for j in range(rows):
            scale = sin(i * 23.1 + j * 8.517 + c.x * 9 + c.y * 4)
            q = c + x * ((i + 0.5) / cols - 0.5) * (w - 0.049) + y * ((j + 0.5) / rows - 0.5) * (h - 0.038)
            if j == rows - 1 and i % 3 == 0:
                m.rod("iron", q, q + n * 0.056, min(0.028, 0.31 * w / cols), 9)
                m.rod("bone", q + n * 0.048, q + n * 0.065, min(0.018, 0.26 * w / cols), 8)
            else:
                ma = "signal" if scale < -0.86 else "pilot" if scale > 0.34 else "iron"
                m.box(
                    ma,
                    q + n * 0.023,
                    ((w - 0.049) * 0.73 / cols, (h - 0.038) * 0.63 / rows, 0.042),
                    x=x,
                    y=y,
                    bevel=0,
                )


def locker(m, c, w, h, *, x=X, mat="slate", label=None, vents=True):
    p = vec(c)
    n = x.cross(Y)
    plate(m, "black", p - n * 0.19, w, h, 0.346, 0.083, x=x)
    panel(m, p, w - 0.04, h - 0.045, mat, x=x, cut=0.082)
    if vents:
        grille(m, p + Y * h * 0.31 + n * 0.009, w * 0.69, min(0.23, h * 0.25), 4, x=x)
    if label:
        m.mark("stencil", label, p + n * 0.004 + Y * h * 0.086, w * 0.7, min(h * 0.16, w * 0.21), x)
    line = p - x * (w * 0.5 - 0.091)
    m.rod("oil", line - Y * 0.136 + n * 0.045, line + Y * 0.136 + n * 0.045, 0.022)
    for a in (-1, 1):
        m.box("bronze", line + Y * 0.135 * a + n * 0.026, (0.061, 0.066, 0.083), x=x, bevel=0.38)
        m.box("iron", p + x * (w * 0.5 - 0.032) + Y * h * 0.285 * a, (0.077, 0.17, 0.086), x=x, bevel=0.29)


def canister(m, c, r, h, mat="iron", axis=Y, light=None):
    p = vec(c)
    m.rod(mat, p - axis * (h * 0.5 - r * 0.29), p + axis * (h * 0.5 - r * 0.29), r, 14)
    for i in (-1, 1):
        a = axis * i
        t = p + a * (h * 0.5 - r * 0.34)
        m.lens(mat, t, r, n=a, depth=r * 0.33, sides=14, rings=4)
        for finish, w, d in [("oil", 1.063, -0.36), ("bronze", 1.08, -0.52)]:
            m.rod(finish, t + a * r * d, t + a * r * (d + 0.137), w * r, 14)
        m.rod("iron", t + a * r * 0.24, t + a * r * 0.48, r * 0.44, 10)
    if light:
        m.rod(light, p + axis * 0.21 * h, p + axis * (0.21 * h + 0.031), r * 1.006, 14)


def wheel(m, c, r, n=Z):
    x, y, n = basis(n)
    p = vec(c)
    m.rod("black", p - n * 0.134, p + n * 0.069, r * 0.18, 9)
    m.arc("oxide", p, r, 0.013, n=n, seg=18, sides=6)
    for j in range(5):
        m.rod("safety", p, p + angle(j * tau / 5, x, y) * r, 0.012, 6)
    m.rod("bronze", p + n * 0.04, p + n * 0.078, r * 0.126, 7)


def tread(m, x, z, w, d, mat="slate", *, bolts=False):
    # Flush rolled tread faces, with recessed oil channels at the seams.
    c = V((x, -0.026, z))
    plate(m, mat, c, w, d, 0.052, 0.075, 0.009, x=X, y=-Z)
    if bolts:
        for a in (-1, 1):
            for b in (-1, 1):
                p = c + X * (w * 0.5 - 0.063) * a + Z * (d * 0.5 - 0.061) * b + Y * 0.026
                m.rod("black", p - Y * 0.004, p + Y * 0.004, 0.025, 7)
                m.rod("iron", p, p + Y * 0.006, 0.014, 6)


def hatch_floor(m, p, r):
    p = vec(p) + Y * 0.009
    for mat, rr, d, y in [
        ("oil", 1, 0.017, 0.0),
        ("shell", 0.894, 0.024, 0.004),
        ("iron", 0.69, 0.026, 0.008),
    ]:
        m.rod(mat, p - Y * 0.01, p + Y * y, r * rr, 28)
        m.arc("bronze" if mat == "shell" else "iron", p + Y * y, r * rr, d, 0.009, n=Y, seg=28, sides=6)
    for i in range(12):
        a = tau * i / 12
        q = p + angle(a, X, Z) * r * 0.798
        m.rod("black", q, q + Y * 0.018, 0.032, 6)
    for i in range(7):
        m.box(
            "black",
            p + Y * 0.007 + Z * (i - 3) * r * 0.125,
            (r * (1.12 - 0.036 * (i - 3) ** 2), 0.012, r * 0.056),
            bevel=0,
        )


def room_shell(m, extra=False):
    """Flat steel pressure boundaries under curved, hand-accessible services."""
    h, d, w = m.h, m.d, m.w
    bridge = m.key == "cockpit"
    hasWindow = any(p["room"] == m.key for p in PLAN["windows"])

    def outline(y):
        if bridge:
            return [
                V((x, y, z)) for x, z in [(-w, 0), (w, 0), (w, -2.7), (1.86, -d), (-1.86, -d), (-w, -2.7)]
            ]
        return [V((x, y, z)) for x, z in [(-w, 0), (w, 0), (w, -d), (-w, -d)]]

    m.skin("oil", [outline(-0.172), outline(-0.038)])
    m.skin("iron", [outline(h - 0.018), outline(h + 0.116)])
    for side in (-1, 1):
        a = DOOR["width"] * 0.5
        m.box("iron", (side * (w + a) / 2, h * 0.5, 0), (w - a, h, 0.286), bevel=0)
        m.block("pressure jamb", side * (w + a) / 2, 0, w - a, 0.396)
    dh = DOOR["height"]
    m.box("slate", (0, (h + dh) * 0.5, 0), (2 * a, h - dh, 0.285), bevel=0)
    if hasWindow:
        windows(m, m.key)
    if not bridge:
        if not hasWindow:
            m.box("iron", (0, h / 2, -d), (2 * w + 0.1, h + 0.02, 0.18), bevel=0)
            m.block("aft wall", 0, -d, w * 2 + 0.07, 0.38)
        for s in (-1, 1):
            m.box("iron", (s * w, h / 2, -d * 0.5), (0.16, h + 0.077, d + 0.14), bevel=0)
            m.block("side wall", s * w, -d * 0.5, 0.39, d + 0.04)
            for k in range(4):
                panel(
                    m,
                    (s * (w - 0.113), 1.35, -d * (k + 0.5) / 4),
                    d / 4 - 0.016,
                    2.31,
                    "slate",
                    x=Z * s,
                    bolts=False,
                )
            for k in range(3):
                x = s * (w - 0.34 - 0.156 * k)
                m.rod(
                    ["copper", "iron", "oil"][k],
                    (x, h - 0.225 + 0.062 * k, -d + 0.1),
                    (x, h - 0.225 + 0.062 * k, 0),
                    0.112 - 0.013 * k,
                    8,
                )
                for z in (-0.53, -1.89, -d + 0.43):
                    m.rod(
                        "bronze" if k == 1 else "shell",
                        (x, h - 0.225 + 0.062 * k, z),
                        (x, h - 0.225 + 0.062 * k, z + 0.09),
                        0.145 - 0.013 * k,
                        8,
                    )
            for z in (-0.415, -d + 0.28):
                pts = [
                    (s * (w - 0.17), -0.04, z),
                    (s * (w - 0.178), h - 0.72, z),
                    (s * (w - 0.57), h - 0.308, z),
                    (s * (w - 1.24), h - 0.133, z),
                    (0, h - 0.116, z),
                ]
                m.sweep("keel", pts, 0.103, 0.124, axis=Z, exp=0.4, sides=8)
                m.sweep("iron", [vec(p) + Z * 0.071 for p in pts], 0.044, 0.145, axis=Z, exp=0.51, sides=7)
            # Both the crash rail and the kick plate follow the sill.
            m.rod("iron", (s * (w - 0.135), 0.21, -d), (s * (w - 0.135), 0.21, 0), 0.126, 9)
    count = 6 if w > 2 else 4
    col = 7 if w > 2 else 4
    for row in range(count):
        z = -d * (row + 0.5) / count
        span = (
            w - 0.015
            if not bridge or row < 3
            else w - 0.015 - (w - 1.85) * max(0, (d * (row + 1) / count - 2.7) / 2.15)
        )
        for j in range(col):
            x = (j - (col - 1) * 0.5) * 2 * span / col
            tread(
                m,
                x,
                z,
                2 * span / col - 0.016,
                d / count - 0.021,
                "iron" if (j + row * 2) % 3 else "slate",
                bolts=not bridge and j in (1, col - 2),
            )
    if not (bridge or extra):
        for j in range(4):
            z = -(j + 0.5) * d / 4
            panel(m, (0, h - 0.083, z), 2.09, d / 4 - 0.037, "keel", y=Z, bolts=False)
        fixture(
            m,
            (0, h - 0.166, -1.64),
            1.21,
            "warm" if m.key in ["sleeping", "galley", "cargo"] else "milk",
            y=Z,
        )
        grille(m, (0, h - 0.145, -2.69), 1.02, 0.67, 9, y=Z)
        m.lamp(
            (0, h - 0.36, -1.68),
            4.28,
            3.67,
            "#e4d9bc" if m.key in ["sleeping", "galley", "cargo"] else "#d4ede7",
        )
    m.lamp((0, 1.85, -0.42), 0.68, 2.7)
    for s in (-1, 1):
        m.rod("bronze", (s * 0.769, -0.027, -0.16), (s * 0.769, -0.027, -d + 0.16), 0.039, 7)
        for z in (-0.71, -d + 0.57):
            m.box("pilot", (s * 0.77, 0.007, z), (0.047, 0.017, 0.26), bevel=0)
