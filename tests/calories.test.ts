/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { activeKcal, ageOf, bornFor, hasPace, isMinor, metRange, paceMet, plannedKcal, restingKcal, speedOf, stepsInWorkout, type Person, walkingByDay, walkingKcal, weightOn } from '../src/lib/calories.ts';
import { isPair, moveOf } from '../src/lib/moves.ts';
import { suggestFood } from '../src/lib/nutrition.ts';
import { restFor, type ExerciseLog, type Kind, type Muscle, type Part, type Session } from '../src/lib/training.ts';

type Row = [name: string, equipment: string, kind: Kind, primary: Muscle[], secondary: Muscle[]];
const rows = JSON.parse(readFileSync(new URL('../src/data/exercises.json', import.meta.url), 'utf8')) as Row[];
const exercise = (name: string) => {
  const row = rows.find((r) => r[0] === name);
  assert.ok(row, name);
  return { name, kind: row[2], primary: row[3], secondary: row[4] };
};
const did = (name: string, sets: number, part: Partial<Part>): ExerciseLog => {
  const full = { reps: 0, kg: 0, seconds: 0, ...part };
  return { ...exercise(name), target: { sets, ...full }, sets: Array.from({ length: sets }, () => ({ parts: [full] })) };
};
const man: Person = { kg: 80, cm: 180, born: 1996, sex: 'Male' };
const burn = (exercises: ExerciseLog[], minutes: number, effort = 6, person = man) =>
  activeKcal({ exercises, seconds: minutes * 60, effort, goal: 'Build muscle' }, person);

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

// Scott et al. 2014, tables 1 and 2: exercise, kg, reps and the whole energy cost in kJ of 40 sets, the men's first.
const D = 'Barbell Deadlift', S = 'Smith Machine Squat', P = 'Smith Machine Incline Bench Press', H = 'Smith Machine Behind the Back Shrug', C = 'Smith Machine Calf Raise';
type Lab = [name: string, kg: number, reps: number, kJ: number];
const menSets: Lab[] = [[D, 22.7, 22, 84], [D, 22.7, 26, 95.2], [D, 63.5, 30, 172.7], [S, 81.6, 10, 41.8], [S, 104.3, 15, 95.1],
  [P, 40.8, 10, 18.8], [P, 54.5, 10, 22.5], [P, 31.8, 14, 28.2], [P, 49.9, 7, 17.3], [P, 63.5, 10, 35.7], [P, 27.3, 10, 12.8],
  [H, 72.5, 11, 19.5], [H, 90.6, 11, 44.8], [H, 63.4, 12, 23], [H, 40.8, 34, 25.3], [H, 22.7, 22, 12.6], [H, 40.8, 10, 13.7],
  [C, 81.6, 10, 26.2], [C, 54.4, 20, 40.3], [C, 63.6, 10, 21.1], [C, 63.6, 13, 33.6], [C, 59, 10, 20.3], [C, 49.9, 20, 34.7], [C, 49.9, 20, 40.7]];
const womenSets: Lab[] = [[S, 31.7, 14, 31.3], [S, 31.7, 17, 39.6], [S, 59.1, 10, 31.6], [S, 22.7, 10, 28.4], [S, 22.7, 10, 16.2],
  [P, 11.4, 10, 6.8], [P, 27.3, 10, 12.8], [P, 18.2, 7, 6.9], [P, 18.2, 10, 9.4], [P, 13.6, 10, 10.9], [P, 18.2, 10, 11.2],
  [H, 18.2, 10, 7.8], [H, 31.7, 10, 5.9], [C, 31.7, 18, 22.3], [C, 31.7, 15, 15.9], [C, 31.7, 10, 11.4]];

test('single sets cost what a lab measured', () => {
  const results = [[menSets, { ...man, kg: 83, cm: 180.5 }], [womenSets, { ...man, kg: 61.1, cm: 165 }]] as const;
  const pairs = results.flatMap(([sets, person]) => sets.map(([name, kg, reps, kJ]) => {
    // Ten sets, with no time for rests, so rounding to whole calories hides nothing.
    const ours = burn([did(name, 10, { reps, kg })], 0, 6, person) / 10;
    return { name, ours, measured: kJ / 4.184 };
  }));
  for (const name of [D, S, P, H, C]) {
    const list = pairs.filter((x) => x.name === name);
    const ratio = list.reduce((n, x) => n + x.ours, 0) / list.reduce((n, x) => n + x.measured, 0);
    assert.ok(ratio > 0.75 && ratio < 1.4, `${name} ${ratio}`);
  }
  const off = pairs.map((x) => Math.abs(x.ours / x.measured - 1)).sort((a, b) => a - b);
  assert.ok(off[20] < 0.2, `half the sets are within 20%, not ${off[20]}`);
  const [ours, measured] = [pairs.reduce((n, x) => n + x.ours, 0), pairs.reduce((n, x) => n + x.measured, 0)];
  assert.ok(Math.abs(ours / measured - 1) < 0.05, `${ours} against ${measured}`);
});

test('a whole session agrees with the equation measured on 52 lifters', () => {
  // Lytle et al. 2019, net kcal of seven exercises with a set every two minutes. Its standard error is 28.5 kcal.
  const usual: [string, number][] = [['Leg Press', 100], ['Machine Bench Press', 42], ['Seated Leg Curl', 32], ['Wide-Grip Lat Pulldown', 42], ['Leg Extensions', 48], ['Triceps Pushdown', 22], ['Barbell Curl', 22]];
  for (const [cm, age, kg, fat, strength] of [[160, 30, 55, 0.25, 0.6], [167, 35, 72, 0.3, 0.75], [180, 35, 90, 0.2, 1.25], [185, 25, 95, 0.12, 1.6], [172, 25, 65, 0.12, 1]]) {
    const day = usual.map(([name, load]) => did(name, 3, { reps: 10, kg: load * strength }));
    const volume = usual.reduce((n, [, load]) => n + load * strength * 30, 0);
    const lab = 0.874 * cm - 0.596 * age - 1.016 * kg * fat + 1.638 * kg * (1 - fat) + (2.461 * volume) / 1000 - 110.742;
    const ours = burn(day, 42, 6, { ...man, kg, cm });
    assert.ok(Math.abs(ours - lab) < 28.5, `${kg} kg: ${ours} against ${Math.round(lab)}`);
  }
});

test('lifting counts the weight on the bar and the body that moves with it', () => {
  const squat = (kg: number, person = man) => burn([did('Barbell Squat', 5, { reps: 8, kg })], 15, 6, person);
  assert.ok(squat(120) > squat(60) * 1.2);
  assert.ok(squat(60, { ...man, kg: 110 }) > squat(60) * 1.2);
  const [light, heavy] = [60, 90].map((kg) => burn([did('Pullups', 4, { reps: 8 })], 0, 6, { ...man, kg }));
  assert.ok(Math.abs(heavy / light - 1.5) < 0.06, `${light} ${heavy}`);
  // 20 kg in each hand is a 40 kg bar, near enough.
  const [bells, bar] = [did('Dumbbell Bench Press', 4, { reps: 10, kg: 20 }), did('Machine Bench Press', 4, { reps: 10, kg: 40 })].map((e) => burn([e], 0));
  assert.equal(bells, bar);
});

test('pairs of dumbbells are told apart from everything else', () => {
  for (const [name, equipment, kind] of rows) {
    if (kind === 'reps' && equipment !== 'Dumbbell' && equipment !== 'Kettlebells') assert.equal(isPair(name), false, name);
  }
  for (const name of ['Dumbbell Bicep Curl', 'Side Lateral Raise', 'Hammer Curls', 'Arnold Dumbbell Press', 'Split Squat with Dumbbells', 'Double Kettlebell Jerk']) assert.ok(isPair(name), name);
  for (const name of ['One-Arm Dumbbell Row', 'Goblet Squat', 'Straight-Arm Dumbbell Pullover', 'Concentration Curls', 'Dumbbell Side Bend', 'Single Dumbbell Raise']) assert.ok(!isPair(name), name);
});

test('every lift has a believable movement', () => {
  for (const [name, , kind, primary, secondary] of rows) {
    if (kind !== 'reps') continue;
    const { bar, body } = moveOf({ name, kind, primary, secondary });
    assert.ok(bar >= 0 && bar <= 1.1 && body >= 0 && body <= 0.5 && bar + body > 0, name);
  }
  const at = (name: string) => moveOf(exercise(name));
  assert.deepEqual(at('Standing Cable Wood Chop'), at('Standing Cable Lift'));
  assert.deepEqual(at('Step-up with Knee Raise'), at('Barbell Step Ups'));
  assert.ok(at('Calf-Machine Shoulder Shrug').small && !at('Neck Press').small && !at('Tricep Dumbbell Kickback').small);
});

test('speed and slope decide what a walk or run costs', () => {
  assert.equal(paceMet(5.2), 3.8);
  assert.equal(paceMet(8.2), 8.5);
  // ACSM: 5 km/h up 10% adds 1.8 × 83.3 × 0.1 / 3.5 = 4.3 METs.
  assert.ok(Math.abs(paceMet(5, 10) - paceMet(5) - 4.286) < 0.01);
  for (let kmh = 1, last = 0; kmh <= 21; kmh += 0.1) {
    const met = paceMet(kmh);
    assert.ok(met >= last - 1e-9 && met < 20, `${kmh}`);
    last = met;
  }
  // Running costs about 1 kcal per kg per km at any speed, so 5 km for 80 kg is about 400 less resting.
  for (const minutes of [25, 30, 35]) {
    const kcal = burn([did('Running, Outdoor', 1, { seconds: minutes * 60, km: 5 })], minutes);
    assert.ok(kcal > 340 && kcal < 420, `${minutes} min: ${kcal}`);
  }
  // Once the speed is known, how hard it felt no longer changes the answer. Without it, it still does.
  const walk = did('Walking, Treadmill', 1, { seconds: 1800, km: 2.5 });
  assert.equal(burn([walk], 30, 3), burn([walk], 30, 9));
  assert.ok(burn([did('Walking, Treadmill', 1, { seconds: 1800, km: 2.5, incline: 8 })], 30) > burn([walk], 30) * 1.7);
  assert.equal(speedOf({ reps: 0, kg: 0, seconds: 1800, km: 2.5 }), 5);
  assert.deepEqual(rows.filter(([name, , kind]) => hasPace({ name, kind })).map((r) => r[0]),
    ['Jogging, Treadmill', 'Running, Outdoor', 'Running, Treadmill', 'Trail Running/Walking', 'Walking, Outdoor', 'Walking, Treadmill']);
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
  // 10,000 steps at 175 cm is about 7.2 km, or 274 kcal above resting for 70 kg. Someone twice as heavy burns twice as much.
  assert.equal(walkingKcal(10_000, { kg: 70, cm: 175 }), 274);
  assert.ok(Math.abs(walkingKcal(10_000, { kg: 140, cm: 175 }) - 548) <= 1);
  assert.ok(walkingKcal(10_000, { kg: 70, cm: 190 }) > walkingKcal(10_000, { kg: 70, cm: 160 }));
  assert.equal(walkingKcal(-500, { kg: 70, cm: 175 }), 0);
  assert.equal(stepsInWorkout({ exercises: [did('Running, Treadmill', 1, { seconds: 600 }), did('Barbell Squat', 3, { reps: 8 })] }), 1600);
});

test('each day of walking uses the weight of that day', () => {
  const steps = { '2026-03-01': 10_000, '2026-03-20': 10_000 };
  const profile = { kg: 60, cm: 175, weights: { '2026-02-20': 80, '2026-03-15': 60 } };
  const run = { startedAt: new Date(2026, 2, 20, 9).getTime(), exercises: [did('Running, Treadmill', 1, { seconds: 1500 })] } as unknown as Session;
  const days = walkingByDay(steps, [run], profile);
  assert.equal(days['2026-03-01'], walkingKcal(10_000, { kg: 80, cm: 175 }));
  assert.equal(days['2026-03-20'], walkingKcal(6_000, { kg: 60, cm: 175 }), '25 minutes of running is 4,000 steps');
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
