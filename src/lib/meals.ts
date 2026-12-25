// Saved meals, and reading one from text such as "100 g soya chunks + 200 g dahi". Pure, so it can be tested in Node.
import { indianFoods, starterMeals } from '../data/indian-foods.ts';
import { buildIndex, entryMacros, GRAMS, searchFoods, toFood, total, type FoodEntry, type Index, type Macros, type Portion } from './nutrition.ts';

export type MealItem = Pick<FoodEntry, 'food' | 'portion' | 'count'>;
export type SavedMeal = { id: string; name: string; items: MealItem[] };

export const mealTotal = (items: MealItem[]): Macros => total(items.map((i) => ({ ...i, id: '', meal: 'Snacks' })));
export const itemKcal = (i: MealItem) => entryMacros({ ...i, id: '', meal: 'Snacks' }).kcal;

/** Units that mean a weight on their own. Millilitres count as grams, which is close for milk, curd and curries. */
const weights: Record<string, number> = {
  g: 1, gm: 1, gms: 1, gram: 1, grams: 1, ml: 1, kg: 1000, l: 1000, litre: 1000, oz: 28.35,
};
/** Kitchen measures, used when the food doesn't list its own size for them. */
const measures: Record<string, number> = { katori: 150, bowl: 200, cup: 240, glass: 250, plate: 250, tbsp: 15, tsp: 5, handful: 30, scoop: 30 };
const NUMBER = String.raw`(\d+(?:[.,]\d+)?|\d+\s*/\s*\d+|half|quarter)`;
const PIECE = new RegExp(String.raw`^${NUMBER}?\s*([a-z]+)?\b\s*(?:of\s+)?(.*)$`, 'i');

const VOLUME = /cup|tbsp|tsp|\boz\b|serving|\blb\b|package|container/i;

function amountOf(text: string | undefined): number | null {
  if (!text) return null;
  if (/half/i.test(text)) return 0.5;
  if (/quarter/i.test(text)) return 0.25;
  const [a, b] = text.split('/').map((n) => Number(n.replace(',', '.')));
  return b ? a / b : a;
}

export type Reading = { /** What was typed for this item. */ text: string; item: MealItem | null };

/** Reads each part of a typed meal. Items that match no food come back as null, so they can be shown rather than dropped. */
export function readMeal(text: string, index: Index): Reading[] {
  return text.split(/\s*(?:\+|,(?!\d)|\n|&|\band\b|\bwith\b)\s*/i).map((t) => t.trim()).filter(Boolean).map((part) => {
    const [, number, word = '', rest = ''] = PIECE.exec(part) ?? [];
    const count = amountOf(number);
    const unit = word.toLowerCase().replace(/(?<=katori|bowl|cup|plate|scoop|handful)s$/, '');
    const counted = unit in weights || unit in measures;
    // Without a unit, the word belongs to the food: "3 roti".
    const query = (counted && count !== null ? rest : [word, rest].join(' ')).trim() || part;
    const food = searchFoods(index, query, 1)[0];
    if (!food || count === 0) return { text: part, item: null };
    if (count !== null && unit in weights) return { text: part, item: { food, portion: GRAMS, count: count * weights[unit] } };
    const own = food.portions.find((p) => p.label.toLowerCase().startsWith(unit)) as Portion | undefined;
    const portion = counted && count !== null
      ? own ?? { label: unit, grams: measures[unit] }
      // "3 eggs" means three of the food, not three cups of it.
      : food.portions.find((p) => !VOLUME.test(p.label)) ?? food.portions[0] ?? { label: '100 g', grams: 100 };
    return { text: part, item: { food, portion, count: count ?? 1 } };
  });
}

/** Short name for a meal nobody named. */
export const nameMeal = (items: MealItem[]) => {
  const names = items.map((i) => i.food.name.split(/[,(]/)[0].trim());
  return (names.length > 2 ? `${names.slice(0, 2).join(', ')} and more` : names.join(' and ')).slice(0, 60);
};

/** The meals a new account begins with. Worked out only when asked for, because most starts of the app don't need them. */
export function starters(): SavedMeal[] {
  const indian = buildIndex(indianFoods.map(toFood), true);
  return starterMeals.map(([name, text], i) => ({
    id: `starter-${i + 1}`, name, items: readMeal(text, indian).flatMap((r) => (r.item ? [r.item] : [])),
  }));
}
