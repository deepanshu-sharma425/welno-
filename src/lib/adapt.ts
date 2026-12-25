// Turns how each muscle felt into next week's number of sets. Pure, so it can be tested in Node.
import type { ExerciseLog, Feedback, Muscle, Rating, Session } from './training.ts';

const DAY = 86_400_000;
/** After a gap this long, start from the routine again. */
const BREAK = 21 * DAY;
const MOST_SETS = 6;
/** Sets for one muscle in one workout. More than this adds a lot of tiredness for little extra. */
const MOST_FOR_MUSCLE = 10;

/** One set more, one fewer, or the same. Recovery comes first: a muscle that is still sore never gets more. */
export function setChange({ pump, work, sore }: Rating = {}): -1 | 0 | 1 {
  if (work === 'Too much') return -1;
  if (sore === 'Still sore') return work === 'Too little' ? 0 : -1;
  if (sore === 'Just healed') return 0;
  return work === 'Too little' || (work === 'Just right' && pump === 'Low') ? 1 : 0;
}

/** The muscle an exercise is mostly for. Only lifting is rated: a stretch or a run has no sets to add. */
export const mainMuscle = (e: Pick<ExerciseLog, 'kind' | 'primary'>): Muscle | null => (e.kind === 'reps' ? (e.primary[0] ?? null) : null);

/** Muscles trained in a workout, in order. */
export const trained = (exercises: ExerciseLog[]): Muscle[] =>
  [...new Set(exercises.flatMap((e) => (e.sets.length ? (mainMuscle(e) ?? []) : [])))];

const finished = (e: ExerciseLog) => e.sets.length >= e.target.sets;
export const isRated = (r?: Rating) => r?.pump !== undefined && r.work !== undefined;

/** The muscle to ask about now: every exercise for it is done and it hasn't been rated. */
export const toRate = (exercises: ExerciseLog[], feedback: Feedback = {}): Muscle | null =>
  trained(exercises).find((m) => !isRated(feedback[m]) && exercises.every((e) => mainMuscle(e) !== m || finished(e))) ?? null;

/** Whether soreness from last time is worth asking about. Older than ten days, nobody remembers. */
export const recentlyTrained = (muscle: Muscle, sessions: Session[], now: number) =>
  sessions.some((s) => now - s.startedAt < 10 * DAY && now - s.startedAt > DAY / 2 && trained(s.exercises).includes(muscle));

export type Change = { muscle: Muscle; by: -1 | 1; exercise: string };
type Item = { name: string; sets: number; planned?: number };

/**
 * A routine with the sets that ratings have earned or cost it. Each week builds on the last, until the routine is
 * edited or there's a long break.
 */
export function adapt<I extends Item>(items: I[], planId: string, sessions: Session[], now: number): { items: I[]; changes: Change[] } {
  const last = sessions.find((s) => s.planId === planId);
  if (!last || now - last.startedAt > BREAK) return { items, changes: [] };
  const logs = new Map(last.exercises.map((e) => [e.name, e]));
  const next = items.map((i) => {
    const target = logs.get(i.name)?.target;
    // A different number in the routine means it was edited since, and the person's own choice wins.
    return target && (target.planned ?? target.sets) === i.sets ? { ...i, sets: target.sets, planned: i.sets } : { ...i, planned: i.sets };
  });

  const changes: Change[] = [];
  for (const muscle of trained(last.exercises)) {
    const by = setChange(last.feedback?.[muscle]);
    const own = next.filter((i) => logs.has(i.name) && mainMuscle(logs.get(i.name)!) === muscle);
    if (!by || !own.length) continue;
    const total = own.reduce((n, i) => n + i.sets, 0);
    // Not finishing what was planned is no reason to plan more.
    if (by > 0 && (total >= MOST_FOR_MUSCLE || !own.every((i) => finished(logs.get(i.name)!)))) continue;
    const able = own.filter((i) => (by > 0 ? i.sets < MOST_SETS : i.sets > 1));
    if (!able.length) continue;
    const pick = able.reduce((a, b) => (by > 0 ? (b.sets < a.sets ? b : a) : b.sets >= a.sets ? b : a));
    pick.sets += by;
    changes.push({ muscle, by, exercise: pick.name });
  }
  return { items: next, changes };
}

/** What the latest rating of a muscle asks for, whichever workout it came from. */
export function latestChange(muscle: Muscle, sessions: Session[], now: number) {
  const s = sessions.find((x) => now - x.startedAt <= BREAK && x.feedback?.[muscle]);
  return setChange(s?.feedback?.[muscle]);
}
