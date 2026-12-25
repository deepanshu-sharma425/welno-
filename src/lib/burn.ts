// What someone really burns in a day, from what they ate and how their weight moved. Pure, so it can be tested in Node.
import { total, type FoodEntry } from './nutrition.ts';
import { dayKey } from './training.ts';

/** Energy in a kilo of body weight gained or lost. */
export const KCAL_PER_KG = 7700;
/** Long enough to see past water weight, short enough to follow a change in habits. */
const WINDOW = 28;
const SPAN = 14;
const WEIGH_INS = 5;
/** Share of the days between the weigh-ins that need food logged. */
const COVERED = 0.7;
/** Everyday swings in weight, in kg. Fewer weigh-ins can look tidier than they are, so the error never assumes less. */
const SWING = 0.4;

const DAY = 86_400_000;
/** Days since 1970 in the calendar, so clock changes can't shift one. */
const numberOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
};

/** A day's list is replaced whenever it changes, so only days that did are added up again. */
const eatenIn = new WeakMap<FoodEntry[], number>();
/** Calories eaten on each day that has food logged. */
export function intakeByDay(food: Record<string, FoodEntry[]>): Record<string, number> {
  const intake: Record<string, number> = {};
  for (const [day, entries] of Object.entries(food)) {
    if (!entries.length) continue;
    let kcal = eatenIn.get(entries);
    if (kcal === undefined) eatenIn.set(entries, (kcal = total(entries).kcal));
    intake[day] = kcal;
  }
  return intake;
}

export type Burn = {
  /** Calories burned in a day, everything included. */
  kcal: number;
  /** Likely error either way. */
  give: number;
  eaten: number;
  /** Change in weight per day, in kg, from the trend through every weigh-in. */
  slope: number;
  /** Days between the first and last weigh-in. */
  days: number;
  foodDays: number;
  /** Days left out because so little was logged that meals must be missing. */
  partial: number;
  /** Set when the answer can't be right, which means the logs have gaps or a mistyped weight. */
  odd: 'low' | 'high' | null;
};
type Count = { have: number; need: number };
/** How far along the logs are, before there is enough to go on. */
export type Missing = { days: Count; weighIns: Count; foodDays: Count };

/**
 * Energy balance: average eaten, plus the weight lost turned back into calories and spread over the days.
 * The loss comes from a trend line rather than two weigh-ins, because one salty dinner can move the scale by a kilo.
 */
export function measureBurn(intake: Record<string, number>, weights: Record<string, number>, resting: number, at: number): { burn: Burn } | { missing: Missing } {
  const today = numberOf(dayKey(at));
  // Day keys sort like dates, so most of a long log can be skipped without reading its dates.
  const oldest = new Date((today - WINDOW) * DAY).toISOString().slice(0, 10);
  const recent = (days: Record<string, number>, to: number) => Object.keys(days).filter((key) => key >= oldest)
    .map((key) => ({ day: numberOf(key), value: days[key] })).filter(({ day }) => day <= to).sort((a, b) => a.day - b.day);
  // Today isn't over, so its food doesn't count yet. This morning's weight does.
  const logged = recent(intake, today - 1);
  const isFull = ({ value }: { value: number }) => value >= resting / 2;
  const start = logged.find(isFull)?.day ?? today;
  const scale = recent(weights, today).filter(({ day }) => day >= start);
  const [first, last] = [scale[0]?.day ?? today, scale.at(-1)?.day ?? today];
  const days = last - first;
  const between = logged.filter(({ day }) => day >= first && day < last);
  const full = between.filter(isFull);
  const needed = Math.ceil(Math.max(days, SPAN) * COVERED);
  if (days < SPAN || scale.length < WEIGH_INS || full.length < needed) {
    // Before the first weigh-in no day counts as between two, but its food will.
    const eatenOn = scale.length > 1 ? full : logged.filter(isFull);
    return { missing: { days: { have: days, need: SPAN }, weighIns: { have: scale.length, need: WEIGH_INS }, foodDays: { have: eatenOn.length, need: needed } } };
  }

  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const [midDay, midKg] = [mean(scale.map((s) => s.day)), mean(scale.map((s) => s.value))];
  const spread = scale.reduce((n, s) => n + (s.day - midDay) ** 2, 0);
  const slope = scale.reduce((n, s) => n + (s.day - midDay) * (s.value - midKg), 0) / spread;
  const eaten = mean(full.map((f) => f.value));
  const kcal = eaten - slope * KCAL_PER_KG;

  const off = Math.sqrt(scale.reduce((n, s) => n + (s.value - midKg - slope * (s.day - midDay)) ** 2, 0) / (scale.length - 2));
  const slopeError = (Math.max(off, SWING) / Math.sqrt(spread)) * KCAL_PER_KG;
  // Days without food are assumed to be like the others, which adds doubt the more of them there are.
  const vary = Math.sqrt(full.reduce((n, f) => n + (f.value - eaten) ** 2, 0) / Math.max(full.length - 1, 1));
  const eatenError = (vary / Math.sqrt(full.length)) * Math.sqrt(1 - full.length / days);
  return {
    burn: {
      kcal, give: 1.65 * Math.hypot(slopeError, eatenError), eaten, slope, days, foodDays: full.length, partial: between.length - full.length,
      odd: kcal < resting ? 'low' : kcal > resting * 3 ? 'high' : null,
    },
  };
}

/** The same sum at the end of each of the last weeks, oldest first. Weeks without enough logged are left out. */
export function burnHistory(intake: Record<string, number>, weights: Record<string, number>, resting: number, at: number, weeks = 12) {
  const d = new Date(at);
  return Array.from({ length: weeks }, (_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - (weeks - 1 - i) * 7, 12).getTime()).flatMap((then) => {
    const result = measureBurn(intake, weights, resting, then);
    return 'burn' in result && !result.burn.odd ? [{ at: then, value: result.burn.kcal }] : [];
  });
}
