/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { change, highlights, plateau, plateauAdvice, wantsLess, weekSoFar, weighInsByMonth, weeklyAverages, weightPlan } from '../src/lib/insights.ts';
import type { Muscle, Session } from '../src/lib/training.ts';

const at = (day: number, hour = 12) => new Date(2026, 5, day, hour).getTime(); // 15 June 2026 is a Monday.
const session = (startedAt: number, kcal = 200, muscle: Muscle = 'chest', kg = 40): Session => ({
  id: String(startedAt), planId: null, title: 'x', category: 'Strength', plannedMinutes: null, startedAt, seconds: 1800, effort: 7, kcal,
  exercises: [{ name: muscle, kind: 'reps', primary: [muscle], secondary: [], target: { sets: 1, reps: 10, kg, seconds: 0 }, sets: [{ parts: [{ reps: 10, kg, seconds: 0 }] }] }],
});

test('this week is compared with the same part of last week', () => {
  const list = [session(at(17, 9), 300), session(at(15, 9), 100), session(at(12), 999), session(at(9), 200), session(at(5), 50)];
  const week = weekSoFar(list, at(17));
  assert.deepEqual(week.kcal, { now: 400, before: 200 }); // Friday the 12th hasn't come round yet this week.
  assert.deepEqual(week.volume, { now: 800, before: 400 });
  assert.equal(change(week.kcal), 100);
  assert.equal(change({ now: 5, before: 0 }), null);
});

/** A weigh-in on each of these June days. */
const june = (from: number, kgs: number[]) => Object.fromEntries(kgs.map((kg, i) => [`2026-06-${String(from + i).padStart(2, '0')}`, kg]));

test('weekly averages count back from today and skip empty weeks', () => {
  const weights = { '2026-05-20': 84, ...june(4, [82, 81]), ...june(11, [80, 81, 80.5]) };
  const weeks = weeklyAverages(weights, at(17));
  assert.deepEqual(weeks.map((w) => [w.kg, w.count]), [[84, 1], [81.5, 2], [80.5, 3]]);
  assert.equal(new Date(weeks[2].at).getDate(), 17);
  assert.deepEqual(weeklyAverages({}, at(17)), []);
  assert.equal(weeklyAverages(weights, at(17), 1).length, 1);
});

test('weight history lists every weigh-in newest first, by month', () => {
  // Saved out of order on purpose, across a year end.
  const months = weighInsByMonth({ '2026-01-02': 81, '2025-12-30': 82, '2025-12-10': 83, '2026-01-20': 81 });
  assert.deepEqual(months.map((m) => [new Date(m.at).getFullYear(), new Date(m.at).getMonth(), m.average]), [[2026, 0, 81], [2025, 11, 82.5]]);
  assert.deepEqual(months.flatMap((m) => m.data.map((w) => [w.day, w.kg, w.change])), [
    ['2026-01-20', 81, 0], ['2026-01-02', 81, -1], ['2025-12-30', 82, -1], ['2025-12-10', 83, null],
  ]);
  assert.equal(new Date(months[0].data[0].at).getDate(), 20);
  assert.deepEqual(weighInsByMonth({}), []);
});

test('one odd weigh-in barely moves the pace', () => {
  const steady = june(1, Array.from({ length: 17 }, (_, i) => 82 - i / 14)); // half a kilo a week
  assert.equal(weightPlan(steady, 81, null, at(17)).perWeek, -0.5);
  const salty = { ...steady, '2026-06-17': steady['2026-06-17'] + 1.5 };
  const pace = weightPlan(salty, 81, null, at(17)).perWeek!;
  assert.ok(pace < -0.2 && pace > -0.5, String(pace));
});

test('a plateau needs two flat, well-measured weeks from someone losing weight', () => {
  const flat = june(4, [80.2, 79.8, 80.4, 79.9, 80.1, 80, 80.3, 80.1, 79.9, 80.2, 80, 80.3, 79.8, 80.1]);
  const cut = { losing: true, lowest: 60 };
  assert.ok(Math.abs(plateau(flat, at(17), cut)! - 80.06) < 0.01);
  assert.equal(plateau(flat, at(17), { losing: false, lowest: 60 }), null, 'not trying to lose');
  assert.equal(plateau(flat, at(17), { losing: true, lowest: 81 }), null, 'already at the bottom of the usual range');
  assert.equal(plateau(june(4, Array.from({ length: 14 }, (_, i) => 80 - i * 0.07)), at(17), cut), null, 'still losing half a kilo a week');
  assert.equal(plateau({ '2026-06-08': 80, '2026-06-16': 80 }, at(17), cut), null, 'too few weigh-ins');
  assert.equal(plateau(june(1, [80, 80, 80, 80, 80, 80, 80]), at(17), cut), null, 'nothing recent');
});

test('plateau advice asks for steps before less food', () => {
  assert.match(plateauAdvice([]), /2,000 more steps a day\. If/);
  assert.match(plateauAdvice([6000, 6400, 5900, 0]), /around 8,000/);
  assert.ok(plateauAdvice([]).indexOf('steps') < plateauAdvice([]).indexOf('150 kcal'));
});

test('a target decides who wants to lose weight, and the goal does without one', () => {
  assert.equal(wantsLess(80, null, 'Lose fat'), true);
  assert.equal(wantsLess(80, null, 'Build muscle'), false);
  assert.equal(wantsLess(80, { kg: 75, from: 82 }, 'Build muscle'), true);
  assert.equal(wantsLess(75, { kg: 75, from: 82 }, 'Lose fat'), false);
  assert.equal(wantsLess(70, { kg: 75, from: 68 }, 'Lose fat'), false);
});

test('highlights say only what the history supports', () => {
  assert.deepEqual(highlights([], at(17)), []);
  assert.match(highlights([session(at(10))], at(17))[0], /7 days since/);
  assert.match(highlights([session(at(16)), session(at(5), 200, 'quadriceps')], at(17)).join(), /hasn’t been trained for 12 days/);
  assert.ok(!highlights([session(at(16))], at(17)).join().includes('hasn’t'));
});

test('weight plan gives progress, pace and time left', () => {
  const weights = { '2026-06-03': 82, '2026-06-10': 81.5, '2026-06-17': 81 };
  const plan = weightPlan(weights, 81, { kg: 78, from: 82 }, at(17));
  assert.deepEqual(plan, { perWeek: -0.5, tooFast: false, left: 3, progress: 0.25, reached: false, weeks: 6 });
  assert.equal(weightPlan(weights, 78, { kg: 78, from: 82 }, at(17)).reached, true);
  assert.equal(weightPlan(weights, 83, { kg: 78, from: 82 }, at(17)).progress, 0);
  // Gaining on purpose works too, and moving the wrong way gives no finish date.
  const gain = weightPlan(weights, 81, { kg: 85, from: 80 }, at(17));
  assert.deepEqual([gain.progress, gain.weeks], [0.2, null]);
  assert.equal(weightPlan({ '2026-06-16': 82, '2026-06-17': 80 }, 80, null, at(17)).perWeek, null);
  assert.equal(weightPlan({ '2026-06-10': 82, '2026-06-17': 80 }, 80, null, at(17)).tooFast, true);
});
