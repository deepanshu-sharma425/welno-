// Numbers behind the 3D progress models. Pure, so they can be tested in Node.
import { timesDone } from './records.ts';
import { setsByMuscle, volumeKg, type Heat, type Session } from './training.ts';

/** In studies of muscle growth, ten or more hard sets a week beat fewer, so a muscle is fully lit there. */
export const FULL_WEEK = 10;

export type Week = { /** Local midnight of its first day, a Monday. */ from: number; sets: Heat; total: number };
const monday = (at: number, back: number) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) - back * 7).getTime();
};

/** Hard sets per muscle for each week up to this one, oldest first. Starts at the first workout, at most a year back. */
export function weeksOfSets(sessions: Session[], at: number, most = 52): Week[] {
  const first = sessions.reduce((n, s) => Math.min(n, s.startedAt), at);
  const weeks: Week[] = [];
  for (let back = 0; back < most; back++) {
    const from = monday(at, back);
    weeks.push({
      from, sets: setsByMuscle(sessions, from, monday(at, back - 1)),
      total: sessions.reduce((n, s) => n + (s.startedAt >= from && s.startedAt < monday(at, back - 1) ? s.exercises.reduce((k, e) => k + e.sets.length, 0) : 0), 0),
    });
    if (from <= first) break;
  }
  return weeks.reverse();
}

export type Lift = { at: number; kg: number; reps: number };
/** The heaviest set each time an exercise was done with weight, oldest first. */
export const topSets = (name: string, sessions: Session[]): Lift[] =>
  timesDone(name, sessions).flatMap(({ log, at }) => {
    const best = log.sets.flatMap((s) => s.parts).reduce<Lift | null>((top, p) =>
      (p.kg > 0 && p.reps > 0 && (!top || p.kg > top.kg || (p.kg === top.kg && p.reps > top.reps)) ? { at, kg: p.kg, reps: p.reps } : top), null);
    return best ? [best] : [];
  }).sort((a, b) => a.at - b.at);

export const liftedEver = (sessions: Session[]) => sessions.reduce((n, s) => n + volumeKg(s.exercises), 0);
