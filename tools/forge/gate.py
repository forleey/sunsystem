"""Nadir. Paired ossified sails, hanging filaments and a free inner cage.
The throat runs down -Z. Keep the centre clear for traversal in both directions.
"""

from random import Random
from mesh import Model, V, Z, ORIGIN, angle, bez, sin, tau, pi
from ships import rib, slit


def nadir():
    m = Model("nadir")
    rng = Random(8363).random
    # Two enormous shields curve back on themselves. The opposite horn has
    # been fractured, exposing a row of vertebrae and dozens of small pins.
    for sign in (-1, 1):

        def at(x, y, z):
            return V((sign * x, y * sign, z))

        w = 1 if sign == 1 else 0.93
        rail = [at(5, -74, 1), at(87, -61, -9), at(72, 44, -4), at(14, 99 * w, 11)]
        backbone = bez(*rail, n=43)
        rib(m, "keel", rail, 8, 12, Z, 0.52, 42)
        rib(m, "oil", [at(16, -70, -2), at(72, -36, -19), at(70, 43, -13), at(9, 95 * w, 7)], 7, 9, Z, 0.43, 26)
        rib(
            m,
            "shell",
            [at(15, -57, 4), at(67, -42, 12), at(68, 53, 15), at(23, 82 * w, 17)],
            3.2,
            1.9,
            Z,
            0.5,
            25,
        )
        for i in range(4):
            x = 65 + i * 4.2
            p = [
                at(1 + i * 5, -67 + i * 4, -8),
                at(x, -46, -13),
                at(x, 45, -6 + i * 2),
                at(13 + 4 * i, 85 * w + i * 3, 8),
            ]
            slit(m, "oil" if i % 2 else "veil", p, 2.41, 0.88, Z, 31)
            slit(m, "pilot" if i != 1 else "lilac", [v + Z * 2.37 for v in p], 0.126, 0.19, Z, 32)
        for j in range(2, 40):
            p = backbone[j]
            d = (backbone[j + 1] - backbone[j - 1]).normalized()
            out = d.cross(Z).normalized()
            swell = 0.28 + 0.86 * sin(pi * j / 41) ** 0.67
            # Individual ceramic ribs wrap forward around the ossified spine.
            rib(
                m,
                "bone" if j % 8 == 3 else "shell",
                [
                    p + out * 8 * swell - Z * 6,
                    p + out * 19 * swell + Z * 4 + d * 3,
                    p + out * 4 * swell + Z * 13 + d * 4,
                    p - out * 7 * swell + Z * 6 + d * 6,
                ],
                swell * 1.95,
                1.52,
                d,
                0.55,
                8,
            )
            if j % 3 != 0:
                m.rod("bronze", p + out * 8 + Z * 4, p + out * 12 + Z * 6, 0.28, 6)
                m.lens(
                    "signal" if j % 6 == 1 else "lilac",
                    p + out * 11 + Z * 6,
                    0.43,
                    n=out,
                    depth=1.14,
                    sides=6,
                    rings=3,
                )
            # Blade tips fracture into combs along the outside edge.
            if 6 < j < 34 and (j + sign) % 4 != 0:
                length = (13 + 24 * rng()) * sin(pi * (j - 4) / 32) ** 0.76
                root = p + out * 7
                tooth = [
                    root - Z * 6,
                    root + out * length * 0.71 - Z * 8 - d * 5,
                    root + out * length - Z * 3 - d * 16,
                    root + out * length * 0.92 + Z * 8 - d * 33,
                ]
                rib(m, "basalt" if j % 2 else "veil", tooth, 2.2, 2.6, Z, 0.54, 9)
                if j % 3 == 1:
                    slit(m, "pilot", [v + Z * 2.03 for v in tooth], 0.21, n=9)
        # A fan of tapering whiskers. Some run through isolated polished ferrules.
        for j in range(9):
            offset = j - 4
            guides = [
                at(52, 9, 0),
                at(62 + offset, 47, offset * 2),
                at(28 + offset * 4, 79, 10 + offset),
                at(5 + offset * 7, 109 - abs(offset) * 8, 12 + offset * 5),
            ]
            m.sweep(
                "shell" if j % 3 == 1 else "iron",
                bez(*guides, 17),
                lambda t: 1.19 * (1.03 - t) ** 0.72,
                sides=6,
            )
            if j % 2 == 0:
                p = bez(*guides, 20)
                m.rod("lilac", p[16], p[17], 0.58, 7)
                m.rod("bronze", p[13], p[15], 0.91, 7)
        for j in range(11):
            p = backbone[12 + j]
            mouth = at(18 + j * 2, -63 + j * 0.29, -5)
            m.cable(
                "cobalt" if j % 3 else "iron",
                p - Z * 4,
                p + at(14, -51, -21),
                mouth + at(0, -12, -4),
                mouth,
                0.57,
                13,
                6,
            )
        # Long, flattened tusks like the points of a folded leaf.
        for j in range(3):
            pts = [
                at(47, -25, 0),
                at(46 + j * 8, 42, 24),
                at(58 - j * 13, 30 + j * 24, 9),
                at(4 - j * 8, 76 + j * 13, 27 - j * 7),
            ]
            rib(m, "shell" if j == 1 else "basalt", pts, 4 - j * 0.5, 3.72, Z, 0.45, 23)
            slit(m, "lilac" if j == 2 else "bronze", [v + Z * 3.7 for v in pts], 0.39, n=24)

    # Inside the aperture two clockworks move in opposite directions.
    m.part = "rotor"
    for k in range(8):
        a = k * tau / 8 + 0.041
        end = a + 0.626
        m.arc("veil", ORIGIN, 41.6, 2.33, 3.7, start=a, end=end, seg=18, exp=0.4)
        m.arc("lilac", Z * 2.6, 39.4, 0.38, start=a, end=end - 0.081, seg=19, sides=6)
        m.arc("oil", Z * 4, 43.1, 1.67, start=a + 0.024, end=end, seg=14, exp=0.45)
        for j in range(8):
            f = a + 0.039 + j * 0.077
            u = angle(f)
            v = angle(f + pi / 2)
            m.box(
                "bronze" if j % 4 == 1 else "shell",
                u * 41.22 + Z * 4.81,
                (3.37, 1.44, 0.88),
                x=u,
                y=v,
                bevel=0.24,
            )
            m.rod(
                "glint" if j == 4 else "pilot",
                u * 39.7 + Z * 5.32,
                u * (40.19 + rng() * 1.44) + Z * 5.32,
                0.157,
                5,
            )
        u = angle(end)
        m.rod("keel", u * 36.6, u * 46, 1.44, 7)
        m.lens("glint", u * 36.44, 0.82, sides=8, rings=4)
    m.part = "inner"
    for i in range(31):
        a = i * tau / 31
        u = angle(a)
        v = angle(a + pi / 2)
        p = [u * 37 - Z * 4, u * 33 - v * 4 + Z * 2, u * 33 + v * 9 + Z * 6, u * 35 + v * 13 + Z * 9]
        rib(m, "basalt", p, 1.4, 1.15, u, 0.42, 8)
        slit(m, "signal" if i % 5 == 0 else "lilac", [q - u * 1.17 for q in p], 0.24, n=9)
    return m
