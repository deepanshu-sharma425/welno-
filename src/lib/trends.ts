// The graphs on the Stats screen. Pure, so they can be tested in Node.
import { dayKey, liftedIn, oneRepMax, type Session } from './training.ts';

/** How far back a graph goes, in weeks. */
export const ranges = { '1M': 5, '3M': 13, '6M': 26, '1Y': 52 } as const;
export type Range = keyof typeof ranges;
export const rangeText: Record<Range, string> = { '1M': 'a month', '3M': 'three months', '6M': 'six months', '1Y': 'a year' };

const DAY = 86_400_000;
/** Local midnight of a Monday, `back` weeks before the one `at` is in. */
const monday = (at: number, back: number) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) - back * 7).getTime();
};
/** Midday of the Sunday that ends the week starting at `from`. */
const sunday = (from: number) => {
  const d = new Date(from);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6, 12).getTime();
};

export type WeekTotal = { /** Midday of its Sunday. */ at: number; kcal: number; minutes: number; volume: number };
/**
 * Workout totals for each finished week, oldest first, and for the week under way, which is kept apart because half a week
 * always looks like a drop. Starts at the first workout, so the weeks before someone joined aren't shown as zeros.
 */
export function weekTotals(sessions: Session[], at: number, weeks: number): { full: WeekTotal[]; now: WeekTotal } {
  const starts = Array.from({ length: weeks + 1 }, (_, i) => monday(at, weeks - i));
  const totals = starts.map((from): WeekTotal => ({ at: sunday(from), kcal: 0, minutes: 0, volume: 0 }));
  let first = weeks;
  for (const s of sessions) {
    if (s.startedAt > at) continue;
    const i = starts.findLastIndex((from) => s.startedAt >= from);
    first = Math.min(first, Math.max(i, 0));
    if (i < 0) continue;
    totals[i].kcal += s.kcal;
    totals[i].minutes += s.seconds / 60;
    totals[i].volume += liftedIn(s.exercises);
  }
  return { full: totals.slice(first, weeks), now: totals[weeks] };
}

export type Mover = { name: string; /** Estimated one-rep max at the start and now, in kg. */ from: number; to: number; percent: number };
export type Strength = { points: { at: number; value: number }[]; /** Most improved first. */ lifts: Mover[] };

/** A light day isn't a weaker body, so strength is the best of the four weeks up to the last time a lift was done. */
const RECENT = 28 * DAY;

/**
 * How much stronger someone is than at the start of the range, in percent, week by week. It is the average change in estimated
 * one-rep max over every lift done on more than one day. A lift that is new joins at the average so far, so it never moves the
 * line by itself.
 */
export function strengthTrend(sessions: Session[], at: number, weeks: number): Strength {
  const history = new Map<string, { at: number; max: number }[]>();
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    if (s.startedAt > at) continue;
    for (const e of s.exercises) {
      const max = e.sets.reduce((n, x) => x.parts.reduce((k, p) => Math.max(k, oneRepMax(p)), n), 0);
      if (!max) continue;
      const list = history.get(e.name);
      if (list) list.push({ at: s.startedAt, max });
      else history.set(e.name, [{ at: s.startedAt, max }]);
    }
  }
  const kept = [...history].filter(([, list]) => dayKey(list[0].at) !== dayKey(list[list.length - 1].at));
  const strengthAt = (list: { at: number; max: number }[], end: number) => {
    const last = list.findLast((x) => x.at <= end);
    return last ? list.reduce((n, x) => (x.at <= last.at && x.at > last.at - RECENT ? Math.max(n, x.max) : n), 0) : null;
  };

  const joined = new Map<string, { from: number; base: number; to: number }>();
  const points: Strength['points'] = [];
  let level = 0; // Average of the logs, so +10% and −10% cancel out.
  for (let back = weeks - 1; back >= 0; back--) {
    const end = Math.min(monday(at, back - 1) - 1, at);
    const fresh: { name: string; now: number }[] = [];
    for (const [name, list] of kept) {
      const now = strengthAt(list, end);
      if (now === null) continue;
      const known = joined.get(name);
      if (known) known.to = now;
      else fresh.push({ name, now });
    }
    if (joined.size) level = [...joined.values()].reduce((n, l) => n + Math.log(l.to / l.base), 0) / joined.size;
    for (const { name, now } of fresh) joined.set(name, { from: now, base: now / Math.exp(level), to: now });
    if (joined.size) points.push({ at: Math.min(sunday(monday(at, back)), at), value: (Math.exp(level) - 1) * 100 });
  }
  const lifts = [...joined].map(([name, { from, to }]) => ({ name, from, to, percent: (to / from - 1) * 100 }))
    .sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name));
  return { points, lifts };
}
