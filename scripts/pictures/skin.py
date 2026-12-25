"""The app's detailed body with a skeleton inside, so it can be put into any pose.

The figure comes from MakeHuman (CC0, no rights reserved) and its muscles from ../build-body.py.
World axes: x is the way it faces, y is up, z points at the viewer's side, which is its right. Lengths are in metres.
"""
import importlib.util
import json
from pathlib import Path

import numpy as np
from body import FORE, SHIN, SIDES, THIGH, TORSO, UPPER, unit, v

MIDDLE = ['pelvis', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head']
FINGERS = [f'finger{f}-{k}' for f in range(1, 6) for k in (1, 2, 3)]
LIMB = ['clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', *FINGERS,
        'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toes']
# One column of weights for each: the middle, then the left side, then the right.
BONES = [*MIDDLE, *(b + '.L' for b in LIMB), *(b + '.R' for b in LIMB)]
AT = {b: i for i, b in enumerate(BONES)}
SWAP = np.array([AT[b[:-1] + ('R' if b[-1] == 'L' else 'L')] if b[-2] == '.' else i for i, b in enumerate(BONES)])
# From MakeHuman's axes (left, up, front, in cm) to ours.
TURN = np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]]) / 100


def group(bone):
    """The bone here that a bone of MakeHuman's belongs to. Its face, foot and hand bones never move on their own."""
    name, side = (bone[:-2], bone[-2:]) if bone[-2:] in ('.L', '.R') else (bone, '')
    if name in ('root', 'pelvis'):
        return 'pelvis'
    if name == 'breast':
        return 'spine02'
    if name.startswith('metacarpal'):
        return 'wrist' + side
    if name.startswith('toe'):
        return 'toes' + side
    return name + side if name + side in AT else 'head'


def build(data):
    """Everything about the figure that doesn't depend on the pose."""
    spec = importlib.util.spec_from_file_location('build_body', Path(__file__).resolve().parents[1] / 'build-body.py')
    maker = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maker)
    points, quads = maker.figure(Path(data))
    weights = np.zeros((len(points), len(BONES)))
    for bone, list_ in json.load(open(Path(data) / 'rigs/default_weights.mhw'))['weights'].items():
        for i, w in list_:
            weights[int(i), AT[group(bone)]] += w
    joints = {k: points[i, :3].mean(0) @ TURN.T for k, i in json.load(open(Path(data) / 'rigs/default.mhskel'))['joints'].items()}
    p, t, own, edge, fibre = maker.sculpt(np.c_[points, weights], quads, lambda qs: [True] * len(qs))
    rest, w = p[:, :3], np.maximum(p[:, 5:], 0)
    middle = np.abs(rest[:, 0]) < 1e-6
    w[middle] = (w[middle] + w[middle][:, SWAP]) / 2

    # The right half mirrors the left, and shares the points down the middle.
    n = len(rest)
    twin = np.where(middle, np.arange(n), n + np.cumsum(~middle) - 1)
    rest = np.concatenate([rest, rest[~middle] * [-1, 1, 1]])
    w = np.concatenate([w, w[~middle][:, SWAP]])
    edge = np.concatenate([edge, edge[~middle]])
    pairs, tri = maker.corners(t, own)
    tri, of = tri.reshape(-1, 3), np.zeros(len(pairs))
    of[tri] = fibre
    tri = np.concatenate([tri, tri[:, ::-1] + len(pairs)])
    point = np.concatenate([pairs[:, 0], twin[pairs[:, 0]]])
    part = np.tile(maker.PART_OF[pairs[:, 1]], 2)
    faces = np.concatenate([t, twin[t[:, ::-1]]])

    # Only the bones that matter most to a point move it.
    top = np.argsort(-w, 1)[:, :5]
    share = np.take_along_axis(w, top, 1)
    share /= share.sum(1, keepdims=True)
    return dict(rest=rest, home=rest @ TURN.T, bone=top.astype(np.int16), share=share, faces=faces, tri=tri, point=point, part=part, edge=edge[point],
                fibre=np.tile(of, 2), parts=np.array(maker.PARTS), names=np.array(list(joints)), joints=np.array(list(joints.values())))


def rotation(a, b):
    """The shortest turn that brings direction a to b."""
    a, b = unit(a), unit(b)
    c, x = a @ b, np.cross(a, b)
    if c < -.9999:
        x = unit(np.cross(a, v(0, 0, 1) if abs(a[2]) < .9 else v(1, 0, 0)))
        return 2 * np.outer(x, x) - np.eye(3)
    k = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def about(axis, angle):
    x, c, s = unit(axis), np.cos(angle), np.sin(angle)
    k = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
    return np.eye(3) * c + s * k + (1 - c) * np.outer(x, x)


def basis(along, towards):
    """Perpendicular directions: along, then the part of `towards` that is square to it."""
    a = unit(along)
    b = towards - a * (towards @ a)
    if np.linalg.norm(b) < 1e-4:
        b = v(0, 0, 1) - a * a[2]
    b = unit(b)
    return np.stack([a, b, np.cross(a, b)], 1)


def quat(m):
    q = np.array([1 + m[0, 0] + m[1, 1] + m[2, 2], 1 + m[0, 0] - m[1, 1] - m[2, 2], 1 - m[0, 0] + m[1, 1] - m[2, 2], 1 - m[0, 0] - m[1, 1] + m[2, 2]])
    k = int(q.argmax())
    r = np.sqrt(max(q[k], 1e-12)) / 2
    s = 1 / (4 * r)
    if k == 0:
        return np.array([r, (m[2, 1] - m[1, 2]) * s, (m[0, 2] - m[2, 0]) * s, (m[1, 0] - m[0, 1]) * s])
    if k == 1:
        return np.array([(m[2, 1] - m[1, 2]) * s, r, (m[0, 1] + m[1, 0]) * s, (m[0, 2] + m[2, 0]) * s])
    if k == 2:
        return np.array([(m[0, 2] - m[2, 0]) * s, (m[0, 1] + m[1, 0]) * s, r, (m[1, 2] + m[2, 1]) * s])
    return np.array([(m[1, 0] - m[0, 1]) * s, (m[0, 2] + m[2, 0]) * s, (m[1, 2] + m[2, 1]) * s, r])


def matrix(q):
    w, x, y, z = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])


def between(a, b, t):
    """The turn that is a share t of the way from a to b."""
    p, q = quat(a), quat(b)
    if p @ q < 0:
        q = -q
    angle = np.arccos(min(p @ q, 1))
    if angle < 1e-4:
        return a
    return matrix((np.sin((1 - t) * angle) * p + np.sin(t * angle) * q) / np.sin(angle))


def product(a, b):
    aw, ax, ay, az = np.moveaxis(a, -1, 0)
    bw, bx, by, bz = np.moveaxis(b, -1, 0)
    return np.stack([aw * bw - ax * bx - ay * by - az * bz, aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw], -1)


def bend(a, b, hint, first, second, straight=False):
    """Where the middle joint goes when two bones reach from a to b, and where the end lands if b is too far."""
    d = b - a
    far = np.linalg.norm(d)
    # Reaching a little further than the bones are long looks better than letting go of the bar, and a straight limb should stay straight.
    grow = np.clip(far / (first + second) / .998, .91 if straight else 1, 1.07)
    first, second = first * grow, second * grow
    far = min(far, (first + second) * .998)
    d = unit(d)
    x = (first ** 2 - second ** 2 + far ** 2) / (2 * far)
    side = hint - a - d * ((hint - a) @ d)
    return a + d * x + unit(side) * np.sqrt(max(first ** 2 - x ** 2, 0)), a + d * far


class Figure:
    def __init__(self, parts):
        self.__dict__.update({k: parts[k] for k in parts})
        J = dict(zip(self.names.tolist(), self.joints))
        head = lambda b: J[b + '____head']
        hip, up = (head('upperleg01.L') + head('upperleg01.R')) / 2, v(0, 1, 0)
        # The pose measures the torso from a point 3 cm above the hips to the shoulders. Limbs take the lengths it uses.
        self.base = hip + up * .03
        tall = (TORSO - .035) / (head('upperarm01.L') - self.base)[1]
        grow = {b: (self.base, self.base, np.eye(3) * tall) for b in MIDDLE}
        fit = lambda p: self.base + (p - self.base) * tall
        self.spine = [self.base, *(fit(head(b)) for b in MIDDLE[1:])]
        self.side = []
        for s in '.R', '.L':
            at = {b: head(b + s) for b in LIMB if b != 'toes'}
            at['toes'] = np.mean([head(f'toe{k}-1{s}') for k in range(1, 6)], 0)
            tip = {f: J[f'finger{f}-3{s}____tail'] for f in range(1, 6)}
            new = {b: fit(at[b]) for b in ('clavicle', 'shoulder01', 'upperarm01', 'upperleg01')}

            def stretch(names, start, end, length):
                """Makes a bone this long without making it thicker."""
                along, first = unit(at[end] - at[start]), at[start]
                k = length / np.linalg.norm(at[end] - at[start])
                m = np.eye(3) + (k - 1) * np.outer(along, along)
                for b in names:
                    grow[b + s] = (first, new[start], m)
                    new[b] = new[start] + m @ (at[b] - first)
                new[end] = new[start] + along * length
            for b in ('clavicle', 'shoulder01'):
                grow[b + s] = grow['pelvis']
            stretch(['upperarm01', 'upperarm02'], 'upperarm01', 'lowerarm01', UPPER)
            stretch(['lowerarm01', 'lowerarm02'], 'lowerarm01', 'wrist', FORE)
            stretch(['upperleg01', 'upperleg02'], 'upperleg01', 'lowerleg01', THIGH)
            stretch(['lowerleg01', 'lowerleg02'], 'lowerleg01', 'foot', SHIN - SOLE)
            for whole, names in (('wrist', ['wrist', *FINGERS]), ('foot', ['foot', 'toes'])):
                for b in names:
                    grow[b + s] = (at[whole], new[whole], np.eye(3))
                    new[b] = new[whole] + at[b] - at[whole]
            tip = {f: new['wrist'] + p - at['wrist'] for f, p in tip.items()}
            # The hand: the way it points, the way its palm faces and the line of its knuckles.
            knuckle = {f: new[f'finger{f}-1'] for f in range(2, 6)}
            along = unit(np.mean(list(knuckle.values()), 0) - new['wrist'])
            line = knuckle[2] - knuckle[5]
            palm = unit(np.cross(along, line))
            palm *= np.sign(palm @ np.mean([tip[f] - knuckle[f] - along * ((tip[f] - knuckle[f]) @ along) for f in range(2, 6)], 0))
            sole = unit((new['toes'] - new['foot']) * [1, 0, 1])
            self.side.append(dict(at=new, tip=tip, hand=basis(along, palm), reach=(np.mean(list(knuckle.values()), 0) - new['wrist']) @ along, foot=basis(sole, up), s=s))
            self.side[-1]['index'] = np.sign(self.side[-1]['hand'][:, 2] @ line)
        # Moves every point to the new proportions.
        move = np.array([[*g[1], *g[0]] for g in (grow[b] for b in BONES)])
        size = np.array([grow[b][2] for b in BONES])
        out = np.zeros_like(self.home)
        for k in range(self.bone.shape[1]):
            b = self.bone[:, k]
            out += self.share[:, k, None] * (move[b, :3] + np.einsum('nij,nj->ni', size[b], self.home - move[b, 3:]))
        self.home = out
        near = np.sort(np.concatenate([self.faces[:, [0, 1]], self.faces[:, [1, 2]], self.faces[:, [2, 0]]]), 1)
        self.near = np.unique(near, axis=0)

    def on_head(self, j):
        """Where a plate rests on the upper side of the head, and which way it faces."""
        head = self.pose(j, [dict(kind='open')] * 2)[0][self.home[:, 1] > self.home[:, 1].max() - .2]
        face = np.cross(j['headdir'], j['across'])
        face = face * np.sign(face[1])
        out = head @ face
        top = head[out > out.max() - .03].mean(0)
        return top + face * (out.max() - top @ face + .02), face

    def pose(self, j, grip):
        """Points and their normals. `j` comes from body.solve, and `grip` says what each hand does."""
        turn, place = np.zeros((len(BONES), 3, 3)), np.zeros((len(BONES), 6))

        def put(b, r, start, end):
            turn[AT[b]], place[AT[b]] = r, [*end, *start]

        up, across, front = j['up'], j['across'], j['front']
        chest = np.stack([front, up, across], 1)
        # The hips tuck under when the knees come up high, and tip forward when the legs go back.
        low = np.stack([np.cross(up, j['level']), up, j['level']], 1)
        lifts = [np.degrees(np.arctan2(unit(j['knee', i] - j['hip', i]) @ low[:, 0], -(unit(j['knee', i] - j['hip', i]) @ up))) for i in (0, 1)]
        lifts = [a + 360 if a < -100 else a for a in lifts]
        tuck = np.mean([np.clip((a - 75) * .35, 0, 24) if a > 0 else np.clip(a * .3, -12, 0) for a in lifts])
        pelvis = low @ about(v(0, 0, 1), np.radians(tuck))
        hips = j['pelvis'] - up * .03
        put('pelvis', pelvis, self.base - v(0, .03, 0), hips)
        # Up the spine, bone by bone, bending from the hips to the chest. What is left over is shared out so that the chest lands where it should.
        turns = [pelvis] + [between(pelvis, chest, f) for f in (.15, .4, .65, .88, 1)]
        at, spots = hips + pelvis @ (self.spine[1] - self.base + v(0, .03, 0)), []
        for k in range(1, 6):
            spots.append(at)
            after = self.spine[k + 1] if k < 5 else self.base + v(0, TORSO, 0)
            at = at + turns[k] @ (after - self.spine[k])
        off = j['chest'] - at
        for k in range(1, 6):
            put(MIDDLE[k], turns[k], self.spine[k], spots[k - 1] + off * [0, .15, .4, .65, .9, 1][k])
        inside = lambda p: place[AT['spine01'], :3] + chest @ (p - self.spine[5])
        skull = np.stack([np.cross(j['headdir'], across), j['headdir'], unit(across - j['headdir'] * (across @ j['headdir']))], 1)
        at = inside(self.spine[6])
        for k, f in zip(range(6, 10), (.25, .5, .8, 1)):
            r = between(chest, skull, f)
            put(MIDDLE[k], r, self.spine[k], at)
            if k < 9:
                at = at + r @ (self.spine[k + 1] - self.spine[k])

        for i, side in enumerate(SIDES):
            self.arm(put, j, i, side, chest, inside, grip[i])
            self.leg(put, j, i, side, pelvis, hips)
        return self.skin(turn, place)

    def arm(self, put, j, i, side, chest, inside, grip):
        S, up, front, across = self.side[i], j['up'], j['front'], j['across'] * side
        at, s = S['at'], S['s']
        aim = unit(j['elbow', i] - j['shoulder', i])
        # The shoulder rises with the arm, and follows it forwards and back.
        raised = np.degrees(np.arccos(np.clip(-aim @ up, -1, 1)))
        rise = np.interp(raised, [10, 50, 90, 170], [-.02, -.004, .012, .04])
        base = inside(at['upperarm01'])
        shoulder = base + up * (rise + j['lift', i]) + front * (.022 * (aim @ front)) - across * .35 * max(rise, 0)
        neck = inside(at['clavicle'])
        collar = rotation(base - neck, shoulder - neck) @ chest
        put('clavicle' + s, collar, at['clavicle'], neck)

        hand, palm, knob, curl = self.hold(j, i, side, S, grip)
        thumb = grip.get('thumb', curl)
        straight = unit(j['elbow', i] - j['shoulder', i]) @ unit(j['wrist', i] - j['elbow', i]) > .985
        elbow, wrist = bend(shoulder, knob, j['elbow', i], UPPER, FORE, straight)
        first, second = unit(elbow - shoulder), unit(wrist - elbow)
        # Which way the inside of the elbow faces. A bent arm shows it, a straight one follows how the arm was raised.
        flex = np.degrees(np.arccos(np.clip(first @ second, -1, 1)))
        pit = unit(j['pit', i] - first * (j['pit', i] @ first))
        shown = second - first * (second @ first)
        k = np.clip((flex - 6) / 22, 0, 1)
        pit = unit(pit * (1 - k) + unit(shown) * k) if flex > 1 else pit
        home, bent = at['lowerarm01'] - at['upperarm01'], at['wrist'] - at['lowerarm01']
        upper = basis(first, pit) @ basis(home, bent).T
        lean = rotation(chest @ unit(home), first) @ chest
        for b, f, r in (('shoulder01', .35, None), ('upperarm01', .45, lean), ('upperarm02', 1, lean)):
            r = between(collar, lean, f) if r is None else between(lean, upper, f)
            start = at[b]
            put(b + s, r, start, shoulder if b == 'upperarm01' else (elbow - first * np.linalg.norm(at['lowerarm01'] - start) if b == 'upperarm02' else shoulder - r @ (at['upperarm01'] - start)))
        fore = basis(second, np.cross(np.cross(first, pit), second)) @ basis(bent, np.cross(np.cross(home, bent), bent)).T
        put('lowerarm01' + s, fore, at['lowerarm01'], elbow)
        palms = np.stack([hand, palm, np.cross(hand, palm)], 1) @ S['hand'].T
        # The forearm turns with the hand, more so towards the wrist.
        settle = rotation(palms @ unit(bent), second) @ palms
        put('lowerarm02' + s, between(fore, settle, .55), at['lowerarm02'], wrist - second * np.linalg.norm(at['wrist'] - at['lowerarm02']))
        put('wrist' + s, palms, at['wrist'], wrist)

        axis = S['hand'][:, 2]
        for f in range(1, 6):
            r, spot = palms, wrist + palms @ (at[f'finger{f}-1'] - at['wrist'])
            for k in (1, 2, 3):
                b = f'finger{f}-{k}'
                if f == 1:
                    *way, angle = THUMB[k - 1]
                    r = r @ about(S['hand'] @ (np.array(way) * [1, 1, S['index']]), np.radians(angle) * thumb * S['index'])
                else:
                    r = r @ about(axis, np.radians(CURL[k - 1] * curl))
                put(b + s, r, at[b], spot)
                if k < 3:
                    spot = spot + r @ (at[f'finger{f}-{k + 1}'] - at[b])

    def hold(self, j, i, side, S, grip):
        """The way the hand points, the way its palm faces, where the wrist is and how far the fingers close."""
        first, second = unit(j['elbow', i] - j['shoulder', i]), unit(j['wrist', i] - j['elbow', i])
        hand = unit(j['hand', i] - j['wrist', i])
        medial = -j['across'] * side
        flex = second - first * (second @ first)
        pit = unit(flex) if np.linalg.norm(flex) > .2 else j['pit', i]
        square = lambda a: unit(a - hand * (a @ hand))
        inner = square(np.cross(np.cross(first, pit), second))
        if grip['kind'] == 'flat':
            # Weight on the palm: the hand lies on what it presses against.
            hand, palm = unit(grip['way'] - grip['on'] * (grip['way'] @ grip['on'])), grip['on']
            return hand, palm, grip['at'] - palm * .034 - hand * .05, .06
        if grip['kind'] == 'open':
            return hand, square(medial + inner * .15), j['hand', i] - hand * .085, grip.get('curl', .28)
        palm = np.cross(hand, square(grip['axis']) if abs(grip['axis'] @ hand) < .9 else inner)
        lead = medial if abs(palm @ np.cross(first, pit)) > .72 else inner * (1 if grip['kind'] == 'under' else -1)
        palm = palm * (1 if palm @ lead >= 0 else -1)
        r = grip.get('r', .014)
        return hand, palm, grip.get('at', j['hand', i]) - palm * (.017 + r) - hand * (S['reach'] - .004), grip.get('curl', 1)

    def leg(self, put, j, i, side, pelvis, hips):
        S = self.side[i]
        at, s = S['at'], S['s']
        hip = hips + pelvis @ (at['upperleg01'] - self.base + v(0, .03, 0))
        shin = unit(j['ankle', i] - j['knee', i])
        toe = unit(j['toe', i] - j['ankle', i])
        rise = -shin - toe * (-shin @ toe)
        rise = unit(rise) if np.linalg.norm(rise) > .15 else unit(j['kneecap', i] - toe * (j['kneecap', i] @ toe))
        straight = unit(j['knee', i] - j['hip', i]) @ shin > .99
        knee, ankle = bend(hip, j['ankle', i] + rise * SOLE, j['knee', i], THIGH, SHIN - SOLE, straight)
        first, second = unit(knee - hip), unit(ankle - knee)
        flex = np.degrees(np.arccos(np.clip(first @ second, -1, 1)))
        cap = unit(j['kneecap', i] - first * (j['kneecap', i] @ first))
        shown = -(second - first * (second @ first))
        k = np.clip((flex - 8) / 25, 0, 1)
        cap = unit(cap * (1 - k) + unit(shown) * k) if flex > 1 else cap
        home, below = at['lowerleg01'] - at['upperleg01'], at['foot'] - at['lowerleg01']
        ahead = v(1, 0, 0) + v(0, 0, side * .12)
        upper = basis(first, cap) @ basis(home, ahead).T
        lean = rotation(pelvis @ unit(home), first) @ pelvis
        put('upperleg01' + s, between(lean, upper, .55), at['upperleg01'], hip)
        put('upperleg02' + s, upper, at['upperleg02'], knee - first * np.linalg.norm(at['lowerleg01'] - at['upperleg02']))
        front = np.cross(np.cross(first, cap), second)
        lower = basis(second, front) @ basis(below, ahead).T
        put('lowerleg01' + s, lower, at['lowerleg01'], knee)
        foot = np.stack([toe, rise, np.cross(toe, rise)], 1) @ S['foot'].T
        settle = rotation(foot @ unit(below), second) @ foot
        put('lowerleg02' + s, between(lower, settle, .4), at['lowerleg02'], ankle - second * np.linalg.norm(at['foot'] - at['lowerleg02']))
        put('foot' + s, foot, at['foot'], ankle)
        ball = ankle + foot @ (at['toes'] - at['foot'])
        toes = foot
        if j['toesflat', i]:
            flat = unit(toe * [1, 0, 1]) if abs(toe[1]) < .97 else v(1, 0, 0)
            r = rotation(toe, flat)
            bent = np.degrees(np.arccos(np.clip(toe @ flat, -1, 1)))
            toes = between(np.eye(3), r, min(1, 62 / max(bent, 1))) @ foot
        put('toes' + s, toes, at['toes'], ball)

    def skin(self, turn, place):
        """Blends the bones with dual quaternions, which keeps joints from collapsing, then eases the creases."""
        real = np.array([quat(m) for m in turn])
        shift = place[:, :3] - np.einsum('bij,bj->bi', turn, place[:, 3:])
        dual = product(np.c_[np.zeros(len(shift)), shift], real) / 2
        q, d = real[self.bone], dual[self.bone]
        sign = np.where((q * q[:, :1]).sum(2) < 0, -1, 1) * self.share
        q, d = (q * sign[..., None]).sum(1), (d * sign[..., None]).sum(1)
        size = np.linalg.norm(q, axis=1, keepdims=True)
        q, d = q / size, d / size
        w, x = q[:, :1], q[:, 1:]
        p = self.home + 2 * np.cross(x, np.cross(x, self.home) + w * self.home)
        p += 2 * (w * d[:, 1:] - d[:, :1] * x + np.cross(x, d[:, 1:]))
        return p, self.normals(p)

    def normals(self, p):
        f = self.faces
        n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        out = np.stack([np.bincount(f.ravel(), np.repeat(n[:, k], 3), len(p)) for k in range(3)], 1)
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


# The figure's ankle is this much higher above the ground than the pose's.
SOLE = .024
# How far each finger joint closes round a bar, in degrees. The thumb's axes are given as (along the hand, out of the palm, towards the index finger).
CURL = (62, 82, 48)
THUMB = ((-1, 0, 0, 52), (-1, 0, .25, 42), (-1, 0, .25, 34))
