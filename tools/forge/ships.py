"""Vesper and the Sol fleet. Dimensions in metres, nose along -Z."""

from vesper import vesper
from mesh import *
from hardware import pipe, damper, coil, hoist, cable_loom


def engine(m, x, y, z, r, light="jade", detail=True):
    c = V((x, y, z))

    def at(d):
        return c + Z * (d * r)

    m.spindle(
        "black",
        [
            (z + r * l, r * w, r * w, y, x)
            for l, w in [(-2.8, 0.58), (-1.3, 1.16), (-0.84, 1.21), (-0.29, 1.02), (-0.25, 0.96)]
        ],
        sides=32,
    )
    for mat, w, h, d in [
        ("keel", 1.19, 0.14, -0.87),
        ("bronze", 1.08, 0.065, -0.66),
        ("edge", 1.01, 0.042, -0.42),
        ("black", 0.87, 0.13, -0.25),
        ("shell", 0.96, 0.07, -0.12),
        (light, 0.815, 0.037, -0.11),
    ]:
        m.arc(mat, at(d), r * w, h * r, n=Z, seg=36 if detail else 20, sides=7)
    if detail:
        for j in range(24):
            a = j * tau / 24
            u = angle(a)
            v = angle(a + pi / 2)
            m.sweep(
                "bone" if j % 3 else "keel",
                [
                    at(-1.55) + u * 1.26 * r,
                    at(-1.1) + u * 1.27 * r,
                    at(-0.28) + u * 1.09 * r,
                    at(0) + u * 1.02 * r,
                ],
                r * 0.121,
                lambda t: r * (0.09 - 0.046 * t),
                axis=v,
                exp=0.48,
                sides=8,
            )
            m.rod("bronze", at(-0.64) + u * 1.23 * r, at(-0.15) + u * 1.13 * r, 0.022 * r, 6)
            if j % 3:
                m.rod("pilot", at(-0.22) + u * 0.3 * r, at(-0.15) + u * 0.73 * r, 0.022 * r, 5)
    m.lens(light, at(-0.24), 0.61 * r, n=Z, depth=0.15 * r, sides=28, rings=5)
    m.lens("glint" if light == "jade" else light, at(-0.14), 0.32 * r, n=Z, depth=0.07 * r, sides=20, rings=4)
    m.arc("keel", at(-0.09), 0.49 * r, 0.042 * r, n=Z, seg=36)


def rib(m, mat, points, w, h, axis=X, exp=0.61, n=14):
    """Tapered scute, with narrow ends and cambered middle."""
    p = bez(*points, n=n)
    taper = lambda t: max(0.022, (sin(t * pi) ** 0.57) * (1.27 - 0.61 * t))
    m.sweep(mat, p, lambda t: w * taper(t), lambda t: h * taper(t) ** 0.8, axis=axis, exp=exp, sides=12)


def slit(m, mat, points, w, h=None, axis=None, n=10):
    m.sweep(mat, bez(*points, n=n), lambda t: w * (0.05 + 0.95 * sin(pi * t) ** 0.53), h, axis=axis, sides=7)


def raider(heavy=False):
    # Inward-facing hooks frame the hot central eye. Heavy drones have a
    # vertical pair of armoured mandibles and two additional drive cores.
    m = Model("warden" if heavy else "raider")
    m.spindle(
        "wine",
        [(-18, 1, 0.8, 0), (-12, 7.8, 5, 0), (-5, 9, 6, 0), (6, 9.4, 5.9, 0), (14, 5, 4, 0), (17, 1.2, 2, 0)],
        sides=18,
    )
    m.lens("black", (0, 0, -13), 6, n=Z, depth=5.6)
    for i in range(5):
        m.arc(
            ["bronze", "keel", "venom", "wine", "black"][i],
            (0, 0, -17.8 + i * 0.79),
            3.4 + i * 0.67,
            0.44,
            seg=28,
        )
    m.lens("venom", (0, 0, -18.12), 3.04, depth=1.8)
    m.lens("flare", (0, 0, -19.48), 1.55, depth=0.59)
    for j in range(6):
        a = tau * j / 6
        m.arc("venom", (0, 0, -13.2), 8, 0.11, 0.44, start=a + 0.1, end=a + 0.6, seg=9)
    for s in (-1, 1):
        for f in (-1, 1):
            h = f * (1.18 if heavy else 0.67)
            rib(
                m,
                "keel",
                [(5 * s, 2 * h, 11), (15 * s, h * 8, 8), (23 * s, h * 12, -12), (11 * s, h * 7, -27)],
                3.3,
                2.1,
            )
            rib(
                m,
                "wine",
                [(6 * s, 0, 13), (28 * s, 7 * h, 4), (21 * s, 8 * h, -21), (11 * s, h * 7, -27)],
                2.89,
                1.51,
            )
            for k in range(7):
                z = 4 - k * 2.8
                rib(
                    m,
                    "bone" if k % 4 == 0 else "shell",
                    [
                        (6 * s, h, z + 6),
                        (16 * s, h * 8, z + 4),
                        (21 * s, h * 10, z + 2),
                        (19 * s, h * 8, z - 3),
                    ],
                    1.21,
                    0.81,
                    axis=Z,
                    n=8,
                )
            slit(
                m,
                "venom",
                [(6 * s, 2 * h, 11), (15 * s, h * 10, 8), (21 * s, h * 12, -12), (10 * s, h * 7, -26)],
                0.39,
            )
            if heavy:
                rib(
                    m,
                    "shell",
                    [(4 * s, 0, 16), (12 * s, h * 19, 13), (4 * s, 19 * h, -9), (3 * s, 11 * h, -25)],
                    2.53,
                    2.46,
                )
                m.arc("ember", (s * 5, 0, -1), 16, 0.19, n=X, seg=48)
        for j in range(3):
            rib(
                m,
                "bronze" if j == 1 else "wine",
                [
                    (s * 5, 1, -1),
                    (s * 21, j * 4 - 3, 7),
                    (s * 30, j * 1.2 - 2, -9),
                    (s * (28 - j * 2), 0.2, -15 - j * 5),
                ],
                2.3,
                1.19,
                n=10,
            )
        engine(m, s * 5, 0, 19, 3.4, "venom", False)
        if heavy:
            engine(m, s * 12, 0, 10, 2.41, "flare", False)
    return m


def sentinel():
    m = Model("sentinel")
    m.spindle(
        "keel",
        [
            (-70, 0.45, 0.62, -2),
            (-45, 6.2, 4.5, -2),
            (-18, 10, 10, 0),
            (16, 14, 9, 0),
            (48, 9, 6, -0.2),
            (61, 2, 2, 0),
        ],
        exp=0.41,
    )
    for s in (-1, 1):
        rib(m, "bone", [(0, -4, -69), (s * 15, 3, -25), (s * 21, 3, 23), (s * 15, -6, 50)], 5, 5)
        slit(m, "jade", [(s * 2, 1, -57), (s * 14, 10, -25), (s * 16, 10, 38), (s * 13, -6, 46)], 0.49)
        rib(m, "basalt", [(s * 8, 1, -43), (s * 32, -4, -6), (s * 35, -6, 32), (s * 29, -2, 69)], 7, 7.3)
        for j in range(11):
            t = j / 10
            rib(
                m,
                "shell" if j % 3 else "bronze",
                [
                    (s * 6, 4, -26 + 6.5 * j),
                    (s * 11, 19, -20 + 6.6 * j),
                    (s * 25, 6, -16 + 6.44 * j),
                    (s * (24 + t * 10), 0, -9 + 6.4 * j),
                ],
                3.7,
                2.6,
                axis=Z,
                n=8,
            )
            for k in range(4):
                m.lens(
                    "pilot",
                    V((s * (17 + k * 1.3), 8.3 - k * 0.3, -18 + 6.37 * j + k * 0.4)),
                    0.37,
                    n=Y,
                    depth=0.84,
                    sides=6,
                    rings=3,
                )
        rib(m, "edge", [(s * 21, -1, -7), (s * 39, 6, 13), (s * 40, 9, 43), (s * 49, 17, 61)], 5.3, 2.76)
        for h in (-1, 1):
            rib(
                m,
                "keel",
                [(s * 5, 0, -3), (s * 8, 15 * h, 22), (s * 16, 21 * h, 47), (s * 17, h * 21, 58)],
                1,
                4.3,
            )
        engine(m, s * 13, -1.1, 54, 5.59, detail=False)
        engine(m, s * 28, -2, 67, 4.9, detail=False)
        # Black armoured flanks, open gunracks and outrigger induction banks.
        for j in range(3):
            z = -18 + j * 23.62
            hoist(m, (s * 11, 6, z - 4), (s * (25 + 4 * j), -1, z + 7), 2.8, 3.67, divisions=5, mat="iron")
            coil(m, V((s * (24 + 4 * j), 5 + j, z + 6)), V((s * 0.7, 0.77, -0.17)), 5.32, segments=9)
            for h in (0, 1):
                x = s * (23 + j * 4 + h * 0.96)
                pipe(
                    m,
                    "oxide" if h == 0 else "keel",
                    [(s * 13, 5, z - 10), (s * 16, 13, z - 5 + h * 2), (x, 10, z - 2), (x, 4, z + 6)],
                    0.51,
                    bands=(0.13, 0.33, 0.68, 0.79),
                )
        for j in range(4):
            y = 2.17 * (j - 1)
            m.rod("keel", (s * 13, y, -46 - j * 2), (s * 13, y, -16), 0.87, 10)
            for k in range(4):
                z = -39 - j * 2 + 2 * k
                m.rod("oxide" if k == 1 else "iron", (s * 13, y, z), (s * 13, y, z + 0.91), 1.06, 10)
            m.rod("signal", (s * 13, y, -46.14 - j * 2), (s * 13, y, -46 - j * 2), 0.43, 9)
        cable_loom(
            m,
            [
                (s * 12, 1, -41),
                (s * 14, 8, -29),
                (s * 15, 12, -14),
                (s * 15, 13, 7),
                (s * 18, 11, 31),
                (s * 21, 3, 48),
                (s * 26, -2, 56),
            ],
            X * 1.36,
            0.68,
            6,
            seed=57 * s,
        )
        for i in range(11):
            m.box("iron", (s * 5, 11.7, -3 + i * 4.45), (5, 2.37, 3.16), bevel=0.31)
            m.box("pilot" if i % 3 else "ember", (s * 5, 12.96, -3 + i * 4.45), (2.7, 0.22, 0.54), bevel=0)
    for j in range(14):
        m.arc("bronze" if j % 4 == 0 else "keel", (0, 0, -20 + j * 4.87), 11.1, 0.94, 1.7, seg=28)
    m.lens("glass", (0, 9.4, -13), 7, n=Y, depth=5)
    m.arc("ember", (0, 10, -13), 7.02, 0.27, n=Y, seg=32)
    return m


def kite():
    # A pearl reconnaissance foil. Isolated conducting ribs fold back on
    # ball joints. The camera dome has two independent swept-back brow rails.
    m = Model("kite")
    m.spindle(
        "bronze",
        [(-26, 0.21, 0.4, 0), (-15, 4, 2, 1.2), (-3, 7, 5.2, 0), (6, 4.2, 5, 0), (23, 0.4, 0.55, -0.7)],
        exp=0.55,
    )
    for s in (-1, 1):

        def side(*p):
            return [(s * x, y, z) for x, y, z in p]

        for j in range(5):
            profile = side(
                (1, 0, -19 + 5 * j),
                (12, 4, -4 + 4.6 * j),
                (21 - j * 2.8, -2, 7 + 2 * j),
                (32 - j * 4, -5 + j * 2, 11 + j * 2.9),
            )
            rib(m, "keel" if j % 2 else "bone", profile, 2.91, 1.25, axis=Z)

            def platerow(height, sideways):
                return [
                    vec(p) + Y * height * f + Z * sideways * f
                    for f, p in zip((0.03, 1.48, 1.14, 0.02), profile)
                ]

            slit(m, "edge", platerow(0.74, -2.38), 0.28, n=16)
            slit(m, "jade" if j < 3 else "pilot", platerow(1.31, -0.68), 0.117, n=16)
            path = bez(*profile, n=25)
            for i in range(5, 21, 3):
                p = path[i]
                u = (path[i + 1] - path[i - 1]).normalized()
                f = sin(i * pi / 25) ** 0.7
                m.box("bronze", p + Y * 1.2 * f, (0.19, 0.285, 4.55 * f), x=u, y=Y, bevel=0.16)
                m.box("veil", p + Y * 1.24 * f + Z * 0.86 * f, (0.55, 0.17, 0.47), x=u, y=Y, bevel=0.12)
            root = path[5]
            m.lens("iron", root, 1.31, depth=2, sides=12, rings=6)
            m.arc("edge", root, 1.26, 0.145, seg=14)
            damper(m, root + Y * 0.74, (s * 2.9, 1.25, -9 + 3.97 * j), 0.19)
            m.lens("pilot", path[-1], 0.16, sides=8, rings=4)
        rib(m, "shell", side((0.9, 0.78, -22), (7.91, 3.27, -11.2), (6, 6.22, 1), (1.67, 0.21, 18)), 1.77, 1.42)
        slit(m, "pearl", side((1.2, 0.76, -21), (8.2, 4.64, -10), (7, 6.9, 1), (2.4, 0.45, 18)), 0.094)
        rib(m, "keel", side((4, -1, -9), (9, -4, -1), (7, -3, 11), (3, -2, 15)), 1.95, 1.68)
        for j in range(9):
            z = 2 + j * 1.41
            rib(
                m,
                "edge" if j % 3 else "bronze",
                side((0.4, 3, 0.9 + z), (3.1, 7 - 0.38 * j, z), (6.7, 2, z + 3), (7, -0.9, z + 4)),
                0.59,
                0.46,
                axis=Z,
                n=9,
            )
        engine(m, s * 5, 0.04, 13, 2.17, "pilot", detail=False)
        pipe(m, "bronze", side((1.48, 2.32, -15), (1.93, 3.58, -12), (2.81, 4.21, -9), (4.01, 3.46, -6)), 0.157)
    m.lens("glass", (0, 3.95, -4.1), 4.15, n=Y, depth=3.44, sides=32)
    for j in range(3):
        m.arc("bronze" if j % 2 else "keel", (0, 4.1, -4.1), 4.3 - j * 0.14, 0.19, n=Y, offset=j * 0.39, seg=32)
    m.arc("pilot", (0, 5.05, -4.1), 3.99, 0.073, n=Y, seg=40)
    for j in (-1, 0, 1):
        slit(
            m,
            "bronze",
            [(j * 1.48, 4.22, -8.2), (j * 1.77, 8.41, -7.54), (j * 1.59, 8.43, -0.72), (j * 0.94, 4.5, 0.11)],
            0.145,
            n=16,
        )
    for j in range(5):
        m.box("keel", (0, 2 + j * 0.326, -19 + j * 1.47), (1.7 + 0.57 * j, 0.28, 0.85), bevel=0.22)
    m.lens("pilot", (0, 0.01, -25.7), 0.32, depth=0.46)
    return m


def caravan():
    m = Model("caravan")
    m.spindle(
        "basalt",
        [(-104, 1, 2, 0), (-86, 12, 13, 3), (-63, 16, 11, 6), (42, 12, 7, 6), (75, 18, 8, 1), (89, 7, 6, 1)],
    )
    for j in range(8):
        z = -69 + j * 19
        m.arc("bronze", (0, 3, z), 16, 1.07, 1.59, seg=28)
        for s in (-1, 1):
            c = V((s * 16, -7, z))
            m.lens("copper" if j % 3 == 0 else "shell", c, 9.8, n=Y, depth=16.6, sides=12, rings=8)
            for k in (-1, 0, 1):
                m.arc("keel", c + Y * 6 * k, 10.03 - abs(k) * 0.71, 1.14, n=Y, seg=18, sides=6)
            m.arc("ember", c + Y * 1.5, 9.98, 0.29, n=Y, seg=18, sides=5)
            rib(
                m,
                "bone",
                [(s * 3, 9, z - 3), (s * 28, 21, z + 3), (s * 31, 3, z + 5), (s * 25, -16, z + 6)],
                4.16,
                2.08,
                Z,
                n=8,
            )
    for s in (-1, 1):
        rib(m, "shell", [(s * 4, 0, -102), (s * 30, 9, -81), (s * 25, 5, -74), (s * 21, -2, -42)], 5, 7)
        rib(m, "bone", [(s * 9, 6, 31), (s * 24, 21, 72), (s * 25, 12, 91), (s * 12, 4, 93)], 5.64, 6)
        engine(m, s * 14, 4, 98, 8, "ember", False)
        slit(m, "ember", [(s * 2, 0, -101), (s * 17, 22, -79), (s * 31, 16, -73), (s * 21, -2, -42)], 1.22)
        # Siphon trunks run the entire length, tied down onto every second tank.
        for k in range(4):
            t = k / 3
            pipe(
                m,
                ["iron", "black", "oxide", "keel"][k],
                [
                    (s * (3 + 4 * t), 3, -99),
                    (s * (14 + 6 * t), 12, -82),
                    (s * (13 + 8 * t), 16, -67),
                    (s * (13 + 8 * t), 16.5, 12),
                    (s * (13 + 8 * t), 16.8, 56),
                    (s * (16 + 5 * t), 15, 77),
                    (s * 15, 8, 91),
                ],
                1.17,
                bands=(0.19, 0.32, 0.37, 0.5, 0.61, 0.66, 0.8),
                trim="shell",
            )
        hoist(m, (s * 24, -14, -76), (s * 24, -14, 69), 4.12, 5.7, x=Y, divisions=18)
        for j in (0, 2, 4, 6):
            z = -69 + 19 * j
            coil(m, V((s * 25, -7, z)), V((s * 0.97, 0.22, 0)), 6.3, segments=8, light="ember")
            pipe(
                m,
                "iron",
                [
                    (s * 19, 16, z),
                    (s * 29, 11, z + 4),
                    (s * 30, -5, z + 8),
                    (s * 29, -17, z + 6),
                    (s * 21, -18, z + 2),
                ],
                0.83,
                bands=(0.2, 0.62, 0.76),
            )
    # Raised bridge, tractor masts, a segmented central conveyor.
    for j in range(19):
        z = -78 + j * 8.1
        m.box("keel" if j % 3 else "iron", (0, 16, z), (16, 3.7, 7.47), bevel=0.29)
        for k in (-1, 1):
            m.box("black", (3.7 * k, 18, z), (4.9, 0.61, 5.76))
            for t in range(4):
                m.box("iron", (3.7 * k, 18.42, z - 2 + t * 1.29), (4.61, 0.45, 0.38), bevel=0)
    m.box("oil", (0, 19, -68), (18, 11, 17), bevel=0.39)
    m.box("iron", (0, 26, -68), (23, 4, 19), bevel=0.33)
    for i in range(12):
        m.box("ember" if i % 4 == 0 else "pilot", (i * 1.56 - 8.58, 24.89, -77.4), (1.21, 1.12, 0.52), bevel=0)
    for a in (-1, 1):
        damper(m, (a * 5, 26, -66), (a * 8, 37, -65), 0.75)
        m.rod("shell", (a * 8, 37, -65), (a * 8, 43, -65), 0.21)
        m.lens("signal", (a * 8, 43, -65), 0.44, sides=6, rings=3)
    return m


def leviathan():
    m = Model("leviathan")
    m.spindle("basalt", [(-113, 1, 1, 1), (-92, 17, 17, 0), (-50, 21, 19, 0), (74, 18, 17, 0), (110, 1, 2, 0)])
    for j in range(13):
        t = j / 12
        z = -77 + 155 * t
        r = 19 + 9 * sin(pi * t)
        a = tau * t * 0.61
        for k in range(3):
            b = k * tau / 3 + a
            m.arc("shell" if k != 1 else "bronze", (0, 0, z), r, 5, 5.2, start=b, end=b + 1.9, seg=18, exp=0.46)
            m.arc("lilac", (0, 0, z - 5.36), r, 0.77, 0.43, start=b + 0.16, end=b + 1.91, seg=14, sides=5)
            u = angle(b)
            w = angle(b + 0.54)
            rib(
                m,
                "keel",
                [
                    u * r + Z * (z - 2),
                    u * (r + 18) + Z * (z + 4),
                    w * (r + 14) + Z * (z + 12),
                    w * r + Z * (z + 17),
                ],
                2.52,
                3.18,
                n=8,
            )
    for j in range(5):
        u = angle(j * tau / 5)
        engine(m, u.x * 14, u.y * 14, 107, 7.9, "lilac", False)
        rib(m, "bone", [u * 19 + Z * 56, u * 28 + Z * 69, u * 32 + Z * 79, u * 26 + Z * 105], 6, 4)
    m.lens("glass", (0, 0, -95), 16, depth=16)
    m.arc("lilac", (0, 0, -102), 15, 0.94, seg=32)
    return m


def tender():
    # Pressurised shuttle. External rescue rails, a segmented window in a
    # pressure gasket, induction pods on trunnions and two heavy towing arms.
    m = Model("tender")
    m.spindle(
        "oil",
        [
            (-10.6, 3.4, 3, 0.1),
            (-8, 4.6, 4.25, 0.18),
            (-4, 5.4, 5, 0.19),
            (2, 5.4, 5, 0),
            (7, 4.8, 4.6, -0.23),
            (10, 3.1, 3.8, 0),
        ],
        sides=28,
        exp=0.72,
    )
    m.lens("glass", (0, 0.41, -8.6), 4.1, depth=4.71, sides=32, rings=14)
    for j, (r, z, mat) in enumerate(
        [(4.32, -9.52, "iron"), (4.21, -9.97, "safety"), (3.93, -10.43, "black"), (3.67, -10.86, "bronze")]
    ):
        m.arc(mat, (0, 0.35, z), r, 0.27 if j != 1 else 0.16, seg=32)
    for j in range(8):
        u = angle(j * tau / 8)
        v = angle((j + 0.41) * tau / 8)
        rib(
            m,
            "iron" if j % 2 else "keel",
            [u * 3 - Z * 11.76, u * 7.65 - Z * 4, u * 7 + Z * 7, u * 3 + Z * 12],
            1.02,
            1.09,
        )
        pipe(
            m,
            "oxide" if j % 2 else "bronze",
            [v * 3.88 - Z * 9.37, v * 5.39 - Z * 6, v * 5.93, v * 5.17 + Z * 7, v * 3 + Z * 10],
            0.18,
            bands=(0.33, 0.68),
        )
        m.rod("shell", u * 3.6 + Y * 0.35 - Z * 10.8, u * 4.43 + Y * 0.35 - Z * 10.43, 0.2)
        m.lens("pilot" if j % 2 else "black", u * 4.13 + Y * 0.35 - Z * 10.57, 0.136, sides=8, rings=5)
    for j in range(6):
        m.box(
            "safety" if j == 4 else "shell", (0, 5.51 - 0.04 * j, -4.8 + j * 1.62), (3, 0.5, 1.27), bevel=0.26
        )
        m.box("black", (0, 5.8 - 0.04 * j, -4.8 + j * 1.62), (2.37, 0.16, 0.74), bevel=0.05)
        m.box("iron", (0, 5.91 - 0.04 * j, -4.8 + j * 1.62), (2.29, 0.13, 0.23))
    for s in (-1, 1):

        def side(*p):
            return [(s * x, y, z) for x, y, z in p]

        slit(
            m,
            "bronze",
            side((1.73, 3.83, -10.45), (0.64, 2.61, -14.69), (0.64, -1.45, -14.8), (1.87, -3.23, -10.3)),
            0.175,
            n=17,
        )
        slit(
            m,
            "iron",
            side((3.99, 0.54, -10.22), (3.77, 0.42, -13.57), (1.26, 0.33, -13.37), (0, 0.31, -13.46)),
            0.21,
        )
        for j in range(2):
            m.rod("iron", (s * 2.79, -2.25 + j * 4.64, -7.9), (s * 7.43, -1.57 + j * 3.14, 0.28), 0.59)
            damper(m, (s * 4.28, (-1) ** j * 3.58, 6.37), (s * 7.31, (-1) ** j * 1.97, 2.56), 0.256)
        cable_loom(
            m,
            side((3, 3.91, -8.92), (4.16, 4.8, -6), (5.4, 4.7, -3.5), (7.22, 2.81, -2), (7.44, 1.9, 0.05)),
            Z * 0.39,
            0.143,
            3,
            seed=81 * s,
        )
        m.rod("oil", (s * 4.05, 0, 0.62), (s * 7.85, 0, 0.62), 2.35, 16)
        coil(m, (s * 7.89, 0, 0.61), X * s, 3.47, segments=12)
        pipe(
            m,
            "safety",
            side(
                (4, -3.12, -8.1),
                (6.16, -2.66, -9.22),
                (6.76, -0.34, -8.12),
                (7.1, 0.27, -5.37),
                (7.87, 0.42, -2.67),
            ),
            0.194,
            bands=(0.27, 0.64),
        )
        for k in (-1, 1):
            pipe(
                m,
                "oil",
                side((1.78, k * 4.46, -6.2), (2.44, k * 6.09, -4), (2.38, k * 6.22, 1), (1.87, k * 4.5, 7)),
                0.299,
                bands=(0.12, 0.87),
            )
        # Hinged forward clamp and runners under the hull.
        damper(m, (s * 4.61, -2.29, 0.91), (s * 4.99, -5.7, -4.64), 0.38)
        damper(m, (s * 4.47, -3.15, 3.43), (s * 4.8, -5.91, 6.48), 0.29)
        pipe(
            m,
            "iron",
            side(
                (3.96, -3.73, -10.5),
                (5.02, -5.91, -9.98),
                (4.96, -6.01, -4.53),
                (4.81, -6.03, 6.87),
                (3.94, -3.81, 8.69),
            ),
            0.393,
            bands=(0.41, 0.67),
        )
        m.box("oxide", (s * 4.91, -6.14, 0.45), (1.15, 0.47, 13.26), bevel=0.27)
        m.box("safety", (s * 4.65, -4.36, -10.71), (1.82, 1.27, 2.12), bevel=0.33)
        m.lens("ember", (s * 4.65, -4.36, -11.79), 0.43, depth=0.14)
        m.arc("keel", (s * 4.65, -4.36, -11.8), 0.43, 0.104, seg=14)
        for j in range(3):
            m.box("black", (s * 4.65, -4.36, -10.95 + j * 0.4), (1.84, 1.29, 0.161), bevel=0.18)
        m.lens("shell", (s * 5.54, 0, 6.7), 1.65, depth=3.1)
        engine(m, s * 5.54, 0.0, 10.65, 1.39, "ember", False)
    engine(m, 0, 0, 12.64, 3.7, detail=True)
    return m


SHIPS = {
    "vesper": vesper,
    "sentinel": sentinel,
    "raider": raider,
    "warden": lambda: raider(True),
    "kite": kite,
    "caravan": caravan,
    "leviathan": leviathan,
    "tender": tender,
}
