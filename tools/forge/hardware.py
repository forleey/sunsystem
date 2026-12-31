"""Hardware shared by the tugs, mines and Vesper. All hoses terminate at fittings."""

from mesh import *


def pipe(m, mat, points, r, *, bands=(), sides=7, trim="iron", hoop=1.33, ends=True):
    """Hydraulic line, including collars perpendicular to the pipe tangent."""
    p = path(points)
    m.sweep(mat, p, r, sides=sides)
    count = len(p) - 1
    for f in [0, *bands, 1] if ends else bands:
        i = int(count * f)
        c = mix(p[i], p[min(i + 1, count)], count * f - i)
        u = (p[min(i + 1, count)] - p[max(i - 1, 0)]).normalized()
        m.rod(trim, c - u * r * 0.56, c + u * r * 0.56, r * hoop, sides + 1)


def cable_loom(m, controls, spread, diameter, count, seed=0, clamps=True):
    """Parallel services, deliberately crossing and slack between clamps."""
    from random import Random

    gen = Random(seed)
    for i in range(count):
        t = i - (count - 1) * 0.5
        delta = spread * t
        p = [
            vec(c)
            + delta
            + Y * (gen.uniform(-1, 1) * diameter * (0.25 if j in (0, len(controls) - 1) else 2.27))
            for j, c in enumerate(controls)
        ]
        pipe(
            m,
            ["oil", "iron", "oxide", "black", "shell"][i % 5],
            p,
            diameter * gen.uniform(0.65, 1.1),
            bands=(0.19, 0.72) if clamps else (),
            sides=6,
            trim="bronze" if i == 2 else "keel",
        )


def coil(m, c, n, r, *, segments=10, light="jade"):
    """Induction thruster. The dark yoke supports a broken, luminous electrode."""
    u, v, n = basis(n)
    c = vec(c)

    def q(t):
        return c + n * t * r

    def arc(mat, radius, w, d, depth=None):
        m.arc(
            mat, q(d), r * radius, r * w, None if depth is None else depth * r, n=n, seg=30, sides=6, exp=0.61
        )

    m.rod("black", q(-0.25), q(0.09), 0.77 * r, 24)
    arc("keel", 0.81, 0.13, -0.17, 0.18)
    arc("iron", 0.9, 0.075, 0.012, 0.133)
    arc("oxide", 0.734, 0.081, 0.074)
    arc(light, 0.664, 0.038, 0.123)
    arc("basalt", 0.48, 0.128, 0.091, 0.071)
    arc("bronze", 0.336, 0.033, 0.148)
    for j in range(segments):
        a = tau * j / segments
        d = angle(a, u, v)
        t = angle(a + pi / 2, u, v)
        m.box(
            "iron" if j % 3 else "shell",
            q(0.06) + d * r * 0.886,
            (r * 0.27, r * 0.2, r * 0.35),
            x=t,
            y=d,
            bevel=0.16,
        )
        m.rod(light if j % 4 else "pilot", q(0.14) + 0.39 * d * r, q(0.172) + 0.58 * d * r, r * 0.037, 5)
        m.rod("black", q(0.234) + 0.882 * d * r, q(0.266) + 0.882 * d * r, r * 0.041, 6)
        if j % 3 == 1:
            m.rod("safety", q(-0.145) + 0.989 * d * r, q(0.178) + 0.989 * d * r, r * 0.037, 6)
    m.lens("oil", q(0.09), 0.3 * r, n=n, depth=0.18 * r, sides=15, rings=4)
    m.arc(light, q(0.218), 0.201 * r, 0.019 * r, n=n, seg=20, sides=5)


def damper(m, a, b, r):
    a = vec(a)
    b = vec(b)
    m.rod("basalt", a, b, r, 10)
    for mat, f, g, w in [
        ("shell", 0.53, 0.91, 1.09),
        ("iron", 0, 0.48, 1.49),
        ("bronze", 0.42, 0.52, 1.58),
        ("black", 0.84, 0.94, 1.62),
        ("oxide", 0.01, 0.11, 1.87),
    ]:
        m.rod(mat, mix(a, b, f), mix(a, b, g), w * r, 10)
    for c in (a, b):
        m.lens("iron", c, r * 1.87, sides=10, rings=4)


def hoist(m, a, b, width, depth, *, x=X, divisions=7, mat="oxide"):
    """Open Warren truss. Width and depth are measured between corner chords."""
    a = vec(a)
    b = vec(b)
    z = (b - a).normalized()
    y = z.cross(x).normalized()
    x = y.cross(z)
    h = x * (width / 2)
    w = y * (depth / 2)
    d = [h + w, -h + w, -h - w, h - w]
    base = min(width, depth)
    for j, c in enumerate(d):
        m.rod(mat, a + c, b + c, base * 0.125, 7)
        end = d[(j + 1) % 4]
        for i in range(divisions):
            p = mix(a, b, i / divisions)
            q = mix(a, b, (i + 1) / divisions)
            m.rod("iron", p + c, p + end, base * 0.054, 5)
            m.rod(mat, p + (end if i % 2 else c), q + (c if i % 2 else end), base * 0.069, 5)
    m.box("keel", a, (width * 1.4, depth * 1.4, base * 0.46), x=x, y=y)
    m.box("iron", b, (width * 1.24, depth * 1.24, base * 0.69), x=x, y=y)
