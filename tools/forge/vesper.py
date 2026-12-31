"""Vesper. A low pressure hull carried between two swept induction vanes."""

from mesh import *
from pressure import transform, windows, plate, bezel
from bridge import cockpit
from hardware import pipe, damper, cable_loom


def vane(m, mat, points, w, h, axis=X, flare=0.24, steps=11):
    # A pressed carapace panel with a blunt root and a fine trailing lip.
    def taper(t):
        return 0.044 + (0.42 + 0.62 * sin(pi * t) ** 0.52) * (1 - (1 - flare) * t**3)

    m.sweep(
        mat,
        bez(*points, n=steps),
        lambda t: w * taper(t),
        lambda t: h * (taper(t) ** 0.72),
        axis=axis,
        sides=10,
        exp=0.52,
    )


def elbow(m, a, b, diameter):
    a, b = vec(a), vec(b)
    m.rod("oil", a, b, diameter, 10)
    for i in range(7):
        t = (i + 0.35) / 7.4
        m.rod("copper" if i == 1 else "iron", mix(a, b, t), mix(a, b, t + 0.048), diameter * 1.18, 10)


def glasshouse(m):
    windows(m, "cockpit", True)
    windows(m, "sleeping", True)
    windows(m, "galley", True)
    # The pressure room itself closes the lantern. Bake its static furnishings
    # into the hull batches so the view through the bow glass has real depth,
    # without requiring the walkable deck or an extra render pass in flight.
    room = cockpit()
    origin = transform("cockpit", (0, 0, 0))
    for (_, mat), (verts, faces, _) in room.batches.items():
        m.add(mat, [v + origin for v in verts], faces)
    # The outer thermal seals cover the floor seam and ceiling cable tray.
    for y in (-1.219, 2.131):
        m.spindle(
            "oil",
            [(-12.81, 1.98, 0.138, y), (-10.62, 4.02, 0.251, y), (-7.66, 4.13, 0.177, y)],
            exp=0.23,
            sides=20,
        )
    for sign in (-1, 1):

        def q(x, y, z):
            return V((sign * x, y, z))

        for h, w in [(1.92, 0.33), (-0.57, 0.41)]:
            p = [
                q(0.1, h, -12.94),
                q(1.93, h, -12.87),
                q(4.07, h, -10.58),
                q(4.19, h, -7.86),
                q(4.96, h, -7.16),
            ]
            m.sweep("shell", p, w, 0.29, sides=8, axis=Y, exp=0.42)
            m.sweep(
                "iron",
                [a + X * sign * 0.08 - Z * 0.14 + Y * 0.13 for a in p],
                0.082,
                0.27,
                sides=8,
                axis=Y,
                exp=0.45,
            )
        for x, z in [(1.86, -12.65), (3.9, -10.5), (3.9, -7.8)]:
            pipe(
                m,
                "shell",
                [
                    q(x + 0.21, -0.86, z - 0.21),
                    q(x + 0.19, -0.13, z - 0.2),
                    q(x + 0.175, 1.59, z - 0.15),
                    q(x - 0.1, 2, z + 0.25),
                ],
                0.109,
                bands=(0.24, 0.73),
                trim="oxide",
            )
        for j in range(4):
            x = 0.43 + j * 0.82
            vane(
                m,
                "shell" if j % 2 else "iron",
                [
                    q(x * 0.51, 2.04, -13.02 + j * 0.32),
                    q(x * 0.88, 2.54, -12.04 + j * 0.37),
                    q(x * 1.07, 2.81, -9.74 + j * 0.29),
                    q(x * 1.36, 2.17, -7.59 + j * 0.11),
                ],
                0.48,
                0.24,
            )
            if j % 2 == 0:
                pipe(
                    m,
                    "bronze",
                    [
                        q(x * 0.51, 2.17, -12.99 + j * 0.32),
                        q(x * 0.88, 2.68, -11.68 + j * 0.37),
                        q(x * 1.17, 2.6, -9.12 + j * 0.29),
                        q(x * 1.56, 2.39, -7.62 + j * 0.11),
                    ],
                    0.038,
                )
        # The main guns are mounted below the bridge so the lateral glazing stays clear.
        m.spindle(
            "keel",
            [
                (-15.87, 0.11, 0.1, -1.28, 2.83 * sign),
                (-14.45, 0.44, 0.58, -1.16, 3.24 * sign),
                (-10.78, 1.06, 0.96, -1.35, 3.58 * sign),
                (-6.81, 1.27, 1.11, -1.44, 4.33 * sign),
                (-3.27, 0.63, 0.61, -1.3, 4.9 * sign),
            ],
            sides=12,
            exp=0.54,
        )
        for i in range(4):
            vane(
                m,
                "shell" if i % 2 == 0 else "iron",
                [
                    q(3.33, -1.6, -14.21 + i * 1.09),
                    q(4.17, -1.28, -13 + i * 1.38),
                    q(4.63, -0.51, -11.76 + i * 1.56),
                    q(4.72 + i * 0.18, -0.88, -10.45 + i * 1.83),
                ],
                0.38,
                0.31,
                axis=Y,
            )
        gun = q(2.83, -1.27, -16)
        for ma, z1, z2, r in [
            ("iron", 0.015, 2.53, 0.232),
            ("bronze", 0.02, 0.17, 0.263),
            ("black", 0.012, 0.04, 0.197),
            ("pilot", 0.004, 0.015, 0.131),
            ("black", 0, 0.015, 0.08),
        ]:
            m.rod(ma, gun + Z * z1, gun + Z * z2, r, 14)
        for k in range(9):
            m.rod("oil", gun + Z * (0.2 + 0.115 * k), gun + Z * (0.26 + 0.115 * k), 0.286, 10)
        pipe(
            m,
            "copper",
            [q(2.83, -1.49, -15.13), q(3.28, -1.54, -14.66), q(3.73, -1.83, -13.49), q(4.46, -1.52, -10.12)],
            0.092,
            bands=(0.32, 0.53, 0.79),
        )
        m.rod("pearl", q(3.56, -1.22, -14.37), q(3.63, -1.32, -14.02), 0.074, 9)
    m.spindle(
        "iron",
        [
            (-14.12, 0.61, 0.225, -1.05),
            (-13.37, 1.54, 0.55, -1.16),
            (-11.1, 3.49, 0.81, -1.53),
            (-7.22, 4.51, 1.22, -1.31),
        ],
        sides=16,
        exp=0.58,
    )
    for i in range(7):
        m.box(
            "oil", (0, -0.72 - i * 0.124, -13.42 + 0.029 * i * i), (2.87 + 0.17 * i, 0.057, 0.42), bevel=0.4
        )


def turbine(m, s):
    # Two-stage annular bell. The thrust plane is also the flight exhaust anchor.
    base = V((s * 4.6, -0.45, 16))
    p = lambda d: base + Z * d
    m.spindle(
        "oil",
        [
            (z, w, h, y, s * x)
            for z, x, y, w, h in [
                (6.23, 5.54, -0.31, 0.72, 0.88),
                (9.59, 5.07, -0.3, 1.34, 1.66),
                (12.55, 4.71, -0.43, 1.79, 1.94),
                (14.56, 4.6, -0.45, 1.66, 1.64),
                (15.61, 4.6, -0.45, 1.36, 1.36),
            ]
        ],
        sides=24,
        exp=0.81,
    )
    for ma, r, d, w, depth in [
        ("iron", 1.79, -3.32, 0.19, 0.33),
        ("bronze", 1.73, -2.51, 0.125, 0.13),
        ("jade", 1.711, -2.26, 0.036, 0.056),
        ("keel", 1.62, -1.79, 0.21, 0.27),
        ("oxide", 1.5, -1.23, 0.154, 0.19),
        ("shell", 1.29, -0.46, 0.13, 0.32),
        ("bronze", 1.24, -0.108, 0.064, 0.08),
        ("jade", 1.05, -0.17, 0.066, 0.047),
        ("iron", 0.914, -0.21, 0.058, 0.115),
        ("glint", 0.68, -0.28, 0.073, 0.049),
    ]:
        m.arc(ma, p(d), r, w, depth, seg=36, sides=7, exp=0.6)
    m.rod("black", p(-0.52), p(-0.327), 1.26, 24)
    m.lens("jade", p(-0.34), 0.53, n=Z, depth=0.14, sides=24, rings=6)
    for j in range(18):
        a = tau * j / 18
        u, v = angle(a), angle(a + pi / 2)
        m.sweep(
            ("shell", "iron", "keel")[j % 3],
            [
                p(-3.61) + u * 1.96,
                p(-3.03) + u * 1.937,
                p(-1.58) + u * 1.81,
                p(-0.47) + u * 1.466,
                p(-0.02) + u * 1.385,
            ],
            lambda t: 0.305 - 0.12 * t,
            0.116,
            axis=v,
            sides=8,
            exp=0.46,
        )
        m.rod("copper", p(-1.71) + u * 1.922, p(-0.38) + u * 1.544, 0.044, 6)
        m.box("iron", p(-0.104) + u * 1.36, (0.28, 0.2, 0.207), x=v, y=-u, bevel=0.29)
        m.rod("black", p(-0.127) + u * 1.36, p(-0.003) + u * 1.36, 0.055, 6)
        m.rod("jade" if j % 3 else "glint", p(-0.305) + u * 0.79, p(-0.292) + u * 0.96 + v * 0.083, 0.029, 5)
        if j % 3 == 1:
            m.box("safety", p(-2.68) + u * 2.044, (0.36, 0.054, 0.48), x=v, y=-u, bevel=0)
            m.box("pilot", p(-2.19) + u * 2.002, (0.157, 0.061, 0.26), x=v, y=-u, bevel=0)


def flywheel(m, s):
    # A pair of open, canted coils. The four forks wrap AROUND each clear centre.
    c = V((s * 6.70, 1.02, 6.84))
    n = V((s * 0.78, 0.495, 0.37)).normalized()
    u, v, n = basis(n)
    for ma, r, w, h, d in [
        ("iron", 2.67, 0.25, 0.44, 0),
        ("keel", 2.24, 0.24, 0.28, 0.035),
        ("bronze", 2.42, 0.11, 0.14, 0.32),
        ("oil", 2.03, 0.125, 0.31, -0.04),
        ("jade", 2.042, 0.058, 0.052, 0.312),
        ("jade", 2.07, 0.049, 0.071, -0.4),
        ("edge", 2.59, 0.088, 0.111, 0.41),
    ]:
        m.arc(ma, c + n * d, r, w, h, n=n, sides=8, seg=48, exp=0.57)
    for j in range(24):
        a = tau * j / 24
        d = angle(a, u, v)
        e = angle(a + pi / 2, u, v)
        m.box(
            ["shell", "iron", "keel"][j % 3],
            c + d * 2.71 + n * 0.23,
            (0.62, 0.5, 0.73),
            x=-e,
            y=d,
            bevel=0.21,
        )
        m.box("oil", c + d * 2.76 + n * 0.597, (0.42, 0.31, 0.078), x=-e, y=d, bevel=0.32)
        if j % 3 == 0:
            m.rod("jade", c + d * 2.47 + n * 0.657, c + d * 2.88 + n * 0.657, 0.038)
        m.sweep(
            "copper" if j % 4 else "bronze",
            [
                c + d * 2.44 + n * 0.13,
                c + d * 2.34 + n * 0.47,
                c + d * 2.17 + n * 0.54,
                c + d * 2.12 + n * 0.24,
            ],
            0.159,
            0.078,
            axis=e,
            sides=7,
            exp=0.54,
        )
        m.rod("oil", c + d * 2.77 - n * 0.61, c + d * 2.77 - n * 0.32, 0.124)
    for i in range(5):
        m.arc(
            "jade" if i % 3 else "pilot",
            c + n * 0.494,
            2.32,
            0.026,
            n=n,
            start=i * tau / 5 + 0.02,
            end=(i + 1) * tau / 5 - 0.16,
            sides=5,
            seg=10,
        )


def wing(m, s):
    q = lambda x, y, z: V((s * x, y, z))
    # Swept blades and a brace tracing a triangular area of negative space.
    for i in range(3):
        vane(
            m,
            ["keel", "shell", "iron"][i],
            [
                q(4.44, 1.46, -3.83 + i * 1.45),
                q(7.38, 2.55, -2.6 + i * 2.07),
                q(9.45, 2.94 - i * 0.53, 4 + i * 2.52),
                q(9.14, 1.87 - i * 0.83, 10.6 + i * 1.26),
            ],
            0.395,
            0.49,
            axis=Y,
        )
    for j in range(2):
        pipe(
            m,
            ["bronze", "oil"][j],
            [
                q(5.31, 1.71, -2.61 + j),
                q(7.53, 2.66 - j * 0.3, 1.32 + j),
                q(8.69, 2.85 - j * 0.35, 6.21),
                q(8.98, 1.8 - j * 0.37, 9.46),
            ],
            0.108,
            bands=(0.22, 0.32, 0.5, 0.7, 0.83),
        )
    vane(
        m,
        "iron",
        [q(4.8, -1.48, -3.56), q(7.31, -2.63, 1.81), q(9.42, -2.04, 7.23), q(8.69, -0.77, 12.12)],
        0.62,
        0.48,
        axis=Y,
    )
    vane(
        m,
        "shell",
        [q(5.34, -1.69, 0.22), q(7.25, -2.33, 3.92), q(8.52, -1.81, 7.13), q(8.39, -0.8, 12.61)],
        0.45,
        0.62,
        axis=Y,
    )
    damper(m, q(5.05, -1.47, 9.72), q(8.64, -0.56, 11.08), 0.216)
    damper(m, q(4.26, -1.57, 12.82), q(8.58, -0.42, 10.25), 0.154)
    damper(m, q(8.6, -0.5, 11.11), q(8.86, 2.02, 8.17), 0.125)
    m.box("iron", q(8.61, -0.54, 11), (0.64, 1.02, 2.73), bevel=0.48)
    m.box("black", q(8.92, -0.54, 11), (0.047, 0.68, 2.14), bevel=0)
    for j in range(4):
        m.box(
            "safety",
            q(8.952, -0.54, 10.27 + j * 0.46),
            (0.044, 0.51, 0.14),
            x=X,
            y=V((0, 1, 0.38)).normalized(),
            bevel=0,
        )
    for j in range(3):
        p = [
            q(4.72, 1.58, 7.56 + j * 0.4),
            q(6.67, 1.57 - j * 0.24, 9.01 + j * 0.24),
            q(6.88, 2.31 - j * 0.24, 11.64 + j * 0.25),
            q(6.27, 2.95 - j * 0.48, 14.86 - j * 0.58),
        ]
        vane(m, "keel" if not j else "shell", p, 0.22, 0.384, axis=X)
    for a, b in [(q(6.8, 1.71, 9.47), q(6.98, 0.29, 12.08)), (q(6.31, -1, 7.36), q(7.06, -1.63, 5.63))]:
        elbow(m, a, b, 0.16)
    cable_loom(
        m,
        [
            q(5.34, -0.77, 9.01),
            q(6.72, -1.44, 9.94),
            q(7.52, -1.37, 11.29),
            q(7.81, -0.58, 11.39),
            q(8.63, -0.55, 10.68),
        ],
        Z * 0.179,
        0.097,
        4,
        seed=s,
    )
    flywheel(m, s)


def ducting(m, s):
    q = lambda x, y, z: V((s * x, y, z))
    # Twinned pressure lines rise over the roof and sweep down into each turbine.
    for j in range(5):
        off = j * 0.30
        wire = [
            q(0.55 + off, 2.01, -9.9),
            q(0.6 + off, 2.68 + 0.12 * sin(j), -7.51),
            q(1.39 + off, 2.96 + 0.08 * cos(j), -4.03 + j * 0.12),
            q(2.68 + off, 2.68 - 0.04 * j, -1.85),
            q(2.87 + off, 2.44, 1.7),
            q(2.24 + off, 2.73 + 0.07 * sin(j), 5.75),
            q(1.81 + off, 2.96, 9.71),
            q(2.77 + off, 2.47, 11.91 + j * 0.12),
            q(3.04 + off, 1.37, 13.03),
            q(3.84 + off, 0.12, 13.13),
        ]
        pipe(
            m,
            ["oxide", "iron", "oil", "bronze", "oil"][j],
            wire,
            [0.152, 0.123, 0.174, 0.084, 0.139][j],
            bands=(0.12, 0.26, 0.32, 0.51, 0.68, 0.735, 0.79, 0.838, 0.91),
            trim="iron" if j % 2 == 0 else "keel",
            sides=9,
        )
    # Interrupted ribs on each side of the dorsal pressure trunk.
    for i in range(12):
        z = -6.99 + i * 1.31
        dx = sin(i * 1.09) * 0.13
        root = 1.25 + 0.47 * sin(pi * i / 11)
        vane(
            m,
            ["shell", "keel", "iron", "shell"][i % 4],
            [
                q(root, 2.31, z + 0.71),
                q(3.31, 3.28 + dx, z - 0.57),
                q(5.9, 2.68 + dx, z - 0.64),
                q(5.64, 0.93, z + 0.96),
            ],
            0.54,
            0.24,
            axis=Z,
            steps=9,
        )
        if i % 3 == 1:
            m.box(
                "oxide",
                q(4.69, 2.53, z + 0.02),
                (0.23, 0.095, 0.425),
                x=V((s, -0.49, 0)).normalized(),
                y=V((s * 0.49, 1, 0)).normalized(),
            )
            m.rod("pilot", q(4.22, 2.82, z - 0.06), q(4.54, 2.69, z - 0.06), 0.043, 6)
        if i % 2:
            pipe(
                m,
                "copper",
                [
                    q(root + 0.4, 2.28, z + 0.57),
                    q(3.83, 2.86, z - 0.24),
                    q(5.1, 2.51, z + 0.07),
                    q(5.6, 1.44, z + 0.69),
                ],
                0.056,
                bands=(0.3, 0.8),
            )
    for i in range(6):
        z = -6 + i * 2.7
        m.box("iron", q(4.83, -1.68, z), (0.94, 0.97, 2.49), bevel=0.43)
        for k in range(4):
            m.box("black", q(5.246, -1.59, z - 0.74 + k * 0.44), (0.12, 0.54, 0.12), bevel=0)
    cable_loom(
        m,
        [
            q(3.39, -1.58, -10.42),
            q(5.2, -0.78, -8.28),
            q(5.63, -0.96, -5.89),
            q(5.88, -1.69, -2.42),
            q(6.34, -2.17, 1.27),
            q(6.91, -1.99, 5.9),
            q(6.97, -0.96, 8.35),
        ],
        Y * 0.285,
        0.134,
        4,
        seed=10 + s,
    )
    for j in range(4):
        vane(
            m,
            "iron" if j % 2 else "keel",
            [
                q(1.4, -1.86, -9 + 4.48 * j),
                q(3.32, -2.97, -9.4 + 4.48 * j),
                q(4.42, -2.46, -7.82 + 4.48 * j),
                q(5.12, -1.19, -5.53 + 4.48 * j),
            ],
            1.08,
            0.46,
            axis=Z,
        )
    for j in range(3):
        pipe(
            m,
            ["iron", "oxide", "oil"][j],
            [
                q(3.41 + j * 0.39, -1.55, -10.03),
                q(2.15 + j * 0.39, -2.53, -7.34),
                q(2.48 + j * 0.39, -2.69, -2.31),
                q(3.44 + j * 0.39, -2.31, 3.42),
                q(2.55 + j * 0.39, -2.88, 9.34),
                q(4.01 + j * 0.39, -1.71, 13.23),
            ],
            0.164,
            bands=(0.11, 0.34, 0.44, 0.67, 0.78, 0.84),
        )
    # Mooring collar starboard lines up with the pressure lock, port with the cargo lift.
    c = q(5.53, 0.19, 5.85)
    n = X * s
    m.rod("oil", c - n * 0.45, c + n * 0.54, 1.16, 24)
    for ma, r, w, d in [
        ("shell", 1.14, 0.15, 0.12),
        ("bronze", 1.06, 0.066, 0.41),
        ("iron", 0.94, 0.11, 0.51),
        ("signal", 0.84, 0.025, 0.558),
        ("keel", 0.58, 0.115, 0.57),
    ]:
        m.arc(ma, c + n * d, r, w, n=n, seg=24, sides=7)
    for i in range(8):
        u = angle(tau * i / 8, Z, Y)
        m.rod("iron", c + n * 0.47 + u * 1.11, c + n * 0.58 + u * 1.11, 0.081, 8)
    plate(m, "shell", c + n * 0.556, 0.53, 0.52, 0.103, 0.12, x=Z, y=Y)


def spine(m):
    # Copper coils sit low between raised, overlapping vertebrae.
    for i in range(14):
        z = -7.52 + i * 1.39
        y = 2.57 + 0.75 * sin(pi * (i + 1) / 15) ** 0.57
        width = 0.91 + 0.61 * sin(pi * (i + 0.2) / 16)
        m.sweep(
            "keel" if i % 3 else "iron",
            [
                (-width, 1.84, z + 0.37),
                (-width * 0.74, y - 0.22, z),
                (-0.41, y, z - 0.19),
                (0.41, y, z - 0.19),
                (width * 0.74, y - 0.22, z),
                (width, 1.84, z + 0.37),
            ],
            0.535,
            0.23,
            axis=Z,
            sides=8,
            exp=0.51,
        )
        for x in (-0.35, 0, 0.35):
            m.box("oil", (x, y + 0.213, z - 0.11), (0.194, 0.07, 0.59), bevel=0)
            if x == 0 and i % 3 == 1:
                m.box("jade", (x, y + 0.258, z - 0.11), (0.09, 0.038, 0.47), bevel=0)
        if i % 2:
            m.sweep(
                "oxide",
                [
                    (-width, 2.18, z + 0.64),
                    (-0.54, y - 0.07, z + 0.47),
                    (0.54, y - 0.07, z + 0.47),
                    (width, 2.18, z + 0.64),
                ],
                0.099,
                sides=7,
            )
    # Asymmetric comms crown and mast.
    for j in range(3):
        p = V((-2.24 + j * 0.27, 2.44, -3.56 + j * 0.45))
        m.box("shell", p, (0.42, 1.19, 0.73), bevel=0.4)
        b = p + V((-0.108, 1.92 - j * 0.37, 0.49))
        m.rod("bronze", p, b, 0.047, 7)
        m.rod("iron", p, mix(p, b, 0.73), 0.103, 8)
        m.lens("signal" if j == 0 else "iron", b, 0.047, sides=6, rings=3)
    # Bellows and cowl around the aft thermal exchanger.
    c = V((0, 0.11, 13.01))
    plate(m, "keel", c, 5.37, 4.21, 0.64, 1.13, 0.12)
    for s in (-1, 1):
        for j in range(5):
            x = s * (0.99 + j * 0.39)
            pipe(
                m,
                ["iron", "oil", "oxide", "oil", "bronze"][j],
                [
                    (x, 1.75, 12.73),
                    (x * 1.01, 1.36, 13.35),
                    (x * 1.11, 0.69, 14.17),
                    (x * 1.15, -0.68, 14.12),
                    (x * 0.92, -1.44, 13.62),
                    (x * 0.74, -1.94, 12.01),
                ],
                0.146 if j != 4 else 0.092,
                bands=(0.24, 0.41, 0.64, 0.75),
                sides=8,
            )
        vane(
            m,
            "shell",
            [
                (s * 0.52, 2.16, 10.14),
                (s * 1.64, 2.88, 12.11),
                (s * 1.68, 1.16, 14.12),
                (s * 0.68, 0.15, 14.47),
            ],
            0.614,
            0.216,
        )
    for i in range(11):
        y = 0.99 - i * 0.159
        m.box("oil", (0, y, 13.53), (1.71, 0.126, 0.29), bevel=0.32)
        m.box("ember" if i in (4, 5, 6) else "signal", (0, y - 0.076, 13.61), (1.33, 0.034, 0.108), bevel=0)
    for s in (-1, 1):
        pipe(
            m,
            "shell",
            [
                (s * 0.68, 1.89, 12.31),
                (s * 0.78, 1.06, 13.77),
                (s * 0.84, -0.54, 13.89),
                (s * 0.71, -1.21, 12.94),
            ],
            0.144,
        )
    # Keel and torpedo launch sleeve. The dark bore is clear forward of its rim.
    m.spindle(
        "keel",
        [
            (-9.25, 0.685, 0.61, -2.4),
            (-6.22, 1.23, 0.94, -2.22),
            (-1.01, 1.72, 1.034, -2.54),
            (6.05, 1.52, 0.97, -2.44),
            (10.32, 1.03, 0.89, -2.08),
            (12.77, 0.46, 0.23, -1.14),
        ],
        exp=0.51,
    )
    c = V((0, -2.55, -9.78))
    m.rod("black", c, c + Z * 2.71, 0.512, 18)
    for j in range(4):
        m.arc("bronze" if not j else "iron", c + Z * (0.09 + j * 0.196), 0.57, 0.087, 0.104, seg=20, sides=6)
    m.arc("signal", c - Z * 0.002, 0.43, 0.017, n=Z, seg=16, sides=5)
    for i in range(9):
        m.box("iron", (0, -3.15 + 0.23 * cos(i * 0.59), -5.57 + i * 1.73), (1.94, 0.318, 1.12), bevel=0.61)


def control_jets(m):
    # Sockets end flush on the flight control planes.
    jets = [((0, 2.66, -11.6), Y), ((0, -2.34, -11.6), -Y)]
    for s in (-1, 1):
        jets.append(((s * 4.54, -1.23, -11.6), X * s))
        for n in (-1, 1):
            jets.append(((s * 4.60, -0.45 + n * 1.98, 13.8), Y * n))
            jets.append(((s * 8.60, -0.54 + n * 0.61, 11.0), Y * n))
        jets.append(((s * 6.6, -0.5, 13.8), X * s))
        # Copper grounding tips at the widest part of the vanes.
        c = V((s * 9.27, 1.81, 9.13))
        m.rod("iron", c - Z * 1.12, c + Z * 1.16, 0.183, 10)
        m.rod("bronze", c - Z * 0.86, c - Z * 0.44, 0.23, 12)
        m.rod("signal" if s < 0 else "jade", c + Z * 0.96, c + Z * 1.22, 0.154, 10)
        damper(m, c - Z * 0.57, V((s * 8.39, 1.87, 8.29)), 0.091)
    for p, n in jets:
        p = V(p)
        m.rod("keel", p - n * 0.79, p - n * 0.04, 0.216, 10)
        m.rod("shell", p - n * 0.17, p - n * 0.016, 0.175, 10)
        m.rod("black", p - n * 0.046, p, 0.121, 10)
        m.arc("bronze", p - n * 0.014, 0.148, 0.024, n=n, seg=12, sides=5)


def vesper():
    m = Model("vesper")
    # A single pressure capsule. Galleries end before the propulsion frames.
    m.spindle(
        "keel",
        [
            (-8.05, 4.4, 1.91, 0.27),
            (-7.79, 5.345, 2.19, 0.24),
            (-4.05, 5.362, 2.23, 0.23),
            (-2.43, 5.65, 2.31, 0.19),
            (5.81, 5.63, 2.37, 0.21),
            (7.84, 5.52, 2.39, 0.22),
            (8.24, 4.71, 2.45, 0.29),
            (12.33, 4.4, 2.26, 0.29),
            (13.13, 3.02, 1.89, 0.11),
        ],
        sides=24,
        exp=0.135,
    )
    glasshouse(m)
    control_jets(m)
    spine(m)
    for s in (-1, 1):
        ducting(m, s)
        wing(m, s)
        turbine(m, s)
    return m
