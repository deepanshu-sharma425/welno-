"""Trains one workout-quality model per goal and writes src/ml/model.ts.

Build muscle, lose fat and get stronger each have their own rubric, so the same session can score
differently: strength wants heavy sets of 1-6 with long rests, muscle wants 10 or more hard sets of
6-15 reps, and fat loss wants 30 minutes or more with short rests.

There is no real labelled data yet. Sessions are simulated, then rated by a rubric
based on general training guidelines. The metrics below therefore show how well the
network learned the rubric, NOT how well it agrees with a real coach. Whether the rubric
itself makes sense is checked separately, by the hand-written workouts in tests/scenarios.test.ts.

To train on real data, replace simulate() and rate() with recorded sessions and ratings.

Run: python3 ml/train.py   (needs numpy)
"""
import json
from pathlib import Path
import numpy as np

FEATURES = ["completion", "reps", "effort", "pace", "progress", "recovery", "repRange", "volume", "minutes",
            "strength", "cardio", "mobility"]
N = len(FEATURES)
GOOD, FAIR = 0.75, 0.50
rng = np.random.default_rng(7)


def simulate(n):
    # Mix typical sessions with uniform ones so every region is covered.
    typical = rng.random(n) < 0.5
    pick = lambda a, b: np.where(typical, a, b)
    x = np.zeros((n, N))
    x[:, 0] = pick(1 - np.abs(rng.normal(0, 0.2, n)), rng.uniform(0, 1, n)).clip(0, 1)
    x[rng.random(n) < 0.35, 0] = 1  # most people finish what they planned
    x[:, 1] = pick(rng.normal(1, 0.12, n), rng.uniform(0.2, 1.8, n)).clip(0.2, 1.8)
    x[:, 2] = pick(rng.normal(0.7, 0.17, n), rng.uniform(0.1, 1, n)).clip(0.1, 1)
    x[:, 3] = pick(rng.normal(1, 0.2, n), rng.uniform(0, 2.5, n)).clip(0, 2.5)
    x[:, 4] = pick(rng.normal(1.02, 0.08, n), rng.uniform(0.4, 1.8, n)).clip(0.4, 1.8)
    x[:, 5] = rng.uniform(0, 4, n)  # 2 means exactly as long as the muscles need
    x[:, 6] = pick(rng.normal(9, 3.5, n), rng.uniform(1, 25, n)).clip(1, 25)  # average reps in weighted sets
    x[:, 7] = pick(rng.normal(14, 5, n), rng.uniform(0, 32, n)).clip(0, 32)  # sets of lifting
    x[:, 8] = pick(rng.normal(40, 14, n), rng.uniform(0, 110, n)).clip(0, 110)
    x[np.arange(n), 9 + rng.integers(0, 3, n)] = 1
    return x


def band(v, zero_lo, full_lo, full_hi, zero_hi):
    """1 inside the ideal range, falling linearly to 0 at the outer limits."""
    return np.minimum((v - zero_lo) / (full_lo - zero_lo), (zero_hi - v) / (zero_hi - full_hi)).clip(0, 1)


# Ideal ranges and how much each part matters, for lifting sessions.
GOALS = {
    "Build muscle": dict(
        key="volume",
        weights=dict(done=.22, effort=.15, reps=.10, pace=.06, progress=.09, rest=.12, range=.12, volume=.14, minutes=0),
        effort=(.3, .7, .9, 1.1), pace=(.2, .7, 1.35, 2.2), range=(2, 6, 15, 28), volume=(2, 10, 22, 36), rest=(.3, 1.5)),
    "Lose fat": dict(
        key="minutes",
        weights=dict(done=.26, effort=.16, reps=.06, pace=.16, progress=.02, rest=.06, range=.04, volume=.04, minutes=.20),
        effort=(.3, .55, .85, 1.05), pace=(.2, .6, 1.1, 1.7), range=(3, 8, 20, 35), volume=(0, 6, 25, 45), rest=(.2, 1.0)),
    "Get stronger": dict(
        key="range",
        weights=dict(done=.18, effort=.16, reps=.10, pace=.08, progress=.18, rest=.14, range=.16, volume=0, minutes=0),
        effort=(.35, .7, .9, 1.05), pace=(.4, .85, 1.6, 2.6), range=(0, 1, 6, 12), volume=(0, 6, 25, 45), rest=(.4, 1.6)),
}


# The share of the score lost when one part is as bad as it can be. Missing the point of the goal always costs 0.35.
SEVERITY = dict(effort=.40, reps=.35, pace=.35, rest=.30, progress=.20, range=.15, volume=.15, minutes=.10)


def rate(x, goal):
    g = GOALS[goal]
    done, reps, effort, pace, progress, rest, rep_range, volume, minutes, strength, cardio, mobility = x.T
    lifting = strength == 1
    parts = dict(
        done=done ** 1.3,
        effort=strength * band(effort, *g["effort"]) + cardio * band(effort, .3, .55, .85, 1.05) + mobility * band(effort, -.1, .15, .55, .95),
        reps=band(reps, .4, .92, 1.15, 1.6),
        pace=band(pace, *g["pace"]),
        progress=band(progress, .6, .98, 1.12, 1.5),
        rest=strength * ((rest - g["rest"][0]) / g["rest"][1]).clip(0, 1) + cardio * (rest / .9).clip(0, 1) + mobility,
        range=np.where(lifting, band(rep_range, *g["range"]), 1),
        volume=np.where(lifting, band(volume, *g["volume"]), 1),
        minutes=np.where(mobility == 1, 1, band(minutes, 5, 30, 70, 130)),
    )
    s = sum(w * parts[k] for k, w in g["weights"].items())
    # An average hides a single big mistake, so the worse a part is, the harder it pulls the whole score down.
    for k, worst in SEVERITY.items():
        s *= 1 - (0.35 if k == g["key"] else worst) * (1 - parts[k]) ** 2
    s *= 0.35 + 0.65 * (done / 0.7).clip(0, 1)
    s *= 0.4 + 0.6 * (pace / 0.4).clip(0, 1)  # far too fast to be a real session
    s -= 0.10 * ((effort > 0.9) & (rest < 1) & (mobility == 0))  # all-out on tired muscles
    return s.clip(0, 1)


def forward(p, x):
    acts = [x]
    for i in range(0, len(p), 2):
        z = acts[-1] @ p[i] + p[i + 1]
        acts.append(np.tanh(z) if i < len(p) - 2 else 1 / (1 + np.exp(-z)))
    return acts


def train(x, y, sizes=(N, 40, 20, 1), epochs=200, batch=256):
    p = []
    for a, b in zip(sizes, sizes[1:]):
        p += [rng.normal(0, np.sqrt(1 / a), (a, b)), np.zeros(b)]
    m, v, t = [np.zeros_like(q) for q in p], [np.zeros_like(q) for q in p], 0
    for epoch in range(epochs):
        lr = 0.004 * 0.5 * (1 + np.cos(np.pi * epoch / epochs))
        order = rng.permutation(len(x))
        for k in range(0, len(x), batch):
            idx = order[k:k + batch]
            acts = forward(p, x[idx])
            delta, grads = (acts[-1] - y[idx, None]) / len(idx), []
            for i in range(len(p) - 2, -1, -2):
                h = acts[i // 2]
                grads = [h.T @ delta, delta.sum(0)] + grads
                if i:
                    delta = (delta @ p[i].T) * (1 - h ** 2)
            t += 1
            for j, g in enumerate(grads):
                m[j] = 0.9 * m[j] + 0.1 * g
                v[j] = 0.999 * v[j] + 0.001 * g * g
                p[j] -= lr * (m[j] / (1 - 0.9 ** t)) / (np.sqrt(v[j] / (1 - 0.999 ** t)) + 1e-8)
    return p


label = lambda s: (s >= GOOD).astype(int) + (s >= FAIR)


def fit(goal):
    x = simulate(120000)
    y = rate(x, goal)
    cut = 100000
    mean, std = x[:cut].mean(0), x[:cut].std(0)
    z = (x - mean) / std
    p = train(z[:cut], y[:cut])
    pred, truth = forward(p, z[cut:])[-1][:, 0], y[cut:]
    metrics = {
        "testSessions": len(truth),
        "meanError": round(float(np.abs(pred - truth).mean()), 4),
        "verdictAccuracy": round(float((label(pred) == label(truth)).mean()), 4),
        "majorityBaseline": round(float(np.bincount(label(truth)).max() / len(truth)), 4),
        "goodVsBadMixups": int((np.abs(label(pred) - label(truth)) == 2).sum()),
    }
    print(goal, json.dumps(metrics))
    layers = [{"weights": p[i].T.round(5).tolist(), "bias": p[i + 1].round(5).tolist()} for i in range(0, len(p), 2)]
    fixtures = [{"goal": goal, "x": a.round(6).tolist(), "score": round(float(b), 4)} for a, b in zip(x[cut:cut + 30], pred)]
    return {"mean": mean.round(5).tolist(), "std": std.round(5).tolist(), "layers": layers, "metrics": metrics}, fixtures


models, fixtures = {}, []
for name in GOALS:
    models[name], f = fit(name)
    fixtures += f
root = Path(__file__).resolve().parent.parent
(root / "src/ml/model.ts").write_text(
    "// Generated by ml/train.py. Do not edit by hand.\nexport const model = "
    + json.dumps({"features": FEATURES, "good": GOOD, "fair": FAIR, "goals": models}) + ";\n")
(root / "ml/fixtures.json").write_text(json.dumps(fixtures))
