"""Pressure vessel dimensions and window seats, shared by both sides of the hull."""

import json
from mesh import *

source = (ROOT / "js/interior/cabin_layout.js").read_text()
PLAN = json.loads(source.split("export const CABIN = ")[1].strip().rstrip(";"))
ROOMS, DOOR, FLOOR = PLAN["rooms"], PLAN["door"], PLAN["floor"]


def frame(room):
    x, z, quarter = ROOMS[room]["entry"]
    u = angle(-quarter * pi / 2, X, Z)
    return V((x, FLOOR, z)), u, u.cross(Y)


def transform(room, p):
    c, u, n = frame(room)
    return c + u * p[0] + Y * p[1] + n * p[2]


def corners(w, h, cut):
    a, b = w / 2, h / 2
    d = min(cut, a * 0.99, b * 0.99)
    return [
        (a, b - d),
        (a - d, b),
        (-a + d, b),
        (-a, b - d),
        (-a, -b + d),
        (-a + d, -b),
        (a - d, -b),
        (a, -b + d),
    ]


def plate(m, mat, c, w, h, depth, cut=0.08, trim=0.012, *, x=X, y=Y):
    """Octagonal press forging with 45 degree rolled edges."""
    n, c = x.cross(y), vec(c)
    b = min(trim, depth * 0.44, min(w, h) * 0.19)
    rings = (
        [(-depth / 2, 0), (depth / 2, 0)]
        if not b
        else [(-depth / 2, b), (-depth / 2 + b, 0), (depth / 2 - b, 0), (depth / 2, b)]
    )
    m.skin(
        mat,
        [
            [c + n * t + x * a + y * v for a, v in corners(w - 2 * s, h - 2 * s, max(0.002, cut - s * 0.55))]
            for t, s in rings
        ],
    )


def bezel(m, mat, c, w, h, cut, sections, *, x=X, y=Y):
    """Open frame. Each station is (expansion from aperture, depth along normal)."""
    n, c = x.cross(y), vec(c)
    m.skin(
        mat,
        [
            [c + x * a + y * b + n * z for a, b in corners(w + 2 * r, h + 2 * r, cut + 0.58 * r)]
            for r, z in sections
        ],
        cap=False,
        loop=True,
    )


def windows(m, room, outside=False):
    for port in PLAN["windows"]:
        if port["room"] != room:
            continue
        a, b = [V((p[0], 0, p[1])) for p in port["edge"]]
        w = (b - a).length
        axis = (b - a).normalized()
        n = axis.cross(Y)  # into the cabin
        mid = (a + b) * 0.5
        if outside:
            mid = transform(room, mid)
            _, u, v = frame(room)
            axis = u * axis.x + v * axis.z
            n = axis.cross(Y)
        width, height, clip = w - port["margin"] * 2, port["height"], port["clip"]
        center = mid + Y * (port["sill"] + height * 0.5)
        if outside:
            plate(m, "glass", center - n * 0.182, width + 0.06, height + 0.06, 0.11, clip, x=axis)
            for i in (-1, 1):
                # Recessed work lights along the bottom of the pressure glass.
                m.box(
                    "pilot",
                    center + axis * i * width * 0.227 - n * 0.25 - Y * (height * 0.5 - 0.097),
                    (width * 0.305, 0.019, 0.034),
                    x=axis,
                    bevel=0,
                )
                p = center + axis * i * (width * 0.5 - 0.15) - n * 0.27
                for j in range(3):
                    m.box(
                        "signal" if j == 2 else "pilot",
                        p + Y * (0.22 - j * 0.10),
                        (0.035, 0.069, 0.029),
                        x=axis,
                        bevel=0,
                    )
            # A thin, interrupted line of warm pressure seals is visible from orbit.
            for material, q, r, z, length in [
                ("iron", -0.018, 0.095, 0.19, 0.32),
                ("bronze", 0.042, 0.078, 0.325, 0.34),
                ("keel", 0.09, 0.145, 0.18, 0.29),
                ("pilot", -0.017, 0.008, 0.316, 0.34),
            ]:
                bezel(
                    m,
                    material,
                    center,
                    width,
                    height,
                    clip,
                    [(q, -z), (q, -length), (r, -length), (r, -z)],
                    x=axis,
                )
        else:
            # An unbroken outer frame up to the roof/floor, including the corners.
            # The annulus is hollow all the way through the reveal.
            wall = ROOMS[room]["height"]
            small = corners(width + 0.19, height + 0.19, clip + 0.06)
            large = corners(w + 0.032, wall + 0.04, 0.003)

            def edge(t, shape, p):
                return [p + n * t + axis * u + Y * v for u, v in shape]

            y = mid + Y * wall * 0.5
            m.skin(
                "iron",
                [
                    edge(-0.18, small, center),
                    edge(-0.18, large, y),
                    edge(0.09, large, y),
                    edge(0.09, small, center),
                ],
                cap=False,
                loop=True,
            )
            for ma, section in [
                ("oil", [(-0.035, -0.21), (0.112, -0.21), (0.112, 0.193), (0.054, 0.204), (-0.035, 0.088)]),
                ("bronze", [(-0.022, 0.067), (0.028, 0.102), (0.046, 0.172), (0.002, 0.116)]),
                ("edge", [(0.066, 0.178), (0.109, 0.166), (0.114, 0.214), (0.08, 0.218)]),
                ("black", [(-0.052, -0.16), (-0.024, -0.16), (-0.024, -0.085), (-0.052, -0.085)]),
            ]:
                bezel(m, ma, center, width, height, clip, section, x=axis)
            for sign in (-1, 1):
                m.rod(
                    "iron",
                    mid + axis * sign * w * 0.5 - Y * 0.04,
                    mid + axis * sign * w * 0.5 + Y * (wall + 0.02),
                    0.135,
                    9,
                )
            m.solid(
                "window frame",
                min(a.x, b.x) - 0.12,
                max(a.x, b.x) + 0.12,
                min(a.z, b.z) - 0.12,
                max(a.z, b.z) + 0.12,
                diagonal=(a, b),
            )
        for s in (-1, 1):
            for dy in (-1, 1):
                v = center + Y * dy * (height * 0.5 + 0.09) + axis * s * (width * 0.5 - clip - 0.2)
                v += n * (-0.306 if outside else 0.205)
                plate(m, "shell", v, 0.38, 0.122, 0.105, 0.032, x=axis)
                for sign in (-1, 1):
                    p = v + axis * sign * 0.12
                    m.rod("black", p - n * 0.066, p + n * 0.066, 0.024, 6)
