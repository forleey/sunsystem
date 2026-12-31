"""Port and starboard living spaces. Furnishings built in each bay's own frame."""

from fitout import *


def cloth(m, p, size, mat="linen", seed=2):
    # Rounded edges and uneven stitched channels across a padded roll.
    c = vec(p)
    w, h, d = size
    rows = []
    for i in range(29):
        t = i / 28

        def sample(j):
            a = tau * j / 20
            x = math.copysign(abs(cos(a)) ** 0.44, cos(a))
            y = math.copysign(abs(sin(a)) ** 0.48, sin(a))
            crease = 0.83 + 0.14 * abs(sin(t * 26 + x + seed)) ** 0.4 + 0.055 * sin(19 * x + t * 21)
            bulge = (0.11 + sin(t * pi) * 0.89) ** 0.24
            return (
                c
                + X * (x * w * 0.5 * (0.89 + 0.11 * bulge) + 0.015 * sin(t * 17 + seed))
                + Y * (y * h * 0.5 * bulge * crease)
                + Z * d * (t - 0.5)
            )

        rows.append([sample(j) for j in range(20)])
    m.skin(mat, rows)


def mug(m, p, mat="enamel", r=0.052):
    c = vec(p)
    m.rod(mat, c, c + Y * r * 2.14, r, 14)
    m.rod("black", c + Y * r * 2.12, c + Y * r * 2.152, r * 0.88, 14)
    m.arc("edge", c + Y * r * 2.142, r * 0.959, r * 0.062, n=Y, seg=14, sides=5)
    m.arc(mat, c + X * r + Y * r * 1.11, r * 0.698, r * 0.142, n=Z, start=-pi / 2, end=pi / 2, seg=9, sides=6)


def sleeping():
    m = Bay("sleeping")
    room_shell(m)
    # Two curtained berths with handholds, read lights and individual fans.
    m.block("bunk frame", -1.286, -1.925, 1.308, 2.91)
    for y in (0.222, 1.327, 2.442):
        c = V((-1.279, y, -1.918))
        plate(m, "iron", c, 2.716, 1.174, 0.128, 0.196, 0.028, x=Z, y=X)
        panel(m, c + X * 0.58, 2.351, 0.123, "slate", x=Z, bolts=False, cut=0.021)
        for z in (-0.817, -2.989):
            m.box("oxide", (-0.687, y, z), (0.128, 0.18, 0.163), bevel=0.38)
    for i in range(2):
        h = 0.224 + 1.105 * i
        for z in (-3.223, -0.622):
            m.box("slate", (-1.304, h + 0.56, z), (1.098, 1.024, 0.132), bevel=0.61)
            m.box("oil", (-0.73, h + 0.544, z), (0.138, 1.178, 0.182), bevel=0.45)
            m.rod("bronze", (-0.713, h + 0.076, z), (-0.713, h + 1.026, z), 0.053, 8)
        plate(m, "rubber", (-1.307, h + 0.142, -1.94), 0.976, 2.368, 0.157, 0.144, 0.061, x=X, y=-Z)
        cloth(m, (-1.314, h + 0.219, -1.944), (0.937, 0.119, 2.271), "linen", i)
        cloth(m, (-1.314, h + 0.321, -2.784), (0.846, 0.187, 0.517), "linen", i + 2)
        cloth(m, (-1.251, h + 0.317, -1.663), (0.974, 0.164, 1.489), "canvas" if i else "hide", i + 4)
        cloth(m, (-1.245, h + 0.397, -2.26), (0.981, 0.113, 0.23), "hide" if i else "canvas", i + 7)
        fixture(m, (-1.13, h + 0.883, -3.126), 0.472, "warm", guards=False)
        grille(m, (-1.739, h + 0.51, -2.63), 0.576, 0.36, 6, x=Z)
        m.lamp((-0.99, h + 0.722, -2.761), 0.63, 1.739, "#ffaa58")
        m.mark("stencil", "Q 0" + str(i + 1), (-0.603, h, -1.763), 0.32, 0.082, -Z)
        pipe(
            m,
            "iron",
            [
                (-0.761, h + 0.07, -2.85),
                (-0.67, h + 0.277, -2.85),
                (-0.65, h + 0.312, -2.47),
                (-0.65, h + 0.267, -2.173),
                (-0.689, h + 0.082, -2.157),
            ],
            0.031,
            trim="bronze",
        )
        # Gathered blackout curtain against the foot of each bunk.
        for k in range(11 if i else 6):
            z = -0.767 - k * 0.063
            material = "canvas" if k % 2 else "oil"
            x = -0.723 + 0.018 * sin(k * 19)
            m.sweep(
                material,
                [
                    (x, h + 0.08, z),
                    (x - 0.13, h + 0.36, z - 0.059),
                    (x - 0.032, h + 0.71, z - 0.088),
                    (x, h + 0.993, z - 0.105),
                ],
                0.048,
                0.036,
                sides=6,
            )
    for k in range(2):
        z = -0.53 - 0.37 * k
        m.rod("iron", (-0.569, 0.008, z), (-0.569, 2.46, z), 0.032, 8)
    for k in range(7):
        m.rod("bronze", (-0.569, 0.296 + 0.326 * k, -0.53), (-0.569, 0.296 + 0.326 * k, -0.9), 0.032)
    m.block("bunk ladder", -0.568, -0.723, 0.08, 0.472)
    # A lit journal tray with folded papers and a real cup.
    for i in range(2):
        locker(
            m,
            (1.261, 1.253, -0.76 - 0.637 * i),
            0.631,
            2.21,
            mat="slate" if i else "iron",
            x=Z,
            label="Q0" + str(i + 1),
        )
    m.block("wardrobe", 1.559, -1.077, 0.793, 1.336)
    m.box("keel", (1.671, 0.481, -2.53), (0.52, 0.937, 1.535), bevel=0.26)
    plate(m, "bronze", (1.465, 0.926, -2.536), 1.662, 0.789, 0.074, 0.142, x=Z, y=X)
    m.block("writing desk", 1.439, -2.566, 0.81, 1.67)
    screen(
        m,
        (1.576, 1.342, -2.571),
        0.854,
        0.456,
        "DECK PLAN   /   02",
        "deck",
        x=Z,
        y=(Y + X * 0.13).normalized(),
    )
    fixture(m, (1.693, 1.883, -2.553), 0.913, "warm", x=Z)
    m.lamp((1.31, 1.647, -2.634), 1.049, 2.42, "#ffb566")
    bank(m, (1.283, 0.983, -2.548), 0.606, 0.249, 9, 3, x=Z, y=X)
    mug(m, (1.306, 0.96, -3.117), "iron")
    for j in range(4):
        m.box(
            "canvas" if j % 2 else "linen",
            (1.354, 0.973 + j * 0.031, -1.99),
            (0.296, 0.03, 0.215),
            x=angle(0.13 * j, X, Z),
            bevel=0.25,
        )
    for h, r in [(0.074, 0.27), (0.406, 0.097), (0.632, 0.261)]:
        m.rod("keel", (0.819, 0.026, -2.544), (0.819, h, -2.544), r if h < 0.5 else 0.076)
    m.lens("hide", (0.819, 0.604, -2.544), 0.268, n=Y, depth=0.092, sides=16, rings=6)
    m.block("desk stool", 0.819, -2.544, 0.491, 0.491, 0.698)
    for j in range(3):
        locker(m, (-0.52 + j * 0.616, 0.515, -3.487), 0.594, 0.924, label="0" + str(j + 1), vents=False)
    m.block("window stowage", 0, -3.634, 2.18, 0.52)
    return m


def sink(m, c, r, x=X):
    # Flared bowl, annular lip, two hot/cold handles, gooseneck mixer.
    p = vec(c)
    n = x.cross(Y)
    m.rod("enamel", p - Y * 0.097, p + Y * 0.049, r, 24)
    m.rod("oil", p + Y * 0.048, p + Y * 0.055, r * 0.876, 24)
    m.arc("edge", p + Y * 0.051, r * 0.92, 0.028, n=Y, seg=24, sides=6)
    m.arc("iron", p + Y * 0.056, r * 0.552, 0.013, n=Y, seg=18, sides=5)
    q = p - n * (r + 0.013)
    pipe(
        m,
        "edge",
        [q, q + Y * 0.224, q + Y * 0.347 + n * 0.073, q + Y * 0.37 + n * 0.203, q + Y * 0.29 + n * 0.254],
        0.024,
        sides=9,
    )
    for s in (-1, 1):
        a = q + x * s * 0.171
        m.rod("shell", a, a + Y * 0.075, 0.043, 9)
        m.rod("signal" if s < 0 else "pilot", a + Y * 0.069, a + Y * 0.084, 0.032, 10)


def galley():
    m = Bay("galley")
    room_shell(m)
    # The mess wraps around a single-pedestal table under the side viewport.
    panel(m, (0, 0.596, -3.583), 2.64, 0.934, "iron")
    for k in range(5):
        x = -0.44 + k * 0.352
        m.box("hide", (x, 0.806, -3.5), (0.376, 0.589, 0.204), bevel=0.699)
    for k in range(4):
        m.box("hide", (1.539, 0.758, -3.253 + k * 0.418), (0.323, 0.623, 0.421), bevel=0.5)
    plate(m, "iron", (0.403, 0.31, -3.254), 2.328, 0.731, 0.511, 0.18, 0.047, x=X, y=-Z)
    plate(m, "hide", (0.403, 0.568, -3.176), 2.279, 0.637, 0.186, 0.155, 0.06, x=X, y=-Z)
    plate(m, "keel", (1.363, 0.304, -2.254), 0.783, 1.734, 0.52, 0.156, 0.051, x=X, y=-Z)
    plate(m, "hide", (1.328, 0.564, -2.254), 0.66, 1.717, 0.202, 0.143, 0.069, x=X, y=-Z)
    m.block("booth", 0.41, -3.335, 2.444, 0.947)
    m.block("bench", 1.374, -2.344, 0.824, 2.044)
    c = V((0.358, 0, -2.253))
    m.rod("oil", c, c + Y * 0.188, 0.339, 14)
    m.rod("bronze", c + Y * 0.072, c + Y * 0.801, 0.102, 12)
    for y, w, d, h, ma in [
        (0.784, 1.084, 0.793, 0.142, "iron"),
        (0.86, 1.173, 0.826, 0.083, "enamel"),
        (0.914, 1.033, 0.695, 0.032, "slate"),
    ]:
        plate(m, ma, c + Y * y, w, d, h, 0.201, x=X, y=-Z)
    m.block("mess table", c.x, c.z, 1.189, 0.86, 0.948)
    mug(m, c + V((0.36, 0.932, -0.101)), r=0.067)
    mug(m, c + V((-0.374, 0.932, 0.194)), "oxide")
    for j in range(3):
        p = c + V((-0.177, 0.94 + j * 0.018, -0.089))
        m.rod("enamel", p, p + Y * 0.016, 0.133 + j * 0.013, 15)
        m.arc("edge", p + Y * 0.022, 0.128 + j * 0.013, 0.013, n=Y, seg=14, sides=5)
    m.rod("bronze", (0.418, 2.812, -2.187), (0.418, 2.17, -2.187), 0.029)
    m.lens("oxide", (0.418, 2.218, -2.187), 0.208, n=Y, depth=0.184, sides=15, rings=5)
    m.rod("warm", (0.418, 2.099, -2.187), (0.418, 2.017, -2.187), 0.144, 14)
    m.lamp((0.418, 1.831, -2.187), 0.992, 2.122, "#ffb264")
    # Hot plates, under-counter cold stores, overhead pantry and extraction hood.
    plate(m, "slate", (-1.417, 0.467, -1.992), 0.87, 2.96, 0.921, 0.136, 0.043, x=X, y=-Z)
    plate(m, "iron", (-1.39, 0.955, -2.003), 0.906, 3.031, 0.096, 0.112, 0.032, x=X, y=-Z)
    m.block("galley unit", -1.423, -2.03, 1.088, 3.077)
    for j in range(4):
        z = -0.923 - j * 0.719
        locker(m, (-0.94, 0.483, z), 0.706, 0.782, x=-Z, mat="iron" if j % 2 else "slate", vents=False)
        locker(
            m,
            (-1.318, 2.142, z),
            0.706,
            0.642,
            x=-Z,
            label=["02", "03", "04", "05"][j],
            mat="enamel",
            vents=False,
        )
    sink(m, (-1.361, 1.009, -2.893), 0.26, -Z)
    for j in range(2):
        q = V((-1.41, 1.014, -1.812 - j * 0.453))
        m.rod("black", q, q + Y * 0.011, 0.198, 16)
        for r in (0.081, 0.132, 0.18):
            m.arc("signal" if j == 0 else "iron", q + Y * 0.011, r, 0.012, n=Y, sides=5, seg=17)
    m.rod("shell", (-1.409, 1.032, -1.818), (-1.409, 1.156, -1.818), 0.135, 16)
    m.rod("black", (-1.409, 1.114, -1.818), (-1.064, 1.143, -1.675), 0.027)
    m.box("black", (-1.508, 1.368, -0.978), (0.542, 0.696, 0.626), bevel=0.45)
    screen(m, (-1.206, 1.589, -0.981), 0.354, 0.121, "BREW", "signal", x=-Z, color="#ffbb69")
    m.rod("edge", (-1.177, 1.454, -0.912), (-1.177, 1.282, -0.912), 0.036)
    mug(m, (-1.176, 1.006, -0.912), "enamel", 0.07)
    fixture(m, (-1.392, 1.778, -2.218), 1.554, "warm", x=-Z)
    m.lamp((-1.123, 1.575, -2.136), 0.926, 2.31, "#ffb469")
    for i in range(2):
        locker(m, (1.24, 1.251, -0.702 - 0.597 * i), 0.565, 2.11, mat="iron", x=Z, label="COLD")
    m.block("cold store", 1.509, -0.942, 0.726, 1.248)
    return m


def wash():
    m = Bay("wash")
    room_shell(m)
    # Ribbed shower tray, nozzle tree and hose, with a half-height splash return.
    p = V((-0.922, 0, -2.811))
    plate(m, "enamel", p + Y * 0.05, 1.541, 1.577, 0.096, 0.242, 0.038, x=X, y=-Z)
    m.solid("shower tray", -1.69, -0.15, -3.593, -2.018, 0.091)
    for j in range(11):
        m.box("iron", p + X * (j - 5) * 0.121 + Y * 0.097, (0.034, 0.012, 1.223), bevel=0)
    m.rod("oil", p + Y * 0.096, p + Y * 0.114, 0.139, 18)
    for i in (-1, 0, 1):
        m.box("iron", p + Y * 0.115 + X * 0.063 * i, (0.024, 0.012, 0.193), bevel=0)
    for k in range(4):
        panel(m, (-0.954, 0.423 + k * 0.637, -3.68), 1.643, 0.621, "enamel", cut=0.048)
    for j in range(2):
        pipe(
            m,
            ["bronze", "edge"][j],
            [
                (-1.215 + j * 0.56, 0, -3.57),
                (-1.215 + j * 0.56, 1.27, -3.582),
                (-1.215 + j * 0.56, 1.83, -3.56),
                (-1.111 + j * 0.38, 2.128, -3.44),
                (-1 + j * 0.17, 2.269, -3.001),
            ],
            0.04,
            bands=(0.12, 0.37, 0.81),
        )
    m.rod("iron", (-0.923, 2.245, -2.93), (-0.923, 2.362, -2.93), 0.259, 20)
    m.rod("black", (-0.923, 2.212, -2.93), (-0.923, 2.248, -2.93), 0.234, 20)
    for j in range(17):
        q = V((-0.923, 2.222, -2.93)) + angle(tau * j / 17, X, Z) * 0.176
        m.rod("edge", q, q - Y * 0.022, 0.016, 5)
    plate(m, "oil", (-0.935, 1.267, -3.536), 0.808, 0.282, 0.09, 0.058)
    for i in (-1, 1):
        wheel(m, (-0.935 + i * 0.234, 1.269, -3.378), 0.103)
    pipe(
        m,
        "iron",
        [
            (-0.913, 1.21, -3.467),
            (-0.791, 0.667, -3.316),
            (-0.427, 0.406, -3.319),
            (-0.302, 1.032, -3.421),
            (-0.357, 1.69, -3.471),
        ],
        0.019,
        bands=(0.3, 0.46, 0.52),
    )
    m.rod("shell", (-0.352, 1.64, -3.467), (-0.352, 1.851, -3.427), 0.047)
    m.lens("enamel", (-0.352, 1.854, -3.427), 0.085, depth=0.048, sides=12, rings=4)
    panel(m, (-0.014, 0.64, -2.889), 1.641, 1.192, "enamel", x=Z)
    m.block("shower divider", -0.029, -2.899, 0.167, 1.672)
    plate(m, "pool", (-0.044, 1.764, -2.9), 1.514, 1.117, 0.059, 0.182, x=Z)
    for z in (-3.587, -2.2):
        m.rod("bronze", (-0.049, 0.021, z), (-0.049, 2.291, z), 0.036, 9)
    fixture(m, (-0.8, 2.532, -3.471), 1.238, "milk")
    m.lamp((-0.823, 2.25, -2.782), 1.172, 2.337, "#8acbd3")
    # Marine head with a vacuum valve, hinged lid, foot braces and tissue pack.
    for x in (0.475, 1.303):
        locker(m, (x, 1.942, -3.442), 0.779, 0.92, vents=False)
    c = V((0.878, 0, -2.949))
    m.box("iron", c - Z * 0.441 + Y * 0.55, (0.791, 1.046, 0.368), bevel=0.31)
    m.box("shell", c + Y * 0.233, (0.464, 0.393, 0.516), bevel=0.55)
    m.lens("enamel", c + Y * 0.426, 0.344, n=Y, depth=0.238, sides=26, rings=7)
    m.rod("oil", c + Y * 0.591, c + Y * 0.682, 0.213, 22)
    m.arc("enamel", c + Y * 0.671, 0.281, 0.077, 0.045, n=Y, seg=28, sides=8)
    m.lens("enamel", c + Y * 1.004 - Z * 0.294, 0.332, n=Z, depth=0.054, sides=22, rings=5)
    for s in (-1, 1):
        m.box("iron", c + X * s * 0.322 + Y * 0.119 + Z * 0.229, (0.155, 0.071, 0.414), bevel=0.39)
        pipe(
            m,
            "bronze",
            [
                c + X * s * 0.396 - Z * 0.455 + Y * 0.739,
                c + X * s * 0.42 + Y * 0.839,
                c + X * s * 0.441 + Y * 0.731 + Z * 0.318,
            ],
            0.032,
        )
    m.block("marine toilet", 0.896, -3.157, 1.071, 1.322)
    m.rod("linen", (1.592, 0.866, -2.762), (1.592, 0.866, -2.542), 0.104, 16)
    m.rod("iron", (1.592, 0.866, -2.82), (1.592, 0.866, -2.493), 0.024, 8)
    # Basin and inset mirror. Separate clean and waste risers.
    locker(m, (1.174, 0.484, -1.213), 1.308, 0.781, x=Z, vents=False)
    plate(m, "slate", (1.465, 0.949, -1.215), 0.812, 1.445, 0.123, 0.142, 0.027, x=X, y=-Z)
    sink(m, (1.424, 1.003, -1.193), 0.283, Z)
    panel(m, (1.701, 1.824, -1.318), 1.264, 1.124, "edge", x=Z)
    plate(m, "pool", (1.676, 1.824, -1.318), 1.143, 0.977, 0.076, 0.15, 0.02, x=Z)
    fixture(m, (1.559, 2.349, -1.315), 1.216, "milk", x=Z)
    m.lamp((1.243, 2.028, -1.299), 1.021, 2.537, "#c3f4ef")
    m.block("sink", 1.443, -1.245, 0.848, 1.552)
    # Towels on a heated ladder.
    for k in range(6):
        q = V((-1.642, 0.643 + k * 0.204, -1.181))
        m.rod("bronze", q - Z * 0.516, q + Z * 0.514, 0.025)
    for k in range(2):
        m.box(
            "linen" if k else "canvas", (-1.581, 1.25, -1.463 + k * 0.516), (0.093, 0.842, 0.486), bevel=0.49
        )
    m.block("towel rail", -1.669, -1.196, 0.311, 1.173)
    return m


def medical():
    m = Bay("medical")
    room_shell(m)
    # Trauma table, railings and separate tilted headrest.
    c = V((-0.499, 0, -2.123))
    for ma, w, d, y, h in [
        ("oil", 0.742, 1.546, 0.122, 0.215),
        ("slate", 0.611, 1.163, 0.433, 0.576),
        ("enamel", 0.949, 2.261, 0.758, 0.239),
        ("oil", 0.892, 2.16, 0.914, 0.089),
    ]:
        plate(m, ma, c + Y * y, w, d, h, 0.133, 0.032, x=X, y=-Z)
    m.block("trauma table", c.x, c.z, 1.299, 2.421)
    for j in range(5):
        m.box("pad", c + Y * 0.991 + Z * (0.815 - j * 0.331), (0.853, 0.162, 0.355), bevel=0.61)
    up = V((0, 0.57, -0.822)).normalized()
    plate(m, "iron", c + Y * 1.133 - Z * 0.804, 0.875, 0.641, 0.139, 0.131, x=X, y=up)
    plate(m, "linen", c + Y * 1.229 - Z * 0.746, 0.73, 0.549, 0.21, 0.139, 0.047, x=X, y=up)
    for s in (-1, 1):
        pipe(
            m,
            "edge",
            [
                c + X * s * 0.432 + Z * 0.781 + Y * 0.699,
                c + X * s * 0.556 + Z * 0.734 + Y * 1.129,
                c + X * s * 0.542 + Z * 0.221 + Y * 1.166,
                c + X * s * 0.523 - Z * 0.348 + Y * 1.126,
                c + X * s * 0.397 - Z * 0.451 + Y * 0.687,
            ],
            0.026,
            bands=(0.32, 0.41),
        )
        for j in range(2):
            p = c + Z * (0.567 - 0.866 * j) + X * s * 0.55 + Y * 0.74
            bank(m, p, 0.435, 0.162, 5, 2, x=-Z * s)
    m.box("oil", c + Y * 0.706 + Z * 1.162, (0.521, 0.228, 0.068), bevel=0.23)
    m.mark("stencil", "TRIAGE", c + Y * 0.705 + Z * 1.199, 0.38, 0.107)
    # Instrument arm on the ceiling. The articulated light looks down at the couch.
    nodes = [
        V(p)
        for p in [
            (-1.285, 2.821, -2.51),
            (-1.267, 2.44, -2.51),
            (-0.927, 2.253, -1.526),
            (-0.519, 2.242, -1.796),
        ]
    ]
    for j, a in enumerate(nodes):
        m.lens("iron", a, 0.133, sides=14, rings=6)
        if j:
            b = nodes[j - 1]
            m.sweep("enamel", [a, b], 0.091, 0.071, exp=0.42, sides=8)
            m.rod("bronze", a + Z * 0.088, b + Z * 0.088, 0.022)
    p = nodes[-1]
    n = V((0.193, -0.973, -0.128)).normalized()
    u, v, _ = basis(n)
    m.rod("enamel", p - n * 0.083, p + n * 0.149, 0.361, 22)
    m.rod("oil", p + n * 0.144, p + n * 0.159, 0.327, 22)
    for i in range(7):
        q = p + n * 0.163 + (angle(i * tau / 7, u, v) * 0.218)
        m.lens("milk", q, 0.061, n=n, depth=0.029, sides=12, rings=4)
    m.arc("edge", p + n * 0.207, 0.368, 0.018, n=n, seg=25, sides=6)
    m.lamp(p + n * 0.364, 0.919, 2.409, "#c6fcff")
    # Diagnostic screen and infusion bag on independent poles.
    p = V((-1.313, 0, -2.613))
    m.rod("edge", p - Z * 0.102, p - Z * 0.102 + Y * 1.901, 0.036)
    m.rod("iron", p - Z * 0.1 + Y * 1.35, p + Y * 1.35, 0.048)
    screen(m, p + Y * 1.714, 0.801, 0.499, "BIOMETRY", "ecg", color="#60ffc1")
    bank(m, p + Y * 1.346, 0.639, 0.183, 8, 2)
    m.block("diagnostic pole", p.x, p.z, 0.81, 0.31)
    p = V((0.362, 0, -3.01))
    m.rod("edge", p, p + Y * 2.31, 0.023)
    m.rod("iron", p + Y * 2.294 - X * 0.141, p + Y * 2.294 + X * 0.241, 0.021)
    m.box("enamel", p + Y * 2.075 + X * 0.132, (0.196, 0.393, 0.102), bevel=0.54)
    m.box("pool", p + Y * 1.979 + X * 0.132, (0.205, 0.149, 0.111), bevel=0.35)
    pipe(
        m,
        "bronze",
        [
            p + Y * 1.862 + X * 0.121,
            p + Y * 1.164 + X * 0.041,
            p + Y * 0.95 - Z * 0.011 - X * 0.134,
            c + Y * 0.962 + X * 0.344 - Z * 0.415,
        ],
        0.012,
    )
    m.block("infusion pole", p.x, p.z, 0.16, 0.187)
    for k in range(3):
        x = (k - 1) * 1.071
        panel(m, (x, 1.351, -3.659), 1.058, 2.431, "slate")
        if k == 1:
            for dx, dy in [(0.126, 0.522), (0.522, 0.126)]:
                m.box("enamel", (x, 1.938, -3.622), (dx, dy, 0.039), bevel=0)
        else:
            locker(m, (x, 1.36, -3.456), 0.93, 1.935, mat="enamel", label="MED")
    m.block("wall stores", 0, -3.57, 3.494, 0.435)
    fixture(m, (0.237, 2.563, -3.294), 1.213, "milk")
    m.lamp((0.523, 2.017, -3.187), 1.52, 2.43)
    for j in range(4):
        z = -0.847 - 0.663 * j
        locker(m, (1.282, 0.582, z), 0.626, 0.975, x=Z, mat="enamel", vents=False)
        p = V((1.587, 1.583, z))
        if j == 1:
            screen(m, p, 0.556, 0.407, "OXYGEN", "telemetry", Z)
        else:
            panel(m, p, 0.616, 0.801, "enamel", x=Z)
            m.box("oxide", p - X * 0.023, (0.044, 0.552, 0.211), bevel=0.177)
            m.box("oxide", p - X * 0.028, (0.054, 0.189, 0.526), bevel=0.177)
    m.box("iron", (1.477, 1.101, -1.873), (0.741, 0.097, 2.739), bevel=0.47)
    for j in range(5):
        canister(
            m,
            (1.343, 1.295, -1.898 + j * 0.176),
            0.071,
            0.273,
            "enamel",
            light="signal" if j % 2 else "pilot",
        )
    m.block("pharmacy", 1.483, -1.922, 0.787, 2.91)
    fixture(m, (1.357, 2.115, -1.944), 1.733, "milk", x=Z)
    m.lamp((1.179, 1.775, -1.567), 0.956, 2.321)
    for i in range(2):
        canister(m, (-1.569, 1.037, -0.746 - i * 0.546), 0.21, 1.827, "iron", light="pilot")
    m.block("breathing gas", -1.54, -1.01, 0.53, 1.133)
    return m
