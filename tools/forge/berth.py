"""Service cradle in metres, with the parked ship's centre at the origin.
Even the lunar ports have an identical 32 m clamp standard. All articulated
parts slide parallel to X, so the pistons stay inside their sleeves.
"""

from mesh import *
from hardware import pipe, damper, cable_loom, hoist


def berth():
    m = Model("berth")
    # Deep well for the deck, with crossmembers and drain trenches.
    m.box("oil", (0, -7.8, 4), (28, 2.9, 56), bevel=0.52)
    for i in range(14):
        z = -21.4 + 3.95 * i
        m.box("iron", (0, -6.13, z), (25, 0.46, 3.81), bevel=0.46)
        m.box("keel", (0, -5.93, z - 0.94), (15, 0.21, 1.71), bevel=0.39)
        for side in (-1, 1):
            m.box("safety", (side * 5.3, -5.81, z), (0.138, 0.047, 3.37), bevel=0)
            for q in range(6):
                m.box("black", (side * 6.97, -5.79, z + q * 0.47 - 1.23), (1.31, 0.14, 0.21), bevel=0)
            p = V((side * 8.09, -5.59, z))
            m.box("keel", p, (0.61, 0.64, 3.68))
            m.box("pilot", p + Y * 0.34, (0.17, 0.06, 2.78), bevel=0)
            m.box("safety", p + X * side * 0.65, (0.51, 0.41, 3.5))
        if i % 2 == 1:
            for s in (-1, 1):
                m.rod("safety", (0, -5.76, z - 0.67), (s * 1.8, -5.76, z + 0.6), 0.089, 5)

    # Overhead control room and the split end bulkhead. An amber strip and
    # an array of individual windows face the ship's cockpit at eye level.
    m.box("basalt", (0, 1, -22), (26, 14, 2.6), bevel=0.88)
    for s in (-1, 1):
        m.box("keel", (s * 4.04, -0.9, -20.42), (7.83, 8.12, 1.21), bevel=0.56)
        for j in range(5):
            p = V((s * 4.08, -4 + j * 1.46, -19.81))
            m.box("iron", p, (7.12, 1.31, 0.45), bevel=0.66)
            m.box("basalt", p + X * (s * 1.53) + Z * 0.27, (2.87, 0.74, 0.29), bevel=0.23)
        m.box("bronze", (s * 0.39, -1, -19.56), (0.28, 7.97, 0.25))
        for j in range(4):
            m.box("signal", (s * 0.39, 1.88 - j * 0.46, -19.39), (0.183, 0.29, 0.15), bevel=0)
        for j in range(4):
            x = s * (8.7 + j * 0.67)
            m.box("oil", (x, -0.7, -20.11), (0.53, 10.11, 1.62))
            m.rod("shell", (x, -4.6, -19.1), (x, 2.45, -19.1), 0.18)
        m.box("safety", (s * 7.97, -0.69, -19.33), (0.32, 7.66, 0.51))
    m.box("keel", (0, 6.91, -19.42), (22, 6.41, 4.63), bevel=0.59)
    m.box("iron", (0, 4.11, -17.24), (22, 1.16, 1.05), bevel=0.57)
    m.box("glass", (0, 6.87, -17.01), (19.9, 3.57, 1.17), bevel=0.47)
    m.box("basalt", (0, 9.48, -16.89), (21.32, 1.03, 1.72), bevel=0.52)
    for j in range(16):
        x = (j - 7.5) * 1.22
        m.box("shell", (x, 6.83, -16.2), (0.14, 3.94, 0.35), bevel=0.25)
        for k in range(2):
            y = 7.67 - k * 1.64
            if (j * 13 + k * 3) % 5:
                m.box("pilot" if (j + k) % 4 else "signal", (x + 0.41, y, -16.35), (0.58, 0.19, 0.08), bevel=0)
            m.box("basalt", (x + 0.61, y - 0.64, -16.25), (1.21, 0.13, 0.16), bevel=0)
        if j % 4 == 0:
            m.box("ember", (x + 1.74, 3.54, -16.88), (0.72, 0.146, 0.45), bevel=0.3)
    # The bay is open above the docking axis. Two telescopic clamps with
    # pneumatic feeds meet the outrigger spars in the last metre of travel.
    for s in (-1, 1):

        def q(x, y, z):
            return V((x * s, y, z))

        m.box("basalt", q(13.91, -0.6, 4), (2.82, 12.4, 52.38), bevel=0.61)
        m.box("keel", q(12.11, -4.37, 3), (3.72, 3.92, 51.35), bevel=0.46)
        hoist(m, q(13.05, 6.99, -19.81), q(13.05, 6.99, 27.63), 1.23, 1.48, divisions=13, mat="oxide")
        for k in range(4):
            h = 1.79 + 0.818 * k
            pipe(
                m,
                ["oil", "iron", "oxide", "keel"][k],
                [
                    q(12.39, h, -20.3),
                    q(11.94, h, -16.31),
                    q(11.86, h, 2.4),
                    q(11.86, h, 19),
                    q(12.21, h, 26.68),
                    q(13.74, -0.36, 29.1),
                ],
                0.285,
                bands=(0.22, 0.27, 0.45, 0.58, 0.74, 0.81),
                trim="shell",
            )
        for j, z in enumerate((-16, -5.1, 6.7, 18.1, 27.8)):
            # Narrower on the upper curve to clear the service throat.
            p = [q(14, -6.3, z), q(14, 5.69, z), q(9.72, 12.88, z), q(5.21, 14.68, z)]
            m.sweep("iron", p, 1.07, 0.88, axis=Z, sides=8, exp=0.39)
            m.sweep("keel", [a - X * s * 0.84 for a in p], 0.92, 0.36, axis=Z, sides=8, exp=0.4)
            m.box("bronze", q(12.94, 5.87, z), (1.67, 1.81, 2.43), bevel=0.62)
            m.box("safety", q(12.2, 5.62, z), (1.15, 0.42, 2.61))
            for n in (-1, 1):
                m.sweep("bronze", path([a + Z * 1.13 * n - Y * 0.23 for a in p]), 0.17, sides=6)
                damper(m, q(12.81, 4.66, z + n * 0.76), q(8.6, 12.11, z + n * 0.76), 0.22)
            m.box("iron", q(4.87, 14.01, z), (2.14, 2.92, 2.79), bevel=0.54)
            m.box("pilot", q(4.69, 12.49, z), (1.13, 0.16, 2.18), bevel=0)
            m.box("ember", q(5.11, 13.68, z + 1.48), (0.76, 0.22, 0.147), bevel=0)
            m.box("black", q(11.69, 0.44, z), (1.29, 2.84, 2.91), bevel=0.41)
            for k in range(3):
                m.box("safety", q(10.977, -0.26 + 0.56 * k, z), (0.21, 0.23, 2.38), bevel=0)
            if j < 4:
                cable_loom(
                    m,
                    [
                        q(10.27, 10.97, z),
                        q(10.62, 9.68, z + 3.1),
                        q(11.71, 8.44, z + 6.31),
                        q(10.86, 9.41, z + 9.3),
                        q(10.18, 10.42, z + 10.35),
                    ],
                    X * 0.182,
                    0.085,
                    5,
                    seed=j + 10 * s,
                )
                for k in range(8):
                    m.box("shell", q(11.56, -2.26, z + k * 1.12 + 1.94), (2.46, 0.31, 1.04), bevel=0)
                m.box("pilot", q(10.26, -2.39, z + 5.87), (0.17, 0.21, 6.91), bevel=0)
        # Service ladder with hand rail, valves and a pressurised feed.
        m.box("keel", q(12.72, -1.03, 11.28), (3.82, 4.79, 4.2), bevel=0.61)
        for n in (-1, 1):
            z = 11.04 + n * 0.78
            m.rod("oil", q(14.4, -0.57, z), q(11.26, -0.57, z), 0.53, 12)
            m.rod("safety", q(11.78, -0.57, z), q(11.31, -0.57, z), 0.565, 12)
        for k in range(5):
            m.rod("shell", q(11.8, 5.2 + k * 0.62, 2.65), q(11.8, 5.2 + k * 0.62, 4.57), 0.085, 6)
        for z in (2.6, 4.62):
            m.rod("bronze", q(11.8, 4.3, z), q(11.8, 8.11, z), 0.14, 7)
        for z in (-11.29, -1.42, 14.63, 22.37):
            m.box("basalt", q(11.7, 3.47, z), (1.04, 1.21, 2.9), bevel=0.24)
            m.box("signal", q(11.16, 3.5, z), (0.17, 0.29, 2.01), bevel=0.28)
        m.part = "portJaw" if s < 0 else "starboardJaw"
        for n in (-1, 1):
            z = 11.04 + n * 0.78
            m.rod("shell", q(9.34, -0.57, z), q(12.44, -0.57, z), 0.34, 12)
        m.box("iron", q(9.61, -0.54, 11.04), (0.89, 1.62, 3.21), bevel=0.36)
        m.box("oil", q(9.11, -0.54, 11.04), (0.39, 0.94, 2.78), bevel=0.23)
        m.box("safety", q(9.64, -0.44, 12.68), (0.67, 1.18, 0.19), bevel=0)
        m.box("pilot", q(9.63, 0.31, 11.04), (0.71, 0.087, 1.46), bevel=0)
        m.part = "body"
    return m
