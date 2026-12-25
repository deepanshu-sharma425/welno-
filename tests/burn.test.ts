/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { burnHistory, intakeByDay, KCAL_PER_KG, measureBurn, type Burn } from '../src/lib/burn.ts';
import { suggestFood, usualBurn } from '../src/lib/nutrition.ts';
import { dayKey } from '../src/lib/training.ts';

const now = new Date(2026, 5, 29, 9).getTime();
const day = (ago: number, from = now) => {
  const d = new Date(from);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ago));
};
const RESTING = 1700;
function random(seed: number) {
  let n = seed;
  const next = () => (n = (n * 48271) % 2147483647) / 2147483647;
  return { next, normal: () => Math.sqrt(-2 * Math.log(next() || 1e-9)) * Math.cos(2 * Math.PI * next()) };
}
/** Someone whose true burn is known, eating around `eats` with everyday noise on the plate and the scale. */
function live({ burns, eats, days = 28, seed = 1, scale = 0.5, plate = 200, skipFood = 0, skipScale = 0 }: {
  burns: number; eats: number; days?: number; seed?: number; scale?: number; plate?: number; skipFood?: number; skipScale?: number;
}) {
  const { next, normal } = random(seed * 7919);
  const [intake, weights]: Record<string, number>[] = [{}, {}];
  let kg = 80;
  for (let ago = days; ago >= 0; ago--) {
    if (next() >= skipScale || ago === days || ago === 0) weights[day(ago)] = kg + normal() * scale;
    const kcal = eats + normal() * plate;
    if (ago > 0 && next() >= skipFood) intake[day(ago)] = kcal;
    kg += (kcal - burns) / KCAL_PER_KG;
  }
  return { intake, weights };
}
const burnOf = (p: { intake: Record<string, number>; weights: Record<string, number> }, at = now): Burn => {
  const result = measureBurn(p.intake, p.weights, RESTING, at);
  assert.ok('burn' in result, JSON.stringify(result));
  return result.burn;
};

test('without noise it is exactly the one-line sum: eaten + kg lost × 7,700 ÷ days', () => {
  const p = live({ burns: 2500, eats: 2000, scale: 0, plate: 0 });
  const burn = burnOf(p);
  const lost = p.weights[day(28)] - p.weights[day(0)];
  assert.ok(Math.abs(burn.kcal - (2000 + (lost * 7700) / 28)) < 0.01);
  assert.ok(Math.abs(burn.kcal - 2500) < 0.01);
  assert.equal(burn.days, 28);
  assert.equal(burn.foodDays, 28);
});

test('gaining and holding steady work the same way', () => {
  assert.ok(Math.abs(burnOf(live({ burns: 2500, eats: 2900, scale: 0, plate: 0 })).kcal - 2500) < 0.01);
  assert.ok(Math.abs(burnOf(live({ burns: 2300, eats: 2300, scale: 0, plate: 0 })).kcal - 2300) < 0.01);
});

test('it finds the true burn through everyday noise, and its error range is honest', () => {
  let inside = 0;
  let sum = 0;
  let people = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const burns = 1900 + (seed % 12) * 100;
    const p = live({ burns, eats: burns - 500, seed, skipFood: 0.1, skipScale: 0.2 });
    const result = measureBurn(p.intake, p.weights, RESTING, now);
    if (!('burn' in result)) continue; // By chance, a few people skip too many days to say.
    people++;
    sum += Math.abs(result.burn.kcal - burns);
    if (Math.abs(result.burn.kcal - burns) <= result.burn.give) inside++;
  }
  const off = sum / people;
  console.log(`      off by ${Math.round(off)} kcal on average; ${inside} of ${people} inside the stated range`);
  assert.ok(people > 390, String(people));
  assert.ok(off < 110, `off by ${off} on average`);
  assert.ok(inside / people > 0.85 && inside / people < 0.97, `${inside} of ${people} inside the range`);
});

test('a trend through every weigh-in beats comparing the first with the last', () => {
  let [trend, ends] = [0, 0];
  for (let seed = 1; seed <= 200; seed++) {
    const p = live({ burns: 2500, eats: 2000, seed });
    trend += Math.abs(burnOf(p).kcal - 2500);
    const eaten = Object.values(p.intake).reduce((a, b) => a + b, 0) / 28;
    ends += Math.abs(eaten + ((p.weights[day(28)] - p.weights[day(0)]) * 7700) / 28 - 2500);
  }
  assert.ok(trend < ends * 0.8, `${trend} against ${ends}`);
});

test('two weeks are the least it needs, and more data narrows the range', () => {
  const full = live({ burns: 2500, eats: 2000 });
  const only = (days: number) => ({
    intake: Object.fromEntries(Object.entries(full.intake).filter(([d]) => d >= day(days))), weights: Object.fromEntries(Object.entries(full.weights).filter(([d]) => d >= day(days))),
  });
  assert.ok('missing' in measureBurn(only(13).intake, only(13).weights, RESTING, now));
  assert.ok(burnOf(only(14)).give > burnOf(full).give * 1.5);
  assert.deepEqual(measureBurn({}, {}, RESTING, now), { missing: { days: { have: 0, need: 14 }, weighIns: { have: 0, need: 5 }, foodDays: { have: 0, need: 10 } } });
});

test('it says what is missing', () => {
  const p = live({ burns: 2500, eats: 2000 });
  const few = Object.fromEntries(Object.entries(p.weights).filter((_, i) => i % 9 === 0));
  assert.deepEqual(measureBurn(p.intake, few, RESTING, now), { missing: { days: { have: 27, need: 14 }, weighIns: { have: 4, need: 5 }, foodDays: { have: 27, need: 19 } } });
  const gaps = Object.fromEntries(Object.entries(p.intake).filter((_, i) => i % 2 === 0));
  const result = measureBurn(gaps, p.weights, RESTING, now);
  assert.ok('missing' in result && result.missing.foodDays.have === 14 && result.missing.foodDays.need === 20);
  // Food logged before the first weigh-in already shows as progress.
  const early = measureBurn(p.intake, {}, RESTING, now);
  assert.ok('missing' in early && early.missing.foodDays.have === 28);
});

test('today’s unfinished food, half-logged days and old data are left out', () => {
  const p = live({ burns: 2500, eats: 2000, scale: 0, plate: 0 });
  const before = burnOf(p).kcal;
  assert.equal(burnOf({ ...p, intake: { ...p.intake, [day(0)]: 90 } }).kcal, before);
  assert.equal(burnOf({ intake: { ...p.intake, [day(60)]: 9000 }, weights: { ...p.weights, [day(60)]: 120 } }).kcal, before);
  const partial = burnOf({ ...p, intake: { ...p.intake, [day(5)]: 300, [day(9)]: 150 } });
  assert.equal(partial.partial, 2);
  assert.ok(Math.abs(partial.kcal - before) < 1);
});

test('weigh-ins from before food was logged don’t count', () => {
  const p = live({ burns: 2500, eats: 2000, scale: 0, plate: 0 });
  // Five kilos lost in the two weeks before the food log starts would otherwise look like a huge burn.
  const intake = Object.fromEntries(Object.entries(p.intake).filter(([d]) => d >= day(16)));
  const weights = Object.fromEntries(Object.entries(p.weights).map(([d, kg]) => [d, d < day(16) ? kg + 5 : kg]));
  assert.ok(Math.abs(burnOf({ intake, weights }).kcal - 2500) < 0.01);
});

test('an answer that can’t be right is flagged', () => {
  assert.equal(burnOf(live({ burns: 1200, eats: 1200, scale: 0 })).odd, 'low');
  assert.equal(burnOf(live({ burns: 5600, eats: 2500, scale: 0 })).odd, 'high');
  assert.equal(burnOf(live({ burns: 2500, eats: 2000 })).odd, null);
});

test('clock changes don’t move a day', () => {
  // Late March and late October cover the clock changes in Europe and the US.
  for (const [m, d] of [[2, 31], [10, 5]]) {
    const at = new Date(2026, m, d, 8).getTime();
    const [intake, weights]: Record<string, number>[] = [{}, {}];
    for (let ago = 28; ago >= 0; ago--) {
      weights[day(ago, at)] = 80 + (ago * 500) / KCAL_PER_KG;
      if (ago) intake[day(ago, at)] = 2000;
    }
    const burn = burnOf({ intake, weights }, at);
    assert.equal(burn.days, 28);
    assert.ok(Math.abs(burn.kcal - 2500) < 0.01);
  }
});

test('the history follows a burn that drops during a cut', () => {
  const p = live({ burns: 2500, eats: 2000, days: 84, scale: 0, plate: 0 });
  const points = burnHistory(p.intake, p.weights, RESTING, now);
  assert.ok(points.length >= 10 && points.every((x) => Math.abs(x.value - 2500) < 1));
  assert.ok(points.every((x, i) => !i || x.at > points[i - 1].at));
  assert.deepEqual(burnHistory({}, {}, RESTING, now), []);
});

test('food entries add up by day', () => {
  const food = { name: 'x', kcal: 200, protein: 0, carbs: 0, fat: 0, portions: [] };
  const entry = (count: number) => ({ id: String(count), meal: 'Lunch' as const, food, portion: { label: 'g', grams: 1 }, count });
  assert.deepEqual(intakeByDay({ a: [entry(100), entry(50)], b: [] }), { a: 300 });
});

test('a measured burn replaces the formula in food goals, with the same safety limits', () => {
  const year = new Date().getFullYear();
  const person = { kg: 80, cm: 180, born: year - 30, sex: 'Male' as const, gymDays: 3 };
  assert.equal(suggestFood({ ...person, goal: 'Lose fat', burn: 3000 }).kcal, 2400);
  assert.equal(suggestFood({ ...person, goal: 'Build muscle', burn: 3000 }).kcal, 3300);
  // Never below resting, however low the measurement.
  assert.equal(suggestFood({ ...person, goal: 'Lose fat', burn: 1800 }).kcal, 1800);
  // Someone still growing isn't given a cut.
  assert.ok(suggestFood({ ...person, born: year - 16, goal: 'Lose fat', burn: 3000 }).kcal > 3000);
  assert.deepEqual(suggestFood({ ...person, goal: 'Lose fat', burn: null }), suggestFood({ ...person, goal: 'Lose fat' }));
  assert.equal(usualBurn(1780, 3), 2670);
});
