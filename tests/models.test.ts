/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { liftedEver, topSets, weeksOfSets } from '../src/lib/progress.ts';
import { bestsIn, bestsOf, lastTime, timesDone } from '../src/lib/records.ts';
import { muscleNames, type Muscle, type Session } from '../src/lib/training.ts';
import { barbell, barbellPaint, loadBar, racks } from '../src/models/barbell.ts';
import { assemble, behind, bodyParts, closeUp, OTHER, type HalfBody } from '../src/models/body.ts';
import { dumbbell, dumbbellPaint } from '../src/models/dumbbell.ts';
import { HALF, lettering } from '../src/models/letters.ts';
import { finishes, logo, SPECK, SPECKS, specks, STRIDE, type Model } from '../src/models/mesh.ts';
import { PARTS } from '../src/models/shader.ts';
import { LEVELS, nextTrophy, trophy, trophyPaint } from '../src/models/trophy.ts';

const LB = 2.20462;
const body = assemble(JSON.parse(readFileSync(new URL('../src/data/body.json', import.meta.url), 'utf8')) as HalfBody);
const cornersOf = ({ corners }: Model) => Array.from({ length: corners.length / STRIDE }, (_, i) => corners.subarray(i * STRIDE, (i + 1) * STRIDE));
const partsOf = (model: Model) => new Set(cornersOf(model).map((c) => c[3]));
/** How far towards the edge of its picture, at 1, a model gets in a whole turn. The same sums as in the shader. */
const reach = ({ corners, lean }: Model, tilt: number) => {
  let most = 0;
  for (let i = 0; i < corners.length; i += STRIDE) {
    for (let k = 0; k < 24; k++) {
      const turn = (k / 24) * Math.PI * 2;
      const x = corners[i] * Math.cos(turn) + corners[i + 2] * Math.sin(turn);
      const away = corners[i + 2] * Math.cos(turn) - corners[i] * Math.sin(turn);
      const y = corners[i + 1] * Math.cos(tilt) - away * Math.sin(tilt);
      const size = 2.4 / (3.6 - corners[i + 1] * Math.sin(tilt) - away * Math.cos(tilt));
      most = Math.max(most, Math.abs(lean ? x * 0.88 - y * 0.47 : x) * size, Math.abs(lean ? x * 0.47 + y * 0.88 : y) * size);
    }
  }
  return most;
};

test('every model is in view, lit the right way and has parts the shader can colour', () => {
  const all = [dumbbell(), body, trophy(), ...[0, 20, 22.5, 60, 142.5, 300, 500].map((kg) => barbell(loadBar(kg, 'kg'), 'kg')), barbell(loadBar(140, 'lb'), 'lb'), barbell(loadBar(500, 'lb'), 'lb')];
  for (const model of all) {
    const corners = cornersOf(model);
    // Faces point at corners with 16 bits, which every phone can draw.
    assert.ok(corners.length > 1000 && corners.length < 65536, `${model.key}: ${corners.length} corners`);
    assert.equal(model.faces.length % 3, 0);
    const edge = reach(model, model.lean ? 0.32 : 0.09);
    assert.ok(edge > 0.7 && edge < 0.99, `${model.key}: reaches ${edge}`);
    for (const [x, y, z, part, nx, ny, nz, open, edge, , finish] of corners) {
      assert.ok(Math.hypot(x, y, z) < 1.7, `${model.key}: ${[x, y, z]}`);
      assert.ok(Number.isInteger(part) && part >= 0 && part < PARTS, `${model.key}: part ${part}`);
      assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 0.02, `${model.key}: faces ${[nx, ny, nz]}`);
      assert.ok(open >= 0 && open <= 1 && edge >= 0, `${model.key}: light ${open}, edge ${edge}`);
      assert.ok(Object.values(finishes).includes(finish as 0), `${model.key}: finish ${finish}`);
    }
    // The way a triangle is lit has to match the way it really lies.
    let odd = 0;
    for (let i = 0; i < model.faces.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => corners[model.faces[i + k]]);
      const [u, v] = [[0, 1, 2].map((k) => b[k] - a[k]), [0, 1, 2].map((k) => c[k] - a[k])];
      const flat = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const size = Math.hypot(...flat);
      const lit = [4, 5, 6].map((k) => a[k] + b[k] + c[k]);
      if (size > 1e-6 && Math.abs(flat[0] * lit[0] + flat[1] * lit[1] + flat[2] * lit[2]) < 0.4 * size * Math.hypot(...lit)) odd++;
    }
    assert.ok(odd < model.faces.length / 3 / 100, `${model.key}: ${odd} triangles lit from the wrong side`);
  }
  for (const paint of [dumbbellPaint('#F0322B'), barbellPaint('kg'), barbellPaint('lb'), trophyPaint(0.4, '#F0322B')]) assert.ok(paint.length <= PARTS);
});

test('a model breaks up into specks spread over its surface', () => {
  for (const model of [dumbbell(), body]) {
    const points = specks(model);
    assert.equal(points.length, SPECKS * SPECK);
    const seen = new Set<number>();
    for (let i = 0; i < points.length; i += SPECK) {
      assert.ok(Math.hypot(points[i], points[i + 1], points[i + 2]) < 1.7);
      seen.add(points[i + 3]);
    }
    for (const part of partsOf(model)) assert.ok(seen.has(part), `${model.key}: no specks on part ${part}`);
  }
});

test('the body has every muscle, the same on both sides, and faces the right way', () => {
  const corners = cornersOf(body);
  assert.equal(bodyParts.length, Object.keys(muscleNames).length);
  assert.deepEqual([...partsOf(body)].sort((a, b) => a - b), Array.from({ length: OTHER + 1 }, (_, i) => i));
  for (const [i, m] of bodyParts.entries()) {
    const own = corners.filter((c) => c[3] === i + 1);
    assert.ok(own.length > 100, `${m}: ${own.length} corners`);
    assert.ok(Math.abs(own.reduce((n, c) => n + c[0], 0)) < 1e-3, `${m} is lopsided`);
    // From behind, muscles that are said to be on the back must show more of themselves than from the front.
    const [front, back] = [own.filter((c) => c[6] > 0.2).length, own.filter((c) => c[6] < -0.2).length];
    if (['chest', 'abs', 'biceps', 'quadriceps', 'upper-back', 'lower-back', 'gluteal', 'hamstring', 'calves', 'triceps'].includes(m)) {
      assert.equal(back > front, behind.has(m), `${m}: ${front} corners in front, ${back} behind`);
    }
    // Up close, all of it is still in the picture, which is 3 high and wide from afar.
    const { y, zoom } = closeUp(body, m);
    assert.ok(zoom > 1.2 && zoom <= 1.8, `${m}: zoom ${zoom}`);
    for (const c of own) assert.ok(Math.max(Math.abs(c[0]), Math.abs(c[1] - y)) * zoom < 1.2, `${m} is cut off`);
  }
  const height = (m: Muscle) => {
    const own = corners.filter((c) => c[3] === bodyParts.indexOf(m) + 1);
    return own.reduce((n, c) => n + c[1], 0) / own.length;
  };
  const topDown: Muscle[] = ['neck', 'chest', 'abs', 'quadriceps', 'calves'];
  topDown.forEach((m, i) => i && assert.ok(height(m) < height(topDown[i - 1]), m));
});

test('the dumbbell carries the same dots as the icon', () => {
  assert.equal(logo.length, 12);
  assert.ok(logo.every(([x, y]) => logo.some(([a, b]) => a === -x && b === y)), 'lopsided');
  assert.deepEqual(logo.filter(([, y]) => y === -2).map(([x]) => x), [-1, 1]);
});

test('lettering is one capital high and fits its width and its plate', () => {
  for (const text of ['0', '1', '2', '3', '4', '5', '25', '45', 'WELNO']) {
    const { width, strokes } = lettering(text);
    const [xs, ys] = [0, 1].map((k) => strokes.flat().map((p) => p[k]));
    assert.ok(Math.max(...xs.map(Math.abs)) <= width / 2 + 0.01, `${text} is wider than ${width}`);
    assert.ok(Math.max(...ys) >= 0.5 - HALF - 0.001 && Math.max(...ys) <= 0.5 && Math.min(...ys) <= -0.5 + HALF + 0.001, `${text}: ${Math.max(...ys)}`);
  }
  // The print stays between the raised hub and the raised rim, on every plate big enough to have some.
  for (const unit of ['kg', 'lb'] as const) {
    for (const { weight, radius } of racks[unit].plates.filter((p) => p.radius >= 0.3)) {
      const print = cornersOf(barbell({ side: [weight], total: 0 }, unit)).filter((c) => c[3] >= 8);
      assert.ok(print.length > 100, `${weight} ${unit} has no print`);
      for (const [, y, z] of print) assert.ok(Math.hypot(y, z) > radius * 0.38 && Math.hypot(y, z) < radius * 0.77, `${weight} ${unit}: ${Math.hypot(y, z) / radius}`);
    }
  }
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
  // Parts 1 to 7 are plates. What comes after is the print on them.
  const plates = (kg: number) => [...partsOf(barbell(loadBar(kg, 'kg'), 'kg'))].filter((p) => p > 0 && p < 8).sort();
  assert.deepEqual(plates(20), []);
  assert.deepEqual(plates(142.5), [1, 4, 7]); // 25s, a 10 and a 1.25.
  assert.equal(racks.kg.plates[3].weight, 10);
  assert.equal(barbellPaint('kg')[4].color, racks.kg.plates[3].color);
});

test('the trophy fills from the foot up and starts again after each win', () => {
  const corners = cornersOf(trophy());
  const middles = Array.from({ length: LEVELS }, (_, level) => {
    const own = corners.filter((c) => c[3] === level);
    assert.ok(own.length > 30, `level ${level} is empty`);
    return own.reduce((n, c) => n + c[1], 0) / own.length;
  });
  middles.forEach((y, i) => i && assert.ok(y > middles[i - 1], `level ${i} is below the one before`));
  const lit = (progress: number) => trophyPaint(progress, '#F0322B').slice(0, LEVELS).filter((p) => p.color === '#F0322B').length;
  assert.deepEqual([0, 0.01, 0.5, 1].map(lit), [0, 1, 8, LEVELS]);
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
