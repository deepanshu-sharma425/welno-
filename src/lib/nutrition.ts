// Pure nutrition maths, testable in Node.
import { isMinor, restingKcal, type Person } from './calories.ts';
import type { Goal } from './training.ts';

export type Macros = { kcal: number; protein: number; carbs: number; fat: number };
export type Portion = { label: string; grams: number };
/** Nutrients are per 100 g. */
export type Food = Macros & { name: string; portions: Portion[]; custom?: boolean };
export type Meal = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
/** Keeps its own copy of the nutrients, so later edits to a food don't rewrite history. */
export type FoodEntry = { id: string; meal: Meal; food: Food; portion: Portion; count: number };

export const meals: Meal[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
export const GRAMS: Portion = { label: 'g', grams: 1 };

export const macrosFor = ({ kcal, protein, carbs, fat }: Macros, grams: number): Macros =>
  ({ kcal: (kcal * grams) / 100, protein: (protein * grams) / 100, carbs: (carbs * grams) / 100, fat: (fat * grams) / 100 });
export const entryMacros = (e: FoodEntry) => macrosFor(e.food, e.portion.grams * e.count);
export function total(entries: FoodEntry[]): Macros {
  const sum = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const entry of entries) {
    const m = entryMacros(entry);
    sum.kcal += m.kcal;
    sum.protein += m.protein;
    sum.carbs += m.carbs;
    sum.fat += m.fat;
  }
  return sum;
}

/** Where a day's calories stand. Counted from the rounded numbers people see, so they always add up. */
export function calorieState(eaten: number, goal: number) {
  const left = Math.round(goal) - Math.round(eaten);
  const level = left < 0 ? 'over' : left <= goal * 0.1 ? 'close' : 'good';
  return { level, left, over: Math.max(-left, 0), percent: Math.round((Math.max(-left, 0) / goal) * 100) } as const;
}

export const mealAt = (hour: number): Meal =>
  hour >= 4 && hour < 11 ? 'Breakfast' : hour >= 11 && hour < 16 ? 'Lunch' : hour >= 18 && hour < 23 ? 'Dinner' : 'Snacks';

export type FoodRow = [name: string, kcal: number, protein: number, carbs: number, fat: number, portions: (string | number)[]];
export const toFood = ([name, kcal, protein, carbs, fat, p]: FoodRow): Food => ({
  name, kcal, protein, carbs, fat,
  portions: Array.from({ length: p.length / 2 }, (_, i) => ({ label: String(p[i * 2]), grams: Number(p[i * 2 + 1]) })),
});

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
const singular = (s: string) => s.replace(/(?<=[aeiou]t?o)es$|(?<=[^s])s$/, '');
const words = (s: string) => plain(s).split(' ').map(singular);
type Item = { food: Food; words: string[]; parts: string[]; base: number; everyday: boolean };
export type Index = Item[];

// Processed, unusual or branded versions rank below the everyday food of the same name.
const UNUSUAL = /\b(dried|dehydrated|powder|powdered|dry|imitation|substitute|sheep|goat|human|buffalo|duck|goose|quail|turkey|low sodium|unprepared|canned|frozen|flavou?r(ed)?|skin only|yolk|white, )\b/i;
const BRANDED = /\b[A-Z][A-Z']{3,}\b/;
const PLAIN = /\b(fresh|cooked|whole|brewed|raw|boiled)\b/i;

/** `everyday` foods were picked by hand, so they come before others with the same words. */
export const buildIndex = (foods: Food[], everyday = false): Index =>
  foods.map((food) => {
    // Everyday foods give their other name in brackets, which counts as much as the first.
    const parts = food.name.split(everyday ? /[,()]/ : ',').map(words);
    return {
      food, everyday, words: parts.flat(), parts: (everyday ? parts : parts.slice(0, 2)).map((p) => p.join(' ')),
      base: food.custom ? -1000 : everyday ? food.name.length - 90
        : food.name.length + (UNUSUAL.test(food.name) ? 60 : 0) + (BRANDED.test(food.name) ? 90 : 0) - (PLAIN.test(food.name) ? 20 : 0),
    };
  });

/** Every word must start a word in the name. Whole-word matches and plainly named foods come first. */
export function searchFoods(index: Index, query: string, limit = 60): Food[] {
  if (!plain(query)) return [];
  const wanted = words(query);
  const phrase = wanted.join(' ');
  const found: { food: Food; rank: number }[] = [];
  for (const item of index) {
    if (!wanted.every((w) => item.words.some((x) => x.startsWith(w)))) continue;
    const partial = wanted.filter((w) => !item.words.includes(w)).length;
    const [head, second] = item.parts;
    const place = head === phrase || (item.everyday && item.parts.includes(phrase)) ? 0 : wanted.includes(head) ? 10 : second === phrase ? 25 : 100;
    found.push({ food: item.food, rank: item.base + partial * 80 + place });
  }
  return found.sort((a, b) => a.rank - b.rank).slice(0, limit).map((r) => r.food);
}

/** kcal per kg and grams of protein per kg, for when age isn't known. */
const byWeight: Record<Goal, [number, number]> = { 'Build muscle': [35, 1.8], 'Lose fat': [26, 2], 'Get stronger': [33, 1.8] };
/** How far from break-even each goal eats. */
const surplus: Record<Goal, number> = { 'Build muscle': 1.1, 'Lose fat': 0.8, 'Get stronger': 1.05 };

/** What a day burns by the textbook: resting energy times an activity factor from gym days. */
export const usualBurn = (resting: number, gymDays: number) => resting * (1.35 + 0.05 * gymDays);

/**
 * Daily targets as a starting point. A measured burn is used when there is one. Otherwise, with an age, energy is resting
 * energy (Mifflin-St Jeor) times an activity factor from gym days; without one it falls back to kcal per kg.
 */
export function suggestFood({ goal, gymDays = 3, burn = null, ...person }: Pick<Person, 'kg' | 'cm'> & Partial<Person> & { goal: Goal; gymDays?: number; burn?: number | null }): Macros {
  const { kg, cm, born = null, sex = null } = person;
  const minor = isMinor(born);
  // Never suggest eating less to someone who is still growing or already below the usual range.
  const plan = goal === 'Lose fat' && (minor || bmi(kg, cm).band === 'Below') ? 'Get stronger' : goal;
  const [perKg, proteinPerKg] = byWeight[plan];
  // Needs don't rise in step with weight above the usual range for a height, so count 40% of the part above it.
  const usual = 25 * (cm / 100) ** 2;
  const size = kg > usual ? usual + (kg - usual) * 0.4 : kg;
  const to = (n: number, step: number) => Math.round(n / step) * step;
  const resting = restingKcal({ kg, cm, born, sex });
  const energy = burn !== null ? burn * surplus[plan] : born === null ? size * perKg : usualBurn(resting, gymDays) * surplus[plan];
  // Eating less than the body uses at rest is for a doctor to plan.
  const kcal = Math.max(born === null ? 1200 : Math.max(1200, Math.ceil(resting / 50) * 50), to(energy, 50));
  const protein = to(size * proteinPerKg, 5);
  const fat = to(size * 0.9, 5);
  return { kcal, protein, fat, carbs: Math.max(50, to((kcal - protein * 4 - fat * 9) / 4, 5)) };
}

/** Body mass index with the World Health Organization's adult ranges. */
export function bmi(kg: number, cm: number) {
  const m2 = (cm / 100) ** 2;
  const value = kg / m2;
  const band = value < 18.5 ? 'Below' : value < 25 ? 'Usual' : value < 30 ? 'Above' : 'Well above';
  /** Weights at the ends of the usual range for this height. */
  return { value, band, low: 18.5 * m2, high: 25 * m2 } as const;
}
