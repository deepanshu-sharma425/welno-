"""Photographs the app's 3D figure doing every exercise. All artwork comes from the code in this folder.

    python3 scripts/pictures/make.py path/to/makehuman/makehuman/data          (all of them: about ten minutes)
    python3 scripts/pictures/make.py path/to/data out.png 'squat|bb' 'curl|db'  (a sheet of a few, to check by eye)

Needs numpy, scipy, Pillow, moderngl and a graphics card. The data folder is the one ../build-body.py uses.
Writes assets/exercises/<n>.webp, each holding the start and finish side by side, small ones of the start alone in
assets/exercises/small, and src/data/exercise-images.ts. Exercises that look the same share a picture.
"""
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from body import equip, grips, settle, solve
from classify import ROWS, choose
from PIL import Image
from poses import POSES
from shapes import Scene
from skin import Figure, build
from studio import FAR, VIEW, Studio

ROOT = Path(__file__).resolve().parents[2]
# The app shows them up to 300 points wide, and 54 in lists, on screens with three pixels to the point.
LARGE, SMALL = 960, 168


# Muscles that only show from behind.
BEHIND = {'trapezius', 'upper-back', 'lower-back', 'gluteal', 'triceps', 'hamstring', 'calves'}


def seen(j, items, main):
    """Turns the scene so that the working muscles show, and hands on a wall aren't hidden behind it."""
    a = 70 if BEHIND & set(main) and j['front'][1] < .5 else 58 if ' wall:' in f' {items}' and 'wall:-' not in items else 0
    a = np.radians(a)
    return np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])


def scene(figure, name, gear='', main=()):
    """The start and the finish: the points of the body and the equipment in each, turned so that the working muscles show."""
    a, b, items = POSES[name]
    first, second = (items, items) if isinstance(items, str) else items
    out = []
    turn = seen(solve(a), first, main)
    for q, extra in ((a, first), ({**a, **b}, second)):
        extra = extra.replace('@', gear)
        j = solve(q)
        for i in (0, 1):
            j['toesflat', i] = j['toe', i][1] < .06
        if 'headplate' in extra:
            j['headplate'] = figure.on_head(j)
        holds = grips(j, extra, name)
        j = settle(j, holds, extra)
        s = Scene()
        equip(s, j, extra, q)
        s.turn(turn)
        out.append(([p @ turn.T for p in figure.pose(j, holds)], s))
    return out


def frame(shots):
    """One frame that fits both: the point to look at, and how much to take in on each side of it."""
    p = np.concatenate([np.concatenate([body[0][::7], *s.edges]) for body, s in shots]) @ VIEW.T
    lo, hi = p.min(0), p.max(0)
    middle = (lo + hi) / 2
    half = np.abs(p[:, :2] - middle[:2]) / (1 - (p[:, 2:] - middle[2]) / FAR)
    return VIEW.T @ middle, half.max() * 1.09


def shoot(studio, figure, shot, f, main, helps):
    """One picture of one position."""
    (p, n), s = shot
    parts = figure.parts.tolist()
    work = np.zeros((len(parts), 2))
    for k, muscles in enumerate((main, helps)):
        work[[parts.index(m) for m in muscles if m in parts], k] = 1
    marks = np.stack([figure.edge, figure.fibre, figure.part > 0], 1)
    gear = None
    if s.parts:
        points, normals, corners, looks = zip(*s.parts)
        start = np.cumsum([0, *map(len, points)])
        looks = np.concatenate([np.tile(look, (len(x), 1)) for look, x in zip(looks, points)])
        gear = np.concatenate(points), np.concatenate(normals), looks[:, :3], looks[:, 3:], np.concatenate([t + k for t, k in zip(corners, start)])
    return studio.draw((p[figure.point], n[figure.point], figure.rest[figure.point], marks, work[figure.part], figure.tri), gear, f)


def pair(studio, figure, name, gear='', main=(), helps=()):
    """The start and the finish side by side, framed together."""
    shots = scene(figure, name, gear, main)
    f = frame(shots)
    return np.concatenate([shoot(studio, figure, shot, f, main, helps) for shot in shots], 1)


def pictures():
    """The picture number for each exercise, and what each picture shows."""
    picks, _ = choose(ROWS)
    looks = [(pose, gear if '@' in str(POSES[pose][2]) else '', tuple(sorted(row[3])), tuple(sorted(row[4]))) for (pose, gear), row in zip(picks, ROWS)]
    unique = list(dict.fromkeys(looks))
    number = {look: i for i, look in enumerate(unique)}
    return [number[look] for look in looks], unique


def save(path, picture, size=None, quality=80):
    picture = Image.fromarray(picture)
    if size:
        picture = picture.resize((size, size), Image.LANCZOS)
    picture.save(path, quality=quality, method=6)


def everything(figure):
    index, unique = pictures()
    folder = ROOT / 'assets/exercises'
    (folder / 'small').mkdir(parents=True, exist_ok=True)
    big, small = Studio(LARGE, 32), Studio(SMALL * 2, 16)
    with ThreadPoolExecutor(4) as pool:
        jobs = []
        for i, (name, gear, main, helps) in enumerate(unique):
            shots = scene(figure, name, gear, main)
            f = frame(shots)
            both = np.concatenate([shoot(big, figure, shot, f, main, helps) for shot in shots], 1)
            jobs.append(pool.submit(save, folder / f'{i}.webp', both))
            jobs.append(pool.submit(save, folder / f'small/{i}.webp', shoot(small, figure, shots[0], frame(shots[:1]), main, helps), SMALL))
            if len(jobs) > 16:  # keep only a few in memory
                jobs.pop(0).result()
                jobs.pop(0).result()
            if i % 50 == 49:
                print(i + 1, 'of', len(unique), file=sys.stderr, flush=True)
        for job in jobs:
            job.result()
    for old in folder.rglob('*.webp'):
        if int(re.sub(r'\D', '', old.stem) or -1) >= len(unique):
            old.unlink()
    lines = lambda where: '\n'.join(f"  () => require('../../assets/exercises/{where}{i}.webp')," for i in range(len(unique)))
    (ROOT / 'src/data/exercise-images.ts').write_text(
        '// Generated by scripts/pictures/make.py. Do not edit by hand.\n'
        '/** Which picture each exercise uses, in the order of exercises.json. */\n'
        f"const pictureOf = [{','.join(map(str, index))}];\n"
        '// Each file is loaded only when it is first shown.\n'
        f'const large: (() => number)[] = [\n{lines("")}\n];\n'
        f'const small: (() => number)[] = [\n{lines("small/")}\n];\n'
        '/** The start and the finish side by side. */\n'
        'export const pictureFor = (exercise: number) => large[pictureOf[exercise]]?.();\n'
        '/** The start alone, for lists. */\n'
        'export const thumbFor = (exercise: number) => small[pictureOf[exercise]]?.();\n')
    size = sum(f.stat().st_size for f in folder.rglob('*.webp')) // 1024
    print(len(index), 'exercises,', len(unique), 'pictures,', size, 'KB', file=sys.stderr)


def sheet(figure, out, names):
    studio = Studio(320, 12)
    rows = [pair(studio, figure, *name.split('|')) for name in names]
    Image.fromarray(np.concatenate(rows)).save(out)


if __name__ == '__main__':
    data, *rest = sys.argv[1:]
    figure = Figure(build(Path(data)))
    if rest:
        sheet(figure, rest[0], rest[1:])
    else:
        everything(figure)
