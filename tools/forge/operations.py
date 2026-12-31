"""Maintenance shop, freight bay and sealed EVA lock."""

from fitout import *


def arm(m, p, r=0.095):
    for j, a in enumerate(p):
        m.rod("oil", a - Z * r, a + Z * r, r * 1.33, 13)
        m.rod("bronze", a + Z * r, a + Z * r * 1.33, r * 0.882, 12)
        m.rod("black", a + Z * r, a + Z * r * 1.44, r * 0.472, 8)
        if not j:
            continue
        b = p[j - 1]
        m.sweep(
            "safety",
            [mix(a, b, 0.049), mix(a, b, 0.214), mix(a, b, 0.802), mix(a, b, 0.961)],
            lambda t: r * (0.64 + 0.432 * sin(pi * t)),
            r * 0.806,
            axis=Z,
            sides=9,
            exp=0.48,
        )
        damper(m, a - Z * r * 1.32, b - Z * r * 1.32, r * 0.41)
        m.cable("oil", a + Z * r, a + Y * 0.197 + Z * 0.201, b + Y * 0.227 + Z * 0.143, b + Z * r, r * 0.221)
    c = p[-1]
    m.rod("shell", c - Y * r, c - Y * r * 2.26, r * 0.792, 9)
    for s in (-1, 1):
        m.sweep(
            "iron",
            [
                c - Y * 2 * r + X * s * r * 0.44,
                c - Y * 2.63 * r + X * s * r * 1.24,
                c - Y * 3.52 * r + X * s * r * 0.811,
            ],
            r * 0.323,
            r * 0.214,
            axis=Z,
            sides=6,
            exp=0.51,
        )


def workshop():
    m = Bay("workshop")
    room_shell(m)
    # Brass-faced service bench and hydraulic tool head on a sprung mount.
    c = V((-0.091, 0, -3.193))
    plate(m, "slate", c + Y * 0.492, 3.194, 1.059, 0.921, 0.143, 0.052, x=X, y=-Z)
    plate(m, "iron", c + Y * 0.989, 3.352, 1.129, 0.096, 0.096, 0.029, x=X, y=-Z)
    m.block("work bench", -0.065, -3.216, 3.407, 1.243)
    panel(m, (-0.067, 1.905, -3.621), 3.269, 1.477, "keel")
    for k in range(3):
        x = k * 1.029 - 1.09
        for i in range(4):
            q = V((x, 0.205 + i * 0.206, -2.637))
            panel(m, q, 0.981, 0.196, "oxide" if i == 3 else "slate", inset=0.091, cut=0.03, bolts=False)
            m.box("oil", q + Z * 0.037, (0.44, 0.07, 0.088), bevel=0.31)
            m.rod("bronze", q - X * 0.221 + Z * 0.072, q + X * 0.221 + Z * 0.072, 0.014, 6)
    arm(
        m,
        [
            V(x)
            for x in [
                (-1.21, 1.11, -3.067),
                (-1.259, 1.877, -3.105),
                (-0.811, 2.163, -3.032),
                (-0.16, 1.742, -2.937),
            ]
        ],
    )
    m.rod("oil", (-1.209, 1.019, -3.067), (-1.209, 1.176, -3.067), 0.237, 14)
    m.rod("safety", (-1.209, 1.131, -3.067), (-1.209, 1.168, -3.067), 0.247, 14)
    q = V((-0.122, 1.049, -2.987))
    for i in range(6):
        m.arc(
            "bronze" if i % 2 else "oil",
            q + Y * 0.153 + X * (i - 2.5) * 0.084,
            0.147,
            0.032,
            n=X,
            seg=14,
            sides=6,
        )
    m.rod("iron", q + Y * 0.153 - X * 0.363, q + Y * 0.153 + X * 0.353, 0.117, 11)
    screen(m, (0.959, 2.041, -3.484), 1.001, 0.58, "COIL LOAD", "signal", color="#ffaf5b")
    fixture(m, (0, 2.484, -3.294), 1.711, "warm")
    m.lamp((0.086, 2.029, -2.951), 1.961, 2.98, "#ffc277")
    for j in range(7):
        x = 0.423 + j * 0.153
        m.rod("iron", (x, 1.055, -3.19), (x, 1.203 + (j % 3) * 0.048, -3.19), 0.061, 7)
        m.rod("bronze", (x, 1.17, -3.19), (x, 1.318 + (j % 3) * 0.048, -3.19), 0.034, 7)
    # Wall rack of field tools and clamped pulse weapons.
    panel(m, (-1.652, 1.579, -1.518), 1.883, 1.629, "slate", x=-Z)
    for i in range(7):
        q = V((-1.525, 1.187 + (i % 2) * 0.107, -0.821 - i * 0.22))
        m.rod("oxide" if i % 3 else "safety", q, q + Y * 0.346, 0.042)
        m.rod("shell", q + Y * 0.307, q + Y * 0.759, 0.026)
        if i % 2 == 0:
            m.arc("iron", q + Y * 0.757, 0.074, 0.019, n=X, start=-2.17, end=2.17, seg=13, sides=6)
        else:
            m.box("iron", q + Y * 0.771, (0.114, 0.143, 0.197), bevel=0.42)
    for i in range(2):
        locker(m, (-1.293, 0.493, -0.992 - i * 0.899), 0.843, 0.794, x=-Z, vents=False)
    m.block("tool lockers", -1.451, -1.502, 0.824, 1.961)
    for y in (0.773, 1.326, 1.871):
        q = V((1.425, y, -1.562))
        m.rod("oil", q - Z * 0.912, q + Z * 0.911, 0.092, 12)
        m.box("iron", q + Z * 0.218, (0.263, 0.244, 1.044), bevel=0.291)
        m.box("oxide", q + Z * 0.513 - Y * 0.142, (0.155, 0.243, 0.127), bevel=0.29)
        m.box("shell", q + Z * 0.806, (0.167, 0.282, 0.247), bevel=0.354)
        m.box("black", q - Z * 0.173 - Y * 0.123, (0.154, 0.251, 0.196))
        for j in range(5):
            a = q - Z * (0.328 + j * 0.093)
            m.rod("bronze", a, a - Z * 0.049, 0.122, 10)
        m.rod("pilot", q - X * 0.142 + Z * 0.123, q - X * 0.142 + Z * 0.382, 0.012)
    for z in (-0.934, -2.202):
        m.box("black", (1.605, 1.336, z), (0.32, 2.44, 0.171), bevel=0.31)
        for y in (0.605, 1.166, 1.711):
            m.box("safety", (1.394, y, z), (0.494, 0.063, 0.12), bevel=0.26)
    fixture(m, (1.296, 2.277, -1.606), 1.711, "warm", x=Z)
    m.mark("stencil", "ARMS   /   07", (1.105, 0.378, -1.573), 1.234, 0.221, Z)
    m.box("iron", (1.429, 0.369, -1.581), (0.636, 0.298, 1.698), bevel=0.24)
    m.block("arms rack", 1.482, -1.481, 0.803, 2.169)
    m.lamp((0.986, 1.623, -1.565), 1.34, 2.31, "#fa8d4f")
    return m


def freight(m, x, z, y, w, h, d, code, ma="iron", straps=True):
    c = V((x, y + h * 0.5, z))
    m.box("oil", c, (w - 0.042, h - 0.048, d - 0.037), bevel=0.193)
    m.box(ma, c, (w - 0.131, h - 0.119, d + 0.002), bevel=0.19)
    m.box(ma, c, (w + 0.003, h - 0.143, d - 0.163), bevel=0.217)
    panel(m, c + Z * (0.5 * d + 0.026), w * 0.71, h * 0.61, "keel", cut=0.087)
    m.mark("stencil", code, c + Z * (0.5 * d + 0.033), w * 0.46, h * 0.218)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p = c + X * sx * (w * 0.5 - 0.057) + Z * sz * (d * 0.5 - 0.054)
            m.box("shell", p, (0.136, h, 0.134), bevel=0.43)
            for sy in (-1, 1):
                m.box("bronze", p + Y * sy * (h * 0.5 - 0.063), (0.17, 0.126, 0.17), bevel=0.31)
        m.box("slate", c + X * sx * w * 0.501, (0.066, h * 0.443, d * 0.55), bevel=0.35)
        if straps:
            p = c + X * sx * w * 0.304
            m.sweep(
                "safety",
                [
                    p - Z * d * 0.527 - Y * h * 0.487,
                    p - Z * d * 0.528 + Y * h * 0.501,
                    p + Z * d * 0.542 + Y * h * 0.503,
                    p + Z * d * 0.542 - Y * h * 0.481,
                ],
                0.045,
                0.013,
                axis=X,
                sides=6,
                exp=0.31,
            )
            m.box("oil", p + Z * d * 0.545 + Y * h * 0.28, (0.146, 0.092, 0.049), bevel=0.23)
    if y < 0.17:
        m.block("freight pallet", x, z, w + 0.088, d + 0.129, h)


def cargo():
    m = Bay("cargo")
    room_shell(m)
    # Magnetic lift and two tracking rails have the same centre as the hoist.
    m.box("oil", (0, 1.345, -3.626), (3.12, 2.575, 0.239), bevel=0.091)
    for j in range(9):
        panel(m, (0, 0.296 + j * 0.236, -3.46), 2.942, 0.221, "slate" if j % 2 else "iron", cut=0.035)
    m.mark("stencil", "08   CARGO", (0, 1.946, -3.444), 1.126, 0.168)
    m.block("cargo shutter", 0, -3.629, 3.129, 0.41)
    for x in (-1.02, 1.02):
        m.box("bronze", (x, 2.505, -2.132), (0.172, 0.181, 3.013), bevel=0.314)
        m.rod("shell", (x, 0.011, -0.395), (x, 0.011, -3.462), 0.044, 9)
        for i in range(4):
            m.box("oil", (x, 2.633, -0.772 - i * 0.776), (0.327, 0.293, 0.138), bevel=0.419)
    p = V((0.118, 2.351, -2.61))
    m.box("safety", p, (2.565, 0.196, 0.313), bevel=0.212)
    m.box("iron", p + X * 0.552 - Y * 0.102, (0.584, 0.294, 0.416), bevel=0.241)
    m.rod("bronze", p + X * 0.552, p + X * 0.552 - Y * 0.738, 0.027)
    m.arc("safety", p + X * 0.552 - Y * 0.872, 0.117, 0.039, n=Z, start=1.12, end=6.31, seg=18, sides=7)
    m.lamp((0.476, 2.033, -2.752), 1.623, 2.46, "#ffa447")
    freight(m, -1.048, -2.773, 0.024, 1.189, 0.773, 0.946, "DX   6", "oxide")
    freight(m, -1.048, -2.773, 0.818, 1.189, 0.776, 0.946, "DX   7", "slate")
    freight(m, -1.187, -1.684, 0.022, 1.086, 0.812, 0.957, "E   13", "slate")
    freight(m, -1.277, -0.731, 0.022, 0.696, 0.577, 0.674, "V   9", "iron", False)
    freight(m, 1.202, -2.744, 0.022, 0.914, 0.956, 1.023, "02   R", "iron")
    freight(m, 1.236, -1.722, 0.027, 0.969, 0.684, 0.86, "SEAL", "oxide", False)
    for j in range(3):
        canister(m, (1.461, 1.289, -1.438 - j * 0.313), 0.146, 1.124, "slate", light="pilot")
    canister(m, (1.393, 0.928, -0.791), 0.339, 1.801, "iron", light="signal")
    m.block("tiedown drum", 1.403, -0.759, 0.739, 0.75)
    for s in (-1, 1):
        for i in range(4):
            p = V((s * 0.503, 0.033, -0.843 - i * 0.712))
            m.arc("bronze", p, 0.089, 0.017, n=Y, sides=6, seg=12)
            m.rod("black", p - Y * 0.032, p, 0.081, 10)
    return m


def suit(m, s, z):
    # Empty pressure suit, suspended on a hanger, with a recessed smoked visor.
    def at(dx, y, d=0):
        return V((s * (1.457 - d), y, z + dx))

    c = at(0, 1.787)
    m.lens("enamel", c, 0.266, n=Y, depth=0.283, sides=20, rings=10)
    m.lens("glass", c - X * s * 0.156, 0.228, n=X, depth=0.171, sides=21, rings=12)
    m.arc("bronze", c - X * s * 0.201, 0.225, 0.025, n=X, seg=26, sides=7)
    m.arc("pilot", c - X * s * 0.232, 0.207, 0.012, n=X, start=0.75, end=2.15, seg=12, sides=6)
    m.arc("oil", at(0, 1.553), 0.216, 0.061, n=Y, seg=17, sides=6)
    m.sweep(
        "canvas",
        [at(0, 0.802), at(0, 1.179), at(0, 1.425), at(0, 1.545)],
        0.268,
        0.201,
        axis=Z,
        exp=0.64,
        sides=12,
    )
    m.box("slate", at(0, 1.264, -0.212), (0.31, 0.734, 0.456), bevel=0.44)
    m.box("enamel", at(0, 1.332, 0.166), (0.212, 0.39, 0.419), bevel=0.45)
    bank(m, at(0, 1.347, 0.286), 0.287, 0.188, 4, 2, x=Z * s)
    m.box("oil", at(0, 0.947), (0.438, 0.104, 0.587), bevel=0.21)
    for j in (-1, 1):
        m.lens("shell", at(j * 0.32, 1.402), 0.164, depth=0.151, sides=12, rings=6)
        m.sweep(
            "linen",
            [
                at(j * 0.316, 1.405),
                at(j * 0.454, 1.136),
                at(j * 0.424, 0.938, 0.087),
                at(j * 0.415, 0.847, 0.103),
            ],
            0.115,
            sides=10,
        )
        m.lens("rubber", at(j * 0.402, 0.764, 0.11), 0.108, n=Y, depth=0.174, sides=11, rings=5)
        m.rod("bronze", at(j * 0.426, 0.853, 0.108), at(j * 0.423, 0.916, 0.097), 0.127, 10)
        m.rod("canvas", at(j * 0.134, 0.939), at(j * 0.149, 0.284), 0.128, 10)
        m.box("oil", at(j * 0.156, 0.22, 0.054), (0.389, 0.209, 0.244), bevel=0.41)
        for k in range(4):
            q = at(j * 0.151, 0.428 + k * 0.039)
            m.rod("iron", q, q + Y * 0.023, 0.139, 10)
        pipe(
            m,
            "oil",
            [
                at(j * 0.25, 1.452),
                at(j * 0.271, 1.047, 0.33),
                at(j * 0.28, 0.85, 0.294),
                at(j * 0.262, 0.881, -0.13),
            ],
            0.04,
            bands=(0.25, 0.78),
        )


def airlock():
    m = Bay("airlock")
    room_shell(m)
    # The outboard pressure boundary is sealed in flight. An inter-room sensor
    # can never actuate the clamps or move this plug.
    c = V((0, 1.326, -3.548))
    m.rod("keel", c - Z * 0.326, c + Z * 0.034, 1.234, 32)
    m.rod("iron", c, c + Z * 0.085, 0.963, 32)
    for mat, r, w, h in [
        ("shell", 1.183, 0.125, 0.08),
        ("bronze", 1.046, 0.066, 0.152),
        ("signal", 0.993, 0.021, 0.171),
        ("oil", 0.886, 0.054, 0.101),
        ("slate", 0.671, 0.136, 0.144),
        ("iron", 0.481, 0.076, 0.158),
    ]:
        m.arc(mat, c + Z * h, r, w, n=Z, seg=32, sides=7, exp=0.56)
    for k in range(12):
        a = k * pi / 6
        d, t = angle(a), angle(a + pi / 2)
        p = c + d * 1.161 + Z * 0.193
        m.box("safety" if k % 3 == 0 else "iron", p, (0.236, 0.241, 0.256), x=d, y=t, bevel=0.35)
        m.rod("oil", p, p + Z * 0.172, 0.071, 7)
        m.rod("bronze", p + Z * 0.134, p + Z * 0.188, 0.041, 6)
        if k % 2 == 0:
            m.rod("black", c + Z * 0.152 + d * 0.281, c + Z * 0.16 + d * 0.873, 0.046, 7)
    wheel(m, c + Z * 0.244, 0.284)
    m.rod("bronze", c, c + Z * 0.267, 0.106, 14)
    m.mark("hazard", "SEALED", c + Z * 0.301 - Y * 0.584, 0.593, 0.202, Z.cross(-Y), Y)
    plate(m, "black", c + Z * 0.267 - Y * 0.584, 0.671, 0.259, 0.067, 0.043)
    m.block("vacuum hatch", 0, -3.472, 2.533, 0.787)
    for s in (-1, 1):
        p = V((s * 1.56, 0, -2.73))
        canister(m, p + Y * 1.06, 0.252, 1.96, "shell", light="signal")
        m.block("air bottle", p.x, p.z, 0.649, 0.832)
        for j in range(2):
            x = s * (1.513 - 0.17 * j)
            pipe(
                m,
                "bronze" if j else "iron",
                [
                    (x, 2.03, -2.714),
                    (x, 2.288, -2.994),
                    (x, 2.311, -3.328),
                    (x, 1.66, -3.421),
                    (s * 1.11, 1.667, -3.564),
                ],
                0.061,
                bands=(0.11, 0.67),
            )
    for z in (-0.996, -2.027):
        suit(m, -1, z)
    m.block("suit hangers", -1.39, -1.476, 1.012, 2.113)
    fixture(m, (-1.126, 2.234, -1.502), 1.661, "warm", x=-Z)
    m.lamp((-0.947, 1.891, -1.378), 1.54, 2.142, "#ecbe96")
    screen(m, (1.427, 1.617, -1.674), 0.95, 0.521, "PRESSURE", "telemetry", Z, color="#ffc778")
    bank(m, (1.374, 1.077, -1.647), 0.973, 0.315, 7, 3, x=Z)
    for i in range(2):
        locker(m, (1.371, 0.551, -0.911 - i * 0.803), 0.76, 0.737, x=Z, label="EVA", vents=False)
        pipe(
            m,
            "oxide" if i else "iron",
            [
                (1.504, 0.607, -0.724 - i * 0.198),
                (1.571, 1.972, -0.724 - i * 0.198),
                (1.211, 2.183, -1.261 - i * 0.201),
                (1.326, 2.613, -1.947 - i * 0.211),
            ],
            0.034 + 0.023 * i,
        )
    m.block("air controls", 1.509, -1.448, 0.741, 1.832)
    m.lamp((0.62, 1.752, -2.754), 1.83, 2.451, "#ff915c")
    hatch_floor(m, (0, 0, -1.843), 0.721)
    return m
