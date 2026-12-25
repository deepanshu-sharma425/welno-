"""Turns the angles in poses.py into joint positions, and places equipment around them.

World axes: x is the way the body faces, y is up, z points at the viewer's side. Lengths are in metres.
"""
import numpy as np
from shapes import ACCENT, FLOOR_RUBBER, IRON, PAD, RUBBER, STEEL, STONE, WATER, WOOD, unit, v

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
    j = {'pelvis': v(0, 0, 0), 'level': across}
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
        # Which way the inside of the elbow and the kneecap would face if the limb were straight, and how far the shoulder is shrugged.
        j['pit', i], j['kneecap', i], j['lift', i] = turn(swing(ua - off + 90, 0, side)), swing(g('th') + 90, 0, side), g('lift')
        for name, p in dict(shoulder=shoulder, elbow=e, wrist=w, hand=h, hip=hip, knee=k, ankle=a, toe=toe).items():
            j[name, i] = p
    if q['roll']:
        r = np.radians(q['roll'])
        m = np.array([[1, 0, 0], [0, np.cos(r), -np.sin(r)], [0, np.sin(r), np.cos(r)]])
        j = {k: p if k[0] == 'lift' else m @ p for k, p in j.items()}
    hands = (j['hand', 0] + j['hand', 1]) / 2
    feet = min(j['ankle', 0][1], j['ankle', 1][1]) - 0.05
    low = min(min(j[n, i][1] - r for n, r in (('hand', .035), ('elbow', .05), ('knee', .065), ('ankle', .05), ('toe', .035)) for i in (0, 1)),
              j['pelvis'][1] - 0.10, j['chest'][1] - 0.11, j['head'][1] - 0.11)
    base = {'low': low, 'near-hand': j['hand', 0][1], 'hands': hands[1], 'pelvis': j['pelvis'][1], 'feet': feet, 'near': j['ankle', 0][1] - 0.05, 'far': j['ankle', 1][1] - 0.05}[q['at']]
    ax = q.get('ax') or {'hands': 'hands', 'near-hand': 'near-hand', 'pelvis': 'pelvis'}.get(q['at'], 'feet')
    x = {'hands': hands[0], 'near-hand': j['hand', 0][0], 'pelvis': j['pelvis'][0], 'feet': (j['ankle', 0][0] + j['ankle', 1][0]) / 2, 'far': j['ankle', 1][0], 'near': j['ankle', 0][0], 'knee': j['knee', 1][0]}[ax]
    move = v(-x, q['y'] - base, 0)
    for k in j:
        if k not in ('up', 'across', 'level', 'front', 'headdir') and k[0] not in ('pit', 'kneecap', 'lift'):
            j[k] = j[k] + move
    j['hands'] = (j['hand', 0] + j['hand', 1]) / 2
    j['feet'] = (j['ankle', 0] + j['ankle', 1]) / 2
    return j


def _twist(d, up, tw):
    return d * np.cos(tw) + np.cross(up, d) * np.sin(tw) + up * (up @ d) * (1 - np.cos(tw))


# --- equipment -------------------------------------------------------------------------------------------------------
Z = v(0, 0, 1)


def barbell(s, at, r=0.2, length=1.75):
    at = np.asarray(at, float)
    s.rod(at - Z * length / 2, at + Z * length / 2, 0.0125, STEEL)
    big = min(r, .2) if length > 1.2 else r
    for side in SIDES:
        s.plate(at + Z * side * (length / 2 - 0.135), Z, big, 0.045)
        s.plate(at + Z * side * (length / 2 - 0.095), Z, big * 0.72, 0.032)
        s.disc(at + Z * side * (length / 2 - 0.175), Z, 0.034, 0.02, STEEL)
        s.rod(at + Z * side * (length / 2 - 0.17), at + Z * side * (length / 2 + 0.01), 0.02, STEEL)
        s.disc(at + Z * side * (length / 2 - 0.068), Z, 0.036, 0.016, IRON)


def dumbbell(s, at, axis=Z, r=0.058):
    axis = unit(np.asarray(axis, float))
    s.rod(at - axis * 0.09, at + axis * 0.09, 0.0145, STEEL)
    for side in SIDES:
        s.hexagon(at + axis * side * 0.108, axis, r, 0.085)
        s.disc(at + axis * side * 0.062, axis, 0.024, 0.01, STEEL)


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


def legs(s, c, along):
    """Two posts under a level bench, or one under a sloped one."""
    for way in ((-.27, .27) if abs(along[1]) < .3 else (0,)):
        stand(s, c + along * way)


# Where a barbell rests when the hands don't carry it.
RESTED = {'bbback', 'bbfront', 'bbhip', 'bbthigh'}


def equip(s, j, items, q):
    h, up = j['hands'], v(0, 1, 0)
    near, far = j['hand', 0], j['hand', 1]
    mid_sh = (j['shoulder', 0] + j['shoulder', 1]) / 2
    for item in items.split():
        name, _, arg = item.partition(':')
        n = [float(x) for x in arg.split(',')] if arg else []
        if name == 'bb':
            if not RESTED & {i.partition(':')[0] for i in items.split()}: barbell(s, h, *(n or [0.2]))
        elif name == 'ez': barbell(s, h, 0.11, 0.95)
        elif name == 'bbback': barbell(s, mid_sh - j['front'] * 0.13 + j['up'] * 0.045)
        elif name == 'bbfront': barbell(s, mid_sh + j['front'] * 0.13 + j['up'] * 0.03)
        elif name == 'bbhip': barbell(s, j['pelvis'] + j['front'] * 0.13)
        elif name == 'bbthigh': barbell(s, (j['knee', 0] + j['knee', 1]) / 2 + up * 0.09 - v(0.05, 0, 0))
        elif name == 'landmine':
            s.rod(v(h[0] + 1.35, 0.04, 0), h, 0.016, STEEL, fit=False); s.plate(h * 0.86 + v(h[0] + 1.35, 0.04, 0) * 0.14, h - v(h[0] + 1.35, 0.04, 0), 0.17, 0.06)
        elif name in ('db', 'db1', 'dbn', 'dbn1'):
            for p in ((near, far) if name in ('db', 'dbn') else (near,)):
                dumbbell(s, p, np.cross(Z, p - j['wrist', 0 if p is near else 1]) if 'n' in name else Z)
        elif name == 'dbc': dumbbell(s, clear(j, h, .09), up)
        elif name in ('kb', 'kb1'):
            for p in ((near, far) if name == 'kb' else (near,)):
                high = p[1] > mid_sh[1] + 0.12
                kettlebell(s, p, up if not high else v(0.75, 0.5, 0))
        elif name == 'kbc': kettlebell(s, clear(j, h, .12))
        elif name == 'plate': s.plate(clear(j, h, .04), v(1, 0, 0) if h[1] > 0.6 else up, 0.17, 0.04)
        elif name == 'plates':
            for p in (near, far): s.plate(p - up * 0.12, v(0, 0, 1), 0.15, 0.04)
        elif name == 'mball': s.ball(ball_of(j), 0.135, ACCENT)
        elif name == 'mball1': s.ball(near + unit(near - j['elbow', 0]) * 0.09, 0.12, ACCENT)
        elif name == 'handles':
            for p, k in ((near, 1), (far, -1)):
                s.rod(p - v(.09, 0, 0), p + v(.09, 0, 0), .014, STEEL)
                s.rod(p + v(-.08, 0, 0), v(p[0] - .08, j['pelvis'][1] - .16, k * .12) if j['up'][1] > .3 else v(j['chest'][0] - .05, j['pelvis'][1] - .17, k * .1), .014, STEEL)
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
        elif name == 'ankle': line(s, v(n[0], n[1], .95 if abs(n[0]) < .1 else 0), j['ankle', 0]); s.box(v(n[0] + 0.08 * np.sign(n[0]), 0.6, .95 if abs(n[0]) < .1 else 0), (0.09, 1.2, 0.12), IRON, fit=False)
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
            for p in (near, far): line(s, p, v(p[0], 2.6 if name == 'rings' else 2.0, p[2] * 0.6), ACCENT if name == 'straps' else STEEL, 0.01); (s.rod(p - unit(np.cross(Z, p - j['wrist', 0 if p is near else 1])) * .07, p + unit(np.cross(Z, p - j['wrist', 0 if p is near else 1])) * .07, .016, IRON) if name == 'straps' else s.ring(p + v(0, .09, 0), Z, .09, .014, WOOD))
        elif name == 'dipbars':
            for p in (near, far): s.rod(p - v(0.35, 0, 0), p + v(0.3, 0, 0), 0.02, STEEL); s.rod(p - v(0.33, 0, 0), v(p[0] - 0.33, 0.02, p[2]), 0.02, IRON)
        elif name == 'bench':  # under the torso and hips, following the torso
            up_, back = j['up'], -j['front']
            if n:  # a fixed slope, for when the body moves off it
                a = np.radians(n[0]); up_ = v(np.sin(a), np.cos(a), 0); back = v(-np.cos(a), np.sin(a), 0)
            c = slab(s, j['pelvis'] - up_ * 0.12, j['pelvis'] + up_ * 0.86, back)
            legs(s, c + back * 0.04, up_)
        elif name == 'prone':
            c = slab(s, j['pelvis'] - j['up'] * 0.02, j['chest'] + j['up'] * 0.05, j['front'])
            legs(s, c + j['front'] * 0.04, j['up'])
        elif name == 'pronelegs': legs(s, slab(s, j['pelvis'] - j['up'] * 0.45, j['chest'], j['front']) + j['front'] * 0.04, j['up'])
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
        elif name == 'box' and len(n) > 2 and n[2] > 1:  # long enough to be a bench
            s.box(v(n[0], n[1] - .035, 0), (n[2], .07, .32), PAD)
            legs(s, v(n[0], n[1] - .07, 0), v(1, 0, 0))
        elif name == 'box': s.box(v(n[0], n[1] / 2, 0), (n[2] if len(n) > 2 else 0.45, n[1], 0.6), WOOD)
        elif name == 'platform': 
            f = (j['ankle', 0] + j['ankle', 1]) / 2; d = unit(f - (j['hip', 0] + j['hip', 1]) / 2) if not n else unit(v(n[0], n[1], 0))
            deep = max(max((j['toe', i] - f) @ d + abs((j['toe', i] - j['ankle', i]) @ d) * .3 for i in (0, 1)) + .035, .075)
            s.box(f + d * (deep + .025), (0.5, 0.05, 0.6), FLOOR_RUBBER, d)
        elif name == 'legpad': s.rod((j['ankle', 0] + j['ankle', 1]) / 2 - Z * 0.22 + n_(n), (j['ankle', 0] + j['ankle', 1]) / 2 + Z * 0.22 + n_(n), 0.05, PAD)
        elif name == 'hippad':
            c = (j['hip', 0] + j['hip', 1]) / 2 + (j['knee', 0] - j['hip', 0]) * 0.25 + v(0.13, -0.08, 0)
            s.rod(c - Z * 0.2, c + Z * 0.2, 0.06, PAD); s.rod(c, v(c[0], 0.03, 0), 0.03, IRON)
        elif name == 'landmine1': s.rod(v(near[0] + 1.35, 0.04, near[2]), near, 0.016, STEEL, fit=False); s.plate(near * 0.86 + v(near[0] + 1.35, 0.04, near[2]) * 0.14, near - v(near[0] + 1.35, 0.04, near[2]), 0.17, 0.06)
        elif name == 'pullbar1':
            s.rod(v(near[0], near[1], -0.62), v(near[0], near[1], 0.62), 0.018, STEEL, fit=False)
            for side in SIDES: s.rod(v(near[0], near[1], side * 0.62), v(near[0], 0.02, side * 0.62), 0.022, IRON, fit=False)
        elif name == 'side1': s.rod(near - v(0.7, 0, 0), near + v(0.7, 0, 0), 0.014, STEEL); [s.plate(near + v(k * 0.62, 0, 0), v(1, 0, 0), 0.17, 0.05) for k in SIDES]
        elif name == 'jefferson': c = (j['knee', 0] + j['knee', 1]) / 2 * v(1, 0, 1) + v(0, h[1], 0); s.rod(c - v(0.75, 0, 0), c + v(0.75, 0, 0), 0.014, STEEL); [s.plate(c + v(k * 0.65, 0, 0), v(1, 0, 0), 0.18, 0.05) for k in SIDES]
        elif name == 'chains': [line(s, h + Z * k * 0.62, v(h[0], 0.02, k * 0.62), STEEL, 0.02) for k in SIDES]
        elif name == 'bandbar': [line(s, h + Z * k * 0.55, v(h[0], n[0], k * 0.55), ACCENT, 0.014) for k in SIDES]
        elif name == 'thighplate': s.plate((j['hip', 0] + j['knee', 1]) / 2 + up * 0.1, up, 0.17, 0.05)
        elif name == 'kbup': kettlebell(s, near, v(0, -1, 0))
        elif name == 'roll': s.rod(h - Z * 0.24, h + Z * 0.24, 0.018, WOOD); line(s, h, h - up * 0.5); s.disc(h - up * 0.55, Z, 0.12, 0.04, IRON)
        elif name == 'armpads':
            for p in (near, far): s.rod(p - v(0.3, 0.075, 0), p - v(0.06, 0.075, 0), 0.04, PAD); s.rod(p - v(0.02, 0.075, 0), p + v(-0.02, .05, 0), .015, IRON); s.rod(p - v(0.34, 0.075, 0), p * v(1, 0, 1) - v(.34, 0, 0), .025, IRON); s.rod(p - v(0.34, 0.075, 0), p - v(0.02, 0.075, 0), .018, IRON)
        elif name == 'ankleband': s.rod(v(n[0], 0, 0), v(n[0], 1, 0), .025, IRON, fit=False); [line(s, j['ankle', i], v(*n[:2], 0), ACCENT, 0.011) for i in (0, 1)]
        elif name == 'straplegs': [line(s, j['ankle', i], v(j['ankle', i][0], 2.0, 0), ACCENT, 0.01) for i in (0, 1)]
        elif name == 'boxside': [s.box(v(p[0], 0.07, p[2] + k * 0.3), (0.3, 0.14, 0.2), WOOD) for p, k in ((near, 1), (far, -1))]
        elif name == 'kickboard': s.box(h + v(0.05, -0.04, 0), (0.4, 0.05, 0.3), ACCENT)
        elif name == 'boat': s.egg(v(-1.1, 0.24, 0), v(1.6, 0.24, 0), 0.2, 0.27, WOOD, fit=False); [s.rod(p, v(p[0] + 0.1, 0.25, k * 1.1), 0.018, WOOD, fit=False) for p, k in ((near, 1), (far, -1))]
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
        elif name == 'wall': s.box(v(n[0] + 0.03, 1.0, 0), (0.06, 2.0, 1.3), FLOOR_RUBBER, fit=False)
        elif name == 'post': s.rod(pole(j, n) * v(1, 0, 1), pole(j, n) * v(1, 0, 1) + v(0, 2, 0), 0.025, IRON, fit=False)
        elif name == 'sled': s.box(v(h[0] + 0.32, 0.08, 0), (0.7, 0.1, 0.55), IRON); [s.rod(v(h[0] + 0.02, 0.1, p[2]), p + up * 0.08, 0.02, STEEL) for p in (near, far)]; s.disc(v(h[0] + 0.4, 0.2, 0), up, 0.18, 0.12, STEEL)
        elif name == 'drag': 
            c = v(n[0], 0.1, 0); s.box(c, (0.55, 0.12, 0.5), IRON, fit=False); s.disc(c + up * 0.11, up, 0.17, 0.1, STEEL, fit=False)
            src = (near, far) if len(n) < 2 else (j['pelvis'],); [line(s, p, c + up * 0.04) for p in src]
        elif name == 'stone': s.ball(h + j['front'] * 0.1, 0.2, STONE)
        elif name == 'log': s.rod(h + j['front'] * 0.02 - Z * 0.55, h + j['front'] * 0.02 + Z * 0.55, 0.11, WOOD, caps=False)
        elif name == 'tire': s.disc(v(h[0] + n[0], n[1], 0), v(np.sin(np.radians(n[2])), np.cos(np.radians(n[2])), 0), 0.5, 0.24, IRON); s.disc(v(h[0] + n[0], n[1], 0), v(np.sin(np.radians(n[2])), np.cos(np.radians(n[2])), 0), 0.22, 0.244, RUBBER)
        elif name == 'frame':  # farmer / yoke handles
            for p in (near, far): s.rod(p - v(0.32, 0, 0), p + v(0.32, 0, 0), 0.02, STEEL); [s.plate(p + v(x, 0, 0), v(1, 0, 0), 0.16, 0.05) for x in (-0.28, 0.28)]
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
        elif name == 'water': s.box(v(j['pelvis'][0], n[0] / 2 - .02, 0), (3.6, n[0], 2.4), WATER, fit=False)
        elif name == 'hurdle': s.rod(v(n[0], n[1], -0.35), v(n[0], n[1], 0.35), 0.018, ACCENT); [s.rod(v(n[0], n[1], z), v(n[0], 0, z), 0.015, STEEL) for z in (-0.35, 0.35)]
        elif name == 'cone': s.disc(v(n[0], 0.09, n[1] if len(n) > 1 else 0), up, 0.07, 0.18, ACCENT)
        elif name == 'board': s.rod(v(-0.02, 0.05, -0.3), v(-0.02, 0.05, 0.3), 0.05, ACCENT, caps=False); s.box(v(0.03, 0.115, 0), (0.42, 0.03, 0.62), WOOD)
        elif name == 'chair': s.box(v(n[0], 0.44, 0), (0.42, 0.05, 0.42), WOOD); s.box(v(n[0] - 0.2 * n[1], 0.7, 0), (0.04, 0.55, 0.42), WOOD); [s.rod(v(n[0] + a * 0.18, 0, b * 0.18), v(n[0] + a * 0.18, 0.42, b * 0.18), 0.018, WOOD) for a in SIDES for b in SIDES]
        elif name == 'headband': line(s, j['head'] + j['headdir'] * 0.05, j['head'] + v(*n[:2], 0)); s.disc(j['head'] + v(*n[:2], 0), v(1, 0, 0), 0.12, 0.05, IRON)
        elif name == 'headplate':
            at, face = j['headplate']
            s.plate(at, face, 0.14, 0.04)
        elif name == 'pack': s.box(j['chest'] - j['up'] * 0.16 - j['front'] * 0.19, (0.2, 0.42, 0.3), ACCENT, j['up'])
        elif name == 'skates':
            for i in (0, 1):
                t = unit(j['toe', i] - j['ankle', i])
                down = np.cross(t, Z)
                s.box(j['ankle', i] + t * .055 + down * .09, (.018, .25, .05), IRON, t)
                for x in (-0.05, 0.02, 0.09, 0.16): s.disc(j['ankle', i] + t * x + down * .115, Z, 0.034, 0.024, ACCENT)
        elif name == 'hammer': d = unit(h - mid_sh) if not n else unit(v(*n[:2], 0)); s.rod(h - d * 0.12, h + d * 0.55, 0.016, WOOD); s.disc(h + d * 0.55, np.cross(d, Z), 0.055, 0.2, IRON)
        else: raise ValueError(item)


def n_(n):
    return v(n[0], n[1], 0) if len(n) > 1 else v(0, 0, 0)


# --- hands -----------------------------------------------------------------------------------------------------------
UNDER = ('curl', 'chin', 'pullup-close', 'inverted-under')


def clear(j, p, r):
    """Moves something held close in front of the body forwards, until it is outside it."""
    if abs(j['up'][1]) < .7 or (p - j['pelvis']) @ j['front'] < -.06:
        return p
    front = lambda a, b, thick: np.interp(p[1], *zip(*sorted([(a[1], a[0]), (b[1], b[0])]))) + thick
    k = (j['knee', 0] + j['knee', 1]) / 2
    edge = front(j['pelvis'], j['chest'], .13) if p[1] > j['pelvis'][1] else front(k, j['pelvis'], .1)
    return v(max(p[0], edge + r), p[1], p[2])


def ball_of(j):
    """Where a ball sits that both hands hold."""
    return j['hands'] + unit(j['hands'] - (j['shoulder', 0] + j['shoulder', 1]) / 2) * .06


def pole(j, n):
    """The spot on an upright pole beside the hands. n[0] says which side of the body it stands on."""
    z = n[0] if n else j['hands'][2]
    who = [i for i in (0, 1) if abs(j['hand', i][2] - z) < .3 and j['hand', i][0] > .15] or [0, 1]
    return v(np.mean([j['hand', i][0] for i in who]), 0, z)


def grips(j, items, name=''):
    """What each hand does. To hold something: which way the bar runs, how thick it is, and whether the palm faces the shoulder ('under') or away."""
    words = [i.partition(':') for i in items.split()]
    args = {w: [float(x) for x in a.split(',')] if a else [] for w, _, a in words}
    middle, hands = (j['shoulder', 0] + j['shoulder', 1]) / 2, j['hands']
    kind = 'under' if name.startswith(UNDER) else 'over'
    UP, AHEAD = v(0, 1, 0), v(1, 0, 0)
    out = []
    for i, side in enumerate(SIDES):
        hand, wrist = j['hand', i], j['wrist', i]
        way = unit(hand - wrist)
        hold = lambda axis=Z, **k: {'kind': kind, 'axis': axis, 'r': .013, **k}

        def against(c, r, z=None):
            """A flat hand on the side of something round."""
            near = hand if z is None else v(hand[0], hand[1], side * z)
            on = unit(c - near)
            return dict(kind='flat', on=on, way=way, at=c - on * r, thumb=.15)
        g = dict(kind='open')
        for n, a in args.items():
            if n in ('bbback', 'bbfront'):
                bar = middle + (j['front'] * -.13 + j['up'] * .045 if n == 'bbback' else j['front'] * .13 + j['up'] * .03)
                g = hold(kind='over', at=v(bar[0], bar[1], hand[2]), curl=1 if n == 'bbback' else .75)
            elif n == 'bbhip':
                bar = j['pelvis'] + j['front'] * .13
                g = hold(kind='over', at=v(bar[0], bar[1], side * .36))
            elif n in ('bb', 'ez', 'latbar', 'stick', 'stick2', 'lever', 'rails', 'pull', 'cables', 'cable', 'band', 'roll', 'landmine', 'rower', 'bike', 'wheel', 'footstrap') or (n == 'drag' and len(a) < 2):
                if not (n == 'bb' and RESTED & set(args)):
                    g = hold()
            elif n in ('pullbar', 'lowbar') or (n == 'pullbar1' and i == 0):
                g = hold(r=.018)
            elif n in ('db', 'kb') or (n in ('db1', 'kb1', 'cable1', 'landmine1', 'legstrap') and i == 0):
                g = hold()
            elif n in ('dbn', 'plates', 'straps', 'rings', 'sled') or (n == 'dbn1' and i == 0):
                g = hold(np.cross(Z, way), at=hand - UP * .01 if n == 'plates' else hand)
            elif n in ('dipbars', 'frame', 'handles') or (n == 'side1' and i == 0):
                g = hold(AHEAD)
            elif n == 'armpads':
                g = hold(UP)
            elif n == 'jefferson':
                g = hold(AHEAD, at=v(hand[0], hands[1], ((j['knee', 0] + j['knee', 1]) / 2)[2]))
            elif n == 'kbc':
                g = hold(at=clear(j, hands, .12) + Z * side * .036, curl=.95)
            elif n == 'headplate' and n in j:
                at, face = j[n]
                g = hold(j['headdir'], at=at + Z * side * .13, r=.022, curl=.7)
            elif n == 'dbc':
                g = dict(kind='flat', on=-Z * side, way=way, at=clear(j, hands, .09) + Z * side * .02, thumb=.5, curl=.45)
            elif n == 'mball':
                g = against(ball_of(j), .135, .3)
            elif n == 'mball1' and i == 0:
                g = dict(kind='flat', on=unit(hand - j['elbow', 0]), way=-j['front'], at=hand - unit(hand - j['elbow', 0]) * .03, thumb=.15, curl=.3)
            elif n == 'stone':
                g = against(hands + j['front'] * .1, .2, .3)
            elif n == 'plate':
                g = hold(UP if hands[1] > .6 else AHEAD, at=clear(j, hands, .04) + Z * side * .155, r=.022, curl=.7)
            elif n == 'ballat' and a[0] == 3:
                c = v(hands[0] + (a[1] if len(a) > 1 else 0), a[2] if len(a) > 2 else .29, 0)
                if np.linalg.norm(hand - c) < .45:
                    g = against(c, .29)
            elif n == 'rope':
                g = hold(UP, at=v(hands[0], hand[1], 0), r=.02)
            elif n == 'ropes':
                g = hold(AHEAD, r=.018)
            elif n == 'boat':
                g = hold(v(hand[0] + .1, .25, side * 1.1) - hand, r=.018)
            elif n == 'post' and hand[1] > .4 and abs(hand[2] - pole(j, a)[2]) < .32 and abs(hand[0] - pole(j, a)[0]) < .2:
                g = hold(UP, at=pole(j, a) + v(0, hand[1] + (.05 * side if not a else 0), 0), r=.025)
            elif n == 'wall' and a[0] > 0 and hand[0] > a[0] - .15 and hand[1] > .2:
                g = dict(kind='flat', on=AHEAD, way=UP + Z * .1 * side, at=v(a[0], hand[1], hand[2]), thumb=-.3)
        out.append(g)
    return out


def settle(j, holds, items):
    """Lays empty hands flat on the floor, box or bench they press on. A flat hand is lower than a pointed one, so the body comes down to meet it."""
    names = [i.partition(':')[0] for i in items.split()]
    raised = 'boxhands' in names or 'hipbench' in names
    pressed = []
    for i in (0, 1):
        down = unit(j['wrist', i] - j['elbow', i])
        if holds[i]['kind'] == 'open' and down[1] < -.5 and (raised or j['hand', i][1] < .17):
            ahead = (j['up'] if abs(j['up'][1]) < .97 else j['front']) * [1, 0, 1]
            if 'hipbench' in names or j['up'][1] < -.97:
                ahead = v(1, 0, 0) if 'hipbench' in names else -j['front'] * [1, 0, 1]
            holds[i] = dict(kind='flat', thumb=-.55, on=v(0, -1, 0), way=unit(ahead) + v(0, 0, .12 * SIDES[i]), at=j['hand', i] * [1, 0, 1] + [0, j['hand', i][1] - .035 if raised else 0, 0])
            pressed.append(i)
    if not pressed:
        return j
    knees = min(j['knee', 0][1], j['knee', 1][1]) < .1
    pivot = (j['knee', 0] + j['knee', 1]) / 2 if knees else (j['toe', 0] + j['toe', 1]) / 2
    short = max(np.linalg.norm(j['shoulder', i] + j['front'] * .015 - holds[i]['at'] - [0, .034, 0]) - (UPPER + FORE) * 1.02 for i in pressed)
    if short <= 0:
        return j
    arm = (j['shoulder', 0] + j['shoulder', 1]) / 2 - pivot
    fixed = ('up', 'across', 'level', 'front', 'headdir')
    if abs(arm[0]) < .25:
        return {k: p if k in fixed or k[0] in ('pit', 'kneecap', 'lift', 'toesflat') else p - [0, short, 0] for k, p in j.items()}
    a = -short / arm[0]
    m = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    return {k: p if k[0] in ('lift', 'toesflat') else m @ p if k in fixed or k[0] in ('pit', 'kneecap') else pivot + m @ (p - pivot) for k, p in j.items()}
