"""Builds src/data/foods.json from USDA FoodData Central, SR Legacy (public domain).

Download: https://fdc.nal.usda.gov/download-datasets (SR Legacy, JSON)
Run: python3 scripts/build-foods.py path/to/FoodData_Central_sr_legacy_food_json_2018-04.json
Each row is [name, kcal, protein, carbs, fat, [portion name, grams, ...]], with nutrients per 100 g.
"""
import json, re, sys
from pathlib import Path

NUTRIENTS = {"208": 0, "203": 1, "205": 2, "204": 3}
SKIP = {"Baby Foods", "American Indian/Alaska Native Foods"}
CUTS = {"Beef Products", "Lamb, Veal, and Game Products", "Pork Products"}
# Butcher-level detail that buries the everyday entries in search results.
DETAIL = re.compile(r"\braw\b|trimmed to|\bchoice\b|\bselect\b|\bprime\b|New Zealand|Australian", re.I)

rows = {}
for f in json.load(open(sys.argv[1]))["SRLegacyFoods"]:
    category, name = f["foodCategory"]["description"], f["description"].strip()
    name = re.sub(r"\s*\(Includes foods for USDA's Food Distribution Program\)", "", name)
    if category in SKIP or (category in CUTS and DETAIL.search(name)):
        continue
    values = [None] * 4
    for n in f["foodNutrients"]:
        i = NUTRIENTS.get(n["nutrient"]["number"])
        if i is not None:
            values[i] = n.get("amount")
    if None in values:
        continue
    portions = []
    for p in f["foodPortions"]:
        label, amount = p.get("modifier", "").strip().replace("NLEA serving", "standard serving"), p.get("amount") or 1
        if label and label not in portions and len(portions) < 20:
            portions += [label, round(p["gramWeight"] / amount, 1)]
    rows.setdefault(name, [name, round(values[0]), *(round(v, 1) for v in values[1:]), portions])
out = Path(__file__).resolve().parent.parent / "src/data/foods.json"
out.write_text(json.dumps(sorted(rows.values()), separators=(",", ":"), ensure_ascii=False))
print(len(rows), "foods,", out.stat().st_size // 1024, "KB")
