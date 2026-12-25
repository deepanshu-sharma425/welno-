/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adapt, latestChange, recentlyTrained, setChange, toRate, trained } from '../src/lib/adapt.ts';
import { muscleStatus, pumps, setsByMuscle, soreness, workloads, type ExerciseLog, type Feedback, type Muscle, type Rating, type Session } from '../src/lib/training.ts';

const DAY = 86_400_000;
const now = new Date(2026, 5, 29, 18).getTime();
const log = (name: string, muscle: Muscle, planned: number, done = planned, over: Partial<ExerciseLog> = {}): ExerciseLog => ({
  name, kind: 'reps', primary: [muscle], secondary: [], target: { sets: planned, reps: 10, kg: 40, seconds: 0 },
  sets: Array.from({ length: done }, () => ({ parts: [{ reps: 10, kg: 40, seconds: 0 }] })), ...over,
});
const session = (ago: number, exercises: ExerciseLog[], feedback?: Feedback, planId: string | null = 'push'): Session => ({
  id: String(ago), planId, title: 'Push', category: 'Strength', plannedMinutes: null, startedAt: now - ago * DAY, seconds: 3600, effort: 7, kcal: 200, exercises, feedback,
});
const items = (...sets: number[]) => sets.map((n, i) => ({ name: ['Bench', 'Flyes', 'Dips'][i], sets: n }));
const setsOf = (r: { items: { sets: number }[] }) => r.items.map((i) => i.sets);
const more: Rating = { pump: 'Low', work: 'Too little' };
const less: Rating = { pump: 'Great', work: 'Too much' };

test('every combination of ratings gives a sensible change', () => {
  const table = (sore?: Rating['sore']) => workloads.map((work) => pumps.map((pump) => setChange({ pump, work, sore })));
  assert.deepEqual(table(), [[1, 1, 1], [1, 0, 0], [-1, -1, -1]]);
  assert.deepEqual(table('Not sore'), table());
  assert.deepEqual(table('Just healed'), [[0, 0, 0], [0, 0, 0], [-1, -1, -1]]);
  assert.deepEqual(table('Still sore'), [[0, 0, 0], [-1, -1, -1], [-1, -1, -1]]);
  assert.equal(setChange({}), 0);
  assert.equal(setChange(undefined), 0);
});

test('more soreness, more pump or more work never adds sets', () => {
  const never = (list: Rating[]) => list.forEach((r, i) => i && assert.ok(setChange(r) <= setChange(list[i - 1]), JSON.stringify(r)));
  for (const pump of pumps) for (const work of workloads) never(soreness.map((sore) => ({ pump, work, sore })));
  for (const pump of pumps) for (const sore of soreness) never(workloads.map((work) => ({ pump, work, sore })));
  for (const work of workloads) for (const sore of soreness) never(pumps.map((pump) => ({ pump, work, sore })));
});

test('a set goes to the exercise with the fewest, and comes off the one with the most', () => {
  const did = [log('Bench', 'chest', 4), log('Flyes', 'chest', 3)];
  const up = adapt(items(4, 3), 'push', [session(7, did, { chest: more })], now);
  assert.deepEqual(setsOf(up), [4, 4]);
  assert.deepEqual(up.changes, [{ muscle: 'chest', by: 1, exercise: 'Flyes' }]);
  assert.deepEqual(setsOf(adapt(items(4, 3), 'push', [session(7, did, { chest: less })], now)), [3, 3]);
  // Each muscle is judged on its own.
  const both = adapt(items(3, 3, 3), 'push', [session(7, [log('Bench', 'chest', 3), log('Flyes', 'chest', 3), log('Dips', 'triceps', 3)], { chest: more, triceps: less })], now);
  assert.deepEqual(setsOf(both), [4, 3, 2]);
});

test('changes build up week after week and stop at the limits', () => {
  const history: Session[] = [];
  const seen: number[] = [];
  for (let week = 8; week >= 1; week--) {
    const { items: plan } = adapt(items(3), 'push', history, now - week * 7 * DAY);
    seen.push(plan[0].sets);
    history.unshift(session(week * 7, [log('Bench', 'chest', plan[0].sets, plan[0].sets, { target: { reps: 10, kg: 40, seconds: 0, ...plan[0] } })], { chest: more }));
  }
  assert.deepEqual(seen, [3, 4, 5, 6, 6, 6, 6, 6]);
  assert.deepEqual(setsOf(adapt(items(1), 'push', [session(7, [log('Bench', 'chest', 1)], { chest: less })], now)), [1]);
  // Ten sets for a muscle is the ceiling, however many exercises share them.
  assert.deepEqual(setsOf(adapt(items(5, 5), 'push', [session(7, [log('Bench', 'chest', 5), log('Flyes', 'chest', 5)], { chest: more })], now)), [5, 5]);
});

test('unfinished sets never earn more, but can still be cut', () => {
  assert.deepEqual(setsOf(adapt(items(4), 'push', [session(7, [log('Bench', 'chest', 4, 2)], { chest: more })], now)), [4]);
  assert.deepEqual(setsOf(adapt(items(4), 'push', [session(7, [log('Bench', 'chest', 4, 2)], { chest: less })], now)), [3]);
});

test('editing the routine, a long break or no ratings go back to what it says', () => {
  const grown = log('Bench', 'chest', 5, 5, { target: { sets: 5, planned: 3, reps: 10, kg: 40, seconds: 0 } });
  assert.deepEqual(setsOf(adapt(items(3), 'push', [session(7, [grown])], now)), [5], 'keeps what was earned');
  assert.deepEqual(setsOf(adapt(items(2), 'push', [session(7, [grown])], now)), [2], 'edited since');
  assert.deepEqual(setsOf(adapt(items(3), 'push', [session(30, [grown], { chest: more })], now)), [3], 'after a break');
  assert.deepEqual(adapt(items(3), 'other', [session(7, [grown], { chest: more })], now), { items: items(3), changes: [] });
  assert.deepEqual(adapt(items(3), 'push', [], now), { items: items(3), changes: [] });
});

test('the routine itself is never changed', () => {
  const plan = items(3);
  adapt(plan, 'push', [session(7, [log('Bench', 'chest', 3)], { chest: more })], now);
  assert.deepEqual(plan, items(3));
});

test('a muscle is asked about once all its exercises are done', () => {
  const first = [log('Bench', 'chest', 3), log('Flyes', 'chest', 3, 1), log('Dips', 'triceps', 3, 0)];
  assert.equal(toRate(first), null);
  const second = [first[0], log('Flyes', 'chest', 3), first[2]];
  assert.equal(toRate(second), 'chest');
  assert.equal(toRate(second, { chest: { pump: 'Good' } }), 'chest', 'half answered');
  assert.equal(toRate(second, { chest: { pump: 'Good', work: 'Just right' } }), null);
  assert.deepEqual(trained(second), ['chest']);
  assert.equal(toRate([log('Run', 'quadriceps', 1, 1, { kind: 'cardio' })]), null);
});

test('soreness is only asked about when there is something to remember', () => {
  const past = (ago: number) => [session(ago, [log('Bench', 'chest', 3)])];
  assert.equal(recentlyTrained('chest', past(3), now), true);
  assert.equal(recentlyTrained('chest', past(0.1), now), false);
  assert.equal(recentlyTrained('chest', past(12), now), false);
  assert.equal(recentlyTrained('biceps', past(3), now), false);
});

test('the latest rating counts, wherever it came from', () => {
  const list = [session(2, [log('Bench', 'chest', 3)], { chest: less }, null), session(5, [log('Bench', 'chest', 3)], { chest: more })];
  assert.equal(latestChange('chest', list, now), -1);
  assert.equal(latestChange('chest', list.slice(1), now), 1);
  assert.equal(latestChange('biceps', list, now), 0);
  assert.equal(latestChange('chest', [session(40, [], { chest: more })], now), 0);
});

test('muscle status counts sets, hours and recovery for every muscle', () => {
  const list = [session(1, [log('Bench', 'chest', 4, 4, { secondary: ['triceps'] })]), session(9, [log('Curl', 'biceps', 3)])];
  const status = muscleStatus(list, now);
  assert.equal(status.length, 15);
  const of = (m: Muscle) => status.find((s) => s.muscle === m)!;
  assert.equal(of('chest').sets, 4);
  assert.equal(of('triceps').sets, 2);
  assert.equal(of('chest').since, 23); // It ended an hour after it started.
  assert.ok(of('chest').recovered < 1 && of('chest').hoursLeft > 0);
  assert.deepEqual([of('biceps').sets, of('biceps').recovered], [0, 1]);
  assert.deepEqual([of('calves').since, of('calves').recovered], [null, 1]);
  assert.equal(status[0].muscle, 'chest');
  assert.deepEqual(setsByMuscle(list, now - 10 * DAY, now - 8 * DAY), { biceps: 3 });
});
