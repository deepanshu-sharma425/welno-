/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { activeKcal, ageOf, bornFor, isMinor, metRange, plannedKcal, restingKcal, stepsInWorkout, type Person, walkingKcal, weightOn } from '../src/lib/calories.ts';
import { suggestFood } from '../src/lib/nutrition.ts';
import { restFor, type ExerciseLog, type Kind, type Muscle } from '../src/lib/training.ts';

type Row = [name: string, equipment: string, kind: Kind, primary: Muscle[], secondary: Muscle[]];
const rows = JSON.parse(readFileSync(new URL('../src/data/exercises.json', import.meta.url), 'utf8')) as Row[];
const exercise = (name: string) => {
  const row = rows.find((r) => r[0] === name);
  assert.ok(row, name);
  return { name, kind: row[2], primary: row[3], secondary: row[4] };
};
const did = (name: string, sets: number, part: Partial<{ reps: number; kg: number; seconds: number }>): ExerciseLog => {
  const full = { reps: 0, kg: 0, seconds: 0, ...part };
  return { ...exercise(name), target: { sets, ...full }, sets: Array.from({ length: sets }, () => ({ parts: [full] })) };
};
const man: Person = { kg: 80, cm: 180, born: 1996, sex: 'Male' };
const burn = (exercises: ExerciseLog[], minutes: number, effort = 6, person = man) =>
  activeKcal({ exercises, seconds: minutes * 60, effort, goal: 'Build muscle' }, person, 2026);

test('resting energy follows Mifflin-St Jeor', () => {
  assert.equal(restingKcal(man, 2026), 1780); // 800 + 1125 - 150 + 5
  assert.equal(restingKcal({ ...man, sex: 'Female' }, 2026), 1614);
  assert.equal(restingKcal({ ...man, sex: null }, 2026), 1697);
  assert.equal(restingKcal({ ...man, born: null }, 2026), 2016);
});

test('a steady run matches the usual estimate of about 1 kcal per kg per km', () => {
  // 30 minutes at a middling effort is close to 9.8 MET, or roughly 5 km for 80 kg.
  const kcal = burn([did('Running, Treadmill', 1, { seconds: 1800 })], 30);
  assert.ok(kcal > 330 && kcal < 420, String(kcal));
});

test('an hour of lifting lands in the range studies measure', () => {
  const day = [did('Barbell Bench Press - Medium Grip', 4, { reps: 8, kg: 60 }), did('Bent Over Barbell Row', 4, { reps: 10, kg: 50 }),
    did('Standing Military Press', 3, { reps: 10, kg: 30 }), did('Dumbbell Bicep Curl', 3, { reps: 12, kg: 10 })];
  const kcal = burn(day, 60);
  assert.ok(kcal > 130 && kcal < 280, String(kcal));
});

test('heavier people, harder efforts and bigger lifts burn more', () => {
  const squat = [did('Barbell Squat', 5, { reps: 8, kg: 80 })];
  const curl = [did('Dumbbell Bicep Curl', 5, { reps: 8, kg: 10 })];
  assert.ok(burn(squat, 15) > burn(curl, 15));
  assert.ok(burn(squat, 15, 10) > burn(squat, 15, 4));
  assert.ok(burn(squat, 15, 6, { ...man, kg: 100 }) > burn(squat, 15));
});

test('a timer left running adds nothing, and typing sets in afterwards still counts them', () => {
  const squat = [did('Barbell Squat', 5, { reps: 8, kg: 80 })];
  assert.equal(burn(squat, 45), burn(squat, 600));
  assert.ok(burn(squat, 0.2) > 0);
  assert.ok(burn(squat, 0.2) < burn(squat, 15));
  assert.equal(burn([{ ...squat[0], sets: [] }], 60), 0);
});

test('cardio counts the time that was logged, not the rest of the session', () => {
  const run = did('Running, Treadmill', 1, { seconds: 1200 });
  assert.equal(burn([run], 20), burn([run], 60));
  const both = burn([run, did('Barbell Squat', 3, { reps: 8, kg: 80 })], 35);
  assert.ok(both > burn([run], 20));
});

test('every exercise has believable effort values', () => {
  for (const [name, , kind, primary, secondary] of rows) {
    const [easy, hard] = metRange({ name, kind, primary, secondary });
    assert.ok(easy >= 2.3 && hard <= 14 && easy <= hard, name);
    // Cardio must match a rule of its own rather than the fallback.
    if (kind === 'cardio') assert.notDeepEqual([easy, hard], [4, 8], name);
  }
});

test('the planned estimate matches doing the plan', () => {
  const plan = [did('Barbell Squat', 4, { reps: 8, kg: 50 }), did('Bicycling, Stationary', 1, { seconds: 900 })];
  assert.equal(plannedKcal(plan, 'Build muscle', man), activeKcal({ exercises: plan, seconds: 1e9, effort: 7, goal: 'Build muscle' }, man));
});

test('walking uses height and weight, and never counts a logged run twice', () => {
  // 10,000 steps at 175 cm is about 7.2 km, or 254 kcal above resting for 70 kg.
  assert.equal(walkingKcal(10_000, { kg: 70, cm: 175 }), 254);
  assert.equal(walkingKcal(-500, { kg: 70, cm: 175 }), 0);
  assert.equal(stepsInWorkout({ exercises: [did('Running, Treadmill', 1, { seconds: 600 }), did('Barbell Squat', 3, { reps: 8 })] }), 1600);
});

test('old workouts use the weight from their own time', () => {
  const weights = { '2026-01-10': 90, '2026-03-10': 85 };
  assert.equal(weightOn(weights, '2026-02-01', 80), 90);
  assert.equal(weightOn(weights, '2026-03-10', 80), 85);
  assert.equal(weightOn(weights, '2025-12-01', 80), 90);
  assert.equal(weightOn({}, '2026-02-01', 80), 80);
});

test('rests are long for big lifts and short for forearms', () => {
  assert.equal(restFor(exercise('Barbell Bench Press - Medium Grip'), 'Build muscle'), 120);
  assert.equal(restFor(exercise('Barbell Squat'), 'Get stronger'), 120);
  assert.equal(restFor(exercise('Barbell Squat'), 'Lose fat'), 90);
  assert.equal(restFor(exercise('Palms-Up Barbell Wrist Curl Over A Bench'), 'Build muscle'), 45);
  assert.equal(restFor(exercise('Standing Calf Raises'), 'Build muscle'), 45);
  assert.equal(restFor(exercise('Dumbbell Bicep Curl'), 'Build muscle'), 60);
  for (const [name, , kind, primary, secondary] of rows) {
    const rest = restFor({ name, kind, primary, secondary }, 'Build muscle');
    assert.ok(rest >= 15 && rest <= 120, name);
  }
});

test('food goals use age and gym days, and never cut for someone still growing', () => {
  const at = (born: number | null, over = {}) => suggestFood({ kg: 80, cm: 180, sex: 'Male', born, goal: 'Lose fat', gymDays: 4, ...over });
  const year = new Date().getFullYear();
  const [young, older] = [at(year - 25), at(year - 60)];
  assert.ok(young.kcal > older.kcal);
  assert.ok(at(year - 25, { gymDays: 6 }).kcal > young.kcal);
  assert.ok(young.kcal >= restingKcal({ kg: 80, cm: 180, sex: 'Male', born: year - 25 }));
  assert.ok(at(year - 16).kcal > at(year - 19).kcal + 300);
  // The macros add up to the calories.
  for (const g of [young, older]) assert.ok(Math.abs(g.protein * 4 + g.carbs * 4 + g.fat * 9 - g.kcal) < 40);
});

test('an age is kept as a birth year, so it grows with the calendar', () => {
  assert.equal(ageOf(bornFor(27, 2026), 2026), 27);
  assert.equal(ageOf(bornFor(27, 2026), 2028), 29);
  assert.deepEqual([12, 13, 99, 100, 0, NaN, 20.5].map((age) => bornFor(age, 2026) !== null), [false, true, true, false, false, false, false]);
  assert.deepEqual([isMinor(bornFor(17, 2026), 2026), isMinor(bornFor(18, 2026), 2026)], [true, false]);
});
