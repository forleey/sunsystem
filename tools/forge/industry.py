"""Excavated bodies, refinery trains, derricks and orbital city blocks."""

from mathutils import noise
import bmesh
import random
from mesh import *
from hardware import hoist, pipe, damper


def stone(m, c, dims, seed, subdivisions=4, mat="ore"):
    """Distorted icosahedron, stratified cuts, impact basins and sharp fractures."""
    rng = random.Random(seed)
    key = V([rng.random() * 31 for i in range(3)])
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=subdivisions, radius=1)
    tmp.verts.index_update()
    p = []
    craters = [
        (V([rng.uniform(-1, 1) for _ in range(3)]).normalized(), rng.uniform(0.17, 0.37)) for i in range(9)
    ]
    for v in tmp.verts:
        n = v.co.normalized()
        h = 1
        for scale, amount in [(1.6, 0.24), (3.61, 0.179), (6, 0.107), (11.45, 0.072), (25.27, 0.051)]:
            h += amount * noise.noise(n * scale + key, noise_basis="PERLIN_NEW")
        h -= 0.102 * abs(noise.noise(n * 4.2 + key * 1.75, noise_basis="VORONOI_F2F1"))
        for direction, r in craters:
            dist = (direction - n).length / r
            if dist < 1.19:
                h += r * (0.11 * math.exp(-64 * (dist - 0.84) ** 2) - 0.54 * max(0, 1 - dist * dist) ** 2)
        vtx = vec(c) + V([d * h * x for d, x in zip(dims, n)])
        p.append(vtx)
    m.add(mat, p, [tuple(v.index for v in f.verts) for f in tmp.faces])
    tmp.free()


def refinery(m, c, w, h, axis=Y):
    u, v, axis = basis(axis)
    c = vec(c)
    m.rod("oil", c, c + axis * h, w, 18)
    for i in range(7):
        t = i / 7
        mid = c + axis * h * t
        m.rod("oxide" if i % 3 == 0 else "iron", mid, mid + axis * h * 0.114, w * 1.09, 16)
        if i in (2, 5):
            m.rod("ember", mid + axis * h * 0.111, mid + axis * h * 0.13, w * 1.105, 16)
    m.rod("black", c + axis * h, c + axis * h * 1.092, w * 0.88, 15)
    m.arc("safety", c + axis * h * 1.085, w * 0.8, w * 0.083, n=axis, seg=18, sides=6)
    m.lens("signal", c + axis * h * 1.09, w * 0.61, n=axis, depth=w * 0.1, sides=12, rings=3)
    m.vents.extend([*(c + axis * h * 1.09), *axis, float(w * 0.59)])
    for j in range(4):
        rad = angle(j * pi / 2, u, v)
        a = c + rad * w * 1.16
        m.rod("shell" if j % 2 else "copper", a, a + axis * h * 0.95, w * 0.096, 6)
    m.box("keel", c + axis * h * 0.73, (w * 2.77, w * 2.77, w * 0.33), x=u, y=v, bevel=0.19)


def crane(m, c, reach, rise, direction, load=1.6):
    c = vec(c)
    d = vec(direction).normalized()
    n = d.cross(Y).normalized()
    shoulder = c + Y * rise
    hook = shoulder + d * reach - Y * rise * 0.25
    hoist(m, c, shoulder, 3.3, 3.5, x=n, divisions=6, mat="safety")
    hoist(m, shoulder - d * reach * 0.24, hook, 2.06, 2.31, x=n, divisions=10, mat="oxide")
    m.box("keel", shoulder - Y * 2, (6.72, 5.6, 6.52), x=n)
    m.box("ember", shoulder - Y * 1.8 + d * 3.27, (4.93, 0.65, 0.23), x=n, bevel=0)
    for s in (-1, 1):
        m.rod("iron", shoulder + Y * 4.5 + n * s * 0.78, hook - s * n * 0.79, 0.135)
        m.rod("keel", shoulder + Y * 4.5 + n * s * 0.78, shoulder - Y * 3 + n * s * 0.78, 0.41)

    for j in range(9):
        a = mix(shoulder, hook, j / 9)
        m.rod("pilot" if j % 2 else "signal", a + Y * 1.18, a + Y * 1.55, 0.31, 6)
    m.lens("ember", shoulder + Y * 4.52, 0.43, n=Y, sides=8, rings=3)
    m.box("signal", hook + Y * 1.39, (1.31, 0.43, 0.81), x=n, bevel=0)
    # Runtime hoist positions and stack outlets are local glTF metadata.
    # The ropes shorten about the boom end while the cargo moves rigidly.
    original = m.part
    key = "winch" + str(len(m.rigs) // 2)
    m.part = key
    m.rigs[key] = {"pulley": float(hook.y), "drop": float(rise * 0.84)}
    for s in (-1, 1):
        m.rod("black", hook + n * s * 0.7, hook + n * s * 0.7 - Y * rise * 0.84, 0.19)
    m.part = key + "Cargo"
    m.rigs[m.part] = {"winch": key}
    m.box("iron", hook - Y * rise * 0.84, (load * 1.9, load * 2.1, load * 2.3), x=n)
    for i in range(-1, 2):
        m.box(
            "safety",
            hook - Y * rise * 0.84 + Y * i * load * 0.56,
            (load * 1.95, load * 0.21, load * 2.36),
            x=n,
            bevel=0,
        )

    m.part = original


def belt_mine(m):
    # The asteroid lies behind the docking channel. The surface is quarried
    # for a hot cutting wheel, with separate gantries on the lit terraces.
    stone(m, (-7, -6, -8), (58, 62, 41), 929, 6)
    for p, d, k in [
        ((-41, 8, -8), (27, 33, 37), 112),
        ((28, -28, -4), (32, 26, 29), 564),
        ((-11, -42, -13), (39, 26, 34), 227),
        ((3, 35, -11), (24, 26, 20), 186),
    ]:
        stone(m, p, d, k, 4, "slag")
    # The extraction wheel rotates around the same axis as the service port.
    m.rod("keel", (0, 0, 17), (0, 0, 32), 30, 32)
    m.arc("iron", Z * 34, 33, 3.16, 2.45, seg=72, exp=0.47)
    m.arc("safety", Z * 36.48, 34.6, 0.42, seg=76, sides=6)
    m.arc("ember", Z * 36.35, 29.92, 0.37, seg=76, sides=6)
    for j in range(24):
        a = tau * j / 24
        u = angle(a)
        v = angle(a + pi / 2)
        if j % 4 == 0:
            hoist(m, u * 29 + Z * 35, u * 55 + Z * 1.1, 3.26, 3.21, x=v, divisions=4)
        m.box("keel", u * 34 + Z * 35, (3.28, 7.53, 4.82), x=v, y=u, bevel=0.24)
        m.box("ember" if j % 4 else "pilot", u * 35 + Z * 37.62, (1.49, 2.48, 0.44), x=v, y=u, bevel=0)
    m.part = "rotor"
    for j in range(21):
        a = tau * j / 21
        u = angle(a)
        v = angle(a + pi / 2)
        m.arc(
            "oxide",
            Z * 33,
            21.44,
            6.82,
            2.41,
            start=a + 0.02,
            end=a + 0.269,
            seg=7,
            sides=8,
            exp=0.38,
            roll=0.26,
        )
        m.rod("iron", u * 17 + Z * 34, u * 28 + v * 3 + Z * 36, 0.79, 7)
        m.rod("signal", u * 19.63 + Z * 35.92, u * 27.3 + v * 2.3 + Z * 36, 0.266, 6)
    m.arc("iron", Z * 32, 21, 1.7, seg=48)
    m.part = "body"
    # Asymmetric superstructure and swaying slack in the feed lines.
    hoist(m, (-51, 7, 0), (55, 7, 0), 5, 5, x=Y, divisions=19)
    crane(m, (37, 19, 12), 34, 30, (1, 0, 0.41), 2.47)
    crane(m, (-33, 21, 5), 43, 46, (-1, 0, 0.28), 3.55)
    for j in range(5):
        x = (j - 2) * 8.63
        c = V((x, 34, -1.66 * j))
        refinery(m, c, 3.26 if j != 4 else 4.4, 29 + (j * 19) % 28)
        pipe(
            m,
            "copper" if j % 2 else "oil",
            [c + Y * 13, c + Y * 15 + Z * 15, (x, 48, 25), (x * 0.72, 32.71, 34.6)],
            0.81,
            bands=(0.18, 0.32, 0.64, 0.78),
            trim="iron",
        )
    for s in (-1, 1):
        for i in range(6):
            t = i / 5
            p = V((s * (25 + 4.43 * i), -16 - 6 * cos(i), 16))
            q = V((s * (36 + 5 * i), -51 + 9 * t, 2))
            m.box("iron" if i % 2 else "oxide", p, (4.82, 16.4, 6.79), bevel=0.29)
            m.rod("keel", p, q, 2.61, 8)
            m.rod("signal" if i % 3 else "ember", q, q - Y * 1.9, 1.93, 8)
            m.box("safety", q + Y * 2, (5.58, 1.31, 5.58), bevel=0)
            pipe(
                m,
                "iron" if i % 2 else "oxide",
                [
                    p - Y * 2,
                    p - Y * 15 + Z * 7,
                    (s * (23 + t * 6), -41 - 11 * t, 26),
                    (s * (7 + 9 * t), -31.66, 37),
                ],
                0.57,
                bands=(0.14, 0.51, 0.72),
            )
        for i in range(3):
            start = V((s * 41, 3, 22))
            m.cable(
                "black",
                start,
                start + X * s * (51 - 2 * i) - Y * 17,
                (s * (35 + i * 4), -73 - i * 8, 21),
                (s * 7, -61, -2),
                0.41,
                15,
            )
    for i in range(5):
        t = (i - 2) * 7.31
        m.rod("iron" if i % 2 else "oxide", (t, -41, -3), (t * 0.8, -83 + abs(i - 2) * 11, -1), 2.86, 9)
        m.rod("signal", (t * 0.8, -83 + abs(i - 2) * 11, -1), (t * 0.8, -84 + abs(i - 2) * 11, -1), 1.91, 9)
    # Loose ejecta trailing in the shade behind the station.
    rng = random.Random(415)
    for j in range(42):
        a = rng.random() * tau
        d = angle(a)
        c = d * rng.uniform(62, 98) - Z * rng.uniform(-8, 29)
        r = 0.66 + 5.42 * rng.random() ** 2
        stone(m, c, (r, r * rng.uniform(0.54, 1.35), r * 0.87), 150 + j, 2, "ore" if j % 3 else "slag")


def block(m, base, x, y, width, height, depth, rng, *, landmark=False):
    """A stepped, habitable tower. Local Y is the street normal."""
    x = vec(x).normalized()
    y = vec(y).normalized()
    z = x.cross(y)
    base = vec(base)
    cladding = "bone" if rng.random() < 0.62 else "shell"
    glazing = "glass" if rng.random() < 0.68 else "keel"
    light = rng.choice(["pilot", "pearl", "pilot", "ember"])
    w, h, d = width, height, depth

    def terrace(mat, dx, dy, dz, sx, sy, sz, bev=0):
        m.box(mat, base + x * dx + y * dy + z * dz, (sx, sy, sz), x=x, y=y, bevel=bev)

    kind = int(abs(base.x * 6.18 + base.z * 7.71 + base.y * 3.6)) % 7
    if kind in (0, 1, 2) or landmark:
        # Faceted towers with different setbacks, a service spine and a
        # cantilevered crown. These are sections along the street normal.
        shift = 0.33 if kind == 0 else -0.21
        floor = [
            (-0.02, 1, 0),
            (0.34, 1, 0),
            (0.67, 0.92, shift * 0.3),
            (0.81, 0.76, shift),
            (1.05, 0.52 if kind else 0.16, shift * 0.87),
        ]
        rows = []
        for t, r, dx in floor:
            rows.append(
                [
                    base + y * h * t + x * w * (dx + sx * r * 0.49) + z * d * sz * r * 0.51
                    for sx, sz in [
                        (-1, -0.73),
                        (-0.72, -1),
                        (0.72, -1),
                        (1, -0.73),
                        (1, 0.73),
                        (0.72, 1),
                        (-0.72, 1),
                        (-1, 0.73),
                    ]
                ]
            )
        m.skin(glazing, rows)
        terrace(cladding, w * -0.351, h * 0.46, d * 0.18, w * 0.26, h * 0.98, d * 0.85)
        terrace("edge", 0, h * 0.34, 0, w * 1.07, 0.075 * w, d * 1.13)
        terrace("bronze", w * shift * 0.48, h * 0.67, 0, w * 1.19, 0.063 * w, d * 0.99)
        if kind != 0:
            terrace(cladding, w * shift * 0.88, h * 1.045, 0, w * 0.58, w * 0.11, d * 0.57)
        if kind == 1:
            terrace("pilot", -0.472 * w, h * 0.71, d * 0.622, w * 0.068, h * 0.46, d * 0.08)
    else:
        terrace(glazing, 0, h * 0.48, 0, w, h, d)
        terrace(cladding, w * -0.39, h * 0.57, 0, w * 0.29, h * 1.14, d * 1.07)
        terrace("edge", 0, h, 0, w * 1.08, w * 0.11, d * 1.09)
        if kind == 4:
            terrace("bronze", w * 0.16, h * 1.15, 0, w * 0.12, h * 0.34, d * 0.17)
            terrace(light, w * 0.16, h * 1.32, 0, w * 0.145, w * 0.077, d * 0.19)
        else:
            terrace(cladding, -0.13 * w, h * 1.043, 0.07 * d, w * 0.54, 0.23 * h, d * 0.73)
    if landmark:
        terrace("bronze", 0.45 * w, h * 0.51, 0, w * 0.27, h * 1.1, d * 1.11, 0.16)
        terrace("pearl", 0.437 * w, h * 0.6, 0.565 * d, w * 0.085, h * 0.7, d * 0.05)
        m.rod("edge", base + y * h, base + y * h * 1.36, 0.073 * w, 7)
        m.lens("pearl", base + y * h * 1.36, w * 0.071, n=y, sides=6, rings=2)
        for k in range(4):
            terrace("edge", 0, h * (0.52 + 0.094 * k), 0, w * 1.14, 0.089 * w, d * 1.18)
    floors = max(2, min(22, round(h / 0.92)))
    for i in range(1, floors):
        level = (i + 0.2) * h / floors
        if rng.random() > 0.38:
            side = rng.choice([1, -1])
            terrace(
                light if i % 4 else "pilot",
                w * 0.033,
                level,
                side * d * 0.505,
                w * rng.uniform(0.17, 0.62),
                min(0.236, h / floors * 0.43),
                0.13,
            )
        if i % 3 != 0 and landmark:
            terrace("pilot" if i % 3 == 2 else light, w * 0.513, level, 0, 0.153, 0.18, d * 0.66)


def city(m, side, y):
    """Dual counter-rotating cities. A bright façade lines the outer edge,
    with longer financial spires and lower residential neighbourhoods inland.
    """
    rng = random.Random(421 + side)
    for radius, num, lo, hi in [(59.6, 78, 2.7, 14), (54, 51, 6, 35), (48.8, 51, 3, 18)]:
        for j in range(num):
            a = tau * (j + rng.uniform(-0.15, 0.15)) / num
            u = angle(a, X, -Z)
            v = angle(a + pi * 0.5, X, -Z)
            t = 1 - abs(math.sin(2.5 * a + 0.5))
            h = lo + (hi - lo) * (rng.random() * 0.5 + t * 0.5)
            landmark = radius == 54 and j % 8 == 2
            if landmark:
                h = 39 + rng.random() * 11
            # Centre of rotation and portal view remain unobstructed.
            block(
                m,
                u * radius + Y * (y + side * 1.34),
                v * side,
                Y * side,
                rng.uniform(1.8, 3.51),
                h,
                rng.uniform(1.6, 3.87),
                rng,
                landmark=landmark,
            )
    # Outer rapid-transit loop and footbridges across the gaps.
    for i in range(9):
        a = tau * i / 9
        m.arc("edge", Y * (y + side * 5.8), 64, 0.69, 0.41, n=Y, start=a, end=a + 0.651, seg=15, sides=6)
        m.arc(
            "pearl", Y * (y + side * 6.27), 64, 0.115, 0.18, n=Y, start=a + 0.07, end=a + 0.596, seg=13, sides=5
        )
        for j in range(4):
            u = angle(a + j * 0.19, X, -Z)
            m.rod("bone", u * 60 + Y * y, u * 64 + Y * (y + side * 5.8), 0.54, 6)
    for j in range(19):
        a = tau * j / 19
        u = angle(a, X, -Z)
        m.arc("bronze", Y * (y + side * 12), 53, 0.47, 0.44, n=Y, start=a, end=a + 0.294, seg=7, sides=6)
        m.rod("edge", u * 53 + Y * y, u * 53 + Y * (y + side * 12), 0.51, 7)


def halo_city(m):
    rng = random.Random(814)
    for j in range(12):
        a = tau * j / 12
        for i in range(1, 10):
            t = i / 10
            b = a + t * tau / 12
            n = angle(b)
            x = angle(b - pi * 0.5)
            h = 4.2 + (0.38 + abs(t - 0.5) * 1.24) * rng.random() ** 2 * 14.1
            block(
                m,
                n * 75.31 + Z * rng.uniform(-0.73, 1.52),
                x,
                n,
                rng.uniform(1.4, 3.08),
                h,
                rng.uniform(2.15, 4.29),
                rng,
                landmark=i == 3 and j % 3 == 1,
            )
            if i % 3:
                block(m, n * 70 - Z * 2.57, x, n, 1.78, rng.uniform(4.4, 10.3), 1.82, rng)
    # Interrupted line of pearls follows the actual navigable perimeter.
    for j in range(96):
        b = tau * j / 96
        m.arc(
            "pearl" if j % 4 == 0 else "pilot",
            Z * 3.67,
            75.36,
            0.19,
            0.31,
            start=b,
            end=b + 0.043,
            seg=3,
            sides=5,
        )


def mars_works(m):
    """Twin clamped carbonaceous bodies and four long counterweights."""
    for s in (-1, 1):
        stone(m, (s * 53, s * 9, -4), (22.6, 25, 24.7), 213 + s, 5, "slag")
        for j in range(7):
            a = j * tau / 7
            stone(m, (s * 54 + cos(a) * 20, s * 7 + sin(a) * 22, -1), (6, 5.4, 8), 511 + j * s, 3)
        for j in range(3):
            refinery(m, (s * (35 + 9 * j), 19 + s * 3, 2 + j * 3), 3.08, 19 + 7 * j)
        for j in range(4):
            z = 15 - j * 10
            p = V((s * 48, -18, z))
            q = V((s * 71, -23, z))
            hoist(m, p, q, 2.2, 2.4, x=Z, divisions=4, mat="keel")
            damper(m, (s * 37, -41, z), q, 0.93)
            pipe(
                m,
                "oxide" if j % 2 else "iron",
                [(s * 19, -40, z * 0.5), (s * 49, -54, z * 0.7), (s * 63, -37, z), (s * 71, -19, z)],
                0.71,
                bands=(0.17, 0.27, 0.59, 0.79),
            )
        hoist(m, (s * 18, 24, 12), (s * 62, 7, 21), 3, 3.21, x=Y, divisions=8)
        coil_yoke = V((s * 52, s * 7, 12))
        m.rod("iron", coil_yoke, coil_yoke + Z * 7, 12, 28)
        for j in range(4):
            m.arc(
                "ember" if j % 2 == 0 else "safety",
                coil_yoke + Z * (7.22 + j * 0.43),
                10 - j * 1.24,
                0.35,
                seg=32,
                sides=6,
            )
        for i in range(8):
            a = tau * i / 8
            d = angle(a)
            m.box("iron", coil_yoke + d * 11 + Z * 6.46, (3.1, 4.3, 5), x=angle(a + pi * 0.5), y=d)
        crane(m, (s * 22, 34, -8), 38, 17 + 6 * s, (s * 0.8, 0, -0.6), 1.8)
