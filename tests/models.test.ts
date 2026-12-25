/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { liftedEver, topSets, weeksOfSets } from '../src/lib/progress.ts';
import { bestsIn, bestsOf, lastTime, timesDone } from '../src/lib/records.ts';
import { muscleNames, type Muscle, type Session } from '../src/lib/training.ts';
import { barbell, loadBar, racks } from '../src/models/barbell.ts';
import { behind, body, bodyParts } from '../src/models/body.ts';
import { COUNT, STRIDE, type Model } from '../src/models/cloud.ts';
import { dumbbell } from '../src/models/dumbbell.ts';
import { PARTS } from '../src/models/shader.ts';
import { LEVELS, nextTrophy, trophy } from '../src/models/trophy.ts';

const LB = 2.20462;
const pointsOf = ({ points }: Model) => Array.from({ length: COUNT }, (_, i) => points.subarray(i * STRIDE, (i + 1) * STRIDE));

test('every model is full, in view and has parts the shader can colour', () => {
  const all = [dumbbell(), body(), trophy(), ...[0, 20, 22.5, 60, 142.5, 300, 500].map((kg) => barbell(loadBar(kg, 'kg'), 'kg')), barbell(loadBar(140, 'lb'), 'lb')];
  for (const model of all) {
    assert.equal(model.points.length, COUNT * STRIDE, model.key);
    for (const [x, y, z, bright, nx, ny, nz, part] of pointsOf(model)) {
      assert.ok(Math.hypot(x, y, z) < 1.7, `${model.key}: ${[x, y, z]}`);
      assert.ok(bright > 0 && bright <= 1.01, `${model.key}: brightness ${bright}`);
      assert.ok(Number.isInteger(part) && part >= 0 && part < PARTS, `${model.key}: part ${part}`);
      // Solid models need every point to say which way it faces.
      if (model.solid) assert.ok(Math.hypot(nx, ny, nz) > 0.5, `${model.key}: no direction`);
    }
  }
});

test('the body has every muscle, the same on both sides, and faces the right way', () => {
  const points = pointsOf(body());
  assert.equal(bodyParts.length, Object.keys(muscleNames).length);
  for (const [i, m] of bodyParts.entries()) {
    const own = points.filter((p) => p[7] === i + 1);
    assert.ok(own.length > 60, `${m}: ${own.length} points`);
    assert.ok(Math.abs(own.reduce((n, p) => n + p[0], 0)) < 1e-3, `${m} is lopsided`);
    // From behind, muscles that are said to be on the back must show more of themselves than from the front.
    const [front, back] = [own.filter((p) => p[6] > 0.2).length, own.filter((p) => p[6] < -0.2).length];
    if (['chest', 'abs', 'biceps', 'quadriceps', 'upper-back', 'lower-back', 'gluteal', 'hamstring', 'calves', 'triceps'].includes(m)) {
      assert.equal(back > front, behind.has(m), `${m}: ${front} points in front, ${back} behind`);
    }
  }
  const height = (m: Muscle) => {
    const own = points.filter((p) => p[7] === bodyParts.indexOf(m) + 1);
    return own.reduce((n, p) => n + p[1], 0) / own.length;
  };
  const topDown: Muscle[] = ['neck', 'chest', 'abs', 'quadriceps', 'calves'];
  topDown.forEach((m, i) => i && assert.ok(height(m) < height(topDown[i - 1]), m));
});

test('plates add up to the weight lifted', () => {
  assert.deepEqual(loadBar(60, 'kg'), { side: [20], total: 60 });
  assert.deepEqual(loadBar(142.5, 'kg'), { side: [25, 25, 10, 1.25], total: 142.5 });
  assert.deepEqual(loadBar(20, 'kg'), { side: [], total: 20 });
  assert.deepEqual(loadBar(12, 'kg'), { side: [], total: 20 });
  assert.deepEqual(loadBar(135 / LB, 'lb'), { side: [45], total: 135 });
  assert.deepEqual(loadBar(225 / LB, 'lb'), { side: [45, 45], total: 225 });
  // Every weight the app's own steppers can reach is loaded exactly, heaviest plate first.
  for (let kg = 20; kg <= 300; kg += 2.5) {
    const { side, total } = loadBar(kg, 'kg');
    assert.equal(total, kg);
    assert.deepEqual(side, [...side].sort((a, b) => b - a));
  }
  for (let lb = 45; lb <= 600; lb += 5) assert.equal(loadBar(lb / LB, 'lb').total, lb);
});

test('a heavier bar shows more plates', () => {
  const parts = (kg: number) => new Set(pointsOf(barbell(loadBar(kg, 'kg'), 'kg')).map((p) => p[7]));
  assert.deepEqual([...parts(20)], [0]);
  assert.deepEqual([...parts(142.5)].sort(), [0, 1, 4, 7]); // The bar, 25s, a 10 and a 1.25.
  assert.equal(racks.kg.plates[3].weight, 10);
});

test('the trophy fills from the foot up and starts again after each win', () => {
  const points = pointsOf(trophy());
  for (let level = 0; level < LEVELS; level++) assert.ok(points.some((p) => p[7] === level), `level ${level} is empty`);
  assert.ok(points.every((p, i) => !i || p[7] === points[i - 1][7] || (p[7] > points[i - 1][7]) === (p[1] > points[i - 1][1])));
  assert.deepEqual(nextTrophy(0), { won: 0, from: 0, to: 1000, progress: 0 });
  assert.deepEqual(nextTrophy(1000), { won: 1, from: 1000, to: 2500, progress: 0 });
  assert.equal(nextTrophy(1750).progress, 0.5);
  assert.deepEqual([nextTrophy(9e9).to, nextTrophy(9e9).progress], [null, 1]);
});

const at = (day: number) => new Date(2026, 5, day, 12).getTime(); // 1 June 2026 is a Monday.
const session = (day: number, name: string, muscle: Muscle, sets: [reps: number, kg: number][]): Session => ({
  id: `${name}${day}`, planId: null, title: 'x', category: 'Strength', plannedMinutes: null, startedAt: at(day), seconds: 1800, effort: 7, kcal: 200,
  exercises: [{ name, kind: 'reps', primary: [muscle], secondary: ['triceps'], target: { sets: 1, reps: 8, kg: 0, seconds: 0 }, sets: sets.map(([reps, kg]) => ({ parts: [{ reps, kg, seconds: 0 }] })) }],
});
const list = [session(17, 'Bench', 'chest', [[5, 80], [8, 80]]), session(9, 'Bench', 'chest', [[8, 70]]), session(7, 'Dips', 'chest', [[12, 0]]), session(2, 'Bench', 'chest', [[8, 60], [3, 65]])];

test('weeks run Monday to Sunday, from the first workout to now', () => {
  const weeks = weeksOfSets(list, at(18));
  assert.deepEqual(weeks.map((w) => w.sets.chest), [3, 1, 2]); // Sunday the 7th belongs to the first week.
  assert.deepEqual(weeks.map((w) => w.sets.triceps), [1.5, 0.5, 1]);
  assert.deepEqual(weeks.map((w) => w.total), [3, 1, 2]);
  assert.equal(new Date(weeks[0].from).getDate(), 1);
  assert.equal(weeksOfSets([], at(18)).length, 1);
  assert.equal(weeksOfSets([session(-900, 'Bench', 'chest', [[5, 50]])], at(18)).length, 52);
});

test('the bar shows the heaviest set of each workout, oldest first', () => {
  assert.deepEqual(topSets('Bench', list).map((t) => [t.kg, t.reps]), [[65, 3], [70, 8], [80, 8]]);
  assert.deepEqual(topSets('Dips', list), []);
  assert.equal(liftedEver(list), 80 * 13 + 70 * 8 + 60 * 8 + 65 * 3);
});

test('the exercise index gives the same answers as reading every workout', () => {
  assert.equal(lastTime('Bench', list)?.at, at(17));
  assert.equal(lastTime('Squat', list), null);
  assert.deepEqual(bestsIn('Bench', list), bestsOf('Bench', list.flatMap((s) => s.exercises)));
  assert.equal(bestsIn('Squat', list), null);
  assert.equal(timesDone('Bench', list).length, 3);
  // A new list, as after finishing a workout, is read afresh.
  assert.equal(lastTime('Bench', [session(18, 'Bench', 'chest', [[5, 90]]), ...list])?.at, at(18));
});
