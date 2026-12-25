"""Builds src/data/exercises.json from free-exercise-db (public domain).

Source: https://github.com/yuhonas/free-exercise-db
Run: python3 scripts/build-exercises.py path/to/exercises.json
Each row is [name, equipment, kind, primary muscles, secondary muscles].
"""
import json, sys
from pathlib import Path

MUSCLES = {
    "abdominals": "abs", "abductors": "gluteal", "adductors": "adductors", "biceps": "biceps", "calves": "calves",
    "chest": "chest", "forearms": "forearm", "glutes": "gluteal", "hamstrings": "hamstring", "lats": "upper-back",
    "lower back": "lower-back", "middle back": "upper-back", "neck": "neck", "quadriceps": "quadriceps",
    "shoulders": "deltoids", "traps": "trapezius", "triceps": "triceps",
}
EQUIPMENT = {"body only": "Bodyweight", "None": "No equipment", "e-z curl bar": "EZ bar", "foam roll": "Foam roller"}
KIND = {"cardio": "cardio", "stretching": "stretch"}
unique = lambda xs: list(dict.fromkeys(xs))

rows = []
for e in json.load(open(sys.argv[1])):
    primary = unique(MUSCLES[m] for m in e["primaryMuscles"])
    secondary = [m for m in unique(MUSCLES[m] for m in e["secondaryMuscles"]) if m not in primary]
    gear = str(e["equipment"])
    rows.append([e["name"].strip(), EQUIPMENT.get(gear, gear.capitalize()), KIND.get(e["category"], "reps"), primary, secondary])
rows.sort(key=lambda r: r[0].lower())
assert len({r[0] for r in rows}) == len(rows), "exercise names must be unique"
out = Path(__file__).resolve().parent.parent / "src/data/exercises.json"
out.write_text(json.dumps(rows, separators=(",", ":"), ensure_ascii=False))
print(len(rows), "exercises,", out.stat().st_size // 1024, "KB")
