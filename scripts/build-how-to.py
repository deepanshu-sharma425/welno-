"""Builds src/data/how-to.json from a copy of github.com/yuhonas/free-exercise-db, whose text is public domain (Unlicense).

    python3 scripts/build-how-to.py path/to/free-exercise-db

The pictures are not from there: scripts/pictures draws our own.
"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
names = [row[0] for row in json.loads((ROOT / 'src/data/exercises.json').read_text())]
source = {e['name']: e for e in json.loads((Path(sys.argv[1]) / 'dist/exercises.json').read_text())}
steps = [[source[n]['level'], [' '.join(s.split()) for s in source[n]['instructions'] if s.strip()]] for n in names]
(ROOT / 'src/data/how-to.json').write_text(json.dumps(steps, ensure_ascii=False, separators=(',', ':')))
print(sum(1 for s in steps if s[1]), 'exercises with steps')
