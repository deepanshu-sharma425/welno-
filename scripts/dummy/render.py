"""A tiny ray caster for a posable crash-test dummy and gym equipment. Original artwork: no outside images or models.

World axes: x is the way the dummy faces, y is up, z points at the viewer's side. Lengths are in metres.
Every shape is a unit sphere, box or cylinder pushed through a 3x3 matrix, so one intersection test each is enough.
"""
import numpy as np

SKIN, JOINT, STEEL, IRON, PAD, FLOOR_RUBBER, ACCENT = (
    (0.95, 0.66, 0.24), (0.20, 0.20, 0.22), (0.72, 0.74, 0.77), (0.27, 0.28, 0.31), (0.40, 0.42, 0.47), (0.33, 0.34, 0.37), (0.90, 0.25, 0.20))
WATER, WOOD = (0.25, 0.55, 0.85), (0.62, 0.47, 0.33)
v = lambda *a: np.array(a, float)
unit = lambda a: a / (np.linalg.norm(a) + 1e-9)


def basis(axis, hint=(0, 0, 1)):
    """Three perpendicular directions, the second along `axis`."""
    y = unit(np.asarray(axis, float))
    z = np.asarray(hint, float) - y * np.dot(hint, y)
    if np.linalg.norm(z) < 1e-3:
        z = v(1, 0, 0) - y * y[0]
    z = unit(z)
    return np.stack([np.cross(y, z), y, z], 1)


class Scene:
    def __init__(self):
        self.shapes = []  # kind, centre, matrix, colour, checker, counts towards framing

    def add(self, kind, c, m, color, checker=False, fit=True):
        m = np.asarray(m, float)
        if abs(np.linalg.det(m)) > 1e-12:  # skip anything flattened to nothing
            self.shapes.append((kind, np.asarray(c, float), m, color, checker, fit))

    def ball(self, c, r, color, **k):
        self.add('s', c, np.eye(3) * r, color, **k)

    def egg(self, a, b, r1, r2, color, hint=(0, 0, 1), over=1.12, **k):
        """Ellipsoid from a to b with half-widths r1 (sideways to hint) and r2 (along hint)."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        self.add('s', (a + b) / 2, basis(b - a, hint) * [r1, np.linalg.norm(b - a) / 2 * over, r2], color, **k)

    def rod(self, a, b, r, color, caps=True, **k):
        a, b = np.asarray(a, float), np.asarray(b, float)
        self.add('c', (a + b) / 2, basis(b - a) * [r, max(np.linalg.norm(b - a) / 2, 1e-3), r], color, **k)
        if caps:
            self.ball(a, r, color, **k)
            self.ball(b, r, color, **k)

    def disc(self, c, axis, r, h, color, **k):
        self.add('c', c, basis(axis, (0.02, 0.9, 0.1)) * [r, h / 2, r], color, **k)

    def box(self, c, size, color, axis=(0, 1, 0), hint=(0, 0, 1), **k):
        """Size is (depth, along axis, along hint)."""
        self.add('b', c, basis(axis, hint) * (np.asarray(size, float) / 2), color, **k)


def hit(kind, o, d):
    """Nearest hit distance (inf if none) and normal in the shape's own space. o is (n, 3), d is (3,)."""
    n = len(o)
    t = np.full(n, np.inf)
    nor = np.zeros((n, 3))
    if kind == 's':
        a, b, c = d @ d, o @ d, (o * o).sum(1) - 1
        q = b * b - a * c
        ok = q > 0
        s = (-b[ok] - np.sqrt(q[ok])) / a
        t[ok] = s
        nor[ok] = o[ok] + s[:, None] * d
    elif kind == 'b':
        inv = 1 / np.where(np.abs(d) < 1e-9, 1e-9, d)
        t1, t2 = (-1 - o) * inv, (1 - o) * inv
        near, far = np.minimum(t1, t2), np.maximum(t1, t2)
        tn, tf = near.max(1), far.min(1)
        ok = tn < tf
        t[ok] = tn[ok]
        ax = near.argmax(1)
        nor[np.arange(n), ax] = -np.sign(d[ax])
    else:
        a = d[0] ** 2 + d[2] ** 2
        if a > 1e-12:
            b, c = o[:, 0] * d[0] + o[:, 2] * d[2], o[:, 0] ** 2 + o[:, 2] ** 2 - 1
            q = b * b - a * c
            with np.errstate(invalid='ignore'):
                s = (-b - np.sqrt(q)) / a
            ok = (q > 0) & (np.abs(o[:, 1] + s * d[1]) <= 1)
            t[ok] = s[ok]
            p = o[ok] + s[ok, None] * d
            nor[ok] = p * [1, 0, 1]
        if abs(d[1]) > 1e-9:
            side = -np.sign(d[1])
            s = (side - o[:, 1]) / d[1]
            p = o + s[:, None] * d
            ok = (p[:, 0] ** 2 + p[:, 2] ** 2 <= 1) & (s < t)
            t[ok] = s[ok]
            nor[ok] = [0, side, 0]
    return t, nor


YAW, PITCH = np.radians(38), np.radians(13)
VIEW = np.array([  # rows: right, up, towards the viewer
    [np.cos(YAW), 0, -np.sin(YAW)],
    [-np.sin(YAW) * np.sin(PITCH), np.cos(PITCH), -np.cos(YAW) * np.sin(PITCH)],
    [np.sin(YAW) * np.cos(PITCH), np.sin(PITCH), np.cos(YAW) * np.cos(PITCH)]])
LIGHT = unit(v(0.15, 1.0, 0.62))


def bounds(scenes):
    lo, hi = np.full(2, np.inf), np.full(2, -np.inf)
    for scene in scenes:
        for _, c, m, _, _, fit in scene.shapes:
            if not fit:
                continue
            p, e = VIEW[:2] @ c, np.linalg.norm(VIEW[:2] @ m, axis=1)
            lo, hi = np.minimum(lo, p - e), np.maximum(hi, p + e)
    return lo, hi


def render(scene, frame, size=256, ss=2):
    """RGBA array. `frame` is (centre, metres across), shared by both positions so nothing jumps."""
    n = size * ss
    centre, across = frame
    px = (np.arange(n) + 0.5) / n - 0.5
    u, w = np.meshgrid(px * across + centre[0], -px * across + centre[1])
    u, w = u.ravel(), w.ravel()
    o = u[:, None] * VIEW[0] + w[:, None] * VIEW[1] + 20 * VIEW[2]
    d = -VIEW[2]
    best = np.full(n * n, np.inf)
    normal = np.zeros((n * n, 3))
    color = np.zeros((n * n, 3))
    ready = [(k, c, np.linalg.inv(m), col, chk, np.linalg.norm(m, axis=1)) for k, c, m, col, chk, _ in scene.shapes]
    for kind, c, inv, col, chk, reach in ready:
        q, r = VIEW[:2] @ c, np.linalg.norm(reach) * 1.05
        near = np.nonzero((np.abs(u - q[0]) < r) & (np.abs(w - q[1]) < r))[0]
        if not len(near):
            continue
        lo = (o[near] - c) @ inv.T
        ld = inv @ d
        t, nor = hit(kind, lo, ld)
        ok = t < best[near]
        i = near[ok]
        best[i] = t[ok]
        world = nor[ok] @ inv
        normal[i] = world / np.linalg.norm(world, axis=1, keepdims=True)
        if chk:
            p = lo[ok] + t[ok, None] * ld
            color[i] = np.where((p[:, 0] * p[:, 2] > 0)[:, None], 0.08, 0.95)
        else:
            color[i] = col
    solid = np.isfinite(best)
    ground = (0 - o[:, 1]) / d[1]
    floor = ~solid | (ground < best)
    under = solid & (ground < best - 0.02)
    p = o + np.where(solid & ~under, best, ground)[:, None] * d
    # One shadow ray per pixel.
    dark = np.zeros(n * n, bool)
    start = p + np.where((solid & ~under)[:, None], normal, [0, 1, 0]) * 0.012
    for kind, c, inv, _, _, reach in ready:
        rel = c - start
        along = rel @ LIGHT
        miss = np.linalg.norm(rel - along[:, None] * LIGHT, axis=1)
        near = np.nonzero(~dark & (miss < np.linalg.norm(reach) * 1.05) & (along > -np.linalg.norm(reach)))[0]
        if len(near):
            t, _ = hit(kind, (start[near] - c) @ inv.T, inv @ LIGHT)
            dark[near[(t > 1e-4) & np.isfinite(t)]] = True
    diffuse = np.clip(normal @ LIGHT, 0, 1) * np.where(dark, 0.25, 1)
    fill = np.clip(normal @ VIEW[2], 0, 1)
    half = unit(LIGHT + VIEW[2])
    spec = np.clip(normal @ half, 0, 1) ** 38 * np.where(dark, 0, 0.28)
    rgb = np.clip(color * (0.26 + 0.34 * fill + 0.62 * diffuse)[:, None] + spec[:, None], 0, 1) ** 0.92
    alpha = np.where(solid & ~under, 1.0, 0.0)
    shade = floor & ~(solid & ~under) & dark
    rgba = np.concatenate([rgb * alpha[:, None], alpha[:, None]], 1).reshape(n, n, 4)
    rgba = rgba.reshape(size, ss, size, ss, 4).mean((1, 3))
    # Soften the ground shadow a little.
    s = shade.reshape(size, ss, size, ss).mean((1, 3)).astype(float)
    for axis in (0, 1):
        for _ in range(2):
            s = (np.roll(s, 1, axis) + 2 * s + np.roll(s, -1, axis)) / 4
    s = s * 0.42 * (1 - rgba[..., 3])
    out = np.zeros_like(rgba)
    out[..., 3] = rgba[..., 3] + s
    out[..., :3] = rgba[..., :3] / np.maximum(out[..., 3:], 1e-6)
    return (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)
