// Energy estimates. Pure, so they can be tested in Node.
// MET values come from the 2024 Adult Compendium of Physical Activities (pacompendium.com).
import { restFor, type Exertion, type Goal, type Session } from './training.ts';

export type Sex = 'Female' | 'Male';
export type Person = { kg: number; cm: number; /** Birth year. */ born: number | null; sex: Sex | null };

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

/** Lifting values already include normal rests between sets. */
export function metRange(e: Exertion): Range {
  if (e.kind === 'stretch') return [2.3, 2.3];
  if (e.kind === 'cardio') return cardio.find(([name]) => name.test(e.name))?.[1] ?? [4, 8];
  if (explosive.test(e.name)) return [4.5, 7.5];
  if (heavy.test(e.name)) return [4, 6];
  if (e.primary.includes('abs')) return [2.8, 3.8];
  return e.secondary.length > 0 ? [3.5, 6] : [2.8, 4];
}
const metAt = ([easy, hard]: Range, effort: number) => easy + (hard - easy) * Math.min(Math.max((effort - 2) / 8, 0), 1);

const REP = 3.5; // Seconds to lift and lower once.
const SETUP = 30; // Seconds to change plates or get into place, beyond the planned rest.

/**
 * Active calories: what the workout used on top of resting. Sets and timed work decide how long counted, so a
 * timer left running adds nothing, and sets typed in quickly still count for the work they were.
 */
export function activeKcal(s: Pick<Session, 'exercises' | 'seconds' | 'effort' | 'goal'>, person: Person, year?: number): number {
  const restPerMinute = restingKcal(person, year) / 1440;
  const burn = (e: Exertion, seconds: number) =>
    Math.max((metAt(metRange(e), s.effort) * 3.5 * person.kg) / 200 - restPerMinute, 0) * (seconds / 60);
  const goal = s.goal ?? 'Build muscle';

  let kcal = 0;
  let timed = 0;
  const lifts: { e: Exertion; work: number; full: number }[] = [];
  for (const e of s.exercises) {
    const parts = e.sets.flatMap((x) => x.parts);
    const work = parts.reduce((n, p) => n + (p.seconds || p.reps * REP), 0);
    if (!work) continue;
    if (e.kind === 'reps') lifts.push({ e, work, full: work + e.sets.length * (restFor(e, goal) + SETUP) });
    else {
      kcal += burn(e, work);
      timed += work;
    }
  }
  const least = lifts.reduce((n, l) => n + l.work, 0);
  const most = lifts.reduce((n, l) => n + l.full, 0);
  if (most) {
    const lifting = Math.min(Math.max(s.seconds - timed, least), most);
    for (const { e, full } of lifts) kcal += burn(e, lifting * (full / most));
  }
  return Math.round(kcal);
}

/** What a routine should burn if every planned set is done at a fairly hard effort. */
export const plannedKcal = (exercises: Session['exercises'], goal: Goal, person: Person) =>
  activeKcal({
    goal, effort: 7, seconds: Infinity,
    exercises: exercises.map((e) => ({ ...e, sets: Array.from({ length: e.target.sets }, () => ({ parts: [e.target] })) })),
  }, person);

/** The weight on or before a day, from the weigh-ins, so old workouts use what someone weighed then. */
export function weightOn(weights: Record<string, number>, day: string, fallback: number) {
  const days = Object.keys(weights).sort();
  const known = days.filter((d) => d <= day).at(-1) ?? days[0];
  return known ? weights[known] : fallback;
}

/** A day's workout goal: about what one full lifting session burns at this weight. */
export const workoutGoal = (kg: number) => Math.round((kg * 3) / 10) * 10;

/** Steps a phone would have counted during workouts done on foot, so they aren't counted twice. */
export function stepsInWorkout(s: Pick<Session, 'exercises'>) {
  return s.exercises.reduce((n, e) => {
    const cadence = /walking|hiking|rucking/i.test(e.name) && !/running/i.test(e.name) ? 105 : /running|jogging|sprint|runner|shuttle/i.test(e.name) ? 160 : 0;
    return n + (e.kind === 'cardio' && cadence ? (e.sets.flatMap((x) => x.parts).reduce((t, p) => t + p.seconds, 0) / 60) * cadence : 0);
  }, 0);
}

/** Walking on level ground uses about 0.5 kcal per kg per km above resting, with steps about 0.414 of height long. */
export const walkingKcal = (steps: number, { kg, cm }: Pick<Person, 'kg' | 'cm'>) =>
  Math.round(((Math.max(steps, 0) * 0.414 * cm) / 100_000) * kg * 0.5);
