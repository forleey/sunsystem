"""Seven different orbital structures. The positive Z axis is the approach.
The service throat is fixed to the core. Rotating parts always turn behind it.
"""

from mesh import *
from ships import rib, slit
import random
from industry import city, halo_city, mars_works, belt_mine


def port(m, light="jade"):
    """Sixteen service galleries round a pressure bulkhead. Keep the throat
    unobstructed to radius five so small craft can use the same final approach.
    """
    m.part = "dock"
    m.spindle(
        "basalt",
        [
            (-21, 2.52, 2.52, 0),
            (-10, 13.32, 13.32, 0),
            (5, 15.21, 15.21, 0),
            (16, 11.43, 11.43, 0),
            (18, 8.01, 8.01, 0),
        ],
        sides=36,
        exp=1,
    )
    for i in range(12):
        t = i / 11
        z = 14 + t * 17.2
        w = (0.96 + 0.29 * (1 - t) ** 2) * 9
        m.arc("keel" if i % 3 else "bronze", (0, 0, z), w, 0.92, 1.21, seg=40)
        if i % 3 == 1:
            m.arc("shell", (0, 0, z + 0.52), w - 0.86, 0.147, seg=40, sides=5)
    m.rod("keel", Z * 17.75, Z * 18.11, 7.9, 40)
    # A dark seal split on a diagonal. Sliding locks stop short of the seam.
    m.rod("basalt", Z * 18.09, Z * 18.26, 4.64, 32)
    u = angle(0.32)
    v = angle(0.32 + pi / 2)
    for side in (-1, 1):
        for i in range(6):
            r = (0.44 + i * 0.731) * side
            w = sqrt(4.6**2 - (abs(r) + 0.32) ** 2)
            m.box("shell" if i % 2 else "keel", v * r + Z * 18.31, (w * 2, 0.694, 0.17), x=u, y=v, bevel=0.72)
        for j in range(5):
            c = Z * 18.425 + u * (j * 1.75 - 3.5) + v * side * 0.62
            m.box("basalt", c, (1.12, 1.02, 0.28), x=u, y=v, bevel=0.7)
            m.box("bronze", c + Z * 0.15, (0.61, 0.87, 0.16), x=u, y=v)
            for q in (-0.17, 0.17):
                m.box("glass", c + Z * 0.237 + u * q, (0.082, 0.71, 0.079), x=u, y=v, bevel=0)
    for r, w, z in [(1.36, 0.094, 18.68), (4.72, 0.181, 18.34), (5.29, 0.085, 18.36), (6.16, 0.233, 18.38)]:
        m.arc("bronze" if w < 0.1 else "basalt", Z * z, r, w, w * 1.36, seg=48, sides=6)
    m.rod("keel", Z * 18.41, Z * 18.73, 1.28, 20)
    m.rod("glass", Z * 18.72, Z * 18.82, 0.74, 16)
    for i in range(16):
        a = i * tau / 16
        u = angle(a)
        v = angle(a + pi / 2)
        rib(
            m,
            "bone" if i % 4 == 0 else "shell",
            [u * 15.3, u * 14.85 + Z * 13, u * 9.27 + Z * 24, u * 10.08 + Z * 33],
            1.53,
            0.78,
            v,
            n=8,
        )
        m.arc(light, (0, 0, 32.23), 7.92, 0.111, 0.14, start=a + 0.092, end=a + 0.279, seg=5, sides=6)
        if i % 4 == 0:
            m.rod("bronze", u * 7.74 + Z * 30, u * 7.74 + Z * 37, 0.207)
            m.lens("ember", u * 7.74 + Z * 37, 0.227, sides=8, rings=4)
        if i % 2 == 0:
            m.arc("shell", Z * 18.52, 5.64, 0.54, 0.31, start=a + 0.041, end=a + 0.663, seg=5, sides=8, exp=0.5)
            m.arc("pilot", Z * 18.83, 5.92, 0.032, 0.031, start=a + 0.17, end=a + 0.36, seg=4, sides=5)
            m.rod("keel", u * 6.63 + Z * 18, u * 6.63 + Z * 32, 0.37, 8)
        # Paired pipes, alternating deep and shallow galleries.
        for side in (-1, 1):
            x = u * 7.17 + v * side * 0.54
            m.rod("bronze" if side > 0 else "shell", x + Z * 18, x + Z * 32, 0.16, 7)
        for j in range(4):
            z = 20.1 + 3.29 * j
            m.box("keel", u * 7.48 + Z * z, (1.31, 1.06, 2.81), x=v, y=-u, bevel=0.25)
            m.box("basalt", u * 6.93 + Z * z, (1.21, 0.23, 2.33), x=v, y=-u, bevel=0)
            m.box("pilot", u * 6.8 + v * 0.15 + Z * (z + 0.31), (0.66, 0.042, 0.092), x=v, y=-u, bevel=0)
            m.box("bronze", u * 6.96 + Z * (z - 1.34), (2.14, 0.44, 0.26), x=v, y=-u, bevel=0)
            if (i + j) % 3 == 1:
                m.box("ember", u * 6.70 + v * 0.34 + Z * (z - 1.24), (0.245, 0.106, 0.16), x=v, y=-u, bevel=0)
    m.part = "body"


def conduit(m, a, lo, hi, z, w, light="jade", bend=0):
    u = angle(a)
    v = angle(a + pi / 2)
    p = [
        u * lo + Z * z,
        u * mix(lo, hi, 0.42) + v * bend + Z * (z + w * 1.35),
        u * mix(lo, hi, 0.86) + v * bend + Z * (z - w * 0.71),
        u * hi + Z * z,
    ]
    rib(m, "shell", p, w, w * 0.81, v, n=12)
    for s in (-1, 1):
        m.cable("bronze", *[q + v * w * 0.64 * s for q in p], w * 0.139)
    m.cable(light, p[0], p[1] + Z * w * 1.52, p[2] + Z * w * 1.13, p[3], w * 0.059)


def lanterns(m, r, z, num, mat="ember", seed=26, wide=1):
    """Interrupted double rows with unequal gaps: beacons and occupied bays."""
    gen = random.Random(seed)
    for j in range(num):
        if gen.random() < 0.32:
            continue
        a = tau * (j + gen.uniform(-0.09, 0.09)) / num
        u = angle(a)
        v = angle(a + pi * 0.5)
        m.box(
            mat if j % 5 else "pilot",
            u * r + Z * z,
            (wide * gen.uniform(0.21, 1.21), wide * 0.22, 0.21),
            x=v,
            y=-u,
            bevel=0,
        )


def band(m, r, w, depth, z, count, light="jade", warm=False):
    """A pressure band in separated overlapping scale armour with two live decks."""
    c = Z * z
    m.arc("basalt", c, r, w, depth, n=Z, seg=max(64, count * 3), exp=0.45)
    for sign in (1, -1):
        m.arc("keel", c, r + sign * w * 0.99, 0.62, depth * 0.88, n=Z, seg=88, exp=0.65, sides=8)
    m.arc(light, c + Z * depth * 0.87, r - w * 0.71, 0.16, 0.18, seg=100, sides=5)
    for j in range(count):
        a = (j + 0.044) * tau / count
        b = (j + 0.95) * tau / count
        m.tone = 0.74 + 0.42 * (0.5 + 0.5 * sin(j * 3.12 + 1))
        m.arc(
            "bronze" if warm and j % 4 == 0 else ("bone" if j % 3 == 0 else "shell"),
            c,
            r + w * 0.18,
            w * 0.9,
            depth * 1.118,
            start=a,
            end=b,
            seg=5,
            exp=0.43,
            roll=0.21,
            sides=8,
        )
        m.tone = 1
        v = angle(a)
        u = angle(a + pi * 0.5)
        m.box("basalt", v * r + c + Z * depth, (w * 0.28, w * 1.62, 0.61), x=u, y=-v, bevel=0)
        if j % 3 != 2:
            m.arc(
                "bronze",
                c + Z * (depth * 1.174),
                r + w * 0.32,
                w * 0.053,
                0.15,
                start=a,
                end=b - 0.013,
                seg=4,
                sides=5,
            )
        if j % 4 == 0:
            m.lens(light, v * (r + w * 0.9) + c + Z * depth, 0.36, sides=7, rings=3)
    lanterns(m, r + w * 0.06, z + depth * 1.22, count * 5, "ember", count, 1.35)
    lanterns(m, r - w * 0.34, z + depth * 1.29, count * 4, "pilot", count + 1, 1.25)


def eclipse():
    # Spacedock One: a fractured sun clock. Negative space between the six
    # nave supports leaves room for the Earth moving behind the inner rotor.
    m = Model("eclipse")
    port(m)
    for i in range(6):
        a = i * pi / 3 + pi / 6
        conduit(m, a, 9, 69, 2, 3.1, bend=9)
        for j in (-1, 1):
            u = angle(a)
            v = angle(a + j * 0.26)
            rib(m, "keel", [u * 11 - Z * 8, u * 23 - Z * 26, v * 37 - Z * 4, v * 71], 1.8, 1.33, Z, n=14)
    band(m, 65, 4.9, 4.8, 0, 42)
    m.arc("bronze", ORIGIN, 77, 0.77, 1.9, seg=116)
    m.arc("jade", ORIGIN, 75.81, 0.16, 0.43, seg=112)
    for i in range(12):
        a = i * tau / 12 + pi / 2
        u = angle(a)
        v = angle(a + pi / 2)
        extent = 100 if i % 6 == 0 else 89 if i % 2 == 0 else 83
        rib(
            m,
            "bone",
            [u * 49 + Z * 5, u * 63 + Z * 13, u * 76 + Z * 10, u * extent + Z * 2],
            2.33,
            3.71,
            v,
            n=10,
        )
        for side in (-1, 1):
            rib(
                m,
                "keel",
                [u * 57 + Z * 6, u * 65 + side * v * 4 + Z * 11, u * 85 + side * v * 2 + Z * 4, u * extent],
                1.43,
                1.62,
                v,
                n=10,
            )
        m.rod("bronze", u * 73 + Z * 9, u * (extent + 0.77) + Z * 2, 0.41)
        m.lens("ember", u * (extent + 0.78) + Z * 2, 0.51, sides=8, rings=4)
        if i % 3 != 1:
            m.arc("shell", ORIGIN, 74, 2.1, 2.96, start=a + 0.06, end=a + 0.462, seg=14, exp=0.48)
        for j in range(1, 7):
            b = a + pi / 6 * j / 7
            p = angle(b)
            q = angle(b + pi * 0.5)
            h = 3.5 + 7 * (0.5 + 0.5 * sin(i * 12.5 + j * 17.46)) ** 3
            m.box("keel", p * 71, (1.81, h, 4.8), x=q, y=-p, bevel=0.16)
            m.box("bronze", p * (71 + h * 0.5), (1.66, 0.32, 4.46), x=q, y=-p, bevel=0)
    halo_city(m)
    m.part = "rotor"
    band(m, 41.5, 2.62, 2.71, 15, 25, "pilot", True)
    for i in range(5):
        a = i * tau / 5
        u = angle(a)
        m.arc("jade", Z * 16, 37, 0.23, 0.38, start=a + 0.12, end=a + 1.11, seg=20)
        for j in range(9):
            d = angle(a + 0.19 + j * 0.107)
            t = angle(a + 0.19 + j * 0.107 + pi / 2)
            h = 10 * (1 - j / 10) ** 1.5 + 1.8
            m.box("shell" if j % 3 else "bronze", d * (40 - h * 0.5) + Z * 14.7, (1.51, h, 2.23), x=t, y=-d)
            m.lens("pilot", d * (40 - h) + Z * 16, 0.258, sides=6, rings=3)
    m.part = "inner"
    m.arc("bronze", Z * 22, 21, 0.66, 1.07, seg=52)
    for i in range(3):
        a = i * tau / 3
        m.arc("jade", Z * 22, 19.9, 0.34, 0.45, start=a, end=a + 1.8, seg=29)
        m.arc("keel", Z * 22, 21, 2.05, 1.7, start=a + 1.69, end=a + 2.08, seg=8)
    return m


def spindle():
    # Utopia: counter-curving dry docks encircle a tall tapered foundry.
    m = Model("spindle", recess=11)
    port(m, "ember")
    m.sweep(
        "basalt",
        [(0, -92, 0), (0, -63, 0), (0, -20, 0), (0, 0, 0), (0, 47, 0), (0, 75, 0), (0, 98, 0)],
        lambda t: 1 + 17 * sin(pi * t) ** 1.58,
        lambda t: 1 + 13 * sin(pi * t),
        axis=X,
        sides=24,
    )
    for j in range(23):
        t = j / 22
        y = -68 + 136 * t
        r = 9 + 11 * sin(t * pi) ** 1.7
        m.arc("bronze" if j % 4 == 0 else "shell", (0, y, 0), r, 1.4, 1.8, n=Y, seg=28, exp=0.51)
        if j % 2 == 1:
            m.arc("ember", (0, y + 1.88, 0), r, 0.24, n=Y, seg=28, sides=6)
    for s in (-1, 1):
        for k in (-1, 1):
            for i in range(3):
                t = i / 2
                rib(
                    m,
                    "bone" if i == 0 else "keel",
                    [
                        (s * 8, k * (-38 + t * 13), -6 + i * 6),
                        (s * (36 + 15 * t), -k * 37, -10 + i * 7),
                        (s * (84 - 13 * t), k * 11, -2 + i * 7),
                        (s * (25 + 8 * t), k * (79 - i * 6), -7 + i * 7),
                    ],
                    6.4,
                    4.11,
                    Z,
                    n=22,
                )
            slit(
                m,
                "ember",
                [(s * 8, -k * 12, 8), (s * 61, -k * 29, 5), (s * 68, k * 9, 19), (s * 41, k * 59, 6)],
                0.62,
                n=18,
            )
            for i in range(9):
                t = i / 9
                rib(
                    m,
                    "bronze" if i % 3 == 0 else "shell",
                    [
                        (s * 12, k * t * 53, -5),
                        (s * 27, k * t * 58, -9),
                        (s * 45, k * t * 51 - 2, -4),
                        (s * (56 - 5 * t), k * (t * 37 + 2), 0),
                    ],
                    1.56,
                    1.43,
                    Y,
                    n=8,
                )
        for i in range(5):
            rib(
                m,
                "keel",
                [
                    (s * 10, -47, 0),
                    (s * (21 - i), -19, 9 + i * 2),
                    (s * 16, 29, 14 + i),
                    (s * 3, 99 - i * 3, 1),
                ],
                1.51,
                1.42,
                X,
                n=18,
            )
    mars_works(m)
    m.part = "orbit"
    for j in range(5):
        a = j * tau / 5
        u = angle(a, X, -Z)
        t = angle(a + pi / 2, X, -Z)
        m.arc("bronze", -Y * 24, 36, 1.23, 1.43, n=Y, start=a + 0.08, end=a + 1.19, seg=13)
        m.lens("ember", u * 36 - Y * 24, 1.05, n=Y, depth=4.7, sides=10)
    return m


def oracle():
    # Jove's crown: broken, nested orbits around a hanging geode.
    m = Model("oracle")
    port(m, "lilac")
    for j in range(12):
        a = j * tau / 12
        d = angle(a)
        v = angle(a + pi / 2)
        rib(m, "shell", [d * 5 - Z * 38, d * 28 - Z * 16, d * 32 + Z * 4, d * 11 + Z * 22], 4.58, 3.69, v, n=13)
        slit(m, "lilac", [d * 5 - Z * 32, d * 32 - Z * 16, d * 36 + Z * 5, d * 12 + Z * 21], 0.54)
    for i, normal in enumerate([(0, 0.52, 1), (0.74, -0.25, 1), (-0.57, -0.22, 1)]):
        m.part = ["body", "rotor", "inner"][i]
        r = 56 + 17 * i
        u, v, n = basis(normal)
        for k in range(3):
            a = tau * k / 3
            m.arc("keel", ORIGIN, r, 4.29, 3.11, n=n, start=a, end=a + 1.94, seg=42, exp=0.5)
            m.arc("bronze", ORIGIN, r + 4.4, 0.56, 1.24, n=n, start=a + 0.12, end=a + 1.86, seg=36)
            m.arc("lilac", ORIGIN, r - 5, 0.32, 0.78, n=n, start=a, end=a + 1.98, seg=34)
            for j in range(14):
                b = a + j * 0.138
                m.arc(
                    "bone" if j % 3 == 0 else "shell",
                    n * 2.43,
                    r,
                    4.58,
                    1.43,
                    n=n,
                    start=b,
                    end=b + 0.118,
                    seg=4,
                    exp=0.47,
                )
                d = angle(b, u, v)
                if j % 2 == 0:
                    m.lens("ember", d * (r + 3) + n * 4.12, 0.51, n=n, sides=7, rings=3)
            for j in range(4):
                d = angle(a + j * 0.046, u, v)
                rib(
                    m,
                    "edge",
                    [d * (r - 6) + n * 1, d * (r - 1) + n * 9, d * (r + 6) + n * 6, d * (r + 10 - j * 1.4)],
                    1.31,
                    1.27,
                    n,
                    n=8,
                )
    return m


def chronos():
    # Equatorial city, sharp polar needles, broken top and bottom discs.
    m = Model("chronos", recess=10)
    port(m, "ember")
    for i in range(10):
        a = i * tau / 10
        u = angle(a, X, -Z)
        rib(
            m,
            "shell" if i % 3 else "bronze",
            [-Y * 94 + u, Y * -33 + u * 23, Y * 18 + u * 29, Y * 98 + u * 0.57],
            3.98,
            4.39,
            angle(a + pi * 0.5, X, -Z),
            n=18,
        )
        for k in (-1, 1):
            rib(
                m,
                "keel",
                [k * Y * 59 + u * 10, k * Y * 19 + u * 24, k * Y * 41 + u * 42, k * Y * 19 + u * 59],
                3.25,
                3,
                angle(a + pi * 0.5, X, -Z),
                n=14,
            )
    for j in range(9):
        m.arc("bronze" if j % 3 == 0 else "shell", Y * (j - 4) * 6, 20 - abs(j - 4), 1.74, 2.04, n=Y, seg=36)
    for side in (-1, 1):
        m.part = "orbit" if side == 1 else "mantle"
        y = side * 19
        for r, mat, w in [
            (39, "bronze", 1.4),
            (43, "ember", 0.39),
            (54, "basalt", 7),
            (61, "keel", 2),
            (65, "ember", 0.44),
            (71, "keel", 1.7),
            (74, "bronze", 0.39),
        ]:
            m.arc(mat, Y * y, r, w, w * 0.54, n=Y, seg=112, exp=0.5)
        for j in range(48):
            a = tau * j / 48
            u = angle(a, X, -Z)
            v = angle(a + pi * 0.5, X, -Z)
            h = 7 + 10 * (0.5 + 0.5 * sin(2.98 * j)) ** 2
            m.box("bone" if j % 6 == 0 else "shell", u * 54 + Y * y, (5.65, 4.67, h), x=v, y=Y, bevel=0.25)
            for i in range(3):
                m.box(
                    "pilot" if j % 4 else "ember",
                    u * (54 + h * 0.5) + Y * (y + (i - 1) * 0.87),
                    (4.75, 0.22, 0.22),
                    x=v,
                    y=Y,
                    bevel=0,
                )
            if j % 2 == 1:
                rib(
                    m,
                    "shell",
                    [
                        u * 61 + Y * y,
                        u * 73 + Y * (y + side * 7),
                        u * 79 + Y * (y + side * 9),
                        u * (85 + 9 * (j % 3 == 0)) + Y * (y + side * 4),
                    ],
                    2.03,
                    1.43,
                    v,
                    n=10,
                )
        city(m, side, y)
    return m


def reliquary():
    m = Model("reliquary", recess=24)
    port(m, "ember")
    belt_mine(m)
    return m


def lattice():
    # ISS, reimagined as a pierced solar sail array. Eight independently
    # framed louvers expose the through-going ribs and warm conversion nodes.
    m = Model("lattice")
    port(m)
    m.sweep(
        "keel",
        [(-84, 0, 0), (-68, 0, 0), (-14, 0, 0), (0, 0, 0), (14, 0, 0), (68, 0, 0), (84, 0, 0)],
        lambda t: 3.5 + 5 * sin(pi * t),
        axis=Y,
        sides=12,
        exp=0.61,
    )
    for i in range(16):
        x = 10 * (i - 7.5)
        m.arc("bronze" if i % 3 else "bone", (x, 0, 0), 10 - abs(x) * 0.064, 1, 2.53, n=X, seg=20)
    for s in (-1, 1):
        for sign in (-1, 1):
            up = sign * Y
            for j in range(3):
                x = s * (28 + j * 21)
                h = 61 - j * 9
                u = V((s * 0.23, sign * 0.98, -0.04)).normalized()
                v = u.cross(Z).normalized()
                c = X * x
                for k in range(9):
                    b = c + u * (9 + k * (h - 9) / 9)
                    w = 8 * (1 - 0.64 * (k / 9) ** 3)
                    m.box(
                        "veil" if k % 3 else "keel", b, (w * 2, (h - 9) / 9 - 0.54, 1.28), x=v, y=u, bevel=0.21
                    )
                    for side in (-1, 1):
                        m.rod("bronze", b + v * side * w, b + v * side * w + u * (h - 9) / 9, 0.35, 5)
                    m.box("pilot" if k % 3 else "jade", b + Z * 0.75, (w * 1.67, 0.21, 0.25), x=v, y=u, bevel=0)
                rib(m, "edge", [c, u * 21 + c + Z * 5, u * 37 + c + Z * 3, u * (h + 3) + c], 1.21, 2, v)
                m.lens("ember", u * (h + 2) + c, 0.72, sides=7, rings=3)
            rib(
                m,
                "shell",
                [X * s * 8, up * 35 + X * s * 14, up * 72 + X * s * 18, up * 82 + X * s * 6],
                4,
                3,
                X,
            )
            rib(
                m,
                "bronze",
                [X * s * 66, X * s * 86 + up * 3, X * s * 91 + up * 15, X * s * 102 + up * 30],
                1.13,
                1.7,
                Y,
            )
    m.part = "inner"
    for i in range(3):
        m.arc("shell" if i != 1 else "jade", Z * (15 + i * 2), 17, 1.38, 0.47, seg=40, sides=6)
    return m


def crescent():
    # Lunar Gateway: the broken sickle and the tethered inner pearl.
    m = Model("crescent")
    port(m, "lilac")
    lo = pi * 0.31
    hi = tau - lo
    for j in range(5):
        m.arc(
            "keel" if j % 2 else "bronze",
            Z * (j - 3) * 3.83,
            64 + j * 3.47,
            lambda t: 0.23 + 5.4 * sin(t * pi) ** 1.2,
            2.85,
            start=lo,
            end=hi,
            seg=82,
            sides=10,
            exp=0.46,
        )
    for i in range(37):
        t = (i + 0.5) / 37
        a = mix(lo, hi, t)
        d = angle(a)
        v = angle(a + pi / 2)
        h = sin(t * pi)
        rib(
            m,
            "bone" if i % 3 == 0 else "shell",
            [
                d * (74 - 31 * h) - Z * 4,
                d * (70 - 14 * h) + Z * 20 * h,
                d * (77 + 16 * h) + Z * 12 * h,
                d * (77 + 22 * h) - Z * 11,
            ],
            3.89,
            3.1,
            v,
            n=12,
        )
        m.lens("lilac", d * (75 - 23 * h) + Z * 10.4 * h, 0.67, n=Z, depth=0.95, sides=6, rings=4)
        if i % 3 == 0:
            m.cable("bronze", d * 62, d * 63 + Z * 17, d * 94 + Z * 10, d * 100 - Z * 14, 0.57)
    for s in (-1, 1):
        p = [(-64, 0, 0), (-23, 29 * s, 0), (-14, 9 * s, -4), (0, 0, 0)]
        rib(m, "shell", p, 4.9, 4.6, Z)
        m.cable("lilac", *[V(p0) + Z * 4.36 for p0 in p], 0.32)
        rib(m, "bronze", [(-68, 0, 1), (-59, 64 * s, 0), (-4, 94 * s, 0), (61, s * 73, 1)], 3.3, 2.24, Z, n=22)
        m.lens("pearl", (45, 61 * s, 1), 4.33, n=Y, depth=5)
    m.lens("glass", (49, 0, -4), 18, sides=32, rings=15, depth=18)
    for j in range(3):
        m.arc(
            "lilac" if j != 1 else "bronze", (49, 0, -4), 19 + j * 2.11, 0.52, 1.27, n=(1, 0.5 + j, 0.5), seg=52
        )
    m.part = "rotor"
    band(m, 26, 2.35, 2.46, 11, 19, "lilac")
    return m


STATIONS = {
    "eclipse": eclipse,
    "oracle": oracle,
    "chronos": chronos,
    "spindle": spindle,
    "reliquary": reliquary,
    "lattice": lattice,
    "crescent": crescent,
}
