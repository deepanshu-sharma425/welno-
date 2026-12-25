"""Turns joint angles into a dummy, and places equipment around it."""
import numpy as np
from render import ACCENT, FLOOR_RUBBER, IRON, JOINT, PAD, SKIN, STEEL, WATER, WOOD, Scene, basis, unit, v

UPPER, FORE, HAND, THIGH, SHIN, FOOT, TORSO = 0.29, 0.25, 0.09, 0.43, 0.42, 0.17, 0.50
DEFAULT = dict(
    t=0, side=0, tw=0, head=0, roll=0, lift=0,  # torso lean, sideways lean, twist, head nod, roll about x, shoulder shrug
    ua=2, uab=8, fa=None, fab=None, ha=None,  # upper arm and forearm: 0 hangs down, 90 points forward, 180 up; b is out to the side
    th=0, thab=5, sh=0, shab=2, ft=None,
    rel=False,  # arm angles measured from the torso instead of the world
    at='low', y=0.0)  # which part sits at height y: low (lowest point), hands, pelvis, feet
SIDES = (1, -1)


def swing(a, b, side):
    a, b = np.radians(a), np.radians(b)
    return v(np.sin(a) * np.cos(b), -np.cos(a) * np.cos(b), side * np.sin(b))


def both(x, i):
    return x[i] if isinstance(x, tuple) else x


def solve(pose):
    """Joint positions for a pose. Values given as a pair are (near side, far side)."""
    q = {**DEFAULT, **pose}
    t, s, tw = np.radians(q['t']), np.radians(q['side']), np.radians(q['tw'])
    up = v(np.sin(t) * np.cos(s), np.cos(t) * np.cos(s), np.sin(s))
    across = unit(v(0, -np.sin(s), np.cos(s)))
    across = unit(across - up * (across @ up))
    across2 = _twist(across, up, tw)
    j = {'pelvis': v(0, 0, 0)}
    j['chest'] = up * TORSO
    j['up'], j['across'], j['front'] = up, across2, np.cross(up, across2)
    nod = np.radians(q['head'])
    tip = np.radians(q.get('headside', 0))
    hd = unit(up * np.cos(nod) + j['front'] * np.sin(nod) + across2 * np.tan(tip))
    j['neck'], j['headdir'] = j['chest'] + up * 0.04, hd
    j['head'] = j['neck'] + hd * 0.19
    for i, side in enumerate(SIDES):
        g = lambda k: both(q[k], i)
        shoulder = j['chest'] + across2 * side * 0.19 - up * (0.035 - g('lift'))
        ua, uab = g('ua'), g('uab')
        fa = ua if g('fa') is None else g('fa')
        fab = uab if g('fab') is None else g('fab')
        ha = fa if g('ha') is None else g('ha')
        off = q['t'] if q['rel'] else 0
        turn = lambda d: d * v(1, 1, 0) + d[2] * unit(v(0, 0, 1)) if not q['tw'] else _twist(d, up, tw)
        e = shoulder + turn(swing(ua - off, uab, side)) * UPPER
        w = e + turn(swing(fa - off, fab, side)) * FORE
        h = w + turn(swing(ha - off, fab, side)) * HAND
        hip = across * side * 0.095 - up * 0.03
        k = hip + swing(g('th'), g('thab'), side) * THIGH
        a = k + swing(g('sh'), g('shab'), side) * SHIN
        toe = a + swing(g('sh') + 90 if g('ft') is None else g('ft'), 6, side) * FOOT
        for name, p in dict(shoulder=shoulder, elbow=e, wrist=w, hand=h, hip=hip, knee=k, ankle=a, toe=toe).items():
            j[name, i] = p
    if q['roll']:
        r = np.radians(q['roll'])
        m = np.array([[1, 0, 0], [0, np.cos(r), -np.sin(r)], [0, np.sin(r), np.cos(r)]])
        j = {k: m @ p for k, p in j.items()}
    points = [p for k, p in j.items() if k not in ('up', 'across', 'front', 'headdir')]
    hands = (j['hand', 0] + j['hand', 1]) / 2
    feet = min(j['ankle', 0][1], j['ankle', 1][1]) - 0.05
    low = min(min(j[n, i][1] - r for n, r in (('hand', .035), ('elbow', .05), ('knee', .065), ('ankle', .05), ('toe', .035)) for i in (0, 1)),
              j['pelvis'][1] - 0.10, j['chest'][1] - 0.11, j['head'][1] - 0.11)
    base = {'low': low, 'near-hand': j['hand', 0][1], 'hands': hands[1], 'pelvis': j['pelvis'][1], 'feet': feet, 'near': j['ankle', 0][1] - 0.05, 'far': j['ankle', 1][1] - 0.05}[q['at']]
    ax = q.get('ax') or {'hands': 'hands', 'near-hand': 'near-hand', 'pelvis': 'pelvis'}.get(q['at'], 'feet')
    x = {'hands': hands[0], 'near-hand': j['hand', 0][0], 'pelvis': j['pelvis'][0], 'feet': (j['ankle', 0][0] + j['ankle', 1][0]) / 2, 'far': j['ankle', 1][0], 'near': j['ankle', 0][0], 'knee': j['knee', 1][0]}[ax]
    move = v(-x, q['y'] - base, 0)
    for k in j:
        if k not in ('up', 'across', 'front', 'headdir'):
            j[k] = j[k] + move
    j['hands'] = (j['hand', 0] + j['hand', 1]) / 2
    j['feet'] = (j['ankle', 0] + j['ankle', 1]) / 2
    return j


def _twist(d, up, tw):
    return d * np.cos(tw) + np.cross(up, d) * np.sin(tw) + up * (up @ d) * (1 - np.cos(tw))


def draw_body(s, j):
    up, across, front = j['up'], j['across'], j['front']
    s.egg(j['pelvis'] - up * 0.10, j['pelvis'] + up * 0.10, 0.095, 0.155, SKIN, across)
    s.egg(j['pelvis'] + up * 0.05, j['chest'] - up * 0.16, 0.085, 0.115, JOINT, across)
    s.egg(j['chest'] - up * 0.30, j['chest'] + up * 0.03, 0.115, 0.175, SKIN, across)
    s.rod(j['chest'], j['head'], 0.042, JOINT)
    hd = j['headdir']
    s.egg(j['head'] - hd * 0.115, j['head'] + hd * 0.115, 0.098, 0.085, SKIN, across, over=1.0)
    face = np.cross(hd, across)
    s.ball(j['head'] + face * 0.088 - hd * 0.015, 0.022, SKIN)
    for i, side in enumerate(SIDES):
        s.disc(j['head'] + across * side * 0.079, across, 0.042, 0.02, SKIN, checker=True)
        sh, e, w, h, hip, k, a, toe = (j[n, i] for n in ('shoulder', 'elbow', 'wrist', 'hand', 'hip', 'knee', 'ankle', 'toe'))
        s.ball(sh, 0.062, JOINT)
        s.egg(sh, e, 0.05, 0.05, SKIN)
        s.ball(e, 0.042, JOINT)
        s.egg(e, w, 0.04, 0.04, SKIN)
        s.ball(w, 0.028, JOINT)
        s.egg(w, h, 0.034, 0.042, SKIN, over=1.2)
        s.ball(hip, 0.082, JOINT)
        s.egg(hip, k, 0.077, 0.077, SKIN)
        s.ball(k, 0.058, JOINT)
        s.disc(k + across * side * 0.05, across, 0.034, 0.022, SKIN, checker=True)
        s.egg(k, a, 0.055, 0.055, SKIN)
        s.ball(a, 0.04, JOINT)
        s.egg(a, toe, 0.036, 0.046, IRON, over=1.3)


# --- equipment -------------------------------------------------------------------------------------------------------
Z = v(0, 0, 1)


def barbell(s, at, r=0.2, length=1.75, color=IRON):
    s.rod(at - Z * length / 2, at + Z * length / 2, 0.014, STEEL, fit=False)
    for side in SIDES:
        s.disc(at + Z * side * (length / 2 - 0.12), Z, r, 0.05, color, fit=False)
        s.disc(at + Z * side * (length / 2 - 0.055), Z, r * 0.7, 0.045, color, fit=False)


def dumbbell(s, at, axis=Z, r=0.055):
    axis = unit(np.asarray(axis, float))
    s.rod(at - axis * 0.09, at + axis * 0.09, 0.016, STEEL)
    for side in SIDES:
        s.disc(at + axis * side * 0.095, axis, r, 0.075, IRON)


def kettlebell(s, at, up=v(0, 1, 0)):
    s.ball(at - up * 0.15, 0.088, IRON)
    s.rod(at - Z * 0.045, at + Z * 0.045, 0.014, IRON)
    for side in SIDES:
        s.rod(at + Z * side * 0.045, at - up * 0.1 + Z * side * 0.055, 0.014, IRON)


def line(s, a, b, color=STEEL, r=0.008, fit=False):
    s.rod(a, b, r, color, fit=fit)


def slab(s, a, b, back, width=0.30, thick=0.07):
    """A pad from a to b, with `back` pointing from the body into the pad."""
    c = (a + b) / 2 + back * (0.11 + thick / 2)
    s.box(c, (thick, np.linalg.norm(b - a), width), PAD, b - a)
    return c


def stand(s, p, r=0.03):
    if p[1] > 0.05:
        s.rod(v(p[0], 0.02, 0), p, r, IRON)
        s.box(v(p[0], 0.02, 0), (0.1, 0.04, 0.5), IRON)


def equip(s, j, items, q):
    h, up = j['hands'], v(0, 1, 0)
    near, far = j['hand', 0], j['hand', 1]
    mid_sh = (j['shoulder', 0] + j['shoulder', 1]) / 2
    for item in items.split():
        name, _, arg = item.partition(':')
        n = [float(x) for x in arg.split(',')] if arg else []
        if name == 'bb': barbell(s, h, *(n or [0.2]))
        elif name == 'ez': barbell(s, h, 0.11, 0.95)
        elif name == 'bbback': barbell(s, mid_sh - j['front'] * 0.13 + j['up'] * 0.045)
        elif name == 'bbfront': barbell(s, mid_sh + j['front'] * 0.13 + j['up'] * 0.03)
        elif name == 'bbhip': barbell(s, j['pelvis'] + j['front'] * 0.13)
        elif name == 'bbthigh': barbell(s, (j['knee', 0] + j['knee', 1]) / 2 + up * 0.09 - v(0.05, 0, 0))
        elif name == 'landmine':
            s.rod(v(h[0] + 1.35, 0.04, 0), h, 0.016, STEEL, fit=False); s.disc(h * 0.86 + v(h[0] + 1.35, 0.04, 0) * 0.14, h - v(h[0] + 1.35, 0.04, 0), 0.17, 0.06, IRON, fit=False)
        elif name in ('db', 'db1', 'dbn', 'dbn1'):
            for p in ((near, far) if name in ('db', 'dbn') else (near,)):
                dumbbell(s, p, v(1, 0, 0) if 'n' in name else Z)
        elif name == 'dbc': dumbbell(s, h, up)
        elif name in ('kb', 'kb1'):
            for p in ((near, far) if name == 'kb' else (near,)):
                high = p[1] > mid_sh[1] + 0.12
                kettlebell(s, p, up if not high else v(0.75, 0.5, 0))
        elif name == 'kbc': kettlebell(s, h)
        elif name == 'plate': s.disc(h, v(1, 0, 0) if h[1] > 0.6 else up, 0.17, 0.04, IRON)
        elif name == 'plates':
            for p in (near, far): s.disc(p - up * 0.12, v(0, 0, 1), 0.15, 0.04, IRON)
        elif name == 'mball': s.ball(h + unit(h - mid_sh) * 0.06, 0.135, ACCENT)
        elif name == 'mball1': s.ball(near + unit(near - j['elbow', 0]) * 0.09, 0.12, ACCENT)
        elif name == 'stick': s.rod(h - Z * 0.28, h + Z * 0.28, 0.013, STEEL)
        elif name == 'latbar': s.rod(h - Z * 0.5, h + Z * 0.5, 0.013, STEEL)
        elif name in ('cable', 'cable1'):  # x and height of the pulley, relative to the feet or pelvis
            base = v(n[0], n[1], n[2] if len(n) > 2 else 0)
            s.box(v(n[0] + (0.08 if n[0] >= 0 else -0.08), 1.0, base[2]), (0.09, 2.0, 0.12), IRON, fit=False)
            s.disc(base, Z, 0.045, 0.03, STEEL, fit=False)
            line(s, base, near if name == 'cable1' else h)
        elif name == 'cables':
            for i, p in enumerate((near, far)):
                base = v(n[0], n[1], SIDES[i] * 0.95)
                s.box(v(n[0], 1.0, SIDES[i] * 1.0), (0.09, 2.0, 0.09), IRON, fit=False); line(s, base, p)
        elif name == 'ankle': line(s, v(n[0], n[1], 0), j['ankle', 0]); s.box(v(n[0] + 0.08 * np.sign(n[0]), 0.6, 0), (0.09, 1.2, 0.12), IRON, fit=False)
        elif name == 'band':  # from the hands to the feet, or to a point
            for i, p in enumerate((near, far)):
                line(s, p, v(*n[:2], 0) if n else j['ankle', i] - up * 0.03, ACCENT, 0.011)
        elif name == 'bandlegs': line(s, j['knee', 0], j['knee', 1], ACCENT, 0.016)
        elif name == 'pull':  # pull apart
            line(s, near, far, ACCENT, 0.011)
        elif name == 'pullbar':
            s.rod(h - Z * 0.62, h + Z * 0.62, 0.018, STEEL, fit=False)
            for side in SIDES: s.rod(h + Z * side * 0.62, v(h[0], 0.02, side * 0.62), 0.022, IRON, fit=False)
        elif name == 'lowbar':
            s.rod(h - Z * 0.55, h + Z * 0.55, 0.016, STEEL, fit=False)
            for side in SIDES: s.rod(h + Z * side * 0.55, v(h[0], 0.02, side * 0.55), 0.022, IRON, fit=False)
        elif name in ('straps', 'rings'):
            for p in (near, far): line(s, p, v(p[0], 2.6 if name == 'rings' else 2.0, p[2] * 0.6), ACCENT if name == 'straps' else STEEL, 0.01); s.disc(p, v(1, 0, 0), 0.07, 0.02, WOOD)
        elif name == 'dipbars':
            for p in (near, far): s.rod(p - v(0.35, 0, 0), p + v(0.3, 0, 0), 0.02, STEEL); s.rod(p - v(0.33, 0, 0), v(p[0] - 0.33, 0.02, p[2]), 0.02, IRON)
        elif name == 'bench':  # under the torso and hips, following the torso
            up_, back = j['up'], -j['front']
            if n:  # a fixed slope, for when the body moves off it
                a = np.radians(n[0]); up_ = v(np.sin(a), np.cos(a), 0); back = v(-np.cos(a), np.sin(a), 0)
            c = slab(s, j['pelvis'] - up_ * 0.12, j['pelvis'] + up_ * 0.72, back)
            stand(s, c + back * 0.04)
        elif name == 'prone':
            c = slab(s, j['pelvis'] - j['up'] * 0.02, j['chest'] + j['up'] * 0.05, j['front'])
            stand(s, c + j['front'] * 0.04)
        elif name == 'pronelegs': slab(s, j['pelvis'] - j['up'] * 0.45, j['chest'], j['front']); stand(s, j['pelvis'] + j['front'] * 0.2)
        elif name == 'seat':
            top = j['pelvis'][1] - 0.10
            s.box(v(j['pelvis'][0] + 0.08, top - 0.035, 0), (0.42, 0.07, 0.36), PAD); stand(s, v(j['pelvis'][0] + 0.05, top - 0.07, 0))
        elif name == 'backrest':
            slab(s, j['pelvis'] + j['up'] * 0.02, j['chest'] + j['up'] * 0.12, -j['front'])
        elif name == 'preacher':
            a, b = j['shoulder', 0] * v(1, 1, 0), j['wrist', 0] * v(1, 1, 0)
            e = j['elbow', 0] * v(1, 1, 0); d = unit(e - a); n2 = v(d[1], -d[0], 0) * (1 if d[0] > 0 else -1)
            s.box(e - d * 0.08 + n2 * 0.09, (0.06, 0.36, 0.5), PAD, d); stand(s, e - d * 0.02 + n2 * 0.12)
        elif name == 'hipbench':  # flat bench behind, for thrusts and dips
            s.box(v(n[0], n[1] - 0.04, 0), (0.34, 0.08, 0.95), PAD); s.box(v(n[0], (n[1] - 0.08) / 2, 0), (0.1, n[1] - 0.08, 0.7), IRON)
        elif name == 'boxhands': s.box(v(h[0] + 0.05, h[1] / 2 - 0.02, 0), (0.4, max(h[1] - 0.04, 0.02), 0.7), WOOD)
        elif name == 'boxfeet':
            f = j['ankle', 0]; y = min(f[1], j['toe', 0][1]) - 0.04; s.box(v(f[0] - 0.02, y / 2, 0), (0.4, y, 0.6), WOOD)
        elif name == 'box': s.box(v(n[0], n[1] / 2, 0), (n[2] if len(n) > 2 else 0.45, n[1], 0.6), WOOD)
        elif name == 'platform': 
            f = (j['ankle', 0] + j['ankle', 1]) / 2; d = unit(f - (j['hip', 0] + j['hip', 1]) / 2) if not n else unit(v(n[0], n[1], 0))
            s.box(f + d * 0.09, (0.5, 0.05, 0.6), STEEL, d)
        elif name == 'legpad': s.rod((j['ankle', 0] + j['ankle', 1]) / 2 - Z * 0.22 + n_(n), (j['ankle', 0] + j['ankle', 1]) / 2 + Z * 0.22 + n_(n), 0.05, PAD)
        elif name == 'hippad':
            c = (j['hip', 0] + j['hip', 1]) / 2 + (j['knee', 0] - j['hip', 0]) * 0.25 + v(0.13, -0.08, 0)
            s.rod(c - Z * 0.2, c + Z * 0.2, 0.06, PAD); s.rod(c, v(c[0], 0.03, 0), 0.03, IRON)
        elif name == 'landmine1': s.rod(v(near[0] + 1.35, 0.04, near[2]), near, 0.016, STEEL, fit=False); s.disc(near * 0.86 + v(near[0] + 1.35, 0.04, near[2]) * 0.14, near - v(near[0] + 1.35, 0.04, near[2]), 0.17, 0.06, IRON, fit=False)
        elif name == 'pullbar1':
            s.rod(v(near[0], near[1], -0.62), v(near[0], near[1], 0.62), 0.018, STEEL, fit=False)
            for side in SIDES: s.rod(v(near[0], near[1], side * 0.62), v(near[0], 0.02, side * 0.62), 0.022, IRON, fit=False)
        elif name == 'side1': s.rod(near - v(0.7, 0, 0), near + v(0.7, 0, 0), 0.014, STEEL); [s.disc(near + v(k * 0.62, 0, 0), v(1, 0, 0), 0.17, 0.05, IRON) for k in SIDES]
        elif name == 'jefferson': c = (j['knee', 0] + j['knee', 1]) / 2 * v(1, 0, 1) + v(0, h[1], 0); s.rod(c - v(0.75, 0, 0), c + v(0.75, 0, 0), 0.014, STEEL); [s.disc(c + v(k * 0.65, 0, 0), v(1, 0, 0), 0.18, 0.05, IRON) for k in SIDES]
        elif name == 'chains': [line(s, h + Z * k * 0.62, v(h[0], 0.02, k * 0.62), STEEL, 0.02) for k in SIDES]
        elif name == 'bandbar': [line(s, h + Z * k * 0.55, v(h[0], n[0], k * 0.55), ACCENT, 0.014) for k in SIDES]
        elif name == 'thighplate': s.disc((j['hip', 0] + j['knee', 1]) / 2 + up * 0.1, up, 0.17, 0.05, IRON)
        elif name == 'kbup': kettlebell(s, near, v(0, -1, 0))
        elif name == 'roll': s.rod(h - Z * 0.24, h + Z * 0.24, 0.018, WOOD); line(s, h, h - up * 0.5); s.disc(h - up * 0.55, Z, 0.12, 0.04, IRON)
        elif name == 'armpads': [s.rod(p - v(0.24, 0.05, 0), p - v(0, 0.05, 0), 0.04, PAD) for p in (near, far)]
        elif name == 'straplegs': [line(s, j['ankle', i], v(j['ankle', i][0], 2.0, 0), ACCENT, 0.01) for i in (0, 1)]
        elif name == 'boxside': [s.box(v(p[0], 0.07, p[2] + k * 0.3), (0.3, 0.14, 0.2), WOOD) for p, k in ((near, 1), (far, -1))]
        elif name == 'kickboard': s.box(h + v(0.05, -0.04, 0), (0.4, 0.05, 0.3), ACCENT)
        elif name == 'boat': s.egg(v(-1.1, 0.3, 0), v(1.6, 0.3, 0), 0.24, 0.3, STEEL, fit=False); [s.rod(p, v(p[0] + 0.1, 0.25, k * 1.1), 0.018, WOOD, fit=False) for p, k in ((near, 1), (far, -1))]
        elif name == 'crank': c = v(0.78, 0.42, 0); s.disc(c, Z, 0.15, 0.1, ACCENT); s.rod(c, v(0.8, 0.02, 0), 0.04, IRON); s.rod(v(0, 0.1, 0), v(0.8, 0.1, 0), 0.03, IRON)
        elif name == 'exballside': p = j['elbow', 0]; s.ball(v(p[0] + 0.05, 0.26, p[2] + 0.1), 0.26, ACCENT)
        elif name == 'ballfoot': p = j['toe', 0]; s.ball(v(p[0] - 0.06, 0.05, p[2]), 0.05, ACCENT)
        elif name == 'footstrap': [line(s, p, j['toe', i], ACCENT, 0.011) for i, p in enumerate((near, far))]
        elif name == 'legstrap': line(s, near, j['toe', 0], ACCENT, 0.011)
        elif name == 'stick2': s.rod(near, far, 0.013, WOOD)
        elif name == 'thighpads':
            for i in (0, 1): s.disc(j['knee', i] + Z * SIDES[i] * (n[0] if n else 0.1), Z, 0.085, 0.05, PAD)
        elif name == 'lever':  # machine arm from the hands to a column
            col = v(n[0], n[1], 0)
            for p in (near, far): s.rod(p, col + v(0, 0, p[2] * 0.6), 0.016, STEEL, fit=False)
            s.box(v(n[0], 0.85, 0), (0.12, 1.7, 0.42), IRON, fit=False)
        elif name == 'rails':
            for side in SIDES: s.rod(v(h[0] if not n else n[0], 0.02, side * 0.7), v(h[0] if not n else n[0], 2.1, side * 0.7), 0.018, IRON, fit=False)
        elif name == 'shoulderpads':
            for i in (0, 1): s.box(j['shoulder', i] + up * 0.1, (0.16, 0.06, 0.12), PAD); s.rod(j['shoulder', i] + up * 0.1, j['shoulder', i] + v(-0.45, 0.14, 0), 0.02, IRON, fit=False)
        elif name == 'exball': s.ball(v(n[0], 0.3, 0), 0.3, ACCENT)
        elif name == 'ballat':  # under a part: 0 pelvis, 1 chest, 2 feet, 3 hands
            p = j[('pelvis', 'chest', 'feet', 'hands')[int(n[0])]]
            s.ball(v(p[0] + (n[1] if len(n) > 1 else 0), n[2] if len(n) > 2 else 0.29, 0), 0.29, ACCENT)
        elif name == 'roller':  # under a joint: 0 calf, 1 thigh, 2 hip, 3 back, 4 neck, 5 arm, 6 foot
            p = [(j['knee', 0] + j['ankle', 0]) / 2, (j['hip', 0] + j['knee', 0]) / 2, j['pelvis'], j['chest'] - j['up'] * 0.15, j['neck'], (j['shoulder', 0] + j['elbow', 0]) / 2, j['toe', 0]][int(n[0])]
            s.rod(v(p[0], 0.075, -0.24), v(p[0], 0.075, 0.24), 0.075, ACCENT, caps=False)
        elif name == 'wheel': s.disc(h - up * 0.02, Z, 0.09, 0.05, ACCENT); s.rod(h - Z * 0.17, h + Z * 0.17, 0.014, IRON)
        elif name == 'wall': s.box(v(n[0] + 0.03, 1.0, 0 if n[0] < 0 else -0.45), (0.06, 2.0, 1.1 if n[0] < 0 else 0.6), FLOOR_RUBBER, fit=False)  # stops short of hiding the body
        elif name == 'post': s.rod(v(h[0], 0, h[2] if not n else n[0]), v(h[0], 2.0, h[2] if not n else n[0]), 0.03, IRON, fit=False)
        elif name == 'sled': s.box(v(h[0] + 0.32, 0.08, 0), (0.7, 0.1, 0.55), IRON); [s.rod(v(h[0] + 0.02, 0.1, p[2]), p + up * 0.08, 0.02, STEEL) for p in (near, far)]; s.disc(v(h[0] + 0.4, 0.2, 0), up, 0.18, 0.12, STEEL)
        elif name == 'drag': 
            c = v(n[0], 0.1, 0); s.box(c, (0.55, 0.12, 0.5), IRON, fit=False); s.disc(c + up * 0.11, up, 0.17, 0.1, STEEL, fit=False)
            src = (near, far) if len(n) < 2 else (j['pelvis'],); [line(s, p, c + up * 0.04) for p in src]
        elif name == 'stone': s.ball(h + j['front'] * 0.1, 0.2, STEEL)
        elif name == 'log': s.rod(h + j['front'] * 0.02 - Z * 0.55, h + j['front'] * 0.02 + Z * 0.55, 0.11, WOOD, caps=False)
        elif name == 'tire': s.disc(v(h[0] + n[0], n[1], 0), v(np.sin(np.radians(n[2])), np.cos(np.radians(n[2])), 0), 0.5, 0.24, IRON); s.disc(v(h[0] + n[0], n[1], 0), v(np.sin(np.radians(n[2])), np.cos(np.radians(n[2])), 0), 0.24, 0.25, STEEL)
        elif name == 'frame':  # farmer / yoke handles
            for p in (near, far): s.rod(p - v(0.32, 0, 0), p + v(0.32, 0, 0), 0.02, STEEL); [s.disc(p + v(x, 0, 0), v(1, 0, 0), 0.16, 0.05, IRON) for x in (-0.28, 0.28)]
        elif name == 'yoke': b = mid_sh + up * 0.05 - j['front'] * 0.1; s.rod(b - Z * 0.6, b + Z * 0.6, 0.035, IRON, fit=False); [s.rod(b + Z * k * 0.6, v(b[0], 0.12, k * 0.6), 0.03, IRON, fit=False) for k in SIDES]
        elif name == 'bag': s.rod(v(n[0], 0.75, 0), v(n[0], 1.75, 0), 0.17, ACCENT); line(s, v(n[0], 1.9, 0), v(n[0], 2.4, 0))
        elif name == 'ropes':
            for p in (near, far):
                pts = [p + (v(1.6, 0.04, p[2] * 0.5) - p) * k + up * 0.13 * np.sin(k * 14 + (0 if p is near else 2.5)) * (1 - k) for k in np.linspace(0, 1, 11)]
                [s.rod(a, b, 0.018, ACCENT, fit=False) for a, b in zip(pts, pts[1:])]
        elif name == 'jumprope':
            pts = [v(0.05 + n[1] * np.sin(a), 1.0 - (1.0 - n[0]) * np.sin(a) if n[0] < 1 else 1.0 + (n[0] - 1.0) * np.sin(a), 0.5 * np.cos(a)) for a in np.linspace(0, np.pi, 13)]
            pts[0], pts[-1] = near, far; [s.rod(a, b, 0.009, ACCENT) for a, b in zip(pts, pts[1:])]
        elif name == 'rope': s.rod(v(h[0], 0, 0), v(h[0], 2.8, 0), 0.02, WOOD, fit=False)
        elif name == 'treadmill': s.box(v(0, 0.05, 0), (1.45, 0.1, 0.6), IRON); s.rod(v(0.62, 0.1, 0.27), v(0.72, 1.15, 0.27), 0.025, STEEL); s.rod(v(0.62, 0.1, -0.27), v(0.72, 1.15, -0.27), 0.025, STEEL); s.box(v(0.72, 1.18, 0), (0.12, 0.2, 0.6), IRON)
        elif name == 'bike':
            hub = v(n[0], n[1], 0); s.disc(v(hub[0] + 0.42, 0.32, 0), Z, 0.28, 0.05, IRON); s.rod(hub, v(j['pelvis'][0], j['pelvis'][1] - 0.13, 0), 0.026, STEEL)
            s.rod(hub, v(hub[0] + 0.42, 0.32, 0), 0.026, STEEL); s.rod(v(hub[0] + 0.42, 0.32, 0), v(h[0], h[1], 0), 0.024, STEEL); s.rod(h - Z * 0.2, h + Z * 0.2, 0.014, STEEL)
            s.box(v(j['pelvis'][0], j['pelvis'][1] - 0.12, 0), (0.24, 0.05, 0.17), PAD); s.disc(hub, Z, 0.09, 0.03, ACCENT); s.box(v(hub[0] + 0.05, 0.02, 0), (1.0, 0.04, 0.4), IRON) if len(n) < 3 else s.disc(v(hub[0] - 0.5, 0.32, 0), Z, 0.28, 0.05, IRON)
        elif name == 'rower': s.rod(v(-0.7, 0.24, 0), v(1.05, 0.2, 0), 0.035, STEEL, fit=False); s.disc(v(1.1, 0.34, 0), Z, 0.23, 0.14, IRON, fit=False); line(s, v(1.05, 0.42, 0), h); s.rod(h - Z * 0.22, h + Z * 0.22, 0.013, STEEL); s.box(v(j['pelvis'][0], j['pelvis'][1] - 0.13, 0), (0.24, 0.05, 0.22), PAD)
        elif name == 'stairs': [s.box(v(0.08 + 0.27 * k, 0.1 * (k + 1) * 0.95, 0), (0.27, 0.19 * (k + 1), 0.62), IRON, fit=False) for k in range(-1, 4)]
        elif name == 'elliptical':
            for i in (0, 1): s.box(j['ankle', i] + v(0.05, -0.08, 0), (0.36, 0.04, 0.14), IRON); s.rod(j['hand', i] + up * 0.06, v(0.62, 0.35, SIDES[i] * 0.2), 0.018, STEEL)
            s.disc(v(0.72, 0.36, 0), Z, 0.3, 0.12, IRON)
        elif name == 'water': s.box(v(j['pelvis'][0], n[0] - 0.25, 0), (3.6, 0.5, 2.4), WATER, fit=False)
        elif name == 'hurdle': s.rod(v(n[0], n[1], -0.35), v(n[0], n[1], 0.35), 0.018, ACCENT); [s.rod(v(n[0], n[1], z), v(n[0], 0, z), 0.015, STEEL) for z in (-0.35, 0.35)]
        elif name == 'cone': s.disc(v(n[0], 0.09, n[1] if len(n) > 1 else 0), up, 0.07, 0.18, ACCENT)
        elif name == 'board': s.rod(v(-0.02, 0.05, -0.3), v(-0.02, 0.05, 0.3), 0.05, ACCENT, caps=False); s.box(v(0.03, 0.115, 0), (0.42, 0.03, 0.62), WOOD)
        elif name == 'chair': s.box(v(n[0], 0.44, 0), (0.42, 0.05, 0.42), WOOD); s.box(v(n[0] - 0.2 * n[1], 0.7, 0), (0.04, 0.55, 0.42), WOOD); [s.rod(v(n[0] + a * 0.18, 0, b * 0.18), v(n[0] + a * 0.18, 0.42, b * 0.18), 0.018, WOOD) for a in SIDES for b in SIDES]
        elif name == 'headband': line(s, j['head'] + j['headdir'] * 0.05, j['head'] + v(*n[:2], 0)); s.disc(j['head'] + v(*n[:2], 0), v(1, 0, 0), 0.12, 0.05, IRON)
        elif name == 'headplate': s.disc(j['head'] + v(0, 0.13, 0), up, 0.14, 0.04, IRON)
        elif name == 'pack': s.box(j['chest'] - j['up'] * 0.16 - j['front'] * 0.19, (0.2, 0.42, 0.3), ACCENT, j['up'])
        elif name == 'skates': [s.disc(j['ankle', i] + v(x, -0.085, 0), Z, 0.032, 0.03, ACCENT) for i in (0, 1) for x in (-0.03, 0.04, 0.11)]
        elif name == 'hammer': d = unit(h - mid_sh) if not n else unit(v(*n[:2], 0)); s.rod(h - d * 0.12, h + d * 0.55, 0.016, WOOD); s.disc(h + d * 0.55, np.cross(d, Z), 0.055, 0.2, IRON)
        else: raise ValueError(item)


def n_(n):
    return v(n[0], n[1], 0) if len(n) > 1 else v(0, 0, 0)


def build(pose, items):
    s = Scene()
    j = solve(pose)
    draw_body(s, j)
    equip(s, j, items, pose)
    return s
