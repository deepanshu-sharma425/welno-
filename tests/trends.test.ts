/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ranges, strengthTrend, weekTotals } from '../src/lib/trends.ts';
import type { Session } from '../src/lib/training.ts';

const at = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour).getTime();
const now = at(6, 17); // A Wednesday. That week starts on Monday the 15th.
/** A workout with one single of each lift, so the estimated max is the weight itself. */
const workout = (startedAt: number, lifts: Record<string, number>, over: Partial<Session> = {}): Session => ({
  id: String(startedAt), planId: null, title: 'x', category: 'Strength', plannedMinutes: null, startedAt, seconds: 1800, effort: 7, kcal: 100,
  exercises: Object.entries(lifts).map(([name, kg]) => ({
    name, kind: 'reps', primary: ['chest'], secondary: [], target: { sets: 1, reps: 1, kg, seconds: 0 }, sets: [{ parts: [{ reps: 1, kg, seconds: 0 }] }],
  })),
  ...over,
});

test('weeks add up from Monday to Sunday, with this week kept apart', () => {
  const list = [workout(at(6, 16), { Bench: 50 }), workout(at(6, 14, 23), { Bench: 60 }), workout(at(6, 8, 0), { Bench: 40 }), workout(at(5, 27), { Bench: 30 })];
  const { full, now: thisWeek } = weekTotals(list, now, ranges['3M']);
  assert.deepEqual(full.map((w) => [new Date(w.at).getDate(), w.kcal, w.volume, w.minutes]), [[31, 100, 30, 30], [7, 0, 0, 0], [14, 200, 100, 60]]);
  assert.deepEqual([thisWeek.kcal, thisWeek.volume, new Date(thisWeek.at).getDate()], [100, 50, 21]);
});

test('weeks start at the first workout and stop at the range', () => {
  assert.deepEqual(weekTotals([], now, 5).full, []);
  assert.equal(weekTotals([workout(at(6, 16), { Bench: 50 })], now, 5).full.length, 0, 'nothing is finished in the first week');
  assert.equal(weekTotals([workout(at(1, 5), { Bench: 50 })], now, 5).full.length, 5, 'an old workout fills the whole range');
  assert.equal(weekTotals([workout(at(6, 18), { Bench: 50 })], now, 5).now.kcal, 0, 'nothing from the future');
  // Clocks change inside the range in many countries, and no week may be lost or counted twice.
  const daily = Array.from({ length: 400 }, (_, i) => workout(new Date(2026, 5, 17 - i, 10).getTime(), { Bench: 50 }));
  const year = weekTotals(daily, now, 52);
  assert.equal(year.full.length, 52);
  assert.ok(year.full.every((w) => w.kcal === 700), year.full.map((w) => w.kcal).join());
  assert.equal(year.now.kcal, 300);
});

test('strength is the average change over the lifts kept up', () => {
  const list = [workout(at(5, 13), { Bench: 100, Squat: 100, Curl: 20 }), workout(at(6, 10), { Bench: 121, Squat: 100 })];
  const { points, lifts } = strengthTrend(list, now, 13);
  assert.equal(points[0].value, 0);
  assert.ok(Math.abs(points.at(-1)!.value - 10) < 1e-9, 'bench +21% and squat +0% average to +10%'); // √1.21 = 1.1
  assert.deepEqual(lifts.map((l) => [l.name, l.from, l.to, Math.round(l.percent)]), [['Bench', 100, 121, 21], ['Squat', 100, 100, 0]]);
  assert.equal(new Date(points.at(-1)!.at).getDate(), 17, 'the last point is today, not next Sunday');
});

test('a new lift or a light day does not move the strength line', () => {
  const before = [workout(at(5, 6), { Bench: 100 }), workout(at(5, 20), { Bench: 110 })];
  const joined = strengthTrend([...before, workout(at(6, 3), { Bench: 110, Press: 30 }), workout(at(6, 10), { Bench: 110, Press: 30 })], now, 13);
  assert.ok(Math.abs(joined.points.at(-1)!.value - 10) < 1e-9);
  const light = strengthTrend([...before, workout(at(6, 10), { Bench: 60 })], now, 13);
  assert.ok(Math.abs(light.points.at(-1)!.value - 10) < 1e-9, 'one easy day within four weeks');
  // A month and more of lighter work is a real change.
  const weaker = strengthTrend([workout(at(4, 1), { Bench: 100 }), workout(at(5, 20), { Bench: 80 }), workout(at(6, 10), { Bench: 80 })], now, 13);
  assert.ok(Math.abs(weaker.points.at(-1)!.value + 20) < 1e-9);
});

test('strength starts from what someone could already lift, and needs a lift twice', () => {
  const list = [workout(at(1, 5), { Bench: 50 }), workout(at(3, 2), { Bench: 80 }), workout(at(6, 9), { Bench: 88 })];
  assert.ok(Math.abs(strengthTrend(list, now, 5).points.at(-1)!.value - 10) < 1e-9, 'a month back the best was 80');
  assert.ok(Math.abs(strengthTrend(list, now, 52).points.at(-1)!.value - 76) < 1e-9, 'a year back it was 50');
  assert.deepEqual(strengthTrend([workout(at(6, 9), { Bench: 88 })], now, 13), { points: [], lifts: [] });
  assert.deepEqual(strengthTrend([], now, 13), { points: [], lifts: [] });
});
