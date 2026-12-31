"""Regenerative air, water processing and the main reactor bay."""

from fitout import *
from random import Random


def fan(m, c, r, n=Z, spin=None):
    c = vec(c)
    u, v, n = basis(n)
    m.rod("oil", c - n * r * 0.23, c + n * 0.014, r, 20)
    for ma, w, d in [("keel", 1.01, 0.076), ("bronze", 0.908, 0.037), ("iron", 0.82, 0.022)]:
        m.arc(ma, c + n * 0.127, r * w, d, n=n, seg=24, sides=7)
    if spin:
        m.part = spin
        m.rigs[spin] = {"pivot": triple(c), "rate": 1.76, "axis": triple(n)}
    for j in range(10):
        a = tau * j / 10
        d = angle(a, u, v)
        e = angle(a + pi * 0.5, u, v)
        m.sweep(
            "slate",
            [
                c + n * 0.093 + d * r * 0.173,
                c + n * 0.078 + d * r * 0.636 + e * r * 0.126,
                c + n * 0.088 + d * r * 0.878 + e * r * 0.133,
            ],
            lambda t: 0.027 + r * t * 0.181,
            0.032,
            axis=e,
            exp=0.55,
            roll=lambda t: 0.13 + t * 0.41,
            sides=6,
        )
    # Only the blades spin. The hub carries the stationary front guard.
    m.part = "body"
    m.rod("iron", c + n * 0.031, c + n * 0.162, r * 0.228, 12)
    m.rod("oxide", c + n * 0.14, c + n * 0.177, r * 0.151, 12)
    for k in range(5):
        d = angle(k * pi / 5, u, v)
        m.rod("iron", c + n * 0.193 - d * r * 0.94, c + n * 0.193 + d * r * 0.94, 0.013)
    for w in (0.353, 0.618):
        m.arc("iron", c + n * 0.193, w * r, 0.011, n=n, seg=21, sides=6)


def life():
    m = Bay("life")
    room_shell(m)
    # Two photobioreactors: illuminated algae sleeves, foil channels, condensate plumbing.
    for j in range(2):
        x = -1.079 + j * 0.913
        p = V((x, 0, -3.01))
        m.rod("oil", p, p + Y * 2.51, 0.346, 24)
        m.rod("gel", p + Y * 0.493, p + Y * 2.049, 0.371, 24)
        for ma, r, y, d in [
            ("keel", 0.46, 0.013, 0.311),
            ("bronze", 0.433, 0.339, 0.066),
            ("oil", 0.448, 0.4, 0.103),
            ("slate", 0.441, 2.014, 0.253),
            ("bronze", 0.455, 2.178, 0.041),
            ("iron", 0.408, 2.261, 0.233),
        ]:
            m.rod(ma, p + Y * y, p + Y * (y + d), r, 22)
        # Recess the central vessel inside an open cage.
        for i in range(10):
            a = tau * i / 10
            d = angle(a, X, Z)
            m.rod(
                "iron" if i % 2 == 0 else "bronze",
                p + d * 0.41 + Y * 0.384,
                p + d * 0.41 + Y * 2.16,
                0.03 if i % 2 else 0.043,
                7,
            )
        for i in range(19):
            m.arc(
                "pool" if i % 4 else "sprout",
                p + Y * (0.531 + 0.078 * i),
                0.382,
                0.018,
                0.013,
                n=Y,
                seg=17,
                sides=5,
            )
        for i in range(4):
            m.arc(
                "bronze" if i in (0, 3) else "iron",
                p + Y * (0.55 + i * 0.482),
                0.421,
                0.037,
                n=Y,
                seg=18,
                sides=7,
            )
        for k in (-1, 1):
            pipe(
                m,
                "iron" if k < 0 else "oxide",
                [
                    p + Y * 2.391 + X * k * 0.162,
                    p + Y * 2.58 + X * k * 0.192,
                    p + Y * 2.636 + X * k * 0.18 + Z * 0.55,
                    p + Y * 2.88 + X * k * 0.242 + Z * 0.987,
                ],
                0.095,
                bands=(0.45, 0.69),
            )
        m.lamp(p + Y * 1.316 + Z * 0.568, 0.872, 1.823, "#9bff81")
        m.block("algae column", x, -3.047, 0.909, 0.997)
    panel(m, (1.033, 1.351, -3.661), 1.341, 2.456, "slate")
    fan(m, (1.024, 1.916, -3.571), 0.501, spin="scrubber")
    screen(m, (1.014, 1.019, -3.423), 0.96, 0.439, "GAS EXCHANGE", "signal", color="#bffe7b")
    grille(m, (1.012, 0.457, -3.572), 1.036, 0.349, 7)
    m.block("scrubber", 0.998, -3.623, 1.436, 0.448)
    for i in range(4):
        z = -0.701 - 0.426 * i
        canister(m, (-1.528, 1.091, z), 0.189, 2.11, "enamel" if i % 2 else "iron", light="pilot")
        pipe(
            m,
            "copper",
            [(-1.52, 2.12, z), (-1.396, 2.296, z), (-1.276, 2.296, z - 0.176), (-1.221, 2.517, z - 0.384)],
            0.041,
        )
    for i in range(2):
        m.rod("bronze", (-1.254, 0.427 + 1.133 * i, -0.51), (-1.254, 0.427 + 1.133 * i, -2.314), 0.041)
        wheel(m, (-1.139, 1.15, -0.81 - i * 0.818), 0.167, X)
    m.block("water filters", -1.536, -1.411, 0.847, 1.942)
    # Hydroponic nursery. Real curved two-sided leaves at different angles.
    g = Random(172)
    for j in range(3):
        y = 0.424 + j * 0.714
        c = V((1.397, y, -1.898))
        plate(m, "iron", c, 0.798, 2.562, 0.151, 0.098, 0.032, x=X, y=-Z)
        fixture(m, c + Y * 0.549, 2.212, "milk", x=Z, y=-X, guards=False)
        m.lamp(c + Y * 0.351 - X * 0.205, 0.693, 1.713, "#ceffac")
        for k in range(8):
            pot = c + Z * (k - 3.5) * 0.297
            m.rod("oil", pot, pot + Y * 0.187, 0.142, 9)
            for i in range(11):
                a = i * 2.4 + g.uniform(-0.18, 0.18)
                d = angle(a, X, Z)
                high = g.uniform(0.21, 0.413)
                reach = g.uniform(0.135, 0.295)
                leaf = pot + Y * 0.147
                m.sweep(
                    "sprout" if g.random() < 0.77 else "canvas",
                    [
                        leaf,
                        leaf + Y * high * 0.58 + d * 0.054,
                        leaf + Y * high * 0.94 + d * reach * 0.53,
                        leaf + Y * high + d * reach,
                    ],
                    lambda t: 0.004 + 0.057 * sin(pi * t),
                    0.005,
                    axis=Y.cross(d),
                    sides=5,
                )
    for z in (-0.564, -3.23):
        m.rod("shell", (1.082, 0.019, z), (1.082, 2.589, z), 0.064)
    m.block("hydroponics", 1.477, -1.884, 0.926, 2.778)
    hatch_floor(m, (0, 0, -1.512), 0.618)
    return m


def reactor(m):
    c = V(PLAN["core"])
    # A vertical spindle between opposed pole pieces. The inner windings and
    # outer segmented cage are on separate pivot bearings.
    m.rod("black", c - Y * 1.69, c + Y * 1.79, 0.335, 32)
    m.rod("heart", c - Y * 1.18, c + Y * 1.18, 0.356, 32)
    for j in range(16):
        a = tau * j / 16
        u = angle(a, X, Z)
        m.rod("iron", c - Y * 1.113 + u * 0.366, c + Y * 1.113 + u * 0.366, 0.039, 7)
    for k in range(-8, 9):
        t = k * 0.117
        m.arc("oil" if k % 2 else "pool", c + Y * t, 0.374, 0.043, 0.038, n=Y, seg=24, sides=5)
    for s in (-1, 1):
        for ma, y, r, d in [
            ("oil", 1.418, 1.091, 0.213),
            ("slate", 1.298, 0.902, 0.151),
            ("bronze", 1.191, 0.736, 0.067),
            ("keel", 1.104, 0.794, 0.093),
            ("iron", 0.901, 0.642, 0.118),
            ("jade", 0.784, 0.559, 0.028),
        ]:
            q = c + Y * s * y
            m.rod(ma, q - Y * d, q + Y * d, r, 28)
        m.arc("heart", c + Y * 1.322 * s, 0.971, 0.033, n=Y, seg=32, sides=6)
        for i in range(12):
            a = tau * i / 12
            u = angle(a, X, Z)
            t = Y.cross(u)
            p = [
                c + u * r + Y * y * s
                for r, y in [(0.484, 0.748), (0.651, 0.959), (0.777, 1.162), (0.944, 1.363), (1.156, 1.491)]
            ]
            m.sweep(
                "iron" if i % 2 else "shell", p, lambda t: 0.073 + 0.103 * t, 0.076, axis=t, exp=0.48, sides=7
            )
            m.rod("bronze", p[1] + u * 0.111, p[3] + u * 0.106, 0.027)
        for i in range(4):
            a = i * pi / 2 + 0.31
            u = angle(a, X, Z)
            m.rod("bronze", c + u * 0.859 + Y * 0.359 * s, c + u * 0.859 + Y * 1.289 * s, 0.067)
            m.rod("oil", c + u * 0.859 + Y * 0.629 * s, c + u * 0.859 + Y * 1.138 * s, 0.084)
            m.rod("slate", c + u * 0.859 + Y * 0.946 * s, c + u * 0.859 + Y * 1.361 * s, 0.12)
        m.part = "magnet_A" if s < 0 else "magnet_B"
        m.rigs[m.part] = {"pivot": triple(c), "rate": s * 0.467, "axis": [0, 1, 0]}
        q = c + Y * s * 0.313
        m.arc("iron", q, 0.566, 0.089, 0.219, n=Y, seg=32, sides=8, exp=0.49)
        for j in range(10):
            a = j * tau / 10
            m.arc("copper", q, 0.619, 0.087, 0.242, n=Y, start=a, end=a + 0.426, seg=5, sides=7, exp=0.44)
            m.arc(
                "heart" if j % 3 else "warm",
                q,
                0.699,
                0.021,
                0.026,
                n=Y,
                start=a,
                end=a + 0.385,
                seg=4,
                sides=5,
            )
            u = angle(-a, X, Z)
            m.rod("oil", q + u * 0.687 - Y * 0.184, q + u * 0.687 + Y * 0.183, 0.037, 7)
        m.part = "body"
    for i in range(4):
        u = angle(i * pi / 2 + 0.31, X, Z)
        m.rod("iron", c + u * 0.856 + Y * 0.468, c + u * 0.856 - Y * 0.468, 0.04)
    for r in (0.762, 0.819):
        m.arc("bronze", c, r, 0.026, n=Y, seg=36, sides=7)
    m.arc("heart", c, 0.733, 0.025, n=Y, seg=32, sides=6)
    m.block("magnetic bottle", c.x, c.z, 2.139, 2.145)
    for s in (-1, 1):
        m.lamp(c + X * s * 0.876 + Z * 0.775, 1.76, 3.126, "#4cf5c4")


def engineering():
    m = Bay("engineering")
    room_shell(m, True)
    reactor(m)
    # Exchangers on both aft pylons, with deeply recessed running fans and
    # pairs of multi-diameter hot/cold feeds terminating inside the pole caps.
    for s in (-1, 1):

        def q(x, y, z):
            return V((x * s, y, z))

        panel(m, q(2.509, 1.595, -4.199), 2.356, 2.962, "slate")
        fan(m, q(2.509, 1.957, -4.107), 0.779, spin="exhaust_" + ("P" if s < 0 else "S"))
        m.block("heat exchanger", s * 2.509, -4.15, 2.343, 0.536)
        grille(m, q(2.508, 0.564, -4.01), 1.747, 0.542, 7)
        for j in range(3):
            x = 1.194 + j * 0.29
            pipe(
                m,
                ["oil", "oxide", "iron"][j],
                [
                    q(0.483, 0.413, -2.846),
                    q(x, 0.513, -3.137),
                    q(x + 0.16, 0.408, -3.68),
                    q(x + 0.246, 0.367, -4.37),
                ],
                0.122,
                bands=(0.21, 0.37, 0.55, 0.84),
                sides=9,
            )
            pipe(
                m,
                ["iron", "copper", "oil"][j],
                [
                    q(0.458, 2.864, -2.736 + j * 0.216),
                    q(1.406, 2.973, -2.922 + j * 0.229),
                    q(2.337, 3.016, -3.132 + j * 0.182),
                    q(2.952, 2.86, -3.211 + j * 0.33),
                    q(3.271, 2.352, -3.139 + j * 0.32),
                    q(3.311, 0.244, -3.26 + j * 0.41),
                ],
                [0.171, 0.127, 0.148][j],
                bands=(0.17, 0.244, 0.476, 0.596, 0.641, 0.78, 0.898),
                sides=10,
            )
        m.block("low feed", s * 1.546, -3.795, 1.245, 1.09, 0.658)
        m.block("coolant trunks", s * 3.371, -2.928, 0.761, 1.773)
        for j in range(2):
            c = q(3.279, 1.352, -0.797 - j * 0.822)
            canister(m, c, 0.354, 2.426, "iron" if j else "slate", light="pilot")
            pipe(
                m,
                "bronze",
                [c + Y * 1.219, c + Y * 1.513, c + Y * 1.558 - Z * 0.227, c + Y * 1.516 - Z * 0.536],
                0.072,
            )
            wheel(m, c - X * s * 0.476, 0.177, -X * s)
        m.block("expansion tank", s * 3.245, -1.211, 0.988, 1.806)
        c = q(2.175, 0, -0.493)
        m.box("iron", c + Y * 0.512, (1.241, 0.996, 0.633), bevel=0.391)
        face = V((1, 0, -0.931 * s)).normalized()
        # Local x points along the surface for a readable display from the aisle.
        face = -face
        n = face.cross(Y)
        y = (Y - n * 0.45).normalized()
        p = c + Y * 1.205
        screen(
            m,
            p,
            0.951,
            0.521,
            "COOLANT" if s < 0 else "INDUCTION",
            "signal" if s < 0 else "telemetry",
            face,
            y,
            color="#ffc16b",
        )
        bank(m, p + n * 0.31 - Y * 0.264, 1.16, 0.281, 12, 2, x=face, y=(Y * 0.37 - n * 0.929).normalized())
        m.lamp(p + n * 0.43 + Y * 0.256, 0.851, 2.04, "#ff9148")
        m.block("control rack", c.x, c.z, 1.436, 0.936)
        # Walking rail and a stencilled danger zone on the deck.
        for j in range(2):
            p = q(1.117, 0.07, -1.83 - 0.502 * j)
            m.rod("oil", p, p + Y * 0.667, 0.067)
            m.rod("safety", p + Y * 0.636, p + Y * 0.868, 0.049)
        m.rod("bronze", q(1.117, 0.911, -1.79), q(1.117, 0.911, -2.352), 0.049)
        m.block("crash barrier", s * 1.117, -2.079, 0.174, 0.671)
        fixture(m, q(2.136, 2.946, -1.887), 1.631, "warm", x=Z, y=-X)
        m.lamp(q(2.175, 2.539, -2.144), 3.11, 3.759, "#ffc178")
        for k in range(5):
            p = q(2.12 + 0.221 * k, 3.266, -0.06)
            cable_loom(
                m,
                [
                    p + Y * -0.776,
                    p - Z * 0.409 - Y * 0.519,
                    p - Z * 1.086 - Y * 0.15,
                    p - Z * 1.958 - Y * 0.125,
                    p - Z * 3.201 - Y * 0.083,
                    p - Z * 4.39 - Y * 0.486,
                ],
                X * 0.058,
                0.039,
                3,
                seed=k * s,
            )
        for k in range(7):
            x = s * (0.228 + k * 0.181)
            m.box(
                "safety" if k % 2 else "black",
                (x, 0.017, -1.445),
                (0.122, 0.014, 0.222),
                x=angle(0.27, X, Z),
                bevel=0,
            )
        pipe(
            m,
            "iron",
            [
                q(1.844, 0.929, -0.167),
                q(1.216, 1.62, -0.112),
                q(1.227, 2.413, -0.136),
                q(1.022, 2.876, -0.578),
                q(0.731, 2.956, -2.126),
            ],
            0.117,
            bands=(0.227, 0.5, 0.618, 0.773),
        )
    m.mark("direction", "10   DRIVE", (0, 0.025, -1.111), 0.977, 0.226, X, -Z)
    fixture(m, (0, 2.911, -0.81), 1.473, "milk", x=X, y=Z)
    m.lamp((0, 2.647, -0.915), 2.14, 3.371)
    return m
