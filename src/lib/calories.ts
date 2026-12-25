// Energy estimates. Pure, so they can be tested in Node.
// MET values come from the 2024 Adult Compendium of Physical Activities (pacompendium.com). One MET is resting.
import { moveOf, repWork } from './moves.ts';
import { dayKey, restFor, type Exertion, type Goal, type Part, type Session } from './training.ts';

export type Sex = 'Female' | 'Male';
export type Person = { kg: number; cm: number; /** Birth year. */ born: number | null; sex: Sex | null };
type Body = Pick<Person, 'kg' | 'cm'>;

export const ageOf = (born: number | null, year = new Date().getFullYear()) => (born === null ? null : year - born);
/** The birth year to keep for an age, so it stays right as years pass. Null when the age isn't one the app is for. */
export const bornFor = (age: number, year = new Date().getFullYear()) => (Number.isInteger(age) && age >= 13 && age <= 99 ? year - age : null);
/** Weight-loss maths and BMI ranges are made for adults. */
export const isMinor = (born: number | null, year?: number) => (ageOf(born, year) ?? 18) < 18;

/** Energy used at rest, per day. Mifflin-St Jeor when age is known, otherwise the standard 1 MET. */
export function restingKcal({ kg, cm, born, sex }: Person, year?: number) {
  const age = ageOf(born, year);
  if (age === null) return kg * 25.2;
  // Without a sex, use the midpoint of the two formulas.
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'Male' ? 5 : sex === 'Female' ? -161 : -78);
}

type Range = readonly [easy: number, hard: number];
/** First match wins. Each range runs from a very easy effort to an all-out one. */
const cardio: [RegExp, Range][] = [
  [/walking, (treadmill|outdoor)/i, [3, 5.5]], [/jogging, treadmill/i, [6.5, 8.5]], [/trail running/i, [6, 9.3]],
  [/hill sprints/i, [8, 13.3]], [/^sprints/i, [8, 12.5]], [/assault runner/i, [6.5, 12]], [/shuttle/i, [9, 12]], [/running/i, [7.8, 11.8]],
  [/recumbent/i, [3.5, 6.8]], [/fan bike/i, [6, 10.8]], [/bicycling, stationary/i, [4, 8.8]], [/bicycling/i, [5.8, 10]],
  [/elliptical/i, [4, 9]], [/rowing, stationary/i, [5, 8.5]], [/rowing/i, [3.5, 8]], [/stair|step mill/i, [6.8, 10.5]],
  [/rope jumping/i, [8.3, 12.3]], [/skating/i, [7, 9.8]], [/hiking/i, [5.3, 7.8]], [/rucking/i, [4.5, 7]],
  [/butterfly/i, [10, 13.8]], [/breaststroke/i, [5.3, 10.3]], [/backstroke/i, [4.8, 9.5]], [/kickboard/i, [5.3, 8]], [/swimming/i, [5.8, 9.8]],
  [/aqua/i, [5.3, 9.8]], [/burpees/i, [7.5, 11]], [/jumping jacks|high knees|butt kicks/i, [5, 8]], [/boxing/i, [5.8, 9.3]], [/prowler/i, [7, 11]],
];
const explosive = /jump|hop\b|hops|bound|swing|battling|sled|tire flip|slam|throw|sprint|mountain climbers|burpee|snatch|clean|jerk|thruster/i;
const heavy = /squat|deadlift|lunge|step.?up|leg press|yoke|farmer|carry|good morning|hip thrust|atlas|log lift/i;

/** What cardio, stretching and holds cost, from the easiest effort to the hardest. */
export function metRange(e: Exertion): Range {
  if (e.kind === 'stretch') return [2.3, 2.3];
  if (e.kind === 'cardio') return cardio.find(([name]) => name.test(e.name))?.[1] ?? [4, 8];
  if (explosive.test(e.name)) return [4.5, 7.5];
  if (heavy.test(e.name)) return [4, 6];
  if (e.primary.includes('abs')) return [2.8, 3.8];
  return e.secondary.length > 0 ? [3.5, 6] : [2.8, 4];
}
const metAt = ([easy, hard]: Range, effort: number) => easy + (hard - easy) * Math.min(Math.max((effort - 2) / 8, 0), 1);

/** Calories above resting for some seconds at a number of METs. A heavier body burns more in step with its weight. */
const above = (met: number, kg: number, seconds: number) => (((met - 1) * 3.5 * kg) / 200) * (seconds / 60);

type Points = readonly (readonly [kmh: number, met: number])[];
/** Level ground, from the Compendium's treadmill walking and flat running entries, at the middle of each speed range. */
const walking: Points = [[1.6, 2.3], [2.5, 2.8], [3.5, 3], [4.4, 3.5], [5.2, 3.8], [6, 4.8], [6.8, 5.8], [7.6, 6.8], [8.5, 8.3]];
const running: Points = [[6.6, 6.5], [7.3, 7.8], [8.2, 8.5], [16.1, 14.8], [17.7, 16.8], [19.3, 18.5], [20.9, 19.8]];
function between(points: Points, kmh: number) {
  const next = points.findIndex(([speed]) => speed >= kmh);
  if (next === 0) return points[0][1];
  if (next < 0) return points[points.length - 1][1];
  const [[s0, m0], [s1, m1]] = [points[next - 1], points[next]];
  return m0 + ((m1 - m0) * (kmh - s0)) / (s1 - s0);
}
/** Walking or running where the speed can be logged. */
export const hasPace = (e: Pick<Exertion, 'name' | 'kind'>) => e.kind === 'cardio' && /^(walking|running|jogging|trail)/i.test(e.name);
export const hasIncline = (name: string) => /treadmill/i.test(name);
/** Speed in km/h, or 0 when no distance was logged. */
export const speedOf = (p: Part) => (p.km && p.seconds ? (p.km * 3600) / p.seconds : 0);
/** METs at a speed. Climbing adds 1.8 ml of oxygen per kg for each metre up when walking and 0.9 when running (ACSM). */
export function paceMet(kmh: number, incline = 0, walker = false) {
  const walks = kmh < 6.4 || (walker && kmh < 8);
  return between(walks ? walking : running, kmh) + ((walks ? 1.8 : 0.9) * (kmh * 1000) / 60 * (incline / 100)) / 3.5;
}

const REP = 3.5; // Seconds to lift and lower once.
const SETUP = 30; // Seconds to change plates or get into place, beyond the planned rest.
/**
 * Share of the energy used that ends up lifting the weight, fitted to 38 sets measured by Scott et al. (2014), counting the
 * body as well as the bar. It covers the whole cost of a set, including the heavy breathing after it.
 */
const EFFICIENCY = 0.112;
const SMALL_EFFICIENCY = 0.065;
/** Light effort for every rep, so work without a known weight, such as with bands, still counts for something. */
const LEAST = 2.8;
/** Standing about, walking to the next machine and changing plates between sets. */
const RESTING = 1.8;

/** Calories for one set. The sets that were measured felt somewhat hard, about 6 out of 10, and closer to failure costs more. */
function setKcal(e: Exertion, { reps, kg }: Part, effort: number, person: Body) {
  const work = repWork(e, kg, person) * reps;
  const kcal = work / (moveOf(e).small ? SMALL_EFFICIENCY : EFFICIENCY) / 4184;
  return Math.max(kcal, above(LEAST, person.kg, reps * REP)) * (0.85 + 0.025 * effort);
}

/**
 * Active calories: what the workout used on top of resting. Lifting is the work of moving the weight and the body, plus being
 * on your feet between sets. Sets and timed work decide how long counted, so a timer left running adds nothing, and sets
 * typed in quickly still count for the work they were.
 */
export function activeKcal(s: Pick<Session, 'exercises' | 'seconds' | 'effort' | 'goal'>, person: Body): number {
  const goal = s.goal ?? 'Build muscle';
  let kcal = 0;
  /** Seconds of work, and of the usual rest after it. */
  let worked = 0;
  let rests = 0;
  for (const e of s.exercises) {
    for (const p of e.sets.flatMap((x) => x.parts)) {
      if (p.seconds) {
        const kmh = hasPace(e) ? speedOf(p) : 0;
        kcal += above(kmh ? paceMet(kmh, p.incline, /^walking/i.test(e.name)) : metAt(metRange(e), s.effort), person.kg, p.seconds);
      } else if (p.reps) kcal += setKcal(e, p, s.effort, person);
      worked += p.seconds || p.reps * REP;
    }
    if (e.kind === 'reps') rests += e.sets.length * (restFor(e, goal) + SETUP);
  }
  return Math.round(kcal + above(RESTING, person.kg, Math.min(Math.max(s.seconds - worked, 0), rests)));
}

/** What a routine should burn if every planned set is done at a fairly hard effort. */
export const plannedKcal = (exercises: Session['exercises'], goal: Goal, person: Body) =>
  activeKcal({
    goal, effort: 7, seconds: Infinity,
    exercises: exercises.map((e) => ({ ...e, sets: Array.from({ length: e.target.sets }, () => ({ parts: [e.target] })) })),
  }, person);

/** The weight on or before a day, from the weigh-ins, so old workouts use what someone weighed then. */
export function weightOn(weights: Record<string, number>, day: string, fallback: number) {
  let [before, earliest] = ['', ''];
  for (const d of Object.keys(weights)) {
    if (d <= day && d > before) before = d;
    if (!earliest || d < earliest) earliest = d;
  }
  const known = before || earliest;
  return known ? weights[known] : fallback;
}

/** A day's workout goal: about what one full lifting session burns at this weight. */
export const workoutGoal = (kg: number) => Math.round((kg * 2) / 10) * 10;

/** Steps a phone would have counted during workouts done on foot, so they aren't counted twice. */
export function stepsInWorkout(s: Pick<Session, 'exercises'>) {
  return s.exercises.reduce((n, e) => {
    const cadence = /walking|hiking|rucking/i.test(e.name) && !/running/i.test(e.name) ? 105 : /running|jogging|sprint|runner|shuttle/i.test(e.name) ? 160 : 0;
    return n + (e.kind === 'cardio' && cadence ? (e.sets.flatMap((x) => x.parts).reduce((t, p) => t + p.seconds, 0) / 60) * cadence : 0);
  }, 0);
}

/**
 * Walking on level ground above resting, per kg of body weight and km: 0.50 kcal by ACSM's equation, 0.54 by Pandolf's and 0.58
 * by the Compendium at an everyday pace. This is the middle one. A step is about 0.414 of height.
 */
const WALK = 0.54;
export const stepsKm = (steps: number, cm: number) => (Math.max(steps, 0) * 0.414 * cm) / 100_000;
export const walkingKcal = (steps: number, { kg, cm }: Body) => Math.round(stepsKm(steps, cm) * kg * WALK);
/** Calories from each day's walking, at what someone weighed that day. Steps in a logged walk or run are already in that workout. */
export function walkingByDay(steps: Record<string, number>, sessions: Session[], { weights, kg, cm }: Body & { weights: Record<string, number> }): Record<string, number> {
  const logged: Record<string, number> = {};
  for (const s of sessions) {
    const day = dayKey(s.startedAt);
    if (steps[day]) logged[day] = (logged[day] ?? 0) + stepsInWorkout(s);
  }
  return Object.fromEntries(Object.keys(steps).map((day) => [day, walkingKcal(steps[day] - (logged[day] ?? 0), { kg: weightOn(weights, day, kg), cm })]));
}
