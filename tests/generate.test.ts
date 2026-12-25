/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gear as allGear, staples, type Gear } from '../src/data/staples.ts';
import { generate, pickable, readyMuscles, swap, titleFor, type Built, type Wish } from '../src/lib/generate.ts';
import { suggestPart } from '../src/lib/progression.ts';
import { muscleStatus, setSeconds, trainingGoals, type ExerciseLog, type Kind, type Muscle, type Session } from '../src/lib/training.ts';

type Row = [name: string, equipment: string, kind: Kind, primary: Muscle[], secondary: Muscle[]];
const rows = JSON.parse(readFileSync(new URL('../src/data/exercises.json', import.meta.url), 'utf8')) as Row[];
const byName = new Map(rows.map(([name, equipment, kind, primary, secondary]) => [name, { name, equipment, kind, primary, secondary }]));
const library = (name: string) => byName.get(name);
const DAY = 86_400_000;
const now = new Date(2026, 5, 29, 18).getTime();
const everything = [...allGear];
const wish = (over: Partial<Wish> = {}): Wish => ({ minutes: 45, gear: everything, muscles: null, goal: 'Build muscle', seed: 0, ...over });
const build = (over: Partial<Wish> = {}, sessions: Session[] = []) => generate(wish(over), sessions, library, now);
const minutesOf = (items: Built[], goal: Wish['goal'] = 'Build muscle') => items.reduce((n, i) => n + i.sets * setSeconds(i, library(i.name), goal), 0) / 60;
const muscleOf = (i: { name: string }) => library(i.name)!.primary[0];
const did = (daysAgo: number, name: string, sets: number, over: Partial<Session> = {}, kg = 60): Session => {
  const e = library(name)!;
  const exercise: ExerciseLog = { ...e, target: { sets, reps: 8, kg, seconds: 0 }, sets: Array.from({ length: sets }, () => ({ parts: [{ reps: 8, kg, seconds: 0 }] })) };
  return { id: `${name}${daysAgo}`, planId: null, title: 'x', category: 'Strength', plannedMinutes: null, startedAt: now - daysAgo * DAY, seconds: 1800, effort: 8, kcal: 200, exercises: [exercise], ...over };
};

test('every staple is a real lift for the muscle it is listed under', () => {
  for (const [muscle, list] of Object.entries(staples)) {
    assert.equal(new Set(list.map(([n]) => n)).size, list.length, muscle);
    for (const [name] of list) {
      const e = library(name);
      assert.ok(e, name);
      assert.equal(e.kind, 'reps', name);
      assert.equal(e.primary[0], muscle, name);
    }
  }
});

test('the equipment listed covers what each exercise uses', () => {
  const needed: Record<string, Gear> = { Barbell: 'Barbell', Dumbbell: 'Dumbbells', Cable: 'Cables', Machine: 'Machines', Kettlebells: 'Kettlebells', Bands: 'Bands' };
  for (const [name, needs] of Object.values(staples).flat()) {
    const main = needed[library(name)!.equipment];
    if (main) assert.ok(needs.includes(main), name);
    if (/bench press|incline|hip thrust/i.test(name) && ['Barbell', 'Dumbbell'].includes(library(name)!.equipment)) assert.ok(needs.includes('Bench'), name);
    if (/pull-?up|chin-up|hanging/i.test(name)) assert.ok(needs.includes('Pull-up bar'), name);
  }
});

test('it fits the time, uses only the equipment ticked and never repeats an exercise', () => {
  const kits: Gear[][] = [[], ['Dumbbells'], ['Dumbbells', 'Bench'], ['Bands'], ['Kettlebells', 'Pull-up bar'], ['Barbell', 'Bench'], ['Cables', 'Machines'], everything];
  let checked = 0;
  for (const gear of kits) for (const minutes of [20, 30, 45, 60, 75]) for (const goal of trainingGoals) for (const seed of [0, 1, 2, 3, 9]) {
    const items = build({ gear, minutes, goal, seed });
    const label = `${gear.join('+') || 'nothing'} ${minutes} min ${goal} #${seed}`;
    const time = minutesOf(items, goal);
    assert.ok(items.length >= 2, `${label}: ${items.length} exercises`);
    assert.ok(time <= minutes, `${label}: ${time}`);
    // Very long sessions with no equipment run out of sensible exercises.
    if (gear.length > 1 && minutes <= 60) assert.ok(time >= minutes * 0.75, `${label}: only ${time}`);
    assert.equal(new Set(items.map((i) => i.name)).size, items.length, label);
    for (const i of items) {
      const needs = staples[muscleOf(i)]!.find(([n]) => n === i.name)![1];
      assert.ok(needs.every((g) => gear.includes(g)), `${label}: ${i.name}`);
      assert.ok(i.sets >= 2 && i.sets <= 6 && (i.seconds > 0) !== (i.reps > 0), `${label}: ${JSON.stringify(i)}`);
    }
    checked++;
  }
  assert.equal(checked, 600);
});

test('tired muscles are left out, and helping muscles are spared too', () => {
  const yesterday = [did(1, 'Barbell Bench Press - Medium Grip', 6), did(1, 'Triceps Pushdown', 6)];
  for (const seed of [0, 1, 2, 3, 4, 5]) {
    const items = build({ minutes: 60, seed }, yesterday);
    assert.ok(!items.some((i) => ['chest', 'triceps'].includes(muscleOf(i))), items.map((i) => i.name).join());
    assert.ok(!items.some((i) => library(i.name)!.secondary.includes('chest')));
  }
  // Four days later the chest is back, and has waited longest among the big muscles.
  const later = [did(1, 'Barbell Squat', 6), did(4, 'Barbell Bench Press - Medium Grip', 6)];
  const names = build({ minutes: 45 }, later).map(muscleOf);
  assert.ok(names.includes('chest') && !names.includes('quadriceps'));
});

test('what has waited longest comes first, and half-recovered muscles only join when few are ready', () => {
  const list = readyMuscles(muscleStatus([did(3.5, 'Triceps Pushdown', 4), did(6, 'Barbell Curl', 4)], now));
  assert.ok(list.indexOf('biceps') < list.indexOf('triceps'));
  assert.equal(list[0], 'quadriceps');
  assert.equal(list.length, 10);
  const wrecked = Object.values(staples).flat().map(([n]) => did(0.2, n, 5));
  assert.deepEqual(readyMuscles(muscleStatus(wrecked, now)), []);
  assert.deepEqual(build({}, wrecked), []);
  // Asking for a muscle by name always works.
  assert.ok(build({ muscles: ['chest'] }, wrecked).length > 0);
});

test('chosen muscles are the only ones trained, with at most ten sets each', () => {
  for (const seed of [0, 1, 2]) {
    const items = build({ muscles: ['biceps', 'triceps'], minutes: 60, seed });
    assert.deepEqual([...new Set(items.map(muscleOf))].sort(), ['biceps', 'triceps']);
    assert.ok(items.every((i) => i.sets >= 2));
    for (const m of ['biceps', 'triceps']) assert.ok(items.filter((i) => muscleOf(i) === m).reduce((n, i) => n + i.sets, 0) <= 10);
  }
  for (const m of pickable) assert.ok(build({ muscles: [m] }).length > 0, m);
});

test('big lifts come first and abs last', () => {
  const items = build({ minutes: 75 });
  assert.equal(items.some((i) => muscleOf(i) === 'abs') ? muscleOf(items.at(-1)!) : 'abs', 'abs');
  assert.ok(library(items[0].name)!.secondary.length > 1);
  const mixed = build({ muscles: ['abs', 'biceps', 'quadriceps'], minutes: 60 }).map(muscleOf);
  assert.equal(mixed[0], 'quadriceps');
  assert.equal(mixed.at(-1), 'abs');
});

test('goals change the reps, and weights come from last time', () => {
  const first = (goal: Wish['goal'], sessions: Session[] = []) => build({ goal, muscles: ['chest'] }, sessions)[0];
  assert.deepEqual([first('Get stronger').reps, first('Build muscle').reps, first('Lose fat').reps], [5, 10, 15]);
  assert.equal(first('Build muscle').kg, 20);
  const bench = [did(6, 'Barbell Bench Press - Medium Grip', 4, {}, 72.5)];
  // Eight reps last time. Five is no harder, but ten and fifteen need a lighter bar for the same effort.
  assert.deepEqual([first('Get stronger', bench).kg, first('Build muscle', bench).kg, first('Lose fat', bench).kg], [72.5, 67.5, 60]);
  for (const goal of trainingGoals) {
    const { reps, kg } = first(goal, bench);
    assert.equal(kg, suggestPart(0, { reps, kg, seconds: 0 }, bench[0].exercises[0], (x) => x).kg, 'the workout suggests the same weight');
  }
});

test('bodyweight reps follow what was managed last time', () => {
  const pulls = (target: number) => {
    const s = did(6, 'Pullups', 3, {}, 0);
    s.exercises[0].target.reps = target;
    return build({ gear: ['Pull-up bar'], muscles: ['upper-back'] }, [s]).find((i) => i.name === 'Pullups')!;
  };
  assert.deepEqual([pulls(8).reps, pulls(8).kg], [9, 0], 'every rep done, so one more');
  assert.equal(pulls(12).reps, 8, 'fell short, so the same again');
});

test('ratings add or remove a set', () => {
  const rated = (work: 'Too little' | 'Too much') => build({ muscles: ['chest'], minutes: 20 }, [did(6, 'Barbell Bench Press - Medium Grip', 3, { feedback: { chest: { pump: 'Good', work } } })])[0];
  assert.equal(build({ muscles: ['chest', 'biceps'], minutes: 60 }).length > 2, true);
  assert.equal(rated('Too much').sets, 2);
  const roomy = build({ muscles: ['chest'], minutes: 60 }, [did(6, 'Barbell Bench Press - Medium Grip', 3, { feedback: { chest: { pump: 'Low', work: 'Too little' } } })])[0];
  assert.equal(roomy.sets, 4);
});

test('the same number gives the same workout, and other numbers mix it up', () => {
  assert.deepEqual(build({ seed: 4 }), build({ seed: 4 }));
  const different = new Set([0, 1, 2, 3, 4, 5].map((seed) => build({ seed }).map((i) => i.name).join()));
  assert.ok(different.size >= 5, String(different.size));
});

test('swapping keeps the muscle and the sets, and goes round the options', () => {
  const items = build({ muscles: ['chest', 'biceps'] });
  let list = items;
  const seen = new Set([items[0].name]);
  for (let n = 0; n < 5; n++) {
    const next = swap(list, list[0].name, wish(), [], library);
    assert.ok(next);
    assert.equal(muscleOf(next[0]), muscleOf(items[0]));
    assert.equal(next[0].sets, items[0].sets);
    assert.deepEqual(next.slice(1), items.slice(1));
    assert.ok(!seen.has(next[0].name), next[0].name);
    seen.add(next[0].name);
    list = next;
  }
  const only: Built[] = [{ name: 'Standing Dumbbell Calf Raise', sets: 3, reps: 12, kg: 5, seconds: 0 }];
  assert.equal(swap(only, only[0].name, { gear: ['Dumbbells'], goal: 'Build muscle' }, [], library), null);
});

test('titles name the muscles that get the most work', () => {
  assert.equal(titleFor(build({ muscles: ['chest'] }), library), 'Chest');
  assert.match(titleFor(build({ muscles: ['chest', 'triceps'] }), library), /^(Chest and triceps|Triceps and chest)$/);
  assert.equal(titleFor(build({ minutes: 60 }), library), 'Full body');
  assert.equal(titleFor([], library), 'Workout');
});
