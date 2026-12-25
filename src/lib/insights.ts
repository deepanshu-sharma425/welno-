// The numbers on the Home dashboard. Pure, so they can be tested in Node.
import { dayKey, muscleNames, recovery, volumeKg, type Goal, type Muscle, type Session } from './training.ts';

const DAY = 86_400_000;

type Totals = { kcal: number; minutes: number; volume: number; workouts: number };
/** `now` against the same stretch of last week, so a Tuesday is never compared with a whole week. */
export type Compared = { now: number; before: number };

const sum = (sessions: Session[]): Totals => sessions.reduce((t, s) => ({
  kcal: t.kcal + s.kcal, minutes: t.minutes + s.seconds / 60, volume: t.volume + volumeKg(s.exercises), workouts: t.workouts + 1,
}), { kcal: 0, minutes: 0, volume: 0, workouts: 0 });

export function weekSoFar(sessions: Session[], at: number) {
  const d = new Date(at);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  const lastStart = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 7).getTime();
  const lastEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7, d.getHours(), d.getMinutes()).getTime();
  const now = sum(sessions.filter((s) => s.startedAt >= start.getTime() && s.startedAt <= at));
  const before = sum(sessions.filter((s) => s.startedAt >= lastStart && s.startedAt <= lastEnd));
  const pair = (key: keyof Totals): Compared => ({ now: now[key], before: before[key] });
  return { kcal: pair('kcal'), minutes: pair('minutes'), volume: pair('volume'), workouts: pair('workouts') };
}

/** Percent change, or null when there is nothing to compare with. */
export const change = ({ now, before }: Compared) => (before > 0 ? Math.round((now / before - 1) * 100) : null);

export type WeightTarget = { kg: number; /** Weight when the target was set. */ from: number };
type Weights = Record<string, number>;
const noon = (day: string) => new Date(`${day}T12:00`).getTime();
const midnight = (at: number, daysAgo: number) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysAgo);
};
const average = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export type WeekAverage = { kg: number; /** Weigh-ins behind the average. */ count: number; /** Midday of the week's last day. */ at: number };
/** Average weight of each 7 days, counted back from today, oldest first. Weeks without a weigh-in are left out. */
export function weeklyAverages(weights: Weights, at: number, weeks = 13): WeekAverage[] {
  return Array.from({ length: weeks }, (_, i) => weeks - 1 - i).flatMap((back) => {
    const [first, last] = [dayKey(midnight(at, back * 7 + 6)), dayKey(midnight(at, back * 7))];
    const days = Object.keys(weights).filter((d) => d >= first && d <= last);
    return days.length ? [{ kg: average(days.map((d) => weights[d])), count: days.length, at: noon(last) }] : [];
  });
}

export type WeighIn = { day: string; at: number; kg: number; /** Since the weigh-in before it, or null for the first. */ change: number | null };
export type WeighInMonth = { at: number; average: number; data: WeighIn[] };
/** Every weigh-in, newest first, grouped by month. */
export function weighInsByMonth(weights: Weights): WeighInMonth[] {
  const months = new Map<string, WeighIn[]>();
  let before: number | null = null;
  for (const day of Object.keys(weights).sort()) {
    const kg = weights[day];
    const month = months.get(day.slice(0, 7)) ?? [];
    month.push({ day, at: noon(day), kg, change: before === null ? null : kg - before });
    months.set(day.slice(0, 7), month);
    before = kg;
  }
  return [...months.values()].reverse().map((list) => ({ at: list[0].at, average: average(list.map((w) => w.kg)), data: list.reverse() }));
}

/** Progress towards a target weight, and the recent pace. */
export function weightPlan(weights: Weights, kg: number, target: WeightTarget | null, at: number) {
  const days = Object.keys(weights).filter((d) => d >= dayKey(at - 28 * DAY) && d <= dayKey(at)).sort();
  const times = days.map((d) => noon(d) / DAY);
  // Weight swings from day to day, so a pace needs at least a week behind it, and uses every weigh-in rather than just the ends.
  let perWeek: number | null = null;
  if (days.length > 1 && times[times.length - 1] - times[0] >= 7) {
    const [meanTime, meanKg] = [average(times), average(days.map((d) => weights[d]))];
    const slope = times.reduce((n, t, i) => n + (t - meanTime) * (weights[days[i]] - meanKg), 0) / times.reduce((n, t) => n + (t - meanTime) ** 2, 0);
    perWeek = Math.round(slope * 7 * 1000) / 1000;
  }
  const tooFast = perWeek !== null && perWeek < -kg * 0.01;
  if (!target) return { perWeek, tooFast, left: null, progress: 0, reached: false, weeks: null };
  const total = target.kg - target.from;
  const left = target.kg - kg;
  const reached = total <= 0 ? kg <= target.kg : kg >= target.kg;
  const progress = reached ? 1 : Math.min(Math.max((kg - target.from) / total, 0), 1);
  const closing = perWeek !== null && Math.abs(perWeek) >= 0.05 && Math.sign(perWeek) === Math.sign(left);
  return { perWeek, tooFast, left: Math.abs(left), progress, reached, weeks: !reached && closing ? Math.ceil(left / perWeek!) : null };
}

/** Fewer weigh-ins than this in a week can't be told apart from day-to-day swings. */
const ENOUGH = 3;
/**
 * The average someone is stuck at, or null. Compares the last 7 days with the 7 before and calls it a plateau when
 * they differ by less than a quarter of a percent of body weight. Only for people who are losing weight on purpose
 * and have room to: `lowest` is the bottom of the usual range for their height.
 */
export function plateau(weights: Weights, at: number, { losing, lowest }: { losing: boolean; lowest: number }): number | null {
  if (!losing) return null;
  const [before, now] = weeklyAverages(weights, at, 2);
  if (!before || !now || before.count < ENOUGH || now.count < ENOUGH || now.kg <= lowest) return null;
  return Math.abs(now.kg - before.kg) < now.kg * 0.0025 ? now.kg : null;
}
/** What to do about a plateau: move more first, and only then eat less. `steps` are recent full days, if known. */
export function plateauAdvice(steps: number[]) {
  const walked = steps.filter((n) => n > 0);
  const usual = walked.length >= 3 ? average(walked) : null;
  const aim = usual === null ? '' : `, so around ${(Math.round((usual + 2000) / 500) * 500).toLocaleString('en')}`;
  return `Before you eat less, try about 2,000 more steps a day${aim}. If it’s still flat in two weeks, cut about 150 kcal a day.`;
}
/** Whether someone wants to weigh less: their target says so, or their goal does when they have no target. */
export const wantsLess = (kg: number, target: WeightTarget | null, goal: Goal) => (target ? target.kg < target.from && kg > target.kg : goal === 'Lose fat');

const big: Muscle[] = ['chest', 'upper-back', 'quadriceps', 'hamstring', 'gluteal', 'deltoids'];

/** Up to two things worth knowing, most useful first. */
export function highlights(sessions: Session[], at: number): string[] {
  if (!sessions.length) return [];
  const list: string[] = [];
  const idle = Math.floor((at - sessions[0].startedAt) / DAY);
  if (idle >= 4) list.push(`It’s been ${idle} days since your last workout. A short one is enough to get going again.`);

  const tired = recovery(sessions, at).filter((r) => r.recovered < 0.5);
  if (tired.length >= 5) list.push('A lot of muscles are still recovering, so a rest day would do you good.');

  const lastTrained = new Map<Muscle, number>();
  for (const s of sessions) for (const e of s.exercises) if (e.sets.length) for (const m of e.primary) if (!lastTrained.has(m)) lastTrained.set(m, s.startedAt);
  // Only muscles trained before: never having trained one may be a choice.
  const missed = big.filter((m) => lastTrained.has(m)).map((m) => ({ m, days: Math.floor((at - lastTrained.get(m)!) / DAY) }))
    .filter(({ days }) => days >= 8).sort((a, b) => b.days - a.days)[0];
  if (missed && idle < 4) list.push(`${muscleNames[missed.m]} hasn’t been trained for ${missed.days} days.`);

  const week = weekSoFar(sessions, at);
  const more = change(week.volume);
  if (more !== null && more >= 10) list.push(`You’ve lifted ${more}% more than by this time last week.`);
  return list.slice(0, 2);
}
