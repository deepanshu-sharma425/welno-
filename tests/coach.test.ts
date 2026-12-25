/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { averageKg, freshest, heatFrames, hottest, nextDrop, previousOf, gymWeek, recovery, setsByMuscle, trainingGoals, volumeKg, type ExerciseLog, type Session } from '../src/lib/training.ts';
import { assess, predict } from '../src/ml/coach.ts';

const HOUR = 3_600_000;
const now = new Date(2026, 5, 15, 18).getTime();
const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

const bench = (sets: number, reps = 8, kg = 40): ExerciseLog => ({
  name: 'Bench', kind: 'reps', primary: ['chest'], secondary: ['triceps'],
  target: { sets: 5, reps: 8, kg: 40, seconds: 0 },
  sets: Array.from({ length: sets }, () => ({ parts: [{ reps, kg, seconds: 0 }] })),
});
const session = (over: Partial<Session> = {}): Session => ({
  id: 'a', planId: 'p', title: 'Push', category: 'Strength', plannedMinutes: 40, startedAt: now, seconds: 2400,
  effort: 8, kcal: 200, exercises: [bench(5)], ...over,
});

test('the phone gives the same scores as the trained Python model', () => {
  for (const { goal, x, score } of read('../ml/fixtures.json')) assert.ok(Math.abs(predict(goal, x) - score) < 0.002);
});

test('a complete, well-paced workout is good', () => {
  const r = assess(session(), []);
  assert.equal(r.verdict, 'Good');
  assert.ok(r.strengths.length > 0);
});

test('a mostly skipped workout needs work, and says to finish the sets', () => {
  const r = assess(session({ exercises: [bench(1)], effort: 3 }), []);
  assert.equal(r.verdict, 'Needs work');
  assert.match(r.improvements[0], /planned sets/);
});

test('ticking everything off in seconds is not a good workout', () => {
  const r = assess(session({ seconds: 10 }), []);
  assert.notEqual(r.verdict, 'Good');
  assert.match(r.improvements[0], /Slow down/);
});

test('a very poor workout still gets advice, and no praise for what went wrong', () => {
  const r = assess(session({ exercises: [bench(1, 2)], effort: 1, seconds: 60 }), []);
  assert.equal(r.verdict, 'Needs work');
  assert.ok(r.improvements.length > 0);
  assert.deepEqual(r.strengths.filter((t) => /reps were on target|enough sets|good length|effort level|completed/.test(t)), []);
});

test('training the same muscles a few hours later lowers the score and advises rest', () => {
  const before = session({ id: 'b', startedAt: now - 5 * HOUR });
  const r = assess(session(), [before]);
  assert.ok(r.score < assess(session(), []).score);
  assert.ok(r.improvements.some((t) => /recovered yet\. Give it about 48 hours/.test(t)));
});

test('a big jump in weight is flagged', () => {
  const before = session({ id: 'b', startedAt: now - 96 * HOUR });
  assert.ok(assess(session({ exercises: [bench(5, 8, 60)] }), [before]).improvements.some((t) => /big jump/.test(t)));
});

test('chest takes 48 hours after hard sets, and its fatigue falls steadily', () => {
  const at = (h: number) => recovery([session({ seconds: 0 })], now + h * HOUR).find((r) => r.muscle === 'chest');
  assert.equal(Math.round(at(0)!.hoursLeft), 48);
  assert.equal(Math.round(at(24)!.recovered * 100), 50);
  assert.equal(at(48), undefined);
});

test('lighter work recovers sooner', () => {
  const light = recovery([session({ seconds: 0, exercises: [bench(1)] })], now).find((r) => r.muscle === 'chest')!;
  assert.ok(light.hoursLeft < 24);
});

test('a walk or a stretch leaves the legs ready, a run needs about a day and sprints need more', () => {
  const after = (name: string, minutes: number, kind: ExerciseLog['kind'] = 'cardio') => {
    const e: ExerciseLog = { name, kind, primary: ['quadriceps'], secondary: ['calves'], target: { sets: 1, reps: 0, kg: 0, seconds: 600 }, sets: [{ parts: [{ reps: 0, kg: 0, seconds: minutes * 60 }] }] };
    const list = [session({ seconds: 0, exercises: [e] })];
    return { hours: recovery(list, now)[0]?.hoursLeft ?? 0, sets: setsByMuscle(list, 0, now + 1).quadriceps ?? 0, shown: heatFrames([e])[0].heat };
  };
  for (const minutes of [10, 30, 60]) assert.equal(after('Walking, Treadmill', minutes).hours, 0, `${minutes} minutes`);
  assert.deepEqual([after('Walking, Treadmill', 30).sets, after('Running, Outdoor', 30).sets], [0, 1]);
  assert.deepEqual([after('Hamstring Stretch', 5, 'stretch').hours, after('Hamstring Stretch', 5, 'stretch').sets], [0, 0]);
  const [ride, run, longRun, sprints] = [after('Bicycling, Stationary', 30), after('Running, Outdoor', 30), after('Running, Outdoor', 60), after('Sprints', 30)];
  assert.ok(run.hours > 18 && run.hours < 40, `${run.hours}`);
  assert.ok(ride.hours < run.hours && run.hours < longRun.hours && longRun.hours < 72 && sprints.hours > longRun.hours);
  // The body map still shows which muscles a walk used, only faintly.
  assert.deepEqual(hottest(after('Walking, Treadmill', 10).shown), ['Quads', 'Calves']);
  assert.ok(after('Walking, Treadmill', 10).shown.quadriceps! < 0.2);
});

test('advice about effort fits the kind of workout', () => {
  const walk: ExerciseLog = { name: 'Walking, Outdoor', kind: 'cardio', primary: ['quadriceps'], secondary: [], target: { sets: 1, reps: 0, kg: 0, seconds: 1800 }, sets: [{ parts: [{ reps: 0, kg: 0, seconds: 1800 }] }] };
  const about = (s: Partial<Session>) => assess(session(s), []).improvements.join(' ');
  const easyWalk = about({ category: 'Cardio', exercises: [walk], seconds: 1800, effort: 3 });
  assert.match(easyWalk, /talking takes some effort/);
  assert.doesNotMatch(easyWalk, /\breps?\b/);
  assert.match(about({ effort: 3 }), /last reps/);
});

test('drop sets lower the weight, add volume and add heat', () => {
  assert.deepEqual(nextDrop({ reps: 8, kg: 40, seconds: 0 }), { reps: 8, kg: 32.5, seconds: 0 });
  assert.equal(nextDrop({ reps: 8, kg: 2.5, seconds: 0 }).kg, 0);
  assert.equal(nextDrop({ reps: 10, kg: 0, seconds: 0 }).reps, 7);
  const plain = bench(1);
  const drop = { ...plain, sets: [{ parts: [...plain.sets[0].parts, { reps: 8, kg: 32.5, seconds: 0 }] }] };
  assert.equal(volumeKg([drop]), 580);
  assert.equal(averageKg([drop]), 36.25);
  assert.ok(heatFrames([drop])[0].heat.chest! > heatFrames([plain])[0].heat.chest!);
});

test('previous session is the latest earlier one of the same routine', () => {
  const s = [48, 96].map((h) => session({ id: String(h), startedAt: now - h * HOUR }));
  assert.equal(previousOf(session(), [...s, session({ id: 'x', planId: 'other', startedAt: now - HOUR })])?.id, '48');
});

test('suggests the plan with recovered muscles', () => {
  const tired = recovery([session()], now + HOUR);
  const r = freshest(['push', 'legs'], (p) => (p === 'push' ? ['chest'] : ['quadriceps']), tired);
  assert.deepEqual(r, { pick: 'legs', ready: true });
});

test('each goal judges the same lifting differently', () => {
  const lifts = (reps: number, kg: number, sets: number) => [{ ...bench(sets, reps, kg), target: { sets, reps, kg, seconds: 0 } }];
  const score = (goal: (typeof trainingGoals)[number], over: Partial<Session>) => assess(session({ goal, ...over }), []);
  const heavy = { exercises: lifts(4, 80, 6) };
  const pump = { exercises: lifts(11, 45, 14) };
  assert.ok(score('Get stronger', heavy).score > score('Build muscle', heavy).score + 5);
  assert.ok(score('Build muscle', pump).score > score('Get stronger', pump).score + 5);
  assert.ok(score('Get stronger', pump).improvements.some((t) => /3 to 6/.test(t)));
  assert.ok(score('Build muscle', heavy).improvements.some((t) => /more hard sets/.test(t)));
  const short = { ...pump, seconds: 900, plannedMinutes: 15 };
  assert.ok(score('Lose fat', short).improvements.some((t) => /30 minutes/.test(t)));
  for (const goal of trainingGoals) assert.equal(score(goal, goal === 'Get stronger' ? heavy : pump).verdict, 'Good', goal);
});

test('streak counts weeks that reach the chosen number of gym days', () => {
  const today = new Date(2026, 5, 17, 12); // a Wednesday
  const on = (...back: number[]) => back.map((d) => session({ startedAt: new Date(2026, 5, 17 - d, 9).getTime() }));
  const lastWeek = [3, 5, 7]; // Sunday, Friday, Wednesday
  const before = [10, 12];
  assert.deepEqual(gymWeek(on(0, 1), 3, today).days, [false, true, true, false, false, false, false]);
  assert.equal(gymWeek(on(0, ...lastWeek), 3, today).weeks, 1, 'an unfinished week keeps the streak');
  assert.equal(gymWeek(on(0, 1, 2, ...lastWeek), 3, today).weeks, 2);
  assert.equal(gymWeek(on(0, ...lastWeek, ...before), 3, today).weeks, 1, 'a short week ends it');
  assert.equal(gymWeek(on(0, ...lastWeek, ...before), 2, today).weeks, 2);
  assert.equal(gymWeek([...on(0), ...on(0)], 1, today).done, 1, 'two workouts in a day count once');
});

test('every built-in plan uses exercises that exist in the library', () => {
  const names = new Set(read('../src/data/exercises.json').map((r: string[]) => r[0]));
  const source = readFileSync(new URL('../src/data/routines.ts', import.meta.url), 'utf8');
  const used = [...source.matchAll(/(?:lift|timed)\((['"])(.+?)\1,/g)].map((m) => m[2]);
  assert.ok(used.length > 25);
  assert.deepEqual(used.filter((n) => !names.has(n)), []);
});
