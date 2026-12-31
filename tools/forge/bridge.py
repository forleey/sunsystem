"""Vesper flight deck. The navigation table, comms rack and flight controls."""

from fitout import *


def seat(m):
    # A crash couch on two shear mounts. Leave a gap behind the shoulder shell
    # so that both harness feeds can roll up into their separate retractors.
    x, _, z = PLAN["pilot"]["eye"]
    p = V((x, 0, z))

    def at(dx, h, d):
        return p + X * dx + Y * h + Z * d

    for ma, r, y, y2 in [
        ("oil", 0.528, 0.014, 0.08),
        ("bronze", 0.45, 0.08, 0.132),
        ("keel", 0.404, 0.126, 0.196),
        ("shell", 0.213, 0.16, 0.44),
        ("iron", 0.29, 0.37, 0.456),
    ]:
        m.rod(ma, at(0, y, 0), at(0, y2, 0), r, 22)
    for j in range(7):
        m.arc("oil", at(0, 0.217 + j * 0.027, 0), 0.241, 0.014, n=Y, seg=16, sides=5)
    plate(m, "slate", at(0, 0.434, 0), 0.785, 0.842, 0.12, 0.126, 0.038, x=X, y=-Z)
    m.box("hide", at(0, 0.548, 0.005), (0.636, 0.163, 0.707), bevel=0.73)
    m.box("rubber", at(0, 0.476, -0.347), (0.526, 0.181, 0.109), bevel=0.47)
    lean = V((0, 1, 0.142)).normalized()
    plate(m, "iron", at(0, 0.997, 0.349), 0.734, 1.126, 0.162, 0.142, 0.045, x=X, y=lean)
    panel(m, at(0, 1, 0.461), 0.594, 0.839, "keel", y=lean)
    grille(m, at(0, 0.842, 0.466), 0.368, 0.203, 6, y=lean)
    m.mark("stencil", "V   01", at(0, 1.175, 0.497), 0.372, 0.136, X, lean)
    for i in range(7):
        m.box(
            "hide",
            at(0, 0.664 + i * 0.112, 0.189 + i * 0.0159),
            (0.61, 0.127, 0.163),
            x=X,
            y=lean,
            bevel=0.47,
        )
    for s in (-1, 1):
        m.sweep(
            "shell",
            [
                at(s * 0.299, 0.42, -0.15),
                at(s * 0.378, 0.692, 0.24),
                at(s * 0.413, 1.24, 0.369),
                at(s * 0.341, 1.46, 0.363),
                at(s * 0.215, 1.491, 0.271),
            ],
            0.067,
            0.122,
            axis=X,
            sides=8,
            exp=0.5,
        )
        p0 = at(s * 0.145, 1.35, 0.442)
        pipe(
            m,
            "copper",
            [at(s * 0.236, 0.565, 0.437), at(s * 0.326, 0.69, 0.519), at(s * 0.322, 1.23, 0.588), p0],
            0.032,
            bands=(0.19, 0.35, 0.77),
        )
        m.rod("bronze", p0, p0 + Y * 0.211, 0.032)
        m.sweep(
            "canvas",
            [
                at(s * 0.29, 0.534, 0.104),
                at(s * 0.233, 0.72, 0.07),
                at(s * 0.161, 1.371, 0.141),
                at(s * 0.192, 1.44, 0.281),
                at(s * 0.217, 1.332, 0.47),
            ],
            0.047,
            0.018,
            axis=X,
            sides=7,
            exp=0.43,
        )
        m.box("safety", at(s * 0.238, 0.73, 0.073), (0.103, 0.091, 0.057), bevel=0.21)
        m.rod("iron", at(s * 0.36, 0.45, 0), at(s * 0.474, 0.765, 0.06), 0.058)
        m.box("oil", at(s * 0.46, 0.757, -0.154), (0.208, 0.18, 0.634), bevel=0.44)
        m.box("hide", at(s * 0.46, 0.861, -0.066), (0.184, 0.072, 0.31), bevel=0.39)
        a = at(s * 0.46, 0.864, -0.339)
        m.rod("bronze", a, a + Y * 0.073, 0.061)
        m.rod("black", a + Y * 0.067, a + Y * 0.203 + Z * 0.048, 0.048)
        m.lens("iron", a + Y * 0.2 + Z * 0.049, 0.071, n=Y, depth=0.045, sides=10, rings=4)
        m.lens("signal", a + Y * 0.247 + Z * 0.056, 0.025, n=Y, depth=0.013, sides=8, rings=3)
    m.box("hide", at(0, 1.532, 0.335), (0.509, 0.265, 0.209), bevel=0.59)
    m.box("black", at(0, 1.557, 0.437), (0.38, 0.14, 0.08), bevel=0.47)
    m.box("pilot", at(0, 1.557, 0.481), (0.224, 0.016, 0.013), bevel=0)
    m.block("pilot seat", x, z, 0.987, 1.03)


def helm(m):
    # The top of the flight display is just below the pilot's forward sightline.
    p = V((0, 0, -4.113))
    m.box("oil", p + Y * 0.46, (3.03, 0.898, 0.81), bevel=0.45)
    m.box("slate", p + Y * 0.746, (3.253, 0.262, 0.916), bevel=0.39)
    m.block("flight console", 0, -4.127, 3.33, 1.206)
    up = V((0, 0.52, -0.854)).normalized()
    n = X.cross(up)
    for s in (-1, 1):
        pc = V((s * 0.97, 0.398, -3.627))
        grille(m, pc, 0.64, 0.264, 6)
        for i in range(4):
            pipe(
                m,
                ["oil", "bronze", "iron", "oil"][i],
                [
                    (s * (0.91 + i * 0.087), 0.65, -3.768),
                    (s * (0.95 + i * 0.089), 0.512, -3.489),
                    (s * (0.99 + i * 0.1), 0.139, -3.511),
                    (s * (1 + i * 0.09), -0.02, -3.716),
                ],
                0.042,
                bands=(0.2, 0.8),
            )
        screen(
            m,
            p + X * s * 0.887 + Y * 0.957 + Z * 0.062,
            0.65,
            0.369,
            "VECTOR" if s < 0 else "THRUST",
            "scope" if s < 0 else "telemetry",
            y=up,
            color="#75dec9" if s < 0 else "#ffac5d",
        )
        bank(m, p + X * s * 1.391 + Y * 0.927 + Z * 0.095, 0.257, 0.408, 4, 5, y=up)
        bank(m, p + X * s * 0.793 + Y * 0.791 + Z * 0.399, 0.78, 0.188, 10, 2, y=up)
        m.box("bronze", p + X * s * 1.527 + Y * 0.762 + Z * 0.421, (0.113, 0.173, 0.298), bevel=0.41)
        m.box(
            "oil",
            p + X * s * 0.196 + Y * 0.251 + Z * 0.444,
            (0.221, 0.316, 0.153),
            x=X,
            y=V((0, 0.92, -0.38)),
            bevel=0.25,
        )
        for i in range(4):
            m.box(
                "iron",
                p + X * s * 0.196 + Y * (0.201 + 0.046 * i) + Z * (0.559 - 0.019 * i),
                (0.177, 0.021, 0.024),
                bevel=0,
            )
    screen(m, p + Y * 0.954 + Z * 0.084, 0.826, 0.458, "ATTITUDE", "horizon", y=up)
    bank(m, p + Y * 0.801 + Z * 0.42, 0.696, 0.144, 9, 2, y=up)
    m.lamp((0, 1.34, -3.841), 0.512, 2.82, "#72ead3")
    # Angled coaming. Each instrument face follows the corresponding window.
    for side in (-1, 1):
        a = V((side * 1.86, 0, -4.85))
        b = V((side * 3.9, 0, -2.7))
        x = (b - a).normalized() * side
        n = x.cross(Y)
        c = (a + b) / 2 + n * 0.484
        m.box("iron", c + Y * 0.457, (2.394, 0.897, 0.838), x=x, bevel=0.382)
        panel(m, c + Y * 0.865, 2.36, 0.895, "shell", x=x, y=-n)
        y = Y * 0.588 - n * 0.809
        screen(
            m,
            c + Y * 1.11 + n * 0.18,
            0.92,
            0.477,
            "COMMS" if side < 0 else "POWER",
            "signal" if side < 0 else "telemetry",
            x,
            y,
        )
        for i in (-1, 1):
            bank(m, c + Y * 1.057 + x * 0.862 * i, 0.494, 0.446, 6, 4, x=x, y=y)
        bank(m, c + Y * 0.905 + n * 0.417, 1.25, 0.183, 17, 2, x=x, y=-n)
        for i in range(13):
            q = c + x * ((i - 6) * 0.173)
            m.block("navigation station", q.x, q.z, 0.795, 0.796)
        for i in (-1, 1):
            p = c + x * i * 0.895 + Y * 0.462 + n * 0.466
            grille(m, p, 0.391, 0.462, 7, x=x)
        m.lamp(c + Y * 1.437 + n * 0.32, 0.72, 2, "#8edabf" if side < 0 else "#fdab65")


def chart(m):
    # Star plotter on a heavy, insulated cast base. Gimbals surround a star
    # and fine, inclined orbital lines in the open space above the projector.
    c = V((-2.68, 0, -1.51))
    m.block("chart table", c.x, c.z, 1.388, 1.388)
    for ma, r, y, h in [
        ("oil", 0.637, 0.02, 0.11),
        ("shell", 0.484, 0.109, 0.604),
        ("iron", 0.556, 0.48, 0.21),
        ("bronze", 0.61, 0.634, 0.092),
        ("iron", 0.688, 0.724, 0.129),
        ("glass", 0.578, 0.845, 0.034),
    ]:
        m.rod(ma, c + Y * y, c + Y * (y + h), r, 24)
    for i in range(16):
        a = tau * i / 16
        u = angle(a, X, Z)
        m.rod("bronze" if i % 2 else "oil", c + Y * 0.075 + u * 0.54, c + Y * 0.772 + u * 0.521, 0.044, 7)
        m.rod("pilot", c + Y * 0.867 + u * 0.594, c + Y * 0.867 + u * 0.654, 0.012, 5)
    for r in (0.08, 0.219, 0.43, 0.53):
        m.arc("pilot", c + Y * 0.884, r, 0.006, n=Y, seg=42, sides=4)
    center = c + Y * 1.32
    m.lens("ember", center, 0.067, n=Y, sides=14, rings=8)
    for i in range(4):
        normal = V((0.1 * sin(i * 3), 1, 0.2 + i * 0.11)).normalized()
        r = 0.173 + 0.119 * i
        m.arc("pilot", center, r, 0.004 if i != 2 else 0.006, n=normal, seg=57, sides=4)
        u, v, n = basis(normal)
        m.lens(
            ["warm", "pilot", "milk", "signal"][i],
            center + angle(0.77 + 2 * i, u, v) * r,
            0.024 + 0.004 * i,
            sides=10,
            rings=5,
        )
    m.lamp(center, 1.06, 2.46, "#5dfacf")
    # Communications receivers and cable bundles on the starboard side.
    center = V((3.29, 0, -1.38))
    for j in range(3):
        p = center + Z * (j - 1) * 0.661
        m.box("keel", p + Y * 0.503, (0.873, 0.999, 0.632), bevel=0.22)
        panel(m, p - X * 0.446 + Y * 0.518, 0.594, 0.862, "slate", x=Z)
        grille(m, p - X * 0.471 + Y * 0.39, 0.483, 0.426, 9, x=Z)
        bank(m, p - X * 0.492 + Y * 0.745, 0.462, 0.21, 5, 2, x=Z)
        screen(
            m,
            p - X * 0.22 + Y * 1.128,
            0.461,
            0.296,
            ["SCAN", "AUX", "LINK"][j],
            "signal",
            x=Z,
            y=(Y * 0.56 + X * 0.83).normalized(),
            color="#fcb068",
        )
    m.block("comms", 3.29, -1.38, 1.013, 2.002)
    m.lamp((2.78, 1.49, -1.38), 0.67, 1.81, "#ffab6a")


def cockpit():
    m = Bay("cockpit")
    room_shell(m, True)
    seat(m)
    helm(m)
    chart(m)
    c = V((0, m.h, -2.326))
    m.rod("black", c - Y * 0.095, c - Y * 0.013, 1.508, 32)
    for ma, r, d in [
        ("shell", 1.52, 0.105),
        ("bronze", 1.294, 0.07),
        ("oil", 1.062, 0.103),
        ("milk", 0.871, 0.031),
        ("keel", 0.744, 0.087),
        ("iron", 0.531, 0.052),
    ]:
        m.arc(ma, c - Y * 0.164, r, d, n=Y, seg=42, sides=7)
    for j in range(22):
        a = tau * j / 22
        u = angle(a, X, Z)
        p = c + u * 1.333 - Y * 0.163
        m.box("slate", p, (0.289, 0.204, 0.123), x=u, y=angle(a + pi / 2, X, Z), bevel=0.19)
        m.rod("iron", c - Y * 0.161 + u * 0.16, c - Y * 0.161 + u * 0.535, 0.036, 6)
    m.lamp(c - Y * 0.56, 5.437, 4.9, "#c4f8e9")
    for s in (-1, 1):
        for i in range(4):
            x = 0.81 + i * 0.211
            pipe(
                m,
                ["oil", "copper", "iron", "black"][i],
                [
                    (s * x, 2.426, 0.016),
                    (s * x, 2.82, -0.227),
                    (s * (1.72 + 0.165 * i), 2.96, -1.55),
                    (s * (1.73 + 0.17 * i), 2.918, -3.46),
                    (s * (1.17 + i * 0.135), 2.983, -4.79),
                ],
                0.072 + 0.009 * (i % 2),
                bands=(0.23, 0.42, 0.712, 0.88),
            )
        for i in range(3):
            p = V((s * (1.13 + i * 1.08), 0, -0.17))
            if i > 0:
                panel(m, p + Y * 1.435 - Z * 0.071, 1.02, 2.44, "keel", x=-X)
                grille(m, p + Y * 0.865 - Z * 0.107, 0.836, 0.56, 9, x=-X)
                if i == 1 and s == 1:
                    screen(m, p + Y * 1.56 - Z * 0.148, 0.84, 0.491, "DECK PLAN   /   01", "deck", x=-X)
                else:
                    bank(m, p + Y * 1.496 - Z * 0.107, 0.64, 0.324, 7, 3, x=-X)
                m.mark("stencil", "VESPER" if i == 1 else "COMMS", p + Y * 2.15 - Z * 0.11, 0.723, 0.194, -X)
            pipe(
                m,
                "bronze",
                [p, p + Y * 2.41, p + Y * 2.82 - Z * 0.196, p + Y * 3.07 - Z * 0.528],
                0.067,
                bands=(0.13, 0.32, 0.57, 0.69),
            )
        for j, (x, z) in enumerate([(3.9, -0.19), (3.9, -2.70), (1.86, -4.85)]):
            a = V((s * x, 0, z))
            inward = V((-s, 0.0, 0.68 if j else 0)).normalized()
            for n in range(3):
                p = a + inward * (0.069 * n + 0.079)
                pipe(
                    m,
                    ["iron", "bronze", "keel"][n],
                    [
                        p + Y * 0.092,
                        p + inward * 0.05 + Y * 1.16,
                        p + Y * 2.53,
                        p + inward * 0.211 + Y * 2.947,
                        p + inward * 0.819 + Y * 3.27,
                    ],
                    0.04 if n == 1 else 0.073,
                    bands=(0.31, 0.6, 0.714),
                )
            v = Y.cross(inward)
            fixture(m, a + inward * 0.308 + Y * 2.301, 0.421, "warm", x=Y, y=-v)
        fixture(m, (s * 2.43, 3.05, -1.88), 1.29, "warm", x=Z, y=-X)
        m.lamp((s * 2.31, 2.696, -1.68), 2.71, 3.17, "#ffc281")
        m.block("feed columns", s * 2.18, -0.156, 2.539, 0.436)
    hatch_floor(m, (0, 0, -1.226), 0.71)
    return m
