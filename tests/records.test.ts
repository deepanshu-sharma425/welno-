/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exerciseRecords, longestStreak, sessionRecords, workoutRecords } from '../src/lib/records.ts';
import { gymWeek, oneRepMax, type Part, type Session } from '../src/lib/training.ts';

const at = (day: number) => new Date(2026, 5, day, 12).getTime(); // 1 June 2026 is a Monday.
const part = (p: Partial<Part>): Part => ({ reps: 0, kg: 0, seconds: 0, ...p });
const session = (day: number, name: string, parts: Part[], over: Partial<Session> = {}): Session => ({
  id: `${name}${day}`, planId: null, title: 'x', category: 'Strength', plannedMinutes: null, startedAt: at(day), seconds: 1800, effort: 7, kcal: 200,
  exercises: [{ name, kind: 'reps', primary: ['chest'], secondary: [], target: { sets: 1, reps: 8, kg: 0, seconds: 0 }, sets: parts.map((p) => ({ parts: [p] })) }], ...over,
});

test('each exercise keeps its best set by the right measure', () => {
  const list = exerciseRecords([
    session(10, 'Bench', [part({ kg: 60, reps: 3 }), part({ kg: 60, reps: 5 })]), session(3, 'Bench', [part({ kg: 55, reps: 12 })]),
    session(4, 'Pullups', [part({ reps: 9 })]), session(5, 'Plank', [part({ seconds: 60 })]), session(6, 'Plank', [part({ seconds: 45 })]),
  ]);
  assert.deepEqual(list.map((r) => [r.name, r.type, r.kg, r.reps, r.seconds, r.improved]), [
    ['Bench', 'weight', 60, 5, 0, true], ['Plank', 'time', 0, 0, 60, false], ['Pullups', 'reps', 0, 9, 0, false],
  ]);
  const weighted = exerciseRecords([session(4, 'Pullups', [part({ reps: 12 })]), session(5, 'Pullups', [part({ kg: 5, reps: 3 })])]);
  assert.equal(weighted[0].kg, 5);
  assert.deepEqual(exerciseRecords([]), []);
});

test('two better sets in a first workout are still a first try', () => {
  assert.equal(exerciseRecords([session(4, 'Bench', [part({ kg: 40, reps: 5 }), part({ kg: 50, reps: 5 })])])[0].improved, false);
});

test('workout records point at the workout that set them', () => {
  const r = workoutRecords([session(1, 'A', [part({ kg: 10, reps: 10 })], { kcal: 300 }), session(2, 'B', [part({ kg: 20, reps: 10 })], { seconds: 3000 })]);
  assert.deepEqual([r.volume?.value, r.volume?.sessionId, r.kcal?.sessionId, r.seconds?.value], [200, 'B2', 'A1', 3000]);
  assert.equal(workoutRecords([]).kcal, null);
});

test('longest streak counts Monday weeks in a row', () => {
  const on = (...days: number[]) => days.map((d) => session(d, 'x', [part({ reps: 1 })]));
  // Sunday the 7th and Monday the 8th fall in different weeks.
  assert.equal(longestStreak(on(7, 8), 1), 2);
  assert.equal(longestStreak(on(1, 2, 8, 9, 22, 23), 2), 2);
  assert.equal(longestStreak(on(1, 8), 2), 0);
  assert.equal(longestStreak(on(1, 8, 15), 1), gymWeek(on(1, 8, 15), 1, new Date(2026, 5, 15)).weeks);
});

test('one rep is its own one-rep max, and more reps mean more', () => {
  assert.equal(oneRepMax(part({ kg: 100, reps: 1 })), 100);
  assert.equal(Math.round(oneRepMax(part({ kg: 100, reps: 3 }))), 110);
  assert.equal(oneRepMax(part({ kg: 100, reps: 13 })), 0);
});

test('a finished workout is only held against the ones before it', () => {
  const history = [session(12, 'Bench', [part({ kg: 80, reps: 5 })]), session(10, 'Bench', [part({ kg: 65, reps: 5 })]), session(3, 'Bench', [part({ kg: 60, reps: 5 })])];
  assert.deepEqual(sessionRecords(history[1], history).map((r) => [r.name, r.kind, r.part.kg]), [['Bench', 'Heaviest set', 65]]);
  assert.deepEqual(sessionRecords(history[2], history), [], 'a first try is no record');
});
