/// <reference types="node" />
// Workouts written by hand with the verdict a sensible coach would give, to check that the trained model makes sense.
// They were written before the model was last changed, and the second list was only used once it was finished.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { trainingGoals, type ExerciseLog, type Kind, type Muscle, type Session } from '../src/lib/training.ts';
import { assess, predict, type Verdict } from '../src/ml/coach.ts';

const H = 3_600_000;
const D = 24 * H;
const now = new Date(2026, 5, 18, 18).getTime();
const muscles = {
  bench: [['chest'], ['triceps', 'deltoids']], row: [['upper-back'], ['biceps']], ohp: [['deltoids'], ['triceps']], curl: [['biceps'], ['forearm']],
  squat: [['quadriceps'], ['gluteal', 'hamstring']], dead: [['lower-back'], ['hamstring', 'gluteal']], pull: [['upper-back'], ['biceps']],
  lunge: [['quadriceps'], ['gluteal']], calf: [['calves'], []],
} satisfies Record<string, [Muscle[], Muscle[]]>;

/** `n` sets done of the planned number, with `tr` as the target reps when they differ from the reps done. */
const ex = (name: keyof typeof muscles, sets: number, reps: number | number[], kg: number, { n = sets, tr }: { n?: number; tr?: number } = {}): ExerciseLog => ({
  name, kind: 'reps', primary: muscles[name][0], secondary: muscles[name][1],
  target: { sets, reps: tr ?? (Array.isArray(reps) ? reps[0] : reps), kg, seconds: 0 },
  sets: Array.from({ length: n }, (_, i) => ({ parts: [{ reps: Array.isArray(reps) ? reps[i] : reps, kg, seconds: 0 }] })),
});
const timed = (name: string, kind: Kind, sets: number, seconds: number, n = sets, done = seconds): ExerciseLog => ({
  name, kind, primary: ['quadriceps'], secondary: ['calves'], target: { sets, reps: 0, kg: 0, seconds },
  sets: Array.from({ length: n }, () => ({ parts: [{ reps: 0, kg: 0, seconds: done }] })),
});
const plank = (): ExerciseLog => ({ ...timed('plank', 'reps', 3, 45), primary: ['abs'], secondary: [] });
const abs = (): ExerciseLog => ({ ...ex('calf', 3, 15, 0), name: 'crunch', primary: ['abs'] });
const push = (k = 1) => [ex('bench', 4, 10, 40 * k), ex('row', 4, 10, 40 * k), ex('ohp', 3, 10, 25 * k), ex('curl', 3, 12, 10 * k)];
const strong = (k = 1) => [ex('squat', 5, 5, 80 * k), ex('bench', 5, 5, 60 * k), ex('dead', 3, 5, 100 * k)];
let id = 0;
const S = (over: Partial<Session>): Session => ({
  id: `s${id++}`, planId: 'p', title: 'x', category: 'Strength', goal: 'Build muscle', plannedMinutes: 50, startedAt: now, seconds: 50 * 60,
  effort: 8, kcal: 0, exercises: [], ...over,
});
const [G, F, N] = ['Good', 'Fair', 'Needs work'] as const;
type Scenario = [name: string, session: Session, history: Session[], accept: Verdict[], says?: RegExp | null, neverSays?: RegExp];

const first: Scenario[] = [
  ['muscle: textbook 14 sets of 10', S({ exercises: push() }), [], [G]],
  ['muscle: textbook, slightly heavier than Monday', S({ exercises: push(1.05) }), [S({ startedAt: now-3*D, exercises: push() })], [G], null, /big jump|match what/],
  ['muscle: followed +2.5 kg on every lift', S({ exercises: [ex('bench', 4, 10, 42.5), ex('row', 4, 10, 42.5), ex('ohp', 3, 10, 27.5), ex('curl', 3, 12, 12.5)] }), [S({ startedAt: now-3*D, exercises: push() })], [G], null, /big jump/],
  ['muscle: weekly split, same as last week', S({ exercises: push() }), [S({ startedAt: now-7*D, exercises: push() })], [G]],
  ['muscle: bodyweight day, no weights', S({ exercises: [ex('pull', 4, 8, 0), ex('lunge', 4, 15, 0), ex('ohp', 4, 12, 0)] }), [], [G]],
  ['muscle: own workout without a plan length', S({ plannedMinutes: null, exercises: push() }), [], [G]],
  ['muscle: 20 sets, hard', S({ exercises: [ex('squat', 5, 10, 60), ex('lunge', 5, 12, 20), ex('dead', 5, 8, 80), ex('calf', 5, 15, 40)], plannedMinutes: 60, seconds: 3600 }), [], [G]],
  ['muscle: finished half the sets', S({ exercises: [ex('bench', 4, 10, 40, { n: 2 }), ex('row', 4, 10, 40, { n: 2 }), ex('ohp', 3, 10, 25, { n: 2 }), ex('curl', 3, 12, 10, { n: 1 })], seconds: 25*60 }), [], [F, N], /planned sets/],
  ['muscle: one set then left', S({ exercises: [ex('bench', 4, 10, 40, { n: 1 }), ex('row', 4, 10, 40, { n: 0 }), ex('ohp', 3, 10, 25, { n: 0 }), ex('curl', 3, 12, 10, { n: 0 })], seconds: 300, effort: 3 }), [], [N], /planned sets/],
  ['muscle: very easy all the way', S({ exercises: push(), effort: 2 }), [], [F, N], /harder/],
  ['muscle: too heavy, half the reps', S({ exercises: [ex('bench', 4, 5, 60, { tr: 10 }), ex('row', 4, 5, 60, { tr: 10 }), ex('ohp', 3, 5, 40, { tr: 10 }), ex('curl', 3, 6, 20, { tr: 12 })], effort: 10 }), [], [F, N], /lighter weight/],
  ['muscle: all ticked off in 2 minutes', S({ exercises: push(), seconds: 120 }), [], [F, N], /Slow down/],
  ['muscle: small but complete 6 sets', S({ exercises: [ex('bench', 3, 10, 40), ex('row', 3, 10, 40)], plannedMinutes: 18, seconds: 18*60 }), [], [G, F], /more hard sets/],
  ['muscle: 36 sets', S({ exercises: [ex('bench', 9, 10, 40), ex('row', 9, 10, 40), ex('ohp', 9, 10, 25), ex('curl', 9, 12, 10)], plannedMinutes: 110, seconds: 110*60 }), [], [F, G], /Cut a few/],
  ['muscle: same muscles again after 5 h, all out', S({ exercises: push(), effort: 10 }), [S({ startedAt: now-6*H, exercises: push() })], [F, N], /recover/],
  ['muscle: weights down 25% from last time', S({ exercises: push(.75) }), [S({ startedAt: now-4*D, exercises: push() })], [F, G], /match what you lifted/],
  ['muscle: doubled the weight', S({ exercises: push(2) }), [S({ startedAt: now-4*D, exercises: push() })], [F, G], /big jump/],
  ['strength: 5x5 heavy, long rests', S({ goal: 'Get stronger', exercises: strong(), plannedMinutes: 40, seconds: 52*60, effort: 8 }), [], [G]],
  ['strength: 5x5 heavy at 9', S({ goal: 'Get stronger', exercises: strong(1.03), plannedMinutes: 50, seconds: 55*60, effort: 9 }), [S({ goal: 'Get stronger', startedAt: now-3*D, exercises: strong() })], [G]],
  ['strength: sets of 15 light', S({ goal: 'Get stronger', exercises: [ex('squat', 4, 15, 40), ex('bench', 4, 15, 30), ex('dead', 4, 15, 50)] }), [], [F, N], /3 to 6/],
  ['strength: rushed', S({ goal: 'Get stronger', exercises: strong(), plannedMinutes: 50, seconds: 15*60 }), [], [F, N], /Rest two to four/],
  ['fat loss: 45 min circuit', S({ goal: 'Lose fat', exercises: [ex('squat', 4, 15, 30), ex('row', 4, 15, 30), ex('bench', 4, 15, 30), ex('lunge', 3, 15, 10)], plannedMinutes: 45, seconds: 43*60, effort: 7 }), [], [G]],
  ['fat loss: 12 minutes', S({ goal: 'Lose fat', exercises: [ex('squat', 3, 15, 30), ex('row', 3, 15, 30)], plannedMinutes: 12, seconds: 12*60, effort: 6 }), [], [F, N], /30 minutes/],
  ['fat loss: long lazy rests', S({ goal: 'Lose fat', exercises: [ex('squat', 4, 15, 30), ex('row', 4, 15, 30), ex('bench', 4, 15, 30)], plannedMinutes: 40, seconds: 75*60, effort: 5 }), [], [F, N], /Shorten your rests/],
  ['cardio: 45 min steady ride', S({ goal: 'Lose fat', category: 'Cardio', exercises: [timed('ride', 'cardio', 3, 900)], plannedMinutes: 46, seconds: 46*60, effort: 6 }), [], [G]],
  ['cardio: 30 min run, muscle goal', S({ category: 'Cardio', exercises: [timed('run', 'cardio', 1, 1800)], plannedMinutes: 30, seconds: 30*60, effort: 7 }), [], [G]],
  ['cardio: stopped after a third', S({ goal: 'Lose fat', category: 'Cardio', exercises: [timed('ride', 'cardio', 3, 900, 1)], plannedMinutes: 46, seconds: 16*60, effort: 4 }), [], [N, F], /planned sets/],
  ['cardio: one long run cut short (10 of 30 min)', S({ goal: 'Lose fat', category: 'Cardio', exercises: [timed('run', 'cardio', 1, 1800, 1, 600)], plannedMinutes: 30, seconds: 10*60, effort: 5 }), [], [N, F], /planned|30 minutes/],
  ['stretch: gentle full routine', S({ category: 'Mobility', exercises: [timed('hip', 'stretch', 2, 60), timed('cat', 'stretch', 2, 60), timed('child', 'stretch', 2, 90)], plannedMinutes: 9, seconds: 9*60, effort: 3 }), [], [G], null, /harder|30 minutes/],
  ['stretch: evening after leg day', S({ category: 'Mobility', exercises: [timed('hip', 'stretch', 2, 60), timed('cat', 'stretch', 2, 60)], plannedMinutes: 6, seconds: 6*60, effort: 2 }), [S({ startedAt: now-5*H, exercises: strong() })], [G], null, /recover/],
  ['timer left running overnight', S({ exercises: push(), seconds: 9*3600 }), [], [F, G, N]],
  ['timed plank held short', S({ exercises: [{...timed('plank', 'reps', 3, 60, 3, 20)}, ex('pull', 4, 8, 0), ex('lunge', 4, 15, 0)], plannedMinutes: 25, seconds: 25*60 }), [], [G, F]],
];

const heldBack: Scenario[] = [
  ['muscle: upper body day with plank', S({ exercises: [ex('bench', 4, 8, 40), ex('row', 4, 10, 35), ex('ohp', 3, 10, 25), ex('pull', 3, 6, 0), plank()] }), [], [G]],
  ['muscle: drop sets on everything', S({ exercises: push().map(e=>({...e, sets: e.sets.map(x=>({parts: [...x.parts, {reps: 8, kg: x.parts[0].kg*.8, seconds: 0}] })) })) }), [], [G]],
  ['muscle: reps fade 10, 9, 8, 7', S({ exercises: [ex('bench', 4, [10, 9, 8, 7], 40, { tr: 10 }), ex('row', 4, [10, 9, 8, 7], 40, { tr: 10 }), ex('ohp', 3, [10, 9, 8], 25, { tr: 10 }), ex('curl', 3, [12, 10, 9], 10, { tr: 12 })] }), [], [G]],
  ['muscle: skipped the last exercise', S({ exercises: [...push().slice(0, 3), ex('curl', 3, 12, 10, { n: 0 })], seconds: 42*60 }), [], [G, F], /planned sets/],
  ['muscle: chatty gym visit, 100 min for a 50 min plan', S({ exercises: push(), seconds: 100*60, effort: 6 }), [], [F, G], /Shorten your rests/],
  ['muscle: easy, light, incomplete', S({ exercises: [ex('bench', 4, 10, 40, { n: 2 }), ex('row', 4, 10, 40, { n: 2 }), ex('ohp', 3, 10, 25, { n: 0 }), ex('curl', 3, 12, 10, { n: 0 })], effort: 4, seconds: 15*60 }), [], [N]],
  ['muscle: all out every set, rested', S({ exercises: push(), effort: 10 }), [S({ startedAt: now-4*D, exercises: push() })], [G, F], /Ease off/],
  ['muscle: legs yesterday, legs today', S({ exercises: [ex('squat', 5, 10, 60), ex('lunge', 5, 12, 20)], plannedMinutes: 35, seconds: 35*60 }), [S({ startedAt: now-D, exercises: [ex('squat', 5, 10, 60), ex('lunge', 5, 12, 20)] })], [F, G], /recover/],
  ['muscle: legs yesterday, push today', S({ exercises: push() }), [S({ planId: 'legs', startedAt: now-D, exercises: [ex('squat', 5, 10, 60), ex('lunge', 5, 12, 20)] })], [G], null, /recover/],
  ['core: abs every day is fine', S({ exercises: [plank(), abs(), {...abs(), name: 'twist'}], plannedMinutes: 14, seconds: 14*60, effort: 7 }), [S({ planId: 'c', startedAt: now-25*H, exercises: [plank(), abs()] })], [G, F], null, /recover/],
  ['strength: triples at 9 with 4 min rests', S({ goal: 'Get stronger', exercises: [ex('squat', 6, 3, 100), ex('bench', 6, 3, 70)], plannedMinutes: 33, seconds: 50*60, effort: 9 }), [], [G]],
  ['strength: missed most heavy reps', S({ goal: 'Get stronger', exercises: [ex('squat', 5, 2, 120, { tr: 5 }), ex('bench', 5, 2, 90, { tr: 5 }), ex('dead', 3, 2, 150, { tr: 5 })], effort: 10 }), [], [F, N], /lighter weight/],
  ['strength: went backwards 15%', S({ goal: 'Get stronger', exercises: strong(.85) }), [S({ goal: 'Get stronger', startedAt: now-3*D, exercises: strong() })], [F, G], /match what you lifted/],
  ['strength: far too easy', S({ goal: 'Get stronger', exercises: strong(), effort: 4 }), [], [F, N], /harder/],
  ['fat loss: 35 min intervals', S({ goal: 'Lose fat', category: 'Cardio', exercises: [timed('jog', 'cardio', 1, 360), timed('run', 'cardio', 8, 60), timed('rope', 'cardio', 3, 60)], plannedMinutes: 31, seconds: 33*60, effort: 8 }), [], [G]],
  ['fat loss: 2 h marathon session, all out', S({ goal: 'Lose fat', exercises: [ex('squat', 8, 15, 30), ex('row', 8, 15, 30), ex('bench', 8, 15, 30), ex('lunge', 8, 15, 10)], plannedMinutes: 115, seconds: 120*60, effort: 10 }), [], [F, N, G], /Shorten the session|Ease off/],
  ['fat loss: quit after 10 of 45 min', S({ goal: 'Lose fat', exercises: [ex('squat', 4, 15, 30, { n: 3 }), ex('row', 4, 15, 30, { n: 0 }), ex('bench', 4, 15, 30, { n: 0 })], plannedMinutes: 40, seconds: 10*60, effort: 5 }), [], [N], /planned sets/],
  ['cardio: easy walk 60 min, fat loss', S({ goal: 'Lose fat', category: 'Cardio', exercises: [timed('walk', 'cardio', 1, 3600)], plannedMinutes: 60, seconds: 60*60, effort: 4 }), [], [G, F]],
  ['stretch: skipped half', S({ category: 'Mobility', exercises: [timed('hip', 'stretch', 2, 60, 1), timed('cat', 'stretch', 2, 60, 1), timed('child', 'stretch', 2, 90, 1)], plannedMinutes: 9, seconds: 4*60, effort: 3 }), [], [F, N], /planned sets/],
  ['fresh start: nothing logged at all', S({ exercises: [ex('bench', 4, 10, 40, { n: 0 })], seconds: 60, effort: 2 }), [], [N]],
];

for (const [set, list] of [['first', first], ['held back', heldBack]] as const) {
  test(`the coach agrees with the ${set} set of hand-written verdicts`, () => {
    for (const [name, session, history, accept, says, neverSays] of list) {
      const { verdict, score, improvements } = assess(session, history);
      const text = improvements.join(' ');
      assert.ok(accept.includes(verdict), `${name}: ${score} ${verdict}. ${text}`);
      if (says) assert.match(text, says, name);
      if (neverSays) assert.doesNotMatch(text, neverSays, name);
    }
  });
}

/** Repeatable random numbers from 0 to 1. */
function random(seed: number) {
  let n = seed;
  return () => (n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296;
}

test('any mix of real exercises gets a proper score', () => {
  const rows = JSON.parse(readFileSync(new URL('../src/data/exercises.json', import.meta.url), 'utf8')) as [string, string, Kind, Muscle[], Muscle[]][];
  const r = random(1);
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const any = <T,>(list: readonly T[]) => list[int(0, list.length - 1)];
  const make = (startedAt: number) => S({
    startedAt, goal: any([undefined, ...trainingGoals]), plannedMinutes: any([null, 1, 40]), seconds: int(0, 40_000), effort: any([2, 4, 6, 8, 10]),
    category: any(['Strength', 'Cardio', 'Mobility'] as const),
    exercises: Array.from({ length: int(0, 7) }, () => {
      const [name, , kind, primary, secondary] = any(rows);
      const held = kind !== 'reps' || r() < 0.1; // Planks are timed, but count as lifting.
      const part = () => ({ reps: held ? 0 : int(1, 25), kg: held ? 0 : any([0, 20, 42.5]), seconds: held ? int(15, 4000) : 0 });
      return { name, kind, primary, secondary, target: { sets: int(1, 6), ...part() }, sets: Array.from({ length: int(0, 7) }, () => ({ parts: [part()] })) };
    }),
  });
  for (let i = 0; i < 3000; i++) {
    const { score } = assess(make(now), [make(now - int(1, 100) * H), make(now - int(100, 400) * H)]);
    assert.ok(score >= 0 && score <= 100, String(score));
  }
});

test('getting closer to the ideal hardly ever lowers the score', () => {
  const best = { 'Build muscle': [1, 1.02, 0.8, 1, 1.04, 3, 10, 15, 45], 'Lose fat': [1, 1.02, 0.7, 0.85, 1.04, 3, 13, 15, 45], 'Get stronger': [1, 1.02, 0.8, 1.2, 1.04, 3, 4, 15, 45] };
  const limits = [[0, 1], [0.2, 1.8], [0.1, 1], [0, 2.5], [0.4, 1.8], [0, 4], [1, 25], [0, 32], [0, 110]];
  const r = random(2);
  let wrong = 0;
  for (const goal of trainingGoals) {
    for (let i = 0; i < 3000; i++) {
      const x = limits.map(([a, b], j) => (r() < 0.4 ? best[goal][j] : a + (b - a) * r()));
      const j = Math.floor(r() * 9);
      const closer = x.map((v, k) => (k === j ? v + (best[goal][k] - v) * (0.3 + 0.7 * r()) : v));
      if (predict(goal, [...x, 1, 0, 0]) - predict(goal, [...closer, 1, 0, 0]) > 0.02) wrong++;
    }
  }
  assert.ok(wrong < 9, `${wrong} of 9,000`);
});
