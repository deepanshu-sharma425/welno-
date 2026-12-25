"""Builds src/data/body.json, the 3D body, from MakeHuman's base figure (CC0, no rights reserved).

Download: git clone --depth 1 https://github.com/makehumancommunity/makehuman
Run: python3 scripts/build-body.py path/to/makehuman/makehuman/data
Needs numpy. Takes about 20 seconds.

It takes the plain figure, draws the outline of each muscle on it, cuts the surface along those lines, raises the muscles
between them, works out fibres and soft shadows, then leaves out every point that wouldn't be missed. Only the left half is
stored, because the app mirrors it.
"""
import base64, heapq, json, sys
from collections import defaultdict
from pathlib import Path
import numpy as np

# Outlines of the muscles, in cm, on someone 180 cm tall.
# name: (part of the muscle map, where the fibres go, [(view, outline), ...]).
# 'front', 'back' and 'side' outlines are (across, up); from the side, across is towards the back.
# 'arm', 'fore', 'thigh' and 'shin' outlines are (degrees around the limb, cm along it), where 0 is the front.
# Fibres run 'to' a tendon or 'along' a direction, given in 3D, or in the limb's own numbers for limbs.
MUSCLES = {
    # Front of the torso
    'pec upper': ('chest', ('to', 27, 139, 3), [
        ('front', [(1.4, 146.7), (5, 147.6), (11, 147.4), (17.2, 146.5), (20.5, 145.2), (24.5, 141.8), (21, 141.5), (14, 142.4), (7, 144), (2, 145.4)]),
        ('side', [(-16, 144.4), (-9.4, 142.3), (-7, 141.9), (-6.6, 144), (-8, 147), (-16, 147.6)])]),
    'pec lower': ('chest', ('to', 27, 139, 3), [
        ('front', [(0, 145), (2, 144.7), (7, 143.3), (14, 141.7), (21, 140.9), (24.5, 141.3), (21.8, 138.4), (18.4, 135.2), (14.8, 131.6), (10.4, 129.4), (6, 129.2), (2.6, 130.4), (0, 132.4)]),
        ('side', [(-16, 129), (-12.6, 129.6), (-10, 132.6), (-7.2, 137), (-6.6, 141.2), (-9.4, 141.6), (-16, 143.7)])]),
    'abs 1': ('abs', ('along', 0, 1, 0), [('front', [(0, 129.8), (2.6, 129), (5.6, 127.4), (6.6, 124.9), (6.4, 122.4), (0, 122.2)])]),
    'abs 2': ('abs', ('along', 0, 1, 0), [('front', [(0, 121.6), (6.4, 121.8), (6.6, 118.6), (6.6, 115.4), (0, 115.2)])]),
    'abs 3': ('abs', ('along', 0, 1, 0), [('front', [(0, 114.6), (6.6, 114.8), (6.6, 111.4), (6.5, 108), (0, 107.8)])]),
    'abs 4': ('abs', ('along', 0, 1, 0), [('front', [(0, 107.2), (6.5, 107.4), (6.3, 102.6), (4.8, 97), (2.8, 93.4), (0, 92.4)])]),
    'oblique': ('abs', ('along', -.5, -1, .5), [
        ('front', [(7.4, 121.4), (9.6, 121.8), (12, 120.2), (17, 118.6), (17.4, 100), (13.4, 99.4), (10.6, 98.4), (8, 95.6), (7, 98.6), (7.5, 104), (7.5, 114)]),
        ('side', [(-15, 121.8), (-9.4, 121.4), (-7.4, 119), (-3, 118.4), (.6, 117.2), (2.2, 112.4), (3.6, 106.8), (.4, 105.8), (-4.6, 104.2), (-8.6, 102.6), (-11, 100), (-15, 97)]),
        ('back', [(11.6, 112.6), (13.4, 117), (18, 118), (18, 106.6), (13.6, 107.4), (10.6, 108.6)])]),
    'serratus 1': ('abs', ('along', .1, -.5, 1), [('side', [(-2, 136), (-5.8, 134.6), (-9.8, 131.8), (-9.4, 130), (-5, 130.9), (-1.6, 131.8)])]),
    'serratus 2': ('abs', ('along', .1, -.5, 1), [('side', [(-1.2, 131.2), (-5, 130.2), (-10.2, 128), (-9.8, 126), (-4.6, 126.9), (-.8, 127.8)])]),
    'serratus 3': ('abs', ('along', .1, -.5, 1), [('side', [(-.6, 127.2), (-4.4, 126.2), (-10, 124.2), (-9.4, 122.4), (-4, 122.9), (0, 123.8)])]),
    'serratus 4': ('abs', ('along', .1, -.5, 1), [('side', [(.2, 123.2), (-3.8, 122.2), (-7.4, 121), (-6.4, 119.4), (-3, 119), (.7, 119.8)])]),
    'neck': ('neck', ('along', -.45, -1, .35), [
        ('front', [(.8, 148.2), (2.8, 148.4), (5.2, 152.2), (7.6, 157.6), (8, 163), (5.8, 162), (3.6, 156), (1.6, 151)]),
        ('side', [(-4.7, 163.4), (-2.6, 163.4), (-2.6, 160.4), (-4.6, 155.8), (-7, 150.4), (-8.4, 147.8), (-10, 148), (-8.8, 152), (-7, 156.6), (-5.8, 160)])]),
    'neck side': ('neck', ('along', .5, -1, .2), [
        ('side', [(-1.8, 162.8), (-.4, 163), (0, 158.4), (-.8, 153.8), (-2.8, 151.2), (-5.6, 150.4), (-3.9, 155.2), (-2, 160)]),
        ('front', [(6, 151.6), (8.4, 156), (9, 152.4), (7.4, 150.8)])]),
    # Back of the torso
    'trap upper': ('trapezius', ('to', 21, 148.4, -1), [
        ('back', [(0, 163.6), (3.6, 162.2), (5.2, 157), (7, 154.2), (12, 153.5), (19.8, 151.2), (19.8, 148), (13, 147.2), (6.4, 147.6), (0, 148.8)]),
        ('side', [(.4, 163.6), (4, 164), (8, 151), (10, 147.4), (3, 147.6), (-2.6, 149.4), (-2.6, 151), (.2, 153.6), (.9, 158.6)]),
        ('front', [(6.4, 151), (9.4, 150), (14.6, 149.2), (19.4, 148.8), (19.6, 152), (7, 157.5), (7.4, 153.4)])]),
    'trap middle': ('trapezius', ('along', 1, .1, 0), [('back', [(0, 148.2), (6.4, 147), (13, 146.6), (19, 147.4), (17.4, 145.4), (12, 143.8), (7.4, 141.9), (0, 139.8)])]),
    'trap lower': ('trapezius', ('to', 10, 145, -9), [('back', [(0, 139.2), (7.2, 141.3), (5.8, 136.4), (3.4, 129), (0, 120.4)])]),
    'infraspinatus': ('upper-back', ('to', 22, 143, -3), [('back', [(8, 141.2), (12.4, 143.1), (17.8, 145), (20.4, 143), (18.6, 139.4), (14.4, 136), (10.4, 133.8), (7.4, 136.6)])]),
    'teres': ('upper-back', ('along', 1, .55, .2), [('back', [(10.6, 133.2), (14.7, 135.4), (19, 138.9), (21.4, 139.2), (19.8, 136.2), (15.4, 133.2), (11.4, 131.4)])]),
    'lat': ('upper-back', ('to', 22, 137.6, -1), [
        ('back', [(6, 136.2), (7.6, 135.6), (10.2, 132.6), (11.2, 130.7), (15.6, 132.6), (20, 135.6), (23, 134), (20, 121), (13.4, 118), (10.6, 113.2), (6.6, 110), (5.6, 115), (4.2, 120), (1.4, 121.6), (4, 129)]),
        ('side', [(-1.4, 137), (-.6, 131), (.6, 124), (1.6, 118.6), (3.6, 113), (5, 109.6), (12, 109), (12, 134), (4, 136.6)])]),
    'erector': ('lower-back', ('along', 0, 1, 0), [('back', [(0, 119.8), (1.6, 120.4), (4, 118.8), (5.2, 114.6), (5.8, 109.4), (4.8, 105.6), (2.6, 102.2), (0, 100.4)])]),
    # Hips
    'glute medius': ('gluteal', ('to', 17.6, 90, 0), [
        ('back', [(6.4, 106), (9.6, 107.4), (13.6, 106.3), (19, 105.4), (19.6, 95.4), (15.6, 96.8), (11.4, 99.8), (8.4, 102.6)]),
        ('side', [(9, 101), (7, 104.6), (3.4, 105.8), (-.6, 104.8), (-4.4, 103.2), (-3.2, 98), (-1.8, 93), (.4, 92.6), (4, 96.4)])]),
    'tensor': ('gluteal', ('along', .1, -1, -.15), [
        ('side', [(-9, 101.6), (-7.2, 102.8), (-5.2, 102.8), (-3.9, 97.6), (-2.6, 92), (-2.6, 87), (-4.6, 85), (-7, 89), (-8.4, 95)])]),
    'glute': ('gluteal', ('along', 1, -.72, .5), [
        ('back', [(0, 100), (3, 102), (5.6, 105.2), (7.9, 102.2), (11, 99.2), (15.4, 96.1), (19.8, 94.6), (20, 89), (15.4, 86.2), (9.6, 84.4), (4.6, 84.4), (1.8, 85.6), (0, 88)]),
        ('side', [(12, 102.2), (8.4, 100.4), (4.4, 95.8), (1, 92), (-1.9, 91), (-1.9, 86.4), (.4, 83.2), (4, 83), (12, 84)])]),
    # Upper arm
    'delt front': ('deltoids', ('to', 84, 15), [('arm', [(-34, -3.5), (-12, 3), (30, 8), (72, 13.2), (56, 2), (36, -9), (-4, -9)])]),
    'delt side': ('deltoids', ('to', 90, 16), [('arm', [(39, -9), (59, 2), (76, 13.6), (95, 14.4), (112, 13), (128, 2), (138, -9)])]),
    'delt rear': ('deltoids', ('to', 100, 15), [('arm', [(141, -9), (131, 2), (116, 12.8), (150, 8.4), (192, 3.4), (214, -2.6), (200, -9)])]),
    'biceps': ('biceps', ('along', 0, 1), [('arm', [(-62, 7), (-40, 5), (-8, 4.4), (18, 8), (42, 13.4), (44, 18), (24, 22.4), (-4, 24.4), (-34, 23), (-58, 17)])]),
    'brachialis': ('biceps', ('along', 0, 1), [('arm', [(48, 13.2), (66, 14.6), (76, 19), (66, 23.4), (46, 23.4), (36, 22), (48, 18.6)])]),
    'triceps outer': ('triceps', ('along', .4, 1), [('arm', [(82, 15), (104, 14.6), (128, 11.6), (166, 7.6), (172, 14), (164, 19.6), (134, 22.4), (102, 20.6), (84, 18.4)])]),
    'triceps long': ('triceps', ('along', -.3, 1), [('arm', [(172, 7), (202, 3.8), (232, 3), (262, 6), (276, 12), (262, 19), (226, 22.8), (186, 20.8), (178, 14)])]),
    'triceps inner': ('triceps', ('along', 0, 1), [('arm', [(268, 19), (280, 14), (290, 18), (282, 23.4), (252, 24.6), (236, 23)])]),
    # Forearm
    'brachioradialis': ('forearm', ('along', 0, 1), [('fore', [(-26, -1), (0, -3.4), (34, -3), (44, 3), (36, 11), (16, 18), (-6, 20), (-26, 12), (-36, 4)])]),
    'extensors': ('forearm', ('along', 0, 1), [('fore', [(48, -2.4), (76, -1), (112, 1), (134, 6), (128, 14), (108, 20), (72, 22), (34, 20.6), (30, 17), (46, 10), (52, 3)])]),
    'extensor ulnaris': ('forearm', ('along', 0, 1), [('fore', [(140, 2), (166, 2.4), (178, 8), (168, 15), (146, 21), (118, 21), (134, 14.6), (142, 7)])]),
    'flexors': ('forearm', ('along', 0, 1), [('fore', [(-44, -.4), (-74, -1), (-110, .4), (-118, 7), (-100, 15), (-72, 21), (-34, 21.4), (-24, 18), (-34, 12), (-46, 5)])]),
    'flexor ulnaris': ('forearm', ('along', 0, 1), [('fore', [(-118, .6), (-150, 1.6), (-172, 5), (-168, 13), (-140, 20), (-84, 22), (-104, 15.6), (-124, 7.6)])]),
    # Thigh
    'rectus femoris': ('quadriceps', ('along', .06, 1), [('thigh', [(8, 2.6), (22, 3.2), (32, 12), (32, 22), (20, 31.4), (6, 34), (-8, 29.4), (-16, 21), (-12, 11)])]),
    'vastus lateralis': ('quadriceps', ('along', .4, 1), [('thigh', [(36, 9), (62, 7), (92, 10), (102, 20), (96, 31), (76, 37), (44, 37.4), (24, 33), (36, 23), (37, 14)])]),
    'vastus medialis': ('quadriceps', ('along', -.55, 1), [('thigh', [(-20, 20), (-34, 17), (-58, 22.4), (-76, 30), (-80, 36.4), (-62, 40.4), (-32, 39.4), (-8, 35.6), (-11, 30.4), (-20, 23)])]),
    'sartorius': ('quadriceps', ('along', -.6, 1), [('thigh', [(30, -1), (36, 3.4), (16, 1.6), (-10, 7.6), (-30, 15.6), (-60, 21.4), (-86, 32), (-100, 42), (-114, 42), (-104, 31), (-76, 19.4), (-44, 11.6), (-16, 3.8), (8, -1)])]),
    'adductors': ('adductors', ('along', -.35, 1), [('thigh', [(-24, 5.4), (-50, 12.4), (-78, 18.4), (-102, 28), (-120, 27), (-136, 16), (-146, 8), (-124, 7.6), (-76, 7), (-40, 3)])]),
    'hamstring outer': ('hamstring', ('along', -.1, 1), [('thigh', [(118, 13), (148, 12), (177, 12.4), (177, 26), (166, 34), (142, 42), (122, 43), (114, 35), (112, 22)])]),
    'hamstring inner': ('hamstring', ('along', .12, 1), [('thigh', [(181, 12.4), (208, 11.6), (222, 15), (234, 26), (246, 36), (240, 43), (218, 42.6), (194, 34), (182, 26)])]),
    # Lower leg
    'calf inner': ('calves', ('along', 0, 1), [('shin', [(183, 2.4), (206, 0), (236, 1.6), (262, 7), (272, 14), (262, 20.6), (234, 24), (204, 23), (184, 18)])]),
    'calf outer': ('calves', ('along', 0, 1), [('shin', [(177, 2.4), (154, 0), (126, 1.6), (108, 7), (104, 13), (116, 19), (146, 21.4), (176, 18)])]),
    'soleus outer': ('calves', ('along', .2, 1), [('shin', [(88, 11), (99, 14), (111, 20), (144, 22.4), (172, 20.4), (172, 27), (150, 31), (120, 30), (96, 24), (84, 17)])]),
    'soleus inner': ('calves', ('along', -.2, 1), [('shin', [(276, 16), (266, 21.6), (236, 25), (208, 24.2), (190, 22), (190, 29), (214, 34), (246, 32), (272, 25), (284, 18)])]),
    'tibialis': ('other', ('along', 0, 1), [('shin', [(8, 5), (28, 3), (50, 6), (56, 14), (46, 24), (24, 34), (6, 38), (2, 28), (4, 14)])]),
    'peroneus': ('other', ('along', 0, 1), [('shin', [(60, 5), (80, 4), (84, 10), (80, 17), (92, 25), (110, 31), (98, 36), (70, 30), (58, 18)])]),
}

NAMES = ['skin', *MUSCLES]
X, Y, Z = np.eye(3)
# Joints: shoulder, elbow, wrist, hip, knee, ankle.
SH, EL, WR = np.array([20.7, 143.6, 1.9]), np.array([38.3, 123.9, 1.6]), np.array([52.3, 110.5, 21.6])
HIP, KN, AN = np.array([11.3, 96.5, -.8]), np.array([15.3, 53.1, 2.8]), np.array([20.6, 7.4, 1.6])
# A limb runs from joint to joint. The first direction is where its 0 degrees are, the second is at 90, and the number is cm per degree.
LIMBS = {'arm': (SH, EL, Z, X + Y, .095), 'fore': (EL, WR, Y - Z * .2, X, .075), 'thigh': (HIP, KN, Z, X, .15), 'shin': (KN, AN, Z, X, .095)}


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


# Points are rows of x, y, z, and then how far each one follows the arm and the forearm. Triangles are rows of three points,
# and `own` says which muscle each triangle belongs to, as its place in NAMES.


def figure(data):
    """MakeHuman's base figure as a fit young adult, 180 cm tall."""
    v, quads, group = [], [], ''
    for line in open(data / '3dobjs/base.obj'):
        if line.startswith('v '):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '):
            group = line.split()[1]
        elif line.startswith('f ') and group in ('body', 'helper-l-eye'):
            quads.append([int(p.split('/')[0]) - 1 for p in line.split()[1:]])
    v = np.array(v)
    macro = data / 'targets/macrodetails'
    shape = {f'{a}-male-young': 1 / 3 for a in ('african', 'asian', 'caucasian')}
    shape |= {'universal-male-young-maxmuscle-averageweight': .85, 'proportions/male-young-maxmuscle-averageweight-idealproportions': .6}
    for name, amount in shape.items():
        for line in open(macro / f'{name}.target'):
            if line[0] not in '#\n':
                i, *move = line.split()
                v[int(i)] += amount * np.array(move, float)
    follow = np.zeros((len(v), 2))
    fore = ('lowerarm', 'wrist', 'metacarpal', 'finger')
    for bone, points in json.load(open(data / 'rigs/default_weights.mhw'))['weights'].items():
        for k, names in enumerate((('shoulder', 'upperarm', *fore), fore)):
            if bone.endswith('.L') and bone.startswith(names):
                for i, weight in points:
                    follow[int(i), k] += weight
    v[:, 1] -= v[sorted({i for q in quads for i in q}), 1].min()
    v *= 180 / max(v[i, 1] for q in quads for i in q)
    return np.c_[v, np.minimum(follow, 1)], quads


def bones(v):
    """The part of the body each point belongs to."""
    def far(a, b):
        a, ab = np.array(a, float), np.array(b, float) - a
        t = np.clip((v - a) @ ab / (ab @ ab), 0, 1)
        return np.linalg.norm(v - a - t[:, None] * ab, axis=1)
    spine = np.minimum(far((0, 98, 0), (0, 140, -1)), far((0, 138, -1), (13, 141, -1)))
    reach = {
        'torso': spine - 9, 'arm': far(SH, EL) - 3, 'fore': far(EL, WR) - 1.5, 'hand': far(WR, (58, 98, 36)),
        'thigh': far(HIP, KN) - 5, 'shin': far(KN, AN) - 3, 'foot': far(AN, (24, 3, 14)), 'head': far((0, 159, 1), (0, 172, 3)) - 4,
    }
    return np.array(list(reach))[np.argmin(list(reach.values()), 0)]


def refine(v, quads, fine):
    """One round of Catmull-Clark smoothing. Only faces in `fine` are split. Their neighbours take on the new points, so nothing cracks."""
    count = len(v)
    centre = np.array([v[q].mean(0) for q in quads])
    edges, around = {}, defaultdict(list)
    for f, q in enumerate(quads):
        for a, b in zip(q, q[1:] + q[:1]):
            edges.setdefault((min(a, b), max(a, b)), []).append(f)
            around[a].append(f)
    ends = np.array(list(edges))
    middle = v[ends].mean(1)
    shared = np.array([len(fs) == 2 for fs in edges.values()])
    beside = np.array([fs if len(fs) == 2 else [fs[0], fs[0]] for fs in edges.values()])
    on_edge = np.where(shared[:, None], (middle * 2 + centre[beside].sum(1)) / 4, middle)
    total, n, fixed = np.zeros_like(v), np.zeros(count), np.ones(count, bool)
    for k in (0, 1):
        np.add.at(total, ends[:, k], middle)
        np.add.at(n, ends[:, k], 1)
    fixed[list(around)] = False
    fixed[ends[~shared].ravel()] = True
    faces = np.array([centre[around[i]].mean(0) if around[i] else v[i] for i in range(count)])
    n = np.maximum(n, 1)[:, None]
    moved = np.where(fixed[:, None], v, (faces + 2 * total / n + (n - 3) * v) / n)

    index = {e: k for k, e in enumerate(edges)}
    split = [e for e, fs in edges.items() if any(fine[f] for f in fs)]
    at = {e: count + k for k, e in enumerate(split)}
    extra, t = [], []
    for f, q in enumerate(quads):
        loop = []
        for a, b in zip(q, q[1:] + q[:1]):
            loop += [a, at[min(a, b), max(a, b)]] if (min(a, b), max(a, b)) in at else [a]
        if len(loop) > len(q):
            c = count + len(split) + len(extra)
            extra.append(centre[f])
            t += [(c, a, b) for a, b in zip(loop, loop[1:] + loop[:1])]
        else:
            t += [(q[0], q[k], q[k + 1]) for k in range(1, len(q) - 1)]
    return np.concatenate([moved, on_edge[[index[e] for e in split]], np.array(extra)]), np.array(t)


def flat(v, t):
    """At right angles to each triangle, and twice its area long."""
    return np.cross(v[t[:, 1], :3] - v[t[:, 0], :3], v[t[:, 2], :3] - v[t[:, 0], :3])


def normals(v, t):
    n = np.zeros((len(v), 3))
    for k in range(3):
        np.add.at(n, t[:, k], flat(v, t))
    # The mirror image closes the half, so along the middle nothing points sideways.
    n[np.abs(v[:, 0]) < 1e-6, 0] = 0
    return unit(n)


def neighbours(t):
    return np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1), axis=0)


def compact(v, t):
    """Drops points no triangle uses."""
    used, t = np.unique(t, return_inverse=True)
    return v[used], t.reshape(-1, 3)


def pose(v, lower, straighten):
    """Lowers the arms and straightens the elbows, by these many degrees."""
    def swing(p, joint, axis, angle):
        d, c, s = p - joint, np.cos(angle)[:, None], np.sin(angle)[:, None]
        return joint + d * c + np.cross(axis, d) * s + axis * (d @ axis)[:, None] * (1 - c)
    p = swing(v[:, :3], EL, unit(np.cross(WR - EL, EL - SH)), np.radians(straighten) * v[:, 4])
    return np.c_[swing(p, SH, -Z, np.radians(lower) * v[:, 3]), v[:, 3:]]


def openness(v, n, t, looks):
    """How much light from all around reaches each point, found by looking at the whole figure from many sides."""
    cell, p = .55, v[:, :3]
    # Points spread evenly over the surface, which hide whatever is behind them.
    r = np.random.default_rng(3)
    size = np.linalg.norm(flat(v, t), axis=1)
    k = r.choice(len(t), 210000, p=size / size.sum())
    s, q = np.sqrt(r.random(len(k))), r.random(len(k))
    skin = (p[t[k]] * np.stack([1 - s, s * (1 - q), s * q], 1)[..., None]).sum(1)
    cover = np.concatenate([skin, p, skin * [-1, 1, 1], p * [-1, 1, 1]])
    k = np.arange(looks) + .5
    h, a = 1 - 2 * k / looks, np.pi * (1 + 5 ** .5) * k
    s = np.sqrt(1 - h * h)
    lit, most = np.zeros(len(v)), np.zeros(len(v))
    for d in np.stack([s * np.cos(a), h, s * np.sin(a)], 1):
        right = unit(np.cross(Y if abs(d[1]) < .9 else X, d))
        plane = np.stack([right, np.cross(d, right)], 1)
        low = (cover @ plane).min(0) - cell
        g = np.floor((cover @ plane - low) / cell).astype(int)
        top = np.full(g.max(0) + 2, -1e9)
        np.maximum.at(top, (g[:, 0], g[:, 1]), cover @ d)
        g = np.floor((p @ plane - low) / cell).astype(int)
        faces = np.maximum(n @ d, 0)
        most += faces
        lit += faces * (p @ d + n @ d * .3 > top[g[:, 0], g[:, 1]] - 1.1)
    return lit / np.maximum(most, 1e-9)


def inside(p, outline):
    """How far inside an outline each point is. Negative outside."""
    q = np.array(outline, float)
    for _ in range(2):  # Rounds its corners off (Chaikin).
        r = np.roll(q, -1, 0)
        q = np.stack([q * .8 + r * .2, q * .2 + r * .8], 1).reshape(-1, 2)
    near, odd = np.full(len(p), 1e9), np.zeros(len(p), bool)
    for a, b in zip(q, np.roll(q, -1, 0)):
        ab = b - a
        t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
        near = np.minimum(near, np.linalg.norm(p - a - t[:, None] * ab, axis=1))
        crosses = (a[1] > p[:, 1]) != (b[1] > p[:, 1])
        odd ^= crosses & (p[:, 0] < ab[0] * (p[:, 1] - a[1]) / (ab[1] + 1e-12) + a[0])
    return np.where(odd, near, -near)


def frame(limb):
    a, b, front, out, scale = LIMBS[limb]
    along = unit(b - a)
    front = unit(front - along * (front @ along))
    side = np.cross(along, front)
    return a, along, front, side if side @ out > 0 else -side, scale


def draw(v, n):
    """How far inside each muscle every point is. Row 0 is plain skin, which gives way to any muscle nearer than 1.1 cm."""
    FAR = -6.
    v = v[:, :3]
    bone, top = bones(v), n[:, 1] > .5
    jaw = v[:, 1] > np.interp(v[:, 2], [-2, 4.6, 7, 9.8, 16], [163.8, 163.4, 159.6, 155.4, 155])
    trunk = ~jaw & (np.isin(bone, ['torso', 'thigh', 'head']) | ((bone == 'arm') & (v[:, 0] <= 24)))
    views = {
        'front': (v[:, [0, 1]], trunk & ((n[:, 2] > .38) | (top & (n[:, 2] > -.1)))),
        'back': (v[:, [0, 1]], trunk & ((n[:, 2] < -.38) | (top & (n[:, 2] < .1)))),
        'side': (v[:, [2, 1]] * [-1, 1], trunk & (n[:, 0] > .38)),
    }
    near = {'arm': ['arm', 'torso', 'fore'], 'fore': ['fore', 'arm', 'hand'], 'thigh': ['thigh', 'shin', 'torso'], 'shin': ['shin', 'thigh', 'foot']}
    for limb in LIMBS:
        a, along, front, side, scale = frame(limb)
        d = v - a
        y = d @ along
        close = np.linalg.norm(d - y[:, None] * along, axis=1) < 16
        views[limb] = (np.stack([np.degrees(np.arctan2(d @ side, d @ front)) * scale, y], 1), np.isin(bone, near[limb]) & close & ((limb != 'arm') | (v[:, 0] > 13.5)))
    depth = np.full((len(NAMES), len(v)), FAR)
    depth[0] = -1.1
    for k, (_, _, shapes) in enumerate(MUSCLES.values(), 1):
        for view, outline in shapes:
            p, ok = views[view]
            scale = LIMBS[view][4] if view in LIMBS else 0
            # Once around a limb is the same place again.
            for turn in ((-360 * scale, 0, 360 * scale) if scale else (0,)):
                d = inside(p + [turn, 0], np.array(outline) * [scale or 1, 1])
                depth[k] = np.maximum(depth[k], np.where(ok, np.maximum(d, FAR), FAR))
    return depth


def cut(v, t, depth):
    """Cuts triangles along the lines where one muscle gives way to the next, so that each belongs to one."""
    label, added, new = depth.argmax(0), [], {}
    of = label[t]
    same = (of[:, 0] == of[:, 1]) & (of[:, 1] == of[:, 2])
    out, own = t[same].tolist(), of[same, 0].tolist()

    def put(p):
        added.append(p)
        return len(v) + len(added) - 1

    def between(a, b):
        a, b = min(a, b), max(a, b)
        if (a, b) not in new:
            lead = depth[label[a]] - depth[label[b]]
            s = np.clip(lead[a] / max(lead[a] - lead[b], 1e-9), .08, .92)
            new[a, b] = put(v[a] * (1 - s) + v[b] * s)
        return new[a, b]

    for a, b, c in t[~same]:
        la, lb, lc = label[a], label[b], label[c]
        if len({la, lb, lc}) == 3:
            m, ab, bc, ca = put(v[[a, b, c]].mean(0)), between(a, b), between(b, c), between(c, a)
            for p, q, r, l in ((a, ab, ca, la), (b, bc, ab, lb), (c, ca, bc, lc)):
                out += [(p, q, m), (p, m, r)]
                own += [l, l]
            continue
        if la == lb:
            a, b, c = c, a, b
        elif la == lc:
            a, b, c = b, c, a
        ab, ac = between(a, b), between(a, c)
        out += [(a, ab, ac), (ab, b, c), (ab, c, ac)]
        own += [label[a], label[b], label[b]]
    return np.concatenate([v, np.array(added)]), np.array(out), np.array(own)


def tidy(v, t, own):
    """Bits of a muscle cut off from the rest of it become whatever is around them."""
    at = defaultdict(list)
    for f, (a, b, c) in enumerate(t):
        for e in ((a, b), (b, c), (c, a)):
            at[min(e), max(e)].append(f)
    link = defaultdict(list)
    for fs in at.values():
        if len(fs) == 2:
            link[fs[0]].append(fs[1])
            link[fs[1]].append(fs[0])
    size, own = np.linalg.norm(flat(v, t), axis=1) / 2, own.copy()
    for _ in range(3):
        seen, groups = np.zeros(len(t), bool), defaultdict(list)
        for f in range(len(t)):
            if seen[f]:
                continue
            seen[f], group = True, [f]
            for g in group:
                for h in link[g]:
                    if not seen[h] and own[h] == own[f]:
                        seen[h] = True
                        group.append(h)
            groups[own[f]].append(group)
        for l, parts in groups.items():
            biggest = max(size[g].sum() for g in parts)
            for g in parts:
                around = [own[h] for f in g for h in link[f] if own[h] != l]
                if around and (size[g].sum() < 3 or (l and size[g].sum() < biggest / 2)):
                    own[g] = max(set(around), key=around.count)
    return own


def lines(v, t, own):
    """The edges between two muscles, and those down the middle of the body where a muscle meets its mirror image."""
    beside = defaultdict(set)
    for (a, b, c), l in zip(t, own):
        for e in ((a, b), (b, c), (c, a)):
            beside[min(e), max(e)].add(l)
    middle = np.abs(v[:, 0]) < 1e-6
    return np.array([e for e, ls in beside.items() if len(ls) > 1 or (middle[e[0]] and middle[e[1]] and 0 not in ls)])


def relax(v, t, own):
    """Smooths the lines between muscles, and lets the points around them settle."""
    line, near = lines(v, t, own), neighbours(t)
    on, count = np.bincount(line.ravel(), minlength=len(v)), np.maximum(np.bincount(near.ravel(), minlength=len(v)), 1)
    middle, held = np.abs(v[:, 0]) < 1e-6, np.ones(len(v), bool)
    held[t[own > 0].ravel()] = False
    held |= (on == 1) | (middle & (on == 0))
    for _ in range(10):
        along, around = np.zeros_like(v), np.zeros_like(v)
        for a, b in ((0, 1), (1, 0)):
            np.add.at(along, line[:, a], v[line[:, b]])
            np.add.at(around, near[:, a], v[near[:, b]])
        # Points on a line follow the line. The rest follow all their neighbours.
        step = np.where((on >= 2)[:, None], (along / np.maximum(on, 1)[:, None] - v) * np.where(on == 2, .5, .3)[:, None], (around / count[:, None] - v) * .3)
        step[held] = 0
        n = normals(v, t)
        step[:, :3] -= n * (step[:, :3] * n).sum(1)[:, None]
        step[middle, 0] = 0
        v = v + step
    return v


def split_across(v, t, own):
    """Halves long edges that cross a muscle from one line to another, so that its middle can rise."""
    line = {tuple(e) for e in lines(v, t, own)}
    on = np.zeros(len(v), bool)
    on[[i for e in line for i in e]] = True
    edges = [(a, b) for a, b in neighbours(t) if on[a] and on[b] and (a, b) not in line and np.linalg.norm(v[a, :3] - v[b, :3]) > .5]
    at = {e: len(v) + k for k, e in enumerate(edges)}
    out, owners = [], []
    for tri, l in zip(t.tolist(), own):
        loop = []
        for a, b in zip(tri, tri[1:] + tri[:1]):
            loop += [a, at[min(a, b), max(a, b)]] if (min(a, b), max(a, b)) in at else [a]
        fresh = [k for k, p in enumerate(loop) if p >= len(v)]
        if len(loop) == 6:
            a, x, b, y, c, z = loop
            new = [(a, x, z), (x, b, y), (y, c, z), (x, y, z)]
        else:
            # Fans out from a new point, or from the first of two that sit either side of a corner.
            k = 0 if not fresh else next((k for k in fresh if (k + 2) % len(loop) in fresh), fresh[0])
            q = loop[k:] + loop[:k]
            new = [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
        out += new
        owners += [l] * len(new)
    return np.concatenate([v, v[np.array(edges)].mean(1)]), np.array(out), np.array(owners)


def to_lines(v, line):
    """Distance from every point to the nearest of these edges."""
    p, a, b = v[:, None, :3], v[line[:, 0], :3], v[line[:, 1], :3]
    ab, out = b - a, []
    for i in range(0, len(v), 400):
        s = np.clip(((p[i:i + 400] - a) * ab).sum(2) / np.maximum((ab ** 2).sum(1), 1e-9), 0, 1)[..., None]
        out.append(np.sqrt(((p[i:i + 400] - a - s * ab) ** 2).sum(2).min(1)))
    out = np.concatenate(out)
    out[np.unique(line)] = 0
    return out


def fibre_way(name, p):
    """Which way a muscle's fibres run at a point."""
    _, (kind, *q), shapes = MUSCLES[name]
    if len(q) == 3:
        return unit(np.array(q, float) - p) if kind == 'to' else unit(np.array(q, float))
    a, along, front, side, _ = frame(shapes[0][0])
    if kind == 'to':
        r = np.radians(q[0])
        return unit(a + along * q[1] + (front * np.cos(r) + side * np.sin(r)) * 4.4 - p)
    d = p - a
    around = np.cross(along, unit(d - along * (d @ along)))
    return unit(along * q[1] + around * q[0] * np.sign(np.cross(along, front) @ side))


def fibres(v, t, own):
    """Numbers each fibre: a value for every corner of every triangle that goes up by one from fibre to fibre. Fibres bend with the outline, as in a real muscle."""
    out = np.zeros((len(t), 3))
    for l, name in enumerate(NAMES[1:], 1):
        f = np.flatnonzero(own == l)
        ids, tri = np.unique(t[f], return_inverse=True)
        tri, p = tri.reshape(-1, 3), v[ids, :3]
        ways = {(x[k], x[(k + 1) % 3]) for x in tri for k in range(3)}
        side, size = np.zeros(len(ids)), np.linalg.norm(flat(p, tri), axis=1).sum() / 2
        for x, n in zip(tri, unit(flat(p, tri))):
            for a, b in ((x[0], x[1]), (x[1], x[2]), (x[2], x[0])):
                if (b, a) in ways:
                    continue
                way = fibre_way(name, (p[a] + p[b]) / 2)
                way, out_ = unit(way - n * (way @ n)), unit(np.cross(p[b] - p[a], n))
                # An outline that runs with the fibres is one of the two sides. One that crosses them is an end.
                if abs(out_ @ way) < .72:
                    side[[a, b]] += np.sign(np.cross(way, out_) @ n) * np.linalg.norm(p[b] - p[a])
        # From 0 on one side to 1 on the other, as smoothly as it can.
        known, value = np.abs(side) > 1e-6, (side > 0) * 1.
        near = neighbours(tri)
        W = np.zeros((len(ids), len(ids)))
        W[near[:, 0], near[:, 1]] = W[near[:, 1], near[:, 0]] = 1 / np.maximum(np.linalg.norm(p[near[:, 0]] - p[near[:, 1]], axis=1), .05)
        A = np.diag(W.sum(1)) - W
        value[~known] = np.linalg.solve(A[np.ix_(~known, ~known)], W[np.ix_(~known, known)] @ value[known])
        length = np.ptp(p @ unit(np.mean([fibre_way(name, q) for q in p], 0)))
        out[f] = (value * max(round(size / max(length, 1) / .85), 2))[tri]
    return out


def simplify(v, t, own, edge, detail, keep):
    """Removes the points that change the shape least (quadric error) until `keep` triangles are left. Lines between muscles only lose points along the line."""
    p, middle, plane = v[:, :3], np.abs(v[:, 0]) < 1e-6, unit(flat(v, t))
    p4, t, alive, at, line = np.c_[p, np.ones(len(p))], t.tolist(), [True] * len(t), [set() for _ in p], [set() for _ in p]
    for a, b in lines(v, np.array(t), own):
        line[a].add(b)
        line[b].add(a)
    Q, size = np.zeros((len(p), 4, 4)), np.linalg.norm(flat(v, np.array(t)), axis=1)
    for f, x in enumerate(t):
        q = np.append(plane[f], -plane[f] @ p[x[0]])
        for a in x:
            at[a].add(f)
            Q[a] += np.outer(q, q) * max(size[f], .02)

    def cost(a, b):
        """How much it matters to move a onto b. None when it isn't allowed."""
        if (middle[a] and not middle[b]) or (line[a] and (b not in line[a] or len(line[a]) != 2)):
            return None
        if not line[a] and .02 < edge[a] < 1.5 and abs(edge[a] - edge[b]) > .3:
            return None
        far, off = np.linalg.norm(p[a] - p[b]), 0
        if line[a]:
            (o,) = line[a] - {b}
            off = np.linalg.norm(np.cross(p[a] - p[o], unit(p[b] - p[o])))
            if off > .09 or far > 1.8:
                return None
        return (p4[b] @ (Q[a] + Q[b]) @ p4[b] + off ** 2 * 4 + 2e-4 * far ** 2) * detail[a]

    heap, version = [], [0] * len(p)

    def consider(a):
        options = [(c, b) for b in {b for f in at[a] for b in t[f]} - {a} if (c := cost(a, b)) is not None]
        if options:
            heapq.heappush(heap, (*min(options), a, version[a]))

    for a in range(len(p)):
        consider(a)
    left = len(t)
    while left > keep and heap:
        _, b, a, when = heapq.heappop(heap)
        if when != version[a] or not at[a]:
            continue
        gone, around = at[a] & at[b], {q for f in at[a] for q in t[f]} - {a}
        ok = len(around & {q for f in at[b] for q in t[f]} - {b}) == len(gone)
        for f in at[a] - gone:
            x = np.array([t[f], [b if q == a else q for q in t[f]]])
            old, new = flat(p, x)
            longest = max(np.linalg.norm(p[x[1, k]] - p[x[1, k - 1]]) for k in range(3))
            # No triangle may flip, or turn into a needle.
            ok = ok and np.linalg.norm(new) > max(1e-5, .1 * longest ** 2) and longest < 4.5 and unit(old) @ unit(new) > .8
        version[a] += 1
        if not ok:
            continue
        for f in gone:
            alive[f] = False
            for q in t[f]:
                at[q].discard(f)
        left -= len(gone)
        for f in at[a]:
            t[f] = [b if q == a else q for q in t[f]]
            at[b].add(f)
        at[a] = set()
        Q[b] += Q[a]
        for o in line[a]:
            line[o].discard(a)
            if o != b:
                line[o].add(b)
                line[b].add(o)
        for q in around | {b}:
            if at[q]:
                version[q] += 1
                consider(q)
    return np.array([x for x, ok in zip(t, alive) if ok]), own[np.array(alive)]


def sculpt(v, quads, fine):
    """Muscles, raised from the plain figure: points, triangles, the muscle of each, how far each point is from a line, and fibres. Left half only."""
    quads = [q for q in quads if v[q, 0].mean() > 0]
    v, t = compact(*refine(v, quads, fine(quads)))
    v[np.abs(v[:, 0]) < .12, 0] = 0
    # Leaves out what no one can see, such as the inside of the mouth.
    dark = openness(v, normals(v, t), t, 120) == 0
    v, t = compact(v, t[~dark[t].all(1)])

    v, t, own = cut(v, t, draw(v, normals(v, t)))
    own = tidy(v, t, own)
    v = relax(v, t, own)
    v, t, own = split_across(v, t, own)
    edge, fibre = to_lines(v, lines(v, t, own)), fibres(v, t, own)

    # Muscles rise from the lines between them.
    muscle, slim = np.zeros(len(v), bool), np.zeros(len(v), bool)
    muscle[t[own > 0]] = True
    slim[t[np.isin(own, [k for k, name in enumerate(NAMES) if name.startswith(('serratus', 'teres', 'neck'))])]] = True
    rise = np.where(muscle, np.where(slim, .3, .46) * (1 - np.exp(-edge / .75)) - .12, -.12 * np.exp(-edge / .5))
    v[:, :3] += normals(v, t) * rise[:, None]
    return v, t, own, edge, fibre


def corners(t, own):
    """A point on a line belongs to several muscles, and becomes a corner of each. Gives (point, muscle) for each corner, and the triangles between them."""
    pairs, t = np.unique(np.stack([t.ravel(), np.repeat(own, 3)], 1), axis=0, return_inverse=True)
    return pairs, t


PARTS = ['skin', *dict.fromkeys(part for part, _, _ in MUSCLES.values())]
PART_OF = np.array([0, *(PARTS.index(part) for part, _, _ in MUSCLES.values())])


def main():
    v, quads = figure(Path(sys.argv[1]))
    bone = bones(v[:, :3])
    v, t, own, edge, fibre = sculpt(v, quads, lambda qs: [sum(bone[i] in ('torso', 'arm', 'fore', 'thigh', 'shin') for i in q) >= 3 for q in qs])
    middle = np.abs(v[:, 0]) < 1e-6
    v = pose(v, 14, 24)
    v[middle, 0] = 0
    n = normals(v, t)
    light = openness(v, n, t, 220)

    of = {(p, l): x for tri, l, xs in zip(t.tolist(), own, fibre) for p, x in zip(tri, xs)}
    bone = bones(v[:, :3])
    face = (v[:, 1] > 157) & (v[:, 2] > 3)
    detail = np.where(face, 4, np.where(np.isin(bone, ['hand', 'foot', 'head']), .5, 1.))
    t, own = simplify(v, t, own, edge, detail, 15000)

    pairs, t = corners(t, own)
    p, l = pairs.T
    part = PART_OF[l]
    whole = lambda a, top: np.clip(np.round(a), 0, top).astype(np.uint8)
    shorts = np.concatenate([np.round(v[p, :3].T * 100).ravel().astype('<i2'), t.ravel().astype('<i2')])
    small = [np.round(n[p].T * 127).ravel().astype(np.int8), whole(part, 255), whole(light[p] * 255, 255), whole(edge[p] * 50, 255), whole(np.array([of[a, b] for a, b in pairs.tolist()]) * 10, 255)]
    out = Path(__file__).resolve().parent.parent / 'src/data/body.json'
    out.write_text(json.dumps({
        'corners': len(p), 'triangles': len(own), 'parts': PARTS,
        # Each corner's x, y and z in tenths of a millimetre, then the corners of each triangle.
        'shorts': base64.b64encode(shorts.tobytes()).decode(),
        # Which way each corner faces, its part, the light that reaches it, its distance to a line and its fibre.
        'bytes': base64.b64encode(b''.join(s.tobytes() for s in small)).decode(),
    }))
    print(len(p), 'corners,', len(own), 'triangles,', len(NAMES) - 1, 'muscles,', out.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
