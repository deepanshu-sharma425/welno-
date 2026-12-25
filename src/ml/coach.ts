// Runs the trained network on the phone. See ml/train.py for how it was trained.
import type { Category, ExerciseLog, Goal, Muscle, Session } from '../lib/training.ts';
import { heatFrames, muscleNames, previousOf, recoveryHours } from '../lib/training.ts';
import { model } from './model.ts';

export function predict(goal: Goal, x: number[]): number {
  const net = model.goals[goal];
  let a = x.map((v, i) => (v - net.mean[i]) / net.std[i]);
  net.layers.forEach(({ weights, bias }, l) => {
    a = weights.map((row, i) => {
      const z = row.reduce((sum, w, j) => sum + w * a[j], bias[i]);
      return l === net.layers.length - 1 ? 1 / (1 + Math.exp(-z)) : Math.tanh(z);
    });
  });
  return a[0];
}

type Factor = 'completion' | 'reps' | 'effort' | 'pace' | 'progress' | 'recovery' | 'repRange' | 'volume' | 'minutes';
const factors: Factor[] = ['completion', 'reps', 'effort', 'pace', 'progress', 'recovery', 'repRange', 'volume', 'minutes'];
type Inputs = Record<Factor, number>;

const idealEffort: Record<Category, number> = { Strength: 0.8, Cardio: 0.7, Mobility: 0.35 };
/** The middle of each goal's ideal range in ml/train.py. */
const ideals: Record<Goal, Pick<Inputs, 'pace' | 'repRange' | 'volume' | 'minutes'>> = {
  'Build muscle': { pace: 1, repRange: 10, volume: 15, minutes: 45 },
  'Lose fat': { pace: 0.85, repRange: 13, volume: 15, minutes: 45 },
  'Get stronger': { pace: 1.2, repRange: 4, volume: 15, minutes: 45 },
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Work in the main part of a set. Drops are extra, so they don't count as progress. */
const workPerSet = (e: ExerciseLog) => mean(e.sets.map(({ parts: [p] }) => p.seconds || p.reps * (p.kg || 1)));
/** How much of the target one set reached. Holds such as planks are judged by time. */
const reached = (e: ExerciseLog) => {
  const { reps, seconds } = e.target;
  return e.sets.flatMap(({ parts: [p] }) => (seconds > 0 ? [p.seconds / seconds] : reps > 0 ? [p.reps / reps] : []));
};
/** Planned sets that were done. Cardio and stretches cut short count for the part that was done. */
const setsDone = (e: ExerciseLog) =>
  (e.kind === 'reps' ? Math.min(e.sets.length, e.target.sets) : Math.min(reached(e).reduce((n, r) => n + Math.min(r, 1), 0), e.target.sets));
const worked = (s: Session) => {
  const heat = heatFrames(s.exercises).at(-1)?.heat ?? {};
  return (Object.keys(heat) as Muscle[]).filter((m) => heat[m]! > 0.35);
};

/**
 * The muscle in this session that had recovered least, and how far: 2 means it had exactly the time it needs, which
 * depends on the muscle. Null when none of them were trained in the last few days.
 */
function leastRecovered(s: Session, earlier: Session[]) {
  let least: { muscle: Muscle; ready: number } | null = null;
  const today = worked(s);
  for (const h of earlier) {
    const elapsed = (s.startedAt - h.startedAt - h.seconds * 1000) / 3_600_000;
    if (elapsed > 144) break; // Newest first, and nothing needs longer than this.
    for (const muscle of worked(h)) {
      const ready = (2 * Math.max(elapsed, 0)) / recoveryHours[muscle];
      if (today.includes(muscle) && ready < (least?.ready ?? Infinity)) least = { muscle, ready };
    }
  }
  return least;
}

/** Turns a session into model inputs. A null means there was nothing to measure. */
function measure(s: Session, history: Session[], recovered: number | null): Record<Factor, number | null> {
  const previous = previousOf(s, history);
  const planned = s.exercises.reduce((n, e) => n + e.target.sets, 0);
  const done = s.exercises.reduce((n, e) => n + setsDone(e), 0);

  const ratios = s.exercises.flatMap((e) => {
    const before = previous?.exercises.find((p) => p.name === e.name && p.kind === 'reps');
    const [now, then] = [workPerSet(e), before ? workPerSet(before) : null];
    return e.kind === 'reps' && now && then ? [now / then] : [];
  });
  const weighted = s.exercises.flatMap((e) => e.sets.map((x) => x.parts[0])).filter((p) => p.kg > 0);

  return {
    completion: planned ? done / planned : 0,
    reps: mean(s.exercises.flatMap((e) => (e.kind === 'reps' ? reached(e) : []))),
    effort: s.effort / 10,
    pace: s.plannedMinutes ? s.seconds / 60 / s.plannedMinutes : null,
    progress: mean(ratios),
    // These describe lifting, so they mean nothing for cardio or stretching.
    repRange: s.category === 'Strength' ? mean(weighted.map((p) => p.reps)) : null,
    volume: s.category === 'Strength' ? s.exercises.reduce((n, e) => n + e.sets.length, 0) : null,
    minutes: s.category === 'Mobility' ? null : s.seconds / 60,
    recovery: recovered,
  };
}

/** What to say when a workout felt too easy and too hard. */
const effortAdvice: Record<Category, [harder: string, easier: string]> = {
  Strength: ['Push a bit harder. Your last reps should feel like you have two or three left.', 'Ease off slightly. Leave a rep or two in reserve so you can recover.'],
  Cardio: ['Go a bit faster or steeper next time, until talking takes some effort.', 'Ease off slightly, to a pace where you can still say a short sentence.'],
  Mobility: ['Stretch a little further, until you feel a gentle pull.', 'Ease off slightly. A stretch should pull, not hurt.'],
};
const advice: Record<Factor, (v: number, ideal: number, goal: Goal, category: Category) => string> = {
  completion: () => 'Finish more of the planned sets. If time is short, drop an exercise before you start.',
  reps: (v) => (v < 1 ? 'Use a lighter weight so you can reach the target reps.' : 'You passed the target reps easily. Add a little weight.'),
  effort: (v, ideal, _goal, category) => {
    const [harder, easier] = effortAdvice[category];
    return v < ideal ? harder : easier;
  },
  pace: (v, ideal, goal) => {
    if (v > ideal) return goal === 'Lose fat' ? 'Shorten your rests to about a minute to keep your heart rate up.' : 'Shorten your rests to keep the session on schedule.';
    return goal === 'Get stronger' ? 'Rest two to four minutes between heavy sets.' : 'Slow down and rest fully between sets.';
  },
  repRange: (v, ideal, goal) => {
    if (v < ideal) return goal === 'Lose fat' ? 'Use a lighter weight and aim for 10 to 15 reps.' : 'Use a slightly lighter weight and aim for 8 to 12 reps.';
    return goal === 'Get stronger' ? 'Go heavier for fewer reps. Sets of 3 to 6 build strength best.' : 'Go a little heavier so the set ends by about 12 reps.';
  },
  volume: (v, ideal) => (v < ideal ? 'Add a few more hard sets. Ten or more in a session helps muscle grow.' : 'Cut a few sets. Quality drops when a session gets this long.'),
  minutes: (v, ideal) => (v < ideal ? 'Keep moving for at least 30 minutes to burn more.' : 'Shorten the session a little so you can recover for the next one.'),
  progress: (v) => (v < 1 ? 'Try to match what you lifted last time.' : 'That was a big jump from last time. Build up by about 5% a session.'),
  recovery: () => 'Give these muscles more time to recover before you train them again.',
};
const praise: Record<Factor, string> = {
  completion: 'You completed what you planned.',
  reps: 'Your reps were on target.',
  effort: 'The effort level was right for this workout.',
  pace: 'You kept a steady pace.',
  progress: 'You kept up with or built on your last session.',
  repRange: 'Your rep range suits your goal.',
  volume: 'You did enough sets for your goal.',
  minutes: 'The session was a good length.',
  recovery: 'The muscles you trained had time to recover.',
};

export type Verdict = 'Good' | 'Fair' | 'Needs work';
export type Assessment = { goal: Goal; score: number; verdict: Verdict; strengths: string[]; improvements: string[] };

/** Scores a session with the model for its goal, then asks the model which single change would raise the score most. */
export function assess(s: Session, history: Session[]): Assessment {
  const earlier = history.filter((h) => h.startedAt < s.startedAt).sort((a, b) => b.startedAt - a.startedAt);
  const tired = leastRecovered(s, earlier);
  const raw = measure(s, history, tired && tired.ready);
  const goal = s.goal ?? 'Build muscle';
  const ideal: Inputs = { completion: 1, reps: 1.02, effort: idealEffort[s.category], progress: 1.04, recovery: 3, ...ideals[goal] };
  const known = factors.filter((f) => raw[f] !== null);
  const inputs: Inputs = {
    completion: clamp(raw.completion ?? 0, 0, 1),
    reps: clamp(raw.reps ?? ideal.reps, 0.2, 1.8),
    effort: clamp(raw.effort ?? ideal.effort, 0.1, 1),
    pace: clamp(raw.pace ?? ideal.pace, 0, 2.5),
    progress: clamp(raw.progress ?? ideal.progress, 0.4, 1.8),
    recovery: clamp(raw.recovery ?? ideal.recovery, 0, 4),
    repRange: clamp(raw.repRange ?? ideal.repRange, 1, 25),
    volume: clamp(raw.volume ?? ideal.volume, 0, 32),
    minutes: clamp(raw.minutes ?? ideal.minutes, 0, 110),
  };
  const run = (x: Inputs) =>
    predict(goal, [...factors.map((f) => x[f]), ...(['Strength', 'Cardio', 'Mobility'] as const).map((c) => Number(c === s.category))]);

  const score = run(inputs);
  const best = run(ideal);
  // When a lot went wrong, fixing one part alone hardly helps. So also see what each part would cost an ideal session.
  const parts = known.map((f) => ({
    f, gain: run({ ...inputs, [f]: ideal[f] }) - score, cost: best - run({ ...ideal, [f]: inputs[f] }),
  })).sort((a, b) => b.gain - a.gain);
  const helpful = parts.filter((p) => p.gain >= 0.03);
  const toFix = helpful.length ? helpful : parts.filter((p) => p.cost >= 0.03).sort((a, b) => b.cost - a.cost);
  return {
    goal,
    score: Math.round(score * 100),
    verdict: score >= model.good ? 'Good' : score >= model.fair ? 'Fair' : 'Needs work',
    improvements: toFix.slice(0, 3).map(({ f }) => (f === 'recovery' && tired
      ? `${muscleNames[tired.muscle]} hadn’t recovered yet. Give it about ${recoveryHours[tired.muscle]} hours between hard sessions.`
      : advice[f](inputs[f], ideal[f], goal, s.category))),
    strengths: parts.filter((p) => p.gain < 0.02 && p.cost < 0.02).map(({ f }) => praise[f]).slice(0, 3),
  };
}
