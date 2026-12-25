"""Equipment made of rods, plates, pads and balls, as triangles with softened edges."""
import numpy as np

v = lambda *a: np.array(a, float)
unit = lambda a: a / (np.linalg.norm(a) + 1e-9)
# Colour in light, how much like metal it is, and how rough.
STEEL = (.80, .81, .83, 1, .22)
IRON = (.045, .047, .052, 0, .42)
PAD = (.075, .078, .088, 0, .5)
FLOOR_RUBBER = (.30, .31, .33, 0, .8)
ACCENT = (.05, .20, .62, 0, .45)
WATER = (.16, .45, .72, 0, .15)
WOOD = (.46, .29, .16, 0, .55)
RUBBER = (.03, .031, .034, 0, .55)
STONE = (.27, .26, .25, 0, .85)


def axes(along, hint=(0, 0, 1)):
    """Three perpendicular directions, the second along `along`."""
    y = unit(np.asarray(along, float))
    z = np.asarray(hint, float) - y * np.dot(hint, y)
    if np.linalg.norm(z) < 1e-3:
        z = v(1, 0, 0) - y * y[0]
    z = unit(z)
    return np.stack([np.cross(y, z), y, z], 1)


class Scene:
    def __init__(self):
        self.parts, self.edges = [], []

    def add(self, p, n, tri, color, fit):
        p, n = np.asarray(p, float), np.asarray(n, float)
        self.parts.append((p, n, np.asarray(tri), color))
        if fit:
            self.edges.append(p)

    def turn(self, m):
        self.parts = [(p @ m.T, n @ m.T, t, c) for p, n, t, c in self.parts]
        self.edges = [p @ m.T for p in self.edges]

    def lathe(self, at, turn, outline, color, fit=True, around=40):
        """Spins an outline of (along, radius) points round the second axis. Each stretch is flat unless its corners are rounded already."""
        a = np.linspace(0, 2 * np.pi, around + 1)
        ring = np.stack([np.cos(a), 0 * a, np.sin(a)], 1)
        o = np.asarray(outline, float)
        P, N, T = [], [], []
        for (y0, r0), (y1, r1) in zip(o, o[1:]):
            if abs(y1 - y0) + abs(r1 - r0) < 1e-7:
                continue
            n = unit(v(y1 - y0, -(r1 - r0)))  # outwards, for outlines drawn from low to high
            k = sum(len(x) for x in P)
            for y, r in ((y0, r0), (y1, r1)):
                P.append(ring * r + [0, y, 0])
                N.append(ring * n[0] + [0, n[1], 0])
            m = around + 1
            i = np.arange(around)
            T.append(np.concatenate([np.stack([k + i, k + i + m, k + i + 1], 1), np.stack([k + i + 1, k + i + m, k + i + m + 1], 1)]))
        P, N = np.concatenate(P), np.concatenate(N)
        self.add(P @ np.asarray(turn).T + at, N @ np.asarray(turn).T, np.concatenate(T), color, fit)

    def ball(self, c, r, color, fit=True):
        self.egg(np.asarray(c) - [0, r, 0], np.asarray(c) + [0, r, 0], r, r, color, over=1, fit=fit)

    def egg(self, a, b, r1, r2, color, hint=(0, 0, 1), over=1.12, fit=True):
        a, b = np.asarray(a, float), np.asarray(b, float)
        m = axes(b - a, hint) * [r1, np.linalg.norm(b - a) / 2 * over, r2]
        s, t = np.meshgrid(np.linspace(0, np.pi, 25), np.linspace(0, 2 * np.pi, 41), indexing='ij')
        p = np.stack([np.sin(s) * np.cos(t), -np.cos(s), np.sin(s) * np.sin(t)], -1).reshape(-1, 3)
        n = p @ np.linalg.inv(m)
        i, k = np.meshgrid(np.arange(24), np.arange(40), indexing='ij')
        q = (i * 41 + k).ravel()
        tri = np.concatenate([np.stack([q, q + 41, q + 1], 1), np.stack([q + 1, q + 41, q + 42], 1)])
        self.add(p @ m.T + (a + b) / 2, n / np.linalg.norm(n, axis=1, keepdims=True), tri, color, fit)

    def rod(self, a, b, r, color, caps=True, fit=True):
        a, b = np.asarray(a, float), np.asarray(b, float)
        h = max(np.linalg.norm(b - a), 2e-3)
        e = min(r * .3, h / 3)
        self.lathe(a, axes(b - a), [(0, 0), (0, r - e), *soft(0, r, e, 1), *soft(h, r, e, -1), (h, r - e), (h, 0)], color, fit, 28)

    def disc(self, c, axis, r, h, color, fit=True):
        """A wheel or drum."""
        e = min(r * .14, h * .3)
        self.lathe(np.asarray(c, float), axes(axis, (.02, .9, .1)), [(-h / 2, 0), (-h / 2, r - e), *soft(-h / 2, r, e, 1), *soft(h / 2, r, e, -1), (h / 2, r - e), (h / 2, 0)], color, fit, 56)

    def plate(self, c, axis, r, h, color=RUBBER, fit=True):
        """A weight plate: a raised rim and hub with a dip between, and a steel ring round the hole."""
        e, d = h * .26, h * .22
        face = [(0, .03), (0, r * .34), (d, r * .40), (d, r * .74), (0, r * .80), (0, r - e)]
        self.lathe(np.asarray(c, float), axes(axis, (.02, .9, .1)), [*((-h / 2 + y, q) for y, q in face), *soft(-h / 2, r, e, 1), *soft(h / 2, r, e, -1), *((h / 2 - y, q) for y, q in reversed(face))], color, fit, 72)
        self.lathe(np.asarray(c, float), axes(axis, (.02, .9, .1)), [(-h / 2 - .002, .0), (-h / 2 - .002, .042), (h / 2 + .002, .042), (h / 2 + .002, .0)], STEEL, fit, 40)

    def ring(self, c, axis, big, r, color, fit=True):
        s, t = np.meshgrid(np.linspace(0, 2 * np.pi, 49), np.linspace(0, 2 * np.pi, 17), indexing='ij')
        n = np.stack([np.cos(s) * np.cos(t), np.sin(t), np.sin(s) * np.cos(t)], -1).reshape(-1, 3)
        p = np.stack([np.cos(s), 0 * s, np.sin(s)], -1).reshape(-1, 3) * big + n * r
        i, k = np.meshgrid(np.arange(48), np.arange(16), indexing='ij')
        q, m = (i * 17 + k).ravel(), axes(axis)
        self.add(p @ m.T + np.asarray(c, float), n @ m.T, np.concatenate([np.stack([q, q + 17, q + 1], 1), np.stack([q + 1, q + 17, q + 18], 1)]), color, fit)

    def hexagon(self, c, axis, r, h, color=RUBBER, fit=True):
        """The end of a dumbbell: six flat sides with a sloped edge."""
        a = np.linspace(0, 2 * np.pi, 7) + np.pi / 6
        ring = lambda k, y: np.stack([np.cos(a) * k, 0 * a + y, np.sin(a) * k], 1)
        rings = [ring(0, -h / 2), ring(r * .72, -h / 2), ring(r, -h * .3), ring(r, h * .3), ring(r * .72, h / 2), ring(0, h / 2)]
        P, T = [], []
        for low, high in zip(rings, rings[1:]):
            for k in range(6):
                T += [(len(P), len(P) + 1, len(P) + 2), (len(P) + 2, len(P) + 1, len(P) + 3)]
                P += [low[k], high[k], low[k + 1], high[k + 1]]
        self.flat(np.array(P), np.array(T), np.asarray(c, float), axes(axis, (.02, .9, .1)), color, fit)

    def flat(self, p, tri, c, turn, color, fit):
        n = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
        q = p[tri].reshape(-1, 3)
        n = np.repeat(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12), 3, 0)
        n = np.where((n * (q - p.mean(0))).sum(1, keepdims=True) < 0, -n, n)
        self.add(q @ turn.T + c, n @ turn.T, np.arange(len(q)).reshape(-1, 3), color, fit)

    def box(self, c, size, color, axis=(0, 1, 0), hint=(0, 0, 1), fit=True):
        """Size is (depth, along axis, along hint). Edges are rounded, pads more than the rest."""
        half = np.asarray(size, float) / 2
        r = min(half.min() * .95, .028 if color is PAD else .009)
        m, inner = axes(axis, hint), half - r
        P, N, T = [], [], []
        slope = np.tan(np.linspace(0, np.pi / 4, 6))
        line = lambda h: np.concatenate([np.stack([np.full(6, -h), -slope[::-1]], 1), np.stack([np.full(6, h), slope], 1)])
        for ax in range(3):
            u, w = (ax + 1) % 3, (ax + 2) % 3
            for s in (-1, 1):
                a, b = line(inner[u]), line(inner[w])
                pu, tu = np.meshgrid(a[:, 0], b[:, 0], indexing='ij')
                nu, nw = np.meshgrid(a[:, 1], b[:, 1], indexing='ij')
                n = np.zeros((*pu.shape, 3))
                n[..., ax], n[..., u], n[..., w] = s, nu, nw
                n /= np.linalg.norm(n, axis=-1, keepdims=True)
                q = np.zeros_like(n)
                q[..., ax], q[..., u], q[..., w] = s * inner[ax], pu, tu
                q = (q + n * r).reshape(-1, 3)
                start, m2 = sum(len(x) for x in P), len(b)
                i, j = np.meshgrid(np.arange(len(a) - 1), np.arange(m2 - 1), indexing='ij')
                e = start + (i * m2 + j).ravel()
                P.append(q)
                N.append(n.reshape(-1, 3))
                T.append(np.concatenate([np.stack([e, e + m2, e + 1], 1), np.stack([e + 1, e + m2, e + m2 + 1], 1)]))
        self.add(np.concatenate(P) @ m.T + np.asarray(c, float), np.concatenate(N) @ m.T, np.concatenate(T), color, fit)


def soft(y, r, e, way):
    """A rounded corner between an end of a cylinder and its side."""
    a = np.linspace(0, np.pi / 2, 6)
    # From the end to the side, or back again.
    p = [(y + way * e * (1 - np.cos(k)), r - e + e * np.sin(k)) for k in a]
    return p if way > 0 else p[::-1]
