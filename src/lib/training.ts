// Pure workout maths. No React or React Native here, so it can be tested in Node.
export type Muscle =
  | 'abs' | 'adductors' | 'biceps' | 'calves' | 'chest' | 'deltoids' | 'forearm' | 'gluteal' | 'hamstring'
  | 'lower-back' | 'neck' | 'quadriceps' | 'trapezius' | 'triceps' | 'upper-back';
export const trainingGoals = ['Build muscle', 'Lose fat', 'Get stronger'] as const;
export type Goal = (typeof trainingGoals)[number];
export type Heat = Partial<Record<Muscle, number>>;
export type Kind = 'reps' | 'cardio' | 'stretch';
export type Category = 'Strength' | 'Cardio' | 'Mobility';

/** One continuous effort. Timed work uses seconds; everything else uses reps and kg. */
export type Part = {
  reps: number; kg: number; seconds: number;
  /** Distance and treadmill slope in percent, for walks and runs where they were given. */
  km?: number; incline?: number;
};
/** A set. More than one part means a drop set: the same set carried on with less weight. */
export type SetEntry = { parts: Part[] };
export type ExerciseLog = {
  name: string;
  kind: Kind;
  primary: Muscle[];
  secondary: Muscle[];
  /** `planned` is what the routine asked for, when ratings have since changed the number of sets. */
  target: Part & { sets: number; planned?: number };
  sets: SetEntry[];
};

export const pumps = ['Low', 'Good', 'Great'] as const;
export const workloads = ['Too little', 'Just right', 'Too much'] as const;
export const soreness = ['Not sore', 'Just healed', 'Still sore'] as const;
/** How a muscle felt. Pump and work are about this workout; `sore` is about the one before it. */
export type Rating = { pump?: (typeof pumps)[number]; work?: (typeof workloads)[number]; sore?: (typeof soreness)[number] };
export type Feedback = Partial<Record<Muscle, Rating>>;

export type Session = {
  id: string;
  planId: string | null;
  title: string;
  category: Category;
  /** What the person was training for at the time. Older sessions don't have one. */
  goal?: Goal;
  plannedMinutes: number | null;
  startedAt: number;
  seconds: number;
  /** How hard it felt, 1 to 10. */
  effort: number;
  kcal: number;
  /** Which calorie method worked out `kcal`, so older workouts can be brought up to date. */
  kcalV?: number;
  exercises: ExerciseLog[];
  feedback?: Feedback;
};

export const muscleNames: Record<Muscle, string> = {
  abs: 'Abs', adductors: 'Inner thighs', biceps: 'Biceps', calves: 'Calves', chest: 'Chest', deltoids: 'Shoulders',
  forearm: 'Forearms', gluteal: 'Glutes', hamstring: 'Hamstrings', 'lower-back': 'Lower back', neck: 'Neck',
  quadriceps: 'Quads', trapezius: 'Traps', triceps: 'Triceps', 'upper-back': 'Upper back',
};

/** What energy and rest estimates need to know about an exercise. */
export type Exertion = Pick<ExerciseLog, 'name' | 'kind' | 'primary' | 'secondary'>;
const bigMuscles: Muscle[] = ['chest', 'upper-back', 'lower-back', 'quadriceps', 'hamstring', 'gluteal', 'deltoids'];
const smallMuscles: Muscle[] = ['forearm', 'calves', 'abs', 'neck'];

/** Seconds to rest after a set: longer after lifts that use a lot of muscle, short after small ones. */
export function restFor(e: Exertion, goal: Goal): number {
  if (e.kind === 'stretch') return 15;
  if (e.kind === 'cardio' || e.primary.some((m) => smallMuscles.includes(m))) return 45;
  const big = e.primary.some((m) => bigMuscles.includes(m)) && e.secondary.length > 0;
  if (!big) return 60;
  return goal === 'Lose fat' || e.secondary.length === 1 ? 90 : 120;
}

/** Seconds one planned set takes: the work, then the rest that suits it and half a minute to set up. Timed work only needs 20 seconds between. */
export const setSeconds = (p: Part, e: Exertion | undefined, goal: Goal) =>
  (p.seconds || p.reps * 3.5) + (p.seconds || !e ? 20 : restFor(e, goal) + 30);

/** The kind that most exercises share decides the category. */
export function categoryOf(kinds: Kind[]): Category {
  const count = (k: Kind) => kinds.filter((x) => x === k).length;
  if (count('reps') >= Math.max(count('cardio'), count('stretch'))) return 'Strength';
  return count('cardio') >= count('stretch') ? 'Cardio' : 'Mobility';
}

/** Next step of a drop set: about 20% lighter, or fewer reps when there is no weight to remove. */
export function nextDrop({ reps, kg, seconds }: Part): Part {
  if (kg <= 0) return { reps: Math.max(1, Math.floor(reps * 0.7)), kg: 0, seconds };
  return { reps, kg: Math.max(0, Math.min(Math.round((kg * 0.8) / 2.5) * 2.5, kg - 2.5)), seconds };
}

/** Hard sets that a minute of cardio tires a muscle like. A rough guide: walking hardly does, and sprints do most. First match wins. */
const strains: [RegExp, number][] = [
  [/^walking|^aqua|kickboard/i, 0.005], [/sprint|shuttle|burpees/i, 0.12],
  [/running|jogging|runner|stair|step mill|rope|fan bike|high knees|butt kicks|jumping jacks/i, 0.04],
];
const strainOf = (name: string) => strains.find(([names]) => names.test(name))?.[1] ?? 0.02;

/** Training stress in "hard set" units. Each drop counts as half a set. */
function load(e: ExerciseLog): number {
  if (e.kind === 'cardio') return Math.min(e.sets.reduce((sum, s) => sum + s.parts[0].seconds / 60, 0) * strainOf(e.name), 8);
  const total = e.sets.reduce((sum, s) => {
    const timed = s.parts[0].seconds;
    return sum + (timed ? timed / 90 : 1 + 0.5 * (s.parts.length - 1));
  }, 0);
  return e.kind === 'reps' ? total : Math.min(total, 8) * 0.4;
}

function addLoad(into: Heat, e: ExerciseLog, scale = 1) {
  const l = load(e) * scale;
  if (!l) return;
  for (const m of e.primary) into[m] = (into[m] ?? 0) + l;
  for (const m of e.secondary) into[m] = (into[m] ?? 0) + l / 2;
}

/** Load to 0..1, levelling off as sets pile up. */
const toHeat = (loads: Heat): Heat =>
  Object.fromEntries(Object.entries(loads).map(([m, l]) => [m, 1 - Math.exp(-l / 4)]));

export type HeatFrame = { label: string; heat: Heat };
/** The least a worked muscle shows on the body map, so easy work can still be seen. */
const FAINT = 0.12;

/** Heat after each exercise in turn, for replaying a workout. */
export function heatFrames(exercises: ExerciseLog[]): HeatFrame[] {
  const loads: Heat = {};
  return exercises.filter((e) => e.sets.length).map((e) => {
    addLoad(loads, e);
    return { label: e.name, heat: Object.fromEntries(Object.entries(toHeat(loads)).map(([m, h]) => [m, Math.max(h, FAINT)])) };
  });
}

const HOUR = 3_600_000;

/** Typical hours to recover from a hard session. A rough guide: people vary. */
export const recoveryHours: Record<Muscle, number> = {
  chest: 48, 'upper-back': 60, 'lower-back': 72, quadriceps: 72, hamstring: 72, gluteal: 72, adductors: 48,
  deltoids: 48, trapezius: 48, biceps: 48, triceps: 48, calves: 36, abs: 24, forearm: 36, neck: 48,
};

export type Recovery = { muscle: Muscle; recovered: number; hoursLeft: number };

/** Stretching doesn't tire a muscle, so it needs no recovery and isn't a hard set. */
const tiring = (e: ExerciseLog) => e.kind !== 'stretch';

/**
 * How recovered each recently trained muscle is at a moment in time, most tired first. Lighter work needs less time, and
 * work as light as a walk needs none.
 */
export function recovery(sessions: Session[], at: number): Recovery[] {
  const tired: Partial<Record<Muscle, Recovery>> = {};
  for (const s of sessions) {
    const elapsed = (at - endOf(s)) / HOUR;
    if (elapsed >= 72) continue;
    const loads: Heat = {};
    for (const e of s.exercises) if (tiring(e)) addLoad(loads, e);
    const heat = toHeat(loads);
    for (const muscle of Object.keys(heat) as Muscle[]) {
      if (heat[muscle]! < 0.1) continue;
      const needed = recoveryHours[muscle] * Math.min(1, heat[muscle]! / 0.6);
      const hoursLeft = needed - Math.max(elapsed, 0);
      if (hoursLeft > (tired[muscle]?.hoursLeft ?? 0)) tired[muscle] = { muscle, hoursLeft, recovered: 1 - hoursLeft / needed };
    }
  }
  return Object.values(tired).sort((a, b) => b.hoursLeft - a.hoursLeft);
}

const DAY = 24 * HOUR;
const endOf = (s: Session) => s.startedAt + s.seconds * 1000;

/** Hard sets per muscle in workouts started from `from` up to `to`, to the nearest half. Sets that only help out count as half. */
export function setsByMuscle(sessions: Session[], from: number, to: number): Heat {
  const loads: Heat = {};
  for (const s of sessions) if (s.startedAt >= from && s.startedAt < to) for (const e of s.exercises) if (tiring(e)) addLoad(loads, e);
  return Object.fromEntries(Object.entries(loads).map(([m, n]) => [m, Math.round(n * 2) / 2]).filter(([, n]) => n));
}

export type MuscleStatus = Recovery & { /** Hard sets in the last 7 days. */ sets: number; /** Hours since it was last worked, or null if it never was. */ since: number | null };

/** Every muscle: how recovered it is, how much it did this week and how long ago that was. Most tired first. */
export function muscleStatus(sessions: Session[], at: number): MuscleStatus[] {
  const tired = new Map(recovery(sessions, at).map((r) => [r.muscle, r]));
  const sets = setsByMuscle(sessions, at - 7 * DAY, at + 1);
  const last: Heat = {};
  for (const s of sessions) {
    if (s.startedAt > at) continue;
    for (const e of s.exercises) if (e.sets.length) for (const m of [...e.primary, ...e.secondary]) last[m] = Math.max(last[m] ?? 0, endOf(s));
  }
  return (Object.keys(muscleNames) as Muscle[]).map((muscle) => ({
    ...(tired.get(muscle) ?? { muscle, recovered: 1, hoursLeft: 0 }),
    sets: sets[muscle] ?? 0, since: last[muscle] === undefined ? null : Math.max((at - last[muscle]) / HOUR, 0),
  })).sort((a, b) => b.hoursLeft - a.hoursLeft || (a.since ?? Infinity) - (b.since ?? Infinity) || 0);
}

export const fatigue = (list: Recovery[]): Heat => Object.fromEntries(list.map((r) => [r.muscle, 1 - r.recovered]));

/** The last session of the same routine, or with the same name if it had no routine. */
export const previousOf = (s: Session, history: Session[]) =>
  history.filter((h) => h.startedAt < s.startedAt && (s.planId ? h.planId === s.planId : !h.planId && h.title === s.title))
    .sort((a, b) => b.startedAt - a.startedAt)[0] as Session | undefined;

/** Average weight on the bar per rep, over weighted work only. */
export function averageKg(exercises: ExerciseLog[]) {
  const parts = exercises.flatMap((e) => e.sets.flatMap((s) => s.parts)).filter((p) => p.kg > 0);
  const reps = parts.reduce((n, p) => n + p.reps, 0);
  return reps ? parts.reduce((n, p) => n + p.reps * p.kg, 0) / reps : 0;
}

export const hottest = (heat: Heat, n = 3) =>
  (Object.entries(heat) as [Muscle, number][]).filter(([, h]) => h > 0.1).sort((a, b) => b[1] - a[1]).slice(0, n)
    .map(([m]) => muscleNames[m]);

export const setCount = (exercises: ExerciseLog[]) => exercises.reduce((n, e) => n + e.sets.length, 0);
export const liftedIn = (exercises: ExerciseLog[]) =>
  exercises.reduce((n, e) => n + e.sets.reduce((k, s) => k + s.parts.reduce((p, x) => p + x.reps * x.kg, 0), 0), 0);
export const volumeKg = (exercises: ExerciseLog[]) => Math.round(liftedIn(exercises));

export const dayKey = (t: number | Date) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Local midnights for the last n days, oldest first. */
export const lastDays = (n: number, from = new Date()) =>
  Array.from({ length: n }, (_, i) => new Date(from.getFullYear(), from.getMonth(), from.getDate() - (n - 1 - i)));

export function totalsByDay(sessions: Session[]) {
  const days: Record<string, { kcal: number; minutes: number }> = {};
  for (const s of sessions) {
    const d = (days[dayKey(s.startedAt)] ??= { kcal: 0, minutes: 0 });
    d.kcal += s.kcal;
    d.minutes += s.seconds / 60;
  }
  return days;
}

const monday = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));

/** Training days this week, Monday first, and how many weeks in a row reached the target. */
export function gymWeek(sessions: Session[], target: number, today = new Date()) {
  const trained = new Set(sessions.map((s) => dayKey(s.startedAt)));
  const start = monday(today);
  const week = (back: number) =>
    Array.from({ length: 7 }, (_, i) => trained.has(dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() - back * 7 + i))));
  const count = (days: boolean[]) => days.filter(Boolean).length;
  const days = week(0);
  const done = count(days);
  // This week adds to the streak once it's reached, and can't break it before it ends.
  let weeks = done >= target ? 1 : 0;
  for (let back = 1; count(week(back)) >= target; back++) weeks++;
  return { days, done, weeks, today: (today.getDay() + 6) % 7 };
}

/** Estimated one-rep max (Epley). Unreliable past about 12 reps, so longer sets are ignored. */
export const oneRepMax = (p: Part) => (p.kg > 0 && p.reps > 0 && p.reps <= 12 ? p.kg * (p.reps === 1 ? 1 : 1 + p.reps / 30) : 0);

export type Best = { name: string; kg: number; reps: number; max: number };

/** The strongest set for each weighted exercise, strongest first. */
export function personalBests(sessions: Session[]): Best[] {
  const bests = new Map<string, Best>();
  for (const e of sessions.flatMap((s) => s.exercises)) {
    for (const p of e.sets.flatMap((s) => s.parts)) {
      const max = oneRepMax(p);
      if (max > (bests.get(e.name)?.max ?? 0)) bests.set(e.name, { name: e.name, kg: p.kg, reps: p.reps, max });
    }
  }
  return [...bests.values()].sort((a, b) => b.max - a.max);
}

/** The option whose muscles are most recovered. Ties keep the given order. */
export function freshest<R>(options: R[], musclesOf: (r: R) => Muscle[], tired: Recovery[]): { pick: R; ready: boolean } {
  const fatigueOf = fatigue(tired);
  const scored = options.map((pick) => {
    const muscles = musclesOf(pick);
    return { pick, tired: muscles.reduce((n, m) => n + (fatigueOf[m] ?? 0), 0) / Math.max(muscles.length, 1) };
  });
  const best = scored.reduce((a, b) => (b.tired < a.tired - 0.01 ? b : a));
  return { pick: best.pick, ready: best.tired < 0.2 };
}
