"""The central pressure gallery and a single instanced two-leaf hatch assembly."""

from fitout import *


def hatch(m):
    w, h = DOOR["width"] / 2, DOOR["height"]
    m.part = "portal"
    # A single casting, shown from both directions. Keep the actual door pockets
    # clear, from the sill to the motor box. The title plates go on the brows.
    for s in (-1, 1):
        for side in (-1, 1):
            v = Z * s
            p = X * side
            shroud = [p * (w + 0.138) + Y * y + v * 0.184 for y in (-0.04, 0.28, 1.84)]
            shroud.extend(
                (
                    p * (w + 0.117) + Y * 2.09 + v * 0.184,
                    p * (w - 0.098) + Y * 2.292 + v * 0.184,
                    p * 0.42 + Y * 2.334 + v * 0.184,
                    Y * 2.334 + v * 0.184,
                )
            )
            m.sweep("keel", shroud, 0.088, 0.154, axis=Z, sides=8, exp=0.4)
            m.sweep("shell", [q + v * 0.076 for q in shroud], 0.046, 0.118, axis=Z, sides=7, exp=0.45)
            m.sweep("bronze", [q + v * 0.116 - p * 0.083 for q in shroud[:-1]], 0.019, sides=6)
            m.sweep("oil", [q + v * 0.107 + p * 0.123 for q in shroud], 0.032, sides=6)
            for y in (0.34, 1.81):
                plate(m, "iron", p * (w + 0.139) + Y * y + v * 0.281, 0.244, 0.335, 0.112, 0.059)
                for dx in (-1, 1):
                    t = p * (w + 0.139 + 0.073 * dx) + Y * y + v * 0.325
                    m.rod("black", t, t + v * 0.026, 0.023, 6)
            t = p * (w + 0.155) + Y * 1.475 + v * 0.307
            m.box("oil", t, (0.135, 0.294, 0.092), bevel=0.25)
            m.box("pilot", t + v * 0.056, (0.056, 0.198, 0.024), bevel=0)
            m.box("safety", p * (w + 0.14) + Y * 0.746 + v * 0.313, (0.114, 0.302, 0.022), bevel=0)
            for i in range(3):
                m.box(
                    "oil", p * (w + 0.14) + Y * (0.645 + i * 0.096) + v * 0.326, (0.13, 0.032, 0.013), bevel=0
                )
        plate(m, "oil", (0, 2.383, s * 0.235), 1.64, 0.356, 0.17, 0.089)
        plate(m, "iron", (0, 2.388, s * 0.312), 1.446, 0.301, 0.056, 0.055)
        plate(m, "black", (0, 2.388, s * 0.34), 1.37, 0.26, 0.035, 0.043)
        m.box("milk", (0, 2.191, s * 0.235), (0.68, 0.035, 0.036), bevel=0)
    m.box("iron", (0, 0.004, 0), (1.63, 0.035, 0.47), bevel=0.41)
    for i in (-1, 1):
        m.box("black", (0, 0.023, 0.124 * i), (1.456, 0.012, 0.026), bevel=0)
    # The port leaf has two identical faces. Turn a second instance through
    # 180 degrees for the opposite side, retaining counter-wound edge bevels.
    m.part = "leaf"
    p = -X * w * 0.5
    m.box("oil", p + Y * h * 0.5, (w + 0.006, h + 0.028, 0.08), bevel=0)
    for s in (-1, 1):
        v = Z * s
        plate(m, "slate", p + Y * h * 0.5 + v * 0.047, w - 0.042, h - 0.061, 0.034, 0.093)
        for y, t in [(0.43, 0.727), (1.53, 1.02)]:
            plate(m, "iron", p + Y * y + v * 0.064, w - 0.141, t, 0.023, 0.131)
            plate(m, "keel", p + Y * y + v * 0.076, w - 0.212, t - 0.081, 0.014, 0.114)
            m.box("shell", p + Y * y + v * 0.081 + X * 0.149, (0.034, t * 0.66, 0.014), bevel=0)
        # Dovetailed locking bars. Both halves withdraw into deep wall pockets.
        plate(m, "oil", p + Y * 0.926 + v * 0.067, w - 0.087, 0.212, 0.036, 0.06)
        m.box("bronze", p + Y * 0.914 + v * 0.086, (w - 0.151, 0.057, 0.011), bevel=0)
        m.box(
            "shell",
            p + Y * (h / 2) + v * 0.062 + X * (w / 2 - 0.023),
            (0.033, h - 0.1, 0.037),
            bevel=0,
        )
        for j in range(3):
            m.box(
                "pilot",
                p + Y * 1.436 - X * (j * 0.068 - 0.056) + v * 0.084,
                (0.021, 0.117, 0.009),
                bevel=0,
            )
    m.part = "body"


def cabin():
    m = Bay("corridor")
    w, h, l = m.w, m.h, m.d * 0.5
    m.box("oil", (0, -0.107, 0), (w * 2 + 0.09, 0.161, l * 2 + 0.08), bevel=0)
    m.box("oil", (0, h + 0.07, 0), (w * 2 + 0.08, 0.17, l * 2 + 0.09), bevel=0)
    # The wall on the far side of each pocket is part of its room. This skin
    # stays in the gallery even with that room culled behind a closed hatch.
    a = DOOR["width"] * 0.5
    for room, spec in ROOMS.items():
        if room == "corridor":
            continue
        c, u, n = frame(room)
        c -= Y * FLOOR
        span = spec["width"] * 0.5 if abs(u.z) > 0.5 else w
        for side in (-1, 1):
            b = c + u * side * (a + span) * 0.5
            m.box("iron", b + Y * h * 0.5, (span - a + 0.002, h + 0.02, 0.27), x=u, bevel=0)
        dh = DOOR["height"]
        m.box("iron", c + Y * (h + dh) * 0.5, (2 * a, h - dh, 0.276), x=u, bevel=0)
        for j in (-1, 1):
            d = c + u * j * 1.21
            if span < 1.7:
                continue
            panel(m, d + n * 0.182 + Y * 1.45, 0.429, 2.21, "iron", x=u, bolts=False)
            # Armoured annunciator and control lamps at shoulder height.
            if j > 0:
                plate(m, "oil", d + n * 0.227 + Y * 1.419, 0.344, 0.737, 0.112, 0.065, x=u)
                m.mark("number", spec["code"], d + n * 0.286 + Y * 1.538, 0.262, 0.272, u, Y, spec["light"])
                bank(m, d + n * 0.292 + Y * 1.258, 0.281, 0.168, 4, 2, x=u)
                m.box("pilot", d + n * 0.297 + Y * 1.122, (0.225, 0.026, 0.016), x=u, bevel=0)
            else:
                grille(m, d + n * 0.195 + Y * 1.63, 0.361, 0.66, 9, x=u)
                m.rod("bronze", d + n * 0.237 + Y * 0.46, d + n * 0.237 + Y * 1.28, 0.053, 7)
                wheel(m, d + n * 0.293 + Y * 1.098, 0.131, n)
        for sign in (-1, 1):
            text = spec["code"] + "   " + spec["tag"].upper() if sign == 1 else "00   PASSAGE"
            m.mark(
                "door",
                text,
                c + n * sign * 0.361 + Y * 2.388,
                1.284,
                0.218,
                u * sign,
                Y,
                spec["light"] if sign == 1 else m.glow,
            )
    for s in (-1, 1):
        # Continuous return manifold. Slack wires cross the long runs at the couplings.
        for k, (ma, r) in enumerate([("oil", 0.117), ("iron", 0.087), ("copper", 0.058), ("oil", 0.071)]):
            c = V((s * (0.899 - 0.19 * k), h - 0.201 + 0.036 * k, 0))
            m.rod(ma, c - Z * (l - 0.24), c + Z * (l - 0.24), r, 10)
            for i in range(8):
                q = c + Z * (i - 3.5) * 1.95
                m.rod("bronze" if k == 0 else "iron", q - Z * 0.047, q + Z * 0.047, r * 1.22, 7)
        for k in range(4):
            z = (k - 1.5) * 3.9
            cable_loom(
                m,
                [
                    (s * 0.42, 2.74, z - 1.68),
                    (s * 0.57, 2.48, z - 0.73),
                    (s * 0.57, 2.47, z + 0.56),
                    (s * 0.41, 2.71, z + 1.66),
                ],
                X * 0.054,
                0.023,
                3,
                seed=k + s,
            )
        for j in range(5):
            z = (j - 2) * 3.79
            # A broad chamfered arch shaped like the frames of the windows.
            p = [
                V((s * x, y, z))
                for x, y in [
                    (1.10, 0),
                    (1.166, 0.37),
                    (1.166, 1.86),
                    (1.052, 2.132),
                    (0.694, 2.411),
                    (0.391, 2.475),
                    (0.001, 2.475),
                ]
            ]
            m.sweep("keel", p, 0.196, 0.136, axis=Z, exp=0.46, sides=8)
            m.sweep("shell", p, 0.097, 0.176, axis=Z, exp=0.36, sides=8)
            m.sweep("oil", [q - X * s * 0.168 for q in p[:4]], 0.054, sides=7)
            for offset in (-1, 1):
                m.sweep(
                    "bronze" if offset > 0 else "iron",
                    [q + Z * offset * 0.184 - X * s * 0.114 for q in p],
                    0.032,
                    sides=7,
                )
            for y in (0.38, 1.66, 1.89):
                m.box("slate", (s * 1.078, y, z), (0.361, 0.136, 0.497), bevel=0.47)
            for i in range(4):
                m.rod(
                    "oil" if i % 2 else "copper",
                    (s * 1.267, 0, z + (i - 1.5) * 0.151),
                    (s * 1.267, h, z + (i - 1.5) * 0.151),
                    0.065,
                    7,
                )
            for y in (0.72, 1.45):
                fixture(m, (s * 0.975, y, z), 0.449, "warm" if j % 2 else "milk", x=Y, y=-s * Z)
            m.block("gallery rib", s * 1.183, z, 0.612, 0.528)
            if j > 0:
                m.block("return line", s * 1.232, z - 1.027, 0.252, 0.47)
                m.block("call panel", s * 1.232, z - 2.83, 0.252, 0.47)
        m.rod("bronze", (s * 0.74, -0.053, -l), (s * 0.74, -0.053, l), 0.063, 8)
        m.rod("iron", (s * 0.594, -0.034, -l), (s * 0.594, -0.034, l), 0.046, 8)
    for j in range(16):
        z = (j - 7.5) * 0.975
        tread(m, 0, z, 1.116, 0.952, "slate" if j % 4 else "iron", bolts=True)
        for s in (-1, 1):
            tread(m, s * 1.012, z, 0.671, 0.951, "iron")
            grille(m, (s * 0.91, 0.001, z), 0.313, 0.704, 8, y=-Z)
            m.box("pilot" if j % 4 else "warm", (s * 0.642, 0.003, z), (0.026, 0.013, 0.577), bevel=0)
        if j % 4 == 0:
            m.mark("direction", "01   BRIDGE", (0, 0.006, z), 0.641, 0.186, X, -Z)
        if j % 4 == 2:
            m.mark("direction", "10   DRIVE", (0, 0.006, z), 0.641, 0.186, -X, Z)
    for i in range(8):
        z = (i - 3.5) * 1.95
        panel(m, (0, h - 0.122, z), 0.583, 1.895, "iron", y=Z)
        fixture(m, (0, h - 0.199, z), 1.239, "milk" if i % 2 else "warm", x=Z, y=-X)
        m.lamp((0, 2.345, z), 2.69, 3.15, "#a5efe9" if i % 2 else "#ffbc79")
        for s in (-1, 1):
            m.lamp((s * 0.8, 0.63, z), 0.34, 1.73, "#a2f0db")
    hatch(m)
    return m
