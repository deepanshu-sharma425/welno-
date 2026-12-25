/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { indianFoods, starterMeals } from '../src/data/indian-foods.ts';
import { mealTotal, nameMeal, readMeal, starters } from '../src/lib/meals.ts';
import { bmi, buildIndex, calorieState, macrosFor, mealAt, searchFoods, suggestFood, toFood, total, type FoodRow } from '../src/lib/nutrition.ts';

const rows = JSON.parse(readFileSync(new URL('../src/data/foods.json', import.meta.url), 'utf8')) as FoodRow[];
const foods = rows.map(toFood);
const index = buildIndex(foods);

test('the food list is large, unique and has sane values', () => {
  assert.ok(foods.length > 5000);
  assert.equal(new Set(foods.map((f) => f.name)).size, foods.length);
  for (const f of foods) {
    assert.ok(f.kcal >= 0 && f.kcal <= 902 && f.protein >= 0 && f.carbs >= 0 && f.fat >= 0, f.name);
    assert.ok(f.portions.every((p) => p.grams > 0 && p.label), f.name);
  }
  // Calories should roughly equal 4 x protein + 4 x carbs + 9 x fat.
  const close = foods.filter((f) => Math.abs(4 * f.protein + 4 * f.carbs + 9 * f.fat - f.kcal) <= Math.max(25, f.kcal * 0.2));
  assert.ok(close.length / foods.length > 0.93, String(close.length / foods.length));
});

test('everyday searches put the plain food first', () => {
  const heads = { banana: 'Bananas', apple: 'Apples', egg: 'Egg', milk: 'Milk', 'white rice': 'Rice', 'chicken breast': 'Chicken', roti: 'Bread' };
  for (const [query, head] of Object.entries(heads)) assert.equal(searchFoods(index, query)[0].name.split(/[, ]/)[0], head, query);
  assert.equal(searchFoods(index, 'zzzz').length, 0);
  assert.equal(searchFoods(index, '  ').length, 0);
});

test('macros scale with the amount and add up', () => {
  const food = { name: 'x', kcal: 200, protein: 10, carbs: 20, fat: 8, portions: [] };
  assert.deepEqual(macrosFor(food, 50), { kcal: 100, protein: 5, carbs: 10, fat: 4 });
  const entry = { id: '1', meal: 'Lunch' as const, food, portion: { label: 'cup', grams: 150 }, count: 2 };
  assert.deepEqual(total([entry, entry]), { kcal: 1200, protein: 60, carbs: 120, fat: 48 });
});

test('meals follow the clock', () => assert.deepEqual([8, 13, 17, 20, 1].map(mealAt), ['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'Snacks']));

test('suggested food goals follow goal, weight and height', () => {
  const base = { kg: 70, cm: 175, goal: 'Build muscle' } as const;
  const muscle = suggestFood(base);
  assert.deepEqual(muscle, { kcal: 2450, protein: 125, fat: 65, carbs: 340 });
  assert.ok(suggestFood({ ...base, goal: 'Lose fat' }).kcal < muscle.kcal);
  // The same heavy weight means more food for a taller person.
  assert.ok(suggestFood({ ...base, kg: 110, cm: 190 }).kcal > suggestFood({ ...base, kg: 110, cm: 160 }).kcal);
  for (const kg of [30, 250]) for (const cm of [100, 230]) {
    const s = suggestFood({ kg, cm, goal: 'Lose fat' });
    assert.ok(s.kcal >= 1200 && s.kcal < 6000 && s.carbs >= 50, JSON.stringify(s));
  }
});

test('calories eaten are fine, close to the goal, or over it by the amount shown', () => {
  assert.deepEqual(calorieState(0, 2000), { level: 'good', left: 2000, over: 0, percent: 0 });
  assert.equal(calorieState(1799, 2000).level, 'good');
  assert.equal(calorieState(1800, 2000).level, 'close');
  assert.equal(calorieState(2000.4, 2000).level, 'close', 'what is shown is exactly the goal');
  assert.deepEqual(calorieState(2500.6, 2000), { level: 'over', left: -501, over: 501, percent: 25 });
});

test('BMI uses the WHO adult ranges and gives the usual weights for a height', () => {
  const b = bmi(70, 175);
  assert.equal(b.value.toFixed(1), '22.9');
  assert.equal(b.band, 'Usual');
  assert.deepEqual([b.low, b.high].map(Math.round), [57, 77]);
  assert.deepEqual([18.4, 18.5, 24.9, 25, 29.9, 30].map((v) => bmi(v, 100).band), ['Below', 'Usual', 'Usual', 'Above', 'Above', 'Well above']);
  // Someone underweight is never told to eat less.
  assert.equal(suggestFood({ kg: 48, cm: 175, goal: 'Lose fat' }).kcal, suggestFood({ kg: 48, cm: 175, goal: 'Get stronger' }).kcal);
});

const everyday = [...buildIndex(indianFoods.map(toFood), true), ...index];
const read = (text: string) => readMeal(text, everyday).map(({ item }) => item && [item.food.name, Math.round(item.count * item.portion.grams)]);

test('reads a typed Indian meal', () => {
  assert.deepEqual(read('100 g soya chunks + 200 g dahi'), [['Soya chunks, dry', 100], ['Dahi (curd), whole milk', 200]]);
  assert.deepEqual(read('3 roti, 1.5 katori rajma and 250ml milk'), [['Roti (chapati), homemade', 120], ['Rajma curry (kidney beans)', 225], ['Milk, toned', 250]]);
  assert.deepEqual(read('2 eggs\nhalf katori rice'), [['Egg, boiled', 100], ['Rice (chawal), white, cooked', 75]]);
  assert.deepEqual(read('xyzzy + 1 banana'), [null, ['Banana', 118]], 'a miss is reported, not dropped');
  assert.deepEqual(read(' + , '), []);
});

test('soya chunks and dahi add up to the label values', () => {
  const meals = starters();
  const [first] = meals;
  const sum = mealTotal(first.items);
  assert.equal(Math.round(sum.kcal), 467);
  assert.equal(Math.round(sum.protein), 59);
  assert.equal(nameMeal(first.items), 'Soya chunks and Dahi');
  assert.ok(meals.every((m, i) => m.items.length === starterMeals[i][1].split('+').length), 'every starter meal is read in full');
});

test('Indian food values are consistent', () => {
  const names = new Set(indianFoods.map(([name]) => name));
  assert.equal(names.size, indianFoods.length);
  for (const [name, kcal, protein, carbs, fat, portions] of indianFoods) {
    const fromMacros = protein * 4 + carbs * 4 + fat * 9;
    assert.ok(Math.abs(fromMacros - kcal) / kcal < 0.12, `${name}: ${kcal} against ${fromMacros}`);
    assert.ok(portions.length >= 2 && portions.length % 2 === 0, name);
  }
});
